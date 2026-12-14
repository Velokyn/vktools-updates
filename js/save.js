// Remembers choices between sessions, and a few small extras.
(function () {
  const ids = ['wModel', 'wLang', 'wWords', 'wSize', 'dMode', 'sens', 'gap', 'bpm', 'skip', 'jStyle', 'jEnd', 'pupStr', 'pupSh', 'pupSide', 'pupStyle', 'pupSway', 'pupNeck', 'notes', 'sAccent', 'siT', 'siD', 'siP', 'clLevel', 'txBy', 'txLen', 'txTo', 'ctLen', 'rvKind', 'rvOver', 'rvOrder', 'rvOut', 'capPlace', 'capH', 'capNudge', 'capCase', 'capTrack', 'capColor', 'szMode', 'goalSel'];
  const switches = ['pupHands', 'pupPlace', 'clRumble', 'clNorm', 'rvSw', 'rvSync', 'capInv', 'capStroke'];
  const el = id => document.getElementById(id);
  const saved = store('ui') || {}, defaults = {};
  ids.forEach(id => {
    const e = el(id); if (!e) return;
    defaults[id] = e.value;
    if (saved[id] === undefined) return;
    e.value = saved[id];
    if (e.oninput) e.oninput({ target: e });   // refresh the number shown next to a slider
  });
  switches.forEach(id => { if (saved[id] !== undefined) el(id).classList.toggle('on', saved[id]); });
  const more = document.querySelector('#puppet details'); if (more) more.open = !!saved.more;
  if (saved.pupImg && fs.existsSync(saved.pupImg)) { pupImg = saved.pupImg; el('pupPrev').src = fileUrl(pupImg); el('pupDrop').classList.add('has'); }
  if (saved.page && el(saved.page)) go(saved.page);

  const accents = { '': ['233,196,159', '#e9c49f', '#b8906f'], rose: ['236,170,176', '#ecaab0', '#b9767e'], sage: ['181,208,170', '#b5d0aa', '#7f9d76'], sky: ['165,200,230', '#a5c8e6', '#6f93b3'] };
  const paint = () => { const [rgb, glow, tan] = accents[el('sAccent').value] || accents['']; const s = document.documentElement.style; s.setProperty('--rgb', rgb); s.setProperty('--glow', glow); s.setProperty('--tan', tan); };
  el('sAccent').addEventListener('change', paint); paint();

  const save = () => {
    const out = { pupImg, more: more && more.open, page: (document.querySelector('main section.on') || {}).id };
    ids.forEach(id => { if (el(id)) out[id] = el(id).value; });
    switches.forEach(id => out[id] = el(id).classList.contains('on'));
    store('ui', out);
  };
  ['input', 'change', 'click'].forEach(n => document.addEventListener(n, () => setTimeout(save), true));
  window.addEventListener('beforeunload', save);
  setInterval(save, 3000);   // catches values the tools fill in themselves, such as a detected BPM

  // double-click any slider to put it back to its starting value
  document.querySelectorAll('main input[type=range]').forEach(r => {
    if (defaults[r.id] === undefined) return;
    r.title = 'Double-click to reset';
    r.ondblclick = () => { r.value = defaults[r.id]; if (r.oninput) r.oninput({ target: r }); save(); };
  });
})();
