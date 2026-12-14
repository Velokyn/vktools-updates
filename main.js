const cs = new CSInterface();
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), net = require('net'), os = require('os');
const isWin = process.platform === 'win32';
const HOME = path.join(isWin ? process.env.APPDATA : path.join(os.homedir(), 'Library', 'Application Support'), 'VKTools');
const ENV = path.join(HOME, isWin ? 'py' : 'env'), BIN = isWin ? ENV : path.join(ENV, 'bin'), PY = path.join(BIN, isWin ? 'python.exe' : 'python');
const UVDIR = path.join(HOME, 'uv'), READY = path.join(HOME, 'ready-v3');
const USER = (() => { try { return os.userInfo().username; } catch (e) { return process.env.USERNAME || process.env.USER || 'editor'; } })();
const DISCORD_ID = '1559374750093025310';
const $ = id => document.getElementById(id);
const jsx = code => new Promise(r => cs.evalScript(code, r));
const esc = s => JSON.stringify(String(s));
const store = (k, v) => v === undefined ? JSON.parse(localStorage.getItem('vk_' + k) || 'null') : localStorage.setItem('vk_' + k, JSON.stringify(v));

/* ---------- Toast (replaces the old log) ---------- */
let toastT;
function toast(msg, ms = 2600) {
  msg = String(msg || ''); if (!msg) return;
  const err = /^(ERR:|Open |Select |No |Error|That |Save |Install stopped|.* failed)/.test(msg);
  const t = $('toast'); t.textContent = msg.replace(/^ERR:/, ''); t.className = 'show' + (err ? ' err' : '');
  clearTimeout(toastT); if (ms) toastT = setTimeout(() => t.className = '', err ? 5000 : ms);
}
const log = toast;

