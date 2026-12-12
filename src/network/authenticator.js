import { useMultiFileAuthState } from 'baileys';
import { existsSync } from 'fs';
import { cp, mkdir, rm } from 'fs/promises';
import { resolve } from 'path';
import config from '#environment/config.js';
import SETTINGS from '#environment/settings.js';
import { logger } from '#helpers/logger.js';

export async function useAuthState(sessionPath) {
  if (SETTINGS.authBackend === 'sqlite') {
    const { useSQLiteAuthState } = await import('./sqlite-store.js');
    return useSQLiteAuthState(SETTINGS.sessionId);
  }

  // Salin sekali dari path lama yang mengikuti cwd agar sesi tidak hilang
  // setelah update yang membuat path menjadi stabil.
  const legacyPath = resolve(process.cwd(), config.sessionPath ?? './sessions');
  if (
    legacyPath !== sessionPath &&
    !existsSync(sessionPath) &&
    existsSync(legacyPath)
  ) {
    await cp(legacyPath, sessionPath, { recursive: true });
    logger.info(
      { from: legacyPath, to: sessionPath },
      'Auth: migrated legacy file session'
    );
  }

  await mkdir(sessionPath, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
  return { state, saveCreds };
}

export async function clearAuthSession(sock) {
  if (typeof sock?._clearSession === 'function') {
    sock._clearSession();
    logger.warn('Auth: SQLite credentials cleared');
    return;
  }

  await rm(SETTINGS.sessionPath, { recursive: true, force: true });
  logger.warn({ path: SETTINGS.sessionPath }, 'Auth: file credentials cleared');
}
