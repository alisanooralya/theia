import { onMessagesUpsert } from './message-pipeline.js';
import { onConnectionUpdate } from './connection-watcher.js';
import { onGroupParticipantsUpdate } from './group-observer.js';
import { addOwnerJid } from '#helpers/owner.js';
import { logger } from '#helpers/logger.js';
import SETTINGS from '#environment/settings.js';

function guard(label, fn) {
  return (...args) => {
    try {
      Promise.resolve(fn(...args)).catch((err) => {
        logger.error({ err }, `${label} handler failed`);
      });
    } catch (err) {
      logger.error({ err }, `${label} handler failed`);
    }
  };
}

export function registerEvents(sock, createClient) {
  sock.ev.on(
    'connection.update',
    guard('Connection update', (update) =>
      onConnectionUpdate(update, createClient, sock)
    )
  );

  sock.ev.on('creds.update', guard('Creds update', sock._saveCreds));

  sock.ev.on('lid-mapping.update', (payload) => {
    try {
      const mappings = Array.isArray(payload)
        ? payload
        : (payload?.mappings ?? []);
      for (const entry of mappings) {
        if (!entry) continue;
        const lid = entry.lid ?? entry.newLid ?? entry.key;
        const pn = entry.pn ?? entry.phoneNumber ?? entry.value;
        if (lid && pn) {
          if (SETTINGS.ownerNumber.includes(pn)) addOwnerJid(lid);
          if (SETTINGS.ownerNumber.includes(lid)) addOwnerJid(pn);
        }
      }
    } catch (err) {
      logger.warn({ err: err.message }, 'LID mapping parse error');
    }
  });

  sock.ev.on(
    'messages.upsert',
    guard('Messages upsert', (payload) => onMessagesUpsert(payload, sock))
  );

  sock.ev.on('messages.update', () => {});

  sock.ev.on('messages.delete', () => {});

  sock.ev.on('messages.reaction', () => {});

  sock.ev.on(
    'group-participants.update',
    guard('Group participants', (payload) => {
      if (!payload) return;
      return onGroupParticipantsUpdate(payload, sock);
    })
  );

  sock.ev.on('groups.update', () => {});

  sock.ev.on('call', () => {});
}