/* ---------- Settings ---------- */
const S = Object.assign({ wall: 'none', rpcImg: 'vk_logo', custom: '', dim: 75, blur: 6, h24: false, secs: false, idle: 10, rpcAuto: true, rpcComp: true, rpcText: 'Editing in After Effects' }, store('settings') || {});
const saveS = () => store('settings', S);
if (!S.v3) { S.v3 = true; S.wall = 'none'; S.rpcImg = S.rpcImg || 'vk_logo'; saveS(); }
const fileUrl = p => 'file:///' + encodeURI(p.replace(/\\/g, '/')).replace(/#/g, '%23');
function applyWall() {
  const src = S.wall === 'none' ? '' : S.wall === 'custom' ? (S.custom ? fileUrl(S.custom) : '') : 'img/pfp_' + S.wall + '.jpg';
  $('wall').style.backgroundImage = src ? `url("${src}")` : 'none';
  document.documentElement.style.setProperty('--dim', S.dim / 100);
  document.documentElement.style.setProperty('--blur', S.blur + 'px');
  $('customRow').style.display = S.wall === 'custom' ? '' : 'none';
  $('customPath').textContent = S.custom ? path.basename(S.custom) : 'None chosen';
}
$('sWall').value = S.wall; $('sDim').value = S.dim; $('sBlur').value = S.blur; $('sIdle').value = S.idle; $('rpcText').value = S.rpcText;
$('sWall').onchange = e => { S.wall = e.target.value; saveS(); applyWall(); };
$('sDim').oninput = e => { S.dim = +e.target.value; saveS(); applyWall(); };
$('sBlur').oninput = e => { S.blur = +e.target.value; saveS(); applyWall(); };
$('sIdle').onchange = e => { S.idle = +e.target.value; saveS(); };
if (!['best', 'fast'].includes(S.bgEngine)) S.bgEngine = 'best';
if (!['best', 'fast'].includes(S.cutEngine)) S.cutEngine = 'best';
delete S.gkey; delete S.gmodel; saveS();
$('sBgEng').value = S.bgEngine;
$('sBgEng').onchange = e => { S.bgEngine = e.target.value; saveS(); };
$('sCutEng').value = S.cutEngine;
$('sCutEng').onchange = e => { S.cutEngine = e.target.value; saveS(); };
$('rpcText').onchange = e => { S.rpcText = e.target.value || 'Editing in After Effects'; saveS(); rpcActivity(); };
$('pickWall').onclick = () => {
  const r = window.cep.fs.showOpenDialog(false, false, 'Choose a wallpaper', '', ['png', 'jpg', 'jpeg', 'gif', 'webp']);
  if (r && r.data && r.data[0]) { S.custom = r.data[0]; saveS(); applyWall(); }
};
document.querySelectorAll('.sw[data-s]').forEach(b => {
  b.classList.toggle('on', !!S[b.dataset.s]);
  b.onclick = () => { S[b.dataset.s] = !S[b.dataset.s]; b.classList.toggle('on', S[b.dataset.s]); saveS(); tickClock(); rpcActivity(); };
});
applyWall();

/* ---------- Navigation ---------- */
const ICONS = {
  puppet: 'M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2',
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  session: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3 2',
  flow: 'M4 20C11 20 13 4 20 4M4 20h.01M20 4h.01',
  subs: 'M3 5h18v14H3zM7 15h4M13 15h4M7 11h10',
  audio: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2',
  beat: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0zM20 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0z',
  tools: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z',
  motion: 'M3 15c2.5-9 5-9 7.5 0s5 9 7.5 0M18 9l3 3-3 3',
  safe: 'M4 3h16v18H4zM8 7h8v10H8z',
  export: 'M12 3v11M7.5 10l4.5 4.5 4.5-4.5M4 20h16',
  community: 'M16 11a3 3 0 1 0 0-6a3 3 0 1 0 0 6zM8 12a3 3 0 1 0 0-6a3 3 0 1 0 0 6zM2 20v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1M15 15h3a4 4 0 0 1 4 4v1',
  settings: 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1'
};
const svg = k => `<svg class="i" viewBox="0 0 24 24"><path d="${ICONS[k]}"/></svg>`;
const TABS = [['home', 'Home'], ['session', 'Session'], ['flow', 'Flow graph'], ['motion', 'Motion'], ['subs', 'Subtitles'], ['audio', 'Audio'], ['community', 'Community'], ['beat', 'Beat sync'], ['puppet', 'AI puppet'], ['safe', 'Safe zones'], ['export', 'Export'], ['tools', 'Tools']];
function go(id) {
  if (id === 'session') setTimeout(() => { renderCal(); renderDay(); });
  document.querySelectorAll('#rail button,section').forEach(e => e.classList.remove('on'));
  $(id).classList.add('on'); const b = document.querySelector(`#rail [data-t=${id}]`); if (b) b.classList.add('on');
}
$('rail').insertAdjacentHTML('beforeend', TABS.map(([k, t]) => `<button data-t="${k}" title="${t}" aria-label="${t}">${svg(k)}</button>`).join('') +
  `<div class="sp"></div><button data-t="settings" title="Settings" aria-label="Settings">${svg('settings')}</button>`);
document.querySelectorAll('#rail button').forEach(b => b.onclick = () => go(b.dataset.t));
go('home');

/* ---------- Home ---------- */
const WS = [['puppet', 'AI puppet', 'Auto headbop and body part splitting'], ['session', 'Session', 'Your editing hours and calendar'], ['flow', 'Flow graph', 'Custom easing with a live preview'], ['motion', 'Motion', 'Expressions, text animation and key tools'], ['beat', 'Beat sync', 'Find beats and cut, zoom and shake on them'],
  ['subs', 'Subtitles', 'Auto captions, made on your computer'], ['audio', 'Audio', 'Split stems, cut silences, clean voices'], ['community', 'Community', 'Share projects, presets and curves'], ['safe', 'Safe zones', 'Guides for 9:16, 1:1 and more'], ['export', 'Export', 'Resize comps and send to render'], ['tools', 'Tools', 'Quick fixes and editor secrets']];
$('wsList').innerHTML = WS.map(([k, t, d]) => `<button class="btn ws" data-go="${k}"><span class="ic">${svg(k)}</span><div><b>${t}</b><small>${d}</small></div><span class="stat chev">›</span></button>`).join('');
const QA = [['beat', 'Find beats', 'beats'], ['flow', 'Jump cuts', 'go:beat'], ['tools', 'Save frame', 'tool:frame'], ['subs', 'Subtitles', 'go:subs']];
$('qaList').innerHTML = QA.map(([i, t, a]) => `<button class="btn qa" data-qa="${a}">${svg(i)}${t}</button>`).join('');
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
document.querySelectorAll('[data-qa]').forEach(b => b.onclick = () => {
  const a = b.dataset.qa;
  if (a.startsWith('go:')) go(a.slice(3)); else if (a.startsWith('tool:')) runTool(a.slice(5)); else beatAct(a);
});
function tickClock() {
  const d = new Date(), h = d.getHours();
  let hh = S.h24 ? h : (h % 12 || 12);
  $('clock').textContent = String(hh).padStart(S.h24 ? 2 : 1, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + (S.secs ? ':' + String(d.getSeconds()).padStart(2, '0') : '') + (S.h24 ? '' : (h < 12 ? ' AM' : ' PM'));
  $('greet').textContent = (h < 5 ? 'Late night edit' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ', ' + USER + '.';
  $('date').textContent = d.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' });
}
let compName = '';
setInterval(async () => { compName = await jsx('vk_compName()') || ''; $('hComp').textContent = compName || 'None open'; }, 3000);

/* ---------- Session tracker ---------- */
const dayKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const fmt = s => [s / 3600, s / 60 % 60, s % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');
const fmtShort = s => s >= 3600 ? Math.floor(s / 3600) + 'h ' + Math.floor(s / 60 % 60) + 'm' : Math.floor(s / 60) + 'm';
let times = store('times') || {}, lastInput = Date.now();
['mousemove', 'keydown', 'click'].forEach(e => document.addEventListener(e, () => lastInput = Date.now()));
cs.addEventListener('com.adobe.csxs.events.ApplicationActivate', () => lastInput = Date.now());
let hrs = store('hours') || {}, calOff = 0, selDay = null;
const bars = (el, arr, nowIdx) => { const m = Math.max(600, ...arr); el.innerHTML = arr.map((v, i) => `<div class="${i === nowIdx ? 'now' : ''}" style="height:${Math.max(6, v / m * 100)}%" title="${i}:00 · ${fmtShort(v)}"></div>`).join(''); };
function renderDay() {
  if (!selDay) return;
  const d = new Date(selDay + 'T12:00:00');
  $('dayTitle').textContent = d.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  $('dayTime').textContent = fmtShort(times[selDay] || 0);
  bars($('dayHours'), hrs[selDay] || Array(24).fill(0), selDay === dayKey(new Date()) ? new Date().getHours() : -1);
}
function renderCal() {
  const now = new Date(), base = new Date(now.getFullYear(), now.getMonth() + calOff, 1), k = dayKey(now);
  const ym = base.getFullYear() + '-' + String(base.getMonth() + 1).padStart(2, '0');
  $('calTitle').textContent = base.toLocaleString('en', { month: 'long', year: 'numeric' });
  const days = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate(), lead = (base.getDay() + 6) % 7;
  let h = '<div style="border:0;background:none"></div>'.repeat(lead);
  for (let d = 1; d <= days; d++) { const dk = ym + '-' + String(d).padStart(2, '0'), t = times[dk] || 0;
    h += `<button data-day="${dk}" class="${dk === k ? 'today' : t ? 'has' : ''}${dk === selDay ? ' sel' : ''}">${d}<br>${fmtShort(t)}</button>`; }
  $('days').innerHTML = h;
  $('days').querySelectorAll('[data-day]').forEach(b => b.onclick = () => { selDay = b.dataset.day; renderCal(); renderDay(); });
}
$('calPrev').onclick = () => { calOff--; renderCal(); };
$('calNext').onclick = () => { calOff++; renderCal(); };
function renderSession() {
  const now = new Date(), k = dayKey(now), ym = k.slice(0, 7), y = k.slice(0, 4);
  const sum = p => Object.keys(times).filter(d => d.startsWith(p)).reduce((a, d) => a + times[d], 0);
  $('today').textContent = fmt(times[k] || 0); $('hToday').textContent = fmtShort(times[k] || 0); $('hTot').textContent = fmtShort(times[k] || 0);
  $('month').textContent = fmtShort(sum(ym)); $('year').textContent = fmtShort(sum(y));
  if (now.getSeconds() % 15 === 0 || !$('hours').children.length) { bars($('hours'), hrs[k] || Array(24).fill(0), now.getHours()); if ($('session').classList.contains('on')) { renderCal(); renderDay(); } }
}
let lastComp = '';
setInterval(() => {
  if (compName !== lastComp) { lastComp = compName; lastInput = Date.now(); }
  if (!S.idle || Date.now() - lastInput < S.idle * 60000) { const n = new Date(), k = dayKey(n); times[k] = (times[k] || 0) + 1;
    (hrs[k] = hrs[k] || Array(24).fill(0))[n.getHours()]++;
    if (times[k] % 10 === 0) { store('times', times); store('hours', hrs); } }
  selDay = dayKey(new Date()); renderSession(); renderCal(); renderDay(); tickClock();
}, 1000);
$('pat').textContent = Array(14).fill('VELOKYN VELOKYN VELOKYN VELOKYN VELOKYN').join('\n');
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.btn,.tile'); if (!b || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height), sp = document.createElement('span');
  sp.className = 'ripple'; sp.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  b.appendChild(sp); setTimeout(() => sp.remove(), 520);
});

$('resetToday').onclick = () => { delete times[dayKey(new Date())]; delete hrs[dayKey(new Date())]; store('times', times); store('hours', hrs); toast('Today reset'); };
$('resetAll').onclick = () => { times = {}; hrs = {}; store('times', times); store('hours', hrs); toast('All time reset'); };
renderSession(); tickClock();

/* ---------- Discord presence ---------- */
let sock = null, rpcStart = Date.now();
function rpcSend(op, obj) { const d = Buffer.from(JSON.stringify(obj)), h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(d.length, 4); sock.write(Buffer.concat([h, d])); }
function rpcActivity() {
  if (!sock) return;
  rpcSend(1, { cmd: 'SET_ACTIVITY', nonce: String(Date.now()), args: { pid: process.pid, activity: {
    details: S.rpcText.slice(0, 120), state: S.rpcComp && compName ? 'Comp: ' + compName.slice(0, 100) : 'Using VK Tools',
    timestamps: { start: rpcStart }, assets: { large_image: 'vk_logo', large_text: 'VK Tools by Velokyn' } } } });
}
const rpcUI = on => { $('rpcSw').classList.toggle('on', on); $('rpcState').textContent = on ? 'Playing VK Tools' : 'Off'; };
function rpcConnect(i = 0) {
  const p = isWin ? '\\\\?\\pipe\\discord-ipc-' + i : path.join(process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp', 'discord-ipc-' + i);
  sock = net.createConnection(p, () => rpcSend(0, { v: 1, client_id: DISCORD_ID }));
  sock.once('data', () => { rpcUI(true); rpcActivity(); });
  sock.on('error', () => { sock = null; if (i < 9) rpcConnect(i + 1); else { rpcUI(false); $('rpcState').textContent = 'Discord app not found'; } });
}
$('rpcSw').onclick = () => { if (sock) { sock.destroy(); sock = null; rpcUI(false); } else rpcConnect(); };
setInterval(rpcActivity, 20000);
if (S.rpcAuto) rpcConnect();

/* ---------- Flow graph ---------- */
const cv = $('curve'), ctx = cv.getContext('2d');
const GX = 74, GY = 30, GW = 480, GH = 300, YMAX = 1.6, YMIN = -0.6;   // unit box is GW x GH, with room above and below for overshoot
let bz = [0.42, 0, 1, 1], drag = -1, prog = null;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const toPx = (x, y) => [GX + x * GW, GY + (YMAX - y) * GH];
const bezY = p => {
  let lo = 0, hi = 1, t = p;
  for (let i = 0; i < 24; i++) { t = (lo + hi) / 2; const x = 3 * (1 - t) * (1 - t) * t * bz[0] + 3 * (1 - t) * t * t * bz[2] + t * t * t; if (x < p) lo = t; else hi = t; }
  return 3 * (1 - t) * (1 - t) * t * bz[1] + 3 * (1 - t) * t * t * bz[3] + t * t * t;
};
function drawCurve() {
  const glow = css('--glow') || '#e9c49f', tan = css('--tan') || '#b8906f', rgb = css('--rgb') || '233,196,159';
  const [a, b, c, d] = [toPx(0, 0), toPx(bz[0], bz[1]), toPx(bz[2], bz[3]), toPx(1, 1)], [bx, by] = toPx(0, 1);
  ctx.clearRect(0, 0, 600, 720); ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(' + rgb + ',.05)'; ctx.fillRect(bx, by, GW, GH);
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(' + rgb + ',.1)'; ctx.beginPath();
  for (let i = 1; i < 4; i++) { ctx.moveTo(bx + GW * i / 4, GY); ctx.lineTo(bx + GW * i / 4, GY + (YMAX - YMIN) * GH); ctx.moveTo(bx, by + GH * i / 4); ctx.lineTo(bx + GW, by + GH * i / 4); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(' + rgb + ',.4)'; ctx.strokeRect(bx, by, GW, GH);
  ctx.fillStyle = 'rgba(' + rgb + ',.55)'; ctx.font = '600 20px "Segoe UI",sans-serif'; ctx.textAlign = 'right';
  ctx.fillText('1', bx - 12, by + 7); ctx.fillText('0', bx - 12, by + GH + 7);
  ctx.textAlign = 'center'; ctx.fillText('start', bx, by + GH + 34); ctx.fillText('end', bx + GW, by + GH + 34);
  ctx.setLineDash([6, 8]); ctx.strokeStyle = 'rgba(' + rgb + ',.25)'; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...d); ctx.stroke();
  ctx.strokeStyle = tan; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.moveTo(...d); ctx.lineTo(...c); ctx.stroke(); ctx.setLineDash([]);
  const g = ctx.createLinearGradient(a[0], 0, d[0], 0); g.addColorStop(0, tan); g.addColorStop(1, glow);
  ctx.strokeStyle = g; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.shadowColor = glow; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.moveTo(...a); ctx.bezierCurveTo(...b, ...c, ...d); ctx.stroke(); ctx.shadowBlur = 0;
  [a, d].forEach(p => { ctx.fillStyle = '#f3e5d3'; ctx.beginPath(); ctx.arc(p[0], p[1], 7, 0, 7); ctx.fill(); });
  [b, c].forEach(p => {
    ctx.fillStyle = 'rgba(' + rgb + ',.18)'; ctx.beginPath(); ctx.arc(p[0], p[1], 24, 0, 7); ctx.fill();
    ctx.fillStyle = glow; ctx.strokeStyle = '#1a110b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p[0], p[1], 11, 0, 7); ctx.fill(); ctx.stroke();
  });
  if (prog !== null) { const q = toPx(prog, bezY(prog)); ctx.fillStyle = '#fff6ea'; ctx.shadowColor = glow; ctx.shadowBlur = 16; ctx.beginPath(); ctx.arc(q[0], q[1], 9, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
}
function commit() {
  for (let i = 0; i < 4; i++) if (document.activeElement !== $('bz' + i)) $('bz' + i).value = bz[i].toFixed(2);
  store('bez', bz); drawCurve();
}
const ptr = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 600, (e.clientY - r.top) / r.height * 720]; };
cv.onpointerdown = e => {
  const [x, y] = ptr(e); let best = 60;
  [0, 2].forEach(i => { const [px, py] = toPx(bz[i], bz[i + 1]), dist = Math.hypot(px - x, py - y); if (dist < best) { best = dist; drag = i; } });
  if (drag >= 0) cv.setPointerCapture(e.pointerId);
};
cv.onpointermove = e => {
  if (drag < 0) return; const [x, y] = ptr(e);
  bz[drag] = Math.min(1, Math.max(0, (x - GX) / GW)); bz[drag + 1] = Math.min(YMAX, Math.max(YMIN, YMAX - (y - GY) / GH)); commit();
};
cv.onpointerup = cv.onpointercancel = () => drag = -1;
for (let i = 0; i < 4; i++) $('bz' + i).onchange = e => {
  const v = parseFloat(e.target.value); if (!isNaN(v)) bz[i] = i % 2 === 0 ? Math.min(1, Math.max(0, v)) : Math.min(YMAX, Math.max(YMIN, v));
  commit(); e.target.value = bz[i].toFixed(2);
};
$('flipBez').onclick = () => { bz = [1 - bz[2], 1 - bz[3], 1 - bz[0], 1 - bz[1]]; commit(); };
$('copyBez').onclick = () => { navigator.clipboard.writeText(bz.map(n => n.toFixed(2)).join(', ')); log('Curve values copied'); };
const builtIn = { 'Ease in': [0.42, 0, 1, 1], 'Ease out': [0, 0, 0.58, 1], 'Ease in out': [0.42, 0, 0.58, 1], 'Flow snap': [0.9, 0, 0.1, 1], 'Hard flow': [0.95, 0, 0.05, 1], 'Linear': [0, 0, 1, 1], 'Overshoot': [0.34, 1.56, 0.64, 1], 'Anticipate': [0.36, -0.5, 0.66, 1] };
function renderPresets() {
  const mine = store('presets') || {}, hidden = store('hidden') || [], all = Object.assign({}, builtIn, mine);
  $('presets').textContent = '';
  Object.keys(all).filter(n => mine[n] || !hidden.includes(n)).forEach(n => {
    const v = all[n], wrap = document.createElement('div'), b = document.createElement('button'), x = document.createElement('button');
    wrap.className = 'preset'; b.className = 'btn'; x.className = 'del'; x.textContent = '×'; x.title = 'Delete ' + n;
    b.innerHTML = `<svg viewBox="-2 -22 44 84"><path d="M0 40C${v[0] * 40} ${40 - v[1] * 40} ${v[2] * 40} ${40 - v[3] * 40} 40 0"/></svg><span></span>`;
    b.querySelector('span').textContent = n;
    b.onclick = () => { bz = v.slice(); $('presetName').value = mine[n] ? n : ''; commit(); if (window.vkTab) window.vkTab('flow', 'Editor'); toast('Loaded ' + n, 1400); };
    x.onclick = () => {   // press twice, so nothing disappears by accident
      if (!x.classList.contains('sure')) { x.classList.add('sure'); x.textContent = 'Delete?'; setTimeout(() => { x.classList.remove('sure'); x.textContent = '×'; }, 2000); return; }
      if (mine[n]) { delete mine[n]; store('presets', mine); } else store('hidden', hidden.concat(n));
      renderPresets(); toast('Deleted ' + n);
    };
    wrap.append(b, x); $('presets').appendChild(wrap);
  });
}
$('savePreset').onclick = () => {
  const p = store('presets') || {};
  let n = $('presetName').value.trim(), i = 1;
  if (!n) { while (p['Custom ' + i]) i++; n = 'Custom ' + i; }
  p[n] = bz.slice(); store('presets', p); $('presetName').value = ''; renderPresets(); toast('Saved ' + n);
};
$('restorePresets').onclick = () => { store('hidden', []); renderPresets(); toast('Built-in presets are back'); };
$('applyEase').onclick = async () => log(await jsx(`vk_applyEase(${bz.join(',')})`));
// live preview: the ball and the dot on the curve move with the easing you are shaping
if (!calm) {
  const t00 = performance.now();
  (function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden || !cv.offsetParent) return;
    const k = ((now - t00) % 2600) / 2600; prog = Math.min(1, Math.max(0, (k - 0.1) / 0.55));
    $('ball').style.left = 'calc(6px + (100% - 12px) * ' + bezY(prog).toFixed(3) + ')';
    drawCurve();
  })(t00);
}
bz = store('bez') || bz; commit(); renderPresets();

/* ---------- Local AI runners ---------- */
function cleanEnv(extra) {
  const e = {}; Object.keys(process.env).forEach(k => { if (k && k[0] !== '=' && process.env[k] != null) e[k] = process.env[k]; });
  const pk = Object.keys(e).find(k => k.toUpperCase() === 'PATH') || 'PATH';
  e[pk] = BIN + path.delimiter + (e[pk] || ''); e.PYTHONUTF8 = '1'; Object.assign(e, extra || {});
  ['PYTHONHOME', 'PYTHONPATH', 'VIRTUAL_ENV', 'CONDA_PREFIX', 'PYTHONSTARTUP'].forEach(k => delete e[k]);
  return e;
}
function sh(cmd, args, label, env) {
  return new Promise((res, rej) => {
    toast(label + '...', 0);
    const p = spawn(cmd, args, { windowsHide: true, env: cleanEnv(env), cwd: HOME });
    let err = '';
    const tick = d => { err = (err + d).slice(-2000); const l = String(d).trim().split(/[\r\n]/).pop(); if (l) toast(label + ': ' + l.slice(0, 70), 0); };
    p.stdout.on('data', tick); p.stderr.on('data', tick);
    p.on('error', e => rej(new Error(label + ' could not start (' + (e.code || e.message) + ': ' + path.basename(cmd) + ')')));
    p.on('close', c => c === 0 ? res() : rej(new Error(err.slice(-300) || 'Exited with code ' + c)));
  });
}
function run(args, label) {
  if (!fs.existsSync(READY)) { go('settings'); return Promise.reject(new Error('AI tools aren\'t installed yet. Install them in Settings.')); }
  return sh(PY, args, label);
}

/* ---------- AI tools installer: uv + its own managed Python (ignores any Python already on the PC) ---------- */
let installing = false;
const aiUI = (msg, pct, btn) => { $('aiStatus').textContent = msg; $('aiBar').style.width = pct + '%'; $('aiBtn').textContent = btn || 'Install AI tools'; $('aiBtn').disabled = installing; $('hAI').textContent = pct === 100 ? 'Ready' : installing ? pct + '%' : 'Not installed'; };
const https = require('https');
function download(url, dest, label) {
  return new Promise((res, rej) => {
    const get = (u, hops) => https.get(u, { headers: { 'User-Agent': 'VKTools' } }, r => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && hops < 6) { r.resume(); return get(new URL(r.headers.location, u).href, hops + 1); }
      if (r.statusCode !== 200) { r.resume(); return rej(new Error(label + ' download failed (HTTP ' + r.statusCode + ')')); }
      const total = +r.headers['content-length'] || 0; let got = 0; const f = fs.createWriteStream(dest);
      r.on('data', c => { got += c.length; if (total) toast(label + ': ' + Math.round(got / total * 100) + '%', 0); });
      r.pipe(f); f.on('finish', () => f.close(res)); f.on('error', rej);
    }).on('error', e => rej(new Error(label + ' download failed: ' + e.message)));
    get(url, 0);
  });
}
function unzip(file, dest) { // small built-in unzipper, so nothing else has to run
  const zlib = require('zlib'), b = fs.readFileSync(file);
  let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Python download was damaged. Press Try again.');
  let p = b.readUInt32LE(e + 16); const n = b.readUInt16LE(e + 10);
  for (let i = 0; i < n; i++) {
    const method = b.readUInt16LE(p + 10), csize = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), lo = b.readUInt32LE(p + 42);
    const name = b.slice(p + 46, p + 46 + nl).toString(); p += 46 + nl + xl + cl;
    const out = path.join(dest, name); if (!out.startsWith(dest)) continue;
    if (name.endsWith('/')) { fs.mkdirSync(out, { recursive: true }); continue; }
    const ds = lo + 30 + b.readUInt16LE(lo + 26) + b.readUInt16LE(lo + 28), raw = b.slice(ds, ds + csize);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, method === 8 ? zlib.inflateRawSync(raw) : raw);
  }
}
const blockedHint = e => /UNKNOWN|EPERM|EACCES|blocked/i.test(e.message)
  ? ' Windows blocked a program from running. Turn off Smart App Control (Windows Security > App & browser control) or allow the VKTools folder in your antivirus, then press Try again.' : '';
