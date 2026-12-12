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
  const badge = document.createElement('button');
  badge.className = 'btn';
  badge.style.cssText = 'position:fixed;right:10px;bottom:10px;width:auto;z-index:20';
  badge.textContent = 'Credits';
  badge.onclick = () => window.cep.util.openURLInDefaultBrowser('https://velokyn.com/?key=' + key + '#premium');
  document.body.appendChild(badge);
  async function call(route, extra) {
    let r, d;
    try { r = await fetch(API + route, { method: 'POST', body: JSON.stringify(Object.assign({ key }, extra)) }); d = await r.json(); }
    catch (e) { throw new Error('Can\'t reach the credits server. Check your internet.'); }
    if (!r.ok) throw new Error(d.error);
    badge.textContent = d.credits + ' credits' + (d.freeBop ? ', free headbop ready' : '') + ' (buy)';
    return d;
  }
  window.VKP = {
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
  call('/me').catch(() => {});
})();
