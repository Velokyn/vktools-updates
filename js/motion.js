// v1.13: Motion, Keys, Align, Export, Silence remover and Voice clean.
(function () {
  const say = async code => toast(String(await jsx(code)), 3800);
  const each = (sel, fn) => document.querySelectorAll(sel).forEach(fn);

  each('[data-ex]', b => b.onclick = () => say(`vk_expr(${esc(b.dataset.ex)})`));
  each('[data-key]', b => b.onclick = () => say(`vk_keys(${esc(b.dataset.key)})`));
  each('[data-al]', b => b.onclick = () => say(`vk_align(${esc(b.dataset.al)})`));
  each('[data-exp]', b => b.onclick = () => say(`vk_render(${esc(b.dataset.exp)})`));
  const secs = () => Math.max(0.1, +$('txLen').value || 1);
  each('[data-txt]', b => b.onclick = () => say(`vk_textAnim(${esc(b.dataset.txt)}, ${+$('txBy').value || 1}, ${secs()})`));
  $('txCount').onclick = () => say(`vk_counter(${+$('txTo').value || 100}, ${secs()})`);
  each('[data-size]', b => b.onclick = () => {
    const [w, h, tag] = b.dataset.size.split(',');
    say(`vk_reformat(${+w}, ${+h}, ${esc($('szMode').value)}, ${esc(tag)})`);
  });

  /* ----- FFmpeg (the private copy VK Tools installs) ----- */
  const ffPath = () => path.join(BIN, isWin ? 'ffmpeg.exe' : 'ffmpeg');
  function ffrun(args) {
    return new Promise((res, rej) => {
      const ff = ffPath();
      if (!fs.existsSync(ff)) return rej(new Error('Install the AI tools first (Settings, AI).'));
      const p = spawn(ff, args, { windowsHide: true, env: cleanEnv() });
      let err = '';
      p.stderr.on('data', d => { err = (err + d).slice(-400000); });
      p.stdout.on('data', () => {});
      p.on('error', e => rej(new Error('FFmpeg could not start (' + (e.code || e.message) + ')')));
      p.on('close', code => res({ code, err }));
    });
  }
  const lastLine = s => s.trim().split(/\r?\n/).filter(Boolean).pop() || 'FFmpeg stopped';

  function parseSilence(err) {
    const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err);
    const total = m ? +m[1] * 3600 + +m[2] * 60 + parseFloat(m[3]) : 0;
    const out = []; let start = null;
    err.split(/\r?\n/).forEach(l => {
      let x = /silence_start:\s*(-?[\d.]+)/.exec(l);
      if (x) { start = Math.max(0, +x[1]); return; }
      x = /silence_end:\s*([\d.]+)/.exec(l);
      if (x && start !== null) { out.push([start, +x[1]]); start = null; }
    });
    if (start !== null && total > start) out.push([start, total]);
    return out;
  }

  $('siT').oninput = e => $('siTV').textContent = e.target.value + ' dB';
  $('siT').oninput({ target: $('siT') });

  async function silence(mode) {
    try {
      const { f } = await sourceFile();
      const db = +$('siT').value, d = Math.max(0.1, +$('siD').value || 0.4), pad = Math.max(0, +$('siP').value || 0);
      toast('Listening for silence...', 0);
      const r = await ffrun(['-hide_banner', '-nostats', '-i', f, '-vn', '-af', 'silencedetect=noise=' + db + 'dB:d=' + d, '-f', 'null', '-']);
      const list = parseSilence(r.err);
      if (!list.length) {
        if (r.code !== 0) throw new Error(lastLine(r.err));
        return toast('No pauses found. Try a higher threshold or a shorter gap.', 4500);
      }
      toast(await jsx(`vk_silence(${esc(JSON.stringify({ s: list, pad }))}, ${esc(mode)})`), 5000);
    } catch (e) { toast('Silence remover failed: ' + e.message, 6000); }
  }
  $('runSilence').onclick = () => silence('cut');
  $('markSilence').onclick = () => silence('mark');

  /* ----- voice clean ----- */
  ['clRumble', 'clNorm'].forEach(id => $(id).onclick = () => $(id).classList.toggle('on'));
  $('runClean').onclick = async () => {
    try {
      const { f, out } = await sourceFile();
      const nr = { off: 0, light: 8, medium: 14, strong: 24 }[$('clLevel').value];
      const chain = [];
      if ($('clRumble').classList.contains('on')) chain.push('highpass=f=90');
      if (nr) chain.push('afftdn=nr=' + nr + ':nf=-30');
      if ($('clNorm').classList.contains('on')) chain.push('loudnorm=I=-16:TP=-1.5:LRA=11');
      if (!chain.length) return toast('Turn at least one option on first.');
      const dest = path.join(out, path.parse(f).name + '_clean.wav');
      toast('Cleaning audio...', 0);
      const r = await ffrun(['-y', '-hide_banner', '-i', f, '-vn', '-af', chain.join(','), '-ar', '48000', dest]);
      if (r.code !== 0 || !fs.existsSync(dest)) throw new Error(lastLine(r.err));
      toast(await jsx(`vk_importAudio(${esc(dest)})`), 4500);
    } catch (e) { toast('Voice clean failed: ' + e.message, 6000); }
  };
})();
