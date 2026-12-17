(() => {
'use strict';

/* ---------- data ---------- */
const P = window.PROGRAM;
const KEY = 'strength-log-v1';
const MAIN = ['1', '2', '3'];
const ALL = ['1', '2', '3', 'opt'];
const DAY_LABEL = { warm: 'Warm-up', '1': 'Day 1', '2': 'Day 2', '3': 'Day 3', opt: 'Optional' };
const BLOCK_INFO = {
  1: 'Hypertrophy base · lots of variety',
  2: 'More strength focus · lower volume',
  3: 'Strongest block · linear progression'
};
const DAYS = {};
P.days.forEach(d => { DAYS[d.week + '|' + d.day] = d; });
const WEEKS = 12;

/* ---------- tiny helpers ---------- */
const $ = (s, el) => (el || document).querySelector(s);
function append(el, c) {
  if (c == null || c === false) return;
  if (Array.isArray(c)) c.forEach(x => append(el, x));
  else if (typeof c === 'string' || typeof c === 'number') el.appendChild(document.createTextNode(String(c)));
  else el.appendChild(c);
}
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  kids.forEach(c => append(el, c));
  return el;
}
const SVG = {
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
};
function icon(name) { const s = document.createElement('span'); s.innerHTML = SVG[name]; return s.firstChild; }
const pad = n => (n < 10 ? '0' : '') + n;
function today() { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function fmtDate(iso) {
  const p = String(iso || '').split('-');
  if (p.length !== 3) return '';
  return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
function num(v) { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; }
const dash = s => String(s).replace(/(\d)-(\d)/g, '$1–$2');

/* ---------- state ---------- */
const defaults = () => ({ v: 1, cycle: 1, unit: 'lb', autoRest: true, awake: true, week: 1, day: '1', tab: 'workout', logs: {}, warm: {} });
function sanitize(s) {
  const d = defaults();
  if (s && typeof s === 'object') Object.keys(d).forEach(k => { if (s[k] !== undefined && s[k] !== null) d[k] = s[k]; });
  if (!(d.week >= 1 && d.week <= WEEKS)) d.week = 1;
  if (['warm', '1', '2', '3', 'opt'].indexOf(d.day) < 0) d.day = '1';
  if (['workout', 'plan', 'history', 'settings'].indexOf(d.tab) < 0) d.tab = 'workout';
  if (typeof d.logs !== 'object') d.logs = {};
  if (typeof d.warm !== 'object') d.warm = {};
  const t = today();
  Object.keys(d.warm).forEach(k => { if (k !== t) delete d.warm[k]; });
  return d;
}
function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* ignore */ }
  return sanitize(s);
}
let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Could not save. Storage may be full or blocked.'); }
}

/* ---------- program helpers ---------- */
function restSec(s) {
  const m = String(s).toLowerCase().match(/(\d+)(?:\s*-\s*(\d+))?\s*(sec|min)/);
  if (!m) return 0;
  const a = +m[1], b = m[2] ? +m[2] : a, v = (a + b) / 2;
  return Math.round(m[3] === 'min' ? v * 60 : v);
}
function exMode(r) {
  if (!/^\d+$/.test(r.sets)) return 'cardio';
  if (/^:\d+/.test(r.reps)) return 'hold';
  return 'std';
}
const nSets = r => (exMode(r) === 'cardio' ? 1 : parseInt(r.sets, 10));
function targetText(r) {
  const m = exMode(r);
  if (m === 'cardio') return dash(r.sets);
  if (m === 'hold') return r.sets + ' × ' + parseInt(r.reps.slice(1), 10) + 's';
  return r.sets + ' × ' + (r.reps === 'AMRAP' ? 'AMRAP' : r.reps);
}
function restText(r) {
  if (!r.rest || r.rest === 'N/A') return '';
  if (restSec(r.rest) === 0) return 'No rest (superset)';
  return 'Rest ' + dash(r.rest);
}
const curDay = () => DAYS[S.week + '|' + S.day];
const keyOf = (c, w, d) => c + '|' + w + '|' + d;

