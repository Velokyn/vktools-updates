(function () {
  var fs = require('fs'), path = require('path'), os = require('os'), https = require('https');
  var REPO = 'https://raw.githubusercontent.com/Velokyn/vktools-updates/main/';
  var here = decodeURIComponent(location.pathname).replace(/^\/([A-Za-z]:)/, '$1').replace(/\/[^\/]*$/, '');
  var data = process.platform === 'win32' ? path.join(process.env.APPDATA, 'VKTools')
    : path.join(os.homedir(), 'Library', 'Application Support', 'VKTools');
  var store = path.join(data, 'app');
  function read(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }
  function mkdir(d) { if (!fs.existsSync(d)) { mkdir(path.dirname(d)); fs.mkdirSync(d); } }
  function newer(a, b) {
    a = a.split('.'); b = b.split('.');
    for (var i = 0; i < 3; i++) { var d = (+a[i] || 0) - (+b[i] || 0); if (d) return d > 0; }
    return false;
  }
  function get(name) {
    return new Promise(function (ok, no) {
      var req = https.get(REPO + encodeURI(name) + '?t=' + Date.now(), function (res) {
        if (res.statusCode !== 200) { res.resume(); return no(new Error(name + ' ' + res.statusCode)); }
        var parts = [];
        res.on('data', function (c) { parts.push(c); });
        res.on('end', function () { ok(Buffer.concat(parts)); });
        res.on('error', no);
      });
      req.on('error', no);
      req.setTimeout(8000, function () { req.abort(); no(new Error('timeout')); });
    });
  }
  var best = { version: read(path.join(here, 'version.json')).version, dir: here };
  var saved = read(path.join(store, 'current.json'));
  if (saved && newer(saved.version, best.version) && fs.existsSync(path.join(store, saved.version, 'app.html')))
    best = { version: saved.version, dir: path.join(store, saved.version) };
  function open() {
    var p = path.join(best.dir, 'app.html').replace(/\\/g, '/').replace(/^\//, '');
    location.replace('file:///' + encodeURI(p).replace(/#/g, '%23').replace(/\?/g, '%3F'));
  }
  get('version.json').then(function (buf) {
    var info = JSON.parse(buf.toString('utf8'));
    if (!/^\d+\.\d+\.\d+$/.test(info.version) || !newer(info.version, best.version)) return;
    document.body.textContent = 'Updating to ' + info.version + '...';
    var dir = path.join(store, info.version);
    return Promise.all(info.files.map(function (f) {
      if (f.indexOf('..') > -1) throw new Error('bad path');
      return get(f).then(function (b) { var to = path.join(dir, f); mkdir(path.dirname(to)); fs.writeFileSync(to, b); });
    })).then(function () {
      fs.writeFileSync(path.join(store, 'current.json'), JSON.stringify({ version: info.version }));
      best = { version: info.version, dir: dir };
    });
  }).catch(function (e) { console.log('Update skipped: ' + e.message); }).then(open);
})();
