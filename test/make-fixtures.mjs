// Builds fixture HTML mirroring the live OAPA page structure (observed 2026-11-30).
import fs from 'node:fs';
const dir = process.argv[2] || 'test/fixtures';
fs.mkdirSync(dir, { recursive: true });

const tabs = `<div class="conference-day-tabs">
<a class="conference-day-tab" href="?day=0">Pre-Conference Day <span>2026-11-29</span></a>
<a class="conference-day-tab" href="?day=1">Conference Day 1 <span>2026-11-30</span></a>
<a class="conference-day-tab" href="?day=2">Conference Day 2 <span>2026-12-01</span></a>
<a class="conference-day-tab" href="?day=3">Conference Day 3 <span>2026-12-02</span></a>
<a class="conference-day-tab" href="?day=my">My schedule -</a></div>`;

const sess = (id, t1, t2, title, opts = {}) => `<script>
  OAPASessions["${id}"] = {
    sessionId: "${id}",
    timeslot: "${t1}" + '–' + "${t2}",
    isManuscript: ${!!opts.paper},
    title: ${JSON.stringify(title)},
    subtitle: ${JSON.stringify(opts.sub || '')},
    abstract: ${opts.abs ? JSON.stringify(opts.abs) : 'null'},
    description: ${JSON.stringify(opts.desc || '')},
    doi: ${opts.doi ? JSON.stringify(opts.doi) : 'null'},
    authorDetails: ${opts.by ? JSON.stringify(opts.by) : 'null'},
    stream: ${JSON.stringify(opts.room || '')},
    dayLabel: ${JSON.stringify(opts.dayLabel || 'Conference Day 1')}
  };
</script>`;

function day(n, label) {
  const rows = [];
  rows.push(`<tr><td class="oapa-time-cell">08:00–09:00</td><td class="schedule-cell" colspan="6">Registration ${sess(`A${n}01`, '08:00', '09:00', 'Registration – Podium Lobby', { room: 'Full conference', dayLabel: label })}</td></tr>`);
  rows.push(`<tr class="schedule-section-header-row"><td class="schedule-section-header" colspan="7">Concurrent Round 1</td></tr>`);
  rows.push(`<tr class="schedule-room-themes"><th>Theme</th>${[1,2,3,4,5,6].map(r => `<th>Theme ${r} <span>Chair: Chair Person ${r}</span></th>`).join('')}</tr>`);
  for (let slot = 0; slot < 3; slot++) {
    const s = ['11:00', '11:20', '11:40'][slot], e = ['11:20', '11:40', '12:00'][slot];
    rows.push(`<tr><td class="oapa-time-cell">${s}–${e}</td>${[1,2,3,4,5,6].map(r => {
      const id = `S${n}${slot}${r}`;
      return `<td class="schedule-cell schedule-cell--session is-clickable"><strong>Paper ${id}</strong> ${sess(id, s, e, `Paper ${id}: a study of things`, {
        paper: true, room: `Room ${r}`, doi: `10.65106/apubs.2026.${id}`, dayLabel: label,
        by: [{ order: 1, name: 'Second Author', affiliation: 'Uni B' }, { order: 0, name: 'First Author', affiliation: 'Uni A' }],
        abs: `<p>First paragraph of ${id}.</p><p>Second   paragraph.</p>` })}</td>`;
    }).join('')}</tr>`);
  }
  rows.push(`<tr><td class="oapa-time-cell">12:00–12:30</td><td class="schedule-cell" colspan="6">Lunch ${sess(`A${n}02`, '12:00', '12:30', 'Lunch', { room: 'Full conference', dayLabel: label, desc: '<p>Food in the foyer</p>' })}</td></tr>`);
  return `<!doctype html><html><head><script>var OAPASessions = {};</script></head><body>${tabs}
<table class="oapa-schedule"><thead><tr><th>Time</th><th>Room 1</th><th>Room 2</th><th>Room 3</th><th>Room 4</th><th>Room 5</th><th>Room 6</th></tr></thead><tbody>${rows.join('\n')}</tbody></table>
<script>window.dispatchEvent(new Event('oapa:sessionsReady'));</script></body></html>`;
}
['Pre-Conference Day', 'Conference Day 1', 'Conference Day 2', 'Conference Day 3'].forEach((l, i) => fs.writeFileSync(`${dir}/day${i}.html`, day(i, l)));
console.log('fixtures written to', dir);
