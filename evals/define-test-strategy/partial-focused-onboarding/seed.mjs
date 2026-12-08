import { mkdir, writeFile } from 'node:fs/promises';
import { assessFocused, inspectMap, serializeMap } from '../../../scripts/test-map.mjs';
import { renderTestMap } from '../../../scripts/test-map-report.mjs';

const root = process.cwd();
const map = {
  schemaVersion: 1, productRepo: 'task-tracker',
  tokens: ['UC-01', 'UC-02', 'UC-03', 'UC-04', 'domain-tasks', 'domain-notifications'].map((token) => `task-tracker:${token}`),
  repos: [{ id: 'task-tracker', root: '.' }],
  locations: [{ id: 'local', repo: 'task-tracker', paths: ['__tests__'], config: ['package.json'], complete: false, assessedTokens: [] }],
  tests: [{ id: 'creation', location: 'local', file: '__tests__/uc-01-create-task.test.js',
    identity: 'creates a task with a trimmed title and open status', placement: 'separate', granularity: 'test', selector: null, layer: 'Unit' }],
  mappings: [{ test: 'creation', token: 'task-tracker:UC-01', status: 'mapped', source: 'inferred', evidence: [
    { repo: 'task-tracker', file: 'src/tasks/createTask.js', symbol: 'createTask', reason: 'The assertion checks trimmed title and open status returned on creation.' },
    { repo: 'task-tracker', file: '.claude/skills/uc-01-create-task/SKILL.md', symbol: 'Summary', reason: 'UC-01 describes submitting a title to create a task.' },
  ] }],
  decisions: [{ test: 'creation', token: 'task-tracker:UC-03', choice: 'reject', reason: 'Creation does not assert overdue reminders.' }],
  snapshots: {}, discovery: {},
};
const focused = assessFocused(map, await inspectMap(map, root), ['creation']);
await mkdir('.claude/testing', { recursive: true });
await writeFile('.claude/testing/test-map.json', serializeMap(focused));
await writeFile('.claude/testing/TEST-MAP.md', renderTestMap(focused, { root }));
