// Updates from the VK Tools server. Saves into the same folder the installed loader already reads.
(function () {
  const FEED = 'https://vk-releases.velokyn-vxd.workers.dev/u/';
  const fs = require('fs'), path = require('path'), os = require('os');
  const data = process.platform === 'win32' ? path.join(process.env.APPDATA, 'VKTools') : path.join(os.homedir(), 'Library', 'Application Support', 'VKTools');
  const store = path.join(data, 'app');
  const newer = (a, b) => { a = a.split('.'); b = b.split('.'); for (let i = 0; i < 3; i++) if (+a[i] !== +b[i]) return +a[i] > +b[i]; return false; };
  const get = async name => {
    const r = await fetch(FEED + encodeURI(name) + '?t=' + Date.now());
    if (!r.ok) throw new Error(name + ' ' + r.status);
    return Buffer.from(await r.arrayBuffer());
  };
  (async () => {
    const mine = JSON.parse(fs.readFileSync(path.join(window.VK_ROOT, 'version.json'), 'utf8')).version;
    const text = await get('version.json'), info = JSON.parse(text);
    if (!/^\d+\.\d+\.\d+$/.test(info.version) || !newer(info.version, mine)) return;
    const dir = path.join(store, info.version);
    for (const f of info.files) {
      if (f.includes('..')) throw new Error('bad path');
      const to = path.join(dir, f);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, await get(f));
    }
    fs.writeFileSync(path.join(dir, 'version.json'), text);
    fs.writeFileSync(path.join(store, 'current.json'), JSON.stringify({ version: info.version }));
    toast('VK Tools ' + info.version + ' is ready. Reopen the panel to use it.', 6000);
  })().catch(e => console.log('Update skipped: ' + e.message));
})();
