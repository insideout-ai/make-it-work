import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const dir='make-it-work/DEMO/final-sync-before';
const files=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
for(const file of [...files,'make-it-work/DEMO/DEMO-review.md']) {
  const target=path.join(dir,file);
  await mkdir(path.dirname(target),{recursive:true});
  await writeFile(target,await readFile(file));
}
