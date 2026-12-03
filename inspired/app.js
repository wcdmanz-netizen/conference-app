/* inspirED ANZ 2026 — unofficial programme, people & wayfinding app. */
(() => {
  'use strict';
  const D = window.INSPIRED;
  const TZ = 10; // Brisbane, UTC+10, no DST
  const K = { star: 'insp26:starred', met: 'insp26:met', me: 'insp26:me', view: 'insp26:view', inst: 'insp26:installDismissed' };
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

  // Apply the running-late shift to every session, keeping the printed times for reference
  const DELAY = (D.delay && D.delay.minutes) || 0;
  const fmt = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  if (DELAY) D.sessions.forEach((s) => {
    s.printedStart = s.start; s.printedEnd = s.end;
    s.start = fmt(mins(s.start) + DELAY); s.end = fmt(mins(s.end) + DELAY);
  });
  const was = (s) => (DELAY && s.printedStart ? `<span class="was">was ${s.printedStart}</span>` : '');

  const st = {
    view: load(K.view, 'programme'),
    starred: new Set(load(K.star, [])),
    met: new Set(load(K.met, [])),
    me: load(K.me, { name: '', url: '' }),
    q: '',
    dest: null,       // place key
    pos: null, acc: null, heading: null, hasCompass: false,
    map: null, layers: {}, camStream: null, arOn: false,
  };

  // ---------- time ----------
  function now() {
    const o = new URLSearchParams(location.search).get('now');
    if (o) { const [d, t] = o.split('T'); return { date: d, min: mins(t || '00:00') }; }
    const b = new Date(Date.now() + TZ * 3600e3);
    return { date: b.toISOString().slice(0, 10), min: b.getUTCHours() * 60 + b.getUTCMinutes() };
  }
  const isToday = () => now().date === D.date;
  const statusOf = (s) => {
    const n = now();
    if (n.date > D.date) return 'past';
    if (n.date < D.date) return '';
    if (n.min >= mins(s.end)) return 'past';
    if (n.min >= mins(s.start)) return 'live';
    return '';
  };

  // ---------- helpers ----------
  const placeOf = (s) => D.places[s.place];
  const bldOf = (p) => D.buildings[p.building];
  const placeLine = (p) => `${bldOf(p).name} · Level ${p.level}${/^\d/.test(p.room) ? ` · Room ${p.room}` : ''}`;
  const roomShort = (p) => (/^\d/.test(p.room) ? `Room ${p.room}` : p.name);
  const plainName = (n) => n.replace(/^(Associate Professor|Professor|Dr)\s+/i, '').replace(/\s+OAM$/, '');
  const initials = (n) => plainName(n).split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const sessionsFor = (pid) => D.sessions.filter((s) => (s.people || []).includes(pid));
  const posterFor = (pid) => { const f = D.sessions.find((s) => s.posters); return f && f.posters.find((p) => p.people.includes(pid)); };
  const talkTitle = (pid) => { const p = posterFor(pid); if (p) return p.title; const s = sessionsFor(pid)[0]; return s ? s.title : ''; };

  // ---------- boot ----------
  function init() {
    document.querySelectorAll('.tabbar button').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
    $('#qrBtn').addEventListener('click', shareApp);
    $('#installBtn').addEventListener('click', doInstall);
    $('#installBtn').hidden = !canOfferInstall();
    matchMedia('(display-mode: standalone)').addEventListener?.('change', refreshInstallUI);
    $('#nowBtn').addEventListener('click', goNow);
    $('#backdrop').addEventListener('click', closeSheet);
    $('#arClose').addEventListener('click', closeAR);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (st.arOn) closeAR(); else closeSheet(); } });
    document.addEventListener('click', onClick);
    const top = $('.top');
    new ResizeObserver(() => document.documentElement.style.setProperty('--stick', top.offsetHeight + 'px')).observe(top);

    const h = location.hash;
    const m = h.match(/to=(\w+)/);
    if (m && D.places[m[1]]) { st.dest = m[1]; st.view = 'way'; }
    if (/people/.test(h)) st.view = 'people';
    show(st.view, true);
    if (st.view === 'programme' && isToday() && !$('#v-programme .install')) requestAnimationFrame(() => scrollToNow(false));
    setInterval(() => { if (st.view === 'programme') renderProgramme(true); }, 60e3);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  function show(view, first) {
    st.view = view; save(K.view, view);
    ['programme', 'people', 'way'].forEach((v) => { $('#v-' + v).hidden = v !== view; });
    document.querySelectorAll('.tabbar button').forEach((b) => b.toggleAttribute('aria-current', b.dataset.view === view));
    document.querySelectorAll('.tabbar button[aria-current]').forEach((b) => b.setAttribute('aria-current', 'page'));
    $('#nowBtn').hidden = view !== 'programme' || !isToday();
    if (view === 'programme') renderProgramme();
    if (view === 'people') renderPeople();
    if (view === 'way') openWay();
    if (!first) window.scrollTo({ top: 0 });
  }

  function onClick(e) {
    const t = e.target.closest('[data-star],[data-open],[data-person],[data-connect],[data-go],[data-dest]');
    if (!t) return;
    if (t.dataset.star) { e.stopPropagation(); toggleStar(t.dataset.star); return; }
    if (t.dataset.connect) { e.stopPropagation(); connect(t.dataset.connect); return; } // the <a> itself opens LinkedIn
    if (t.dataset.go) { e.stopPropagation(); closeSheet(); goTo(t.dataset.go); return; }
    if (t.dataset.dest) { setDest(t.dataset.dest); return; }
    if (t.dataset.person) { openPerson(t.dataset.person); return; }
    if (t.dataset.open) openSession(t.dataset.open);
  }

  // ---------- programme ----------
  const starIcon = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  const names = (s) => (s.people || []).map((p) => plainName(D.people[p].name)).join(', ');

  function card(s) {
    const p = placeOf(s);
    if (s.type === 'break') {
      return `<button class="plain" data-open="${s.id}"><span>${esc(s.title)}</span><span class="room">${esc(bldOf(p).name)} L${p.level}</span></button>`;
    }
    const on = st.starred.has(s.id);
    const who = s.type === 'fair' ? `${s.posters.length} posters · ${s.people.length} presenters` : names(s);
    return `<div class="card ${s.type === 'keynote' ? 'keynote' : ''} ${on ? 'starred' : ''}" data-open="${s.id}" role="button" tabindex="0">
      <div class="meta"><span class="room">${esc(roomShort(p))}</span><span>${esc(bldOf(p).name)} · L${p.level}</span>${s.label ? `<span class="kind">${esc(s.label)}</span>` : ''}</div>
      <h3>${esc(s.title)}</h3>${who ? `<p class="by">${esc(who)}</p>` : ''}
      ${s.type === 'workshop' ? `<button class="star" data-star="${s.id}" aria-pressed="${on}" aria-label="${on ? 'Unpick' : 'Pick'} this workshop">${starIcon(on)}</button>` : ''}
    </div>`;
  }

  // The session you should be heading to next (your picked workshop, or the plenary)
  function myNext() {
    const n = now(); if (!isToday()) return null;
    const upcoming = D.sessions.filter((s) => mins(s.end) > n.min);
    for (const s of upcoming) {
      if (s.type !== 'workshop') return s;
      const parallel = upcoming.filter((o) => o.start === s.start && o.type === 'workshop');
      const pick = parallel.find((o) => st.starred.has(o.id));
      return pick || { ...s, choose: true, title: `${s.label}s — pick one`, place: s.place };
    }
    return null;
  }

  function renderProgramme(quiet) {
    const y = window.scrollY;
    const slots = [];
    for (const s of D.sessions) {
      let slot = slots[slots.length - 1];
      if (!slot || slot.start !== s.start) { slot = { start: s.start, end: s.end, items: [] }; slots.push(slot); }
      slot.items.push(s);
    }
    let html = (DELAY && !(now().date > D.date) ? `<div class="delay" role="status"><b>⏱ Running ${DELAY} min late</b><span>${esc(D.delay.note)}</span></div>` : '') + installBanner();
    const nx = myNext();
    if (nx) {
      const live = statusOf(nx) === 'live';
      const p = placeOf(nx);
      html += `<section class="now"><h2>${live ? 'On now' : `Next · ${nx.start}`}</h2>
        <p>${esc(nx.choose ? `${nx.label}s — tap ☆ to pick yours` : nx.title)}</p>
        ${nx.choose ? '' : `<button class="go" data-go="${nx.place}">➜ Take me to ${esc(roomShort(p))}, ${esc(bldOf(p).name)}</button>`}</section>`;
    }
    let nextMarked = false;
    for (const slot of slots) {
      const stt = slot.items.map(statusOf);
      const live = stt.includes('live'), past = stt.every((x) => x === 'past');
      let badge = live ? '<span class="badge-live">NOW</span>' : '';
      if (!live && !past && !nextMarked && isToday()) { badge = '<span class="badge-next">NEXT</span>'; nextMarked = true; }
      const ws = slot.items.filter((s) => s.type === 'workshop');
      html += `<section class="slot ${past ? 'past' : ''}"><div class="slot-head"><time>${slot.start}–${slot.end}</time>${was(slot.items[0])}${ws.length > 1 ? `<span class="what">${ws.length} parallel · choose one</span>` : ''}${badge}</div>
        ${ws.length > 1 && !ws.some((s) => st.starred.has(s.id)) ? '<p class="pick-hint">Tap ☆ to pick your workshop — “Right now” will then guide you to it.</p>' : ''}
        ${slot.items.map(card).join('')}</section>`;
    }
    html += `<p class="foot">Unofficial app built from the printed inspirED ANZ 2026 programme. Map data © OpenStreetMap contributors.</p>`;
    $('#v-programme').innerHTML = html;
    bindInstallBanner();
    if (quiet) window.scrollTo({ top: y });
  }

  function toggleStar(id) {
    const s = D.sessions.find((x) => x.id === id);
    const was = st.starred.has(id);
    D.sessions.filter((o) => o.start === s.start && o.type === 'workshop').forEach((o) => st.starred.delete(o.id)); // one per slot
    if (!was) st.starred.add(id);
    save(K.star, [...st.starred]);
    toast(was ? 'Unpicked' : `Picked: ${roomShort(placeOf(s))}, ${bldOf(placeOf(s)).name}`);
    renderProgramme(true);
    if (!$('#sheet').hidden && $('#sheet').dataset.id === id) openSession(id);
  }

  function scrollToNow(smooth = true) {
    const lives = document.querySelectorAll('#v-programme .badge-live');
    const t = (lives.length ? lives[lives.length - 1] : $('#v-programme .badge-next'))?.closest('.slot');
    if (!t) return false;
    window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - $('.top').offsetHeight - 6, behavior: smooth ? 'smooth' : 'auto' });
    t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash');
    return true;
  }
  function goNow() {
    if (st.view !== 'programme') show('programme');
    if (!isToday()) { toast(now().date < D.date ? 'inspirED hasn’t started yet' : 'inspirED has finished'); return; }
    if (!scrollToNow()) toast('That’s a wrap for today');
  }

  // ---------- session sheet ----------
  function openSession(id) {
    const s = D.sessions.find((x) => x.id === id); if (!s) return;
    const p = placeOf(s);
    const on = st.starred.has(id);
    const people = (s.people || []).filter(() => !s.posters);
    let body = `<div class="when"><b>${s.start}–${s.end}</b>${DELAY ? `<span class="was">printed ${s.printedStart}–${s.printedEnd}</span>` : ''}<span class="room">${esc(roomShort(p))}</span><span>${esc(placeLine(p))}</span></div>
      <h2 id="sheetTitle">${esc(s.title)}</h2>
      ${s.abs ? `<p class="abs">${esc(s.abs)}</p>` : ''}
      <div class="actions">
        <button class="btn go" data-go="${s.place}">➜ Take me there</button>
        ${s.type === 'workshop' ? `<button class="btn ${on ? 'ghost' : ''}" data-star="${id}">${on ? '★ My pick' : '☆ Pick this one'}</button>` : ''}
      </div>`;
    if (people.length) body += `<h3>${people.length > 1 ? 'Speakers' : 'Speaker'}</h3>` + people.map(personRow).join('');
    if (s.posters) body += '<h3>Posters</h3>' + s.posters.map((po) => `<div class="poster"><b>${esc(po.title)}</b>${po.people.map(personRow).join('')}</div>`).join('');
    openSheet(body, id);
  }

  // ---------- people / LinkedIn ----------
  const liIcon = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.5h4V21H3zM9.5 9.5h3.8v1.6h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.2c0-1.3 0-2.9-1.8-2.9s-2 1.4-2 2.8V21h-4z"/></svg>';
  function personRow(pid) {
    const p = D.people[pid];
    const done = st.met.has(pid);
    return `<div class="person">
      <div class="avatar" aria-hidden="true">${esc(initials(p.name))}</div>
      <div class="who" data-person="${pid}"><b>${esc(p.name)}</b><span>${esc([p.role, p.org].filter(Boolean).join(', '))}</span></div>
      <a class="li-btn ${done ? 'done' : ''}" href="${esc(liUrl(pid))}" target="_blank" rel="noopener" data-connect="${pid}" aria-label="Open ${esc(plainName(p.name))}'s LinkedIn profile">${liIcon}${done ? 'Opened' : 'Connect'}</a>
    </div>`;
  }

  function inviteNote(pid) {
    const p = D.people[pid];
    const first = plainName(p.name).split(' ')[0];
    const t = talkTitle(pid);
    const topic = t ? `“${t.length > 70 ? t.slice(0, 67).replace(/\s+\S*$/, '') + '…' : t}”` : 'your session';
    const sign = st.me.name ? ` — ${st.me.name.split(' ')[0]}` : '';
    let note = `Hi ${first}, great to see ${topic} at inspirED in Brisbane today. I’d love to stay in touch${sign}`;
    if (note.length > 200) note = `Hi ${first}, great to hear you at inspirED in Brisbane today. I’d love to stay in touch${sign}`;
    return note; // LinkedIn invite notes are capped at 200 characters
  }

  const liUrl = (pid) => { const p = D.people[pid]; return p.li ? `https://www.linkedin.com/in/${p.li}/` : `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(plainName(p.name))}`; };
  function connect(pid) {
    const p = D.people[pid];
    try { navigator.clipboard.writeText(inviteNote(pid)).catch(() => {}); } catch {}
    st.met.add(pid); save(K.met, [...st.met]);
    toast(p.li ? `Opening ${plainName(p.name).split(' ')[0]}’s profile — tap Connect` : 'Opening a LinkedIn search…');
    setTimeout(() => {
      if (st.view === 'people') renderPeople(true);
      if (!$('#sheet').hidden) { const id = $('#sheet').dataset.id; if (id && id.startsWith('p:')) openPerson(id.slice(2)); else if (id && id !== 'me' && id !== 'share') openSession(id); }
    }, 400);
  }

  function openPerson(pid) {
    const p = D.people[pid];
    const ss = sessionsFor(pid); const po = posterFor(pid);
    const body = `<div class="when"><span class="avatar" style="width:52px;height:52px">${esc(initials(p.name))}</span></div>
      <h2 id="sheetTitle">${esc(p.name)}</h2>
      <p class="when">${esc([p.role, p.org].filter(Boolean).join(', '))}</p>
      ${p.bio ? `<p class="abs">${esc(p.bio)}</p>` : ''}
      <div class="actions"><a class="btn li" href="${esc(liUrl(pid))}" target="_blank" rel="noopener" data-connect="${pid}">${liIcon} ${p.li ? 'Open LinkedIn profile' : 'Find on LinkedIn'}</a></div>
      <p class="small">${p.li ? `Opens ${esc(plainName(p.name).split(' ')[0])}’s profile in LinkedIn — just tap Connect there.` : `We couldn’t find a confirmed profile, so this opens a LinkedIn search.`} A short invite note is copied too, if you want to add one.</p>
      <h3>At inspirED</h3>
      ${po ? `<div class="poster"><b>${esc(po.title)}</b><span>Use-case fair · ${D.sessions.find((x) => x.id === 'fair').start} · Room 400, Z Block L4</span></div>` : ''}
      ${ss.filter((s) => !s.posters).map(card).join('')}`;
    openSheet(body, 'p:' + pid);
  }

  const GROUPS = [
    ['Keynotes', ['ames', 'selvaratnam']],
    ['Morning workshops', ['gribble', 'wiese', 'lee', 'smits']],
    ['Afternoon workshops', ['palmer', 'riddle', 'bacon', 'pevy']],
    ['Panel: Relational Pedagogy in Practice', ['white', 'briese', 'kirubaharan', 'ma', 'vrbik']],
    ['Use-case fair', ['eberhard', 'dekel', 'courtnage', 'huf', 'wan', 'co', 'emery', 'minotti', 'huffman', 'pillay', 'nguyen', 'brotja']],
  ];
  function renderPeople(quiet) {
    const y = window.scrollY;
    const el = $('#v-people');
    const q = st.q.toLowerCase().trim();
    const hit = (pid) => { const p = D.people[pid]; return !q || [p.name, p.org, p.role, talkTitle(pid)].join(' ').toLowerCase().includes(q); };
    const metCount = st.met.size;
    let html = `<input class="searchbox" id="pq" type="search" placeholder="Search people, institutions, topics…" value="${esc(st.q)}" autocomplete="off">
      <div class="me"><h2>Your LinkedIn QR</h2>
        <p>${st.me.url ? 'Let people scan your code to connect with you in one tap.' : 'Add your LinkedIn link once, then anyone you meet can scan your code to connect.'}</p>
        <div class="row"><button class="btn li" id="myQr">${liIcon} ${st.me.url ? 'Show my code' : 'Set up my code'}</button>${metCount ? `<span class="small" style="align-self:center">You’ve reached out to ${metCount}.</span>` : ''}</div></div>`;
    for (const [label, ids] of GROUPS) {
      const list = ids.filter(hit);
      if (list.length) html += `<h2 class="group-h">${esc(label)}</h2>` + list.map(personRow).join('');
    }
    if (!GROUPS.some(([, ids]) => ids.some(hit))) html += '<p class="empty">No one matches.</p>';
    el.innerHTML = html;
    const inp = $('#pq', el);
    inp.addEventListener('input', () => { st.q = inp.value; renderPeople(true); const i = $('#pq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); });
    $('#myQr', el).addEventListener('click', myCode);
    if (quiet) window.scrollTo({ top: y });
  }

  function qrSvg(text) {
    try { const qr = qrcode(0, 'M'); qr.addData(text); qr.make(); return qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true }); } catch { return ''; }
  }
  function myCode(edit) {
    const me = st.me;
    if (!me.url || edit === true) {
      openSheet(`<h2 id="sheetTitle">Your LinkedIn code</h2>
        <p class="abs">In the LinkedIn app: tap your photo → View profile → ••• → Share via… → Copy link. Paste it here.</p>
        <label class="lbl" for="meUrl">Your LinkedIn profile link</label>
        <input class="field" id="meUrl" type="url" inputmode="url" placeholder="https://www.linkedin.com/in/your-name" value="${esc(me.url)}">
        <label class="lbl" for="meName">Your name (signs your invite notes)</label>
        <input class="field" id="meName" type="text" autocomplete="name" placeholder="e.g. David Gadsby" value="${esc(me.name)}">
        <div class="actions"><button class="btn li" id="meSave">Save</button></div>
        <p class="small">Saved only on this phone.</p>`, 'me');
      $('#meSave').addEventListener('click', () => {
        let url = $('#meUrl').value.trim();
        if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
        if (url && !/linkedin\.com\//i.test(url)) { toast('That doesn’t look like a LinkedIn link'); return; }
        st.me = { url, name: $('#meName').value.trim() }; save(K.me, st.me);
        if (url) myCode(); else closeSheet();
        if (st.view === 'people') renderPeople(true);
      });
      return;
    }
    openSheet(`<div class="share-app"><h2 id="sheetTitle">Scan to connect${me.name ? ` with ${esc(me.name.split(' ')[0])}` : ''}</h2>
      <p class="hint">Opens your LinkedIn profile on their phone.</p>
      <div class="qr" role="img" aria-label="QR code for your LinkedIn profile">${qrSvg(me.url)}</div>
      <p class="qr-url">${esc(me.url.replace(/^https?:\/\/(www\.)?/, ''))}</p>
      <div class="actions"><button class="btn ghost" id="meEdit">Edit</button></div></div>`, 'me');
    $('#meEdit').addEventListener('click', () => myCode(true));
    keepAwake();
  }

  // ---------- wayfinding ----------
  const R = 6371000, rad = Math.PI / 180, deg = 180 / Math.PI;
  function dist(a, b) {
    const dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function bearing(a, b) {
    const y = Math.sin((b[1] - a[1]) * rad) * Math.cos(b[0] * rad);
    const x = Math.cos(a[0] * rad) * Math.sin(b[0] * rad) - Math.sin(a[0] * rad) * Math.cos(b[0] * rad) * Math.cos((b[1] - a[1]) * rad);
    return (Math.atan2(y, x) * deg + 360) % 360;
  }
  const norm180 = (d) => ((d + 540) % 360) - 180;
  const fmtDist = (m) => (m < 950 ? `${Math.max(5, Math.round(m / 5) * 5)} m` : `${(m / 1000).toFixed(1)} km`);
  const outline = (b) => b.outline.split(' ').map((p) => { const [a, c] = p.split('/').map(Number); return [-27.47 + a, 153.02 + c]; });

  function target() {
    if (!st.dest) return null;
    const p = D.places[st.dest], b = bldOf(p);
    let ent = b.entrances[0];
    if (st.pos) ent = b.entrances.reduce((best, e) => (dist(st.pos, e) < dist(st.pos, best) ? e : best), b.entrances[0]);
    return { p, b, ent };
  }

  function goTo(placeKey) { st.dest = placeKey; show('way'); }
  function setDest(k) { st.dest = k; history.replaceState(null, '', `#to=${k}`); drawMap(); renderWay(); }

  function openWay() {
    if (!st.dest) { const n = myNext(); st.dest = n && !n.choose ? n.place : 'gibson'; }
    if (!st.map) {
      const mid = [-27.47699, 153.02805];
      st.map = L.map('map', { zoomControl: true, attributionControl: true }).setView(mid, 18);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(st.map);
      startGeo();
    }
    startCompass(); // tab tap is a user gesture, so iOS can ask for motion access here
    setTimeout(() => st.map.invalidateSize(), 50);
    drawMap(); renderWay();
  }

  function drawMap() {
    if (!st.map) return;
    const t = target();
    Object.values(st.layers).forEach((l) => l && st.map.removeLayer(l));
    st.layers = {};
    for (const [k, b] of Object.entries(D.buildings)) {
      const isT = t && t.b === b;
      st.layers['b' + k] = L.polygon(outline(b), { color: isT ? '#c98a00' : '#123c3f', weight: 2, fillColor: isT ? '#f2b632' : '#123c3f', fillOpacity: isT ? 0.45 : 0.18 }).addTo(st.map);
      st.layers['l' + k] = L.marker(b.center, { interactive: false, icon: L.divIcon({ className: '', html: `<div class="bld-label ${isT ? 'target' : ''}">${b.name}</div>`, iconSize: null, iconAnchor: [28, 10] }) }).addTo(st.map);
    }
    if (t) st.layers.ent = L.circleMarker(t.ent, { radius: 7, color: '#fff', weight: 3, fillColor: '#c98a00', fillOpacity: 1 }).bindTooltip('Entrance').addTo(st.map);
    if (st.pos) {
      st.layers.me = L.marker(st.pos, { interactive: false, icon: L.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(st.map);
      if (st.acc && st.acc < 200) st.layers.acc = L.circle(st.pos, { radius: st.acc, color: '#1a73e8', weight: 1, fillOpacity: 0.08 }).addTo(st.map);
      if (t && dist(st.pos, t.ent) < 3000) st.layers.line = L.polyline([st.pos, t.ent], { color: '#c98a00', weight: 4, dashArray: '6 8' }).addTo(st.map);
    }
  }
  let fitted = false;
  function fitOnce() {
    const t = target(); if (!t || !st.pos || fitted) return;
    if (dist(st.pos, t.ent) < 1500) { st.map.fitBounds(L.latLngBounds([st.pos, t.ent]).pad(0.35), { maxZoom: 19 }); fitted = true; }
  }

  function renderWay() {
    const t = target();
    const chips = Object.entries(D.places).map(([k, p]) => `<button class="chip" data-dest="${k}" aria-pressed="${k === st.dest}">${esc(p.name)}${p.building === 'B' ? '' : ''}</button>`).join('');
    let guide = '';
    if (t) {
      const d = st.pos ? dist(st.pos, t.ent) : null;
      const arrived = d != null && d < 25;
      const far = d != null && d > 3000;
      const line = d == null ? 'Finding your location…' : arrived ? `You’re at ${t.b.name}` : far ? `You’re ${fmtDist(d)} away` : `${fmtDist(d)} · about ${Math.max(1, Math.round(d / 75))} min walk`;
      guide = `<div class="guide"><div class="compass"><svg id="wayArrow" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6 86 86 50 68 14 86z"/></svg></div>
        <div><h2>${esc(t.p.name)}</h2><div class="dist" id="wayDist">${esc(line)}</div><p>${esc(placeLine(t.p))}</p></div></div>
        <div class="inside">${arrived ? '<b>You’ve arrived.</b> ' : `<b>When you reach ${esc(t.b.name)}:</b> `}${esc(t.p.inside)}</div>
        <div class="way-actions"><button class="btn go" id="arBtn">📷 Point my camera</button><button class="btn ghost" id="locBtn">◎ Centre on me</button></div>
        <p class="small">${st.hasCompass ? 'The arrow turns with your phone and points to the nearest entrance. Follow footpaths — it’s the direction, not the route.' : 'Tap “Point my camera” to turn on the compass arrow. Follow footpaths — it shows direction, not the route.'}${st.acc ? ` GPS accuracy ±${Math.round(st.acc)} m.` : ''}</p>`;
    }
    $('#wayPanel').innerHTML = `<div class="dest-chips">${chips}</div>${guide}`;
    const ar = $('#arBtn'); if (ar) ar.addEventListener('click', openAR);
    const lb = $('#locBtn'); if (lb) lb.addEventListener('click', () => { if (st.pos) st.map.setView(st.pos, 18); else toast('Still looking for your location'); });
    $('.dest-chips [aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    updateArrows();
  }

  // GPS
  let geoWatch = null;
  function startGeo() {
    if (!('geolocation' in navigator)) { toast('No location on this device'); return; }
    const demo = new URLSearchParams(location.search).get('at');
    if (demo) { const [a, b] = demo.split(',').map(Number); st.pos = [a, b]; st.acc = 8; onMove(); return; }
    if (geoWatch != null) return;
    geoWatch = navigator.geolocation.watchPosition((p) => {
      st.pos = [p.coords.latitude, p.coords.longitude]; st.acc = p.coords.accuracy; onMove();
    }, (err) => { if (err.code === 1) toast('Location is off — allow it for this site to get directions'); }, { enableHighAccuracy: true, maximumAge: 4000, timeout: 20000 });
  }
  let lastRender = 0;
  function onMove() {
    if (st.view !== 'way' && !st.arOn) return;
    drawMap(); fitOnce();
    if (Date.now() - lastRender > 1500) { lastRender = Date.now(); renderWay(); } else updateArrows();
  }

  // Compass (same method as Brisbane Lens)
  let compassOn = false;
  async function startCompass() {
    if (compassOn) return; compassOn = true;
    try { if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') { compassOn = false; if (st.arOn) toast('Motion access was declined — the arrow can’t turn with your phone'); return; } } } catch { compassOn = false; }
    let gotAbs = false;
    const smooth = (h) => { st.hasCompass = true; st.heading = st.heading == null ? h : (st.heading + norm180(h - st.heading) * 0.2 + 360) % 360; updateArrows(); };
    window.addEventListener('deviceorientationabsolute', (e) => { if (e.alpha == null) return; gotAbs = true; smooth(fromEuler(e.alpha, e.beta, e.gamma)); }, true);
    window.addEventListener('deviceorientation', (e) => {
      if (e.webkitCompassHeading != null) smooth((e.webkitCompassHeading + screenAngle()) % 360);
      else if (!gotAbs && e.absolute && e.alpha != null) smooth(fromEuler(e.alpha, e.beta, e.gamma));
    }, true);
  }
  const screenAngle = () => (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  function fromEuler(alpha, beta, gamma) {
    const a = alpha * rad, b = beta * rad, g = gamma * rad;
    const cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
    const m12 = -cB * sA, m22 = cA * cB, m13 = cG * sA * sB + cA * sG, m23 = sA * sG - cA * cG * sB;
    const east = -m13 + m12, north = -m23 + m22;
    if (Math.abs(east) + Math.abs(north) < 1e-6) return st.heading ?? 0;
    return ((Math.atan2(east, north) * deg + screenAngle()) % 360 + 360) % 360;
  }

  function updateArrows() {
    const t = target(); if (!t || !st.pos) return;
    const brg = bearing(st.pos, t.ent);
    const rel = st.hasCompass && st.heading != null ? norm180(brg - st.heading) : brg; // without compass: north-up
    const a = $('#wayArrow'); if (a) a.style.transform = `rotate(${rel}deg)`;
    if (st.arOn) renderAR(t, brg);
  }

  // AR camera view
  async function openAR() {
    startCompass(); startGeo();
    st.arOn = true; $('#ar').hidden = false; document.body.style.overflow = 'hidden';
    try {
      st.camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      const v = $('#cam'); v.srcObject = st.camStream; await v.play().catch(() => {});
    } catch { toast('Camera unavailable — the arrow still works'); }
    keepAwake();
    const t = target(); if (t && st.pos) renderAR(t, bearing(st.pos, t.ent)); else $('#arInfo').innerHTML = '<b>Finding you…</b><p>Allow location to get directions.</p>';
  }
  function closeAR() {
    st.arOn = false; $('#ar').hidden = true; document.body.style.overflow = '';
    if (st.camStream) { st.camStream.getTracks().forEach((x) => x.stop()); st.camStream = null; }
    renderWay();
  }
  function renderAR(t, brg) {
    const d = dist(st.pos, t.ent);
    const arrived = d < 25;
    const rel = st.heading != null ? norm180(brg - st.heading) : 0;
    $('#ar').classList.toggle('arrived', arrived);
    $('#arArrow').style.transform = `rotateX(52deg) rotateZ(${arrived ? 0 : rel}deg)`;
    const lab = $('#arLabel');
    const fov = 60; // approx horizontal camera view in portrait
    const inView = Math.abs(rel) < fov / 2;
    lab.style.left = `${50 + (Math.max(-fov / 2, Math.min(fov / 2, rel)) / (fov / 2)) * 42}%`;
    lab.style.opacity = st.heading == null || inView ? 1 : 0.35;
    lab.innerHTML = `${esc(t.b.name)} entrance<small>${esc(fmtDist(d))}</small>`;
    const turn = st.heading == null ? 'Hold your phone up and turn slowly' : Math.abs(rel) < 15 ? 'Straight ahead' : Math.abs(rel) > 150 ? 'Turn around' : rel > 0 ? `Turn right ${Math.round(rel)}°` : `Turn left ${Math.round(-rel)}°`;
    $('#arInfo').innerHTML = arrived
      ? `<b>You’re at ${esc(t.b.name)}</b><p>${esc(t.p.inside)}</p>`
      : `<b>${esc(turn)}</b><p>${esc(/^\d/.test(t.p.room) ? placeLine(t.p) : `${t.p.name} · ${placeLine(t.p)}`)} · ${esc(fmtDist(d))}${st.acc > 30 ? ` · GPS ±${Math.round(st.acc)} m` : ''}</p>`;
  }


  // ---------- add to home screen ----------
  const ua = navigator.userAgent;
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  // In-app browsers (LinkedIn, Teams, Gmail, Facebook…) can't add to the home screen
  const inAppBrowser = /FBAN|FBAV|Instagram|LinkedInApp|Line\/|Twitter|MicroMessenger|GSA\/|Teams|Outlook|; wv\)/i.test(ua);
  const iosOtherBrowser = isIOS && /CriOS|FxiOS|EdgiOS/.test(ua);
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; refreshInstallUI(); });
  window.addEventListener('appinstalled', () => { deferredPrompt = null; save(K.inst, true); toast('Installed — find inspirED on your home screen'); refreshInstallUI(); });
  const canOfferInstall = () => !isStandalone();
  function refreshInstallUI() {
    const b = $('#installBtn'); if (b) b.hidden = !canOfferInstall();
    if (st.view === 'programme') renderProgramme(true);
  }

  function installBanner() {
    if (!canOfferInstall() || load(K.inst, false)) return '';
    const one = !!deferredPrompt;
    return `<section class="install" aria-label="Add to home screen">
      <img src="apple-touch-icon.png" alt="" width="44" height="44">
      <div><b>Add inspirED to your home screen</b><span>Opens full screen, like an app — and works on patchy Wi-Fi.</span></div>
      <button class="btn go" id="instGo">${one ? 'Install' : 'Show me'}</button>
      <button class="inst-x" id="instX" aria-label="Not now">×</button>
    </section>`;
  }
  function bindInstallBanner() {
    const g = $('#instGo'); if (g) g.addEventListener('click', doInstall);
    const x = $('#instX'); if (x) x.addEventListener('click', () => { save(K.inst, true); renderProgramme(true); toast('You can still add it from the share button (top right)'); });
  }

  async function doInstall() {
    if (isStandalone()) { toast('You’re already using the installed app'); return; }
    if (deferredPrompt) {
      const p = deferredPrompt; deferredPrompt = null;
      p.prompt();
      try { const r = await p.userChoice; if (r.outcome === 'accepted') save(K.inst, true); } catch {}
      refreshInstallUI(); return;
    }
    installSteps();
  }

  const shareGlyph = '<svg viewBox="0 0 24 24" aria-hidden="true" class="glyph"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 10H6v10h12V10h-2" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/></svg>';
  const plusGlyph = '<svg viewBox="0 0 24 24" aria-hidden="true" class="glyph"><rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  function installSteps() {
    const url = appUrl();
    let steps, intro = '';
    if (inAppBrowser) {
      intro = `<p class="abs">You’ve opened this inside another app, which can’t add it to your home screen. Open it in ${isIOS ? 'Safari' : 'Chrome'} first:</p>`;
      steps = [
        `Tap <b>•••</b> (or the menu) in this app and choose <b>Open in ${isIOS ? 'Safari' : 'browser'}</b> — or copy the link below and paste it into ${isIOS ? 'Safari' : 'Chrome'}.`,
        'Then come back to this screen and tap <b>Show me</b> again.',
      ];
    } else if (isIOS) {
      steps = [
        `Tap the <b>Share</b> button ${shareGlyph} in ${iosOtherBrowser ? 'the address bar' : 'Safari’s toolbar'}. <span class="small">Can’t see it? Tap <b>•••</b> first.</span>`,
        `Scroll down and tap <b>Add to Home Screen</b> ${plusGlyph}`,
        'Leave <b>Open as Web App</b> on if you see it, then tap <b>Add</b>.',
      ];
    } else {
      steps = [
        `Tap the browser menu <b>⋮</b> (top right in Chrome, bottom in Samsung Internet${isAndroid ? '' : '; on a computer, look for the install icon at the right of the address bar'}).`,
        'Tap <b>Install app</b> or <b>Add to Home screen</b>.',
        'Tap <b>Install</b> / <b>Add</b> to confirm.',
      ];
    }
    openSheet(`<h2 id="sheetTitle">Add to your home screen</h2>${intro}
      <ol class="steps">${steps.map((t) => `<li>${t}</li>`).join('')}</ol>
      ${inAppBrowser ? `<div class="actions"><button class="btn go" id="instCopy">Copy link</button></div>` : ''}
      <p class="small">inspirED then opens full screen from its own icon, keeps your picked workshops and works on patchy Wi-Fi.</p>`, 'install');
    const c = $('#instCopy'); if (c) c.addEventListener('click', () => copy(url));
  }

  // ---------- sheet, share, toast ----------
  function openSheet(html, id) {
    const sh = $('#sheet');
    sh.dataset.id = id || '';
    sh.innerHTML = `<div class="grab"></div><button class="close" aria-label="Close">×</button>${html}`;
    sh.hidden = false; $('#backdrop').hidden = false; sh.scrollTop = 0;
    document.body.style.overflow = 'hidden';
    $('.close', sh).addEventListener('click', closeSheet);
  }
  function closeSheet() { $('#sheet').hidden = true; $('#backdrop').hidden = true; if (!st.arOn) document.body.style.overflow = ''; $('#sheet').dataset.id = ''; }

  function appUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }
  function shareApp() {
    const url = appUrl();
    openSheet(`<div class="share-app"><h2 id="sheetTitle">Share this app</h2>
      <p class="hint">Hold this up for someone to scan with their phone camera.</p>
      <div class="qr" role="img" aria-label="QR code linking to ${esc(url)}">${qrSvg(url)}</div>
      <p class="qr-url">${esc(url.replace(/^https?:\/\//, ''))}</p>
      <div class="actions"><button class="btn go" id="shareLink">Share link</button><button class="btn ghost" id="copyLink">Copy link</button></div>
      ${canOfferInstall() ? '<div class="actions"><button class="btn ghost" id="shareInstall">📲 Add to my home screen</button></div>' : ''}</div>`, 'share');
    const si = $('#shareInstall'); if (si) si.addEventListener('click', doInstall);
    $('#shareLink').addEventListener('click', async () => { if (navigator.share) { try { await navigator.share({ title: 'inspirED ANZ 2026', url }); return; } catch {} } copy(url); });
    $('#copyLink').addEventListener('click', () => copy(url));
    keepAwake();
  }
  async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Link copied'); } catch { prompt('Copy this link', t); } }
  function keepAwake() { try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch {} }
  let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 3200); }

  document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card[data-open]')) { e.preventDefault(); openSession(e.target.dataset.open); } });
  init();
})();
