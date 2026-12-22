// Where an organisation's own files live: environments, known causes, playbooks, notes, the service map.
// They are kept in the workspace, outside the skill folders, so that an update of the skills (a plugin
// update replaces the whole folder) never takes them away:
//
//   <workspace>/.claude/make-it-work-local/<skill>/<the path the file has inside that skill>
//
// for example .claude/make-it-work-local/investigate-next/config.local.json. A file that an older install
// left inside the skill folder itself is still read from there until it is moved.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LOCAL_FOLDER = join('.claude', 'make-it-work-local');
const SKILLS_ROOT = fileURLToPath(new URL('../..', import.meta.url));

/**
 * The local folder for a run started in `from`: MIW_LOCAL_DIR when set, else the nearest one walking up,
 * else the one this folder would get (the helpers are run from the workspace root).
 */
export function localRoot(from = process.cwd(), env = process.env) {
  if (env.MIW_LOCAL_DIR) return resolve(env.MIW_LOCAL_DIR);
  let at = resolve(from);
  for (let depth = 0; depth < 12; depth += 1) {
    if (existsSync(join(at, LOCAL_FOLDER))) return join(at, LOCAL_FOLDER);
    const up = dirname(at);
    if (up === at) break;
    at = up;
  }
  return join(resolve(from), LOCAL_FOLDER);
}

/**
 * The path of one local file or folder of a skill. `found` says where it is: 'local' (the workspace's
 * local folder), 'skill' (left inside the skill folder by an older install) or null (nowhere yet; the
 * path is then where it should be created).
 */
export function locateLocal(skill, relative_path, { from, env, skills_root = SKILLS_ROOT } = {}) {
  const wanted = join(localRoot(from, env), skill, relative_path);
  if (existsSync(wanted)) return { path: wanted, found: 'local' };
  const old = join(skills_root, skill, relative_path);
  if (existsSync(old)) return { path: old, found: 'skill' };
  return { path: wanted, found: null };
}

export const localPath = (skill, relative_path, options) => locateLocal(skill, relative_path, options).path;
