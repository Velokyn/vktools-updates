// Builds a tab bar for every page that has .pane blocks, and remembers the last tab used.
(function () {
  const pick = {};
  document.querySelectorAll('main section').forEach(sec => {
    const title = sec.querySelector('h2'); if (!title) return;
    const head = document.createElement('div'); head.className = 'head';
    sec.insertBefore(head, sec.firstChild); head.appendChild(title);
    const sub = sec.querySelector(':scope > .sub'); if (sub) head.appendChild(sub);
    const panes = [...sec.querySelectorAll('.pane')]; if (!panes.length) return;
    const bar = document.createElement('div'); bar.className = 'tabs'; bar.setAttribute('role', 'tablist'); head.appendChild(bar);
    bar.addEventListener('wheel', e => { if (e.deltaY) { bar.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    const show = name => {
      if (!panes.some(p => p.dataset.tab === name)) name = panes[0].dataset.tab;
      panes.forEach(p => p.classList.toggle('on', p.dataset.tab === name));
      [...bar.children].forEach(b => b.setAttribute('aria-selected', b.textContent === name));
      try { localStorage.setItem('vkTab_' + sec.id, name); } catch (e) {}
      const on = [...bar.children].find(b => b.getAttribute('aria-selected') === 'true');
      if (on && bar.offsetWidth) bar.scrollLeft = on.offsetLeft - (bar.offsetWidth - on.offsetWidth) / 2;
    };
    panes.forEach(p => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab');
      b.textContent = p.dataset.tab; b.onclick = () => show(b.textContent); bar.appendChild(b);
    });
    let last = ''; try { last = localStorage.getItem('vkTab_' + sec.id); } catch (e) {}
    pick[sec.id] = show; show(last);
  });
  window.vkTab = (sec, name) => pick[sec] && pick[sec](name);
  document.querySelectorAll('.strip [data-go="settings"]').forEach(b => b.addEventListener('click', () => window.vkTab('settings', 'AI')));
})();
