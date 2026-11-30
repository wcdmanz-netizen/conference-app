/* ASCILITE 2026 programme app — unofficial. Data: data/programme.json (scraped by GitHub Action). */
(() => {
  'use strict';

  const TZ_OFFSET_H = 10;             // Brisbane is UTC+10 all year (no DST)
  const STORE_KEY = 'ascilite26:starred';
  const VIEW_KEY = 'ascilite26:view';
  const $ = (sel, el = document) => el.querySelector(sel);

  const state = {
    data: null,
    byId: new Map(),
    view: null,          // day number or 'mine'
    room: 'all',
    theme: '',
    query: '',
    searching: false,
    starred: new Set(load(STORE_KEY, [])),
  };

  function load(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mins = (t) => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + m; };
  const roomsOf = (s) => (s.room.match(/Room \d/g) || []).map((r) => Number(r.slice(5)));
  const shortRoom = (s) => {
    const r = roomsOf(s);
    if (!r.length) return s.room && !/conference/i.test(s.room) ? s.room : '';
    if (r.length >= 4) return 'Plenary';
    return r.map((n) => `Room ${n}`).join(' + ');
  };
  const isPlenary = (s) => !roomsOf(s).length || roomsOf(s).length >= 4;
  const authorLine = (s) => s.by.map((a) => a[0]).join(', ');

  // ---- Time (Brisbane wall clock). Override with ?now=2026-11-30T11:10 for testing.
  function brisbaneNow() {
    const o = new URLSearchParams(location.search).get('now');
    if (o) { const [d, t] = o.split('T'); return { date: d, min: mins(t || '00:00') }; }
    const b = new Date(Date.now() + TZ_OFFSET_H * 3600e3);
    return { date: b.toISOString().slice(0, 10), min: b.getUTCHours() * 60 + b.getUTCMinutes() };
  }
  const dayInfo = (n) => state.data.days.find((d) => d.key === n);
  function dayShort(d) {
    if (!d.date) return d.label;
    const dt = new Date(d.date + 'T12:00:00Z');
    return dt.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  }

  // ---- Boot
  async function init() {
    try {
      const res = await fetch('data/programme.json', { cache: 'no-cache' });
      state.data = await res.json();
    } catch (e) {
      $('#main').innerHTML = '<p class="empty">Couldn’t load the programme. Check your connection and refresh.</p>';
      return;
    }
    state.data.sessions.forEach((s) => state.byId.set(s.id, s));
    // drop stars for sessions that no longer exist
    state.starred.forEach((id) => { if (!state.byId.has(id)) state.starred.delete(id); });

    const now = brisbaneNow();
    const today = state.data.days.find((d) => d.date === now.date);
    const saved = load(VIEW_KEY, null);
    const hashDay = (location.hash.match(/d=(\w+)/) || [])[1];
    state.view = hashDay ? (hashDay === 'mine' ? 'mine' : Number(hashDay))
      : today ? today.key
      : saved != null ? saved
      : (state.data.days.find((d) => d.key === 1) || state.data.days[0]).key;

    bindChrome();
    renderTabs();
    render();
    renderFooter();
    const sid = (location.hash.match(/s=([\w-]+)/) || [])[1];
    if (sid && state.byId.has(sid)) openSheet(sid, false);
    else if (!hashDay && isToday(state.view)) requestAnimationFrame(() => scrollToNow(false));
    setInterval(() => { if (!state.searching && state.view !== 'mine') render(true); }, 60e3);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  function bindChrome() {
    const top = $('.top');
    const setStick = () => document.documentElement.style.setProperty('--stick', top.offsetHeight + 'px');
    new ResizeObserver(setStick).observe(top); setStick();

    $('#searchBtn').addEventListener('click', openSearch);
    $('#qrBtn').addEventListener('click', openShareApp);
    $('#nowBtn').addEventListener('click', goToNow);
    $('#searchClose').addEventListener('click', closeSearch);
    let t;
    $('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.query = e.target.value; render(); }, 120); });
    $('#backdrop').addEventListener('click', closeSheet);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { if (!$('#sheet').hidden) closeSheet(); else if (state.searching) closeSearch(); }
      if (e.key === '/' && !state.searching && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); openSearch(); }
    });
    window.addEventListener('popstate', () => {
      const sid = (location.hash.match(/s=([\w-]+)/) || [])[1];
      if (!sid && !$('#sheet').hidden) closeSheet(false);
    });
    // Delegated clicks for cards / stars
    document.addEventListener('click', (e) => {
      const star = e.target.closest('[data-star]');
      if (star) { e.stopPropagation(); toggleStar(star.dataset.star); return; }
      const open = e.target.closest('[data-open]');
      if (open) { openSheet(open.dataset.open); return; }
      const who = e.target.closest('[data-who]');
      if (who) { closeSheet(); openSearch(who.dataset.who); }
    });
  }

  // ---- Tabs & filters
  function renderTabs() {
    const tabs = state.data.days.map((d) => {
      const label = d.key === 0 ? 'Pre-conf' : `Day ${d.key}`;
      return `<button class="day-tab" role="tab" aria-selected="${state.view === d.key}" data-day="${d.key}"><b>${label}</b><small>${esc(dayShort(d))}</small></button>`;
    });
    const n = state.starred.size;
    tabs.push(`<button class="day-tab" role="tab" aria-selected="${state.view === 'mine'}" data-day="mine"><b>★ Mine${n ? `<span class="count">${n}</span>` : ''}</b><small>My schedule</small></button>`);
    $('#days').innerHTML = tabs.join('');
    $('#days').querySelectorAll('.day-tab').forEach((b) => b.addEventListener('click', () => {
      state.view = b.dataset.day === 'mine' ? 'mine' : Number(b.dataset.day);
      state.theme = '';
      save(VIEW_KEY, state.view);
      history.replaceState(null, '', `#d=${state.view}`);
      if (state.searching) closeSearch(false);
      renderTabs(); render(); window.scrollTo({ top: 0 });
    }));
  }

  function renderFilters(daySessions) {
    const f = $('#filters');
    if (state.view === 'mine' || state.searching) { f.innerHTML = ''; return; }
    const rooms = [...new Set(daySessions.filter((s) => s.paper || !isPlenary(s)).flatMap(roomsOf))].sort();
    const themes = [...new Set(daySessions.map((s) => s.theme).filter(Boolean))].sort();
    if (state.theme && !themes.includes(state.theme)) state.theme = '';
    const chip = (val, label) => `<button class="chip" data-room="${val}" aria-pressed="${String(state.room) === String(val)}">${label}</button>`;
    f.innerHTML = `<div class="filters-inner">
      ${chip('all', 'All rooms')}${rooms.map((r) => chip(r, `Room ${r}`)).join('')}
      ${themes.length ? `<label class="chip sel"><select id="themeSel" aria-label="Filter by theme"><option value="">All themes</option>${themes.map((t) => `<option ${t === state.theme ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>` : ''}
    </div>`;
    f.querySelectorAll('[data-room]').forEach((b) => b.addEventListener('click', () => {
      state.room = b.dataset.room === 'all' ? 'all' : Number(b.dataset.room);
      render(); afterFilter();
      const active = $(`[data-room="${state.room}"]`, $('#filters'));
      if (active) active.scrollIntoView({ inline: 'center', block: 'nearest' });
    }));
    const sel = $('#themeSel', f);
    if (sel) sel.addEventListener('change', () => { state.theme = sel.value; render(); afterFilter(); });
  }

  // ---- Main render
  function render(quiet) {
    const main = $('#main');
    updateNowBtn();
    const y = window.scrollY;
    if (state.searching) { renderFilters([]); main.innerHTML = renderSearch(); return; }
    if (state.view === 'mine') { renderFilters([]); main.innerHTML = renderMine(); bindMine(); return; }
    const all = state.data.sessions.filter((s) => s.day === state.view);
    renderFilters(all);
    const shown = all.filter((s) => {
      if (state.room !== 'all' && !isPlenary(s) && !roomsOf(s).includes(state.room)) return false;
      if (state.theme && s.paper && s.theme !== state.theme) return false;
      if (state.theme && !s.paper && !isPlenary(s)) return false;
      return true;
    });
    main.innerHTML = renderNow(shown) + renderTimeline(shown, state.view);
    if (quiet) window.scrollTo({ top: y });
  }

  // After changing a filter: if it's today, land on what's on now/next; otherwise the top of the day.
  function afterFilter() {
    if (isToday(state.view) && scrollToNow(false)) return;
    window.scrollTo({ top: 0 });
  }
  const isToday = (dayKey) => dayInfo(dayKey)?.date === brisbaneNow().date;
  function todayDay() { return state.data.days.find((d) => d.date === brisbaneNow().date); }

  // Scroll so the live (or next) slot sits just under the sticky header. Returns true if it found one.
  function scrollToNow(smooth = true) {
    const lives = document.querySelectorAll('#main .slot-head .live');
    const target = (lives.length ? lives[lives.length - 1] : $('#main .slot-head .next'))?.closest('.slot');
    if (!target) return false;
    const head = $('.top').offsetHeight;
    window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - head - 6, behavior: smooth ? 'smooth' : 'auto' });
    target.classList.remove('flash'); void target.offsetWidth; target.classList.add('flash');
    return true;
  }

  function goToNow() {
    if (state.searching) closeSearch(false);
    closeSheet();
    const t = todayDay();
    if (!t) {
      const first = state.data.days[0], last = state.data.days[state.data.days.length - 1];
      toast(brisbaneNow().date < first.date ? 'The conference hasn’t started yet' : 'The conference has finished');
      return;
    }
    if (state.view !== t.key) {
      state.view = t.key; state.theme = ''; save(VIEW_KEY, state.view);
      history.replaceState(null, '', `#d=${state.view}`);
      renderTabs(); render();
    }
    if (!scrollToNow()) { toast('Nothing more on today'); window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); }
  }

  function updateNowBtn() {
    const btn = $('#nowBtn');
    if (btn) btn.hidden = !todayDay() || state.searching;
  }

  function slotStatus(dayKey, start, end) {
    const now = brisbaneNow();
    const d = dayInfo(dayKey);
    if (!d || !d.date) return '';
    if (now.date > d.date) return 'past';
    if (now.date < d.date) return '';
    if (now.min >= mins(end)) return 'past';
    if (now.min >= mins(start)) return 'live';
    return '';
  }

  function renderNow(all) {
    const now = brisbaneNow();
    const d = dayInfo(state.view);
    if (!d || d.date !== now.date) return '';
    const live = all.filter((s) => mins(s.start) <= now.min && now.min < mins(s.end));
    const upcoming = all.filter((s) => mins(s.start) > now.min);
    const nextStart = upcoming.length ? Math.min(...upcoming.map((s) => mins(s.start))) : null;
    const next = upcoming.filter((s) => mins(s.start) === nextStart);
    const item = (s) => `<button class="now-item ${state.starred.has(s.id) ? 'starred' : ''}" data-open="${s.id}"><b>${esc(shortRoom(s) || s.start)}${state.starred.has(s.id) ? ' ★' : ''}</b>${esc(s.title)}</button>`;
    const block = (title, list) => list.length ? `<h2>${title}</h2><div class="now-list">${list.map(item).join('')}</div>` : '';
    const mineNext = upcoming.filter((s) => state.starred.has(s.id)).sort((a, b) => mins(a.start) - mins(b.start))[0];
    const html = block('On now', live) + block(`Next · ${next[0] ? next[0].start : ''}`, next) +
      (mineNext && !next.includes(mineNext) ? block(`Your next · ${mineNext.start}`, [mineNext]) : '');
    return html ? `<section class="now" aria-label="What's on now">${html}</section>` : '';
  }

  function renderTimeline(list, dayKey) {
    if (!list.length) return '<p class="empty">Nothing matches these filters.</p>';
    const slots = [];
    for (const s of list) {
      let slot = slots[slots.length - 1];
      if (!slot || slot.start !== s.start) { slot = { start: s.start, end: s.end, items: [] }; slots.push(slot); }
      slot.items.push(s);
      if (mins(s.end) > mins(slot.end)) slot.end = s.end;
    }
    let lastRound = '';
    let nextMarked = false;
    const out = [];
    for (const slot of slots) {
      const roundOf = slot.items.find((s) => s.paper && s.round);
      if (roundOf && roundOf.round !== lastRound) { lastRound = roundOf.round; out.push(`<h2 class="round">${esc(lastRound)}</h2>`); }
      const st = slotStatus(dayKey, slot.start, slot.end);
      let badge = st === 'live' ? '<span class="live">NOW</span>' : '';
      if (!st && !nextMarked && dayInfo(dayKey)?.date === brisbaneNow().date) { badge = '<span class="next">NEXT</span>'; nextMarked = true; }
      out.push(`<section class="slot ${st === 'past' ? 'past' : ''}"><div class="slot-head"><time>${slot.start}–${slot.end}</time>${badge}</div>${slot.items.map(card).join('')}</section>`);
    }
    return out.join('');
  }

  const starIcon = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;

  function card(s, opts = {}) {
    const on = state.starred.has(s.id);
    const room = shortRoom(s);
    if (!s.paper && !s.by.length && isPlenary(s) && !/keynote|panel|symposium|workshop|ajet/i.test(s.title)) {
      const detail = s.abs || s.sub;
      return `<button class="plain ${detail ? 'has-detail' : ''}" ${detail ? `data-open="${s.id}"` : 'tabindex="-1"'}>${opts.time ? `<span>${s.start}</span>` : ''}${esc(s.title)}${room && room !== 'Plenary' ? ` <span class="room">${esc(room)}</span>` : ''}</button>`;
    }
    const who = s.by.length ? authorLine(s) : s.sub;
    const dur = mins(s.end) - mins(s.start);
    return `<div class="card ${on ? 'starred' : ''}" data-open="${s.id}" role="button" tabindex="0">
      <div class="meta">${opts.time ? `<b>${opts.dayLabel ? esc(opts.dayLabel) + ' · ' : ''}${s.start}–${s.end}</b>` : ''}${room ? `<span class="room">${esc(room)}</span>` : ''}<span>${dur} min</span>${s.theme ? `<span class="theme">${esc(s.theme)}</span>` : ''}${opts.clash ? '<span class="clash">Clash</span>' : ''}</div>
      <h3>${opts.hl ? opts.hl(s.title) : esc(s.title)}</h3>
      ${who ? `<p class="by">${opts.hl ? opts.hl(who) : esc(who)}</p>` : ''}
      <button class="star" data-star="${s.id}" aria-pressed="${on}" aria-label="${on ? 'Remove from' : 'Add to'} my schedule">${starIcon(on)}</button>
    </div>`;
  }
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card[data-open]')) { e.preventDefault(); openSheet(e.target.dataset.open); }
  });

  // ---- My schedule
  function clashesFor(list) {
    const c = new Set();
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.day === b.day && mins(a.start) < mins(b.end) && mins(b.start) < mins(a.end)) { c.add(a.id); c.add(b.id); }
    }
    return c;
  }
  function renderMine() {
    const list = [...state.starred].map((id) => state.byId.get(id)).filter(Boolean)
      .sort((a, b) => a.day - b.day || mins(a.start) - mins(b.start));
    if (!list.length) return `<p class="empty">Tap the ☆ on any session to build your schedule.<br>It’s saved on this device.</p>`;
    const clashes = clashesFor(list);
    let html = `<div class="mine-actions">
      <button class="btn accent" id="icsAll">Add all to calendar (.ics)</button>
      <button class="btn ghost" id="shareMine">Share my picks</button>
    </div>`;
    if (clashes.size) html += `<p class="hint">⚠ ${clashes.size} sessions overlap — tap one to see what else is on at that time.</p>`;
    for (const d of state.data.days) {
      const items = list.filter((s) => s.day === d.key);
      if (!items.length) continue;
      html += `<h2 class="round">${esc(d.label)} · ${esc(dayShort(d))}</h2>` + items.map((s) => card(s, { time: true, clash: clashes.has(s.id) })).join('');
    }
    return html;
  }
  function bindMine() {
    const ics = $('#icsAll');
    if (ics) ics.addEventListener('click', () => downloadIcs([...state.starred].map((id) => state.byId.get(id)).filter(Boolean), 'ascilite-2026-my-schedule.ics'));
    const sh = $('#shareMine');
    if (sh) sh.addEventListener('click', () => {
      const ids = [...state.starred].join(',');
      shareUrl(`${location.origin}${location.pathname}#picks=${ids}`, 'My ASCILITE 2026 picks');
    });
  }
  // import shared picks
  function importPicks() {
    const m = location.hash.match(/picks=([\w,-]+)/);
    if (!m) return;
    const ids = m[1].split(',').filter((id) => state.byId.has(id));
    const fresh = ids.filter((id) => !state.starred.has(id));
    if (fresh.length && confirmToast(`Added ${fresh.length} shared sessions to your schedule`)) {
      fresh.forEach((id) => state.starred.add(id)); save(STORE_KEY, [...state.starred]);
    }
    history.replaceState(null, '', '#d=mine'); state.view = 'mine';
  }
  function confirmToast(msg) { toast(msg); return true; }

  function toggleStar(id) {
    if (state.starred.has(id)) { state.starred.delete(id); toast('Removed from your schedule'); }
    else {
      state.starred.add(id);
      const s = state.byId.get(id);
      const clash = [...state.starred].map((x) => state.byId.get(x)).filter((o) => o && o.id !== id && o.day === s.day && mins(o.start) < mins(s.end) && mins(s.start) < mins(o.end));
      toast(clash.length ? `Added — clashes with “${clash[0].title.slice(0, 40)}…”` : 'Added to your schedule');
    }
    save(STORE_KEY, [...state.starred]);
    renderTabs(); render(true);
    if (!$('#sheet').hidden) { const open = $('#sheet').dataset.id; if (open) openSheet(open, false); }
  }

  // ---- Search
  function openSearch(prefill) {
    state.searching = true;
    $('#searchBar').hidden = false; $('.top').hidden = true;
    const q = $('#q'); if (typeof prefill === 'string') { q.value = prefill; state.query = prefill; }
    q.focus(); render(); window.scrollTo({ top: 0 });
  }
  function closeSearch(rerender = true) {
    state.searching = false; state.query = ''; $('#q').value = '';
    $('#searchBar').hidden = true; $('.top').hidden = false;
    if (rerender) render();
  }
  function renderSearch() {
    const terms = state.query.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
    if (!terms.length) return '<p class="hint">Search every session across all days — try a name, an institution (“Otago”), or a topic (“feedback”, “belonging”).</p>';
    const hay = (s) => (s._hay ||= [s.title, s.sub, s.by.map((a) => a.join(' ')).join(' '), s.abs, s.theme, s.room, s.chair].join(' ').toLowerCase());
    const res = state.data.sessions.filter((s) => terms.every((t) => hay(s).includes(t)));
    const score = (s) => terms.reduce((n, t) => n + (s.title.toLowerCase().includes(t) ? 3 : 0) + (s.by.some((a) => a.join(' ').toLowerCase().includes(t)) ? 2 : 0), 0);
    res.sort((a, b) => score(b) - score(a) || a.day - b.day || mins(a.start) - mins(b.start));
    const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    const hl = (txt) => esc(txt).replace(re, '<mark>$1</mark>');
    if (!res.length) return '<p class="empty">No sessions match.</p>';
    return `<p class="hint">${res.length} result${res.length === 1 ? '' : 's'}</p>` +
      res.slice(0, 150).map((s) => card(s, { time: true, dayLabel: dayShort(dayInfo(s.day)), hl })).join('');
  }

  // ---- Detail sheet
  function openSheet(id, push = true) {
    const s = state.byId.get(id); if (!s) return;
    const d = dayInfo(s.day);
    const on = state.starred.has(id);
    const room = shortRoom(s) || s.room;
    const alts = state.data.sessions.filter((o) => o.day === s.day && o.id !== s.id && o.paper &&
      mins(o.start) < mins(s.end) && mins(s.start) < mins(o.end));
    const paras = (s.abs || '').split(/\n\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('');
    const sheet = $('#sheet');
    sheet.dataset.id = id;
    sheet.innerHTML = `<div class="grab"></div><button class="close" aria-label="Close">×</button>
      <div class="when"><b>${esc(d.label)} · ${esc(dayShort(d))}</b><span>${s.start}–${s.end}</span>${room ? `<span class="room">${esc(room)}</span>` : ''}</div>
      <h2 id="sheetTitle">${esc(s.title)}</h2>
      ${s.theme || s.chair || (s.paper && s.round) ? `<p class="theme-line">${[s.paper && s.round, s.theme, s.chair && 'Chair: ' + s.chair].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
      ${s.sub && !s.by.length ? `<p><b>${esc(s.sub)}</b></p>` : ''}
      ${s.by.length ? `<ul class="authors">${s.by.map((a) => `<li><button data-who="${esc(a[0])}">${esc(a[0])}</button>${a[1] ? ` <span>· ${esc(a[1])}</span>` : ''}</li>`).join('')}</ul>` : ''}
      <div class="actions">
        <button class="btn ${on ? 'ghost' : 'accent'}" data-star="${id}">${on ? '★ In my schedule' : '☆ Add to my schedule'}</button>
        <button class="btn ghost" id="shareOne">Share</button>
        <button class="btn ghost" id="icsOne">Calendar</button>
        ${s.doi ? `<a class="btn ghost" href="https://doi.org/${esc(s.doi)}" target="_blank" rel="noopener">Read paper ↗</a>` : ''}
      </div>
      ${paras ? `<div class="abstract">${paras}</div>` : ''}
      ${alts.length ? `<div class="alts"><h3>Also on at this time</h3>${alts.map((o) => card(o, { time: true })).join('')}</div>` : ''}`;
    $('#backdrop').hidden = false; sheet.hidden = false; sheet.scrollTop = 0;
    document.body.style.overflow = 'hidden';
    $('.close', sheet).addEventListener('click', () => closeSheet());
    $('#shareOne').addEventListener('click', () => shareUrl(`${location.origin}${location.pathname}#s=${id}`, s.title));
    $('#icsOne').addEventListener('click', () => downloadIcs([s], `ascilite-${id}.ics`));
    $('.close', sheet).focus({ preventScroll: true });
    if (push) history.pushState({ s: id }, '', `#s=${id}`);
  }
  function closeSheet(pop = true) {
    $('#sheet').hidden = true; $('#backdrop').hidden = true; document.body.style.overflow = '';
    $('#sheet').dataset.id = '';
    if (pop && location.hash.includes('s=')) history.replaceState(null, '', `#d=${state.view}`);
  }

  // ---- Share the app (QR code)
  function appUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }
  function openShareApp() {
    const url = appUrl();
    let svg = '';
    try {
      const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
      svg = qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
    } catch { svg = ''; }
    const sheet = $('#sheet');
    sheet.dataset.id = '';
    sheet.innerHTML = `<div class="grab"></div><button class="close" aria-label="Close">×</button>
      <div class="share-app">
        <h2 id="sheetTitle">Share this app</h2>
        <p class="hint">Hold this up for someone to scan with their phone camera.</p>
        <div class="qr" role="img" aria-label="QR code linking to ${esc(url)}">${svg || '<p>QR code unavailable</p>'}</div>
        <p class="qr-url">${esc(url.replace(/^https?:\/\//, ''))}</p>
        <div class="actions">
          <button class="btn accent" id="shareAppLink">Share link</button>
          <button class="btn ghost" id="copyAppLink">Copy link</button>
        </div>
      </div>`;
    $('#backdrop').hidden = false; sheet.hidden = false; sheet.scrollTop = 0;
    document.body.style.overflow = 'hidden';
    $('.close', sheet).addEventListener('click', () => closeSheet());
    $('#shareAppLink').addEventListener('click', () => shareUrl(url, 'ASCILITE 2026 programme'));
    $('#copyAppLink').addEventListener('click', async () => { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { prompt('Copy this link', url); } });
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); } catch {}
  }

  // ---- Share / calendar / toast
  async function shareUrl(url, title) {
    if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { prompt('Copy this link', url); }
  }
  function icsTime(date, hm) {
    const [y, mo, d] = date.split('-').map(Number); const [h, m] = hm.split(':').map(Number);
    return new Date(Date.UTC(y, mo - 1, d, h - TZ_OFFSET_H, m)).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }
  const icsEsc = (t) => String(t).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  function fold(line) { const out = []; while (line.length > 74) { out.push(line.slice(0, 74)); line = ' ' + line.slice(74); } out.push(line); return out.join('\r\n'); }
  function downloadIcs(list, filename) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const ev = list.map((s) => {
      const d = dayInfo(s.day);
      const desc = [s.by.map((a) => a[0]).join(', '), s.doi ? `https://doi.org/${s.doi}` : '', s.abs ? s.abs.slice(0, 900) : ''].filter(Boolean).join('\n\n');
      return ['BEGIN:VEVENT', `UID:${s.id}@ascilite2026-app`, `DTSTAMP:${stamp}`, `DTSTART:${icsTime(d.date, s.start)}`, `DTEND:${icsTime(d.date, s.end)}`,
        `SUMMARY:${icsEsc(s.title)}`, `LOCATION:${icsEsc((shortRoom(s) || s.room) + ' · ASCILITE 2026, Brisbane')}`, `DESCRIPTION:${icsEsc(desc)}`, 'END:VEVENT'].map(fold).join('\r\n');
    });
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ascilite2026-app//EN', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

  function renderFooter() {
    const g = state.data.generated ? new Date(state.data.generated) : null;
    const ago = g ? Math.round((Date.now() - g) / 60000) : null;
    const when = ago == null ? '' : ago < 2 ? 'just now' : ago < 120 ? `${ago} min ago` : g.toLocaleString('en-AU', { timeZone: 'Australia/Brisbane', dateStyle: 'medium', timeStyle: 'short' });
    $('#foot').innerHTML = `Unofficial programme viewer. Data from the <a href="${esc(state.data.source)}?day=1" target="_blank" rel="noopener">official ASCILITE 2026 programme</a>${when ? `, refreshed ${when}` : ''}. Your schedule stays on this device.`;
  }

  // picks import has to run after data loads
  const _init = init;
  (async () => { await _init(); if (state.data) { importPicks(); renderTabs(); render(); } })();
})();
