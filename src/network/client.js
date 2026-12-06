import makeWASocket, {
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  makeCacheableSignalKeyStore,
  Browsers,
} from 'baileys';
import axios from 'axios';
import NodeCache from 'node-cache';
import { useAuthState } from './authenticator.js';
import { registerEvents } from '#events/registry.js';
import { setSocket } from '#helpers/shutdown.js';
import { logger } from '#helpers/logger.js';
import SETTINGS from '#environment/settings.js';
import { GROUP_CACHE_TTL } from '#environment/limits.js';
import { createSendQueue } from '#network/send-queue.js';

const groupCache = new NodeCache({
  stdTTL: GROUP_CACHE_TTL / 1000,
  checkperiod: 120,
  useClones: false,
  maxKeys: 200,
});
const msgStore = new Map();

const MSG_STORE_MAX = 100;
export function storeMessage(msg) {
  if (!msg?.key?.id) return;
  msgStore.set(msg.key.id, msg.message);
  while (msgStore.size > MSG_STORE_MAX) {
    const first = msgStore.keys().next().value;
    if (!first) break;
    msgStore.delete(first);
  }
}

async function requestPairingCode(sock) {
  try {
    await sock.waitForConnectionUpdate(
      (update) => update.qr !== undefined,
      60_000
    );
  } catch (err) {
    logger.warn(
      { err },
      'Timed out waiting for pairing invitation, attempting anyway'
    );
  }

  const pairingCode = 'THEIABOT';
  const phoneNumber = SETTINGS.pairingNumber.replace(/[^0-9]/g, '');
  const raw = await sock.requestPairingCode(phoneNumber, pairingCode);
  const code = raw?.match(/.{1,4}/g)?.join('-') || raw || '';
  logger.info('Pairing code: %s', code);
}

/** Baca client_revision langsung dari sw.js milik WhatsApp. */
async function fetchLiveWaVersion() {
  const { data } = await axios.get('https://web.whatsapp.com/sw.js', {
    responseType: 'text',
  });
  const match = /\\?"client_revision\\?":\s*(\d+)/.exec(String(data));
  if (!match) throw new Error('client_revision not found in sw.js');
  return [2, 3000, Number(match[1])];
}

/**
 * Versi WA Web harus yang diterima server WhatsApp saat ini.
 *
 * fetchLatestBaileysVersion() hanya mengambil konstanta dari repo Baileys
 * (URL-nya bahkan sudah 404, jadi selalu diam-diam jatuh ke bundel basi) —
 * WhatsApp menolaknya dengan <failure reason="405">.
 * Urutan: fetchLatestWaWebVersion() dari Baileys, lalu baca sw.js sendiri,
 * baru terakhir pakai konstanta bundel.
 */
async function resolveWaVersion() {
  try {
    const { version, isLatest, error } = await fetchLatestWaWebVersion();
    if (isLatest) {
      logger.info({ version }, 'WA Web version resolved from WhatsApp');
      return version;
    }
    logger.warn(
      { err: error?.message ?? error },
      'Baileys live version lookup failed'
    );
  } catch (err) {
    logger.warn({ err }, 'Baileys live version lookup failed');
  }

  try {
    const version = await fetchLiveWaVersion();
    logger.info({ version }, 'WA Web version resolved from sw.js');
    return version;
  } catch (err) {
    logger.warn({ err }, 'Direct sw.js version lookup failed');
  }

  const { version, error } = await fetchLatestBaileysVersion();
  logger.warn(
    { version, err: error?.message ?? error },
    'Using bundled WA version — WhatsApp may reject it with 405'
  );
  return version;
}

export async function createClient() {
  const { state, saveCreds, clearSession } = await useAuthState(
    SETTINGS.sessionPath
  );
  const version = await resolveWaVersion();

  const sock = makeWASocket({
    version,
    printQRInTerminal: false,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(
        state.keys,
        logger.child({ name: 'signal', level: 'silent' })
      ),
    },
    logger: logger.child({ name: 'baileys', level: 'warn' }),
    browser: Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: true,
    syncFullHistory: false,
    connectTimeoutMs: 60_000,
    defaultQueryTimeoutMs: 60_000,
    keepAliveIntervalMs: 10_000,
    generateHighQualityLinkPreview: true,
    getMessage: async (key) => msgStore.get(key.id),
    cachedGroupMetadata: async (jid) => groupCache.get(jid) ?? undefined,
  });

  sock._saveCreds = saveCreds;
  sock._clearSession = clearSession;

  const originalSend = sock.sendMessage.bind(sock);
  const sendQueue = createSendQueue(originalSend, { rateLimitMs: 3_000 });
  sock.sendMessage = (jid, content, options) =>
    sendQueue.enqueue(jid, content, options);
  sock.enqueueSend = sendQueue.enqueue;

  if (SETTINGS.pairingNumber && !sock.authState.creds.registered) {
    requestPairingCode(sock).catch((err) =>
      logger.error({ err }, 'Failed to request pairing code')
    );
  }

  registerEvents(sock, createClient);

  sock.ev.on('groups.update', (updates) => {
    for (const update of updates) {
      const cached = groupCache.get(update.id);
      if (cached) groupCache.set(update.id, { ...cached, ...update });
    }
  });

  const orig = sock.groupMetadata.bind(sock);
  sock.groupMetadata = async (jid) => {
    const meta = await orig(jid);

    groupCache.set(jid, meta);
    return meta;
  };

  setSocket(sock);
  return sock;
}
