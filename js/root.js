// Folder this copy of the panel runs from (installed or downloaded)
window.VK_ROOT = decodeURIComponent(location.pathname).replace(/^\/([A-Za-z]:)/, '$1').replace(/\/[^\/]*$/, '');
// Load the After Effects side (jsx/host.jsx) and check that it really loaded. If it didn't, say why.
(function () {
  const cs = new CSInterface(), want = '1.18.0', file = window.VK_ROOT + '/jsx/host.jsx';
  const run = code => new Promise(r => cs.evalScript(code, r));
  const version = () => run('typeof vk_version === "function" ? vk_version() : "none"');
  const viaFile = () => run('(function(){try{$.evalFile(' + JSON.stringify(file) + ');return "ok"}catch(e){return "ERR "+e.message+" (line "+e.line+")"}})()');
  const viaText = () => {
    try { return run(require('fs').readFileSync(file, 'utf8')); } catch (e) { return Promise.resolve('ERR ' + e.message); }
  };
  (async () => {
    let msg = await viaFile(), v = await version();
    if (v !== want) { const m2 = await viaText(); v = await version(); if (v !== want) msg = msg + ' | ' + m2; }
    window.vkHostVersion = v; window.vkHostWant = want; window.vkHostMsg = msg;
    if (v !== want) {
      window.vkHostError = 'After Effects side did not load (got ' + v + ', need ' + want + '): ' + msg;
      setTimeout(() => { try { toast(window.vkHostError, 15000); } catch (e) {} }, 1500);
    }
  })();
})();
