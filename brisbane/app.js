/* Brisbane Lens — a light, location-based AR explorer.
   Camera feed + GPS + compass: places float in the direction they really are. */
(() => {
  'use strict';
  const D = window.BRIS;
  const P = D.places;
  const byId = Object.fromEntries(P.map((p) => [p.id, p]));
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const STORE = 'brisLens:v1';
  const NEAR_M = 150;
  const HFOV = 52, VFOV = 70; // approximate rear-camera field of view, portrait

  // ---------- state ----------
  let save = load();
  const st = {
    pos: null, acc: null, heading: null, pitch: 90, range: 1500, view: 'ar',
    camStream: null, wantCam: true, map: null, mapMarkers: {}, meMarker: null,
    costFilter: 'all', manualHeading: 0, nearToasted: new Set(), hasOrientation: false
  };
  function load() { try { return JSON.parse(localStorage.getItem(STORE)) || { who: '', s: {}, demo: false }; } catch { return { who: '', s: {}, demo: false }; } }
  function persist() { try { localStorage.setItem(STORE, JSON.stringify(save)); } catch {} if (typeof scheduleSync === 'function') scheduleSync(); }
  const rec = (id) => (save.s[id] ||= {});
  const points = () => Object.values(save.s).reduce((n, r) => n + (r.stamp ? 10 : 0) + (r.quiz ? 5 : 0) + (r.look ? 5 : 0), 0)
    + Object.entries(save.m || {}).reduce((n, [id, m]) => n + (m.steps || 0) * 5 + (m.done ? ((D.missions || []).find((x) => x.id === id)?.bonus || 0) : 0), 0);
  const stampCount = () => Object.values(save.s).filter((r) => r.stamp).length;

  // ---------- geo maths ----------
  const R = 6371000, rad = Math.PI / 180, deg = 180 / Math.PI;
  function dist(a, b) {
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function bearing(a, b) {
    const y = Math.sin((b.lng - a.lng) * rad) * Math.cos(b.lat * rad);
    const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lng - a.lng) * rad);
    return (Math.atan2(y, x) * deg + 360) % 360;
  }
  const norm180 = (d) => ((d + 540) % 360) - 180;
  const fmtDist = (m) => (m == null ? '' : m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 9500 ? 1 : 0)} km`);
  const walkMins = (m) => Math.max(1, Math.round(m / 80));
  const costLabel = (c) => ['Free', 'Low cost', 'Paid'][c];
  const costCls = (c) => ['free', 'cheap', 'paid'][c];
  const here = () => (save.demo ? D.home : st.pos);
  const distTo = (p) => (here() ? dist(here(), p) : null);

  // ---------- welcome ----------
  // ---------- invites + crew (no server: links carry the data) ----------
  save.crew ||= {};
  save.dev ||= Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const newCrewId = () => Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 6);
  const qs = new URLSearchParams(location.search);
  const clean = (n) => String(n || '').replace(/[<>&"]/g, '').trim().slice(0, 24);
  const b64e = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64d = (s) => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
  const inviter = clean(qs.get('from'));
  let incoming = null;
  if (qs.get('p')) {
    try {
      const d = b64d(qs.get('p')); const n = clean(d.n);
      if (n) {
        incoming = { n, s: (d.s || []).filter((id) => byId[id]), pts: +d.pts || 0, t: +d.t || Date.now() };
        if (n.toLowerCase() !== String(save.who || '').toLowerCase()) {
          const old = save.crew[n.toLowerCase()];
          if (!old || old.t <= incoming.t) save.crew[n.toLowerCase()] = incoming;
          persist();
        }
      }
    } catch {}
  }
  const crewParam = String(qs.get('crew') || '').replace(/[^a-z0-9]/gi, '').slice(0, 20);
  if (crewParam && crewParam !== save.crew_id) { save.crew_id = crewParam; save.live = {}; }
  // keep the crew in the address so "Add to Home Screen" saves an app that opens on the right crew
  {
    const keep = new URLSearchParams();
    if (save.crew_id) keep.set('crew', save.crew_id);
    if (inviterRaw()) keep.set('from', inviterRaw());
    const q = keep.toString();
    if (location.search !== (q ? `?${q}` : '')) history.replaceState(null, '', location.pathname + (q ? `?${q}` : ''));
  }
  function inviterRaw() { return clean(qs.get('from')); }
  if (inviter && !localStorage.getItem(STORE + ':seen')) {
    $('#invite').hidden = false; $('#invite').innerHTML = `👋 <b>${inviter}</b> invited you to explore Brisbane with the crew.`;
    if (!save.crew[inviter.toLowerCase()]) { save.crew[inviter.toLowerCase()] = { n: inviter, s: [], pts: 0, t: 0 }; }
  }
  $('#who').value = save.who || '';
  $('#start').addEventListener('click', () => begin(true));
  $('#skipAR').addEventListener('click', () => begin(false));
  if (localStorage.getItem(STORE + ':seen') && save.who) {
    $('#start').textContent = `Keep exploring, ${save.who}`;
  }
  if (incoming && localStorage.getItem(STORE + ':seen')) {
    $('#invite').hidden = false; $('#invite').innerHTML = `🏆 <b>${incoming.n}</b>'s score is on your crew board now.`;
    st.openPassport = true;
  }

  async function begin(withAR, quiet) {
    if (!quiet) {
      const n = clean($('#who').value);
      if (!n) { $('#who').focus(); $('#who').placeholder = 'Pop your name in first'; return; }
      save.who = n;
    }
    localStorage.setItem(STORE + ':seen', '1');
    persist();
    pointer(false);
    $('#welcome').hidden = true; $('#tabs').hidden = false;
    st.wantCam = withAR;
    await askOrientation();
    startGeo();
    renderList(); renderPassport(); renderMissions();
    show(st.openPassport ? 'passport' : withAR ? 'ar' : 'map');
    st.syncNow && st.syncNow();
    requestAnimationFrame(loop);
  }

  // ---------- sensors ----------
  async function askOrientation() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') { toast('Motion access denied — drag the view to look around'); return; }
      }
    } catch { /* not a user gesture or unsupported */ }
    let gotAbs = false;
    const smooth = (h) => {
      if (st.heading == null) { st.heading = h; return; }
      st.heading = (st.heading + norm180(h - st.heading) * 0.18 + 360) % 360;
    };
    window.addEventListener('deviceorientationabsolute', (e) => {
      if (e.alpha == null) return;
      gotAbs = true; st.hasOrientation = true;
      smooth(fromEuler(e.alpha, e.beta, e.gamma));
      st.pitch = st.pitch + ((e.beta ?? 90) - st.pitch) * 0.2;
    }, true);
    window.addEventListener('deviceorientation', (e) => {
      if (e.webkitCompassHeading != null) { // iOS
        st.hasOrientation = true;
        smooth((e.webkitCompassHeading + screenAngle()) % 360);
        st.pitch = st.pitch + ((e.beta ?? 90) - st.pitch) * 0.2;
      } else if (!gotAbs && e.absolute && e.alpha != null) {
        st.hasOrientation = true;
        smooth(fromEuler(e.alpha, e.beta, e.gamma));
        st.pitch = st.pitch + ((e.beta ?? 90) - st.pitch) * 0.2;
      }
    }, true);
  }
  const screenAngle = () => (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  // Compass heading of the direction the back camera points (W3C DeviceOrientation spec method).
  function fromEuler(alpha, beta, gamma) {
    const a = alpha * rad, b = beta * rad, g = gamma * rad;
    const cA = Math.cos(a), sA = Math.sin(a), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
    const rA = -cA * sG - sA * sB * cG, rB = -sA * sG + cA * sB * cG;
    let h = Math.atan(rA / rB);
    if (rB < 0) h += Math.PI; else if (rA < 0) h += 2 * Math.PI;
    return (h * deg + screenAngle()) % 360;
  }

  function startGeo() {
    if (!('geolocation' in navigator)) { setStatus('No GPS on this device — try Demo mode in Passport'); return; }
    navigator.geolocation.watchPosition((p) => {
      st.pos = { lat: p.coords.latitude, lng: p.coords.longitude }; st.acc = p.coords.accuracy;
      onMove();
    }, (err) => {
      setStatus(err.code === 1 ? 'Location blocked — allow it in settings, or use Demo mode' : 'Still looking for GPS…');
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }

  function onMove() {
    const h = here(); if (!h) return;
    const far = dist(h, D.home) > 60000;
    if (far && !save.demo) setStatus('You\'re not in Brisbane — turn on Demo mode in Passport to try it');
    else {
      const near = nearest();
      setStatus(near ? `${near.p.short}: ${fmtDist(near.d)}${st.acc && !save.demo ? ` · ±${Math.round(st.acc)} m` : ''}` : 'Ready');
    }
    // arrival nudges
    for (const p of P) {
      const d = dist(h, p);
      if (d < NEAR_M && !rec(p.id).stamp && !st.nearToasted.has(p.id) && !save.demo) {
        st.nearToasted.add(p.id);
        toast(`${p.emoji} You're at ${p.short}! Tap it to collect the stamp`);
        if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
      }
    }
    if (st.view === 'list') renderList();
    updateMapMe();
    if (st.guide) guideMove();
    missionMove();
  }
  function nearest() {
    let best = null;
    for (const p of P) { const d = distTo(p); if (d != null && (!best || d < best.d)) best = { p, d }; }
    return best;
  }

  // ---------- camera ----------
  async function startCam() {
    if (!st.wantCam || st.camStream) return;
    if (!navigator.mediaDevices?.getUserMedia) { toast('No camera access here — showing the virtual sky'); return; }
    try {
      st.camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      const v = $('#cam'); v.srcObject = st.camStream; await v.play().catch(() => {});
    } catch { toast('Camera unavailable — showing the virtual sky'); st.wantCam = false; }
  }
  function stopCam() { if (st.camStream) { st.camStream.getTracks().forEach((t) => t.stop()); st.camStream = null; $('#cam').srcObject = null; } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCam(); else if (st.view === 'ar') startCam(); });

  // ---------- AR render ----------
  const pinsEl = $('#pins');
  const pinEls = {};
  for (const p of P) {
    const b = document.createElement('button');
    b.className = `pin ${costCls(p.cost)}${p.featured ? ' featured' : ''}`;
    b.innerHTML = `<span class="bubble"><span class="em">${p.emoji}</span><span><span class="nm">${p.short}</span><span class="ds"></span></span></span><span class="stem"></span>`;
    b.addEventListener('click', () => openPlace(p.id));
    b.style.display = 'none';
    pinsEl.appendChild(b); pinEls[p.id] = b;
  }
  const radar = $('#radar');
  const cone = document.createElement('div'); cone.className = 'cone'; radar.appendChild(cone);
  const radarDots = {};
  for (const p of P) { const d = document.createElement('div'); d.className = 'dot'; radar.appendChild(d); radarDots[p.id] = d; }

  // drag-to-look when there's no compass (desktop / denied)
  let dragX = null;
  $('#ar').addEventListener('pointerdown', (e) => { if (!st.hasOrientation && !e.target.closest('.pin,.range')) dragX = e.clientX; });
  window.addEventListener('pointermove', (e) => { if (dragX != null) { st.manualHeading = (st.manualHeading - (e.clientX - dragX) * 0.25 + 360) % 360; dragX = e.clientX; } });
  window.addEventListener('pointerup', () => { dragX = null; });

  $$('.range button').forEach((b) => b.addEventListener('click', () => {
    st.range = +b.dataset.r; $$('.range button').forEach((x) => x.classList.toggle('on', x === b));
    toast(st.range >= 12000 ? 'Showing everything' : `Showing places within ${fmtDist(st.range)}`);
  }));

  function loop() {
    if (st.view === 'ar') drawAR();
    requestAnimationFrame(loop);
  }
  function drawAR() {
    const W = innerWidth, H = innerHeight - 64;
    const heading = st.hasOrientation && st.heading != null ? st.heading : st.manualHeading;
    const pitch = st.hasOrientation ? st.pitch : 90;
    $('#headingTxt').textContent = `${Math.round(heading)}° ${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(heading / 45) % 8]}`;
    const pxH = W / HFOV, pxV = H / VFOV;
    const horizonY = H / 2 + (pitch - 90) * pxV;
    $('#horizon').style.top = `${horizonY}px`;
    const h = here();
    let left = 0, right = 0;
    const vis = [];
    for (const p of P) {
      const el = pinEls[p.id], dot = radarDots[p.id];
      if (!h) { el.style.display = 'none'; dot.style.display = 'none'; continue; }
      const d = dist(h, p), br = bearing(h, p), diff = norm180(br - heading);
      // radar (up = the way you're facing)
      const rr = Math.min(1, d / st.range) * 48;
      dot.style.display = d <= st.range ? '' : 'none';
      dot.style.left = `${52 + Math.sin(diff * rad) * rr}px`; dot.style.top = `${52 - Math.cos(diff * rad) * rr}px`;
      dot.classList.toggle('done', !!rec(p.id).stamp);
      if (st.guide && p.id !== st.guide.id) { el.style.display = 'none'; continue; }
      if (d > st.range && !st.guide) { el.style.display = 'none'; continue; }
      if (Math.abs(diff) > HFOV / 2 + 6) { el.style.display = 'none'; diff < 0 ? left++ : right++; continue; }
      vis.push({ p, d, x: Math.min(W - 78, Math.max(78, W / 2 + diff * pxH)) });
    }
    // stack overlapping labels into lanes; nearer places sit lower and larger
    vis.sort((a, b) => a.d - b.d);
    const lanes = [];
    for (const v of vis) {
      let lane = 0;
      while ((lanes[lane] || []).some((x) => Math.abs(x - v.x) < 130)) lane++;
      (lanes[lane] ||= []).push(v.x);
      const scale = Math.max(0.72, Math.min(1.1, 1.15 - Math.log10(Math.max(v.d, 50)) * 0.12));
      const y = horizonY - 70 - lane * 62 + Math.min(40, 60 / Math.log10(Math.max(v.d, 20)));
      const el = v.p && pinEls[v.p.id];
      el.style.display = '';
      el.style.zIndex = String(1000 - Math.round(v.d / 10));
      el.style.transform = `translate(${v.x}px, ${y}px) translate(-50%, -100%) scale(${scale})`;
      el.classList.toggle('done', !!rec(v.p.id).stamp);
      el.classList.toggle('target', !!st.guide && st.guide.id === v.p.id);
      el.classList.toggle('near', v.d < NEAR_M && !rec(v.p.id).stamp);
      el.querySelector('.ds').textContent = `${fmtDist(v.d)} · ${costLabel(v.p.cost)}`;
    }
    if (st.guide) drawGuide(heading);
    $('#edgeL').textContent = left ? `‹ ${left}` : '';
    $('#edgeR').textContent = right ? `${right} ›` : '';
  }
  function setStatus(t) { $('#status').textContent = t; }

  // ---------- AR guide: follow the walking route with a floating arrow ----------
  // Walking route from the FOSSGIS OSRM foot router (OpenStreetMap data); straight line if unavailable.
  async function fetchRoute(from, to) {
    const u = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(u, { signal: ctl.signal }); clearTimeout(tm);
      const j = await r.json();
      const c = j?.routes?.[0]?.geometry?.coordinates;
      if (c && c.length > 1) return { path: c.map(([lng, lat]) => ({ lat, lng })), routed: true };
    } catch {}
    return { path: [from, to], routed: false };
  }
  async function startGuide(id) {
    const p = byId[id], h = here();
    if (!h) { toast('Waiting for your location…'); return; }
    st.guide = { id, path: [h, p], idx: 0, routed: false, arrived: false, started: Date.now() };
    $('#ar').classList.add('guiding'); document.body.classList.add('guiding'); $('#guide').hidden = false;
    $('#gEmoji').textContent = p.emoji; $('#gName').textContent = p.name; $('#gMeta').textContent = 'Finding a walking route…';
    show('ar');
    const r = await fetchRoute(h, p);
    if (!st.guide || st.guide.id !== id) return;
    // make sure the path ends at the place itself
    const last = r.path[r.path.length - 1];
    if (dist(last, p) > 15) r.path.push({ lat: p.lat, lng: p.lng });
    Object.assign(st.guide, { path: r.path, routed: r.routed, idx: 0 });
    if (!r.routed) toast('No route found — pointing straight there');
    drawRouteOnMap(); guideMove();
  }
  function endGuide() {
    st.guide = null; $('#ar').classList.remove('guiding'); document.body.classList.remove('guiding'); $('#guide').hidden = true;
    if (st.routeLine) { st.routeLine.remove(); st.routeLine = null; }
  }
  $('#gEnd').addEventListener('click', endGuide);
  $('#gCam').addEventListener('click', () => {
    if (st.camStream) { stopCam(); st.wantCam = false; toast('Camera off — just the arrow'); }
    else { st.wantCam = true; startCam(); }
    $('#gCam').textContent = st.wantCam ? '📷 Camera' : '📷 Off';
  });
  // advance along the route: snap to the nearest vertex ahead, then aim ~25 m further on
  function guideMove() {
    const g = st.guide, h = here(); if (!g || !h) return;
    let best = g.idx, bd = Infinity;
    for (let i = g.idx; i < Math.min(g.path.length, g.idx + 40); i++) { const d = dist(h, g.path[i]); if (d < bd) { bd = d; best = i; } }
    g.idx = best;
    let t = best; while (t < g.path.length - 1 && dist(h, g.path[t]) < 25) t++;
    g.next = g.path[t];
    let remain = dist(h, g.path[best]);
    for (let i = best; i < g.path.length - 1; i++) remain += dist(g.path[i], g.path[i + 1]);
    g.remain = remain;
    const p = byId[g.id], toPlace = dist(h, p);
    // the turn after the next waypoint, for "turn left/right ahead" hints
    let k = t; while (k < g.path.length - 1 && dist(g.path[t], g.path[k]) < 20) k++;
    g.turn = t < g.path.length - 1 && k > t ? norm180(bearing(g.path[t], g.path[k]) - bearing(h, g.path[t])) : 0;
    g.turnIn = dist(h, g.path[t]);
    if (!g.arrived && (toPlace < 35 || (toPlace < NEAR_M && remain < 40))) {
      g.arrived = true; if (navigator.vibrate) navigator.vibrate([80, 60, 80, 60, 200]);
      toast(`${p.emoji} You've arrived at ${p.short}!`);
      setTimeout(() => { endGuide(); if (!missionArrive(p.id)) openPlace(p.id); }, 1600);
    }
    $('#gMeta').textContent = `${fmtDist(remain)} · ~${walkMins(remain)} min walk${g.routed ? '' : ' (straight line)'}`;
  }
  function drawGuide(heading) {
    const g = st.guide, h = here(); if (!g || !h || !g.next) return;
    const diff = norm180(bearing(h, g.next) - heading);
    const arrow = $('#gArrow');
    arrow.style.transform = `rotateX(58deg) rotateZ(${diff}deg)`;
    arrow.classList.toggle('off', Math.abs(diff) > 60);
    arrow.classList.toggle('arrived', g.arrived);
    let hint;
    if (g.arrived) hint = '🎉 You\'re here!';
    else if (Math.abs(diff) > 150) hint = '↩︎ Turn around';
    else if (diff < -35) hint = '⬅︎ Turn left';
    else if (diff > 35) hint = 'Turn right ➡︎';
    else if (g.turnIn < 40 && Math.abs(g.turn) > 40) hint = `${g.turn < 0 ? '⬅︎ Left' : 'Right ➡︎'} in ${fmtDist(Math.max(5, g.turnIn))}`;
    else hint = `⬆︎ Straight on · ${fmtDist(g.remain)}`;
    $('#gHint').textContent = hint;
  }
  function drawRouteOnMap() {
    if (!st.map || !st.guide) return;
    if (st.routeLine) st.routeLine.remove();
    st.routeLine = L.polyline(st.guide.path.map((p) => [p.lat, p.lng]), { color: '#7b5cd6', weight: 6, opacity: .85 }).addTo(st.map);
  }

  // ---------- missions ----------
  const MISSIONS = D.missions || [];
  const missionById = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
  save.m ||= {};
  const mstate = (id) => (save.m[id] ||= { step: 0, steps: 0, done: false, active: false, walked: 0 });
  const activeMission = () => MISSIONS.find((m) => save.m[m.id]?.active && !save.m[m.id]?.done);
  function renderMissions() {
    $('#missions').innerHTML = MISSIONS.map((m) => {
      const s = save.m[m.id]; const pct = s ? (s.done ? 100 : Math.round((s.step / m.steps.length) * 100)) : 0;
      return `<button class="mission" data-mid="${m.id}"><h4>${m.emoji} ${m.title}${s?.done ? ' ✓' : ''}</h4><p>${s?.done ? 'Complete! Tap to see it again.' : s?.active ? `Step ${s.step + 1} of ${m.steps.length}: ${m.steps[s.step].title}` : m.when}</p><div class="prog"><span style="width:${pct}%"></span></div></button>`;
    }).join('');
    $$('#missions .mission').forEach((b) => b.addEventListener('click', () => openMission(b.dataset.mid)));
    updateMissionBar();
  }
  function updateMissionBar() {
    const m = activeMission(), bar = $('#missionBar');
    if (!m) {
      const fresh = MISSIONS.find((x) => !save.m[x.id]?.done && !save.m[x.id]?.active);
      bar.hidden = !fresh; bar.dataset.fresh = fresh ? fresh.id : '';
      if (fresh) bar.innerHTML = `${fresh.emoji} New mission: ${fresh.title}<small>Tap to see the quest</small>`;
      return;
    }
    bar.dataset.fresh = '';
    const s = save.m[m.id], step = m.steps[s.step];
    bar.hidden = false;
    bar.innerHTML = `${m.emoji} ${m.title} · ${s.step + 1}/${m.steps.length}<small>${step.title}${step.type === 'walk' ? ` · ${Math.min(step.metres, Math.round(s.walked))}/${step.metres} m` : ''}</small>`;
  }
  $('#missionBar').addEventListener('click', () => { const m = activeMission(); const id = m ? m.id : $('#missionBar').dataset.fresh; if (id) openMission(id); });

  function openMission(id) {
    const m = missionById[id], s = mstate(id);
    const stepsHTML = `<ol class="steps">${m.steps.map((st_, i) => {
      const cls = s.done || i < s.step ? 'done' : (s.active && i === s.step ? 'now' : '');
      const where = st_.type === 'place' ? `${byId[st_.place].emoji} ${byId[st_.place].name}` : `🚶 walk ${st_.metres} m`;
      return `<li class="${cls}"><span class="n">${cls === 'done' ? '✓' : i + 1}</span><span><b>${st_.title}</b><small>${where}</small></span></li>`;
    }).join('')}</ol>`;
    if (s.done) {
      openSheet(`<h2>${m.emoji} ${m.title}: complete!</h2><p>Finished ${new Date(s.finishedAt).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })}. +${m.bonus} bonus points, and the ${m.emoji} badge on the crew board.</p>${stepsHTML}
        <div class="actions"><button class="btn" id="mRedo">Play again</button></div>`);
      $('#mRedo').addEventListener('click', () => { save.m[id] = { step: 0, steps: 0, done: false, active: true, walked: 0 }; persist(); openMission(id); });
      return;
    }
    if (!s.active) {
      openSheet(`<h2>${m.emoji} ${m.title}</h2><p class="tag">${m.when}</p><p>${m.intro}</p>${stepsHTML}
        <p class="fine">Each of you plays on your own phone; finish it to earn the ${m.emoji} badge on the crew board.</p>
        <div class="actions"><button class="btn go" id="mStart">Start the quest</button></div>`);
      $('#mStart').addEventListener('click', () => { s.active = true; s.step = 0; s.walked = 0; s.startedAt = Date.now(); persist(); renderMissions(); openMission(id); });
      return;
    }
    const step = m.steps[s.step];
    const target = step.type === 'place' ? byId[step.place] : m.steps.slice(s.step + 1).map((x) => x.place && byId[x.place]).find(Boolean);
    const d = target ? distTo(target) : null;
    openSheet(`<h2>${m.emoji} Step ${s.step + 1} of ${m.steps.length}: ${step.title}</h2>${stepsHTML}
      <div class="box"><p style="margin:0">${step.task}</p>
        ${step.type === 'walk' ? `<div class="walkbar"><span style="width:${Math.min(100, (s.walked / step.metres) * 100)}%"></span></div><small>${Math.round(s.walked)} of ${step.metres} m walked</small>` : ''}
        ${target && step.type === 'place' && d != null ? `<p class="fine" style="margin:8px 0 0">${fmtDist(d)} away · unlocks within ${step.radius} m</p>` : ''}</div>
      <div class="box challenge"><h3>🎯 Challenge</h3><p style="margin:0">${step.challenge}</p></div>
      <div class="actions">
        ${target ? `<button class="btn go" id="mGuide">🧭 Guide me${step.type === 'walk' ? ` toward ${target.short}` : ''}</button>` : ''}
        ${target ? `<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${target.lat},${target.lng}&travelmode=walking">Google Maps</a>` : ''}
      </div>
      <div class="actions"><button class="btn stampit" id="mDone">${step.type === 'place' ? 'We\'re here ✓' : 'Done ✓'}</button></div>
      <p class="fine"><button class="linkish" id="mQuit">Stop this quest</button></p>`);
    $('#mGuide')?.addEventListener('click', () => { closeSheet(); startGuide(target.id); });
    $('#mDone').addEventListener('click', () => completeStep(id));
    if (!tipSeen('here')) setTimeout(() => coach([TIPS.here], 'here'), 450);
    $('#mQuit').addEventListener('click', () => { s.active = false; persist(); closeSheet(); renderMissions(); toast('Quest paused. Pick it up from Places'); });
  }
  function completeStep(id) {
    const m = missionById[id], s = mstate(id), step = m.steps[s.step];
    if (step.type === 'place' && !rec(step.place).stamp) { rec(step.place).stamp = new Date().toISOString(); rec(step.place).by = save.who; }
    s.steps = Math.max(s.steps || 0, s.step + 1);
    if (navigator.vibrate) navigator.vibrate([60, 40, 120]);
    if (s.step + 1 >= m.steps.length) {
      s.done = true; s.active = false; s.finishedAt = Date.now(); persist();
      celebrate({ emoji: m.emoji, short: `${m.title} done!` }); refreshMapIcons(); renderMissions();
      setTimeout(() => openMission(id), 2600);
      return;
    }
    s.step++; s.walked = 0; s.lastPos = null; s.nearShown = false; persist(); refreshMapIcons(); renderMissions();
    toast(`✓ ${step.title}: next up, ${m.steps[s.step].title}`);
    openMission(id);
  }
  // guide arrival at a mission place completes that step
  function missionArrive(placeId) {
    const m = activeMission(); if (!m) return false;
    const s = save.m[m.id], step = m.steps[s.step];
    if (step.type === 'place' && step.place === placeId) { completeStep(m.id); return true; }
    return false;
  }
  function missionMove() {
    const m = activeMission(), h = here(); if (!m || !h) return;
    const s = save.m[m.id], step = m.steps[s.step];
    if (step.type === 'place') {
      if (dist(h, byId[step.place]) <= step.radius && !st.guide && !s.nearShown) {
        s.nearShown = true; toast(`${byId[step.place].emoji} You've made it! Tap "We're here" to tick it off`);
        openMission(m.id);
      }
    } else if (step.type === 'walk') {
      if (s.lastPos && (st.acc == null || st.acc < 60 || save.demo)) {
        const d = dist(s.lastPos, h);
        if (d > 3 && d < 150) s.walked = (s.walked || 0) + d;
      }
      s.lastPos = { lat: h.lat, lng: h.lng };
      if (s.walked >= step.metres) { toast('🚶 Walk done!'); completeStep(m.id); }
      persist(); updateMissionBar();
    }
  }

  // ---------- coach tips (shown once each) ----------
  const TIPS = {
    lens: { k: 'Tip 1 of 3', target: null, phone: true, h: 'Hold it up and turn slowly',
      p: 'Hold your phone upright, like taking a photo, and turn on the spot. The labels sit over the real places in the direction they are. Tap one to learn about it.' },
    quest: { k: 'Tip 2 of 3', target: '#missionBar', h: 'This bar is your quest',
      p: 'Tap it to see the current step. Inside, <b>🧭 Guide me</b> turns on a big arrow that walks you there. The camera is optional.' },
    here: { k: 'Tip 3 of 3', target: '#mDone', h: 'GPS being slow? Tap this',
      p: '<b>We\'re here ✓</b> ticks a stop off straight away, so nobody stands around waiting for the dot to catch up.' }
  };
  const tipSeen = (k) => !!localStorage.getItem(`${STORE}:tip:${k}`);
  const markTip = (k) => localStorage.setItem(`${STORE}:tip:${k}`, '1');
  function maybeLensTips() {
    if (!$('#welcome').hidden || st.guide || $('.coach')) return;
    const list = [];
    if (!tipSeen('lens')) list.push(['lens', TIPS.lens]);
    if (!tipSeen('quest') && !$('#missionBar').hidden) list.push(['quest', TIPS.quest]);
    if (list.length) setTimeout(() => runCoach(list), 900);
  }
  function coach(tips, key) { runCoach(tips.map((t) => [key, t])); }
  function runCoach(list) {
    if (!list.length || $('.coach')) return;
    let i = 0;
    const wrap = document.createElement('div'); wrap.className = 'coach';
    wrap.innerHTML = '<div class="spot"></div><div class="tip" role="dialog" aria-live="polite"></div>';
    document.body.appendChild(wrap);
    const spot = $('.spot', wrap), tip = $('.tip', wrap);
    const step = () => {
      const [key, t] = list[i]; markTip(key);
      const el = t.target && $(t.target);
      const r = el && !el.hidden && el.offsetParent !== null ? el.getBoundingClientRect() : null;
      if (r && r.width) {
        Object.assign(spot.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
        spot.classList.remove('none');
      } else { spot.removeAttribute('style'); spot.classList.add('none'); }
      const last = i === list.length - 1;
      tip.innerHTML = `${t.phone ? '<div class="phone" aria-hidden="true">📱</div>' : ''}<div class="k">${t.k}</div><h3>${t.h}</h3><p>${t.p}</p>
        <div class="row">${last ? '<span></span>' : '<button class="skip">Skip tips</button>'}<button class="btn primary">${last ? 'Got it' : 'Next'}</button></div>`;
      // place the bubble away from the highlighted element
      const below = r && r.top < innerHeight / 2;
      tip.style.top = r ? (below ? `${Math.min(r.bottom + 22, innerHeight - 260)}px` : 'auto') : '22%';
      tip.style.bottom = r && !below ? `${innerHeight - r.top + 22}px` : 'auto';
      $('.btn', tip).addEventListener('click', () => { if (last) wrap.remove(); else { i++; step(); } });
      $('.skip', tip)?.addEventListener('click', () => { Object.keys(TIPS).forEach(markTip); wrap.remove(); });
    };
    step();
  }
  $('#tipsAgain').addEventListener('click', () => {
    Object.keys(TIPS).forEach((k) => localStorage.removeItem(`${STORE}:tip:${k}`));
    show('ar'); toast('Tips will show again as you go');
  });

  // ---------- views ----------
  $$('#tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.v)));
  function show(v) {
    st.view = v;
    $$('.view').forEach((x) => { x.hidden = x.id !== v; });
    $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    if (v === 'ar') { startCam(); maybeLensTips(); } else stopCam();
    if (v === 'map') { initMap(); drawRouteOnMap(); }
    if (v === 'list') { renderList(); renderMissions(); }
    if (v === 'passport') { renderPassport(); st.syncNow && st.syncNow(); }
  }

  // ---------- map ----------
  function initMap() {
    if (st.map) { setTimeout(() => st.map.invalidateSize(), 50); return; }
    if (!window.L) { $('#leaflet').innerHTML = '<p style="padding:20px">Map needs an internet connection.</p>'; return; }
    st.map = L.map('leaflet', { zoomControl: false }).setView([-27.4725, 153.0235], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(st.map);
    for (const p of P) {
      const icon = L.divIcon({ className: '', html: `<div class="mk${rec(p.id).stamp ? ' done' : ''}">${p.emoji}</div>`, iconSize: [28, 28], iconAnchor: [14, 14] });
      const m = L.marker([p.lat, p.lng], { icon, title: p.name }).addTo(st.map).on('click', () => openPlace(p.id));
      st.mapMarkers[p.id] = m;
    }
    updateMapMe();
  }
  function refreshMapIcons() {
    if (!st.map) return;
    for (const p of P) st.mapMarkers[p.id].setIcon(L.divIcon({ className: '', html: `<div class="mk${rec(p.id).stamp ? ' done' : ''}">${p.emoji}</div>`, iconSize: [28, 28], iconAnchor: [14, 14] }));
  }
  function updateMapMe() {
    if (!st.map || !here()) return;
    const ll = [here().lat, here().lng];
    if (!st.meMarker) st.meMarker = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 1000 }).addTo(st.map);
    else st.meMarker.setLatLng(ll);
  }

  // ---------- list ----------
  $('#country').innerHTML = `<h3>${D.country.title}</h3>${D.country.body}`;
  $$('#costChips button').forEach((b) => b.addEventListener('click', () => {
    st.costFilter = b.dataset.c; $$('#costChips button').forEach((x) => x.classList.toggle('on', x === b)); renderList();
  }));
  $('#routes').innerHTML = D.routes.map((r, i) => `<button class="route" data-i="${i}"><h4>${r.name}</h4><p>${r.desc}</p><div class="stops">${r.stops.map((s) => `${byId[s].emoji} ${byId[s].short}`).join(' → ')}</div></button>`).join('');
  $$('.route').forEach((b) => b.addEventListener('click', () => openRoute(D.routes[+b.dataset.i])));

  function renderList() {
    const items = P.filter((p) => st.costFilter === 'all' || String(p.cost) === st.costFilter)
      .map((p) => ({ p, d: distTo(p) }))
      .sort((a, b) => (!!b.p.featured - !!a.p.featured) || ((a.d ?? 0) - (b.d ?? 0)));
    $('#cards').innerHTML = items.map(({ p, d }) => `
      <button class="card${rec(p.id).stamp ? ' done' : ''}" data-id="${p.id}">
        <span class="em">${p.emoji}</span>
        <span><span class="t">${p.name}</span><span class="s">${p.tag}</span></span>
        <span class="meta"><span class="cost c${p.cost}">${costLabel(p.cost)}</span><br>${d != null ? `${fmtDist(d)} · ${walkMins(d)} min` : p.area}</span>
      </button>`).join('');
    $$('#cards .card').forEach((c) => c.addEventListener('click', () => openPlace(c.dataset.id)));
  }

  // ---------- place sheet ----------
  function openPlace(id) {
    const p = byId[id], r = rec(id), d = distTo(p);
    const canStamp = save.demo || (d != null && d < NEAR_M);
    const dir = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=walking`;
    openSheet(`
      <h2>${p.emoji} ${p.name}</h2>
      <p class="tag">${p.tag}</p>
      <div class="row"><span class="cost c${p.cost}">${costLabel(p.cost)}</span><span>${p.area}</span>${d != null ? `<span>· ${fmtDist(d)} (${walkMins(d)} min walk)</span>` : ''}<span>· allow ~${p.mins} min</span></div>
      <p>${p.blurb}</p>
      <ul class="tips">${p.tips.map((t) => `<li>${t}</li>`).join('')}</ul>
      <div class="box look"><h3>👀 Look for</h3><p style="margin:0">${p.lookFor}</p>
        <div class="actions"><button class="btn" id="lookDone" ${r.look ? 'disabled' : ''}>${r.look ? '✓ Found it (+5)' : 'Found it! (+5)'}</button></div></div>
      <div class="box quiz"><h3>🧠 Quick quiz</h3><p style="margin:0">${p.quiz.q}</p>
        <div class="opts">${p.quiz.a.map((a, i) => `<button data-i="${i}" class="${r.quizAns != null ? (i === p.quiz.c ? 'right' : i === r.quizAns ? 'wrong' : '') : ''}" ${r.quizAns != null ? 'disabled' : ''}>${a}</button>`).join('')}</div></div>
      <div class="actions">
        <button class="btn stampit" id="stampIt" ${r.stamp || !canStamp ? 'disabled' : ''}>${r.stamp ? '✓ Stamped' : canStamp ? 'Collect stamp (+10)' : `Stamp unlocks within ${NEAR_M} m`}</button>
      </div>
      <div class="actions">
        <button class="btn go" id="guideMe">🧭 Guide me</button>
        <a class="btn" href="${dir}" target="_blank" rel="noopener">Google Maps</a>
        <a class="btn" href="${p.link}" target="_blank" rel="noopener">More</a>
      </div>`);
    $('#guideMe').addEventListener('click', () => { closeSheet(); startGuide(id); });
    $('#lookDone').addEventListener('click', () => { rec(id).look = true; persist(); toast('+5 — nice eyes'); openPlace(id); });
    $$('.quiz .opts button').forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.i; const ok = i === p.quiz.c;
      rec(id).quizAns = i; rec(id).quiz = ok; persist();
      toast(ok ? '+5 — correct!' : `Not quite — it's "${p.quiz.a[p.quiz.c]}"`);
      openPlace(id);
    }));
    $('#stampIt').addEventListener('click', () => {
      rec(id).stamp = new Date().toISOString(); rec(id).by = save.who; persist();
      celebrate(p); refreshMapIcons(); openPlace(id);
    });
  }
  function openRoute(r) {
    openSheet(`<h2>🗺️ ${r.name}</h2><p>${r.desc}</p>
      <div class="cards">${r.stops.map((s, i) => { const p = byId[s]; return `<button class="card${rec(s).stamp ? ' done' : ''}" data-id="${s}"><span class="em">${i + 1}</span><span><span class="t">${p.emoji} ${p.name}</span><span class="s">${costLabel(p.cost)} · ~${p.mins} min</span></span></button>`; }).join('')}</div>
      <div class="actions"><a class="btn go" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${byId[r.stops.at(-1)].lat},${byId[r.stops.at(-1)].lng}&waypoints=${r.stops.slice(0, -1).map((s) => `${byId[s].lat},${byId[s].lng}`).join('|')}">Open walking route</a></div>`);
    $$('#sheet .card').forEach((c) => c.addEventListener('click', () => openPlace(c.dataset.id)));
  }
  function openSheet(html) {
    const s = $('#sheet');
    s.innerHTML = `<div class="grab"></div><button class="close" aria-label="Close">×</button>${html}`;
    s.hidden = false; $('#backdrop').hidden = false; s.scrollTop = 0;
    $('.close', s).addEventListener('click', closeSheet);
  }
  function closeSheet() { $('#sheet').hidden = true; $('#backdrop').hidden = true; if (st.view === 'list') renderList(); if (st.view === 'passport') renderPassport(); }
  $('#backdrop').addEventListener('click', closeSheet);

  function celebrate(p) {
    const c = document.createElement('div'); c.className = 'celebrate';
    c.innerHTML = `<div class="big-stamp"><div><span class="em">${p.emoji}</span>${p.short}<br><small>${new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })} · ${save.who}</small></div></div>`;
    document.body.appendChild(c); setTimeout(() => c.remove(), 3400);
    if (navigator.vibrate) navigator.vibrate(120);
    if (stampCount() === P.length) setTimeout(() => toast('🏆 Every stamp in Brisbane. Legend.'), 1800);
  }

  // ---------- passport ----------
  function renderPassport() {
    $('#ppTitle').textContent = `${save.who}'s passport`;
    $('#ppScore').textContent = `${stampCount()} of ${P.length} stamps · ${points()} points`;
    $('#stamps').innerHTML = P.map((p) => { const r = rec(p.id); return `<button class="stamp${r.stamp ? ' got' : ''}" data-id="${p.id}"><div><span class="em">${p.emoji}</span><br>${p.short}<span class="pts">${r.stamp ? new Date(r.stamp).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : ''}${r.quiz ? ' 🧠' : ''}${r.look ? ' 👀' : ''}</span></div></button>`; }).join('');
    $$('#stamps .stamp').forEach((b) => b.addEventListener('click', () => openPlace(b.dataset.id)));
    $('#demo').checked = !!save.demo;
    const me = { n: save.who, s: P.filter((p) => rec(p.id).stamp).map((p) => p.id), pts: points(), me: true, q: Object.keys(save.m || {}).filter((k) => save.m[k].done) };
    // merge live board + link-shared scores; one row per name, newest wins
    const byName = {};
    for (const m of [...Object.values(save.crew), ...Object.values(save.live || {})]) {
      const k = m.n.toLowerCase(); if (k === String(save.who).toLowerCase()) continue;
      if (!byName[k] || (m.t || 0) >= (byName[k].t || 0)) byName[k] = m;
    }
    const all = [me, ...Object.values(byName)].sort((a, b) => b.pts - a.pts || b.s.length - a.s.length);
    $('#liveState').innerHTML = !window.BRIS_DB ? 'Board updates when people send score links.'
      : st.liveOk === false ? 'Live board unreachable right now; score links still work.'
      : save.crew_id ? `<span class="live-dot"></span>Live crew board${st.lastSync ? ` · updated ${new Date(st.lastSync).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })}` : ''}`
      : 'Tap <b>Invite someone</b> to start a live crew board.';
    $('#crew').innerHTML = all.map((m, i) => `<div class="mate${m.me ? ' me' : ''}"><span class="rank">${i + 1}</span><span><span class="nm">${m.n}${m.me ? ' (you)' : ''} ${(m.q || []).map((id) => missionById[id]?.emoji || '').join('')}</span><br><span class="em">${m.s.length ? m.s.map((id) => byId[id].emoji).join(' ') : (m.me || m.t) ? 'No stamps yet' : 'Joined — waiting for their score'}</span></span><span class="pts">${m.pts} pts</span></div>`).join('')
      + (all.length === 1 ? '<p class="fine">Just you so far. Invite the others!</p>' : '');
  }
  $('#rename').addEventListener('click', () => {
    const n = clean(prompt('Your name for the crew board:', save.who));
    if (n) { save.who = n; persist(); renderPassport(); }
  });
  $('#demo').addEventListener('change', (e) => { save.demo = e.target.checked; persist(); toast(save.demo ? 'Demo: you\'re standing at Capitol Apartments' : 'Using your real location'); onMove(); });
  $('#reset').addEventListener('click', () => { if (confirm('Clear all your stamps on this phone?')) { save.s = {}; persist(); renderPassport(); refreshMapIcons(); } });
  $('#shareProgress').addEventListener('click', async () => {
    const ids = P.filter((p) => rec(p.id).stamp).map((p) => p.id);
    const url = `${appUrl()}?p=${b64e({ n: save.who, s: ids, pts: points(), t: Date.now() })}`;
    const text = `${save.who}: ${ids.length}/${P.length} Brisbane stamps, ${points()} pts ${ids.map((id) => byId[id].emoji).join('')}\nTap to update the crew board:`;
    try { if (navigator.share) await navigator.share({ title: 'Brisbane Lens score', text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); toast('Copied — paste it in the group chat'); } } catch {}
  });
  $('#shareApp').addEventListener('click', () => {
    let svg = '';
    if (window.BRIS_DB && !save.crew_id) { save.crew_id = newCrewId(); persist(); }
    const inv = `${appUrl()}?from=${encodeURIComponent(save.who)}${save.crew_id ? `&crew=${save.crew_id}` : ''}`;
    try { const q = qrcode(0, 'M'); q.addData(inv); q.make(); svg = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true }); } catch {}
    openSheet(`<div class="share-app"><h2>Invite someone</h2><p>Have them scan this with their phone camera. They'll pick a name and join the crew board.</p>${svg}
      <div class="actions"><button class="btn go" id="sendInvite">Send invite link</button></div></div>`);
    $('#sendInvite').addEventListener('click', async () => {
      try { if (navigator.share) await navigator.share({ title: 'Brisbane Lens', text: `${save.who} invited you to Brisbane Lens. Point your phone at the city, find free stuff, collect stamps:`, url: inv }); else { await navigator.clipboard.writeText(inv); toast('Invite link copied'); } } catch {}
    });
  });
  function appUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }

  // ---------- toast ----------
  let tt;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2800); }

  // ---------- offline ----------
  // ---------- live crew board (Firebase Realtime Database, REST; each phone writes only its own row) ----------
  var scheduleSync;
  (() => {
    const base = String(window.BRIS_DB || '').replace(/\/+$/, '');
    let t = null, busy = false;
    const url = (p) => `${base}/crews/${save.crew_id}/m${p}.json`;
    async function push() {
      if (!base || !save.crew_id || !save.who || !localStorage.getItem(STORE + ':seen')) return;
      const s = P.filter((p) => rec(p.id).stamp).map((p) => p.id).join(',');
      try {
        const r = await fetch(url(`/${save.dev}`), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ n: save.who, s, pts: points(), t: Date.now(), q: Object.keys(save.m || {}).filter((k) => save.m[k].done).join(',') }) });
        st.liveOk = r.ok;
      } catch { st.liveOk = false; }
    }
    async function pull() {
      if (!base || !save.crew_id || busy) return;
      busy = true;
      try {
        const r = await fetch(url(''), { cache: 'no-store' });
        if (!r.ok) throw 0;
        const data = (await r.json()) || {};
        const live = {};
        for (const [dev, m] of Object.entries(data)) {
          if (dev === save.dev || !m || typeof m !== 'object') continue;
          const n = clean(m.n); if (!n) continue;
          live[dev] = { n, q: String(m.q || '').split(',').filter((id) => missionById[id]), s: String(m.s || '').split(',').filter((id) => byId[id]), pts: Math.max(0, Math.min(1000, +m.pts || 0)), t: +m.t || 0, live: true };
        }
        save.live = live; st.liveOk = true; st.lastSync = Date.now();
        try { localStorage.setItem(STORE, JSON.stringify(save)); } catch {}
        if (st.view === 'passport') renderPassport();
      } catch { st.liveOk = false; }
      busy = false;
    }
    scheduleSync = () => { clearTimeout(t); t = setTimeout(push, 800); };
    st.syncNow = async () => { await push(); await pull(); };
    setInterval(() => { if (!document.hidden && st.view === 'passport') pull(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  })();

  // ---------- add to home screen ----------
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const inAppBrowser = /FBAN|FBAV|Instagram|Line\/|MicroMessenger|LinkedInApp|Snapchat|; wv\)/i.test(ua);
  const iosOtherBrowser = isIOS && /CriOS|FxiOS|EdgiOS/i.test(ua);
  // iPhone: without a manifest, Add to Home Screen saves the exact page address (so the crew link survives)
  if (isIOS) document.querySelector('link[rel=manifest]')?.remove();
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; renderInstall(); });
  window.addEventListener('appinstalled', () => { deferredPrompt = null; localStorage.setItem(STORE + ':installed', '1'); renderInstall(); });

  function installHTML() {
    if (localStorage.getItem(STORE + ':installed') && !isIOS) return `<h3>✅ Installed</h3><p>Brisbane Lens is on your home screen. Open it from there next time — or carry on here, it's the same app.</p>`;
    if (inAppBrowser) return `<h3>📲 Open in your browser first</h3><p>This link opened inside another app, which can't save apps. Tap <b>···</b> or the menu and choose <b>Open in ${isIOS ? 'Safari' : 'Chrome'}</b>, then you can add it to your home screen.</p>`;
    if (isIOS) return `<h3>📲 Add it to your home screen</h3><p>Two taps and it lives on your phone like a normal app — no browser tab to keep open.</p>
      <ol><li>Tap <span class="ios-share">⬆︎</span> <b>Share</b> ${iosOtherBrowser ? 'in the address bar (top right)' : 'at the bottom of Safari (on newer iPhones it\'s under <b>···</b>)'}</li>
      <li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b></li>
      <li>Open <b>Bris Lens</b> from your home screen and join there</li></ol>
      <p><small>Join from the home-screen app: on iPhone it keeps its own stamps, separate from Safari.</small></p>`;
    if (deferredPrompt) return `<h3>📲 Install the app</h3><p>One tap puts Brisbane Lens on your home screen, no browser tab to keep open.</p><button class="btn primary big" data-install>Install Brisbane Lens</button>`;
    if (isAndroid) return `<h3>📲 Add it to your home screen</h3><p>In your browser menu <b>⋮</b>, tap <b>Add to Home screen</b> or <b>Install app</b>.</p>`;
    return '';
  }
  function wireInstall(root) {
    const b = root.querySelector('[data-install]');
    if (b) b.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice.catch(() => ({}));
      deferredPrompt = null;
      if (outcome === 'accepted') { localStorage.setItem(STORE + ':installed', '1'); toast('Installed: look for Bris Lens on your home screen'); }
      renderInstall();
    });
  }
  function renderInstall() {
    const box = $('#install');
    const show = !standalone() && !localStorage.getItem(STORE + ':skipInstall') && (isIOS || isAndroid || deferredPrompt);
    $('#addHome').hidden = standalone() || !(isIOS || isAndroid || deferredPrompt);
    if (!show) { box.hidden = true; $('#joinBox').hidden = false; $('#welcome').classList.remove('installing'); pointer(false); return; }
    box.innerHTML = installHTML() + `<button class="btn ghost" id="instSkip">${isIOS && !inAppBrowser ? 'Skip — just use it in the browser' : 'Not now'}</button>`;
    box.hidden = false;
    // on iPhone, installing first matters (separate storage), so hold the join form until they skip
    $('#joinBox').hidden = isIOS && !inAppBrowser && !localStorage.getItem(STORE + ':seen');
    $('#welcome').classList.add('installing');
    pointer(isIOS && !inAppBrowser && !$('#welcome').hidden);
    wireInstall(box);
    $('#instSkip').addEventListener('click', () => { localStorage.setItem(STORE + ':skipInstall', '1'); renderInstall(); });
  }
  function pointer(on) {
    let el = $('#pointDown');
    if (!on) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'pointDown'; el.className = 'point-down' + (iosOtherBrowser ? ' point-up' : ''); el.textContent = iosOtherBrowser ? '⬆︎' : '⬇︎'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
  }
  $('#addHome').addEventListener('click', () => {
    const html = installHTML() || '<h3>Add to home screen</h3><p>Use your browser menu and choose Add to Home screen.</p>';
    openSheet(`<div class="install">${html}</div>`); wireInstall($('#sheet'));
  });
  renderInstall();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});

  // test hook
  window.__lens = { st, save, P, fromEuler, bearing, dist };
})();
