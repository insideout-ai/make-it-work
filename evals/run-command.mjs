import { execFile } from 'node:child_process';

// Prompts are command-line arguments. No interactive input follows in an eval.
export function runCommand(binary, args, { cwd, timeout, env = process.env } = {}) {
  return new Promise(resolve => {
    const child = execFile(binary, args, { cwd, timeout, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => resolve({ status: error ? (typeof error.code === 'number' ? error.code : null) : 0,
        error, stdout, stderr }));
    child.stdin.on('error', () => {}); // A failed spawn/early exit is reported by execFile.
    child.stdin.end();
  });
}