/* ---------- sessions ---------- */
function getSess(create) {
  const k = keyOf(S.cycle, S.week, S.day);
  let s = S.logs[k];
  if (!s && create) s = S.logs[k] = { c: S.cycle, week: S.week, day: S.day, date: today(), ex: {}, finished: false };
  return s || null;
}
function exSets(i, create) {
  const s = getSess(create);
  if (!s) return null;
  const n = nSets(curDay().rows[i]);
  let a = s.ex[i];
  if (!a) { if (!create) return null; a = s.ex[i] = []; }
  while (a.length < n) a.push({ w: '', r: '', d: false });
  return a;
}
function progressFor(week, day) {
  const d = DAYS[week + '|' + day];
  const s = S.logs[keyOf(S.cycle, week, day)];
  let total = 0, done = 0;
  d.rows.forEach((r, i) => {
    const n = nSets(r); total += n;
    const a = s && s.ex[i];
    if (a) for (let j = 0; j < n; j++) if (a[j] && a[j].d) done++;
  });
  return { total, done, finished: !!(s && s.finished) };
}
function nextUnfinished() {
  for (let w = 1; w <= WEEKS; w++) for (const d of MAIN) if (!progressFor(w, d).finished) return [w, d];
  return null;
}
function nextAfter(w, d) {
  const i = MAIN.indexOf(d);
  if (i >= 0 && i < MAIN.length - 1) return [w, MAIN[i + 1]];
  return w < WEEKS ? [w + 1, '1'] : null;
}
const ord = s => s.c * 10000 + s.week * 10 + ALL.indexOf(s.day);
function usable(x) { return x && (x.d || x.r !== ''); }

function lastFor(name, excludeKey) {
  let best = null;
  Object.keys(S.logs).forEach(k => {
    if (k === excludeKey) return;
    const s = S.logs[k], d = DAYS[s.week + '|' + s.day];
    if (!d) return;
    d.rows.forEach((r, i) => {
      if (r.name !== name || !s.ex[i]) return;
      const sets = s.ex[i].filter(usable);
      if (!sets.length) return;
      const cand = { date: s.date || '', o: ord(s), sets };
      if (!best || cand.date > best.date || (cand.date === best.date && cand.o > best.o)) best = cand;
    });
  });
  return best;
}
function exerciseHistory(name) {
  const out = [];
  Object.keys(S.logs).forEach(k => {
    const s = S.logs[k], d = DAYS[s.week + '|' + s.day];
    if (!d) return;
    d.rows.forEach((r, i) => {
      if (r.name !== name || !s.ex[i]) return;
      const sets = s.ex[i].filter(usable);
      if (sets.length) out.push({ date: s.date || '', o: ord(s), week: s.week, day: s.day, mode: exMode(r), sets });
    });
  });
  out.sort((a, b) => (a.date === b.date ? a.o - b.o : a.date < b.date ? -1 : 1));
  return out;
}
function loggedNames() {
  const set = {};
  Object.keys(S.logs).forEach(k => {
    const s = S.logs[k], d = DAYS[s.week + '|' + s.day];
    if (!d) return;
    d.rows.forEach((r, i) => { if (s.ex[i] && s.ex[i].some(usable)) set[r.name] = true; });
  });
  return Object.keys(set).sort();
}
function fmtSet(x, mode) {
  if (mode === 'cardio') return x.r + ' min';
  if (mode === 'hold') return x.r + 's';
  const w = num(x.w);
  return w ? (x.w + ' × ' + x.r) : (x.r + ' reps');
}

/* ---------- toast, rest timer, wake lock ---------- */
let toastT = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, 2400);
}
const rest = { end: 0, iv: null, ctx: null };
function fmtClock(sec) { return Math.floor(sec / 60) + ':' + pad(sec % 60); }
function beep() {
  try {
    const ctx = rest.ctx; if (!ctx) return;
    [0, 0.22].forEach(t => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2);
    });
  } catch (e) { /* ignore */ }
  try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) { /* ignore */ }
}
function tickRest() {
  const el = $('#rest');
  const left = Math.ceil((rest.end - Date.now()) / 1000);
  if (left > 0) { $('#restTime').textContent = fmtClock(left); el.classList.remove('over'); return; }
  clearInterval(rest.iv); rest.iv = null;
  $('#restTime').textContent = 'Go!'; el.classList.add('over');
  beep();
  setTimeout(() => { if (!rest.iv && el.classList.contains('over')) el.hidden = true; }, 4500);
}
function startRest(sec) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC && !rest.ctx) rest.ctx = new AC();
    if (rest.ctx && rest.ctx.state === 'suspended') rest.ctx.resume();
  } catch (e) { /* ignore */ }
  rest.end = Date.now() + sec * 1000;
  $('#rest').hidden = false;
  clearInterval(rest.iv);
  rest.iv = setInterval(tickRest, 250);
  tickRest();
}
function stopRest() { clearInterval(rest.iv); rest.iv = null; $('#rest').hidden = true; }
$('#restAdd').addEventListener('click', () => {
  if (rest.iv) { rest.end += 30000; tickRest(); } else startRest(30);
});
$('#restSkip').addEventListener('click', stopRest);

