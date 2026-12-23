// Three ways to prepare a video, all on the visitor's device.
import { Input, Output, Conversion, ALL_FORMATS, BlobSource, BufferTarget, Mp4OutputFormat } from 'mediabunny';
import { patch } from './patch.js';
const $ = id => document.getElementById(id);
const MB = n => (n / 1e6).toFixed(1) + ' MB';
let file, url, job;
const LIMIT = 100e6;
const isMp4 = f => /\.mp4$/i.test(f.name);

// Browsers can't decode ProRes (Topaz and editing exports), so load a decoder only when one turns up.
const PRORES = 'https://cdn.jsdelivr.net/npm/@mediabunny/prores@1.66.5/dist/bundles/mediabunny-prores.min.mjs';
let prores;
const loadProres = () => prores ??= import(PRORES).then(m => m.registerProresDecoder())
  .catch(() => { prores = null; throw new Error('Couldn’t load the ProRes decoder. Check your connection and try again.'); });

const open = source => new Input({ source: new BlobSource(source), formats: ALL_FORMATS });

// Writes a new MP4. Tracks are copied as they are unless options ask for an encode.
async function convert(input, options, onProgress) {
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  job = await Conversion.init({ input, output, ...options });
  if (!job.isValid || job.discardedTracks.some(d => d.track.type !== 'subtitle'))
    throw new Error('This browser can’t convert that video or its audio. Try Chrome or Edge, or export an H.264 MP4.');
  job.onProgress = onProgress;
  await job.execute();
  return output.target.buffer;
}

async function details(input) {
  const video = await input.getPrimaryVideoTrack();
  if (!video) throw new Error('No readable video found. MP4, MOV, MKV, WebM and TS work; export AVI or WMV as MP4 first.');
  if (video.codec === 'prores') await loadProres();
  if (!await video.canDecode() && 'VideoDecoder' in window) throw new Error('This browser can’t read that video’s codec. Export it as an H.264 MP4 first.');
  const audio = await input.getPrimaryAudioTrack();
  return { video, audio, w: video.displayWidth, h: video.displayHeight, stats: await video.computePacketStats(200) };
}

// Encodes at no more than 1080p. The frame rate is never changed.
function encodeOptions({ w, h }, bitrate) {
  const scale = Math.min(1, 1080 / Math.min(w, h), 1920 / Math.max(w, h));
  return {
    video: { width: Math.round(w * scale / 2) * 2, height: Math.round(h * scale / 2) * 2, fit: 'contain',
      codec: 'avc', bitrate: Math.round(bitrate), keyFrameInterval: 2, forceTranscode: true },
    audio: { codec: 'aac', numberOfChannels: 2, sampleRate: 48000, bitrate: 128000, forceTranscode: true }
  };
}

const finish = (method, buffer) => method === 'quality' ? patch(buffer) : new Blob([buffer], { type: 'video/mp4' });

// "Yes": under 100 MB, and always smaller than the file that went in.
async function optimize(source, method, onProgress) {
  if (!('VideoEncoder' in window)) throw new Error('This browser can’t encode video. Use the latest Chrome or Edge on a computer.');
  const input = open(source);
  const info = await details(input);
  const goal = Math.min(94e6, source.size * 0.6);
  const rate = Math.min(goal * 8 / await input.computeDuration() - 128e3, info.stats.averageBitrate || Infinity, 16e6);
  if (rate < 8e5) throw new Error('That video can’t get smaller without looking bad. Trim it, or choose No.');
  for (let shrink = 1; shrink > 0.5;) {
    const result = finish(method, await convert(open(source), encodeOptions(info, rate * shrink), onProgress));
    if (result.size < LIMIT && result.size < source.size) return result;
    shrink *= Math.min(0.85, goal / result.size);
  }
  throw new Error('This browser couldn’t make the file small enough. Trim the video and try again.');
}

// "No": keep the picture and size wherever the method allows it.
async function keep(source, method, onProgress) {
  if (method !== 'quality' && isMp4(source)) return fastStart(source);
  const input = open(source);
  const info = await details(input);
  // a copied picture stays as big as the source; a converted one (ProRes) ends up far smaller
  if (source.size > 1.5e9 && ['avc', 'hevc'].includes(info.video.codec))
    throw new Error('That file is too large to process at full size in a browser. Choose Yes to optimize it.');
  // MKV, WebM and the like may hold codecs that don't belong in an upload: convert those.
  const usual = ['avc', 'hevc'].includes(info.video.codec) && (!info.audio || info.audio.codec === 'aac');
  if (method !== 'quality') {
    const full = { video: { codec: 'avc', bitrate: Math.round(Math.min(30e6, info.stats.averageBitrate || 20e6)), forceTranscode: true },
      audio: { codec: 'aac' } };
    return finish(method, await convert(input, usual ? {} : full, onProgress));
  }
  const tooBig = Math.min(info.w, info.h) > 1080 || Math.max(info.w, info.h) > 1920;
  if (tooBig || info.video.codec !== 'avc') { // also covers VP9, AV1 and HEVC
    const fast = info.stats.averagePacketRate > 45;
    const rate = Math.min(fast ? 30e6 : 20e6, info.stats.averageBitrate || Infinity);
    return finish(method, await convert(input, encodeOptions(info, rate), onProgress));
  }
  // Already 1080p H.264: copy the picture. Audio is converted only if the patch needs it.
  const a = info.audio;
  const fits = !a || (a.codec === 'aac' && a.sampleRate === 48000 && a.numberOfChannels === 2);
  const options = fits ? {} : { audio: { codec: 'aac', numberOfChannels: 2, sampleRate: 48000, forceTranscode: true } };
  return finish(method, await convert(input, options, onProgress));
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
$('start').onclick = () => $('ask').showModal();
$('opt').onclick = () => { $('ask').close(); run(selected(), true); };
$('skip').onclick = () => { $('ask').close(); run(selected(), false); };
$('back').onclick = () => $('ask').close();
async function run(method, small) {
  const busy = on => { $('start').disabled = $('file').disabled = on; $('bar').hidden = !on; $('cancel').hidden = !on; };
  busy(true); job = null; $('bar').value = 0; $('download').hidden = true; $('status').textContent = 'Working on your device…';
  try {
    const progress = p => { $('bar').value = p; $('status').textContent = `Processing ${Math.round(p * 100)}%`; };
    const out = await (small ? optimize : keep)(file, method, progress);
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(out);
    $('download').href = url;
    $('download').download = file.name.replace(/\.\w+$/, '') + '_velokyn.mp4';
    $('download').hidden = false;
    $('status').textContent = `Done: ${MB(file.size)} → ${MB(out.size)}`;
  } catch (e) {
    $('status').textContent = e.name === 'ConversionCanceledError' ? 'Cancelled.' : e.message;
  } finally { busy(false); }
}
