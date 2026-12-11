import { writeFile } from 'node:fs/promises';
import { sharedEpicFixture } from '../../../scripts/test-support/shared-epic.mjs';
const f = await sharedEpicFixture({ after() {} }, { root: process.cwd() });
await writeFile('run-location.txt', f.directory);
