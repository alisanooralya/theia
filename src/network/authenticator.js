import { useMultiFileAuthState } from 'baileys';
import { mkdir, rm } from 'fs/promises';
import SETTINGS from '#environment/settings.js';
import { logger } from '#helpers/logger.js';

export async function useAuthState(sessionPath) {
  if (SETTINGS.authBackend === 'sqlite') {
    const { useSQLiteAuthState } = await import('./sqlite-store.js');
    return useSQLiteAuthState(SETTINGS.sessionId);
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