async function installAI() {
  if (installing) return; installing = true;
  const PKGS = ['openai-whisper', 'demucs', 'imageio-ffmpeg', 'soundfile', 'torch<2.9', 'torchaudio<2.9'];
  try {
    fs.mkdirSync(HOME, { recursive: true });
    if (isWin) {
      // Official, signed python.org build. No venv launcher, so antivirus is much less likely to block it.
      fs.rmSync(ENV, { recursive: true, force: true }); fs.mkdirSync(ENV, { recursive: true });
      aiUI('Step 1 of 5: downloading Python', 5);
      const zip = path.join(HOME, 'python.zip');
      await download('https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip', zip, 'Downloading Python');
      aiUI('Step 2 of 5: unpacking Python', 12);
      unzip(zip, ENV);
      fs.unlinkSync(zip);
      fs.readdirSync(ENV).filter(f => f.endsWith('._pth')).forEach(f => fs.writeFileSync(path.join(ENV, f), 'python311.zip\r\n.\r\nLib\\site-packages\r\nimport site\r\n'));
      await sh(PY, ['-c', 'import sys; print(sys.version)'], 'Checking Python');
      aiUI('Step 3 of 5: adding pip', 18);
      const gp = path.join(HOME, 'get-pip.py');
      await download('https://bootstrap.pypa.io/get-pip.py', gp, 'Getting pip');
      await sh(PY, [gp, '--no-warn-script-location'], 'Adding pip');
      aiUI('Step 4 of 5: downloading Whisper and Demucs (about 2 GB, takes a while)', 28);
      await sh(PY, ['-m', 'pip', 'install', '--no-warn-script-location', ...PKGS], 'Downloading AI tools');
    } else {
      const env = { UV_INSTALL_DIR: UVDIR, UV_NO_MODIFY_PATH: '1', UV_PYTHON_INSTALL_DIR: path.join(HOME, 'python'), UV_CACHE_DIR: path.join(HOME, 'cache'), UV_PYTHON_PREFERENCE: 'only-managed' };
      const uv = path.join(UVDIR, 'uv');
      aiUI('Step 1 of 5: downloading the installer', 5);
      if (!fs.existsSync(uv)) await sh('/bin/sh', ['-c', 'curl -LsSf https://astral.sh/uv/install.sh | sh'], 'Getting installer', env);
      aiUI('Step 2 of 5: downloading Python', 12);
      await sh(uv, ['python', 'install', '3.11'], 'Downloading Python', env);
      aiUI('Step 3 of 5: setting up Python', 20);
      fs.rmSync(ENV, { recursive: true, force: true });
      await sh(uv, ['venv', '--python', '3.11', ENV], 'Setting up Python', env);
      aiUI('Step 4 of 5: downloading Whisper and Demucs (about 2 GB, takes a while)', 28);
      await sh(uv, ['pip', 'install', '--python', PY, ...PKGS], 'Downloading AI tools', env);
    }
    aiUI('Step 5 of 5: adding FFmpeg', 92);
    const ff = JSON.stringify(path.join(BIN, isWin ? 'ffmpeg.exe' : 'ffmpeg'));
    await sh(PY, ['-c', 'import imageio_ffmpeg,shutil,os;d=' + ff + ';shutil.copy(imageio_ffmpeg.get_ffmpeg_exe(),d);os.chmod(d,0o755)'], 'Adding FFmpeg');
    fs.writeFileSync(READY, new Date().toISOString());
    installing = false; aiUI('AI tools installed. Subtitles and Audio split are ready.', 100, 'Reinstall AI tools'); toast('AI tools installed');
  } catch (e) {
    installing = false; aiUI('Install stopped: ' + e.message.slice(0, 220) + blockedHint(e), 0, 'Try again'); toast('Install stopped. Details are in Settings.');
  }
}
$('aiBtn').onclick = () => { if (fs.existsSync(READY)) fs.unlinkSync(READY); installAI(); };
if (fs.existsSync(READY)) aiUI('AI tools installed. Subtitles and Audio split are ready.', 100, 'Reinstall AI tools');
else { aiUI('Installing AI tools for the first time...', 2); installAI(); }

