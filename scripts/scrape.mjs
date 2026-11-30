// Scrapes the ASCILITE 2026 programme from open-publishing.org (OJS oapaConference plugin)
// and writes data/programme.json for the app.
//
// Usage:
//   node scripts/scrape.mjs                 # fetch live pages
//   node scripts/scrape.mjs --fixtures dir  # read dir/day0.html, day1.html ... instead
//
// The page embeds every session as an inline <script> inside its table cell:
//   OAPASessions["S0001"] = { sessionId, timeslot, title, abstract, authorDetails, stream, ... };
// Concurrent rounds are <tr class="schedule-section-header-row">, and the theme/chair for each
// room column is <tr class="schedule-room-themes">.

import * as cheerio from 'cheerio';
import vm from 'node:vm';
import fs from 'node:fs/promises';
import path from 'node:path';

const BASE = 'https://open-publishing.org/publications/index.php/APUB/oapaConference/index/ascilite-2026';
const DAYS = ['0', '1', '2', '3'];
const OUT = path.resolve('data/programme.json');

const args = process.argv.slice(2);
const fixtureDir = args.includes('--fixtures') ? args[args.indexOf('--fixtures') + 1] : null;

const clean = (t = '') => String(t).replace(/\s+/g, ' ').trim();

function htmlToText(html) {
  if (!html) return '';
  const $ = cheerio.load(`<div id="r">${html}</div>`);
  const parts = $('#r').find('p, li').map((_, el) => clean($(el).text())).get().filter(Boolean);
  return parts.length ? parts.join('\n\n') : clean($('#r').text());
}

async function getHtml(day) {
  if (fixtureDir) return fs.readFile(path.join(fixtureDir, `day${day}.html`), 'utf8');
  const res = await fetch(`${BASE}?day=${day}`, {
    headers: { 'User-Agent': 'ascilite-2026-app (GitHub Action; personal programme viewer)' },
  });
  if (!res.ok) throw new Error(`day ${day}: HTTP ${res.status}`);
  return res.text();
}

function runSessionScript(code, store) {
  try {
    vm.runInNewContext(code, { OAPASessions: store, window: {}, document: {} }, { timeout: 500 });
  } catch { /* ignore scripts that aren't plain session assignments */ }
}

function parseDay(html, day) {
  const $ = cheerio.load(html);
  const store = {};
  $('script:not([src])').each((_, el) => {
    const code = $(el).html() || '';
    if (code.includes('OAPASessions[')) runSessionScript(code, store);
  });

  // Day label + date from the tab strip
  let label = '', date = '';
  $('a.conference-day-tab').each((_, a) => {
    const href = $(a).attr('href') || '';
    if (new RegExp(`[?&]day=${day}(&|$)`).test(href)) {
      const t = clean($(a).text());
      const m = t.match(/^(.*?)\s*(\d{4}-\d{2}-\d{2})/);
      if (m) { label = m[1]; date = m[2]; }
    }
  });

  // Map session id -> round / theme / chair by walking the grid
  const placed = {};
  let round = '', themes = [];
  const table = $('table').filter((_, t) => $(t).find('.oapa-time-cell').length > 0).first();
  table.find('tr').each((_, tr) => {
    const $tr = $(tr);
    if ($tr.hasClass('schedule-section-header-row')) { round = clean($tr.text()); themes = []; return; }
    if ($tr.hasClass('schedule-room-themes')) {
      themes = $tr.children().slice(1).map((_, c) => {
        const t = clean($(c).text());
        const m = t.match(/^(.*?)\s*Chair:\s*(.*)$/);
        return m ? { theme: m[1], chair: m[2] } : { theme: t, chair: '' };
      }).get();
      return;
    }
    $tr.children().each((ci, cell) => {
      const $c = $(cell);
      const span = Number($c.attr('colspan') || 1);
      $c.find('script').each((_, sc) => {
        const m = ($(sc).html() || '').match(/OAPASessions\["([^"]+)"\]/);
        if (m) placed[m[1]] = { round, ...(span > 1 ? {} : (themes[ci - 1] || {})) };
      });
    });
  });

  const sessions = Object.values(store).map((s) => {
    const [start, end] = String(s.timeslot || '').split(/[–-]/).map(clean);
    const p = placed[s.sessionId] || {};
    return {
      id: `${day}-${s.sessionId}`,
      day: Number(day),
      start, end,
      title: clean(s.title),
      sub: clean(s.subtitle),
      room: clean(s.stream),
      paper: !!s.isManuscript,
      doi: s.doi || '',
      by: (s.authorDetails || []).slice().sort((a, b) => a.order - b.order).map((a) => [clean(a.name), clean(a.affiliation)]),
      abs: htmlToText(s.abstract) || htmlToText(s.description),
      round: p.round || '',
      theme: p.theme || '',
      chair: p.chair || '',
    };
  });

  if (!label && sessions.length) label = Object.values(store)[0].dayLabel || `Day ${day}`;
  return { day: { key: Number(day), label, date }, sessions };
}

const days = [];
let sessions = [];
for (const d of DAYS) {
  const html = await getHtml(d);
  const r = parseDay(html, d);
  console.log(`day ${d}: ${r.sessions.length} sessions (${r.day.label} ${r.day.date})`);
  days.push(r.day);
  sessions = sessions.concat(r.sessions);
}

if (sessions.length < 20) {
  console.error(`Only ${sessions.length} sessions found — page layout may have changed. Not overwriting data.`);
  process.exit(1);
}

const roomNum = (r) => Number((r.match(/Room (\d)/) || [0, 9])[1]);
sessions.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || roomNum(a.room) - roomNum(b.room));

const body = { source: BASE, timezone: 'Australia/Brisbane', days, sessions };
let prev = null;
try { prev = JSON.parse(await fs.readFile(OUT, 'utf8')); } catch {}
const same = prev && JSON.stringify({ ...prev, generated: undefined }) === JSON.stringify({ ...body, generated: undefined });
if (same) { console.log('No programme changes.'); process.exit(0); }

await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify({ generated: new Date().toISOString(), ...body }));
console.log(`Wrote ${sessions.length} sessions to ${OUT}`);