let wake = null;
function wantAwake(on) {
  if (!('wakeLock' in navigator)) return;
  if (on && !wake) {
    navigator.wakeLock.request('screen').then(l => { wake = l; l.addEventListener('release', () => { wake = null; }); }).catch(() => {});
  } else if (!on && wake) { wake.release().catch(() => {}); wake = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    wantAwake(S.awake && S.tab === 'workout');
    if (rest.iv) tickRest();
  }
});

/* ---------- navigation ---------- */
function go(week, day, tab) {
  S.week = Math.min(WEEKS, Math.max(1, week));
  S.day = day;
  S.tab = tab || 'workout';
  save(); render();
}

/* ---------- workout view ---------- */
function updateProgress() {
  if (S.day === 'warm') return;
  const p = progressFor(S.week, S.day);
  const lab = $('#progLabel'), bar = $('#progBar');
  if (lab) lab.textContent = p.done + ' of ' + p.total + ' sets';
  if (bar) bar.style.width = (p.total ? Math.round(p.done / p.total * 100) : 0) + '%';
  const fin = $('#finishBtn');
  if (fin && !p.finished) fin.textContent = p.done === p.total ? 'Finish workout' : 'Finish workout (' + p.done + '/' + p.total + ' sets)';
}
function placeholders(r, last, j, mode) {
  const o = { w: '', r: '' };
  const ls = last && last.sets;
  const l = ls && (ls[j] || ls[ls.length - 1]);
  if (mode === 'std') {
    if (l && l.w !== '' && l.w != null) o.w = String(l.w);
    else if (ls) {
      // fall back to the nearest earlier set that had a weight
      for (let q = Math.min(j, ls.length - 1); q >= 0; q--) if (ls[q] && ls[q].w !== '' && ls[q].w != null) { o.w = String(ls[q].w); break; }
    }
    if (/^\d+$/.test(r.reps)) o.r = r.reps;
  } else if (mode === 'hold') {
    o.r = String(parseInt(r.reps.slice(1), 10));
  } else {
    const m = r.sets.match(/\d+/); o.r = m ? m[0] : '';
  }
  return o;
}
function buildSet(i, j, mode, r, last, card) {
  const s = getSess(false);
  const set = (s && s.ex[i] && s.ex[i][j]) || { w: '', r: '', d: false };
  const ph = placeholders(r, last, j, mode);
  const row = h('div', { class: 'set ' + mode + (set.d ? ' done' : '') });
  const write = (field, el) => () => {
    const a = exSets(i, true); a[j][field] = el.value;
    const ss = getSess(true); if (!ss.date) ss.date = today();
    save();
  };
  let wIn = null;
  if (mode === 'std') {
    wIn = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next', placeholder: ph.w || S.unit, 'aria-label': 'Set ' + (j + 1) + ' weight', value: set.w });
    wIn.addEventListener('input', write('w', wIn));
    wIn.addEventListener('focus', () => wIn.select());
  }
  const rIn = h('input', {
    type: 'text', inputmode: 'numeric', autocomplete: 'off', enterkeyhint: 'done',
    placeholder: ph.r || (r.reps === 'AMRAP' ? 'max' : mode === 'std' ? 'reps' : ''),
    'aria-label': 'Set ' + (j + 1) + (mode === 'cardio' ? ' minutes' : mode === 'hold' ? ' seconds' : ' reps'), value: set.r
  });
  rIn.addEventListener('input', write('r', rIn));
  rIn.addEventListener('focus', () => rIn.select());
  const chk = h('button', { type: 'button', class: 'chk', 'aria-pressed': set.d ? 'true' : 'false', 'aria-label': 'Mark set ' + (j + 1) + ' done' });
  chk.appendChild(icon('check'));
  chk.addEventListener('click', () => {
    const a = exSets(i, true), cur = a[j];
    cur.d = !cur.d;
    if (cur.d) {
      if (wIn && cur.w === '' && !ph.w && j > 0 && a[j - 1].w !== '') { cur.w = a[j - 1].w; wIn.value = cur.w; }
      else if (wIn && cur.w === '' && ph.w) { cur.w = ph.w; wIn.value = ph.w; }
      if (cur.r === '' && ph.r) { cur.r = ph.r; rIn.value = ph.r; }
      const ss = getSess(true); ss.date = ss.date || today();
    }
    row.classList.toggle('done', cur.d);
    chk.setAttribute('aria-pressed', cur.d ? 'true' : 'false');
    save();
    card.classList.toggle('complete', a.slice(0, nSets(r)).every(x => x.d));
    updateProgress();
    if (cur.d && S.autoRest && mode !== 'cardio') { const sec = restSec(r.rest); if (sec) startRest(sec); }
  });
  row.append(h('span', { class: 'sn', text: mode === 'cardio' ? '' : String(j + 1) }), wIn || '', rIn, chk);
  return row;
}
function buildCard(i, r) {
  const mode = exMode(r), n = nSets(r);
  const k = keyOf(S.cycle, S.week, S.day);
  const last = lastFor(r.name, k);
  const s = getSess(false);
  const arr = s && s.ex[i];
  const allDone = !!arr && arr.slice(0, n).length === n && arr.slice(0, n).every(x => x && x.d);
  const card = h('section', { class: 'card' + (allDone ? ' complete' : '') });

  card.appendChild(h('div', { class: 'ex-head' },
    h('div', { class: 'badge', text: r.n }),
    h('div', { class: 'ex-name', text: r.name }),
    h('div', { class: 'ex-target', text: targetText(r) })));

  const meta = h('div', { class: 'meta' });
  if (r.rpe && r.rpe !== 'N/A') meta.appendChild(h('span', { text: 'RPE ' + r.rpe }));
  const rt = restText(r); if (rt) meta.appendChild(h('span', { text: rt }));
  if (r.video) meta.appendChild(h('a', { href: r.video, target: '_blank', rel: 'noopener noreferrer', text: '▶ Demo video' }));
  card.appendChild(meta);

  if (last) {
    const txt = 'Last' + (last.date ? ' (' + fmtDate(last.date) + ')' : '') + ': ' + last.sets.map(x => fmtSet(x, mode)).join(' · ');
    const row = h('div', { class: 'last' }, h('span', { text: txt }));
    row.appendChild(h('button', {
      type: 'button', text: 'Use last',
      onclick: () => {
        const a = exSets(i, true);
        for (let j = 0; j < n; j++) {
          const l = last.sets[j] || last.sets[last.sets.length - 1];
          if (!a[j].d) { a[j].w = l.w || ''; a[j].r = l.r || ''; }
        }
        const ss = getSess(true); ss.date = ss.date || today();
        save(); render({ keepScroll: true });
      }
    }));
    card.appendChild(row);
  }

  const sets = h('div', { class: 'sets' });
  const head = h('div', { class: 'set-head ' + mode }, h('span'));
  if (mode === 'std') head.append(h('span', { text: S.unit }), h('span', { text: 'reps' }));
  else head.append(h('span', { text: mode === 'hold' ? 'seconds' : 'minutes' }));
  head.append(h('span'));
  sets.appendChild(head);
  for (let j = 0; j < n; j++) sets.appendChild(buildSet(i, j, mode, r, last, card));
  card.appendChild(sets);

  if (r.note) card.appendChild(h('details', { class: 'note' }, h('summary', { text: 'Form notes' }), h('p', { text: r.note })));
  return card;
}

