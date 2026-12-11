// Caption styles picked by the words in each caption. Runs offline.
(function () {
  const GROUPS = {
    money: 'money,cash,rich,dollar,dollars,pay,paid,million',
    hype: 'crazy,insane,wow,omg,fire,go,lets,huge',
    love: 'love,heart,baby,miss,kiss,beautiful',
    sad: 'sad,cry,alone,lost,hurt,gone,sorry',
    angry: 'hate,angry,mad,stop,never,fight'
  };
  let list = [];
  try { list = JSON.parse(localStorage.getItem('vkStyles')) || []; } catch (e) {}
  const save = () => { try { localStorage.setItem('vkStyles', JSON.stringify(list)); } catch (e) {} };
  const base = p => p.split(/[\\/]/).pop();
  const norm = s => s.toLowerCase().replace(/['\u2019]/g, '').split(/[^\p{L}\p{N}*]+/u).filter(Boolean);
  function draw() {
    const box = $('stList'); box.textContent = '';
    list.forEach((s, i) => {
      const row = document.createElement('div'); row.className = 'row';
      const inp = document.createElement('input'); inp.type = 'text'; inp.value = s.words; inp.placeholder = 'Trigger words';
      inp.title = base(s.path); inp.oninput = () => { s.words = inp.value; save(); };
      const del = document.createElement('button'); del.className = 'btn'; del.style.flex = '0 0 auto'; del.textContent = 'Remove';
      del.onclick = () => { list.splice(i, 1); save(); draw(); };
      const name = document.createElement('label'); name.textContent = base(s.path);
      row.append(inp, del); box.append(name, row);
    });
  }
  $('stAdd').onclick = () => {
    const r = window.cep.fs.showOpenDialogEx(true, false, 'Pick presets or projects', '', ['ffx', 'aep']);
    (r.data || []).forEach(p => {
      const key = Object.keys(GROUPS).find(k => base(p).toLowerCase().includes(k));
      list.push({ path: p, words: key ? GROUPS[key] : '' });
    });
    save(); draw();
  };
  window.vkStyle = caps => caps.forEach(c => {
    const words = norm(c.t); let best = null, score = 0;
    list.forEach(s => { const n = norm(s.words).filter(w => words.includes(w)).length; if (n > score) { best = s; score = n; } });
    best = best || list.find(s => s.words.trim() === '*');
    if (best) c.f = best.path;
  });
  document.querySelectorAll('[data-tt]').forEach(b => b.onclick = async () => toast(await jsx(`vk_tiktok(${esc(b.dataset.tt)},${esc(window.VK_ROOT)})`), 3500));
  draw();
})();
