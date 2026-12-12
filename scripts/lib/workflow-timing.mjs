// Shared elapsed-time presentation for Epic and Implement workflow stages.
export function formatStageDuration(milliseconds) {
 const seconds=Math.floor(milliseconds/1000),minutes=Math.floor(seconds/60),hours=Math.floor(minutes/60);
 if(hours)return `${hours}h ${minutes%60}m`;
 if(minutes)return `${minutes}m${seconds%60?` ${seconds%60}s`:''}`;
 return `${seconds}s`;
}
export const WORKFLOW_STAGE_TIMERS=`<script>
 (function () {
  const format=${formatStageDuration.toString()};
  const timers=document.querySelectorAll('[data-stage-elapsed]');
  function update() {
   timers.forEach(function (cell) {
    const since=Number(cell.getAttribute('data-stage-since'));
    const elapsed=Number(cell.getAttribute('data-stage-elapsed'));
    const delta=Date.now()-since;
    cell.textContent=Number.isFinite(delta)&&delta>=0&&Number.isFinite(elapsed)&&elapsed>=0
     ? format(elapsed+delta) : 'Elapsed unavailable on this device';
   });
  }
  update();if(timers.length)setInterval(update,1000);
 })();
</script>`;