function dayChips() {
  const wrap = h('div', { class: 'chips', role: 'tablist' });
  ['warm'].concat(ALL).forEach(d => {
    let dot = false;
    if (d === 'warm') {
      const st = S.warm[today()];
      dot = !!st && P.warm.every((_, i) => st[i]);
    } else dot = progressFor(S.week, d).finished;
    wrap.appendChild(h('button', {
      type: 'button', class: 'chip', 'aria-pressed': S.day === d ? 'true' : 'false',
      onclick: () => go(S.week, d)
    }, DAY_LABEL[d], dot ? h('i', { class: 'dot' }) : null));
  });
  return wrap;
}

function renderWarm() {
  const frag = document.createDocumentFragment();
  const t = today();
  const group = h('div', { class: 'card' });
  P.warm.forEach((w, i) => {
    const done = !!(S.warm[t] && S.warm[t][i]);
    const tgt = w.sets === 'N/A' ? dash(w.reps).replace('min', ' min') : w.sets + ' × ' + w.reps;
    const chk = h('button', { type: 'button', class: 'chk', 'aria-label': 'Mark ' + w.name + ' done' }, '');
    chk.appendChild(icon('check'));
    const item = h('div', { class: 'warm-item' + (done ? ' done' : '') },
      chk,
      h('div', { class: 't' },
        h('div', { class: 'nm', text: w.name }),
        h('div', { class: 'meta' }, h('span', { text: tgt }), w.video ? h('a', { href: w.video, target: '_blank', rel: 'noopener noreferrer', text: '▶ Demo video' }) : null),
        h('div', { class: 'small muted', text: w.note })));
    chk.addEventListener('click', () => {
      if (!S.warm[t]) S.warm[t] = [];
      S.warm[t][i] = !S.warm[t][i];
      save(); render({ keepScroll: true });
    });
    group.appendChild(item);
  });
  frag.appendChild(group);
  frag.appendChild(h('p', { class: 'help', text: 'Do this before each workout. The checklist resets every day.' }));
  return frag;
}

