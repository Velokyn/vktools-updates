// VK Tools MP4 patch. Expects the encoder's output: moov before mdat, mdat last,
// one video track and at most one 48 kHz stereo AAC-LC track.
const hex = s => Uint8Array.from(s.match(/../g), h => parseInt(h, 16));
const text = s => new TextEncoder().encode(s);
const join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const u32 = (...n) => { const o = new Uint8Array(n.length * 4), v = new DataView(o.buffer); n.forEach((x, i) => v.setUint32(i * 4, x)); return o; };
const get = (b, o) => new DataView(b.buffer, b.byteOffset).getUint32(o);
const put = (b, o, x) => new DataView(b.buffer, b.byteOffset).setUint32(o, x);
const name = (b, o) => String.fromCharCode(...b.subarray(o, o + 4));
const box = (type, ...body) => { const d = join(...body); return join(u32(d.length + 8), Uint8Array.from(type, c => c.charCodeAt(0)), d); };

function parse(b, from = 0, to = b.length) {
  const out = [];
  for (let p = from; p < to;) {
    let size = get(b, p), head = 8;
    if (size === 1) { size = get(b, p + 8) * 2 ** 32 + get(b, p + 12); head = 16; }
    if (size < head || p + size > to) throw new Error('Unreadable MP4.');
    const node = { type: name(b, p + 4), start: p, size, body: b.slice(p + head, p + size) };
    if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(node.type)) node.kids = parse(node.body);
    out.push(node); p += size;
  }
  return out;
}
const write = n => box(n.type, ...(n.kids ? n.kids.map(write) : [n.body]));
const find = (n, path) => path.split('/').reduce((x, t) => x?.kids.find(k => k.type === t), n);
const table = (body, width, at = 8) => Array.from({ length: get(body, at - 4) }, (_, i) =>
  Array.from({ length: width }, (_, j) => get(body, at + (i * width + j) * 4)));

// Standard silent stereo AAC frame, and a second audio config for the first extra track.
const SILENT = hex('211004608c1c');
const ALT_ENTRY = hex('0000005d6d703461000000000000000100000000000000000002001000000000bb8000000000003965736473000000000380808028000100048080801a401500000000000000000000000580808008118004c040002000068080800102');
const TAIL_A = 9, TAIL_B = 8, TAIL = TAIL_A + TAIL_B;

function extraTrack(src, id, silentAt, secondConfig, movieScale) {
  const trak = parse(write(src))[0];
  trak.kids = trak.kids.filter(k => k.type !== 'edts'); // an edit list would hide the added tail
  const tkhd = find(trak, 'tkhd').body, mdhd = find(trak, 'mdia/mdhd').body, stbl = find(trak, 'mdia/minf/stbl');
  if (tkhd[0] || mdhd[0]) throw new Error('Unexpected MP4 header version.');
  const set = (type, body) => { find(stbl, type).body = body; };
  const sizes = find(stbl, 'stsz').body, count = get(sizes, 8);
  if (get(sizes, 4)) throw new Error('Unexpected audio sample table.');
  set('stsz', join(u32(0, 0, count + TAIL), sizes.slice(12), u32(...Array(TAIL).fill(SILENT.length))));
  const stts = table(find(stbl, 'stts').body, 2);
  stts.push([TAIL, 1024]);
  set('stts', u32(0, stts.length, ...stts.flat()));
  const chunks = table(find(stbl, 'stco').body, 1).flat();
  const stsc = table(find(stbl, 'stsc').body, 3);
  stsc.push([chunks.length + 1, 1, 1]);
  if (secondConfig) stsc.push([chunks.length + TAIL_A + 1, 1, 2]);
  set('stsc', u32(0, stsc.length, ...stsc.flat()));
  for (let i = 0; i < TAIL; i++) chunks.push(silentAt + i * SILENT.length);
  set('stco', u32(0, chunks.length, ...chunks));
  if (secondConfig) {
    const stsd = find(stbl, 'stsd').body;
    set('stsd', join(u32(0, 2), stsd.slice(8), ALT_ENTRY));
  }
  // sample-group boxes would no longer match the sample count
  stbl.kids = stbl.kids.filter(k => !['sgpd', 'sbgp'].includes(k.type));
  const duration = get(mdhd, 16) + TAIL * 1024;
  put(mdhd, 16, duration);
  const movie = Math.round(duration / get(mdhd, 12) * movieScale);
  put(tkhd, 12, id); put(tkhd, 20, movie);
  return { trak, movie };
}