async function sourceFile() {
  const f = await jsx('vk_sourcePath()');
  if (!f || f.indexOf('ERR') === 0) throw new Error(f ? f.slice(4) : 'Select a layer that uses a video or audio file.');
  const out = path.join(path.dirname(f), 'VK Tools'); fs.mkdirSync(out, { recursive: true });
  return { f, out };
}
const srtTime = t => { const [h, m, s] = t.replace(',', '.').split(':'); return +h * 3600 + +m * 60 + parseFloat(s); };

// Turn Whisper's words into captions of N words (0 = whole spoken line). Each caption keeps the time of every word (w).
function buildCaps(res, per) {
  const caps = [];
  (res.segments || []).forEach(seg => {
    const words = (seg.words || []).map(w => ({ t: String(w.word).trim(), s: +w.start, e: +w.end })).filter(w => w.t && isFinite(w.s) && isFinite(w.e));
    if (!words.length) { const t = String(seg.text || '').trim(); if (t) caps.push({ s: +seg.start, e: +seg.end, t }); return; }
    let line = [];
    const flush = () => {
      if (!line.length) return;
      caps.push({ s: line[0].s, e: line[line.length - 1].e, t: line.map(w => w.t).join(' '), w: line.map(w => [w.s, w.e]) });
      line = [];
    };
    words.forEach(w => {
      // a long pause ends the caption so it doesn't hang on screen while nobody is talking
      if (line.length && w.s - line[line.length - 1].e > 1.2) flush();
      line.push(w);
      if (per > 0 && line.length >= per) flush();
    });
    flush();
  });
  return caps;
}

