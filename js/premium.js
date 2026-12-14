// Credits. Leave API empty to keep premium switched off.
(function () {
  const API = 'https://vk-credits.velokyn-vxd.workers.dev';
  const off = { timed: (type, job) => job() };
  if (!API) { window.VKP = off; return; }
  const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
  const dir = process.platform === 'win32' ? path.join(process.env.APPDATA, 'VKTools') : path.join(os.homedir(), 'Library', 'Application Support', 'VKTools');
  const file = path.join(dir, 'key.txt');
  let key = '';
  try { key = fs.readFileSync(file, 'utf8').trim(); } catch (e) {}
  if (!key) {
    const mac = Object.values(os.networkInterfaces()).flat().map(n => n.mac).filter(m => m !== '00:00:00:00:00:00').sort()[0];
    key = crypto.createHash('sha1').update([os.hostname(), os.userInfo().username, mac].join('|')).digest('hex');
    try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, key); } catch (e) {}
  }
  const buy = () => window.cep.util.openURLInDefaultBrowser('https://velokyn.com/?key=' + (window.VK_KEY || key) + '#premium');
  const coin = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5l3.5 4.5-3.5 4.5L8.5 12z"/></svg>';
  const style = document.createElement('style');
  style.textContent = '.wallet{display:flex;align-items:center;gap:11px;margin-bottom:10px;padding:11px 12px;border:1px solid rgba(var(--rgb),.3);border-radius:14px;background:linear-gradient(110deg,rgba(var(--rgb),.16),rgba(var(--rgb),.04))}'
    + '.wallet>svg{width:30px;height:30px;flex:none;color:var(--glow);stroke-width:1.4}.wallet>div{flex:1;min-width:0}'
    + '.wallet b{display:block;font:600 19px var(--serif);line-height:1.15}.wallet small{display:block;color:var(--muted);font-size:10.5px}'
    + '.wallet .btn{flex:none;padding:8px 14px}'
    + '.head{position:sticky}.pill.btn{position:absolute;top:9px;right:14px;display:flex;align-items:center;gap:6px;padding:4px 10px;border-radius:20px;font-size:11px}'
    + '.pill svg.i{width:13px;height:13px;color:var(--glow)}';
  document.head.appendChild(style);
  const wallet = document.createElement('div');
  wallet.className = 'wallet';
  wallet.innerHTML = coin + '<div><b>Credits</b><small>For AI tools</small></div><button type="button" class="btn main">Buy credits</button>';
  wallet.querySelector('button').onclick = buy;
  document.querySelector('#home .strip').before(wallet);
  const pills = [...document.querySelectorAll('main .head')].map(head => {
    const p = document.createElement('button');
    p.type = 'button'; p.className = 'btn pill'; p.title = 'Buy credits';
    p.innerHTML = coin + '<span>Credits</span>';
    p.onclick = buy;
    head.appendChild(p);
    return p;
  });
  const bopNote = document.createElement('small');
  bopNote.style.cssText = 'color:inherit;opacity:.75;font-weight:400';
  document.querySelector('[data-pup="headbop"]').appendChild(bopNote);
  // what the next headbop costs, going only by what the server reports
  function bopText(d) {
    if (d.freeBop) return '1 free headbop left today';
    if (d.bopsLeft > 0) return d.bopsLeft + ' plan headbop' + (d.bopsLeft === 1 ? '' : 's') + ' left this week';
    return d.bopCost ? d.bopCost + ' credits' : '';
  }
  function paint(d) {
    bopNote.textContent = bopText(d);
    bopNote.hidden = !bopNote.textContent;
    const n = d.credits + (d.credits === 1 ? ' credit' : ' credits');
    wallet.querySelector('b').textContent = n;
    wallet.querySelector('small').textContent = d.freeBop ? '1 free headbop left today' : bopText(d) || 'For AI tools';
    pills.forEach(p => { p.querySelector('span').textContent = n; });
  }
  async function call(route, extra) {
    let r, d;
    try { r = await fetch(API + route, { method: 'POST', body: JSON.stringify(Object.assign({ key: window.VK_KEY || key }, extra)) }); d = await r.json(); }
    catch (e) { throw new Error('Can\'t reach the credits server. Check your internet.'); }
    if (!r.ok) throw new Error(d.error);
    paint(d);
    return d;
  }
  window.VKP = {
    refresh: () => call('/me').catch(() => {}),
    async timed(type, job) {
      await call('/start', { type });
      let ok = false;
      try { const out = await job(); ok = true; return out; }
      finally { await call('/stop', { ok }).catch(() => {}); }
    }
  };
  // dev command in the search box: /dev PASSWORD AMOUNT, then Enter
  document.addEventListener('keydown', e => {
    if (e.target.id !== 'findQ' || e.key !== 'Enter') return;
    const m = e.target.value.match(/^\/dev\s+(\S+)\s+(\d+)\s*$/);
    if (!m) return;
    e.stopPropagation(); e.preventDefault(); e.target.value = '';
    call('/dev', { password: m[1], amount: +m[2] }).then(d => toast('You now have ' + d.credits + ' credits', 4000), x => toast('Error: ' + x.message, 4000));
  }, true);
  // Owner command in the search box: give AMOUNT (to yourself) or give someone@gmail.com AMOUNT, then Enter.
  // Only shows up for the owner account, and the server checks the sign-in again before it adds anything.
  const OWNER = 'velokyn.vxd@gmail.com';
  document.addEventListener('keydown', e => {
    if (e.target.id !== 'findQ' || e.key !== 'Enter' || !/^\s*give\s/i.test(e.target.value)) return;
    const me = window.VKAuth ? window.VKAuth.email() : '';
    if (me !== OWNER) return;   // anyone else: it's just a normal search
    e.stopPropagation(); e.preventDefault();
    const m = e.target.value.trim().match(/^give\s+(?:(\S+@\S+\.\S+)\s+)?(\d{1,7})$/i);
    if (!m) return toast('Type give 50 for yourself, or give name@gmail.com 50', 5000);
    const to = (m[1] || OWNER).toLowerCase(), amount = +m[2];
    if (!amount) return toast('Amount must be more than 0', 3000);
    e.target.value = '';
    toast('Giving ' + amount + ' credits to ' + to + '...', 0);
    fetch(API + '/grant', { method: 'POST', body: JSON.stringify({ token: window.VKAuth.token(), email: to, amount }) })   // same plain-text style as the other calls, so no CORS preflight
      .then(r => r.json().catch(() => ({})).then(d => { if (!r.ok) throw new Error(d.error || 'Server said ' + r.status); return d; }))
      .then(d => { toast(to + ' now has ' + d.credits + ' credits', 5000); if (to === OWNER) call('/me').catch(() => {}); })
      .catch(x => toast('Error: ' + (x.message === 'Failed to fetch' ? 'Can\'t reach the credits server.' : x.message), 6000));
  }, true);
  // refresh the balance when coming back from the shop
  window.addEventListener('focus', () => call('/me').catch(() => {}));
  call('/me').catch(() => {});
})();
