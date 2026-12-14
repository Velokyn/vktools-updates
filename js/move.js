// Updates from the VK Tools server. Saves into the same folder the installed loader already reads.
(function () {
  const FEED = 'https://vk-releases.velokyn-vxd.workers.dev/u/';
  const fs = require('fs'), path = require('path'), os = require('os');
  const data = process.platform === 'win32' ? path.join(process.env.APPDATA, 'VKTools') : path.join(os.homedir(), 'Library', 'Application Support', 'VKTools');
  const store = path.join(data, 'app');
  const newer = (a, b) => { a = a.split('.'); b = b.split('.'); for (let i = 0; i < 3; i++) if (+a[i] !== +b[i]) return +a[i] > +b[i]; return false; };
  // Node's https, so the panel's browser rules (CORS) can't block it
  const get = name => new Promise((ok, no) => {
    const req = require('https').get(FEED + encodeURI(name) + '?t=' + Date.now(), res => {
      if (res.statusCode !== 200) { res.resume(); return no(new Error(name + ' ' + res.statusCode)); }
      const parts = [];
      res.on('data', c => parts.push(c)); res.on('end', () => ok(Buffer.concat(parts))); res.on('error', no);
    });
    req.on('error', no); req.setTimeout(15000, () => req.destroy(new Error('timeout')));
  });
  // downloaded copies may have no version.json, but their folder is named after the version
  const current = () => {
    try { return JSON.parse(fs.readFileSync(path.join(window.VK_ROOT, 'version.json'), 'utf8')).version; }
    catch (e) { return path.basename(window.VK_ROOT); }
  };
  (async () => {
    const mine = current();
    if (!/^\d+\.\d+\.\d+$/.test(mine)) return;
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