$('runSubs').onclick = async () => {
  let audio = '', srtFile = '';
  try {
    const out = path.join(HOME, 'captions'); fs.mkdirSync(out, { recursive: true });
    if (String(await jsx('typeof vk_compAudio')) !== 'function') throw new Error('Close and reopen After Effects to finish updating VK Tools.');
    toast('Rendering the comp audio...', 0);
    const r = await jsx(`vk_compAudio(${esc(out)})`);
    if (!r || r.indexOf('OK:') !== 0) throw new Error(r && r.indexOf('ERR:') === 0 ? r.slice(4) : 'After Effects could not render the comp audio.');
    const cut = r.indexOf('|'), compId = +r.slice(3, cut), f = audio = r.slice(cut + 1);
    srtFile = path.join(out, path.parse(f).name + '.json');
    // JSON (not SRT) so every word keeps the exact moment it was spoken
    const args = ['-m', 'whisper', f, '--model', $('wModel').value, '--output_format', 'json', '--output_dir', out, '--word_timestamps', 'True'];
    if ($('wLang').value) args.push('--language', $('wLang').value);
    await window.VKP.timed('subs', () => run(args, 'Transcribing (first run downloads the model)'));
    const caps = buildCaps(JSON.parse(fs.readFileSync(srtFile, 'utf8')), +$('wWords').value);
    if (window.vkCaps) window.vkCaps(caps);
    const opts = Object.assign(window.vkSubOpts ? window.vkSubOpts() : {}, { size: +$('wSize').value || 80, compId });
    if (window.vkHostOk && (opts.invert || (opts.anim && opts.anim.on)) && !(await window.vkHostOk())) toast('The After Effects side is out of date (has ' + window.vkHostVersion + ', needs ' + window.vkHostWant + '), so reveal and inverted text will be skipped. Close and reopen After Effects. ' + (window.vkHostMsg || ''), 15000);
    toast('Adding ' + caps.length + ' captions' + (opts.ffx && opts.ffx.length ? ' with your FFX' : '') + '...', 0);
    toast(await jsx(`vk_addSubs(${esc(JSON.stringify(caps))}, ${esc(JSON.stringify(opts))})`), 4500);
  } catch (e) { log('Subtitles failed: ' + e.message); }
  finally { [audio, srtFile].forEach(p => { try { if (p) fs.unlinkSync(p); } catch (e) {} }); }
};

