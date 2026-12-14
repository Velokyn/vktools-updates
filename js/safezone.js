// Safe zone guides for any shape. 9:16 uses the phone overlay image, other shapes are drawn here.
(function () {
  const fs = require('fs'), path = require('path'), os = require('os');
  const data = process.platform === 'win32' ? path.join(process.env.APPDATA, 'VKTools') : path.join(os.homedir(), 'Library', 'Application Support', 'VKTools');

  // unsafe margins as a share of the frame: top, bottom, left, right
  const margins = r => r < 0.7 ? [.11, .22, .05, .13]   // tall phone video
    : r < 0.9 ? [.08, .12, .06, .06]                    // portrait feed
    : r < 1.2 ? [.08, .10, .06, .06]                    // square
    : [.07, .10, .05, .05];                             // wide

  function draw(w, h) {
    const k = 1920 / Math.max(w, h), W = Math.round(w * k), H = Math.round(h * k);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), [t, b, l, r] = margins(w / h);
    const x = W * l, y = H * t, sw = W * (1 - l - r), sh = H * (1 - t - b);
    g.fillStyle = 'rgba(230,50,50,.32)'; g.fillRect(0, 0, W, H); g.clearRect(x, y, sw, sh);
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(x, y, sw, sh);
    g.setLineDash([14, 12]); g.globalAlpha = .5; g.beginPath();
    g.moveTo(W / 2, y); g.lineTo(W / 2, y + sh); g.moveTo(x, H / 2); g.lineTo(x + sw, H / 2); g.stroke();
    const dir = path.join(data, 'guides');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'safe_' + W + 'x' + H + '.png');
    fs.writeFileSync(file, Buffer.from(cv.toDataURL('image/png').split(',')[1], 'base64'));
    return file;
  }

  async function show(kind) {
    let w, h;
    if (kind === 'comp') {
      const size = await jsx('vk_compSize()');
      if (!size) return toast('Open a comp first.');
      [w, h] = size.split('x').map(Number);
    } else if (kind === 'custom') {
      w = +$('szW').value; h = +$('szH').value;
      if (!(w > 0 && h > 0 && w / h <= 5 && h / w <= 5)) return toast('Error: enter a shape between 1:5 and 5:1.');
    } else [w, h] = kind.split(':').map(Number);
    const phone = Math.abs(w / h - 9 / 16) < .005;
    const file = phone ? path.join(window.VK_ROOT, 'img', 'safezone.png') : draw(w, h);
    const label = kind === 'comp' ? 'Comp' : w + ':' + h;
    toast(await jsx(`vk_showGuide(${esc(file)},${esc(label)})`), 3500);
  }

  document.querySelectorAll('[data-safe]').forEach(b => b.onclick = () => show(b.dataset.safe).catch(e => toast('Error: ' + e.message, 4000)));
  $('safeHide').onclick = async () => toast(await jsx('vk_hideGuide()'), 2500);
})();
