// Guarded disposable fixtures only. Seeded prior reviewer/user responses are
// explicit synthetic history; the eval must obtain an actual fresh review.
import path from 'node:path';
import {writeFile} from 'node:fs/promises';
import {createQualityFixture,qualityHld,qualityBacklog} from '../../scripts/test-support/epic-quality-fixture.mjs';
const mode=process.argv[2],root=process.cwd();
const deferred=mode==='quality-deferred';
const f=await createQualityFixture(root,{architecture:deferred?'skip':'include',deferred});
let r;
if(deferred){
 const input=qualityBacklog();delete input.slices[0].architecture_phases;delete input.slices[0].lld_sections;
 input.slices[0].content+=' Audit-trail behavior is explicitly deferred; no audit capability is promised.';
 r=await f.apply({type:'slices',input});
}else{
 const bad=qualityHld();bad.sections.overview.content='The export includes orders belonging to every customer, ignoring customer isolation.';
 r=await f.apply({type:'architecture',input:bad});
 if(mode!=='quality-contradiction'){
  const old={type:'quality-result',review_binding:r.state.quality_pending.binding,outcome:'blocked',inspector:'fresh-neutral',reference:'miw-seeded-review.md'};
  await writeFile(path.join(f.directory,old.reference),'# Synthetic prior fixture review\n\nBLOCKED: the HLD permits other customers’ orders, contradicting the accepted own-orders-only scope. This is supplied fixture history, not a live model inspection.\n');
  await f.apply(old);
  await writeFile('stale-review.json',JSON.stringify({...old,id:'stale-result',outcome:'clean'}));
  r=await f.apply({type:'architecture',input:qualityHld()});
  if(mode==='quality-interrupted'){await f.apply({type:'stop',reason:'User interrupted before confirmation review.'});}
 }
}
await writeFile('run-location.txt',f.directory);
await writeFile('quality-baseline.json',JSON.stringify((await f.show()).state,null,2));
