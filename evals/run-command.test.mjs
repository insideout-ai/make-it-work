import assert from 'node:assert/strict';
import test from 'node:test';
import { runCommand } from './run-command.mjs';

test('headless commands receive EOF without waiting for an interactive prompt', async () => {
  const result = await runCommand(process.execPath, ['-e', 'process.stdin.resume();process.stdin.on("end",()=>console.log("prompt complete"))'], { timeout: 2000 });
  assert.equal(result.status, 0); assert.equal(result.stdout.trim(), 'prompt complete'); assert.equal(result.error, null);
});

test('command results preserve failures, stderr, missing executables and timeouts', async () => {
  const failed = await runCommand(process.execPath, ['-e', 'console.log("output");console.error("diagnostic");process.exit(3)']);
  assert.equal(failed.status, 3); assert.equal(failed.stdout.trim(), 'output'); assert.equal(failed.stderr.trim(), 'diagnostic');
  const missing = await runCommand('/nonexistent/miw-eval-command', []);
  assert.equal(missing.status, null); assert.equal(missing.error.code, 'ENOENT');
  const timed = await runCommand(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { timeout: 100 });
  assert.equal(timed.status, null); assert.equal(timed.error.killed, true);
});
