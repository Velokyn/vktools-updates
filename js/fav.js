// v1.13: pin favourite tools to Home, daily goal and streak.
(function () {
  // grids of buttons with a description line become tidy full-width rows
  document.querySelectorAll('.pane .grid').forEach(g => { if (g.querySelector('.btn small')) g.classList.add('list'); });
  const ATTRS = ['data-tool', 'data-act', 'data-tt', 'data-ex', 'data-key', 'data-txt', 'data-al', 'data-size', 'data-exp', 'data-safe'];
  const selFor = b => {
    for (const a of ATTRS) if (b.hasAttribute(a)) {
      let s = '[' + a + '="' + b.getAttribute(a) + '"]';
      if (b.hasAttribute('data-a')) s += '[data-a="' + b.getAttribute('data-a') + '"]';
      return s;
    }
    return '';
  };
  const labelOf = b => { const n = [...b.childNodes].find(x => x.nodeType === 3 && x.textContent.trim()); return n ? n.textContent.trim() : ''; };
  let favs = []; try { favs = JSON.parse(localStorage.getItem('vk_favs')) || []; } catch (e) {}
  favs.forEach(f => { if (f.sel === '[data-tt="safe"]') f.sel = '[data-safe="9:16"]'; });
  const saveFavs = () => { try { localStorage.setItem('vk_favs', JSON.stringify(favs)); } catch (e) {} };

  const qa = $('qaList'), defaults = [...qa.children];
  const tip = document.createElement('div'); tip.className = 'stat'; tip.style.marginTop = '8px';
  tip.textContent = 'Tip: hover any tool and tap its star to pin it here.'; qa.after(tip);
  function drawHome() {
    qa.textContent = '';
    if (!favs.length) { defaults.forEach(d => qa.appendChild(d)); tip.style.display = ''; return; }
    tip.style.display = 'none';
    favs.forEach(f => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn qa'; b.innerHTML = svg('tools');
      b.append(f.label);
      b.onclick = () => { const t = document.querySelector(f.sel); if (t) t.click(); };
      qa.appendChild(b);
    });
  }
  function mark(b, on) { const s = b.querySelector('.fav'); s.classList.toggle('on', on); s.textContent = on ? '\u2605' : '\u2606'; s.title = on ? 'Unpin from Home' : 'Pin to Home'; }
  document.querySelectorAll('.pane button.btn').forEach(b => {
    const sel = selFor(b); if (!sel) return;
    const s = document.createElement('span'); s.className = 'fav'; s.setAttribute('role', 'button'); s.setAttribute('aria-label', 'Pin to Home'); b.appendChild(s);
    mark(b, favs.some(f => f.sel === sel));
  });
  document.addEventListener('click', e => {
    const s = e.target.closest ? e.target.closest('.fav') : null; if (!s) return;
    e.stopPropagation(); e.preventDefault();
    const b = s.closest('button'), sel = selFor(b), i = favs.findIndex(f => f.sel === sel);
    if (i >= 0) favs.splice(i, 1);
    else { if (favs.length >= 6) return toast('Home holds 6 pins. Unpin one first.'); favs.push({ sel, label: labelOf(b) }); }
    saveFavs(); mark(b, i < 0); drawHome();
  }, true);
  drawHome();

  /* ----- daily goal and streak ----- */
  function goals() {
    const g = +$('goalSel').value, k = dayKey(new Date()), t = times[k] || 0;
    $('goalTxt').textContent = g ? fmtShort(t) + ' of ' + g + 'h' + (t >= g * 3600 ? '  ·  goal reached' : '') : fmtShort(t) + ' today (no goal set)';
    $('goalBar').style.width = g ? Math.min(100, t / (g * 3600) * 100) + '%' : '0%';
    let s = 0; const d = new Date();
    if ((times[dayKey(d)] || 0) < 300) d.setDate(d.getDate() - 1);
    while ((times[dayKey(d)] || 0) >= 300 && s < 3650) { s++; d.setDate(d.getDate() - 1); }
    $('streak').textContent = s + (s === 1 ? ' day' : ' days');
    $('bestDay').textContent = fmtShort(Math.max(0, ...Object.values(times)));
  }
  $('goalSel').onchange = goals; goals(); setInterval(goals, 3000);
})();
