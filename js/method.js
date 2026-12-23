// Three ways to prepare a video, all on the visitor's device.
import { Input, Output, Conversion, ALL_FORMATS, BlobSource, BufferTarget, Mp4OutputFormat } from './mediabunny.min.mjs';
import { patch } from './patch.js';
const $ = id => document.getElementById(id);
const MB = n => (n / 1e6).toFixed(1) + ' MB';
let file, url, job;
const LIMIT = 100e6, AIM = 94e6; // AIM leaves room for encoder overshoot and MP4 overhead

// Highest video bitrate that fits, and the size to encode it at.
function plan(duration, sourceRate, fast) {
  const budget = AIM * 8 / duration - 128e3;
  const rate = Math.min(budget, sourceRate || Infinity, fast ? 16e6 : 12e6);
  if (budget < 8e5) throw new Error('That video is too long to fit under 100 MB and still look good. Trim it first.');
  // too few bits for 1080p: 720p looks better
  return { rate: Math.round(rate), short: budget < (fast ? 5e6 : 3.5e6) ? 720 : 1080 };
}


async function encode(source, mode, onProgress, shrink = 1) {
  if (!('VideoEncoder' in window)) throw new Error('This browser can’t encode video. Use the latest Chrome or Edge on a computer.');
  const input = new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new Error('No video found in that file.');
  const stats = await track.computePacketStats(200);
  const w = track.displayWidth, h = track.displayHeight;
  const fast = stats.averagePacketRate > 45;
  const fit = mode === 'small' ? plan(await input.computeDuration(), stats.averageBitrate, fast) : null;
  const short = fit ? fit.short : 1080;
  const scale = Math.min(1, short / Math.min(w, h), short * 16 / 9 / Math.max(w, h));
  const bitrate = fit ? Math.round(fit.rate * shrink) : Math.round(Math.min(fast ? 30e6 : 20e6, stats.averageBitrate || Infinity));
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  job = await Conversion.init({
    input, output,
    video: { width: Math.round(w * scale / 2) * 2, height: Math.round(h * scale / 2) * 2, fit: 'contain',
      codec: 'avc', bitrate, keyFrameInterval: 2, forceTranscode: true },
    audio: { codec: 'aac', numberOfChannels: 2, sampleRate: 48000, bitrate: 128000, forceTranscode: true }
  });
  if (!job.isValid || job.discardedTracks.some(d => d.track.type !== 'subtitle'))
    throw new Error('This browser can’t convert that video or its audio. Try Chrome or Edge, or export an H.264 MP4.');
  job.onProgress = onProgress;
  await job.execute();
  const result = patch(output.target.buffer);
  // hardware encoders can overshoot: try once or twice more with fewer bits
  if (fit && result.size >= LIMIT) {
    if (shrink < 0.7) throw new Error('This browser couldn’t get the file under 100 MB. Trim the video and try again.');
    return encode(source, mode, onProgress, shrink * LIMIT / result.size * 0.92);
  }
  return result;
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
$('start').onclick = () => selected() === 'max' || (selected() === 'copy' && file.size >= LIMIT) ? $('ask').showModal() : run(selected());
$('opt').onclick = () => { $('ask').close(); document.querySelector('[value=small]').checked = true; run('small'); };
$('skip').onclick = () => { $('ask').close(); run(selected()); };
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
