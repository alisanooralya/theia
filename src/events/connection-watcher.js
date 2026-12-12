import { DisconnectReason } from 'baileys';
import { mkdir } from 'fs/promises';
import { logger } from '#helpers/logger.js';
import { clearAuthSession } from '#network/authenticator.js';
import { resolveOwnerLids } from '#helpers/owner.js';
import SETTINGS from '#environment/settings.js';
import {
  RECONNECT_MAX_RETRIES,
  RECONNECT_INTERVAL,
  RECONNECT_MAX_INTERVAL,
} from '#environment/limits.js';

const RESTART_DELAY = 1_500;
const SESSION_RESET_DELAY = 2_000;
const REPLACED_RETRY_DELAY = 30_000;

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

/**
 * Ambil detail dari error disconnect tanpa membanjirin log.
 * Node stream error dari server menyimpan `code` aslinya di `data.attrs`
 * — itu satu-satunya cara membedakan masalah jaringan vs masalah sesi.
 */
function describeError(err) {
  if (!err) return undefined;
  const detail = {};
  if (err.message) detail.message = err.message;

  const data = err.data;
  if (data?.tag || data?.attrs) {
    detail.node = { tag: data.tag, attrs: data.attrs };
  } else if (data && typeof data === 'object') {
    detail.server = data;
  }

  return Object.keys(detail).length ? detail : undefined;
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
        logger.error(
          { err, delay: RECONNECT_MAX_INTERVAL },
          'Restart failed, retrying'
        );
        scheduleRestart(restart, null, RECONNECT_MAX_INTERVAL);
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

async function handleConnectionUpdate(update, restart, sock) {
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
    {
      statusCode,
      reason: resolveReason(statusCode),
      ...describeError(lastDisconnect?.error),
    },
    'Connection closed'
  );

  // 500 (badSession) adalah DEFAULT Baileys untuk stream error tanpa
  // atribut `code` dari server — artinya BUKAN ban / forbidden.
  if (statusCode === DisconnectReason.badSession) {
    logger.warn(
      'Code 500 is a Baileys fallback for a stream error without a server code, keeping the session'
    );
  }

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

    case DisconnectReason.forbidden:
      // 403 tidak selalu berarti sesi mati; bisa rate-limit / gangguan
      // sementara. Hapus sesi hanya membuat bot minta pairing ulang.
      logger.warn(
        'Forbidden (403) — keeping the session and retrying with backoff'
      );
      return reconnect(restart, sock, statusCode);

    case DisconnectReason.multideviceMismatch:
      return invalidateSession(sock, 'multi-device mismatch');

    case DisconnectReason.connectionReplaced:
      // Jangan langsung reconnect: instance lain mungkin masih memegang
      // sesi. Beri jeda agar tidak terjadi perang takeover yang berakhir logout.
      logger.warn(
        'Connection replaced by another session — waiting before retrying, session kept'
      );
      return scheduleRestart(restart, sock, REPLACED_RETRY_DELAY);

    case DisconnectReason.restartRequired:
      logger.info('Restart required, reconnecting');
      return scheduleRestart(restart, sock, RESTART_DELAY);

    default:
      // 500/badSession, 408, 428, 503, dst. — gangguan sesaat.
      return reconnect(restart, sock, statusCode);
  }
}

export async function onConnectionUpdate(update, restart, sock) {
  try {
    await handleConnectionUpdate(update, restart, sock);
  } catch (err) {
    logger.error({ err }, 'Connection update handler failed, reconnecting');
    await reconnect(restart, sock, 0);
  }
}

async function reconnect(restart, sock, statusCode) {
  retries++;
  const delay = Math.min(
    RECONNECT_MAX_INTERVAL,
    RECONNECT_INTERVAL * 2 ** (retries - 1)
  );

  if (retries <= RECONNECT_MAX_RETRIES) {
    logger.warn(
      {
        statusCode,
        attempt: retries,
        maxAttempts: RECONNECT_MAX_RETRIES,
        delay,
      },
      'Reconnecting'
    );
  } else {
    logger.error(
      { statusCode, attempt: retries, delay },
      'Reconnect attempts exceeded, still retrying with backoff'
    );
  }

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