$('runDemucs').onclick = async () => {
  try {
    const { f, out } = await sourceFile();
    await run(['-m', 'demucs', '--two-stems=vocals', '-o', out, f], 'Splitting audio (first run downloads the model)');
    const dir = path.join(out, 'htdemucs', path.parse(f).name), mode = $('dMode').value;
    const files = (mode === 'both' ? ['vocals', 'no_vocals'] : [mode]).map(n => path.join(dir, n + '.wav'));
    toast(await jsx(`vk_importAudio(${esc(files.join('|'))})`));
  } catch (e) { log('Audio split failed: ' + e.message); }
};


/* ---------- Beat sync + tools ---------- */
$('sens').oninput = e => $('sensV').textContent = e.target.value;
$('skip').oninput = e => $('skipV').textContent = (+e.target.value).toFixed(1) + 's';
async function beatAct(a, arg) {
  let call;
  if (a === 'beats') call = `vk_beats(${+$('sens').value}, ${+$('gap').value || 6})`;
  else if (a === 'bpmGrid') call = `vk_beat("bpmGrid", ${+$('bpm').value || 0})`;
  else if (a === 'jumpCuts') call = `vk_beat("jumpCuts", ${+$('skip').value}, ${esc($('jStyle').value)}, ${esc($('jEnd').value)})`;
  else call = `vk_beat(${esc(a)}, ${esc(arg || '')})`;
  const r = await jsx(call);
  if (r && r.indexOf('BPM:') === 0) { $('bpm').value = r.slice(4); return toast('About ' + r.slice(4) + ' BPM'); }
  toast(r, 3500);
}
document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => beatAct(b.dataset.act, b.dataset.a));
async function runTool(n) {
  let r = await jsx(`vk_tool(${esc(n)})`);
  if (r && r.indexOf('CLIP:') === 0) { navigator.clipboard.writeText(r.slice(5).split('|').join('\n')); r = 'Copied ' + r.slice(5).split('|').length + ' font(s): ' + r.slice(5).split('|').join(', '); }
  toast(r, 4000);
}
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => runTool(b.dataset.tool));