function renderWorkout() {
  const frag = document.createDocumentFragment();
  const wk = DAYS[S.week + '|1'];
  frag.appendChild(h('div', { class: 'top' },
    h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Previous week', disabled: S.week <= 1, onclick: () => go(S.week - 1, S.day) }, icon('left')),
    h('div', { class: 'title' }, h('div', { class: 'eyebrow', text: 'Block ' + wk.block + (S.cycle > 1 ? ' · Cycle ' + S.cycle : '') }), h('h1', { text: 'Week ' + S.week })),
    h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Next week', disabled: S.week >= WEEKS, onclick: () => go(S.week + 1, S.day) }, icon('right'))));
  frag.appendChild(dayChips());

  if (S.day === 'warm') { frag.appendChild(renderWarm()); return frag; }

  const p = progressFor(S.week, S.day);
  frag.appendChild(h('div', { class: 'progress' },
    h('div', { class: 'row' }, h('span', { id: 'progLabel', text: p.done + ' of ' + p.total + ' sets' }), h('span', { text: p.finished ? 'Finished' : '' })),
    h('div', { class: 'bar' }, h('i', { id: 'progBar', style: 'width:' + (p.total ? Math.round(p.done / p.total * 100) : 0) + '%' }))));

  curDay().rows.forEach((r, i) => frag.appendChild(buildCard(i, r)));

  const fin = h('button', {
    type: 'button', id: 'finishBtn', class: p.finished ? 'btn secondary' : 'btn',
    text: p.finished ? 'Reopen workout' : (p.done === p.total ? 'Finish workout' : 'Finish workout (' + p.done + '/' + p.total + ' sets)'),
    onclick: () => {
      const s = getSess(true);
      s.finished = !s.finished;
      if (s.finished) { s.date = today(); toast('Workout saved. Nice work!'); }
      save(); render({ keepScroll: true });
    }
  });
  frag.appendChild(fin);
  if (p.finished) {
    const nx = nextAfter(S.week, S.day);
    if (S.day !== 'opt' || nx) {
      if (nx) frag.appendChild(h('button', { type: 'button', class: 'btn', text: 'Next: Week ' + nx[0] + ' · ' + DAY_LABEL[nx[1]] + ' →', onclick: () => go(nx[0], nx[1]) }));
      else frag.appendChild(h('p', { class: 'help', text: 'That was the last workout of the cycle. Great job! You can start a new cycle in Settings.' }));
    }
  }
  return frag;
}

/* ---------- plan view ---------- */
function renderPlan() {
  const frag = document.createDocumentFragment();
  const nu = nextUnfinished();
  let doneMain = 0;
  for (let w = 1; w <= WEEKS; w++) MAIN.forEach(d => { if (progressFor(w, d).finished) doneMain++; });
  frag.appendChild(h('div', { class: 'top' }, h('div', { class: 'title' },
    h('div', { class: 'eyebrow', text: 'Cycle ' + S.cycle }), h('h1', { text: 'Your plan' }))));
  frag.appendChild(h('div', { class: 'card' },
    h('div', { class: 'row' }, h('b', { text: doneMain + ' of ' + (WEEKS * MAIN.length) + ' main workouts done' })),
    h('div', { class: 'bar', style: 'margin:10px 0 12px' }, h('i', { style: 'width:' + Math.round(doneMain / (WEEKS * MAIN.length) * 100) + '%' })),
    nu ? h('button', { type: 'button', class: 'btn', text: 'Go to next: Week ' + nu[0] + ' · ' + DAY_LABEL[nu[1]], onclick: () => go(nu[0], nu[1]) })
       : h('div', { class: 'muted', text: 'All 36 main workouts are done. Great work!' })));
  for (let b = 1; b <= 3; b++) {
    frag.appendChild(h('div', { class: 'blockhead' }, h('h2', { text: 'Block ' + b }), h('span', { class: 'small muted', text: BLOCK_INFO[b] })));
    for (let w = (b - 1) * 4 + 1; w <= b * 4; w++) {
      const row = h('div', { class: 'weekrow' }, h('div', { class: 'weeklabel' }, 'Week ' + w));
      ALL.forEach(d => {
        const p = progressFor(w, d);
        const cls = 'cell' + (d === 'opt' ? ' opt' : '') + (p.finished ? ' done' : p.done > 0 ? ' part' : '') + (nu && nu[0] === w && nu[1] === d ? ' next' : '');
        row.appendChild(h('button', {
          type: 'button', class: cls, 'aria-label': 'Week ' + w + ' ' + DAY_LABEL[d] + (p.finished ? ', done' : ''),
          onclick: () => go(w, d)
        }, d === 'opt' ? 'Opt' : 'D' + d));
      });
      frag.appendChild(row);
    }
  }
  frag.appendChild(h('div', { class: 'legend' }, h('span', { text: 'Green = finished' }), h('span', { text: 'Brown text = started' }), h('span', { text: 'Outline = up next' })));
  frag.appendChild(h('p', { class: 'help', text: 'RPE is how hard a set feels from 1 to 10. RPE 8 means you could have done about 2 more reps.' }));
  return frag;
}

/* ---------- history view ---------- */
let histEx = '';
function sessionStats(s) {
  const d = DAYS[s.week + '|' + s.day];
  let done = 0, total = 0, vol = 0;
  d.rows.forEach((r, i) => {
    const n = nSets(r); total += n;
    const a = s.ex[i] || [];
    for (let j = 0; j < n; j++) if (a[j] && a[j].d) {
      done++;
      const w = num(a[j].w), rp = num(a[j].r);
      if (exMode(r) === 'std' && w && rp) vol += w * rp;
    }
  });
  return { done, total, vol };
}
function chartSVG(points, label) {
  const W = 320, H = 150, L = 36, R = 12, T = 14, B = 26;
  const vals = points.map(p => p.v);
  let lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  if (lo === hi) { lo -= 1; hi += 1; }
  const x = i => (points.length === 1 ? (L + (W - L - R) / 2) : L + i * (W - L - R) / (points.length - 1));
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const pts = points.map((p, i) => x(i).toFixed(1) + ',' + y(p.v).toFixed(1)).join(' ');
  const dots = points.map((p, i) => '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="3.5" style="fill:var(--card);stroke:var(--accent);stroke-width:2"/>').join('');
  const t = 'font-size:10px;fill:var(--muted)';
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + label + '">' +
    '<line x1="' + L + '" y1="' + T + '" x2="' + L + '" y2="' + (H - B) + '" style="stroke:var(--line)"/>' +
    '<line x1="' + L + '" y1="' + (H - B) + '" x2="' + (W - R) + '" y2="' + (H - B) + '" style="stroke:var(--line)"/>' +
    '<polyline points="' + pts + '" style="fill:none;stroke:var(--accent);stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round"/>' + dots +
    '<text x="' + (L - 6) + '" y="' + (T + 4) + '" text-anchor="end" style="' + t + '">' + (Math.round(hi * 10) / 10) + '</text>' +
    '<text x="' + (L - 6) + '" y="' + (H - B) + '" text-anchor="end" style="' + t + '">' + (Math.round(lo * 10) / 10) + '</text>' +
    '<text x="' + L + '" y="' + (H - 8) + '" text-anchor="start" style="' + t + '">' + fmtDate(points[0].date) + '</text>' +
    '<text x="' + (W - R) + '" y="' + (H - 8) + '" text-anchor="end" style="' + t + '">' + fmtDate(points[points.length - 1].date) + '</text></svg>';
}
function renderHistory() {
  const frag = document.createDocumentFragment();
  frag.appendChild(h('div', { class: 'top' }, h('div', { class: 'title' }, h('div', { class: 'eyebrow', text: 'Review' }), h('h1', { text: 'History' }))));

  const names = loggedNames();
  frag.appendChild(h('h2', { text: 'Exercise progress' }));
  if (!names.length) {
    frag.appendChild(h('div', { class: 'empty', text: 'Log some sets and your progress will show up here.' }));
  } else {
    if (names.indexOf(histEx) < 0) histEx = names[0];
    const sel = h('select', { class: 'pick', 'aria-label': 'Exercise' });
    names.forEach(n => sel.appendChild(h('option', { value: n, text: n, selected: n === histEx })));
    sel.addEventListener('change', () => { histEx = sel.value; render({ keepScroll: true }); });
    frag.appendChild(sel);
    const hist = exerciseHistory(histEx);
    const useW = hist.some(e => e.mode === 'std' && e.sets.some(x => num(x.w) > 0));
    const pts = hist.map(e => {
      let v = 0;
      e.sets.forEach(x => { const q = useW ? num(x.w) : num(x.r); if (q != null && q > v) v = q; });
      return { v, date: e.date };
    });
    if (pts.length > 1) {
      const box = h('div', { class: 'chartwrap' });
      const cap = h('div', { class: 'small muted', text: useW ? 'Top weight per session (' + S.unit + ')' : 'Best reps per session' });
      box.appendChild(cap);
      const holder = document.createElement('div'); holder.innerHTML = chartSVG(pts, 'Progress chart for ' + histEx);
      box.appendChild(holder.firstChild);
      frag.appendChild(box);
    }
    const list = h('div', { class: 'card', style: 'margin-top:10px' });
    hist.slice().reverse().forEach(e => {
      let est = 0;
      e.sets.forEach(x => { const w = num(x.w), r = num(x.r); if (w > 0 && r >= 1 && r <= 12) est = Math.max(est, w * (1 + r / 30)); });
      list.appendChild(h('div', { class: 'logrow' },
        h('div', null, h('b', { text: fmtDate(e.date) }), h('div', { class: 'small muted', text: 'Week ' + e.week + ' · ' + DAY_LABEL[e.day] })),
        h('div', { style: 'text-align:right' }, h('div', { text: e.sets.map(x => fmtSet(x, e.mode)).join(' · ') }),
          est ? h('div', { class: 'small muted', text: 'Est. 1RM ' + Math.round(est) + ' ' + S.unit }) : null)));
    });
    frag.appendChild(list);
  }

  frag.appendChild(h('h2', { text: 'Workouts' }));
  const sess = Object.keys(S.logs).map(k => S.logs[k]).filter(s => DAYS[s.week + '|' + s.day]).map(s => ({ s, st: sessionStats(s) }))
    .filter(x => x.st.done > 0 || x.s.finished);
  sess.sort((a, b) => (a.s.date === b.s.date ? ord(b.s) - ord(a.s) : a.s.date < b.s.date ? 1 : -1));
  if (!sess.length) frag.appendChild(h('div', { class: 'empty', text: 'No workouts logged yet.' }));
  sess.forEach(({ s, st }) => {
    const same = s.c === S.cycle;
    const btn = h('button', { type: 'button', class: 'hist', disabled: !same, onclick: () => go(s.week, s.day) },
      h('div', { class: 'l' }, h('b', { text: 'Week ' + s.week + ' · ' + DAY_LABEL[s.day] }), h('span', { class: 'small muted', text: fmtDate(s.date) + (s.c !== S.cycle ? ' · Cycle ' + s.c : '') + (s.finished ? ' · finished' : ' · in progress') })),
      h('div', { class: 'r' }, h('div', { text: st.done + '/' + st.total + ' sets' }), st.vol ? h('div', { text: Math.round(st.vol).toLocaleString() + ' ' + S.unit + ' volume' }) : null));
    frag.appendChild(btn);
  });
  return frag;
}

/* ---------- settings view ---------- */
function download(name, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
}
function toCSV() {
  const rows = [['date', 'cycle', 'week', 'day', 'exercise', 'set', 'weight', 'reps_or_time', 'done']];
  Object.keys(S.logs).forEach(k => {
    const s = S.logs[k], d = DAYS[s.week + '|' + s.day];
    if (!d) return;
    d.rows.forEach((r, i) => (s.ex[i] || []).slice(0, nSets(r)).forEach((x, j) => {
      if (x.d || x.r !== '' || x.w !== '') rows.push([s.date, s.c, s.week, DAY_LABEL[s.day], r.name, j + 1, x.w, x.r, x.d ? 'yes' : 'no']);
    }));
  });
  return rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n');
}
function switchRow(label, sub, on, fn) {
  const sw = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label });
  sw.addEventListener('click', () => fn(sw.getAttribute('aria-checked') !== 'true'));
  return h('div', { class: 'srow' }, h('div', null, h('div', { text: label }), sub ? h('div', { class: 'small muted', text: sub }) : null), sw);
}
function renderSettings() {
  const frag = document.createDocumentFragment();
  frag.appendChild(h('div', { class: 'top' }, h('div', { class: 'title' }, h('h1', { text: 'Settings' }))));

  const unitSeg = h('div', { class: 'seg' });
  ['lb', 'kg'].forEach(u => unitSeg.appendChild(h('button', { type: 'button', text: u, 'aria-pressed': S.unit === u ? 'true' : 'false', onclick: () => { S.unit = u; save(); render({ keepScroll: true }); } })));
  frag.appendChild(h('div', { class: 'group' },
    h('div', { class: 'srow' }, h('div', { text: 'Weight unit' }), unitSeg),
    switchRow('Rest timer', 'Starts when you tick a set', S.autoRest, v => { S.autoRest = v; save(); render({ keepScroll: true }); }),
    switchRow('Keep screen on', 'While you are on the Workout tab', S.awake, v => { S.awake = v; save(); render({ keepScroll: true }); })));

  frag.appendChild(h('h2', { text: 'Backup' }));
  frag.appendChild(h('p', { class: 'help', text: 'Your logs live only on this phone. Export a backup now and then, and before you delete the app or switch phones.' }));
  const fileIn = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  fileIn.addEventListener('change', () => {
    const f = fileIn.files && fileIn.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const obj = JSON.parse(rd.result);
        if (!obj || typeof obj.logs !== 'object') throw new Error('bad');
        if (!confirm('Replace everything in the app with this backup?')) return;
        S = sanitize(obj); save(); render(); toast('Backup restored');
      } catch (e) { toast('That file is not a valid backup'); }
    };
    rd.readAsText(f); fileIn.value = '';
  });
  frag.appendChild(h('div', { class: 'group', style: 'padding:12px 14px' },
    h('button', { type: 'button', class: 'btn', text: 'Export backup file', onclick: () => download('strength-log-backup-' + today() + '.json', JSON.stringify(S, null, 2), 'application/json') }),
    h('button', { type: 'button', class: 'btn secondary', text: 'Copy backup to clipboard', onclick: () => {
      const txt = JSON.stringify(S);
      (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Backup copied')).catch(() => toast('Could not copy. Use the file export.'));
    } }),
    h('button', { type: 'button', class: 'btn secondary', text: 'Import backup file', onclick: () => fileIn.click() }),
    h('button', { type: 'button', class: 'btn secondary', text: 'Export history as CSV', onclick: () => download('strength-log-' + today() + '.csv', toCSV(), 'text/csv') }),
    fileIn));

  frag.appendChild(h('h2', { text: 'Program' }));
  frag.appendChild(h('div', { class: 'group', style: 'padding:12px 14px' },
    h('button', { type: 'button', class: 'btn secondary', text: 'Start a new cycle (back to Week 1)', onclick: () => {
      if (!confirm('Start cycle ' + (S.cycle + 1) + '? Your old logs stay in History, and suggested weights carry over.')) return;
      S.cycle++; S.week = 1; S.day = '1'; S.tab = 'workout'; save(); render(); toast('Cycle ' + S.cycle + ' started');
    } }),
    h('button', { type: 'button', class: 'btn danger', text: 'Erase all data', onclick: () => {
      if (!confirm('Erase every log on this phone? This cannot be undone. Export a backup first if unsure.')) return;
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      S = defaults(); render(); toast('All data erased');
    } })));

  frag.appendChild(h('h2', { text: 'App' }));
  frag.appendChild(h('div', { class: 'group', style: 'padding:12px 14px' },
    h('button', { type: 'button', class: 'btn secondary', text: 'Check for app update', onclick: () => {
      if (!('serviceWorker' in navigator)) { location.reload(); return; }
      navigator.serviceWorker.getRegistration().then(reg => (reg ? reg.update() : null)).finally(() => { toast('Reloading…'); setTimeout(() => location.reload(), 600); });
    } })));
  frag.appendChild(h('p', { class: 'help', text: 'Works offline once installed. Exercises, sets, reps, RPE and notes come from your training program PDF.' }));
  return frag;
}

/* ---------- render ---------- */
function render(opts) {
  const v = $('#view');
  v.textContent = '';
  const fn = { workout: renderWorkout, plan: renderPlan, history: renderHistory, settings: renderSettings }[S.tab];
  v.appendChild(fn());
  document.querySelectorAll('#tabs button').forEach(b => {
    if (b.dataset.tab === S.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  if (!(opts && opts.keepScroll)) window.scrollTo(0, 0);
  wantAwake(S.awake && S.tab === 'workout');
}
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  S.tab = b.dataset.tab; save(); render();
});

/* ---------- start ---------- */
(function init() {
  if (S.tab === 'workout' && S.day !== 'warm' && progressFor(S.week, S.day).finished) {
    const n = nextUnfinished();
    if (n) { S.week = n[0]; S.day = n[1]; }
  }
  render();
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignore */ }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})();
})();
