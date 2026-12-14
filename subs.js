// Auto subtitles: copy a text layer from the user's own project (.aep), add .ffx presets (glow etc.), reveal animations, position, case and inverted text on every caption.
(function () {
  const T = Object.assign({ on: false, path: '', pick: null, place: 'keep' }, store('subTpl') || {});
  const F = Object.assign({ on: true, list: [] }, store('subFfx') || {});
  const saveT = () => store('subTpl', T), saveF = () => store('subFfx', F);
  const base = p => p.split(/[\\/]/).pop();
  const ffxOn = () => F.on ? F.list.filter(x => x.on).map(x => x.path) : [];
  let layers = [];
  const on = id => $(id).classList.contains('on');

  function summary() {
    const parts = [], n = ffxOn().length, tpl = T.on && T.path;
    if (tpl) parts.push('text from ' + base(T.path) + (T.pick ? ' (' + T.pick.n + ')' : ''));
    if (on('rvSw')) parts.push({ type: 'type on', fade: 'soft fade', pop: 'pop in', rise: 'rise in', drop: 'drop in' }[$('rvKind').value] + ' by ' + { 1: 'letter', 3: 'word', 4: 'line' }[$('txBy').value] + (on('rvSync') ? ', timed to the voice' : ''));
    if (on('capInv')) parts.push('inverted');
    if (n) parts.push(n + ' FFX on every caption');
    $('subSummary').textContent = parts.length ? 'Style: ' + parts.join(' + ') : 'Style: plain text. Add a reveal in Reveal, or your own text in Project.';
    $('wSizeBox').style.opacity = tpl ? .4 : 1;
    $('wSizeBox').title = tpl ? 'Your project text keeps its own size' : '';
  }

  /* ---------- Project tab ---------- */
  function drawLayers() {
    const sel = $('tplLayer'); sel.textContent = '';
    if (!layers.length) {
      sel.add(new Option(T.pick ? T.pick.n + '  ·  ' + T.pick.c : (T.path ? 'Press Find text again' : 'Choose a project first'), ''));
      sel.disabled = true; $('tplInfo').textContent = T.pick ? 'Press Find text again to see every text layer.' : ''; summary(); return;
    }
    sel.disabled = false;
    layers.forEach((l, k) => sel.add(new Option(l.n + '  ·  ' + l.c, k)));
    let k = T.pick ? layers.findIndex(l => l.c === T.pick.c && l.i === T.pick.i && l.n === T.pick.n) : -1;
    if (k < 0 && T.pick) k = layers.findIndex(l => l.c === T.pick.c && l.n === T.pick.n);
    if (k < 0) k = Math.max(0, layers.findIndex(l => l.best));
    sel.value = k; choose(k);
  }
  function choose(k) {
    const l = layers[k]; if (!l) return;
    T.pick = { c: l.c, i: l.i, n: l.n }; saveT();
    const bits = ['"' + (l.t || ' ') + '"', l.font];
    if (l.fx) bits.push(l.fx + (l.fx > 1 ? ' effects' : ' effect'));
    if (l.anim) bits.push('animated');
    $('tplInfo').textContent = bits.join(' · ');
    summary();
  }
  async function scan(reload) {
    if (!T.path) return toast('Choose a project first.');
    toast('Looking for text in ' + base(T.path) + '...', 0);
    const r = await jsx(`vk_scanProject(${esc(T.path)}, ${reload ? 'true' : 'false'})`);
    if (!r || r.indexOf('ERR:') === 0) { layers = []; drawLayers(); return toast(r || 'ERR:After Effects did not answer. Try again.'); }
    try { layers = JSON.parse(r); } catch (e) { layers = []; }
    drawLayers();
    toast(layers.length ? 'Found ' + layers.length + ' text layer' + (layers.length > 1 ? 's' : '') : 'ERR:No text layers found.');
  }
  $('tplPick').onclick = () => {
    const r = window.cep.fs.showOpenDialogEx(false, false, 'Pick the project with your subtitle text', '', ['aep']);
    if (!r || !r.data || !r.data[0]) return;
    T.path = r.data[0]; T.pick = null; T.on = true; saveT();
    $('tplName').textContent = base(T.path); $('tplName').title = T.path; $('tplSw').classList.add('on');
    scan(true);
  };
  $('tplSw').onclick = () => {
    if (!T.path && !T.on) return $('tplPick').onclick();
    T.on = !T.on; saveT(); $('tplSw').classList.toggle('on', T.on); summary();
  };
  $('tplLayer').onchange = e => choose(+e.target.value);
  $('tplScan').onclick = () => scan(true);
  async function testCaption() {
    const caps = [{ s: 0, e: 2, t: 'Your subtitle here' }]; window.vkCaps(caps);
    const opts = Object.assign(window.vkSubOpts(), { test: true, size: +$('wSize').value || 80 });
    toast(await jsx(`vk_addSubs(${esc(JSON.stringify(caps))}, ${esc(JSON.stringify(opts))})`), 4000);
  }
  ['tplTest', 'rvTest', 'lkTest'].forEach(id => $(id).onclick = testCaption);

  /* ---------- Reveal + Style tabs ---------- */
  ['rvSw', 'rvSync', 'capInv', 'capStroke'].forEach(id => $(id).onclick = () => $(id).classList.toggle('on'));
  const anim = () => ({ on: true, kind: $('rvKind').value, by: +$('txBy').value || 1, secs: Math.max(0.1, +$('txLen').value || 0.6), order: $('rvOrder').value, out: $('rvOut').value, over: Math.max(0, +$('rvOver').value || 0), fade: Math.max(0.15, +$('rvOver').value || 0.25), sync: on('rvSync') });
  const animArgs = () => { const a = anim(); return `${esc(a.kind)}, ${a.by}, ${a.secs}, ${esc(a.order)}, ${esc(a.out)}, ${a.fade}`; };
  const STALE = () => 'The After Effects side is out of date (has ' + window.vkHostVersion + ', needs ' + window.vkHostWant + '). Close and reopen After Effects. ' + (window.vkHostMsg || '');
  window.vkHostOk = async () => String(await jsx('typeof vk_animText')) === 'function';
  $('rvNow').onclick = async () => { if (!await window.vkHostOk()) return toast(STALE(), 15000); toast('Adding the reveal...', 0); toast(await jsx(`vk_animExisting(${animArgs()})`), 6000); };
  $('rvSel').onclick = async () => { if (!await window.vkHostOk()) return toast(STALE(), 15000); toast(await jsx(`vk_textAnim(${animArgs()})`), 6000); };
  ['input', 'change', 'click'].forEach(n => $('subs').addEventListener(n, () => setTimeout(summary)));

  /* ---------- FFX tab ---------- */
  function drawFfx() {
    const box = $('ffxList'); box.textContent = '';
    if (!F.list.length) {
      const e = document.createElement('div'); e.className = 'stat'; e.style.margin = '4px 0';
      e.textContent = 'No presets yet. Add your glow, or any .ffx you made.'; box.append(e);
    }
    F.list.forEach((x, i) => {
      const row = document.createElement('div'); row.className = 'set';
      const name = document.createElement('div'); name.textContent = base(x.path).replace(/\.ffx$/i, ''); name.title = x.path;
      if (!fs.existsSync(x.path)) { const m = document.createElement('div'); m.className = 'stat'; m.textContent = 'File missing'; name.append(m); }
      const sw = document.createElement('button'); sw.className = 'sw' + (x.on ? ' on' : ''); sw.setAttribute('aria-label', 'Use ' + name.textContent);
      sw.onclick = () => { x.on = !x.on; sw.classList.toggle('on', x.on); saveF(); summary(); };
      const del = document.createElement('button'); del.className = 'btn'; del.style.flex = '0 0 auto'; del.style.padding = '4px 9px'; del.textContent = 'Remove';
      del.onclick = () => { F.list.splice(i, 1); saveF(); drawFfx(); };
      row.append(name, sw, del); box.append(row);
    });
    $('ffxSw').classList.toggle('on', F.on); summary();
  }
  $('ffxSw').onclick = () => { F.on = !F.on; saveF(); drawFfx(); };
  $('ffxAdd').onclick = () => {
    const r = window.cep.fs.showOpenDialogEx(true, false, 'Pick .ffx presets (glow, shake...)', '', ['ffx']);
    (r && r.data || []).forEach(p => { if (!F.list.some(x => x.path === p)) F.list.push({ path: p, on: true }); });
    F.on = true; saveF(); drawFfx();
  };
  $('ffxNow').onclick = async () => {
    const list = ffxOn(); if (!list.length) return toast('Turn on at least one FFX first.');
    toast('Adding FFX...', 0);
    toast(await jsx(`vk_ffxExisting(${esc(JSON.stringify(list))})`), 4000);
  };

  window.vkSubOpts = () => {
    const hex = $('capColor').value || '#f2e6d4';
    return {
      tpl: T.on && T.path ? { path: T.path, pick: T.pick } : null, ffx: ffxOn(),
      place: $('capPlace').value, h: $('capH').value, nudge: +$('capNudge').value || 0,
      invert: on('capInv'), stroke: on('capStroke'), track: +$('capTrack').value || 0,
      color: [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255),
      anim: Object.assign(anim(), { on: on('rvSw') })
    };
  };
  // Upper/lower/title case, applied to the words before they reach After Effects.
  window.vkCaps = caps => {
    const m = $('capCase').value; if (!m) return;
    caps.forEach(c => {
      c.t = m === 'upper' ? c.t.toUpperCase() : m === 'lower' ? c.t.toLowerCase()
        : c.t.toLowerCase().replace(/(^|[\s"(\u201C-])(\p{L})/gu, (x, a, b) => a + b.toUpperCase());
    });
  };

  $('tplName').textContent = T.path ? base(T.path) : 'None chosen'; $('tplName').title = T.path;
  $('tplSw').classList.toggle('on', T.on);
  // captions placed with the old Project setting keep their spot
  if ((store('ui') || {}).capPlace === undefined && T.place) $('capPlace').value = T.place;
  drawLayers(); drawFfx();
})();