/* ---------- AI puppet ---------- */
const PUP = path.join(HOME, 'ready-puppet');
let pupImg = '', pupBusy = false;
$('pupDrop').onclick = () => $('pupPick').click();
$('pupPick').onclick = () => {
  const r = window.cep.fs.showOpenDialog(false, false, 'Choose a character picture', '', ['png', 'jpg', 'jpeg', 'webp']);
  if (r && r.data && r.data[0]) { pupImg = r.data[0]; $('pupPrev').src = fileUrl(pupImg); $('pupDrop').classList.add('has'); }
};
$('pupStr').oninput = e => $('pupStrV').textContent = e.target.value + '%';
$('pupSway').oninput = e => $('pupSwayV').textContent = e.target.value + '%';
$('pupSh').oninput = e => $('pupShV').textContent = e.target.value + '%';
$('pupNeck').oninput = e => $('pupNeckV').textContent = +e.target.value ? e.target.value + '% from top' : 'Auto';
const PUP2 = path.join(HOME, 'ready-puppet2');
async function ensurePuppet() {
  if (fs.existsSync(PUP2)) return;
  // mediapipe 0.10.14 was removed from PyPI, so ask for any release of the 0.10.18-0.10.2x line (they still ship the pose model inside).
  const pk = ['rembg==2.0.59', 'onnxruntime', 'mediapipe>=0.10.18,<0.10.30', 'numpy<2', 'opencv-python-headless<4.11', 'opencv-contrib-python<4.11'];
  if (isWin) await run(['-m', 'pip', 'install', '--no-warn-script-location', ...pk], 'Adding puppet AI (one time)');
  else await sh(path.join(UVDIR, 'uv'), ['pip', 'install', '--python', PY, ...pk], 'Adding puppet AI (one time)');
  fs.writeFileSync(PUP2, '1');
}
// Extra local AI for the Best background fill (Stable Diffusion inpainting, runs offline after the first download)
const PUP3 = path.join(HOME, 'ready-detail');
async function ensureDetail() {
  if (fs.existsSync(PUP3)) return;
  const pk = ['diffusers>=0.30,<0.36', 'transformers>=4.40,<5', 'accelerate', 'safetensors', 'numpy<2'];
  try {
    if (isWin) await run(['-m', 'pip', 'install', '--no-warn-script-location', ...pk], 'Adding detail AI (one time)');
    else await sh(path.join(UVDIR, 'uv'), ['pip', 'install', '--python', PY, ...pk], 'Adding detail AI (one time)');
    fs.writeFileSync(PUP3, '1');
  } catch (e) { toast('Detail AI could not install, using Fast this time.', 5000); }
}
let pupOut = store('pupOut') || '';
const pupPlace = () => $('pupPlace').classList.contains('on');
$('pupHands').onclick = () => $('pupHands').classList.toggle('on');
$('pupPlace').onclick = () => $('pupPlace').classList.toggle('on');
document.querySelectorAll('[data-pup]').forEach(btn => btn.onclick = async () => {
  if (pupBusy || installing) return toast('Error: wait for the current job to finish.');
  const mode = btn.dataset.pup;
  try {
    let img = pupImg;
    if (!img) { const f = await jsx('vk_sourcePath()'); if (/\.(png|jpe?g|webp)$/i.test(f)) img = f; }
    if (!img) return toast('Select an image layer or choose a picture first.');
    if (!fs.existsSync(READY)) { go('settings'); if (window.vkTab) window.vkTab('settings', 'AI'); return toast('Error: install the AI tools first.'); }
    pupBusy = true; $('puppet').classList.add('busy');
    await ensurePuppet();
    const out = path.join(path.dirname(img), 'VK Tools', path.parse(img).name + '_' + mode + '_' + Date.now());
    const script = path.join(window.VK_ROOT, 'py', 'puppet.py');
    const extra = [];
    let tmpOpts = '';
    if (mode === 'background') {
      if (S.bgEngine === 'best') await ensureDetail();
      tmpOpts = path.join(os.tmpdir(), 'vk_bg_' + Date.now() + '.json');
      fs.writeFileSync(tmpOpts, JSON.stringify({ engine: S.bgEngine, cut: S.cutEngine }));
      extra.push(tmpOpts);
    }
    if (mode === 'parts' || mode === 'cutout' || mode === 'bop') {
      tmpOpts = path.join(os.tmpdir(), 'vk_cut_' + Date.now() + '.json');
      fs.writeFileSync(tmpOpts, JSON.stringify({ cut: S.cutEngine }));
      extra.push(tmpOpts);
    }
    if (mode === 'headbop') {
      const info = String(await jsx('vk_bopInfo()'));
      if (info.indexOf('ERR:') === 0) throw new Error(info.slice(4));
      tmpOpts = path.join(os.tmpdir(), 'vk_bop_' + Date.now() + '.json');
      fs.writeFileSync(tmpOpts, JSON.stringify(Object.assign(JSON.parse(info), {
        bpm: +$('bpm').value || 120, strength: +$('pupStr').value, sway: +$('pupSway').value, side: +$('pupSide').value,
        shoulders: +$('pupSh').value, style: $('pupStyle').value, cut: S.cutEngine, hands: $('pupHands').classList.contains('on') ? 1 : 0 })));
      extra.push(tmpOpts);
    }
    try { const job = () => run([script, img, out, mode, $('pupNeck').value, ...extra], mode === 'headbop' ? 'Making headbop' : mode === 'background' ? 'Removing the character' : 'Building puppet'); await (mode === 'headbop' ? window.VKP.timed('bop', job) : job()); }
    finally { if (tmpOpts) try { fs.unlinkSync(tmpOpts); } catch (x) {} }
    pupOut = out; store('pupOut', out);
    const data = fs.readFileSync(path.join(out, 'puppet.json'), 'utf8');
    if (JSON.parse(data).kind === 'bg') { toast(String(await jsx(`vk_bg(${esc(data)})`)).replace(/^ERR:/, 'Error: '), 5000); pupBusy = false; $('puppet').classList.remove('busy'); return; }
    if (JSON.parse(data).kind === 'seq') { toast(String(await jsx(`vk_seq(${esc(data)})`)).replace(/^ERR:/, 'Error: '), 5000); pupBusy = false; $('puppet').classList.remove('busy'); return; }
    // "parts" can be imported only (place = false) so people drop the pieces in themselves
    const place = mode === 'parts' ? pupPlace() : true;
    toast(await jsx(`vk_puppet(${esc(data)}, ${mode === 'bop'}, ${+$('pupStr').value}, ${+$('bpm').value || 120}, ${place}, ${+$('pupSway').value}, ${+$('pupSide').value})`).then(r => String(r).replace(/^ERR:/, 'Error: ')), 5000);
  } catch (e) {
    // a half-finished install: forget it so the next press installs again
    if (/No module named|DLL load failed|ImportError/.test(e.message)) try { fs.unlinkSync(PUP2); } catch (x) {}
    toast('Puppet failed: ' + e.message, 7000);
  }
  pupBusy = false; $('puppet').classList.remove('busy');
});
$('pupBop').onclick = async () => {
  const r = String(await jsx(`vk_bop(${+$('pupStr').value}, ${+$('bpm').value || 120}, ${+$('pupSway').value}, ${+$('pupSide').value})`));
  toast(r.replace(/^ERR:/, 'Error: '), 5000);
};
$('pupFolder').onclick = async () => {
  if (!pupOut || !fs.existsSync(pupOut)) return toast('Split a picture first, then the folder opens here.');
  await jsx(`new Folder(${esc(pupOut.replace(/\\/g, '/'))}).execute()`);
};

