// Auto subtitles: copy a text layer from the user's own project (.aep) and add .ffx presets (glow etc.) to every caption.
(function () {
  const T = Object.assign({ on: false, path: '', pick: null, place: 'keep' }, store('subTpl') || {});
  const F = Object.assign({ on: true, list: [] }, store('subFfx') || {});
  const saveT = () => store('subTpl', T), saveF = () => store('subFfx', F);
  const base = p => p.split(/[\\/]/).pop();
  const ffxOn = () => F.on ? F.list.filter(x => x.on).map(x => x.path) : [];
  let layers = [];

  function summary() {
    const parts = [], n = ffxOn().length, tpl = T.on && T.path;
    if (tpl) parts.push('text from ' + base(T.path) + (T.pick ? ' (' + T.pick.n + ')' : ''));
    if (n) parts.push(n + ' FFX on every caption');
    $('subSummary').textContent = parts.length ? 'Style: ' + parts.join(' + ') : 'Style: plain text. Pick your own text in Project, or a glow in FFX.';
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
  $('tplPlace').onchange = e => { T.place = e.target.value; saveT(); };
  $('tplScan').onclick = () => scan(true);
  $('tplTest').onclick = async () => {
    if (!T.path) return toast('Choose a project first.');
    const caps = [{ s: 0, e: 2, t: 'Your subtitle here' }], opts = Object.assign(window.vkSubOpts(), { test: true, size: +$('wSize').value || 80 });
    opts.tpl = { path: T.path, pick: T.pick };
    toast(await jsx(`vk_addSubs(${esc(JSON.stringify(caps))}, ${esc(JSON.stringify(opts))})`), 4000);
  };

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

  window.vkSubOpts = () => ({ tpl: T.on && T.path ? { path: T.path, pick: T.pick } : null, place: T.place, ffx: ffxOn() });

  $('tplName').textContent = T.path ? base(T.path) : 'None chosen'; $('tplName').title = T.path;
  $('tplSw').classList.toggle('on', T.on); $('tplPlace').value = T.place;
  drawLayers(); drawFfx();
})();
