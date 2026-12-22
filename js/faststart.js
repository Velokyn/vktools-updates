// Moves the MP4 index (moov) to the front. No re-encoding, no network.
const str = (b, o) => String.fromCharCode(...b.subarray(o, o + 4));

async function topBoxes(file) {
  const boxes = [];
  for (let start = 0; start < file.size;) {
    const h = new Uint8Array(await file.slice(start, start + 16).arrayBuffer());
    if (h.length < 8) throw new Error('This MP4 is cut off or damaged.');
    const v = new DataView(h.buffer);
    let size = v.getUint32(0);
    if (size === 1 && h.length === 16) size = Number(v.getBigUint64(8));
    else if (size === 0) size = file.size - start;
    if (size < 8 || start + size > file.size) throw new Error('This MP4 is cut off or damaged.');
    boxes.push({ type: str(h, 4), start, size });
    start += size;
  }
  return boxes;
}

// Walk moov and rewrite every chunk offset table.
function fixOffsets(moov, from, to, move) {
  const v = new DataView(moov.buffer);
  for (let p = from; p + 8 <= to;) {
    let size = v.getUint32(p), head = 8;
    if (size === 1) { size = Number(v.getBigUint64(p + 8)); head = 16; }
    else if (size === 0) size = to - p;
    if (size < head || p + size > to) throw new Error('Unreadable MP4 index.');
    const type = str(moov, p + 4);
    if (['trak', 'mdia', 'minf', 'stbl'].includes(type)) fixOffsets(moov, p + head, p + size, move);
    else if (type === 'stco' || type === 'co64') {
      const wide = type === 'co64', count = v.getUint32(p + head + 4);
      for (let i = 0; i < count; i++) {
        const at = p + head + 8 + i * (wide ? 8 : 4);
        const next = move(wide ? Number(v.getBigUint64(at)) : v.getUint32(at));
        if (wide) v.setBigUint64(at, BigInt(next));
        else if (next <= 0xffffffff) v.setUint32(at, next);
        else throw new Error('File is too large for its index format.');
      }
    }
    p += size;
  }
}

async function fastStart(file) {
  const boxes = await topBoxes(file);
  if (boxes.some(b => b.type === 'moof')) throw new Error('Fragmented MP4s are not supported. Export a normal MP4.');
  const ftyp = boxes.find(b => b.type === 'ftyp');
  const moov = boxes.find(b => b.type === 'moov');
  if (!ftyp || !moov) throw new Error('Choose a normal MP4 file.');
  const order = [ftyp, moov, ...boxes.filter(b => b !== ftyp && b !== moov)];
  let pos = 0;
  for (const b of order) { b.newStart = pos; pos += b.size; }
  const data = new Uint8Array(await file.slice(moov.start, moov.start + moov.size).arrayBuffer());
  const head = new DataView(data.buffer).getUint32(0) === 1 ? 16 : 8;
  fixOffsets(data, head, data.length, old => {
    const box = boxes.find(b => old >= b.start && old < b.start + b.size);
    if (!box) throw new Error('The MP4 index points outside the file.');
    return old - box.start + box.newStart;
  });
  return new Blob(order.map(b => b === moov ? data : file.slice(b.start, b.start + b.size)), { type: 'video/mp4' });
}

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  let url;
  $('video').onchange = async () => {
    const file = $('video').files[0];
    $('download').hidden = true;
    if (!file) return;
    $('status').textContent = 'Preparing on your device…';
    try {
      const out = await fastStart(file);
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(out);
      $('download').href = url;
      $('download').download = file.name.replace(/\.mp4$/i, '') + '_faststart.mp4';
      $('download').hidden = false;
      $('status').textContent = 'Ready. Video and audio were not re-encoded.';
    } catch (e) { $('status').textContent = e.message; }
  };
}