// Declare H.264 level 3.2 (in avcC and in its SPS copy).
function setLevel(stsd) {
  for (let i = 4; i < stsd.length - 16; i++) {
    if (name(stsd, i) !== 'avcC') continue;
    const c = i + 4;
    stsd[c + 3] = 0x20;
    stsd[c + 8 + 3] = 0x20; // version, profile, compat, level, len, count, sps length, NAL, profile, compat, level
    return;
  }
}

function tags() {
  const item = (type, value) => box(type, box('data', u32(1, 0), text(value)));
  return box('udta', box('meta', u32(0),
    box('hdlr', u32(0, 0), text('mdir'), u32(0, 0, 0), new Uint8Array(1)),
    box('ilst', item('\u00a9too', 'VK Tools'), item('\u00a9cmt', 'Patched by VK Tools'))));
}
export function patch(buffer) {
  const file = new Uint8Array(buffer);
  const top = [];
  for (let p = 0; p < file.length;) {
    let size = get(file, p), head = 8;
    if (size === 1) { size = get(file, p + 8) * 2 ** 32 + get(file, p + 12); head = 16; }
    if (size === 0) size = file.length - p;
    if (size < head) throw new Error('Unreadable MP4.');
    top.push({ type: name(file, p + 4), start: p, size, head }); p += size;
  }
  const ftyp = top.find(b => b.type === 'ftyp'), mv = top.find(b => b.type === 'moov'), md = top.find(b => b.type === 'mdat');
  if (!ftyp || !mv || !md || md !== top.at(-1) || mv.start > md.start) throw new Error('Unexpected MP4 layout.');
  const moov = parse(file.slice(mv.start, mv.start + mv.size))[0];
  const traks = moov.kids.filter(k => k.type === 'trak');
  const kind = t => name(find(t, 'mdia/hdlr').body, 8);
  const video = traks.find(t => kind(t) === 'vide'), audio = traks.find(t => kind(t) === 'soun');
  setLevel(find(video, 'mdia/minf/stbl/stsd').body);
  moov.kids = moov.kids.filter(k => k.type !== 'udta');
  const media = file.slice(md.start + md.head, md.start + md.size);

  const build = base => {
    const copy = parse(write(moov))[0];
    const list = copy.kids.filter(k => k.type === 'trak');
    const mvhd = find(copy, 'mvhd').body;
    if (mvhd[0]) throw new Error('Unexpected MP4 header version.');
    // shift existing chunk offsets to their new position
    for (const t of list) {
      const stco = find(t, 'mdia/minf/stbl/stco');
      if (!stco) throw new Error('File is too large to patch.');
      const n = get(stco.body, 4);
      for (let i = 0; i < n; i++) put(stco.body, 8 + i * 4, get(stco.body, 8 + i * 4) - (md.start + md.head) + base);
    }
    if (audio) {
      const main = list.find(t => kind(t) === 'soun');
      let id = Math.max(...list.map(t => get(find(t, 'tkhd').body, 12)));
      for (const second of [true, false]) {
        const extra = extraTrack(main, ++id, base + media.length, second, get(mvhd, 12));
        copy.kids.push(extra.trak);
        put(mvhd, 16, Math.max(get(mvhd, 16), extra.movie));
      }
      put(mvhd, mvhd.length - 4, id + 1);
    }
    const out = write(copy);
    const all = join(out, tags());
    put(all, 0, all.length);
    return all;
  };

  const head = file.slice(ftyp.start, ftyp.start + ftyp.size);
  const length = build(0).length; // offsets do not change the size
  const newMoov = build(head.length + length + 8);
  const tail = audio ? join(...Array(TAIL).fill(SILENT)) : new Uint8Array(0);
  if (media.length + tail.length + 8 > 0xffffffff) throw new Error('File is too large to patch.');
  return new Blob([head, newMoov, u32(media.length + tail.length + 8), text('mdat'), media, tail], { type: 'video/mp4' });
}