/* ---------- Motion ---------- */
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ind = document.createElement('i'); ind.id = 'ind'; $('rail').appendChild(ind);
const moveInd = () => { const b = document.querySelector('#rail button.on'); if (b) ind.style.transform = `translateY(${b.offsetTop}px)`; };
$('rail').addEventListener('click', moveInd);
document.addEventListener('click', () => setTimeout(moveInd));
moveInd();
/* Glow follows the mouse only while it is over the button; it is switched off the moment it leaves. */
const GLOW = '.btn,.card,.hero', root = document.documentElement;
let lit = new Set();
const unlight = n => { n.style.removeProperty('--mx'); n.style.removeProperty('--my'); };
const clearGlow = () => { lit.forEach(unlight); lit = new Set(); };
document.addEventListener('pointermove', e => {
  root.classList.remove('away');
  const now = new Set();
  for (let n = e.target.closest ? e.target.closest(GLOW) : null; n; n = n.parentElement && n.parentElement.closest(GLOW)) {
    const r = n.getBoundingClientRect();
    n.style.setProperty('--mx', e.clientX - r.left + 'px'); n.style.setProperty('--my', e.clientY - r.top + 'px');
    now.add(n);
  }
  lit.forEach(n => { if (!now.has(n)) unlight(n); });
  lit = now;
});
const gone = () => { clearGlow(); root.classList.add('away'); };
root.addEventListener('mouseleave', gone);
document.addEventListener('mouseout', e => { if (!e.relatedTarget) gone(); });
window.addEventListener('blur', clearGlow);
['pointerdown', 'mouseenter'].forEach(ev => root.addEventListener(ev, () => root.classList.remove('away')));
if (!still) {
  const c = $('dust'), x = c.getContext('2d');
  const dots = Array.from({ length: 36 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + .4, s: Math.random() * .0012 + .0003 }));
  setInterval(() => {
    if (document.hidden) return;
    if (c.width !== innerWidth || c.height !== innerHeight) { c.width = innerWidth; c.height = innerHeight; }
    x.clearRect(0, 0, c.width, c.height); x.fillStyle = '#e9c49f';
    dots.forEach(d => { d.y = (d.y - d.s + 1) % 1; x.globalAlpha = .12 + d.r * .12; x.beginPath(); x.arc(d.x * c.width + Math.sin(d.y * 9) * 8, d.y * c.height, d.r, 0, 7); x.fill(); });
  }, 40);
}
