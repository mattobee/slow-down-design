import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./portable-reminder.mjs', import.meta.url));
const on = 'slow design reminder on';
const off = 'slow design reminder reset';
function run(input, data) {
  const child = spawnSync(process.execPath, [script], {
    input, encoding: 'utf8', env: { PLUGIN_DATA: data ?? '' }, timeout: 3000
  });
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout);
}
const send = (data, prompt, id = '../session') => run(JSON.stringify({ session_id: id, prompt }), data);

test('defaults off, opts in exactly, isolates sessions and resets', t => {
  const data = mkdtempSync(join(tmpdir(), 'slow-design-'));
  t.after(() => rmSync(data, { recursive: true, force: true }));
  assert.deepEqual(send(data, 'hello'), {});
  assert.deepEqual(send(data, `${on} `), {});
  assert.deepEqual(readdirSync(data), []);
  assert.match(send(data, off).reason, /are off/);
  assert.equal(send(data, on).decision, 'deny');
  assert.match(send(data, on).reason, /are on/);
  const dir = join(data, 'reminder-sessions');
  assert.equal(statSync(dir).mode & 0o077, 0);
  const [marker] = readdirSync(dir);
  assert.equal(statSync(join(dir, marker)).mode & 0o077, 0);
  assert.match(send(data, 'hello').additional_context, /^Slow Design reminder:/);
  assert.deepEqual(send(data, 'hello', 'fresh'), {});
  assert.equal(send(data, off).decision, 'deny');
  assert.deepEqual(send(data, 'hello'), {});
});

test('invalid inputs and state failures do not gate ordinary prompts', t => {
  const data = mkdtempSync(join(tmpdir(), 'slow-design-'));
  t.after(() => rmSync(data, { recursive: true, force: true }));
  for (const input of ['', '{', 'null', '{}', '{"session_id":"x"}']) assert.deepEqual(run(input, data), {});
  assert.match(run(JSON.stringify({ prompt: on }), data).reason, /Could not change/);
  assert.deepEqual(send(undefined, 'hello'), {});
  assert.match(send(undefined, on).reason, /Could not change/);
  writeFileSync(join(data, 'reminder-sessions'), 'not a directory');
  assert.deepEqual(send(data, 'hello'), {});
  assert.match(send(data, on).reason, /Could not change/);
  assert.match(send(data, off).reason, /Could not change/);
});
