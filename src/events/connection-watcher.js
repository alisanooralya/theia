import { DisconnectReason } from 'baileys';
import { mkdir } from 'fs/promises';
import { logger } from '#helpers/logger.js';
import { clearAuthSession } from '#network/authenticator.js';
import { resolveOwnerLids } from '#helpers/owner.js';
import SETTINGS from '#environment/settings.js';
import {
  RECONNECT_MAX_RETRIES,
  RECONNECT_INTERVAL,
} from '#environment/limits.js';

const RESTART_DELAY = 1_500;
const SESSION_RESET_DELAY = 2_000;

let retries = 0;
let reconnectTimer = null;
let everConnected = false;

function getStatusCode(err) {
  if (!err) return 0;
  if (typeof err.output?.statusCode === 'number') return err.output.statusCode;
  if (typeof err.statusCode === 'number') return err.statusCode;
  if (err.status && typeof err.status === 'number') return err.status;
  if (err.httpCode && typeof err.httpCode === 'number') return err.httpCode;
  if (err.code && typeof err.code === 'number') return err.code;
  return 0;
}

function scheduleRestart(restart, sock, delay) {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (sock) {
      try {
        sock.ev?.removeAllListeners();
        sock.ws?.close();
        sock.end?.(new Error('Restarting socket'));
      } catch {
        // ignore
      }
    }
    Promise.resolve()
      .then(restart)
      .catch((err) => {
        logger.fatal({ err }, 'Restart failed');
        process.exit(1);
      });
  }, delay);
}

async function invalidateSession(sock, reason) {
  logger.warn({ reason }, 'Session invalidated');
  try {
    await clearAuthSession(sock);
  } catch (err) {
    logger.error({ err }, 'Failed to clear session');
  }

  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    logger.warn('Restarting with a fresh session');
    process.exit(1);
  }, SESSION_RESET_DELAY);
}

export async function onConnectionUpdate(update, restart, sock) {
  const { connection, lastDisconnect, receivedPendingNotifications, qr } =
    update;

  if (
    receivedPendingNotifications &&
    !sock?.authState?.creds?.myAppStateKeyId
  ) {
    sock?.ev?.flush();
  }

  if (!SETTINGS.pairingNumber && qr) logger.info('QR Code ready');
  if (connection) logger.info('Connection: %s', connection);

  if (connection === 'open') {
    retries = 0;
    everConnected = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    logger.info('WhatsApp Connected');
    try {
      await mkdir('./temp', { recursive: true });
    } catch {
      // ignore
    }
    resolveOwnerLids(sock).catch(() => {});
    return;
  }

  if (connection !== 'close') return;

  const statusCode = getStatusCode(lastDisconnect?.error);
  logger.warn(
    { statusCode, reason: resolveReason(statusCode) },
    'Connection closed'
  );

  const registered = !!sock?.authState?.creds?.registered;

  if (
    !everConnected &&
    !registered &&
    (statusCode === 0 ||
      statusCode === DisconnectReason.connectionClosed ||
      statusCode === DisconnectReason.connectionLost ||
      statusCode === DisconnectReason.timedOut ||
      statusCode === DisconnectReason.unavailableService)
  ) {
    logger.info('Waiting for pairing before reconnecting');
    return;
  }

  switch (statusCode) {
    case DisconnectReason.loggedOut:
    case 401:
      return invalidateSession(sock, 'logged out');

    case DisconnectReason.badSession:
    case DisconnectReason.forbidden:
    case 403:
      return invalidateSession(sock, 'banned or forbidden');

    case DisconnectReason.multideviceMismatch:
      return invalidateSession(sock, 'multi-device mismatch');

    case DisconnectReason.connectionReplaced:
      return invalidateSession(sock, 'connection replaced');

    case DisconnectReason.restartRequired:
      logger.info('Restart required, reconnecting');
      return scheduleRestart(restart, sock, RESTART_DELAY);

    default:
      return reconnect(restart, sock, statusCode);
  }
}

async function reconnect(restart, sock, statusCode) {
  if (retries >= RECONNECT_MAX_RETRIES) {
    logger.fatal({ statusCode }, 'Max reconnect reached');
    process.exit(1);
    return;
  }

  retries++;
  const delay = RECONNECT_INTERVAL * retries;
  logger.info(
    'Reconnecting in %dms (%d/%d)',
    delay,
    retries,
    RECONNECT_MAX_RETRIES
  );
  scheduleRestart(restart, sock, delay);
}

export function cleanupConnectionWatcher() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function resolveReason(code) {
  const entry = Object.entries(DisconnectReason).find(([, v]) => v === code);
  return entry?.[0] ?? 'Unknown';
}
