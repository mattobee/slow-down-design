import { createHash } from 'node:crypto';
import { closeSync, lstatSync, mkdirSync, openSync, readFileSync, unlinkSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

function result() {
  const { session_id: id, prompt } = JSON.parse(readFileSync(0, 'utf8')) ?? {};
  const data = process.env.PLUGIN_DATA;
  const enable = prompt === 'slow design reminder on';
  const reset = prompt === 'slow design reminder reset';
  try {
    if (typeof id !== 'string' || !id.trim()) throw new Error('Missing session ID');
    if (!data || !isAbsolute(data)) throw new Error('Missing plugin data directory');
    const dir = join(data, 'reminder-sessions');
    const marker = join(dir, createHash('sha256').update(JSON.stringify(id)).digest('hex'));
    if (enable) mkdirSync(dir, { recursive: true, mode: 0o700 });
    try {
      const info = lstatSync(dir);
      if (!info.isDirectory() || (info.mode & 0o077) !== 0) throw new Error('State directory is not private');
      if (reset) unlinkSync(marker);
      else if (enable) closeSync(openSync(marker, 'wx', 0o600));
      else if (lstatSync(marker).isFile()) return {
        additional_context: 'Slow Design reminder: Share consequential design choices while they are still easy to change. Keep routine work moving.'
      };
    } catch (error) {
      if (!(reset && error.code === 'ENOENT') && !(enable && error.code === 'EEXIST' && lstatSync(marker).isFile())) throw error;
    }
    if (enable || reset) return { decision: 'deny', reason: enable
      ? 'Slow Design reminders are on for this session.'
      : 'New Slow Design reminders are off for this session.' };
  } catch {
    if (enable || reset) return { decision: 'deny', reason: 'Could not change Slow Design reminders for this session.' };
  }
  return {};
}

let output = {};
try { output = result(); } catch { /* Invalid input has no effect. */ }
console.log(JSON.stringify(output));
