// Search across the whole panel, plus click sounds.
(function () {
  /* ----- sounds, made in code so there are no audio files ----- */
  let ac, bus, on = true, vol = 60;
  try { on = localStorage.getItem('vk_sound') !== 'false'; vol = +(localStorage.getItem('vk_vol') || 60); } catch (e) {}
  // soft bell-like notes with a quick fade in, so nothing crackles
  const note = (freq, len, v, when = 0, slide = 1) => {
    if (!on) return;
    try {
      if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); bus = ac.createBiquadFilter(); bus.type = 'lowpass'; bus.frequency.value = 3800; bus.connect(ac.destination); }
      if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime + when;
      [[1, 1], [2.01, .22]].forEach(([m, a]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.setValueAtTime(freq * m, t); o.frequency.exponentialRampToValueAtTime(freq * m * slide, t + len);
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v * a * vol / 60), t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len);
        o.connect(g); g.connect(bus); o.start(t); o.stop(t + len + .02);
      });
    } catch (e) {}
  };
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.classList.contains('sw')) { const up = !b.classList.contains('on'); note(up ? 523 : 659, .09, .08); note(up ? 784 : 440, .13, .07, .06); }
    else if (b.closest('#rail,.tabs')) note(392, .16, .09, 0, 1.5);
    else if (b.classList.contains('main')) { note(330, .18, .1); note(660, .2, .05, .02); }
    else note(587, .08, .07, 0, .8);
  }, true);
  const t = document.getElementById('toast'); let was = false;
  new MutationObserver(() => {
    const now = t.classList.contains('show');
    if (now && !was) {
      if (t.classList.contains('err')) { note(247, .22, .1); note(185, .3, .1, .13); }
      else [523, 659, 988].forEach((f, i) => note(f, .35, .05, i * .07));
    }
    was = now;
  }).observe(t, { attributes: true, attributeFilter: ['class'] });
  const sw = document.getElementById('sndSw'), range = document.getElementById('sndVol'); sw.classList.toggle('on', on); range.value = vol;
  sw.onclick = () => { on = !on; sw.classList.toggle('on', on); try { localStorage.setItem('vk_sound', on); } catch (e) {} note(784, .15, .08); };
  range.onchange = () => { vol = +range.value; try { localStorage.setItem('vk_vol', vol); } catch (e) {} note(659, .2, .09); };

  /* ----- search ----- */
  // The installed version: version.json next to this page, or the After Effects side if that can't be read.
  const verNow = () => {
    let v = '';
    try {
      const dir = window.VK_ROOT || decodeURIComponent(location.pathname).replace(/^\/([A-Za-z]:)/, '$1').replace(/\/[^\/]*$/, '');
      v = JSON.parse(require('fs').readFileSync(require('path').join(dir, 'version.json'), 'utf8')).version || '';
    } catch (e) {}
    return v || window.vkHostVersion || '';
  };
  const box = document.getElementById('find'), q = document.getElementById('findQ'), out = document.getElementById('findOut');
  const items = () => {
    const list = [];
    document.querySelectorAll('main section:not(#home)').forEach(sec => {
      const h = sec.querySelector('h2'), page = h ? h.textContent : sec.id;
      list.push({ name: page, where: 'Page', sec: sec.id });
      sec.querySelectorAll('.pane button.btn, button.btn.main, button[data-pup], button[data-act], .set').forEach(el => {
        const small = el.querySelector('small,.stat');
        const src = el.classList.contains('set') ? el.firstElementChild : el;
        const name = ((src.childNodes[0] && src.childNodes[0].textContent) || '').trim();
        if (name.length < 3 || list.some(x => x.el === el)) return;
        const pane = el.closest('.pane');
        list.push({ name, more: small ? small.textContent : '', where: page + (pane ? ', ' + pane.dataset.tab : ''), sec: sec.id, tab: pane && pane.dataset.tab, el });
      });
    });
    const v = verNow(), h = window.vkHostVersion;
    list.unshift({ name: 'VK Tools version ' + (v || 'unknown'), more: 'version about update installed build' + (h && h !== 'none' && v && h !== v ? ' After Effects side ' + h : ''), where: 'Installed' + (h && h !== 'none' && v && h !== v ? ' (After Effects side ' + h + ')' : ''), sec: 'home', ver: true });
    return list;
  };
  let hits = [], sel = 0;
  const mark = () => [...out.children].forEach((c, i) => c.classList.toggle('sel', i === sel));
  const open = () => { box.classList.add('show'); q.value = ''; render(); setTimeout(() => q.focus(), 30); };
  const close = () => box.classList.remove('show');
  const jump = x => {
    if (!x) return;
    if (x.ver) return toast(x.name + (x.where.indexOf('side') > 0 ? ' ' + x.where.replace('Installed ', '') : ''), 5000);
    close(); go(x.sec); if (x.tab) window.vkTab(x.sec, x.tab);
    if (!x.el) return;
    setTimeout(() => { x.el.scrollIntoView({ block: 'center' }); x.el.classList.add('found'); setTimeout(() => x.el.classList.remove('found'), 1800); }, 60);
  };
  function render() {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    hits = items().filter(x => words.every(w => (x.name + ' ' + (x.more || '') + ' ' + x.where).toLowerCase().includes(w)))
      .filter(x => words.length || (!x.el && !x.ver)).slice(0, 40);
    sel = 0; out.textContent = '';
    hits.forEach(x => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = x.name;
      const s = document.createElement('small'); s.textContent = x.where; b.appendChild(s);
      b.onclick = () => jump(x); out.appendChild(b);
    });
    if (!hits.length) out.textContent = 'Nothing found. Try a word like beat, shake or cutout.';
    else mark();
  }
  q.oninput = render;
  q.onkeydown = e => {
    if (e.key === 'Escape') close();
    else if (e.key === 'Enter') jump(hits[sel]);
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) {
      e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; mark(); out.children[sel].scrollIntoView({ block: 'nearest' });
    }
  };
  box.onclick = e => { if (e.target === box) close(); };
  document.getElementById('findClose').onclick = close;
  document.getElementById('findOpen').onclick = open;
  const rail = document.querySelector('#rail .sp');
  const rb = document.createElement('button'); rb.title = 'Search'; rb.setAttribute('aria-label', 'Search');
  rb.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16 16l4 4"/></svg>';
  rb.onclick = e => { e.stopPropagation(); open(); };
  rail.parentNode.insertBefore(rb, rail.nextSibling);
  document.addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); open(); } });
})();
