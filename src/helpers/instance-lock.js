import { readFileSync, unlinkSync } from 'fs';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { dirname, resolve } from 'path';
import SETTINGS from '#environment/settings.js';
import { logger } from '#helpers/logger.js';

const sessionKey = String(SETTINGS.sessionId || 'default').replace(
  /[^a-z0-9_-]/gi,
  '_'
);
const LOCK_PATH = resolve(dirname(SETTINGS.dbPath), `bot-${sessionKey}.lock`);

/**
 * Waktu mulai proses dari /proc/<pid>/stat (field 22). Dipakai untuk
 * membedakan proses lama dengan PID yang sudah dipakai ulang.
 * Mengembalikan null bila /proc tidak tersedia (non-Linux).
 */
function processStartTime(pid) {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
    return fields[19] ?? null;
  } catch {
    return null;
  }
}

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function parseLock(raw) {
  try {
    const parsed = JSON.parse(raw);
    return {
      pid: Number(parsed?.pid) || 0,
      start: parsed?.start ? String(parsed.start) : null,
    };
  } catch {
    // Format lama: isinya hanya PID.
    return { pid: Number(String(raw).trim()) || 0, start: null };
  }
}

/**
 * Cegah dua proses memakai sesi WhatsApp yang sama. Dua instance dengan
 * kredensial yang sama akan saling "replaced" dan bisa berujung logout.
 * Menunggu sebentar memberi kesempatan instance lama selesai shutdown.
 */
export async function acquireInstanceLock({
  waitMs = 10_000,
  intervalMs = 500,
} = {}) {
  await mkdir(dirname(LOCK_PATH), { recursive: true });
  const deadline = Date.now() + waitMs;
  let staleAttempts = 0;

  for (;;) {
    const payload = JSON.stringify({
      pid: process.pid,
      start: processStartTime(process.pid),
    });

    try {
      await writeFile(LOCK_PATH, payload, { encoding: 'utf8', flag: 'wx' });
      process.once('exit', releaseInstanceLock);
      logger.info(
        { lock: LOCK_PATH, pid: process.pid },
        'Instance lock acquired'
      );
      return true;
    } catch (err) {
      if (err?.code !== 'EEXIST') throw err;

      const raw = await readFile(LOCK_PATH, 'utf8').catch(() => '');
      const { pid, start } = parseLock(raw);

      if (pid && pid !== process.pid && isProcessAlive(pid)) {
        const currentStart = processStartTime(pid);
        const sameProcess = !start || !currentStart || start === currentStart;

        if (sameProcess) {
          if (Date.now() >= deadline) {
            logger.fatal(
              { pid, lock: LOCK_PATH },
              'Another bot instance is already using this session'
            );
            return false;
          }
          await new Promise((r) => setTimeout(r, intervalMs));
          continue;
        }
      }

      // Lock basi (proses lama sudah mati / PID dipakai ulang) — bersihkan.
      staleAttempts++;
      if (staleAttempts > 3) return false;
      await unlink(LOCK_PATH).catch(() => {});
    }
  }
}

export function releaseInstanceLock() {
  try {
    const { pid } = parseLock(readFileSync(LOCK_PATH, 'utf8'));
    if (pid && pid !== process.pid) return;
    unlinkSync(LOCK_PATH);
  } catch {
    // ignore
  }
}
