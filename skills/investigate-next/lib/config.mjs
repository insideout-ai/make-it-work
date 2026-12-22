// The organisation's own settings: environments, id formats, log noise, blocked tables.
// They live in config.local.json, in the workspace's local folder (see flow-kit/lib/local-files.mjs), which is never committed. Nothing about
// a real environment is written in this repository: without that file no environment exists.
import { localPath } from '../../flow-kit/lib/local-files.mjs';
import { readFileSync } from 'node:fs';

// INVESTIGATE_CONFIG names another file: a config kept outside the skill folder, or a test's.
const CONFIG_PATH = process.env.INVESTIGATE_CONFIG || localPath('investigate-next', 'config.local.json');
let cached;

/** The parsed config.local.json, or {} when there is none. Read once per process. */
export function loadLocalConfig(path = CONFIG_PATH) {
  if (path === CONFIG_PATH && cached !== undefined) return cached;
  let config;
  try {
    config = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw new Error(`config.local.json is not valid JSON: ${err.message}`);
    config = {};
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('config.local.json must hold one JSON object');
  if (path === CONFIG_PATH) cached = config;
  return config;
}

/** A list of regular expressions from a list of pattern strings; a bad pattern names its key. */
export function toPatterns(list, key) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) throw new Error(`config.local.json: ${key} must be a list of regular expressions`);
  return list.map((source) => {
    try {
      return new RegExp(source);
    } catch (err) {
      throw new Error(`config.local.json: ${key} holds an invalid regular expression (${err.message})`);
    }
  });
}
