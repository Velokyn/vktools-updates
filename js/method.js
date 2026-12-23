// Three ways to prepare a video, all on the visitor's device.
import { Input, Output, Conversion, ALL_FORMATS, BlobSource, BufferTarget, Mp4OutputFormat } from './mediabunny.min.mjs';
const $ = id => document.getElementById(id);
const MB = n => (n / 1e6).toFixed(1) + ' MB';
let file, url, job;

async function encode(source, mode, onProgress) {
  if (!('VideoEncoder' in window)) throw new Error('This browser can’t encode video. Use the latest Chrome or Edge on a computer.');
  const input = new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new Error('No video found in that file.');
  const stats = await track.computePacketStats(200);
  const w = track.displayWidth, h = track.displayHeight;
  const scale = Math.min(1, 1080 / Math.min(w, h), 1920 / Math.max(w, h));
  const fast = stats.averagePacketRate > 45;
  const target = mode === 'max' ? (fast ? 30e6 : 20e6) : (fast ? 12e6 : 8e6);
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  job = await Conversion.init({
    input, output,
    video: { width: Math.round(w * scale / 2) * 2, height: Math.round(h * scale / 2) * 2, fit: 'contain',
      codec: 'avc', bitrate: Math.round(Math.min(target, stats.averageBitrate || target)), forceTranscode: true },
    audio: { codec: 'aac' }
  });
  if (!job.isValid || job.discardedTracks.some(d => d.track.type !== 'subtitle'))
    throw new Error('This browser can’t convert that video or its audio. Try Chrome or Edge, or export an H.264 MP4.');
  job.onProgress = onProgress;
  await job.execute();
  return new Blob([output.target.buffer], { type: 'video/mp4' });
}

function pick(f) {
  if (!f) return;
  file = f;
  $('name').textContent = `${f.name} (${MB(f.size)})`;
  $('options').hidden = false; $('download').hidden = true; $('status').textContent = '';
  $('options').scrollIntoView({ behavior: 'smooth' });
}
$('file').onchange = () => pick($('file').files[0]);
$('drop').ondragover = e => e.preventDefault();
$('drop').ondrop = e => { e.preventDefault(); if (!$('start').disabled) pick(e.dataTransfer.files[0]); };
$('cancel').onclick = () => job?.cancel();

const selected = () => document.querySelector('[name=mode]:checked').value;
$('start').onclick = () => selected() === 'max' ? $('ask').showModal() : run(selected());
$('opt').onclick = () => { $('ask').close(); document.querySelector('[value=small]').checked = true; run('small'); };
$('skip').onclick = () => { $('ask').close(); run('max'); };
$('back').onclick = () => $('ask').close();
async function run(mode) {
  const busy = on => { $('start').disabled = $('file').disabled = on; $('bar').hidden = !on; $('cancel').hidden = !on || mode === 'copy'; };
  busy(true); job = null; $('bar').value = 0; $('download').hidden = true; $('status').textContent = 'Working on your device…';
  try {
    const out = mode === 'copy' ? await fastStart(file) : await encode(file, mode, p => { $('bar').value = p; $('status').textContent = `Encoding ${Math.round(p * 100)}%`; });
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(out);
    $('download').href = url;
    const ext = mode === 'copy' ? file.name.split('.').pop() : 'mp4';
    $('download').download = file.name.replace(/\.\w+$/, '') + '_velokyn.' + ext;
    $('download').hidden = false;
    $('status').textContent = `Done: ${MB(file.size)} → ${MB(out.size)}`;
  } catch (e) {
    $('status').textContent = e.name === 'ConversionCanceledError' ? 'Cancelled.' : e.message;
  } finally { busy(false); }
}
