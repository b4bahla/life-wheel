/* Wheel of Life — main application (vanilla JS, offline-first, bilingual). */
(function () {
  'use strict';

  const VERSION = '1.2.0';
  const D = window.LW_DATA;
  const STR = window.LW_STRINGS;
  const LIB = Object.fromEntries(D.DOMAINS.map(d => [d.key, d]));
  const ACTLIB = Object.fromEntries(D.ACTIVITIES.map(a => [a.id, a]));
  const KEY = 'lifewheel.v1';
  const DRAFT = 'lifewheel.draft';
  const MAX_DOMAINS = 12, MIN_DOMAINS = 3;

  let state = null;
  const ui = {
    layers: { now: true, start: true, target: true },
    actTab: 'active', actDomain: 'all',
    ci: null, msgI: 0, msgTimer: null,
    deferredPrompt: null, de: null, ae: null, ob: null, cur: { name: 'home', arg: null }
  };

  // ============ Utilities ============
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r1 = v => Math.round(v * 10) / 10;
  const fmt = v => (v == null || isNaN(v)) ? '–' : String(r1(v));
  const fmtNum = v => (v == null || isNaN(v)) ? '–' : Number(r1(v)).toLocaleString('en-US');
  const signed = v => '⁦' + (v > 0 ? '+' : '') + fmt(v) + '⁩'; // LTR-isolated so '+1.5' never flips in Arabic
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => ymd(new Date());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
  const addMonths = (s, n) => {
    const d = parse(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return ymd(d);
  };
  const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  const monthKey = s => s.slice(0, 7);
  function weekStartOf(s) {
    const d = parse(s); const ws = (state && state.settings.weekStart) || 0;
    d.setDate(d.getDate() - ((d.getDay() - ws + 7) % 7)); return ymd(d);
  }

  function lang() { return (state && state.settings && state.settings.lang) || (ui.ob && ui.ob.lang) || detectLang(); }
  function detectLang() { return (navigator.language || 'en').toLowerCase().startsWith('ar') ? 'ar' : 'en'; }
  function t(k, vars) {
    let s = (STR[lang()] && STR[lang()][k]);
    if (s == null) s = STR.en[k];
    if (s == null) s = k;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, n) => vars[n] != null ? vars[n] : m);
    return s;
  }
  function L(o) { if (o == null) return ''; if (typeof o === 'string') return o; return o[lang()] || o.en || ''; }
  function fmtDate(s, opts) {
    try {
      return new Intl.DateTimeFormat(lang() === 'ar' ? 'ar-u-nu-latn' : 'en-GB', opts || { day: 'numeric', month: 'short', year: 'numeric' }).format(parse(s));
    } catch (e) { return s; }
  }
  const fmtShort = s => fmtDate(s, { day: 'numeric', month: 'short' });
  const ARR = () => (lang() === 'ar' ? '←' : '→');
  // Isolates a 'from → to' pair so numbers keep the right reading order in Arabic and English.
  const fromTo = (a, b) => `<bdi dir="${lang() === 'ar' ? 'rtl' : 'ltr'}">${a} ${ARR()} ${b}</bdi>`;

  // ============ Storage (localStorage + IndexedDB mirror + daily snapshots) ============
  const IDB = {
    db: null,
    open() {
      return new Promise(res => {
        if (!('indexedDB' in window)) return res(null);
        try {
          const r = indexedDB.open('lifewheel', 1);
          r.onupgradeneeded = () => r.result.createObjectStore('kv');
          r.onsuccess = () => { IDB.db = r.result; res(r.result); };
          r.onerror = () => res(null);
        } catch (e) { res(null); }
      });
    },
    req(mode, fn) {
      return new Promise(res => {
        if (!IDB.db) return res(null);
        try {
          const tx = IDB.db.transaction('kv', mode); const q = fn(tx.objectStore('kv'));
          tx.oncomplete = () => res(q && 'result' in q ? q.result : true);
          tx.onerror = () => res(null);
        } catch (e) { res(null); }
      });
    },
    get(k) { return IDB.req('readonly', s => s.get(k)); },
    set(k, v) { return IDB.req('readwrite', s => s.put(v, k)); },
    del(k) { return IDB.req('readwrite', s => s.delete(k)); },
    keys() { return IDB.req('readonly', s => s.getAllKeys()); }
  };

  function blankState() {
    return {
      v: 1, savedAt: 0, createdAt: today(), onboarded: false,
      profile: { name: '' },
      settings: { lang: detectLang(), theme: 'auto', weekStart: 0, installDismissed: false, backupSnooze: null },
      domains: [], period: null, assessments: [], activities: [], badges: {},
      lastBackup: null, letter: null, archive: []
    };
  }
  function migrate(s) {
    const b = blankState();
    s = Object.assign(b, s || {});
    s.settings = Object.assign(blankState().settings, s.settings || {});
    s.profile = Object.assign({ name: '' }, s.profile || {});
    ['domains', 'assessments', 'activities', 'archive'].forEach(k => { if (!Array.isArray(s[k])) s[k] = []; });
    s.activities.forEach(a => { a.logs = a.logs || []; a.also = a.also || []; a.steps = a.steps || []; });
    s.badges = s.badges || {};
    return s;
  }
  async function loadState() {
    await IDB.open();
    let a = null, b = null;
    try { a = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { a = null; }
    try { const raw = await IDB.get('state'); b = raw ? JSON.parse(raw) : null; } catch (e) { b = null; }
    const pick = a && b ? ((a.savedAt || 0) >= (b.savedAt || 0) ? a : b) : (a || b);
    state = migrate(pick);
    if (pick && (!a || !b || a.savedAt !== b.savedAt)) persist();
  }
  function persist() {
    const json = JSON.stringify(state);
    try { localStorage.setItem(KEY, json); } catch (e) { console.warn('localStorage failed', e); }
    IDB.set('state', json);
  }
  function save(silentBadges) { state.savedAt = Date.now(); persist(); checkBadges(silentBadges); }
  async function dailySnapshot() {
    if (!state.onboarded || !IDB.db) return;
    const k = 'snap-' + today();
    if (await IDB.get(k)) return;
    await IDB.set(k, JSON.stringify(state));
    const keys = ((await IDB.keys()) || []).filter(x => String(x).startsWith('snap-')).sort();
    while (keys.length > 7) await IDB.del(keys.shift());
  }
  async function requestPersistence() {
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* ignore */ }
  }

  // ============ Domain helpers ============
  const activeDomains = () => state.domains.filter(d => d.active);
  const domById = id => state.domains.find(d => d.id === id);
  function dName(d) { if (!d) return ''; return d.name || (d.key && LIB[d.key] ? L(LIB[d.key].name) : ''); }
  function dShort(d) {
    if (d.name) return d.name.length > 10 ? d.name.slice(0, 9) + '…' : d.name;
    return d.key && LIB[d.key] ? L(LIB[d.key].short) : '';
  }
  function dQuestions(d) {
    if (d.key && LIB[d.key]) return LIB[d.key].q.map(L);
    return (d.q || []).filter(x => x && x.trim());
  }
  function dDesc(d) { return d.key && LIB[d.key] ? L(LIB[d.key].desc) : ''; }

  // ============ Scores ============
  function sortedAssess() {
    return state.assessments.slice().sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : (x.ts || 0) - (y.ts || 0));
  }
  const fullAssess = () => sortedAssess().filter(a => !a.partial);
  function currentScores(asOf) {
    const m = {};
    for (const a of sortedAssess()) { if (asOf && a.date > asOf) break; Object.assign(m, a.scores); }
    return m;
  }
  function baselineScores() {
    const start = state.period && state.period.start;
    // Baseline = the first score inside the period; for a domain with none yet (e.g. a period that
    // starts in the future), the last score before the period; otherwise the current score.
    const m = {};
    const inPeriod = sortedAssess().filter(a => !start || a.date >= start);
    // A carried-over snapshot (made when a new period starts) is the official starting point.
    const ordered = inPeriod.filter(a => a.type === 'carry').concat(inPeriod.filter(a => a.type !== 'carry'));
    for (const a of ordered) {
      for (const k in a.scores) if (m[k] == null) m[k] = a.scores[k];
    }
    if (start) { const pre = currentScores(addDays(start, -1)); for (const k in pre) if (m[k] == null) m[k] = pre[k]; }
    const cur = currentScores();
    for (const k in cur) if (m[k] == null) m[k] = cur[k];
    return m;
  }
  function targetScores() { const m = {}; activeDomains().forEach(d => { if (d.target != null) m[d.id] = d.target; }); return m; }
  function overall(scores, weighted = true) {
    let s = 0, w = 0;
    for (const d of activeDomains()) {
      const v = scores[d.id]; if (v == null) continue;
      const wt = weighted ? (d.importance || 3) : 1; s += v * wt; w += wt;
    }
    return w ? s / w : null;
  }
  function balance(scores) {
    const v = activeDomains().map(d => scores[d.id]).filter(x => x != null);
    if (v.length < 2) return null;
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
    return Math.round(clamp(100 - sd / 4.5 * 100, 0, 100));
  }
  function timeline(domainId) {
    const m = {}; const by = {};
    const start = state.period ? state.period.start : null;
    for (const a of sortedAssess()) {
      Object.assign(m, a.scores);
      const dt = start && a.date < start ? start : a.date; // pre-period scores count as day 0
      const v = domainId ? m[domainId] : overall(m);
      if (v != null) by[dt] = { date: dt, v };
    }
    return Object.values(by).sort((x, y) => x.date < y.date ? -1 : 1);
  }
  function projection(points) {
    const p = state.period; if (!p || points.length < 2) return null;
    const xs = points.map(q => diffDays(p.start, q.date)); const ys = points.map(q => q.v);
    if (Math.max(...xs) - Math.min(...xs) < 7) return null;
    const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
    let num = 0, den = 0; xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
    const slope = den ? num / den : 0; const icpt = my - slope * mx;
    return clamp(icpt + slope * diffDays(p.start, p.end), 1, 10);
  }
  function priorities() {
    const cur = currentScores();
    return activeDomains().map(d => {
      const c = cur[d.id]; const tgt = d.target != null ? d.target : 10;
      const gap = c == null ? 0 : Math.max(0, tgt - c);
      return { d, c, gap, p: gap * (d.importance || 3) };
    }).sort((a, b) => b.p - a.p);
  }
  function face(v) { return v == null ? '·' : v <= 3 ? '😟' : v <= 5 ? '😐' : v <= 7 ? '🙂' : v <= 8.5 ? '😄' : '🤩'; }
  function scoreWord(v) { return t(v <= 3 ? 'sw1' : v <= 5 ? 'sw2' : v <= 7 ? 'sw3' : v <= 8.5 ? 'sw4' : 'sw5'); }

  // ============ Activity helpers ============
  function aTitle(a) {
    if (a.customTitle) return a.customTitle;
    if (a.title) return L(a.title);
    return a.libId && ACTLIB[a.libId] ? L(ACTLIB[a.libId]) : '';
  }
  function aUnit(a) { return typeof a.unit === 'string' ? a.unit : L(a.unit || ''); }
  const doneOn = (a, day) => a.logs.some(l => l.d === day);
  const weekCount = (a, day) => { const ws = weekStartOf(day || today()); return a.logs.filter(l => weekStartOf(l.d) === ws).length; };
  function numericValue(a) {
    const mk = monthKey(today());
    return a.logs.filter(l => a.mode === 'monthly' ? monthKey(l.d) === mk : true).reduce((s, l) => s + (Number(l.v) || 0), 0);
  }
  function actProgress(a) {
    if (a.type === 'habit') return clamp(weekCount(a) / (a.perWeek || 1), 0, 1);
    if (a.type === 'numeric') return a.target ? clamp(numericValue(a) / a.target, 0, 1) : 0;
    if (a.status === 'done') return 1;
    return a.steps.length ? a.steps.filter(s => s.done).length / a.steps.length : 0;
  }
  function actDomains(a) { return [a.domainId].concat(a.also || []).filter((x, i, arr) => arr.indexOf(x) === i && domById(x)); }
  function momentum(domainId) {
    const habits = state.activities.filter(a => a.status === 'active' && a.type === 'habit' && actDomains(a).includes(domainId));
    if (!habits.length) return null;
    const from = addDays(today(), -27);
    const r = habits.map(a => clamp(a.logs.filter(l => l.d >= from).length / ((a.perWeek || 1) * 4), 0, 1));
    return Math.round(r.reduce((x, y) => x + y, 0) / r.length * 100);
  }
  function activityDays() {
    const set = new Set();
    state.activities.forEach(a => {
      a.logs.forEach(l => set.add(l.d));
      a.steps.forEach(s => s.doneOn && set.add(s.doneOn));
      if (a.completedAt) set.add(a.completedAt);
    });
    return set;
  }
  function streak() {
    const set = activityDays(); let d = today(); if (!set.has(d)) d = addDays(d, -1);
    let n = 0; while (set.has(d)) { n++; d = addDays(d, -1); } return n;
  }
  function longestStreak() {
    const days = Array.from(activityDays()).sort(); let best = 0, run = 0, prev = null;
    days.forEach(d => { run = prev && diffDays(prev, d) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; });
    return best;
  }
  function typeLabel(type) { return t(type === 'habit' ? 'typeHabit' : type === 'milestone' ? 'typeMilestone' : 'typeNumeric'); }
  function typeIcon(type) { return type === 'habit' ? '🔁' : type === 'milestone' ? '🎯' : '📊'; }

  // ============ Badges ============
  function checkBadges(silent) {
    const got = state.badges; const add = [];
    const full = fullAssess();
    const cur = currentScores(), base = baselineScores();
    if (full.length >= 1) add.push('first_step');
    if (state.activities.some(a => a.logs.length || a.completedAt)) add.push('first_log');
    const ls = longestStreak(); if (ls >= 7) add.push('streak7'); if (ls >= 30) add.push('streak30');
    if (full.length >= 4) add.push('checkin3');
    if (full.some(a => a.type === 'deep' || Object.values(a.methods || {}).includes('deep'))) add.push('deep');
    if (state.activities.some(a => a.type === 'milestone' && a.status === 'done')) add.push('milestone');
    if (activeDomains().some(d => d.target != null && cur[d.id] >= d.target && (base[d.id] == null || base[d.id] < d.target))) add.push('target');
    const ob = overall(base), oc = overall(cur); if (ob != null && oc != null && oc - ob >= 1) add.push('rising');
    const vals = activeDomains().map(d => cur[d.id]).filter(v => v != null);
    if (vals.length >= 3 && Math.min(...vals) >= 6 && Math.max(...vals) - Math.min(...vals) <= 2) add.push('balanced');
    if (activeDomains().length && activeDomains().every(d => state.activities.some(a => a.status === 'active' && actDomains(a).includes(d.id)))) add.push('all_round');
    if (state.lastBackup) add.push('safe');
    const fresh = add.filter(k => !got[k]);
    if (!fresh.length) return;
    fresh.forEach(k => { got[k] = today(); });
    persist();
    if (!silent) {
      const b = D.BADGES.find(x => x.key === fresh[fresh.length - 1]);
      setTimeout(() => { toast(`🏅 ${t('newBadge')}: ${b.icon} ${L(b.name)}`); confetti(); }, 350);
    }
  }

  // ============ UI primitives ============
  function toast(msg, ms) {
    const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg;
    $('#toasts').appendChild(el); requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, ms || 2600);
  }
  const sheetStack = []; let popIgnore = 0, afterPops = null;
  function openSheet(html, opts) {
    opts = opts || {};
    const wrap = document.createElement('div'); wrap.className = 'sheet-backdrop';
    wrap.innerHTML = `<div class="sheet ${opts.cls || ''}" role="dialog" aria-modal="true"><div class="sheet-handle"></div><div class="sheet-inner">${html}</div></div>`;
    wrap.addEventListener('click', e => { if (e.target === wrap) closeSheet(); });
    $('#sheets').appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('open'));
    sheetStack.push(wrap);
    try { history.pushState({ lwSheet: sheetStack.length }, ''); } catch (e) { /* ignore */ }
    if (opts.onMount) opts.onMount(wrap.querySelector('.sheet'));
    document.body.classList.add('noscroll');
    return wrap;
  }
  function removeTopSheet() {
    const w = sheetStack.pop(); if (!w) return;
    w.classList.remove('open'); setTimeout(() => w.remove(), 260);
    if (w._onClose) w._onClose();
    if (!sheetStack.length) document.body.classList.remove('noscroll');
  }
  function closeSheet() { if (!sheetStack.length) return; removeTopSheet(); popIgnore++; history.back(); }
  function closeAllSheets(then) {
    const n = sheetStack.length; if (!n) { if (then) then(); return; }
    while (sheetStack.length) removeTopSheet();
    popIgnore++; afterPops = then || null; history.go(-n);
    // Fallback in case the browser coalesces several pending history traversals into one.
    setTimeout(() => { if (afterPops) { const f = afterPops; afterPops = null; popIgnore = 0; f(); } }, 450);
  }
  function refreshSheet(html) {
    const w = sheetStack[sheetStack.length - 1]; if (!w) return;
    const inner = w.querySelector('.sheet-inner'); const sc = w.querySelector('.sheet').scrollTop;
    inner.innerHTML = html; w.querySelector('.sheet').scrollTop = sc;
  }
  window.addEventListener('popstate', () => {
    if (popIgnore > 0) { popIgnore--; if (popIgnore === 0 && afterPops) { const f = afterPops; afterPops = null; f(); } return; }
    if (sheetStack.length) removeTopSheet();
  });
  function sheetHead(title) { return `<div class="sheet-head"><h2>${title}</h2><button class="icon-btn" data-act="closeSheet" aria-label="${t('close')}">✕</button></div>`; }
  function confirmBox(msg, opts) {
    opts = opts || {};
    return new Promise(resolve => {
      let done = false;
      const w = openSheet(`<div class="sheet-body center"><div class="confirm-icon">${opts.icon || '❓'}</div><p class="confirm-msg">${msg}</p>
        <div class="btn-row"><button class="btn ghost" data-cf="0">${opts.cancel || t('cancel')}</button>
        <button class="btn ${opts.danger ? 'danger' : 'primary'}" data-cf="1">${opts.ok || t('ok')}</button></div></div>`, { cls: 'sheet-sm' });
      w._onClose = () => { if (!done) { done = true; resolve(false); } };
      $$('[data-cf]', w).forEach(b => b.addEventListener('click', () => { done = true; const v = b.dataset.cf === '1'; closeSheet(); resolve(v); }));
    });
  }
  function confetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.createElement('canvas'); c.className = 'confetti'; document.body.appendChild(c);
    const dpr = window.devicePixelRatio || 1; c.width = innerWidth * dpr; c.height = innerHeight * dpr;
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    const cols = ['#6366f1', '#22c55e', '#eab308', '#ef4444', '#06b6d4', '#ec4899', '#f97316'];
    const P = Array.from({ length: 130 }, () => ({
      x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .35, vx: (Math.random() - .5) * 11, vy: -Math.random() * 11 - 4,
      s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: cols[Math.floor(Math.random() * cols.length)]
    }));
    const t0 = performance.now();
    (function frame(now) {
      const el = now - t0; ctx.clearRect(0, 0, innerWidth, innerHeight);
      P.forEach(p => { p.vy += .32; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - el / 1800); ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); });
      if (el < 1800) requestAnimationFrame(frame); else c.remove();
    })(t0);
    if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) { /* ignore */ }
  }

  // ============ Charts (SVG) ============
  function radar(o) {
    const ds = o.domains; const n = ds.length; const S = o.size || 340;
    const cx = S / 2, cy = S / 2, R = S * (o.labels === false ? 0.46 : 0.33);
    const ang = i => -Math.PI / 2 + i * 2 * Math.PI / n;
    const pt = (i, v) => [cx + Math.cos(ang(i)) * R * clamp(v || 0, 0, 10) / 10, cy + Math.sin(ang(i)) * R * clamp(v || 0, 0, 10) / 10];
    const X = o.exp; // export mode: inline colours
    let g = '';
    if (n >= 2) ds.forEach((d, i) => {
      const a0 = ang(i) - Math.PI / n, a1 = ang(i) + Math.PI / n;
      g += `<path d="M${cx},${cy} L${cx + Math.cos(a0) * R},${cy + Math.sin(a0) * R} A${R},${R} 0 0 1 ${cx + Math.cos(a1) * R},${cy + Math.sin(a1) * R} Z" fill="${d.color}" fill-opacity="${X ? 0.12 : 0.1}"/>`;
    });
    [2, 4, 6, 8, 10].forEach(r => { g += `<circle cx="${cx}" cy="${cy}" r="${R * r / 10}" class="rd-ring" ${X ? 'fill="none" stroke="#cbd5e1" stroke-width="1"' : ''}/>`; });
    ds.forEach((d, i) => { const [x, y] = pt(i, 10); g += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" class="rd-spoke" ${X ? 'stroke="#cbd5e1"' : ''}/>`; });
    (o.layers || []).forEach(l => {
      const pts = ds.map((d, i) => pt(i, l.scores[d.id]).map(v => v.toFixed(1)).join(',')).join(' ');
      const style = X ? `fill="${l.fill || 'none'}" fill-opacity="${l.fo || 0}" stroke="${l.stroke}" stroke-width="${l.sw || 3}" ${l.dash ? 'stroke-dasharray="8 6"' : ''}` : '';
      g += `<polygon points="${pts}" class="rd-poly ${l.cls}" ${style} stroke-linejoin="round"/>`;
    });
    const main = (o.layers || []).find(l => l.dots);
    if (main) ds.forEach((d, i) => {
      const v = main.scores[d.id]; if (v == null) return; const [x, y] = pt(i, v);
      g += `<circle cx="${x}" cy="${y}" r="${X ? 7 : 4.5}" fill="${d.color}" stroke="${X ? '#fff' : 'var(--card)'}" stroke-width="2" class="rd-dot"/>`;
    });
    if (o.labels !== false) ds.forEach((d, i) => {
      const lr = R + S * 0.085; const x = cx + Math.cos(ang(i)) * lr, y = cy + Math.sin(ang(i)) * lr;
      const v = main ? main.scores[d.id] : null; const fs = S * 0.036;
      g += `<g class="rd-label" ${o.interactive ? `data-act="openDomain" data-id="${esc(d.id)}" role="button"` : ''}>
        <circle cx="${x}" cy="${y - fs * 0.3}" r="${S * 0.052}" fill="${d.color}" fill-opacity="0.16" stroke="${d.color}" stroke-opacity="0.5"/>
        <text x="${x}" y="${y - fs * 0.3}" text-anchor="middle" dominant-baseline="central" font-size="${S * 0.05}">${esc(d.icon)}</text>
        <text x="${x}" y="${y + S * 0.075}" text-anchor="middle" class="rd-txt" font-size="${fs}" ${X ? 'fill="#334155" font-weight="600"' : ''}>${esc(dShort(d))}${v != null ? ' ' + fmt(v) : ''}</text></g>`;
    });
    return `<svg class="radar ${o.cls || ''}" viewBox="0 0 ${S} ${S}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(t('wheelAria'))}">${g}</svg>`;
  }
  function lineChart(o) {
    const W = o.W || 340, H = o.H || 170, P = { l: 26, r: 12, t: 12, b: 24 };
    const x0 = o.x0, x1 = Math.max(o.x1, x0 + 1);
    const X = x => P.l + (x - x0) / (x1 - x0) * (W - P.l - P.r);
    const Y = y => H - P.b - (y - 0) / 10 * (H - P.t - P.b);
    let g = '';
    [0, 2, 4, 6, 8, 10].forEach(v => { g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" class="lc-grid"/><text x="${P.l - 6}" y="${Y(v)}" class="lc-ax" text-anchor="end" dominant-baseline="central">${v}</text>`; });
    if (o.target != null) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(o.target)}" y2="${Y(o.target)}" class="lc-target"/><text x="${P.l + 4}" y="${Y(o.target) - 6}" text-anchor="start" class="lc-tlabel">🎯 ${fmt(o.target)}</text>`;
    (o.xLabels || []).forEach(xl => { g += `<text x="${X(xl.x)}" y="${H - 6}" class="lc-ax" text-anchor="${xl.anchor || 'middle'}">${esc(xl.label)}</text>`; });
    (o.series || []).forEach(s => {
      if (!s.pts.length) return;
      const d = s.pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
      if (s.area && s.pts.length > 1) g += `<path d="${d} L${X(s.pts[s.pts.length - 1].x)},${Y(0)} L${X(s.pts[0].x)},${Y(0)} Z" class="lc-area" ${s.color ? `style="fill:${s.color}"` : ''}/>`;
      g += `<path d="${d}" class="lc-line ${s.cls || ''}" ${s.color ? `style="stroke:${s.color}"` : ''}/>`;
      if (s.dots) s.pts.forEach(p => { g += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="3.5" class="lc-dot" ${s.color ? `style="fill:${s.color}"` : ''}/>`; });
    });
    if (o.todayX != null) g += `<line x1="${X(o.todayX)}" x2="${X(o.todayX)}" y1="${P.t}" y2="${H - P.b}" class="lc-today"/>`;
    return `<svg class="linechart" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img">${g}</svg>`;
  }
  function ring(pct, size, label, sub) {
    const r = size / 2 - 6, c = 2 * Math.PI * r;
    return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-bg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - clamp(pct, 0, 1))}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><div class="ring-txt"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
  }
  function bar(pct, color) { return `<div class="bar"><i style="width:${Math.round(clamp(pct, 0, 1) * 100)}%;${color ? `background:${color}` : ''}"></i></div>`; }
  function sliderHtml(id, val, color, attrs) {
    const v = val == null ? 5 : val;
    return `<input type="range" class="range" min="1" max="10" step="1" value="${Math.round(v)}" style="--c:${color};--p:${(Math.round(v) - 1) / 9 * 100}%" id="${id}" ${attrs || ''}>`;
  }
  function setSliderFill(el) { el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%'); }
  function impButtons(cur, act, id) {
    return `<div class="imp" role="radiogroup">${[1, 2, 3, 4, 5].map(i => `<button class="imp-btn ${i <= cur ? 'on' : ''}" data-act="${act}" data-id="${esc(id)}" data-v="${i}" aria-label="${i}">★</button>`).join('')}<span class="imp-lbl">${t('imp' + cur)}</span></div>`;
  }
  const tag = d => d ? `<span class="tag" style="--c:${d.color}">${esc(d.icon)} ${esc(dShort(d))}</span>` : '';

  // ============ Icons ============
  const IC = {
    home: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    acts: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    prog: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    set: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    back: '<path d="m15 18-6-6 6-6"/>'
  };
  const svgIcon = (k, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;

  // ============ Layout ============
  function header(title, sub, opts) {
    opts = opts || {};
    const s = streak();
    return `<header class="app-header ${opts.cls || ''}">
      ${opts.back ? `<button class="icon-btn back" data-act="goBack" aria-label="${t('back')}">${svgIcon('back', 'flip-rtl')}</button>` : ''}
      <div class="hdr-text"><h1 class="hdr-title">${title}</h1>${sub ? `<div class="hdr-sub">${sub}</div>` : ''}</div>
      <div class="hdr-actions">${s > 0 ? `<span class="streak" title="${esc(t('streak'))}">🔥 ${s}</span>` : ''}
      <button class="chip-btn" data-act="toggleLang" aria-label="${t('language')}">${lang() === 'ar' ? 'EN' : 'ع'}</button></div></header>`;
  }
  function tabbar(active) {
    const tabs = [['home', 'home', 'tabHome'], ['activities', 'acts', 'tabActivities'], ['checkin', 'check', 'tabCheckin'], ['progress', 'prog', 'tabProgress'], ['settings', 'set', 'tabSettings']];
    const due = checkinDue();
    return tabs.map(([r, ic, k]) => `<a href="#/${r}" class="tab ${active === r ? 'on' : ''}">${svgIcon(ic)}<span>${t(k)}</span>${r === 'checkin' && due ? '<i class="dot"></i>' : ''}</a>`).join('');
  }
  function applyChrome() {
    const html = document.documentElement;
    html.lang = lang(); html.dir = lang() === 'ar' ? 'rtl' : 'ltr';
    const th = state.settings.theme; if (th === 'auto') delete html.dataset.theme; else html.dataset.theme = th;
    document.title = t('appName');
  }

  // ============ Router ============
  const VIEWS = {};
  let mounts = [];
  const onMount = fn => mounts.push(fn);
  function route() {
    if (!state.onboarded) return render('onboarding');
    const h = location.hash.replace(/^#\/?/, ''); const [name, arg] = h.split('/');
    render(VIEWS[name] && name !== 'onboarding' ? name : 'home', arg ? decodeURIComponent(arg) : null, true);
  }
  function render(name, arg, scrollTop) {
    if (ui.msgTimer) { clearInterval(ui.msgTimer); ui.msgTimer = null; }
    ui.cur = { name, arg }; mounts = [];
    applyChrome();
    $('#view').innerHTML = VIEWS[name](arg);
    const tb = $('#tabbar');
    if (name === 'onboarding') { tb.hidden = true; } else { tb.hidden = false; tb.innerHTML = tabbar(name === 'domain' ? 'home' : name); }
    mounts.forEach(f => f()); mounts = [];
    if (scrollTop) window.scrollTo(0, 0);
  }
  function rerender() { const y = window.scrollY; render(ui.cur.name, ui.cur.arg); window.scrollTo(0, y); }
  const go = r => { location.hash = '#/' + r; };

  // ============ Messages ============
  function buildMessages() {
    const list = [];
    const s = streak();
    const pr = priorities();
    const cur = currentScores(), base = baselineScores();
    if (s >= 2) list.push(t('msgStreak', { n: s }));
    const top = pr[0];
    if (top && top.gap > 0) list.push(t('msgFocus', { d: `${top.d.icon} ${dName(top.d)}` }));
    let best = null;
    activeDomains().forEach(d => { const dl = (cur[d.id] || 0) - (base[d.id] || 0); if (dl >= 0.5 && (!best || dl > best.dl)) best = { d, dl }; });
    if (best) list.push(t('msgImproved', { d: `${best.d.icon} ${dName(best.d)}`, n: fmt(best.dl) }));
    const proj = projection(timeline()); const tgtO = overall(targetScores());
    if (proj != null && tgtO != null) list.push(proj >= tgtO - 0.2 ? t('msgOnTrack', { x: fmt(proj) }) : t('msgBehind', { x: fmt(proj), g: fmt(tgtO) }));
    const p = state.period;
    if (p) { const left = diffDays(today(), p.end); if (left > 0) list.push(t('msgDaysLeft', { n: left })); }
    const acts = state.activities.filter(a => a.status === 'active');
    if (acts.length && !activityDays().has(today())) list.push(t('msgNothingToday'));
    if (!acts.length) list.push(t('msgNoActs'));
    const doy = diffDays(today().slice(0, 4) + '-01-01', today());
    const q1 = D.QUOTES[doy % D.QUOTES.length], q2 = D.QUOTES[(doy + 7) % D.QUOTES.length];
    // Interleave quotes with personal messages
    const out = [L(q1)]; list.forEach((m, i) => { out.push(m); if (i === 1) out.push(L(q2)); });
    if (list.length < 2) out.push(L(q2));
    return out;
  }
  function greeting() {
    const h = new Date().getHours(); const k = h < 12 ? 'goodMorning' : h < 17 ? 'goodAfternoon' : 'goodEvening';
    const n = state.profile.name; return n ? t(k + 'Name', { n: esc(n) }) : t(k);
  }

  // ============ Check-in due logic ============
  function checkinDue() {
    if (!state.onboarded) return false;
    const full = fullAssess(); const last = full[full.length - 1];
    return !last || diffDays(last.date, today()) >= 30;
  }
  function deepDue() {
    const deep = fullAssess().filter(a => a.type === 'deep'); const last = deep[deep.length - 1];
    const first = fullAssess()[0];
    if (!last) return first ? diffDays(first.date, today()) >= 60 : false;
    return diffDays(last.date, today()) >= 90;
  }
  function isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }

  // ============ HOME ============
  VIEWS.home = function () {
    const cur = currentScores(), base = baselineScores(), tgt = targetScores();
    const ov = overall(cur), ovB = overall(base), bal = balance(cur);
    const p = state.period; const td = today();
    const total = diffDays(p.start, p.end) + 1; const elapsed = clamp(diffDays(p.start, td) + 1, 0, total);
    const left = Math.max(0, diffDays(td, p.end));
    const msgs = buildMessages(); ui.msgI = ui.msgI % msgs.length;
    const doms = activeDomains();

    const banners = [];
    if (td > p.end) banners.push(`<div class="banner good"><span>🏁</span><div><b>${t('periodEnded')}</b><p>${t('periodEndedSub')}</p></div><button class="btn sm primary" data-act="newPeriod">${t('startNewPeriod')}</button></div>`);
    if (checkinDue()) banners.push(`<div class="banner info"><span>🗓️</span><div><b>${t('checkinDueTitle')}</b><p>${t('checkinDueSub')}</p></div><a class="btn sm primary" href="#/checkin">${t('startNow')}</a></div>`);
    const needBackup = diffDays(state.createdAt, td) >= 7 && (!state.lastBackup || diffDays(state.lastBackup, td) >= 30) && (!state.settings.backupSnooze || td >= state.settings.backupSnooze);
    if (needBackup) banners.push(`<div class="banner warn"><span>🛡️</span><div><b>${t('backupReminder')}</b><p>${t('backupReminderSub')}</p></div><div class="col"><button class="btn sm primary" data-act="exportBackup">${t('backupNow')}</button><button class="link-btn" data-act="snoozeBackup">${t('later')}</button></div></div>`);
    if (!isStandalone() && !state.settings.installDismissed && (ui.deferredPrompt || isIOS())) banners.push(`<div class="banner info"><span>📲</span><div><b>${t('installTitle')}</b><p>${t('installSub')}</p></div><div class="col"><button class="btn sm primary" data-act="install">${t('install')}</button><button class="link-btn" data-act="dismissInstall">${t('later')}</button></div></div>`);

    const layers = [];
    if (ui.layers.target) layers.push({ scores: tgt, cls: 'l-target', stroke: '#f59e0b', dash: true, sw: 2 });
    if (ui.layers.start) layers.push({ scores: base, cls: 'l-start', stroke: '#94a3b8', sw: 2 });
    if (ui.layers.now) layers.push({ scores: cur, cls: 'l-now', stroke: '#6366f1', fill: '#6366f1', fo: .25, dots: true });

    const acts = state.activities.filter(a => a.status === 'active');
    const todayList = acts.slice().sort((a, b) => {
      const score = x => x.type === 'habit' ? (doneOn(x, td) ? 3 : weekCount(x) >= x.perWeek ? 2 : 0) : x.type === 'numeric' ? 1 : 1.5;
      return score(a) - score(b);
    }).slice(0, 6);

    const pr = priorities().filter(x => x.gap > 0).slice(0, 3);

    onMount(() => {
      const el = $('#heroMsg'); if (!el || msgs.length < 2) return;
      ui.msgTimer = setInterval(() => nextMsg(msgs), 8000);
    });
    ui._msgs = msgs;

    return `${header(t('appName'), fmtDate(td, { weekday: 'long', day: 'numeric', month: 'long' }))}
    <main class="view">
      <section class="hero" data-act="nextMsg">
        <div class="hero-greet">${greeting()}</div>
        <div class="hero-msg" id="heroMsg">${esc(msgs[ui.msgI])}</div>
        <div class="hero-dots">${msgs.map((m, i) => `<i class="${i === ui.msgI ? 'on' : ''}"></i>`).join('')}</div>
      </section>
      ${banners.join('')}
      <section class="card wheel-card">
        <div class="card-head"><h2>${t('myWheel')}</h2>
          <div class="layer-chips">
            <button class="lchip now ${ui.layers.now ? 'on' : ''}" data-act="toggleLayer" data-v="now">${t('layerNow')}</button>
            <button class="lchip start ${ui.layers.start ? 'on' : ''}" data-act="toggleLayer" data-v="start">${t('layerStart')}</button>
            <button class="lchip target ${ui.layers.target ? 'on' : ''}" data-act="toggleLayer" data-v="target">${t('layerTarget')}</button>
          </div></div>
        <div class="wheel-wrap">${radar({ domains: doms, layers, interactive: true, cls: ui.animated ? '' : 'anim' })}${(ui.animated = true, '')}</div>
        <p class="hint center">${t('tapDomainHint')}</p>
        <div class="stats">
          <div class="stat"><b>${fmt(ov)}</b><span>${t('overall')}</span>${ovB != null && ov != null && Math.abs(ov - ovB) >= 0.05 ? `<em class="${ov >= ovB ? 'up' : 'down'}">${signed(ov - ovB)}</em>` : ''}</div>
          <div class="stat"><b>${bal == null ? '–' : bal + '%'}</b><span>${t('balance')}</span></div>
          <div class="stat"><b>${fmt(overall(tgt))}</b><span>${t('targetAvg')}</span></div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h2>${t('todayTitle')}</h2><a class="link-btn" href="#/activities">${t('seeAll')}</a></div>
        ${todayList.length ? `<div class="list">${todayList.map(a => actRow(a)).join('')}</div>` :
        `<div class="empty"><div class="empty-ic">🌱</div><p>${t('noActivitiesYet')}</p><button class="btn primary" data-act="addActivity">${t('addActivity')}</button></div>`}
      </section>

      ${pr.length ? `<section class="card">
        <div class="card-head"><h2>${t('focusTitle')}</h2></div><p class="hint">${t('focusHint')}</p>
        <div class="list">${pr.map((x, i) => `<button class="item" data-act="openDomain" data-id="${esc(x.d.id)}">
          <span class="rank">${i + 1}</span><span class="item-icon" style="--c:${x.d.color}">${esc(x.d.icon)}</span>
          <span class="item-body"><span class="item-title">${esc(dName(x.d))}</span>
          <span class="item-sub">${fromTo(fmt(x.c), fmt(x.d.target))} · ${t('importanceN', { n: x.d.importance })}</span>
          ${bar((x.c || 0) / (x.d.target || 10), x.d.color)}</span><span class="chev flip-rtl">›</span></button>`).join('')}</div>
      </section>` : ''}

      <section class="card period-card">
        ${ring(elapsed / total, 92, Math.round(elapsed / total * 100) + '%', t('elapsed'))}
        <div class="period-info"><h2>${t('myPeriod')}</h2>
          <p>${fmtDate(p.start)} ${ARR()} ${fmtDate(p.end)}</p>
          <p class="muted">${t('daysLeftN', { n: left })}</p>
          ${(() => { const pj = projection(timeline()); return pj != null ? `<p class="proj">🔮 ${t('projectionLine', { x: fmt(pj) })}</p>` : `<p class="muted small">${t('projectionNeedMore')}</p>`; })()}
        </div>
      </section>
      <div class="spacer"></div>
    </main>
    <button class="fab" data-act="addActivity" aria-label="${t('addActivity')}">＋</button>`;
  };
  function nextMsg(msgs) {
    msgs = msgs || ui._msgs || []; if (!msgs.length) return;
    ui.msgI = (ui.msgI + 1) % msgs.length;
    const el = $('#heroMsg'); if (!el) return;
    el.classList.add('fade'); setTimeout(() => { el.textContent = msgs[ui.msgI]; el.classList.remove('fade'); }, 220);
    $$('.hero-dots i').forEach((d, i) => d.classList.toggle('on', i === ui.msgI));
  }

  // ============ Activity rows & sheets ============
  function actSub(a) {
    if (a.type === 'habit') return `${t('typeHabit')} · ${t('weekProgress', { a: weekCount(a), b: a.perWeek })}`;
    if (a.type === 'numeric') return `${t('typeNumeric')} · ${fmtNum(numericValue(a))} / ${fmtNum(a.target)} ${esc(aUnit(a))}${a.mode === 'monthly' ? ' · ' + t('thisMonth') : ''}`;
    const st = a.steps.length ? ` · ${a.steps.filter(s => s.done).length}/${a.steps.length} ${t('steps')}` : '';
    const due = a.dueDate ? ` · ${t('dueOn', { d: fmtShort(a.dueDate) })}` : '';
    return `${t('typeMilestone')}${st}${due}`;
  }
  function actRow(a) {
    const d = domById(a.domainId) || { color: '#64748b', icon: '•' };
    const td = today();
    let end = '';
    if (a.status === 'active') {
      if (a.type === 'habit') { const on = doneOn(a, td); end = `<button class="check ${on ? 'on' : ''}" style="--c:${d.color}" data-act="toggleHabit" data-id="${a.id}" aria-label="${t('markDone')}">✓</button>`; }
      else if (a.type === 'numeric') end = `<button class="check plus" style="--c:${d.color}" data-act="addNumeric" data-id="${a.id}" aria-label="${t('addEntry')}">＋</button>`;
      else end = `<button class="check" style="--c:${d.color}" data-act="completeMilestone" data-id="${a.id}" aria-label="${t('markComplete')}">✓</button>`;
    } else if (a.status === 'done') end = `<span class="check on" style="--c:${d.color}">✓</span>`;
    else end = `<span class="status-pill">${t(a.status === 'paused' ? 'paused' : 'cancelled')}</span>`;
    const dots = a.type === 'habit' ? `<span class="wdots">${Array.from({ length: a.perWeek }, (_, i) => `<i class="${i < weekCount(a) ? 'on' : ''}" style="--c:${d.color}"></i>`).join('')}</span>` : bar(actProgress(a), d.color);
    return `<div class="item act ${a.status !== 'active' ? 'dim' : ''}">
      <button class="item-main" data-act="openActivity" data-id="${a.id}">
        <span class="item-icon" style="--c:${d.color}">${esc(d.icon)}</span>
        <span class="item-body"><span class="item-title">${esc(aTitle(a))}</span><span class="item-sub">${actSub(a)}</span>${dots}</span>
      </button>${end}</div>`;
  }
  function activitySheetHtml(a) {
    const d = domById(a.domainId) || {};
    let body = '';
    if (a.type === 'habit') {
      const td = today(); const ws = weekStartOf(td); const startW = addDays(ws, -7 * 11);
      let grid = '';
      for (let w = 0; w < 12; w++) {
        let col = '';
        for (let k = 0; k < 7; k++) {
          const day = addDays(startW, w * 7 + k); const fut = day > td;
          col += `<button class="hc ${doneOn(a, day) ? 'on' : ''} ${day === td ? 'today' : ''}" ${fut ? 'disabled' : `data-act="toggleHabitDay" data-id="${a.id}" data-d="${day}"`} style="--c:${d.color}" title="${day}"></button>`;
        }
        grid += `<div class="hc-col">${col}</div>`;
      }
      const total28 = a.logs.filter(l => l.d >= addDays(td, -27)).length;
      body = `<div class="kv"><span>${t('timesPerWeek')}</span><b>${a.perWeek}</b></div>
        <div class="kv"><span>${t('thisWeek')}</span><b>${weekCount(a)} / ${a.perWeek}</b></div>
        <div class="kv"><span>${t('last4weeks')}</span><b>${Math.round(clamp(total28 / (a.perWeek * 4), 0, 1) * 100)}%</b></div>
        <h3 class="sub-h">${t('history12w')}</h3><div class="heat" dir="ltr">${grid}</div><p class="hint">${t('heatHint')}</p>`;
    } else if (a.type === 'numeric') {
      const logs = a.logs.slice().sort((x, y) => x.d < y.d ? 1 : -1);
      body = `<div class="big-progress">${ring(actProgress(a), 110, fmtNum(numericValue(a)), `/ ${fmtNum(a.target)} ${esc(aUnit(a))}`)}<p class="muted">${a.mode === 'monthly' ? t('monthlyGoal') : t('totalGoal')}</p></div>
        ${a.status === 'active' ? `<button class="btn primary block" data-act="addNumeric" data-id="${a.id}">＋ ${t('addEntry')}</button>` : ''}
        <h3 class="sub-h">${t('entries')}</h3>
        ${logs.length ? `<div class="list compact">${logs.slice(0, 30).map(l => `<div class="item"><span class="item-body"><span class="item-title">${fmtNum(l.v)} ${esc(aUnit(a))}</span><span class="item-sub">${fmtDate(l.d)}</span></span><button class="icon-btn" data-act="delLog" data-id="${a.id}" data-lid="${l.id}" aria-label="${t('delete')}">🗑️</button></div>`).join('')}</div>` : `<p class="muted">${t('noEntries')}</p>`}`;
    } else {
      body = `${a.dueDate ? `<div class="kv"><span>${t('dueDate')}</span><b>${fmtDate(a.dueDate)}</b></div>` : ''}
        ${a.status === 'done' ? `<div class="kv"><span>${t('completedOn')}</span><b>${fmtDate(a.completedAt)}</b></div>` : ''}
        <h3 class="sub-h">${t('steps')}</h3>
        <div class="steps">${a.steps.map(s => `<label class="step"><input type="checkbox" data-in="toggleStep" data-id="${a.id}" data-sid="${s.id}" ${s.done ? 'checked' : ''}><span>${esc(s.t)}</span><button class="icon-btn sm" data-act="delStep" data-id="${a.id}" data-sid="${s.id}" aria-label="${t('delete')}">✕</button></label>`).join('') || `<p class="muted small">${t('noSteps')}</p>`}</div>
        <div class="add-step"><input id="newStep" placeholder="${t('addStepPh')}" maxlength="80"><button class="btn sm" data-act="addStep" data-id="${a.id}">＋</button></div>
        ${a.status === 'active' ? `<button class="btn primary block" data-act="completeMilestone" data-id="${a.id}">🎉 ${t('markComplete')}</button>` : a.status === 'done' ? `<button class="btn ghost block" data-act="reopenMilestone" data-id="${a.id}">${t('reopen')}</button>` : ''}`;
    }
    const also = (a.also || []).map(domById).filter(Boolean);
    return `${sheetHead(esc(aTitle(a)))}<div class="sheet-body">
      <div class="tags">${tag(d)}${also.map(x => `<span class="tag ghost" style="--c:${x.color}">＋ ${esc(x.icon)} ${esc(dShort(x))}</span>`).join('')}<span class="tag plain">${typeIcon(a.type)} ${typeLabel(a.type)}</span>
      ${a.status !== 'active' ? `<span class="status-pill">${t(a.status === 'done' ? 'completed' : a.status === 'paused' ? 'paused' : 'cancelled')}</span>` : ''}</div>
      ${a.note ? `<p class="note">${esc(a.note)}</p>` : ''}
      ${body}
      <div class="act-actions">
        <button class="btn ghost" data-act="editActivity" data-id="${a.id}">✏️ ${t('edit')}</button>
        ${a.status === 'active' ? `<button class="btn ghost" data-act="setStatus" data-id="${a.id}" data-v="paused">⏸️ ${t('pause')}</button><button class="btn ghost" data-act="setStatus" data-id="${a.id}" data-v="cancelled">🚫 ${t('cancelActivity')}</button>` : ''}
        ${a.status === 'paused' || a.status === 'cancelled' ? `<button class="btn ghost" data-act="setStatus" data-id="${a.id}" data-v="active">▶️ ${t('resume')}</button>` : ''}
        <button class="btn ghost danger-t" data-act="deleteActivity" data-id="${a.id}">🗑️ ${t('delete')}</button>
      </div></div>`;
  }
  const actById = id => state.activities.find(a => a.id === id);
  function refreshActSheet(a) { if (sheetStack.length) refreshSheet(activitySheetHtml(a)); rerender(); }

  // Library / add sheet
  function librarySheetHtml(domId) {
    const doms = activeDomains();
    if (!domId || !domById(domId)) domId = (priorities()[0] || {}).d ? priorities()[0].d.id : doms[0].id;
    const d = domById(domId);
    const taken = new Set(state.activities.filter(a => a.status !== 'cancelled').map(a => a.libId).filter(Boolean));
    const sugg = d.key ? D.ACTIVITIES.filter(x => x.d === d.key) : [];
    const suggIds = new Set(sugg.map(x => x.id));
    const mine = state.activities.filter(a => a.domainId === d.id && a.status !== 'cancelled' && !(a.libId && suggIds.has(a.libId)));
    return `${sheetHead(t('addActivity'))}<div class="sheet-body">
      <div class="chips-scroll">${doms.map(x => `<button class="dchip ${x.id === domId ? 'on' : ''}" style="--c:${x.color}" data-act="libDomain" data-id="${x.id}">${esc(x.icon)} ${esc(dShort(x))}</button>`).join('')}</div>
      <h3 class="sub-h">${t('suggestedFor', { d: esc(dName(d)) })}</h3>
      ${sugg.length ? `<div class="list">${sugg.map(s => {
        const same = findSame(state.activities, libCand(s)); const added = taken.has(s.id) || !!same;
        const inDom = same && same.domainId !== d.id ? domById(same.domainId) : null;
        const meta = s.type === 'habit' ? t('perWeekN', { n: s.perWeek }) : s.type === 'numeric' ? `${fmtNum(s.target)} ${L(s.unit)} · ${s.mode === 'monthly' ? t('perMonth') : t('total')}` : t('oneTime');
        const also = s.also.map(k => domById(k)).filter(Boolean);
        return `<div class="item sugg"><button class="item-main" data-act="libCustomize" data-lib="${s.id}" data-dom="${d.id}">
          <span class="type-ic">${typeIcon(s.type)}</span>
          <span class="item-body"><span class="item-title">${esc(L(s))}</span><span class="item-sub">${typeLabel(s.type)} · ${meta}</span>
          ${also.length ? `<span class="ripple">✨ ${t('alsoHelps')} ${also.map(x => esc(x.icon)).join(' ')}</span>` : ''}</span></button>
          ${added ? `<span class="added" ${inDom ? `title="${esc(t('chosenUnder', { d: dName(inDom) }))}"` : ''}>✓${inDom ? `<small>${esc(inDom.icon)}</small>` : ''}</span>` : `<button class="icon-btn sm" data-act="libCustomize" data-lib="${s.id}" data-dom="${d.id}" aria-label="${t('edit')}">✏️</button><button class="btn sm primary" data-act="libQuickAdd" data-lib="${s.id}" data-dom="${d.id}">${t('add')}</button>`}</div>`;
      }).join('')}</div>` : `<p class="muted">${t('noSuggestions')}</p>`}
      ${sugg.length ? `<p class="hint center">${t('libHint')}</p>` : ''}
      <h3 class="sub-h">${t('myOwnActivities')}</h3>
      ${mine.length ? `<div class="list">${mine.map(a => `<div class="item pick on" style="--c:${d.color}"><button class="item-main" data-act="editActivity" data-id="${a.id}"><span class="pick-box">✓</span>
        <span class="item-body"><span class="item-title">${esc(aTitle(a))}</span><span class="item-sub">${planSub(a)}</span></span></button>
        <button class="icon-btn sm" data-act="editActivity" data-id="${a.id}" aria-label="${t('edit')}">✏️</button></div>`).join('')}</div>` : ''}
      ${addOwnBox(d.id, 'libAddOwn')}
      <p class="hint">${t('addOwnHint')}</p>
      <button class="btn ghost block" data-act="newCustomActivity" data-dom="${d.id}">⚙️ ${t('createOwnMore')}</button></div>`;
  }
  function newActivityFromLib(s, domId, doms) {
    const has = k => doms ? doms.some(d => d.id === k) : !!domById(k);
    const a = {
      id: uid(), domainId: domId, libId: s.id, title: { en: s.en, ar: s.ar }, customTitle: null, type: s.type,
      also: s.also.filter(k => has(k) && k !== domId),
      status: 'active', createdAt: today(), logs: [], steps: [], note: ''
    };
    if (s.type === 'habit') a.perWeek = s.perWeek;
    if (s.type === 'numeric') { a.target = s.target; a.unit = s.unit; a.mode = s.mode; }
    return a;
  }
  // ---- One activity, one domain: the same idea (or the same name) is never chosen twice ----
  const normT = x => String(x || '').toLowerCase().replace(/[\u0660-\u0669\u06F0-\u06F9]/g, c => String(c.charCodeAt(0) & 15)).replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function actNames(a) {
    const lib = a.libId && ACTLIB[a.libId];
    return [a.customTitle, a.title && a.title.en, a.title && a.title.ar, lib && lib.en, lib && lib.ar].filter(Boolean).map(normT).filter(Boolean);
  }
  const libCand = x => ({ id: null, libId: x.id, title: { en: x.en, ar: x.ar } });
  // The activity in `list` that is the same as `cand` (same suggested idea, or same name in either language)
  function findSame(list, cand) {
    const names = new Set(actNames(cand));
    return list.find(a => a.id !== cand.id && a.status !== 'cancelled' && ((cand.libId && a.libId === cand.libId) || actNames(a).some(n => names.has(n))));
  }
  function domOf(a) { return ui.ob && !state.onboarded ? ui.ob.domains.find(d => d.id === a.domainId) : domById(a.domainId); }
  function sameToast(a) { const d = domOf(a); toast('⚠️ ' + t('alreadyChosen', { d: d ? dName(d) : '' })); }
  const blankActivity = (domId, title) => ({ id: uid(), domainId: domId, libId: null, title: null, customTitle: title || '', type: 'habit', perWeek: 3, also: [], status: 'active', createdAt: today(), logs: [], steps: [], note: '', mode: 'monthly' });
  // One-line plan summary of an activity (or a library suggestion): type · frequency / goal / due date
  function planSub(a) {
    const meta = a.type === 'habit' ? t('perWeekN', { n: a.perWeek || 3 })
      : a.type === 'numeric' ? `${fmtNum(a.target)} ${esc(aUnit(a))} · ${a.mode === 'total' ? t('total') : t('perMonth')}`
        : a.dueDate ? fmtDate(a.dueDate) : t('oneTime');
    return `${typeIcon(a.type)} ${typeLabel(a.type)} · ${meta}`;
  }
  // Inline "add your own" box (Enter or ＋ adds it as a weekly habit; ✏️ then adjusts it)
  function addOwnBox(domId, act) {
    return `<div class="add-own"><input data-own="${domId}" data-enter="${act}" data-dom="${domId}" maxlength="80" placeholder="${t('addOwnPh')}" enterkeyhint="done">
      <button class="btn sm primary" data-act="${act}" data-dom="${domId}" aria-label="${t('add')}">＋</button></div>`;
  }
  // Editor
  function editorHtml() {
    const a = ui.ae.a; const isNew = ui.ae.isNew;
    const doms = ui.ae.ob ? obDomains() : activeDomains();
    const stepsBox = isNew || ui.ae.ob;
    const unitStr = aUnit(a);
    return `${sheetHead(isNew ? t('newActivity') : t('editActivity'))}<div class="sheet-body">
      <label class="field"><span>${t('activityTitle')}</span><input id="ae-title" maxlength="80" value="${esc(aTitle(a))}" placeholder="${t('activityTitlePh')}"></label>
      <label class="field"><span>${t('domain')}</span><select id="ae-dom" data-in="aeDomain">${doms.map(d => `<option value="${d.id}" ${d.id === a.domainId ? 'selected' : ''}>${esc(d.icon)} ${esc(dName(d))}</option>`).join('')}</select></label>
      <div class="field"><span>${t('alsoBenefits')}</span><div class="chips-wrap">${doms.filter(d => d.id !== a.domainId).map(d => `<button class="dchip ${a.also.includes(d.id) ? 'on' : ''}" style="--c:${d.color}" data-act="aeAlso" data-id="${d.id}">${esc(d.icon)} ${esc(dShort(d))}</button>`).join('')}</div></div>
      <div class="field"><span>${t('activityType')}</span><div class="seg">${['habit', 'milestone', 'numeric'].map(ty => `<button class="${a.type === ty ? 'on' : ''}" data-act="aeType" data-v="${ty}">${typeIcon(ty)} ${typeLabel(ty)}</button>`).join('')}</div>
      <p class="hint">${t('typeHint_' + a.type)}</p></div>
      ${a.type === 'habit' ? `<div class="field"><span>${t('timesPerWeek')}</span><div class="stepper"><button class="btn sm" data-act="aePer" data-v="-1">−</button><b id="ae-per">${a.perWeek || 3}</b><button class="btn sm" data-act="aePer" data-v="1">＋</button></div></div>` : ''}
      ${a.type === 'milestone' ? `<label class="field"><span>${t('dueDateOpt')}</span><input type="date" id="ae-due" value="${a.dueDate || ''}"></label>
        ${stepsBox ? `<label class="field"><span>${t('stepsOpt')}</span><textarea id="ae-steps" rows="3" placeholder="${t('stepsPh')}">${ui.ae.ob ? esc(a.steps.map(x => x.t).join('\n')) : ''}</textarea></label>` : ''}` : ''}
      ${a.type === 'numeric' ? `<div class="row2"><label class="field"><span>${t('targetValue')}</span><input type="number" inputmode="decimal" step="any" id="ae-target" value="${a.target != null ? a.target : ''}"></label>
        <label class="field"><span>${t('unit')}</span><input id="ae-unit" maxlength="20" value="${esc(unitStr)}" placeholder="${t('unitPh')}"></label></div>
        <div class="field"><span>${t('goalPeriod')}</span><div class="seg"><button class="${a.mode !== 'total' ? 'on' : ''}" data-act="aeMode" data-v="monthly">${t('perMonth')}</button><button class="${a.mode === 'total' ? 'on' : ''}" data-act="aeMode" data-v="total">${t('totalForPeriod')}</button></div></div>` : ''}
      <label class="field"><span>${t('noteOpt')}</span><textarea id="ae-note" rows="2" maxlength="300" placeholder="${t('notePh')}">${esc(a.note || '')}</textarea></label>
      <div class="btn-row"><button class="btn ghost" data-act="closeSheet">${t('cancel')}</button><button class="btn primary" data-act="aeSave">${isNew ? t('addActivity') : t('save')}</button></div>
    </div>`;
  }
  function readEditorInputs() {
    const a = ui.ae.a; const s = sheetStack[sheetStack.length - 1]; if (!s) return;
    const v = id => { const el = $('#' + id, s); return el ? el.value : null; };
    const ti = v('ae-title'); if (ti != null) { a._title = ti; }
    const dom = v('ae-dom'); if (dom) a.domainId = dom;
    const due = v('ae-due'); if (due != null) a.dueDate = due || null;
    const st = v('ae-steps'); if (st != null) a._steps = st;
    const tg = v('ae-target'); if (tg != null) a.target = tg === '' ? null : Number(tg);
    const un = v('ae-unit'); if (un != null) a._unit = un;
    const nt = v('ae-note'); if (nt != null) a.note = nt;
  }
  function openEditor(a, isNew, ob) {
    ui.ae = { a: JSON.parse(JSON.stringify(a)), isNew, ob: !!ob };
    ui.ae.a.also = ui.ae.a.also || []; ui.ae.a.logs = ui.ae.a.logs || []; ui.ae.a.steps = ui.ae.a.steps || [];
    if (!ui.ae.a.perWeek) ui.ae.a.perWeek = 3;
    if (!ui.ae.a.mode) ui.ae.a.mode = 'monthly';
    openSheet(editorHtml());
  }
  function refreshEditor() {
    readEditorInputs();
    const a = ui.ae.a; const keepTitle = a._title;
    refreshSheet(editorHtml());
    const s = sheetStack[sheetStack.length - 1];
    if (keepTitle != null) $('#ae-title', s).value = keepTitle;
    if (a._steps != null && $('#ae-steps', s)) $('#ae-steps', s).value = a._steps;
    if (a._unit != null && $('#ae-unit', s)) $('#ae-unit', s).value = a._unit;
  }

  // ============ ACTIVITIES VIEW ============
  VIEWS.activities = function () {
    const doms = activeDomains();
    const groups = { active: ['active'], done: ['done'], other: ['paused', 'cancelled'] }[ui.actTab];
    let acts = state.activities.filter(a => groups.includes(a.status));
    if (ui.actDomain !== 'all') acts = acts.filter(a => actDomains(a).includes(ui.actDomain));
    const counts = { active: 0, done: 0, other: 0 };
    state.activities.forEach(a => { counts[a.status === 'active' ? 'active' : a.status === 'done' ? 'done' : 'other']++; });
    let listHtml = '';
    if (!acts.length) {
      listHtml = `<div class="empty"><div class="empty-ic">${ui.actTab === 'active' ? '🌱' : ui.actTab === 'done' ? '🏁' : '💤'}</div><p>${t(ui.actTab === 'active' ? 'noActiveActs' : ui.actTab === 'done' ? 'noDoneActs' : 'noOtherActs')}</p>
        ${ui.actTab === 'active' ? `<button class="btn primary" data-act="addActivity">${t('addActivity')}</button>` : ''}</div>`;
    } else {
      const byDom = {};
      acts.forEach(a => { (byDom[a.domainId] = byDom[a.domainId] || []).push(a); });
      listHtml = doms.concat(state.domains.filter(d => !d.active)).filter(d => byDom[d.id]).map(d => `<div class="group"><div class="group-h" style="--c:${d.color}">${esc(d.icon)} ${esc(dName(d))}</div>
        <div class="list">${byDom[d.id].map(actRow).join('')}</div></div>`).join('');
    }
    return `${header(t('tabActivities'), t('activitiesSub'))}<main class="view">
      <div class="seg wide">${['active', 'done', 'other'].map(k => `<button class="${ui.actTab === k ? 'on' : ''}" data-act="actTab" data-v="${k}">${t('tab_' + k)} <small>${counts[k]}</small></button>`).join('')}</div>
      <div class="chips-scroll"><button class="dchip ${ui.actDomain === 'all' ? 'on' : ''}" data-act="actDomain" data-id="all">${t('all')}</button>${doms.map(d => `<button class="dchip ${ui.actDomain === d.id ? 'on' : ''}" style="--c:${d.color}" data-act="actDomain" data-id="${d.id}">${esc(d.icon)} ${esc(dShort(d))}</button>`).join('')}</div>
      ${listHtml}<div class="spacer"></div></main>
      <button class="fab" data-act="addActivity" aria-label="${t('addActivity')}">＋</button>`;
  };

  // ============ DOMAIN VIEW ============
  VIEWS.domain = function (id) {
    const d = domById(id);
    if (!d) { setTimeout(() => go('home')); return ''; }
    const cur = currentScores()[d.id], base = baselineScores()[d.id];
    const tl = timeline(d.id); const p = state.period; const pj = projection(tl);
    const mom = momentum(d.id);
    const acts = state.activities.filter(a => actDomains(a).includes(d.id) && a.status !== 'cancelled');
    const taken = new Set(state.activities.filter(a => a.status !== 'cancelled').map(a => a.libId));
    const sugg = d.key ? D.ACTIVITIES.filter(x => x.d === d.key && !taken.has(x.id) && !findSame(state.activities, libCand(x))).slice(0, 3) : [];
    const span = diffDays(p.start, p.end);
    const chart = lineChart({
      x0: 0, x1: span, target: d.target,
      series: [{ pts: tl.map(q => ({ x: diffDays(p.start, q.date), y: q.v })), dots: true, area: true, color: d.color },
        pj != null && tl.length ? { pts: [{ x: diffDays(p.start, tl[tl.length - 1].date), y: tl[tl.length - 1].v }, { x: span, y: pj }], cls: 'dash', color: d.color } : { pts: [] }],
      xLabels: [{ x: 0, label: fmtShort(p.start), anchor: 'start' }, { x: span, label: fmtShort(p.end), anchor: 'end' }],
      todayX: clamp(diffDays(p.start, today()), 0, span)
    });
    return `${header(`${esc(d.icon)} ${esc(dName(d))}`, esc(dDesc(d)), { back: true })}<main class="view">
      <section class="card dom-hero" style="--c:${d.color}">
        <div class="dom-scores">
          <div><span>${t('layerStart')}</span><b>${fmt(base)}</b></div>
          <div class="main"><span>${t('layerNow')}</span><b>${fmt(cur)}</b><em>${face(cur)} ${cur != null ? scoreWord(cur) : ''}</em></div>
          <div><span>${t('layerTarget')}</span><b>${fmt(d.target)}</b></div>
        </div>
        ${bar((cur || 0) / 10, d.color)}
        <div class="dom-meta">${mom != null ? `<span>⚡ ${t('momentum')}: <b>${mom}%</b></span>` : ''}${pj != null ? `<span>🔮 ${t('projected')}: <b>${fmt(pj)}</b></span>` : ''}</div>
        <button class="btn primary block" data-act="quickScore" data-id="${d.id}">${t('updateScore')}</button>
      </section>
      <section class="card"><div class="card-head"><h2>${t('scoreHistory')}</h2></div>${chart}</section>
      <section class="card">
        <div class="card-head"><h2>${t('importanceAndTarget')}</h2></div>
        ${impButtons(d.importance, 'setImportance', d.id)}
        <div class="slider-row"><div class="slider-head"><span>${t('targetScore')}</span><b class="pill" id="tgtVal">${fmt(d.target)}</b></div>
        ${sliderHtml('tgt-' + d.id, d.target, d.color, `data-in="setTarget" data-id="${d.id}"`)}</div>
      </section>
      <section class="card">
        <div class="card-head"><h2>${t('activitiesFor')}</h2><button class="link-btn" data-act="addActivity" data-dom="${d.id}">＋ ${t('add')}</button></div>
        ${acts.length ? `<div class="list">${acts.map(actRow).join('')}</div>` : `<p class="muted">${t('noActsDomain')}</p>`}
        ${sugg.length ? `<h3 class="sub-h">💡 ${t('ideas')}</h3><div class="list">${sugg.map(s => `<div class="item sugg"><button class="item-main" data-act="libCustomize" data-lib="${s.id}" data-dom="${d.id}"><span class="type-ic">${typeIcon(s.type)}</span><span class="item-body"><span class="item-title">${esc(L(s))}</span><span class="item-sub">${typeLabel(s.type)}</span></span></button><button class="btn sm primary" data-act="libQuickAdd" data-lib="${s.id}" data-dom="${d.id}">${t('add')}</button></div>`).join('')}</div>` : ''}
      </section>
      ${dQuestions(d).length ? `<section class="card"><div class="card-head"><h2>${t('reflectQuestions')}</h2></div><ul class="qlist">${dQuestions(d).map(q => `<li>${esc(q)}</li>`).join('')}</ul></section>` : ''}
      <div class="spacer"></div></main>`;
  };
  function quickScoreSheet(id) {
    const d = domById(id); const cur = currentScores()[id];
    openSheet(`${sheetHead(`${esc(d.icon)} ${esc(dName(d))}`)}<div class="sheet-body">
      <p class="hint">${t('quickScoreHint')}</p>
      <div class="slider-row big"><div class="slider-head"><span id="qs-word">${face(cur || 5)} ${scoreWord(cur || 5)}</span><b class="pill" id="qs-val">${Math.round(cur || 5)}</b></div>
      ${sliderHtml('qs', cur || 5, d.color, 'data-in="qsSlide"')}</div>
      <button class="btn primary block" data-act="qsSave" data-id="${id}">${t('save')}</button></div>`);
  }

  // ============ CHECK-IN VIEW ============
  VIEWS.checkin = function () {
    if (ui.ci) return ui.ci.mode === 'quick' ? ciQuickHtml() : ciDeepHtml();
    const full = fullAssess(); const last = full[full.length - 1];
    const next = last ? addDays(last.date, 30) : today();
    const hist = full.slice().reverse();
    return `${header(t('tabCheckin'), t('checkinSub'))}<main class="view">
      <section class="card ci-status">
        <div class="ci-status-row"><div><span class="muted small">${t('lastCheckin')}</span><b>${last ? fmtDate(last.date) : '–'}</b></div>
        <div><span class="muted small">${t('nextCheckin')}</span><b class="${checkinDue() ? 'due' : ''}">${checkinDue() ? t('dueNow') : fmtDate(next)}</b></div></div>
      </section>
      <button class="ci-option" data-act="startCheckin" data-v="quick"><span class="ci-ic">⚡</span><span><b>${t('quickCheckin')}</b><small>${t('quickCheckinSub')}</small></span><span class="chev flip-rtl">›</span></button>
      <button class="ci-option deep ${deepDue() ? 'suggested' : ''}" data-act="startCheckin" data-v="deep"><span class="ci-ic">🔍</span><span><b>${t('deepCheckin')}</b><small>${t('deepCheckinSub')}</small>${deepDue() ? `<em>${t('recommendedNow')}</em>` : ''}</span><span class="chev flip-rtl">›</span></button>
      <p class="hint">${t('cadenceHint')}</p>
      <section class="card"><div class="card-head"><h2>${t('history')}</h2></div>
        ${hist.length ? `<div class="list">${hist.map((a, i) => {
          const sc = currentScores(a.date); const prev = hist[i + 1];
          const o = overall(sc), po = prev ? overall(currentScores(prev.date)) : null;
          return `<button class="item" data-act="openAssessment" data-id="${a.id}"><span class="item-icon plain">${a.type === 'deep' ? '🔍' : a.type === 'carry' ? '↪️' : i === hist.length - 1 ? '🚀' : '⚡'}</span>
          <span class="item-body"><span class="item-title">${fmtDate(a.date)}</span><span class="item-sub">${t(i === hist.length - 1 ? 'baseline' : a.type === 'deep' ? 'deepCheckin' : a.type === 'carry' ? 'carried' : 'quickCheckin')}${a.note ? ' · 📝' : ''}</span></span>
          <span class="score-badge">${fmt(o)}${po != null ? `<em class="${o >= po ? 'up' : 'down'}">${signed(o - po)}</em>` : ''}</span></button>`;
        }).join('')}</div>` : `<p class="muted">${t('noHistory')}</p>`}
      </section><div class="spacer"></div></main>`;
  };
  function ciQuickHtml() {
    const ci = ui.ci; const prev = currentScores();
    return `${header(t('quickCheckin'), t('quickCheckinIntro'), { back: true })}<main class="view">
      ${activeDomains().map(d => {
        const v = ci.scores[d.id]; const pv = prev[d.id]; const dl = pv != null ? v - pv : 0;
        return `<section class="card slider-card" style="--c:${d.color}">
          <div class="slider-head"><span class="sh-name">${esc(d.icon)} ${esc(dName(d))}</span><span class="sh-right"><em class="delta ${dl > 0 ? 'up' : dl < 0 ? 'down' : ''}" id="dl-${d.id}">${pv != null && dl ? signed(dl) : ''}</em><b class="pill" id="val-${d.id}">${v}</b></span></div>
          ${sliderHtml('s-' + d.id, v, d.color, `data-in="ciSlide" data-id="${d.id}"`)}
          <div class="slider-foot"><span>${t('previous')}: ${fmt(pv)}</span><span id="w-${d.id}">${face(v)} ${scoreWord(v)}</span></div></section>`;
      }).join('')}
      <section class="card"><label class="field"><span>📝 ${t('reflection')}</span><textarea id="ci-note" rows="3" maxlength="600" placeholder="${t('reflectionPh')}">${esc(ci.note || '')}</textarea></label></section>
      <button class="btn primary block lg" data-act="ciSave">${t('saveCheckin')}</button><div class="spacer"></div></main>`;
  }
  function ciDeepHtml() {
    const ci = ui.ci; const doms = activeDomains();
    if (ci.step >= doms.length) {
      return `${header(t('deepCheckin'), t('almostDone'), { back: true })}<main class="view">
        <div class="ob-progress"><i style="width:100%"></i></div>
        <section class="card">${radar({ domains: doms, layers: [{ scores: currentScores(), cls: 'l-start' }, { scores: ci.scores, cls: 'l-now', dots: true }] })}</section>
        <section class="card"><label class="field"><span>📝 ${t('reflection')}</span><textarea id="ci-note" rows="4" maxlength="600" placeholder="${t('reflectionPh')}">${esc(ci.note || '')}</textarea></label></section>
        <div class="btn-row"><button class="btn ghost" data-act="ciPrev">${t('back')}</button><button class="btn primary" data-act="ciSave">${t('saveCheckin')}</button></div><div class="spacer"></div></main>`;
    }
    const d = doms[ci.step]; const qs = dQuestions(d);
    const ans = ci.answers[d.id];
    const avg = ans && ans.length ? r1(ans.reduce((a, b) => a + b, 0) / ans.length) : ci.scores[d.id];
    return `${header(t('deepCheckin'), t('stepOf', { a: ci.step + 1, b: doms.length }), { back: true })}<main class="view">
      <div class="ob-progress"><i style="width:${(ci.step) / doms.length * 100}%"></i></div>
      <section class="card deep-head" style="--c:${d.color}"><div class="deep-ic">${esc(d.icon)}</div><h2>${esc(dName(d))}</h2><p class="muted">${esc(dDesc(d))}</p>
        <div class="deep-score"><b id="deepAvg">${fmt(avg)}</b><span>/10</span></div></section>
      ${qs.length ? qs.map((q, i) => `<section class="card slider-card" style="--c:${d.color}"><p class="q">${esc(q)}</p>
        ${sliderHtml(`dq-${i}`, ans[i], d.color, `data-in="deepSlide" data-id="${d.id}" data-i="${i}"`)}
        <div class="slider-foot"><span>${t('disagree')}</span><b id="dqv-${i}">${ans[i]}</b><span>${t('agree')}</span></div></section>`).join('') :
        `<section class="card slider-card" style="--c:${d.color}"><p class="q">${t('noQuestionsQuick')}</p>${sliderHtml('dq-0', ci.scores[d.id], d.color, `data-in="ciSlide" data-id="${d.id}"`)}<div class="slider-foot"><span></span><b id="val-${d.id}">${ci.scores[d.id]}</b><span></span></div></section>`}
      <div class="btn-row"><button class="btn ghost" data-act="ciPrev" ${ci.step === 0 ? 'disabled' : ''}>${t('back')}</button><button class="btn primary" data-act="ciNext">${t('next')}</button></div><div class="spacer"></div></main>`;
  }
  function startCheckin(mode) {
    const cur = currentScores(); const scores = {}, answers = {};
    activeDomains().forEach(d => {
      const v = Math.round(cur[d.id] != null ? cur[d.id] : 5); scores[d.id] = v;
      const n = dQuestions(d).length; if (mode === 'deep' && n) answers[d.id] = Array(n).fill(v);
    });
    ui.ci = { mode, scores, answers, step: 0, note: '' };
    if (ui.cur.name !== 'checkin') go('checkin'); else render('checkin', null, true);
  }
  function saveCheckin() {
    const ci = ui.ci; const noteEl = $('#ci-note'); if (noteEl) ci.note = noteEl.value.trim();
    const prevScores = currentScores(); const prevO = overall(prevScores);
    const methods = {};
    activeDomains().forEach(d => { methods[d.id] = ci.mode === 'deep' && ci.answers[d.id] ? 'deep' : 'quick'; });
    const a = { id: uid(), date: today(), ts: Date.now(), type: ci.mode, scores: Object.assign({}, ci.scores), answers: ci.mode === 'deep' ? ci.answers : undefined, methods, note: ci.note };
    state.assessments.push(a); ui.ci = null; save();
    const nowO = overall(currentScores());
    render('checkin', null, true);
    resultSheet(prevScores, a.scores, prevO, nowO);
  }
  function resultSheet(prev, now, prevO, nowO) {
    const doms = activeDomains(); const dl = prevO != null ? nowO - prevO : 0;
    const rows = doms.map(d => ({ d, a: prev[d.id], b: now[d.id] })).filter(x => x.b != null);
    const up = rows.filter(x => x.a != null && x.b > x.a).length;
    openSheet(`${sheetHead(t('checkinSaved'))}<div class="sheet-body">
      <div class="result-top"><div class="big-num">${fmt(nowO)}</div>${prevO != null ? `<div class="delta ${dl >= 0 ? 'up' : 'down'}">${signed(dl)}</div>` : ''}</div>
      <p class="center">${dl > 0.05 ? t('resultUp') : dl < -0.05 ? t('resultDown') : t('resultSame')}</p>
      ${radar({ domains: doms, layers: [{ scores: prev, cls: 'l-start' }, { scores: now, cls: 'l-now', dots: true }], size: 300 })}
      <div class="list compact">${rows.map(x => `<div class="item"><span class="item-icon" style="--c:${x.d.color}">${esc(x.d.icon)}</span><span class="item-body"><span class="item-title">${esc(dName(x.d))}</span></span><span class="score-badge">${fromTo(fmt(x.a), `<b>${fmt(x.b)}</b>`)}${x.a != null && x.b !== x.a ? `<em class="${x.b > x.a ? 'up' : 'down'}">${signed(x.b - x.a)}</em>` : ''}</span></div>`).join('')}</div>
      <button class="btn primary block" data-act="closeSheet">${t('great')}</button></div>`);
    if (dl > 0.05 || up >= 2) setTimeout(confetti, 300);
  }
  function assessmentSheet(id) {
    const a = state.assessments.find(x => x.id === id); if (!a) return;
    const full = fullAssess(); const idx = full.findIndex(x => x.id === id);
    const prev = idx > 0 ? currentScores(addDays(a.date, -1)) : null;
    const sc = currentScores(a.date);
    const doms = activeDomains();
    openSheet(`${sheetHead(fmtDate(a.date))}<div class="sheet-body">
      ${radar({ domains: doms, layers: (prev ? [{ scores: prev, cls: 'l-start' }] : []).concat([{ scores: sc, cls: 'l-now', dots: true }]), size: 300 })}
      ${a.note ? `<div class="note">📝 ${esc(a.note)}</div>` : ''}
      <div class="list compact">${doms.filter(d => a.scores[d.id] != null).map(d => `<div class="item"><span class="item-icon" style="--c:${d.color}">${esc(d.icon)}</span><span class="item-body"><span class="item-title">${esc(dName(d))}</span><span class="item-sub">${a.methods && a.methods[d.id] === 'deep' ? t('deepMethod') : t('quickMethod')}</span></span><span class="score-badge"><b>${fmt(a.scores[d.id])}</b></span></div>`).join('')}</div>
      ${full.length > 1 ? `<button class="btn ghost danger-t block" data-act="deleteAssessment" data-id="${a.id}">🗑️ ${t('deleteCheckin')}</button>` : ''}</div>`);
  }

  // ============ PROGRESS VIEW ============
  VIEWS.progress = function () {
    const p = state.period; const span = diffDays(p.start, p.end);
    const tl = timeline(); const pj = projection(tl); const tgtO = overall(targetScores());
    const cur = currentScores(), base = baselineScores();
    const doms = activeDomains();
    const chart = lineChart({
      x0: 0, x1: span, target: tgtO,
      series: [{ pts: tl.map(q => ({ x: diffDays(p.start, q.date), y: q.v })), dots: true, area: true },
        pj != null && tl.length ? { pts: [{ x: diffDays(p.start, tl[tl.length - 1].date), y: tl[tl.length - 1].v }, { x: span, y: pj }], cls: 'dash' } : { pts: [] }],
      xLabels: [{ x: 0, label: fmtShort(p.start), anchor: 'start' }, { x: span / 2, label: fmtShort(addDays(p.start, Math.round(span / 2))) }, { x: span, label: fmtShort(p.end), anchor: 'end' }],
      todayX: clamp(diffDays(p.start, today()), 0, span)
    });
    const from30 = addDays(today(), -29);
    const logs30 = state.activities.reduce((s, a) => s + a.logs.filter(l => l.d >= from30).length, 0);
    const msDone = state.activities.filter(a => a.type === 'milestone' && a.status === 'done').length;
    const letter = state.letter;
    let letterHtml;
    if (!letter) letterHtml = `<p class="muted">${t('letterIntro')}</p><button class="btn primary block" data-act="writeLetter">✉️ ${t('writeLetter')}</button>`;
    else if (letter.opened || today() >= letter.openOn) letterHtml = `<p class="muted">${t('letterReady', { d: fmtDate(letter.written) })}</p><button class="btn primary block" data-act="openLetter">💌 ${t('openLetter')}</button>`;
    else letterHtml = `<p>🔒 ${t('letterSealed', { d: fmtDate(letter.openOn) })}</p><button class="link-btn" data-act="openLetterEarly">${t('openEarly')}</button>`;
    return `${header(t('tabProgress'), t('progressSub'))}<main class="view">
      <section class="card"><div class="card-head"><h2>${t('overallJourney')}</h2></div>${chart}
        <div class="legend"><span><i class="lg-line"></i>${t('actual')}</span><span><i class="lg-dash"></i>${t('projection')}</span><span><i class="lg-target"></i>${t('layerTarget')}</span></div>
        <p class="proj">${pj != null ? `🔮 ${t('projectionLine', { x: fmt(pj) })}${tgtO != null ? ' ' + (pj >= tgtO - 0.2 ? t('onTrack') : t('needPush')) : ''}` : t('projectionNeedMore')}</p></section>
      <section class="card"><div class="card-head"><h2>${t('startVsNow')}</h2></div>
        ${radar({ domains: doms, layers: [{ scores: targetScores(), cls: 'l-target' }, { scores: base, cls: 'l-start' }, { scores: cur, cls: 'l-now', dots: true }], interactive: true })}
        <div class="list compact">${doms.map(d => { const a = base[d.id], b = cur[d.id]; const dl = b != null && a != null ? b - a : 0;
          return `<button class="item" data-act="openDomain" data-id="${d.id}"><span class="item-icon" style="--c:${d.color}">${esc(d.icon)}</span><span class="item-body"><span class="item-title">${esc(dName(d))}</span>
          <span class="tri-bar"><i class="s" style="width:${(a || 0) * 10}%"></i><i class="n" style="width:${(b || 0) * 10}%;background:${d.color}"></i><i class="t" style="inset-inline-start:${(d.target || 0) * 10}%"></i></span></span>
          <span class="score-badge">${fromTo(fmt(a), `<b>${fmt(b)}</b>`)}${dl ? `<em class="${dl > 0 ? 'up' : 'down'}">${signed(dl)}</em>` : ''}</span></button>`; }).join('')}</div></section>
      <section class="card"><div class="card-head"><h2>${t('activityStats')}</h2></div>
        <div class="stats four">
          <div class="stat"><b>${logs30}</b><span>${t('logs30')}</span></div>
          <div class="stat"><b>${streak()}</b><span>${t('currentStreak')}</span></div>
          <div class="stat"><b>${longestStreak()}</b><span>${t('bestStreak')}</span></div>
          <div class="stat"><b>${msDone}</b><span>${t('milestonesDone')}</span></div>
        </div></section>
      <section class="card"><div class="card-head"><h2>${t('badges')}</h2><span class="muted small">${Object.keys(state.badges).length}/${D.BADGES.length}</span></div>
        <div class="badge-grid">${D.BADGES.map(b => { const got = state.badges[b.key]; return `<div class="badge ${got ? '' : 'locked'}"><div class="b-ic">${got ? b.icon : '🔒'}</div><b>${L(b.name)}</b><small>${L(b.desc)}</small></div>`; }).join('')}</div></section>
      <section class="card"><div class="card-head"><h2>✉️ ${t('futureLetter')}</h2></div>${letterHtml}</section>
      <button class="btn ghost block" data-act="shareWheel">📤 ${t('shareWheel')}</button>
      <p class="hint center">${t('shareHint')}</p>
      <div class="spacer"></div></main>`;
  };

  // ============ SETTINGS VIEW ============
  VIEWS.settings = function () {
    const s = state.settings; const p = state.period;
    const doms = activeDomains();
    return `${header(t('tabSettings'))}<main class="view">
      <section class="card"><div class="card-head"><h2>${t('profile')}</h2></div>
        <label class="field"><span>${t('yourName')}</span><input id="set-name" maxlength="30" value="${esc(state.profile.name)}" data-in="setName" placeholder="${t('namePh')}"></label>
        <div class="field"><span>${t('language')}</span><div class="seg"><button class="${lang() === 'ar' ? 'on' : ''}" data-act="setLang" data-v="ar">العربية</button><button class="${lang() === 'en' ? 'on' : ''}" data-act="setLang" data-v="en">English</button></div></div>
        <div class="field"><span>${t('theme')}</span><div class="seg">${['auto', 'light', 'dark'].map(k => `<button class="${s.theme === k ? 'on' : ''}" data-act="setTheme" data-v="${k}">${t('theme_' + k)}</button>`).join('')}</div></div>
        <label class="field"><span>${t('weekStarts')}</span><select data-in="setWeekStart">${[[6, 'saturday'], [0, 'sunday'], [1, 'monday']].map(([v, k]) => `<option value="${v}" ${s.weekStart === v ? 'selected' : ''}>${t(k)}</option>`).join('')}</select></label>
      </section>
      <section class="card"><div class="card-head"><h2>${t('myPeriod')}</h2></div>
        <div class="row2"><label class="field"><span>${t('startDate')}</span><input type="date" value="${p.start}" data-in="setPeriod" data-k="start"></label>
        <label class="field"><span>${t('endDate')}</span><input type="date" value="${p.end}" data-in="setPeriod" data-k="end"></label></div>
        <p class="hint">${t('periodHint')}</p>
        <button class="btn ghost block" data-act="newPeriod">🔄 ${t('startNewPeriod')}</button>
      </section>
      <section class="card"><div class="card-head"><h2>${t('myDomains')}</h2><span class="muted small">${doms.length}/${MAX_DOMAINS}</span></div>
        <div class="list">${doms.map((d, i) => `<div class="item"><span class="item-icon" style="--c:${d.color}">${esc(d.icon)}</span>
          <span class="item-body"><span class="item-title">${esc(dName(d))}</span><span class="item-sub">${t('importanceN', { n: d.importance })} · ${t('targetN', { n: fmt(d.target) })}</span></span>
          <span class="item-tools"><span class="reorder"><button class="icon-btn xs" data-act="moveDomain" data-id="${d.id}" data-v="-1" ${i === 0 ? 'disabled' : ''} aria-label="up">▲</button><button class="icon-btn xs" data-act="moveDomain" data-id="${d.id}" data-v="1" ${i === doms.length - 1 ? 'disabled' : ''} aria-label="down">▼</button></span>
          <button class="icon-btn sm" data-act="editDomain" data-id="${d.id}" aria-label="${t('edit')}">✏️</button><button class="icon-btn sm" data-act="removeDomain" data-id="${d.id}" aria-label="${t('remove')}">🗑️</button></span></div>`).join('')}</div>
        ${doms.length < MAX_DOMAINS ? `<button class="btn ghost block" data-act="addDomain">＋ ${t('addDomain')}</button>` : `<p class="hint">${t('maxDomains')}</p>`}
      </section>
      <section class="card"><div class="card-head"><h2>🛡️ ${t('dataBackup')}</h2></div>
        <p class="muted">${t('privacyNote')}</p>
        <div class="kv"><span>${t('lastBackup')}</span><b>${state.lastBackup ? fmtDate(state.lastBackup) : t('never')}</b></div>
        <div class="btn-row"><button class="btn primary" data-act="exportBackup">⬇️ ${t('exportBackup')}</button><button class="btn ghost" data-act="importBackup">⬆️ ${t('importBackup')}</button></div>
        <input type="file" id="importFile" accept="application/json,.json" hidden data-in="importFile">
        <button class="link-btn" data-act="showSnapshots">🕓 ${t('autoSnapshots')}</button>
      </section>
      <section class="card"><div class="card-head"><h2>📲 ${t('installApp')}</h2></div>
        ${isStandalone() ? `<p class="muted">✅ ${t('installedAlready')}</p>` : `<p class="muted">${t('installHelp')}</p><button class="btn ghost block" data-act="install">${t('howToInstall')}</button>`}
      </section>
      <section class="card"><div class="card-head"><h2>${t('about')}</h2></div><p class="muted">${t('aboutText')}</p><p class="muted small">v${VERSION}</p></section>
      <section class="card danger-zone"><div class="card-head"><h2>${t('dangerZone')}</h2></div><button class="btn danger block" data-act="resetAll">${t('resetAll')}</button></section>
      <div class="spacer"></div></main>`;
  };

  // Domain editor
  function domainEditorHtml() {
    const de = ui.de; const d = de.d; const lib = d.key ? LIB[d.key] : null;
    const icons = Array.from(new Set([d.icon].concat(lib ? [lib.icon] : []).concat(D.ICONS)));
    return `${sheetHead(de.isNew ? t('addCustomDomain') : t('editDomain'))}<div class="sheet-body">
      <label class="field"><span>${t('domainName')}</span><input id="de-name" maxlength="40" value="${esc(d.name || (lib ? L(lib.name) : ''))}" placeholder="${t('domainNamePh')}"></label>
      ${lib && d.name ? `<button class="link-btn" data-act="deResetName">↺ ${t('resetName')}</button>` : ''}
      <div class="field"><span>${t('icon')}</span><div class="emoji-grid">${icons.map(ic => `<button class="emoji ${ic === d.icon ? 'on' : ''}" data-act="dePick" data-k="icon" data-v="${esc(ic)}">${esc(ic)}</button>`).join('')}</div></div>
      <div class="field"><span>${t('color')}</span><div class="color-grid">${D.COLORS.map(c => `<button class="swatch ${c === d.color ? 'on' : ''}" style="background:${c}" data-act="dePick" data-k="color" data-v="${c}" aria-label="${c}"></button>`).join('')}</div></div>
      ${de.full ? `<div class="field"><span>${t('importance')}</span>${impButtons(d.importance, 'dePickImp', 'x')}</div>
        <div class="slider-row"><div class="slider-head"><span>${t('targetScore')}</span><b class="pill" id="de-tv">${d.target}</b></div>${sliderHtml('de-target', d.target, d.color, 'data-in="deTarget"')}</div>` : ''}
      ${!lib ? `<div class="field"><span>${t('customQuestions')}</span><p class="hint">${t('customQuestionsHint')}</p>${[0, 1, 2, 3].map(i => `<input class="mb" id="de-q${i}" maxlength="120" value="${esc((d.q || [])[i] || '')}" placeholder="${t('questionN', { n: i + 1 })}">`).join('')}</div>` : ''}
      <div class="btn-row"><button class="btn ghost" data-act="closeSheet">${t('cancel')}</button><button class="btn primary" data-act="deSave">${t('save')}</button></div></div>`;
  }
  function openDomainEditor(d, opts) {
    ui.de = Object.assign({ d: JSON.parse(JSON.stringify(d)) }, opts);
    openSheet(domainEditorHtml());
  }
  function readDomainEditor() {
    const s = sheetStack[sheetStack.length - 1]; const d = ui.de.d; const lib = d.key ? LIB[d.key] : null;
    const nm = $('#de-name', s).value.trim();
    d.name = lib && (nm === L(lib.name) || nm === lib.name.en || nm === lib.name.ar || !nm) ? null : nm;
    if (!lib) d.q = [0, 1, 2, 3].map(i => $('#de-q' + i, s).value.trim()).filter(Boolean);
  }

  // ============ ONBOARDING ============
  const PRESETS = ['12m', 'eoy', 'next', 'custom'];
  function presetDates(k) {
    const td = today(); const y = Number(td.slice(0, 4));
    if (k === 'eoy') return { start: td, end: `${y}-12-31` };
    if (k === 'next') return { start: `${y + 1}-01-01`, end: `${y + 1}-12-31` };
    return { start: td, end: addDays(addMonths(td, 12), -1) };
  }
  function newOb() {
    const pd = presetDates('12m');
    return {
      step: 0, lang: detectLang(), name: '', preset: '12m', start: pd.start, end: pd.end,
      domains: D.DOMAINS.map(d => ({ id: d.key, key: d.key, name: null, icon: d.icon, color: d.color, on: d.core, importance: 3, target: null, q: null })),
      scores: {}, deep: {}, deepOpen: {}, acts: [], letter: ''
    };
  }
  function saveDraft() { try { localStorage.setItem(DRAFT, JSON.stringify(ui.ob)); } catch (e) { /* ignore */ } }
  function obDomains() { return ui.ob.domains.filter(d => d.on); }
  function obScore(d) {
    const ob = ui.ob;
    if (ob.deepOpen[d.id] && ob.deep[d.id]) return r1(ob.deep[d.id].reduce((a, b) => a + b, 0) / ob.deep[d.id].length);
    return ob.scores[d.id] != null ? ob.scores[d.id] : 5;
  }
  function obName(d) { return d.name || (d.key ? L(LIB[d.key].name) : ''); }
  VIEWS.onboarding = function () {
    if (!ui.ob) { try { ui.ob = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) { ui.ob = null; } if (!ui.ob) ui.ob = newOb(); }
    if (!ui.ob.acts) { // drafts saved by v1.0 kept only library ids
      const ds = ui.ob.domains.filter(d => d.on);
      ui.ob.acts = (ui.ob.picks || []).map(id => ACTLIB[id]).filter(x => x && ds.some(d => d.id === x.d)).map(x => newActivityFromLib(x, x.d, ds));
      delete ui.ob.picks;
    }
    const ob = ui.ob; state.settings.lang = ob.lang; applyChrome();
    const steps = [obWelcome, obAbout, obDomainsStep, obImportance, obCurrent, obTargets, obActivities, obFinish];
    const total = steps.length; const st = clamp(ob.step, 0, total - 1);
    const body = steps[st]();
    const foot = st === 0 ? '' : `<div class="ob-foot"><button class="btn ghost" data-act="obBack">${t('back')}</button><button class="btn primary" data-act="obNext">${st === total - 1 ? t('finishSetup') : t('next')}</button></div>`;
    return `<main class="view ob">${st > 0 ? `<div class="ob-top"><div class="ob-progress"><i style="width:${st / (total - 1) * 100}%"></i></div><span class="muted small">${t('stepOf', { a: st, b: total - 1 })}</span>
      <button class="chip-btn" data-act="toggleLang">${lang() === 'ar' ? 'EN' : 'ع'}</button></div>` : ''}
      <div class="ob-step">${body}</div>${foot}</main>`;
  };
  function obWelcome() {
    const demo = {}; const doms = D.DOMAINS.filter(d => d.core).map(d => ({ id: d.key, key: d.key, icon: d.icon, color: d.color }));
    [7, 5, 6, 4, 8, 6, 5, 3, 7].forEach((v, i) => { demo[doms[i].id] = v; });
    return `<div class="welcome">
      <div class="welcome-wheel">${radar({ domains: doms, layers: [{ scores: demo, cls: 'l-now', dots: true }], labels: false, size: 240, cls: 'spin-in' })}</div>
      <h1>${t('welcomeTitle')}</h1><p class="lead">${t('welcomeLead')}</p>
      <div class="how"><div><span>📏</span><b>${t('how1')}</b><small>${t('how1s')}</small></div><div><span>🎯</span><b>${t('how2')}</b><small>${t('how2s')}</small></div><div><span>📈</span><b>${t('how3')}</b><small>${t('how3s')}</small></div></div>
      <p class="muted small">${t('chooseLanguage')}</p>
      <div class="lang-pick"><button class="btn ${ui.ob.lang === 'ar' ? 'primary' : 'ghost'} lg" data-act="obLang" data-v="ar">العربية</button><button class="btn ${ui.ob.lang === 'en' ? 'primary' : 'ghost'} lg" data-act="obLang" data-v="en">English</button></div>
      <button class="btn primary block lg" data-act="obNext">${t('getStarted')} ${ARR()}</button>
      <p class="muted small center">🔒 ${t('privateNote')}</p>
      <button class="link-btn" data-act="importBackup">${t('restoreFromBackup')}</button>
      <input type="file" id="importFile" accept="application/json,.json" hidden data-in="importFile">
    </div>`;
  }
  function obAbout() {
    const ob = ui.ob; const y = Number(today().slice(0, 4));
    const label = { '12m': t('preset12m'), eoy: t('presetEoy', { y }), next: t('presetNext', { y: y + 1 }), custom: t('presetCustom') };
    const sub = k => { if (k === 'custom') return t('presetCustomSub'); const p = presetDates(k); return `${fmtDate(p.start)} ${ARR()} ${fmtDate(p.end)}`; };
    return `<h2 class="ob-h">${t('obAboutTitle')}</h2>
      <label class="field"><span>${t('yourName')}</span><input id="ob-name" maxlength="30" value="${esc(ob.name)}" placeholder="${t('namePh')}" data-in="obName"></label>
      <div class="field"><span>${t('choosePeriod')}</span>
      <div class="preset-list">${PRESETS.map(k => `<button class="preset ${ob.preset === k ? 'on' : ''}" data-act="obPreset" data-v="${k}"><b>${label[k]}${k === '12m' ? ` <em>${t('recommended')}</em>` : ''}</b><small>${sub(k)}</small></button>`).join('')}</div></div>
      ${ob.preset === 'custom' ? `<div class="row2"><label class="field"><span>${t('startDate')}</span><input type="date" id="ob-start" value="${ob.start}" data-in="obDate" data-k="start"></label><label class="field"><span>${t('endDate')}</span><input type="date" id="ob-end" value="${ob.end}" data-in="obDate" data-k="end"></label></div>` : ''}
      <p class="hint">${t('periodHint')}</p>`;
  }
  function obDomainsStep() {
    const ob = ui.ob; const n = obDomains().length;
    return `<h2 class="ob-h">${t('obDomainsTitle')}</h2><p class="muted">${t('obDomainsSub', { min: MIN_DOMAINS, max: MAX_DOMAINS })}</p>
      <div class="counter ${n < MIN_DOMAINS ? 'bad' : ''}">${t('selectedN', { n, max: MAX_DOMAINS })}</div>
      <div class="tiles">${ob.domains.map(d => `<button class="tile ${d.on ? 'on' : ''}" style="--c:${d.color}" data-act="obToggleDom" data-id="${d.id}">
        <span class="tile-ic">${esc(d.icon)}</span><b>${esc(obName(d))}</b><small>${d.key ? esc(L(LIB[d.key].desc)) : t('customDomain')}</small>${d.on ? '<i class="tick">✓</i>' : ''}
        ${!d.key || d.on ? `<span class="tile-edit" data-act="obEditDom" data-id="${d.id}" role="button" aria-label="${t('edit')}">✏️</span>` : ''}</button>`).join('')}
        ${n < MAX_DOMAINS ? `<button class="tile add" data-act="obAddCustom"><span class="tile-ic">＋</span><b>${t('addCustomDomain')}</b><small>${t('customDomainSub')}</small></button>` : ''}</div>`;
  }
  function obImportance() {
    return `<h2 class="ob-h">${t('obImpTitle')}</h2><p class="muted">${t('obImpSub')}</p>
      <div class="list">${obDomains().map(d => `<div class="item col-item"><div class="ci-row"><span class="item-icon" style="--c:${d.color}">${esc(d.icon)}</span><b>${esc(obName(d))}</b></div>${impButtons(d.importance, 'obImp', d.id)}</div>`).join('')}</div>`;
  }
  function obCurrent() {
    const ob = ui.ob;
    return `<h2 class="ob-h">${t('obCurTitle')}</h2><p class="muted">${t('obCurSub')}</p>
      ${obDomains().map(d => {
        const v = obScore(d); const open = ob.deepOpen[d.id]; const qs = d.key ? LIB[d.key].q.map(L) : (d.q || []);
        return `<section class="card slider-card" style="--c:${d.color}">
          <div class="slider-head"><span class="sh-name">${esc(d.icon)} ${esc(obName(d))}</span><b class="pill" id="obv-${d.id}">${fmt(v)}</b></div>
          ${open ? qs.map((q, i) => `<p class="q sm">${esc(q)}</p>${sliderHtml(`obq-${d.id}-${i}`, ob.deep[d.id][i], d.color, `data-in="obDeep" data-id="${d.id}" data-i="${i}"`)}`).join('') + `<div class="slider-foot"><span>${t('disagree')}</span><span>${t('agree')}</span></div>`
          : `${sliderHtml('obs-' + d.id, v, d.color, `data-in="obScore" data-id="${d.id}"`)}<div class="slider-foot"><span id="obw-${d.id}">${face(v)} ${scoreWord(v)}</span></div>`}
          ${qs.length ? `<button class="link-btn" data-act="obDeepToggle" data-id="${d.id}">${open ? '⚡ ' + t('useQuickSlider') : '🔍 ' + t('answerQuestions', { n: qs.length })}</button>` : ''}
        </section>`;
      }).join('')}`;
  }
  function obTargets() {
    const ob = ui.ob; const doms = obDomains();
    const cur = {}, tgt = {};
    doms.forEach(d => { cur[d.id] = obScore(d); if (d.target == null) d.target = clamp(Math.round(cur[d.id]) + 2, 1, 10); tgt[d.id] = d.target; });
    return `<h2 class="ob-h">${t('obTgtTitle')}</h2><p class="muted">${t('obTgtSub')}</p>
      <div class="card wheel-card" id="obRadar">${radar({ domains: doms.map(d => Object.assign({}, d, { name: d.name })), layers: [{ scores: tgt, cls: 'l-target' }, { scores: cur, cls: 'l-now', dots: true }] })}
      <div class="legend"><span><i class="lg-now"></i>${t('layerNow')}</span><span><i class="lg-target"></i>${t('layerTarget')}</span></div></div>
      ${doms.map(d => `<section class="card slider-card" style="--c:${d.color}"><div class="slider-head"><span class="sh-name">${esc(d.icon)} ${esc(obName(d))}</span>
        <span class="sh-right"><small class="muted"><bdi>${fmt(cur[d.id])}</bdi> ${ARR()}</small><b class="pill" id="obt-${d.id}">${d.target}</b></span></div>
        ${sliderHtml('obt-s-' + d.id, d.target, d.color, `data-in="obTarget" data-id="${d.id}"`)}</section>`).join('')}`;
  }
  function obActivities() {
    const ob = ui.ob; const doms = obDomains();
    const pr = doms.map(d => ({ d, p: Math.max(0, d.target - obScore(d)) * d.importance })).sort((a, b) => b.p - a.p);
    const showAll = ob.showAllActs;
    const list = showAll ? pr : pr.slice(0, 3);
    return `<h2 class="ob-h">${t('obActTitle')}</h2><p class="muted">${t('obActSub')}</p>
      ${list.map((x, i) => {
        const d = x.d;
        const sugg = d.key ? D.ACTIVITIES.filter(a => a.d === d.key) : [];
        const suggIds = new Set(sugg.map(s => s.id));
        const mine = ob.acts.filter(a => a.domainId === d.id && !(a.libId && suggIds.has(a.libId)));
        return `<section class="card"><div class="group-h" style="--c:${d.color}">${!showAll || i < 3 ? `<span class="rank">${i + 1}</span>` : ''}${esc(d.icon)} ${esc(obName(d))}</div>
        <div class="list">${sugg.map(s => {
          const a = ob.acts.find(y => y.libId === s.id && y.domainId === d.id);
          const other = a ? null : findSame(ob.acts, libCand(s));
          if (other) {
            const od = doms.find(y => y.id === other.domainId);
            return `<div class="item pick taken" style="--c:${d.color}"><span class="pick-box">✓</span><span class="item-body"><span class="item-title">${esc(L(s))}</span>
            <span class="item-sub">🔒 ${esc(t('chosenUnder', { d: od ? obName(od) : '' }))}</span></span></div>`;
          }
          return `<div class="item pick ${a ? 'on' : ''}" style="--c:${d.color}"><button class="item-main" data-act="obPick" data-lib="${s.id}" data-dom="${d.id}">
          <span class="pick-box">${a ? '✓' : ''}</span><span class="item-body"><span class="item-title">${esc(a ? aTitle(a) : L(s))}</span><span class="item-sub">${planSub(a || s)}</span></span></button>
          <button class="icon-btn sm" data-act="obEditAct" data-lib="${s.id}" data-dom="${d.id}" aria-label="${t('edit')}">✏️</button></div>`;
        }).join('')}
        ${mine.map(a => `<div class="item pick on own" style="--c:${d.color}"><button class="item-main" data-act="obEditAct" data-id="${a.id}">
          <span class="pick-box">✓</span><span class="item-body"><span class="item-title">${esc(aTitle(a))}</span><span class="item-sub">${planSub(a)}</span></span></button>
          <button class="icon-btn sm" data-act="obEditAct" data-id="${a.id}" aria-label="${t('edit')}">✏️</button>
          <button class="icon-btn sm" data-act="obRemoveAct" data-id="${a.id}" aria-label="${t('remove')}">✕</button></div>`).join('')}</div>
        ${addOwnBox(d.id, 'obAddOwn')}</section>`;
      }).join('')}
      <p class="hint center">${t('addOwnHint')}</p>
      <button class="btn ghost block" data-act="obShowAll">${showAll ? t('showFocusOnly') : t('showAllDomains')}</button>
      <p class="hint center">${t('pickedN', { n: ob.acts.length })} · ${t('canChangeLater')}</p>`;
  }
  function obFinish() {
    return `<div class="center"><div class="big-emoji">✉️</div><h2 class="ob-h">${t('obLetterTitle')}</h2><p class="muted">${t('obLetterSub')}</p></div>
      <label class="field"><textarea id="ob-letter" rows="7" maxlength="2000" data-in="obLetter" placeholder="${t('letterPh')}">${esc(ui.ob.letter)}</textarea></label>
      <p class="hint center">🔒 ${t('letterOpensOn', { d: fmtDate(ui.ob.end) })}</p>`;
  }
  function finishOnboarding() {
    const ob = ui.ob;
    const s = blankState(); s.settings.lang = ob.lang; s.profile.name = ob.name.trim();
    s.period = { start: ob.start, end: ob.end };
    s.domains = obDomains().map(d => ({ id: d.id, key: d.key, name: d.name, icon: d.icon, color: d.color, importance: d.importance, target: d.target, active: true, q: d.key ? null : (d.q || []) }));
    const scores = {}, methods = {}, answers = {};
    obDomains().forEach(d => { scores[d.id] = obScore(d); methods[d.id] = ob.deepOpen[d.id] ? 'deep' : 'quick'; if (ob.deepOpen[d.id]) answers[d.id] = ob.deep[d.id]; });
    s.assessments.push({ id: uid(), date: ob.start <= today() ? ob.start : today(), ts: Date.now(), type: 'quick', scores, methods, answers, note: '', baseline: true });
    state = s;
    (ob.acts || []).forEach(a => {
      if (!domById(a.domainId)) return; // its domain was switched off after picking
      state.activities.push(Object.assign({}, a, { also: (a.also || []).filter(k => domById(k) && k !== a.domainId), createdAt: today(), status: 'active', logs: [] }));
    });
    if (ob.letter.trim()) state.letter = { text: ob.letter.trim(), written: today(), openOn: ob.end, opened: false };
    state.onboarded = true;
    save(true); requestPersistence();
    try { localStorage.removeItem(DRAFT); } catch (e) { /* ignore */ }
    ui.ob = null;
    location.hash = '#/home'; route();
    setTimeout(() => { confetti(); toast('🚀 ' + t('wheelReady')); }, 300);
    checkBadges(false);
  }

  // ============ Backup ============
  async function exportBackup() {
    const prevBackup = state.lastBackup;
    state.lastBackup = today(); // recorded inside the file too, so a restored copy knows it was backed up
    const data = JSON.stringify({ app: 'lifewheel', version: VERSION, exportedAt: new Date().toISOString(), state });
    state.lastBackup = prevBackup;
    const name = `life-wheel-backup-${today()}.json`;
    let ok = false;
    try {
      const file = new File([data], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && /android|iphone|ipad|ipod/i.test(navigator.userAgent + (isIOS() ? 'iphone' : ''))) {
        try { await navigator.share({ files: [file], title: name }); ok = true; } catch (e) { if (e && e.name === 'AbortError') return; }
      }
    } catch (e) { /* File constructor unsupported */ }
    if (!ok) {
      const blob = new Blob([data], { type: 'application/json' }); const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000); ok = true;
    }
    if (ok) { state.lastBackup = today(); save(); toast('🛡️ ' + t('backupSaved')); rerender(); }
  }
  function validBackup(o) {
    const s = o && (o.app === 'lifewheel' ? o.state : null);
    return s && Array.isArray(s.domains) && Array.isArray(s.assessments) ? s : null;
  }
  async function importBackupFile(file) {
    let obj = null;
    try { obj = JSON.parse(await file.text()); } catch (e) { obj = null; }
    const s = validBackup(obj);
    if (!s) { toast('⚠️ ' + t('invalidBackup')); return; }
    if (state.onboarded) {
      const ok = await confirmBox(t('importConfirm', { d: obj.exportedAt ? fmtDate(obj.exportedAt.slice(0, 10)) : '?' }), { ok: t('restore'), danger: true, icon: '⬆️' });
      if (!ok) return;
      try { localStorage.setItem('lifewheel.beforeImport', JSON.stringify(state)); } catch (e) { /* ignore */ }
    }
    state = migrate(s); state.onboarded = true; save(true);
    try { localStorage.removeItem(DRAFT); } catch (e) { /* ignore */ }
    ui.ob = null; toast('✅ ' + t('restored')); location.hash = '#/home'; route();
  }
  async function showSnapshots() {
    const keys = ((await IDB.keys()) || []).filter(k => String(k).startsWith('snap-')).sort().reverse();
    openSheet(`${sheetHead(t('autoSnapshots'))}<div class="sheet-body"><p class="muted">${t('snapshotsHint')}</p>
      ${keys.length ? `<div class="list">${keys.map(k => `<div class="item"><span class="item-body"><span class="item-title">${fmtDate(k.slice(5))}</span></span><button class="btn sm ghost" data-act="restoreSnap" data-k="${k}">${t('restore')}</button></div>`).join('')}</div>` : `<p class="muted">${t('noSnapshots')}</p>`}</div>`);
  }

  // ============ Share wheel image ============
  async function shareWheel() {
    const doms = activeDomains(); const cur = currentScores(); const base = baselineScores();
    const W = 1080, H = 1350; const rtl = lang() === 'ar';
    const rad = radar({ domains: doms, exp: true, size: 900, layers: [
      { scores: targetScores(), stroke: '#f59e0b', dash: true, sw: 3 },
      { scores: base, stroke: '#94a3b8', sw: 3 },
      { scores: cur, stroke: '#6366f1', fill: '#6366f1', fo: 0.22, sw: 5, dots: true }] });
    const inner = rad.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    const ov = overall(cur), ovB = overall(base);
    const font = `font-family="-apple-system, 'Segoe UI', Roboto, Tahoma, 'Noto Sans Arabic', sans-serif"`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" ${font}>
      <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eef2ff"/><stop offset="1" stop-color="#fdf4ff"/></linearGradient>
      <linearGradient id="hd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4f46e5"/><stop offset="1" stop-color="#9333ea"/></linearGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#bg)"/><rect width="${W}" height="190" fill="url(#hd)"/>
      <text x="${W / 2}" y="95" text-anchor="middle" font-size="58" font-weight="800" fill="#fff" ${rtl ? 'direction="rtl"' : ''}>${esc(t('appName'))}</text>
      <text x="${W / 2}" y="150" text-anchor="middle" font-size="32" fill="#e0e7ff" ${rtl ? 'direction="rtl"' : ''}>${esc((state.profile.name ? state.profile.name + ' · ' : '') + fmtDate(today()))}</text>
      <g transform="translate(90,215)">${inner}</g>
      <rect x="140" y="1150" width="800" height="150" rx="28" fill="#fff"/>
      <text x="${W / 2}" y="1230" text-anchor="middle" font-size="64" font-weight="800" fill="#4f46e5">${fmt(ov)} / 10</text>
      <text x="${W / 2}" y="1278" text-anchor="middle" font-size="30" fill="#64748b" ${rtl ? 'direction="rtl"' : ''}>${esc(t('overall'))}${ovB != null && ov != null ? ' · ' + esc(t('sinceStart')) + ' ' + signed(ov - ovB) : ''}</text></svg>`;
    try {
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
      const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(img, 0, 0); URL.revokeObjectURL(url);
      const blob = await new Promise(res => c.toBlob(res, 'image/png'));
      const name = `my-wheel-${today()}.png`; const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: t('appName') }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000);
    } catch (e) { toast('⚠️ ' + t('shareFailed')); }
  }

  // ============ New period ============
  function newPeriodSheet() {
    const y = Number(today().slice(0, 4));
    openSheet(`${sheetHead(t('startNewPeriod'))}<div class="sheet-body"><p class="muted">${t('newPeriodIntro')}</p>
      <div class="preset-list">${['12m', 'next'].map(k => { const p = presetDates(k); return `<button class="preset" data-act="confirmNewPeriod" data-v="${k}"><b>${k === '12m' ? t('preset12m') : t('presetNext', { y: y + 1 })}</b><small>${fmtDate(p.start)} ${ARR()} ${fmtDate(p.end)}</small></button>`; }).join('')}</div>
      <p class="hint">${t('newPeriodHint')}</p></div>`);
  }
  function doNewPeriod(k) {
    const p = presetDates(k); const old = state.period;
    const cur = currentScores();
    state.archive.push({ start: old.start, end: old.end, baseline: baselineScores(), final: cur, overallStart: overall(baselineScores()), overallEnd: overall(cur), closedOn: today() });
    state.period = { start: p.start, end: p.end };
    state.assessments.push({ id: uid(), date: p.start <= today() ? p.start : today(), ts: Date.now(), type: 'carry', scores: Object.assign({}, cur), methods: {}, note: '' });
    if (state.letter && (state.letter.opened || today() >= state.letter.openOn)) state.letter = null;
    save(); closeAllSheets(() => { go('home'); toast('🔄 ' + t('newPeriodStarted')); });
  }

  // ============ Letter ============
  function letterSheet() {
    openSheet(`${sheetHead('✉️ ' + t('futureLetter'))}<div class="sheet-body"><p class="muted">${t('obLetterSub')}</p>
      <label class="field"><textarea id="letterTxt" rows="8" maxlength="2000" placeholder="${t('letterPh')}"></textarea></label>
      <p class="hint">🔒 ${t('letterOpensOn', { d: fmtDate(state.period.end) })}</p>
      <button class="btn primary block" data-act="sealLetter">${t('sealLetter')}</button></div>`);
  }
  function showLetter() {
    const l = state.letter; l.opened = true; save();
    openSheet(`${sheetHead('💌 ' + t('futureLetter'))}<div class="sheet-body"><p class="muted small">${t('writtenOn', { d: fmtDate(l.written) })}</p><div class="letter">${esc(l.text).replace(/\n/g, '<br>')}</div>
      <button class="btn ghost danger-t block" data-act="deleteLetter">🗑️ ${t('delete')}</button></div>`);
  }

  // ============ Install ============
  function installFlow() {
    if (ui.deferredPrompt) {
      ui.deferredPrompt.prompt();
      ui.deferredPrompt.userChoice.finally(() => { ui.deferredPrompt = null; rerender(); });
      return;
    }
    const ios = isIOS();
    openSheet(`${sheetHead('📲 ' + t('installApp'))}<div class="sheet-body">
      <ol class="install-steps">${(ios ? ['iosStep1', 'iosStep2', 'iosStep3'] : ['andStep1', 'andStep2', 'andStep3']).map(k => `<li>${t(k)}</li>`).join('')}</ol>
      <p class="hint">${t('installAfter')}</p><button class="btn primary block" data-act="closeSheet">${t('ok')}</button></div>`);
  }

  // ============ Actions ============
  const A = {};
  A.closeSheet = () => closeSheet();
  A.goBack = () => { ui.ci = null; if (history.length > 1 && ui.cur.name === 'domain') history.back(); else if (ui.cur.name === 'checkin') render('checkin', null, true); else go('home'); };
  A.toggleLang = () => {
    const nl = lang() === 'ar' ? 'en' : 'ar';
    if (ui.ob && !state.onboarded) { ui.ob.lang = nl; saveDraft(); } else { state.settings.lang = nl; save(true); }
    rerender();
  };
  A.setLang = el => { state.settings.lang = el.dataset.v; save(true); rerender(); };
  A.setTheme = el => { state.settings.theme = el.dataset.v; save(true); rerender(); };
  A.nextMsg = () => { nextMsg(); if (ui.msgTimer) { clearInterval(ui.msgTimer); ui.msgTimer = setInterval(() => nextMsg(), 8000); } };
  A.toggleLayer = el => { const k = el.dataset.v; ui.layers[k] = !ui.layers[k]; if (!ui.layers.now && !ui.layers.start && !ui.layers.target) ui.layers.now = true; rerender(); };
  A.openDomain = el => closeAllSheets(() => go('domain/' + encodeURIComponent(el.dataset.id)));
  A.addActivity = el => openSheet(librarySheetHtml(el.dataset.dom || (ui.actDomain !== 'all' ? ui.actDomain : null)));
  A.libDomain = el => refreshSheet(librarySheetHtml(el.dataset.id));
  A.libQuickAdd = el => {
    const s = ACTLIB[el.dataset.lib]; const same = findSame(state.activities, libCand(s)); if (same) { sameToast(same); return; }
    const a = newActivityFromLib(s, el.dataset.dom);
    state.activities.push(a); save(); toast('✅ ' + t('activityAdded'));
    if (sheetStack.length) refreshSheet(librarySheetHtml(el.dataset.dom)); rerender();
  };
  A.libCustomize = el => {
    const s = ACTLIB[el.dataset.lib]; const same = findSame(state.activities, libCand(s)); if (same) { sameToast(same); return; }
    openEditor(newActivityFromLib(s, el.dataset.dom), true);
  };
  A.newCustomActivity = el => openEditor(blankActivity(el.dataset.dom || activeDomains()[0].id, ''), true);
  A.libAddOwn = el => {
    const sh = sheetStack[sheetStack.length - 1]; const dom = el.dataset.dom;
    const inp = $(`[data-own="${dom}"]`, sh); const v = inp ? inp.value.trim() : '';
    if (!v) { if (inp) inp.focus(); toast('⚠️ ' + t('titleRequired')); return; }
    const same = findSame(state.activities, { id: null, customTitle: v }); if (same) { sameToast(same); return; }
    state.activities.push(blankActivity(dom, v)); save(); toast('✅ ' + t('activityAdded'));
    refreshSheet(librarySheetHtml(dom)); rerender();
  };
  A.editActivity = el => openEditor(actById(el.dataset.id), false);
  A.aeType = el => { readEditorInputs(); ui.ae.a.type = el.dataset.v; refreshEditor(); };
  A.aeMode = el => { readEditorInputs(); ui.ae.a.mode = el.dataset.v; refreshEditor(); };
  A.aePer = el => { ui.ae.a.perWeek = clamp((ui.ae.a.perWeek || 3) + Number(el.dataset.v), 1, 7); const b = $('#ae-per', sheetStack[sheetStack.length - 1]); if (b) b.textContent = ui.ae.a.perWeek; };
  A.aeAlso = el => { const a = ui.ae.a; const id = el.dataset.id; a.also = a.also.includes(id) ? a.also.filter(x => x !== id) : a.also.concat(id); el.classList.toggle('on'); };
  A.aeSave = () => {
    readEditorInputs(); const a = ui.ae.a;
    const title = (a._title || '').trim();
    if (!title) { toast('⚠️ ' + t('titleRequired')); return; }
    const libTitle = a.title ? L(a.title) : null;
    a.customTitle = libTitle && (title === a.title.en || title === a.title.ar) ? null : title;
    if (!a.title && !a.customTitle) a.customTitle = title;
    { const same = findSame(ui.ae.ob ? ui.ob.acts : state.activities, a); if (same) { sameToast(same); return; } }
    if (a.type === 'numeric') {
      if (!(a.target > 0)) { toast('⚠️ ' + t('targetRequired')); return; }
      const u = (a._unit != null ? a._unit : aUnit(a)).trim();
      if (!(a.unit && typeof a.unit === 'object' && (u === a.unit.en || u === a.unit.ar))) a.unit = u;
    }
    const newSteps = a.type === 'milestone' && a._steps != null ? a._steps.split('\n').map(x => x.trim()).filter(Boolean).map(x => ({ id: uid(), t: x, done: false })) : null;
    if (newSteps) a.steps = ui.ae.ob ? newSteps : a.steps.concat(newSteps);
    a.also = (a.also || []).filter(x => x !== a.domainId);
    delete a._title; delete a._steps; delete a._unit;
    const list = ui.ae.ob ? ui.ob.acts : state.activities;
    const i = list.findIndex(x => x.id === a.id);
    if (i >= 0) list[i] = a; else list.push(a);
    if (ui.ae.ob) saveDraft(); else save();
    closeAllSheets(() => { rerender(); toast('✅ ' + t(ui.ae && ui.ae.isNew ? 'activityAdded' : 'saved')); });
  };
  A.openActivity = el => { const a = actById(el.dataset.id); if (a) openSheet(activitySheetHtml(a)); };
  A.toggleHabit = el => {
    const a = actById(el.dataset.id); const td = today();
    if (doneOn(a, td)) a.logs = a.logs.filter(l => l.d !== td);
    else { a.logs.push({ id: uid(), d: td, v: 1 }); if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* ignore */ }
      if (weekCount(a) === a.perWeek) setTimeout(() => { toast('🎉 ' + t('weeklyGoalHit')); confetti(); }, 150); }
    save(); refreshActSheet(a);
  };
  A.toggleHabitDay = el => {
    const a = actById(el.dataset.id); const d = el.dataset.d;
    if (doneOn(a, d)) a.logs = a.logs.filter(l => l.d !== d); else a.logs.push({ id: uid(), d, v: 1 });
    save(); refreshActSheet(a);
  };
  A.addNumeric = el => {
    const a = actById(el.dataset.id);
    openSheet(`${sheetHead(esc(aTitle(a)))}<div class="sheet-body">
      <div class="row2"><label class="field"><span>${t('amount')}${aUnit(a) ? ` (${esc(aUnit(a))})` : ''}</span><input id="nv" type="number" inputmode="decimal" step="any"></label>
      <label class="field"><span>${t('date')}</span><input id="nd" type="date" value="${today()}" max="${today()}"></label></div>
      <button class="btn primary block" data-act="saveNumeric" data-id="${a.id}">${t('save')}</button></div>`, { cls: 'sheet-sm', onMount: s => setTimeout(() => $('#nv', s).focus(), 250) });
  };
  A.saveNumeric = el => {
    const a = actById(el.dataset.id); const s = sheetStack[sheetStack.length - 1];
    const v = Number($('#nv', s).value); const d = $('#nd', s).value || today();
    if (!v) { toast('⚠️ ' + t('enterAmount')); return; }
    const before = actProgress(a);
    a.logs.push({ id: uid(), d, v }); save(); closeSheet();
    if (before < 1 && actProgress(a) >= 1) setTimeout(() => { toast('🎉 ' + t('goalReached')); confetti(); }, 200);
    else toast('✅ ' + t('entryAdded'));
    setTimeout(() => refreshActSheet(a), 50);
  };
  A.delLog = el => { const a = actById(el.dataset.id); a.logs = a.logs.filter(l => l.id !== el.dataset.lid); save(); refreshActSheet(a); };
  A.completeMilestone = async el => {
    const a = actById(el.dataset.id);
    if (a.steps.some(s => !s.done)) { const ok = await confirmBox(t('completeWithOpenSteps'), { icon: '🎯', ok: t('markComplete') }); if (!ok) return; }
    a.status = 'done'; a.completedAt = today(); save(); confetti(); toast('🎉 ' + t('milestoneDone'));
    setTimeout(() => refreshActSheet(a), 50);
  };
  A.reopenMilestone = el => { const a = actById(el.dataset.id); a.status = 'active'; a.completedAt = null; save(); refreshActSheet(a); };
  A.addStep = el => {
    const a = actById(el.dataset.id); const inp = $('#newStep', sheetStack[sheetStack.length - 1]); const v = inp.value.trim(); if (!v) return;
    a.steps.push({ id: uid(), t: v, done: false }); save(); refreshActSheet(a);
    setTimeout(() => { const n = $('#newStep', sheetStack[sheetStack.length - 1]); if (n) n.focus(); }, 30);
  };
  A.delStep = el => { const a = actById(el.dataset.id); a.steps = a.steps.filter(s => s.id !== el.dataset.sid); save(); refreshActSheet(a); };
  A.setStatus = el => { const a = actById(el.dataset.id); a.status = el.dataset.v; save(); toast(t('status_' + el.dataset.v)); refreshActSheet(a); };
  A.deleteActivity = async el => {
    const a = actById(el.dataset.id);
    const ok = await confirmBox(t('deleteActivityConfirm', { t: esc(aTitle(a)) }), { ok: t('delete'), danger: true, icon: '🗑️' });
    if (!ok) return;
    state.activities = state.activities.filter(x => x.id !== a.id); save(); closeAllSheets(() => rerender());
  };
  A.actTab = el => { ui.actTab = el.dataset.v; rerender(); };
  A.actDomain = el => { ui.actDomain = el.dataset.id; rerender(); };
  A.quickScore = el => quickScoreSheet(el.dataset.id);
  A.qsSave = el => {
    const id = el.dataset.id; const v = Number($('#qs', sheetStack[sheetStack.length - 1]).value);
    state.assessments.push({ id: uid(), date: today(), ts: Date.now(), type: 'quick', partial: true, scores: { [id]: v }, methods: { [id]: 'quick' }, note: '' });
    save(); closeSheet(); toast('✅ ' + t('scoreUpdated')); setTimeout(rerender, 50);
  };
  A.setImportance = el => { const d = domById(el.dataset.id); d.importance = Number(el.dataset.v); save(); rerender(); };
  A.startCheckin = el => startCheckin(el.dataset.v);
  A.ciNext = () => { ui.ci.step++; render('checkin', null, true); };
  A.ciPrev = () => { const n = $('#ci-note'); if (n) ui.ci.note = n.value; ui.ci.step = Math.max(0, ui.ci.step - 1); render('checkin', null, true); };
  A.ciSave = () => saveCheckin();
  A.openAssessment = el => assessmentSheet(el.dataset.id);
  A.deleteAssessment = async el => {
    const ok = await confirmBox(t('deleteCheckinConfirm'), { ok: t('delete'), danger: true, icon: '🗑️' }); if (!ok) return;
    state.assessments = state.assessments.filter(a => a.id !== el.dataset.id); save(); closeAllSheets(() => rerender());
  };
  A.writeLetter = () => letterSheet();
  A.sealLetter = () => {
    const v = $('#letterTxt', sheetStack[sheetStack.length - 1]).value.trim(); if (!v) return;
    state.letter = { text: v, written: today(), openOn: state.period.end, opened: false }; save(); closeSheet(); toast('🔒 ' + t('letterSealedToast')); setTimeout(rerender, 50);
  };
  A.openLetter = () => showLetter();
  A.openLetterEarly = async () => { const ok = await confirmBox(t('openEarlyConfirm'), { icon: '✉️', ok: t('openLetter') }); if (ok) setTimeout(showLetter, 280); };
  A.deleteLetter = async () => { const ok = await confirmBox(t('deleteLetterConfirm'), { danger: true, ok: t('delete'), icon: '🗑️' }); if (!ok) return; state.letter = null; save(); closeAllSheets(() => rerender()); };
  A.shareWheel = () => shareWheel();
  A.newPeriod = () => newPeriodSheet();
  A.confirmNewPeriod = async el => { const ok = await confirmBox(t('newPeriodConfirm'), { icon: '🔄', ok: t('startNewPeriod') }); if (ok) doNewPeriod(el.dataset.v); };
  A.exportBackup = () => exportBackup();
  A.importBackup = () => { const f = $('#importFile'); if (f) { f.value = ''; f.click(); } };
  A.snoozeBackup = () => { state.settings.backupSnooze = addDays(today(), 7); save(true); rerender(); };
  A.showSnapshots = () => showSnapshots();
  A.restoreSnap = async el => {
    const ok = await confirmBox(t('restoreSnapConfirm', { d: fmtDate(el.dataset.k.slice(5)) }), { danger: true, ok: t('restore'), icon: '🕓' }); if (!ok) return;
    const raw = await IDB.get(el.dataset.k); if (!raw) return;
    try { localStorage.setItem('lifewheel.beforeImport', JSON.stringify(state)); } catch (e) { /* ignore */ }
    state = migrate(JSON.parse(raw)); save(true); closeAllSheets(() => { toast('✅ ' + t('restored')); route(); });
  };
  A.install = () => installFlow();
  A.dismissInstall = () => { state.settings.installDismissed = true; save(true); rerender(); };
  A.resetAll = async () => {
    const ok = await confirmBox(t('resetConfirm'), { danger: true, ok: t('resetAll'), icon: '⚠️' }); if (!ok) return;
    const ok2 = await confirmBox(t('resetConfirm2'), { danger: true, ok: t('yesDelete'), icon: '⚠️' }); if (!ok2) return;
    try { localStorage.setItem('lifewheel.beforeImport', JSON.stringify(state)); } catch (e) { /* ignore */ }
    const l = lang(); state = blankState(); state.settings.lang = l; persist(); ui.ob = null;
    closeAllSheets(() => { location.hash = ''; route(); });
  };
  A.moveDomain = el => {
    const id = el.dataset.id; const dir = Number(el.dataset.v); const act = activeDomains(); const i = act.findIndex(d => d.id === id); const j = i + dir;
    if (j < 0 || j >= act.length) return;
    const ai = state.domains.indexOf(act[i]), aj = state.domains.indexOf(act[j]);
    [state.domains[ai], state.domains[aj]] = [state.domains[aj], state.domains[ai]]; save(true); rerender();
  };
  A.editDomain = el => openDomainEditor(domById(el.dataset.id), { full: true, mode: 'edit' });
  A.removeDomain = async el => {
    if (activeDomains().length <= MIN_DOMAINS) { toast('⚠️ ' + t('minDomains', { n: MIN_DOMAINS })); return; }
    const d = domById(el.dataset.id);
    const ok = await confirmBox(t('removeDomainConfirm', { d: esc(dName(d)) }), { danger: true, ok: t('remove'), icon: '🗑️' }); if (!ok) return;
    d.active = false; state.activities.forEach(a => { if (a.domainId === d.id && a.status === 'active') a.status = 'paused'; }); save(); rerender();
  };
  A.addDomain = () => {
    const avail = D.DOMAINS.filter(x => !activeDomains().some(d => d.key === x.key));
    openSheet(`${sheetHead(t('addDomain'))}<div class="sheet-body"><div class="list">${avail.map(x => `<button class="item" data-act="addLibDomain" data-k="${x.key}"><span class="item-icon" style="--c:${x.color}">${x.icon}</span><span class="item-body"><span class="item-title">${L(x.name)}</span><span class="item-sub">${L(x.desc)}</span></span><span class="chev">＋</span></button>`).join('')}</div>
      <button class="btn ghost block" data-act="addCustomDomain">✏️ ${t('addCustomDomain')}</button></div>`);
  };
  A.addLibDomain = el => {
    const k = el.dataset.k; let d = state.domains.find(x => x.key === k);
    if (d) d.active = true;
    else { const lib = LIB[k]; d = { id: k, key: k, name: null, icon: lib.icon, color: lib.color, importance: 3, target: 7, active: true, q: null }; state.domains.push(d); }
    save(true); closeAllSheets(() => { rerender(); quickScoreSheet(d.id); });
  };
  A.addCustomDomain = () => { closeAllSheets(() => openDomainEditor({ id: 'c' + uid(), key: null, name: '', icon: '⭐', color: '#6366f1', importance: 3, target: 7, active: true, q: [] }, { full: true, mode: 'add', isNew: true })); };
  A.dePick = el => {
    ui.de.d[el.dataset.k] = el.dataset.v;
    $$(`[data-act="dePick"][data-k="${el.dataset.k}"]`, sheetStack[sheetStack.length - 1]).forEach(b => b.classList.toggle('on', b === el));
  };
  A.dePickImp = el => { ui.de.d.importance = Number(el.dataset.v); const s = sheetStack[sheetStack.length - 1]; const box = el.parentElement; box.outerHTML = impButtons(ui.de.d.importance, 'dePickImp', 'x'); void s; };
  A.deResetName = () => { ui.de.d.name = null; const s = sheetStack[sheetStack.length - 1]; $('#de-name', s).value = L(LIB[ui.de.d.key].name); };
  A.deSave = () => {
    readDomainEditor(); const d = ui.de.d;
    if (!d.key && !d.name) { toast('⚠️ ' + t('nameRequired')); return; }
    const mode = ui.de.mode;
    if (mode === 'ob' || mode === 'obAdd') {
      const i = ui.ob.domains.findIndex(x => x.id === d.id);
      if (i >= 0) ui.ob.domains[i] = Object.assign(ui.ob.domains[i], d); else ui.ob.domains.push(Object.assign(d, { on: true }));
      saveDraft(); closeSheet(); setTimeout(rerender, 30); return;
    }
    const i = state.domains.findIndex(x => x.id === d.id);
    if (i >= 0) state.domains[i] = Object.assign(state.domains[i], d); else state.domains.push(d);
    save(); closeSheet();
    setTimeout(() => { rerender(); if (mode === 'add') quickScoreSheet(d.id); }, 50);
  };
  // Onboarding actions
  A.obLang = el => { ui.ob.lang = el.dataset.v; saveDraft(); rerender(); };
  A.obNext = () => {
    const ob = ui.ob;
    if (ob.step === 1) { if (ob.end <= ob.start) { toast('⚠️ ' + t('endAfterStart')); return; } }
    if (ob.step === 2) { const n = obDomains().length; if (n < MIN_DOMAINS) { toast('⚠️ ' + t('minDomains', { n: MIN_DOMAINS })); return; } }
    if (ob.step === 7) { finishOnboarding(); return; }
    ob.step++; saveDraft(); render('onboarding', null, true);
  };
  A.obBack = () => { ui.ob.step = Math.max(0, ui.ob.step - 1); saveDraft(); render('onboarding', null, true); };
  A.obPreset = el => { const ob = ui.ob; ob.preset = el.dataset.v; if (ob.preset !== 'custom') Object.assign(ob, presetDates(ob.preset)); saveDraft(); rerender(); };
  A.obToggleDom = (el, e) => {
    if (e.target.closest('.tile-edit')) return;
    const d = ui.ob.domains.find(x => x.id === el.dataset.id);
    if (!d.on && obDomains().length >= MAX_DOMAINS) { toast('⚠️ ' + t('maxDomains')); return; }
    d.on = !d.on; saveDraft(); rerender();
  };
  A.obEditDom = (el, e) => { e.stopPropagation(); const d = ui.ob.domains.find(x => x.id === el.dataset.id); openDomainEditor(d, { mode: 'ob' }); };
  A.obAddCustom = () => openDomainEditor({ id: 'c' + uid(), key: null, name: '', icon: '⭐', color: '#6366f1', importance: 3, target: null, q: [] }, { mode: 'obAdd', isNew: true });
  A.obImp = el => { const d = ui.ob.domains.find(x => x.id === el.dataset.id); d.importance = Number(el.dataset.v); saveDraft(); rerender(); };
  A.obDeepToggle = el => {
    const ob = ui.ob; const id = el.dataset.id; const d = ob.domains.find(x => x.id === id);
    const qs = d.key ? LIB[d.key].q : (d.q || []);
    if (!ob.deepOpen[id]) { ob.deep[id] = ob.deep[id] && ob.deep[id].length === qs.length ? ob.deep[id] : Array(qs.length).fill(Math.round(obScore(d))); ob.deepOpen[id] = true; }
    else { ob.scores[id] = Math.round(obScore(d)); ob.deepOpen[id] = false; }
    saveDraft(); rerender();
  };
  // Re-render the setup step without losing text typed in the "add your own" boxes
  function obRerender() {
    const typed = {}; $$('[data-own]').forEach(i => { if (i.value) typed[i.dataset.own] = i.value; });
    rerender();
    Object.keys(typed).forEach(k => { const i = $(`[data-own="${k}"]`); if (i) i.value = typed[k]; });
  }
  A.obPick = el => {
    const ob = ui.ob; const { lib, dom } = el.dataset;
    const i = ob.acts.findIndex(a => a.libId === lib && a.domainId === dom);
    if (i >= 0) ob.acts.splice(i, 1);
    else if (ACTLIB[lib]) { const same = findSame(ob.acts, libCand(ACTLIB[lib])); if (same) { sameToast(same); return; } ob.acts.push(newActivityFromLib(ACTLIB[lib], dom, obDomains())); }
    saveDraft(); obRerender();
  };
  A.obEditAct = el => {
    const ob = ui.ob; let a = null, isNew = false;
    if (el.dataset.id) a = ob.acts.find(x => x.id === el.dataset.id);
    else {
      a = ob.acts.find(x => x.libId === el.dataset.lib && x.domainId === el.dataset.dom);
      if (!a && ACTLIB[el.dataset.lib]) {
        const same = findSame(ob.acts, libCand(ACTLIB[el.dataset.lib])); if (same) { sameToast(same); return; }
        a = newActivityFromLib(ACTLIB[el.dataset.lib], el.dataset.dom, obDomains()); isNew = true;
      }
    }
    if (a) openEditor(a, isNew, true);
  };
  A.obRemoveAct = el => { ui.ob.acts = ui.ob.acts.filter(x => x.id !== el.dataset.id); saveDraft(); obRerender(); };
  A.obAddOwn = el => {
    const dom = el.dataset.dom; const inp = $(`[data-own="${dom}"]`); const v = inp ? inp.value.trim() : '';
    if (!v) { if (inp) inp.focus(); toast('⚠️ ' + t('titleRequired')); return; }
    const same = findSame(ui.ob.acts, { id: null, customTitle: v }); if (same) { sameToast(same); return; }
    inp.value = '';
    ui.ob.acts.push(blankActivity(dom, v)); saveDraft(); obRerender(); toast('✅ ' + t('activityAdded'));
  };
  A.obShowAll = () => { ui.ob.showAllActs = !ui.ob.showAllActs; saveDraft(); rerender(); };

  // Inputs
  const IN = {};
  IN.qsSlide = el => { setSliderFill(el); const v = Number(el.value); const s = sheetStack[sheetStack.length - 1]; $('#qs-val', s).textContent = v; $('#qs-word', s).textContent = `${face(v)} ${scoreWord(v)}`; };
  IN.ciSlide = el => {
    setSliderFill(el); const id = el.dataset.id; const v = Number(el.value); ui.ci.scores[id] = v;
    const pv = currentScores()[id]; const vEl = $('#val-' + id); if (vEl) vEl.textContent = v;
    const w = $('#w-' + id); if (w) w.textContent = `${face(v)} ${scoreWord(v)}`;
    const dl = $('#dl-' + id); if (dl && pv != null) { const x = v - pv; dl.textContent = x ? signed(x) : ''; dl.className = 'delta ' + (x > 0 ? 'up' : x < 0 ? 'down' : ''); }
  };
  IN.deepSlide = el => {
    setSliderFill(el); const id = el.dataset.id; const i = Number(el.dataset.i); const arr = ui.ci.answers[id]; arr[i] = Number(el.value);
    $('#dqv-' + i).textContent = el.value; const avg = r1(arr.reduce((a, b) => a + b, 0) / arr.length); ui.ci.scores[id] = avg; $('#deepAvg').textContent = fmt(avg);
  };
  IN.setTarget = el => { setSliderFill(el); const d = domById(el.dataset.id); d.target = Number(el.value); $('#tgtVal').textContent = d.target; clearTimeout(IN._tt); IN._tt = setTimeout(() => { save(); }, 400); };
  IN.setName = el => { state.profile.name = el.value; clearTimeout(IN._nt); IN._nt = setTimeout(() => save(true), 400); };
  IN.setWeekStart = el => { state.settings.weekStart = Number(el.value); save(true); };
  IN.setPeriod = el => {
    const k = el.dataset.k; const v = el.value; if (!v) return;
    const p = Object.assign({}, state.period, { [k]: v });
    if (p.end <= p.start) { toast('⚠️ ' + t('endAfterStart')); el.value = state.period[k]; return; }
    state.period = p; if (state.letter && !state.letter.opened && k === 'end') state.letter.openOn = v; save(true); toast('✅ ' + t('saved'));
  };
  IN.importFile = el => { const f = el.files && el.files[0]; if (f) importBackupFile(f); };
  IN.toggleStep = el => {
    const a = actById(el.dataset.id); const s = a.steps.find(x => x.id === el.dataset.sid); s.done = el.checked; s.doneOn = el.checked ? today() : null; save();
    if (el.checked && a.steps.every(x => x.done) && a.status === 'active') { setTimeout(() => toast('🎯 ' + t('allStepsDone')), 100); }
    refreshActSheet(a);
  };
  IN.aeDomain = () => { refreshEditor(); };
  IN.deTarget = el => { setSliderFill(el); ui.de.d.target = Number(el.value); $('#de-tv', sheetStack[sheetStack.length - 1]).textContent = el.value; };
  IN.obName = el => { ui.ob.name = el.value; saveDraft(); };
  IN.obDate = el => { ui.ob[el.dataset.k] = el.value; saveDraft(); };
  IN.obScore = el => { setSliderFill(el); const id = el.dataset.id; const v = Number(el.value); ui.ob.scores[id] = v; $('#obv-' + id).textContent = v; $('#obw-' + id).textContent = `${face(v)} ${scoreWord(v)}`; saveDraft(); };
  IN.obDeep = el => { setSliderFill(el); const id = el.dataset.id; ui.ob.deep[id][Number(el.dataset.i)] = Number(el.value); const d = ui.ob.domains.find(x => x.id === id); $('#obv-' + id).textContent = fmt(obScore(d)); saveDraft(); };
  IN.obTarget = el => {
    setSliderFill(el); const id = el.dataset.id; const d = ui.ob.domains.find(x => x.id === id); d.target = Number(el.value); $('#obt-' + id).textContent = d.target; saveDraft();
    const doms = obDomains(); const cur = {}, tgt = {}; doms.forEach(x => { cur[x.id] = obScore(x); tgt[x.id] = x.target; });
    const box = $('#obRadar'); if (box) box.querySelector('svg').outerHTML = radar({ domains: doms, layers: [{ scores: tgt, cls: 'l-target' }, { scores: cur, cls: 'l-now', dots: true }] });
  };
  IN.obLetter = el => { ui.ob.letter = el.value; saveDraft(); };

  // ============ Event wiring ============
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    const fn = A[el.dataset.act]; if (!fn) return;
    if (el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') === 'button' || el.tagName === 'g' || el.tagName === 'SECTION' || el.tagName === 'SPAN') e.preventDefault();
    fn(el, e);
  });
  const onChangeOnly = el => el.type === 'file' || el.type === 'checkbox' || el.type === 'date' || el.tagName === 'SELECT';
  document.addEventListener('keydown', e => {
    const el = e.target;
    if (e.key === 'Enter' && !e.isComposing && el.dataset && el.dataset.enter && A[el.dataset.enter]) { e.preventDefault(); A[el.dataset.enter](el); }
  });
  document.addEventListener('input', e => { const el = e.target.closest('[data-in]'); if (el && IN[el.dataset.in] && !onChangeOnly(el)) IN[el.dataset.in](el, e); });
  document.addEventListener('change', e => { const el = e.target.closest('[data-in]'); if (el && IN[el.dataset.in] && onChangeOnly(el)) IN[el.dataset.in](el, e); });
  window.addEventListener('hashchange', () => {
    const name = location.hash.replace(/^#\/?/, '').split('/')[0];
    if (name !== 'checkin') ui.ci = null;
    if (sheetStack.length) { while (sheetStack.length) removeTopSheet(); }
    route();
  });
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); ui.deferredPrompt = e; if (state && state.onboarded && ui.cur.name === 'home') rerender(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state && state.onboarded && !sheetStack.length && !ui.ci) { rerender(); dailySnapshot(); } });

  // Service worker with update prompt
  function registerSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    // During local development skip offline caching so edits show immediately (add ?sw to test offline mode).
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]sw\b/.test(location.search)) return;
    navigator.serviceWorker.register('sw.js').then(reg => {
      const offer = w => {
        const el = document.createElement('div'); el.className = 'toast show action';
        el.innerHTML = `<span>✨ ${t('updateAvailable')}</span><button class="btn sm primary">${t('update')}</button>`;
        el.querySelector('button').onclick = () => { ui.updateAccepted = true; w.postMessage('skipWaiting'); };
        $('#toasts').appendChild(el);
      };
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
      });
    }).catch(() => { /* offline or unsupported */ });
    // Reload only when the user accepted an update — never on the very first install.
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloaded || !ui.updateAccepted) return; reloaded = true; location.reload(); });
  }

  // ============ Boot ============
  (async function boot() {
    await loadState();
    applyChrome();
    route();
    registerSW();
    dailySnapshot();
    if (state.onboarded) { requestPersistence(); checkBadges(false); }
  })();

  // Exposed for debugging in the console only.
  window.__lw = { get state() { return state; }, version: VERSION };
})();
