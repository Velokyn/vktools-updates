// Community: an online forum inside the panel. Usernames, posts, replies, chat, shared .aep / .ffx files and flow curves.
// The Discord bot keeps the posts, replies and chat in step with Discord (cogs/community.py).
// Everything is stored on your Supabase project (see community.sql). Signed-in accounts only.
// SAFETY: this panel can run Node, so nothing a person types is ever put into the page as HTML. Text goes in as text only.
(function () {
  const sec = document.getElementById('community'); if (!sec) return;
  const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
  const OWNER = 'velokyn.vxd@gmail.com';
  const NAME_RE = /^[A-Za-z0-9_]{3,20}$/, RESERVED = /velokyn|^(vk|vktools|admin|administrator|mod|moderator|staff|support|official|owner)$/i;
  const MAX = 50 * 1024 * 1024;
  const KIND = { chat: 'Chat', project: 'Project', ffx: 'FFX preset', flow: 'Flow curve', other: 'Preset post' };
  const FILTERS = [['', 'All'], ['project', 'Projects'], ['ffx', 'FFX'], ['flow', 'Curves']];
  const SEL = 'id,kind,title,body,file_path,file_name,file_size,curve,downloads,reply_count,created_at,last_activity,user_id,author_name,discord_url,profiles(username)';

  /* ---------- tiny helpers ---------- */
  const h = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k]; if (v === false || v == null) continue;
      if (k === 'class') e.className = v; else if (k.indexOf('on') === 0) e[k] = v; else e.setAttribute(k, v);
    }
    kids.flat().forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return e;
  };
  const clear = el => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
  const safe = n => String(n || 'file').replace(/[^\w.\- ()]/g, '_').slice(0, 80);
  const mb = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const ago = iso => {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    if (s < 604800) return Math.floor(s / 86400) + 'd ago'; return new Date(iso).toLocaleDateString('en', { month: 'short', day: 'numeric' });
  };
  const A = () => window.VKAuth;
  const signedIn = () => !!(A() && A().token());
  const isOwner = () => A() && A().email() === OWNER;
  const nameOf = p => p && p.profiles && p.profiles.username ? '@' + p.profiles.username : p && p.author_name ? p.author_name + ' (Discord)' : '@deleted';
  const say = msg => { try { toast(msg, 4000); } catch (e) {} };

  /* ---------- talking to Supabase ---------- */
  async function req(url, opt, retry = true) {
    const a = A(); if (!a || !a.token()) throw new Error('Sign in to use the community.');
    const headers = Object.assign({ apikey: a.sb.key, Authorization: 'Bearer ' + a.token() }, (opt || {}).headers);
    let r;
    try { r = await fetch(a.sb.url + url, Object.assign({}, opt, { headers })); }
    catch (e) { throw new Error('Can\'t reach the community. Check your internet.'); }
    if (r.status === 401 && retry) { await a.refresh(); return req(url, opt, false); }
    if (!r.ok) {
      let d = {}; try { d = await r.json(); } catch (e) {}
      const x = new Error(d.message || d.error || d.msg || 'Something went wrong (' + r.status + ')'); x.status = r.status; x.code = d.code; throw x;
    }
    return r;
  }
  async function rest(route, method, body, extra) {
    const r = await req('/rest/v1/' + route, { method: method || 'GET', headers: Object.assign({ 'Content-Type': 'application/json' }, extra), body: body === undefined ? undefined : JSON.stringify(body) });
    return r.status === 204 ? null : r.json().catch(() => null);
  }
  const objUrl = (pre, p) => '/storage/v1/object/' + pre + 'community/' + p.split('/').map(encodeURIComponent).join('/');

  /* ---------- state ---------- */
  let me = null, kind = '', query = '', openId = null, posts = [], busy = false;
  const panes = { browse: sec.querySelector('[data-tab=Browse]'), post: sec.querySelector('[data-tab="New post"]'), me: sec.querySelector('[data-tab=Profile]'), chat: sec.querySelector('[data-tab=Chat]') };
  const css = h('style', null, `
#community .cmChips{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px}
#community .cmChip{border:1px solid var(--line);border-radius:20px;background:none;color:var(--muted);padding:3px 11px;cursor:pointer;font:inherit}
#community .cmChip.on{background:var(--glow);color:#1a110b;border-color:var(--glow);font-weight:600}
#community .cmCard{display:block;width:100%;text-align:left;margin-bottom:7px;padding:10px 11px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--cream);font:inherit;cursor:pointer;transition:border-color .18s,transform .16s}
#community .cmCard:hover{border-color:var(--tan);transform:translateY(-1px)}
#community .cmCard b{display:block;font-size:13px;margin:3px 0 2px;word-break:break-word}
#community .cmMeta{color:var(--muted);font-size:10.5px}
#community .cmTag{display:inline-block;margin-right:6px;padding:1px 7px;border:1px solid rgba(var(--rgb),.35);border-radius:10px;color:var(--glow);font-size:9.5px;letter-spacing:.08em;text-transform:uppercase}
#community .cmBody{white-space:pre-wrap;word-break:break-word;margin:8px 0}
#community .cmReply{padding:8px 0;border-bottom:1px solid var(--line)}#community .cmReply:last-child{border:0}
#community .cmReply .cmBody{margin:3px 0 0}
#community .cmFile{display:flex;align-items:center;gap:8px;margin:8px 0;padding:9px;border:1px dashed var(--line);border-radius:8px}
#community .cmFile>div{flex:1;min-width:0;word-break:break-all}
#community .cmFile .btn{flex:none;padding:5px 10px}
#community canvas{width:100%;max-width:200px;aspect-ratio:1;border:1px solid var(--line);border-radius:8px;background:#0d0806;display:block;margin:8px 0}
#community textarea{width:100%;min-height:70px;resize:vertical;background:#0d0806;color:var(--cream);border:1px solid var(--line);border-radius:6px;padding:7px;font:inherit}
#community .cmDel{background:none;border:0;color:var(--muted);cursor:pointer;font:inherit;font-size:10.5px;text-decoration:underline}
#community .cmEmpty{padding:18px 6px;text-align:center;color:var(--muted)}
#community .cmWarn{color:var(--muted);font-size:10.5px;margin-top:6px}
#community .cmChat{height:min(52vh,460px);overflow-y:auto}`);
  document.head.appendChild(css);

  /* ---------- username ---------- */
  async function loadMe() {
    if (!signedIn()) { me = null; return; }
    const rows = await rest('profiles?user_id=eq.' + A().id() + '&select=username,banned');
    me = rows && rows[0] || null;
  }
  function nameBox(title, sub, go, cur) {
    const input = h('input', { type: 'text', maxlength: 20, placeholder: 'Your username', 'aria-label': 'Username', value: cur || '', autocomplete: 'off', spellcheck: 'false' });
    const msg = h('div', { class: 'stat', style: 'margin-top:6px;min-height:16px' });
    const btn = h('button', { class: 'btn main', type: 'button', style: 'width:100%;margin-top:8px', onclick: async () => {
      const v = input.value.trim();
      if (!NAME_RE.test(v)) return (msg.textContent = 'Use 3 to 20 letters, numbers or underscores.');
      if (RESERVED.test(v) && !isOwner()) return (msg.textContent = 'That name is reserved. Pick another one.');
      btn.disabled = true; msg.textContent = '';
      try { await go(v); } catch (e) { msg.textContent = e.code === '23505' || e.status === 409 ? 'That name is taken.' : e.message; }
      btn.disabled = false;
    } }, cur ? 'Change username' : 'Choose username');
    input.onkeydown = e => { if (e.key === 'Enter') btn.click(); };
    return h('div', { class: 'card' }, h('b', null, title), h('div', { class: 'stat', style: 'margin:3px 0 8px' }, sub), input, msg, btn);
  }
  const claim = () => nameBox('Pick a username', 'This is the name everyone sees on your posts and replies. You can change it once a week.', async v => {
    await rest('profiles', 'POST', { user_id: A().id(), username: v }); await loadMe(); say('Welcome, @' + v); renderAll();
  });

  /* ---------- browse ---------- */
  function gateMsg(pane) {
    clear(pane).append(h('div', { class: 'card' }, h('b', null, 'Sign in to join'), h('div', { class: 'stat', style: 'margin-top:4px' }, 'The community is for people with a VK Tools account. Type gate in the search bar to open the sign in screen.')));
  }
  function drawBrowse() {
    const pane = clear(panes.browse);
    if (!signedIn()) return gateMsg(pane);
    if (!me) return pane.append(claim());
    if (openId) return drawThread(pane);
    const chips = h('div', { class: 'cmChips' }, FILTERS.map(([k, t]) => h('button', { type: 'button', class: 'cmChip' + (k === kind ? ' on' : ''), onclick: () => { kind = k; loadList(); drawBrowse(); } }, t)));
    const search = h('input', { type: 'text', placeholder: 'Search titles', 'aria-label': 'Search posts', value: query, maxlength: 40 });
    search.onkeydown = e => { if (e.key === 'Enter') { query = search.value.trim(); loadList(); } };
    const top = h('div', { class: 'row' }, search, h('button', { class: 'btn', type: 'button', style: 'flex:0 0 auto', onclick: () => { query = search.value.trim(); loadList(); } }, 'Refresh'));
    pane.append(chips, top);
    const list = h('div', { id: 'cmList' }); pane.append(list);
    fillList(list);
  }
  function fillList(list) {
    clear(list);
    if (busy && !posts.length) return list.append(h('div', { class: 'cmEmpty' }, 'Loading...'));
    if (!posts.length) return list.append(h('div', { class: 'cmEmpty' }, 'Nothing here yet. Be the first to post.'));
    posts.forEach(p => list.append(h('button', { type: 'button', class: 'cmCard', onclick: () => { openId = p.id; drawBrowse(); } },
      h('div', { class: 'cmMeta' }, h('span', { class: 'cmTag' }, KIND[p.kind] || p.kind), nameOf(p) + ' · ' + ago(p.last_activity)),
      h('b', null, p.title),
      h('div', { class: 'cmMeta' }, p.reply_count + (p.reply_count === 1 ? ' reply' : ' replies') + (p.file_name ? ' · ' + safe(p.file_name) + ' · ' + mb(p.file_size || 0) : '') + (p.downloads ? ' · ' + p.downloads + ' saved' : '')))));
  }
  async function loadList() {
    if (!signedIn() || !me) return;
    busy = true; if (!openId) drawBrowse();
    try {
      let route = 'posts?select=' + SEL + '&order=last_activity.desc&limit=50';
      if (kind) route += '&kind=eq.' + kind;
      if (query) route += '&title=ilike.' + encodeURIComponent('*' + query.replace(/[*,()%]/g, ' ') + '*');
      posts = (await rest(route)) || [];
    } catch (e) { say(e.message); }
    busy = false; const l = document.getElementById('cmList'); if (l) fillList(l);
  }

  /* ---------- one post ---------- */
  function curvePreview(c) {
    const cv = h('canvas', { width: 200, height: 200 }), x = cv.getContext('2d');
    const P = (a, b) => [14 + a * 172, 186 - b * 172];
    x.strokeStyle = 'rgba(233,196,159,.25)'; x.strokeRect(14, 14, 172, 172);
    x.strokeStyle = '#e9c49f'; x.lineWidth = 2.4; x.beginPath();
    const [p0, p1, p2, p3] = [P(0, 0), P(c[0], c[1]), P(c[2], c[3]), P(1, 1)];
    x.moveTo(p0[0], p0[1]); x.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]); x.stroke();
    return cv;
  }
  async function drawThread(pane) {
    const p = posts.find(q => q.id === openId) || (await rest('posts?id=eq.' + openId + '&select=' + SEL) || [])[0];
    if (!p) { openId = null; return drawBrowse(); }
    if (!posts.some(q => q.id === p.id)) posts.push(p);
    const mine = p.user_id === A().id();
    const wrap = h('div');
    wrap.append(h('button', { class: 'btn', type: 'button', onclick: () => { openId = null; drawBrowse(); loadList(); } }, '‹ Back'));
    const card = h('div', { class: 'card', style: 'margin-top:8px' },
      h('div', { class: 'cmMeta' }, h('span', { class: 'cmTag' }, KIND[p.kind] || p.kind), nameOf(p) + ' · ' + ago(p.created_at)),
      h('b', { style: 'display:block;font-size:14px;margin-top:4px;word-break:break-word' }, p.title),
      p.body ? h('div', { class: 'cmBody' }, p.body) : null);
    if (p.kind === 'flow' && Array.isArray(p.curve) && p.curve.length === 4 && p.curve.every(n => typeof n === 'number')) {
      const c = p.curve.map(n => Math.max(-0.6, Math.min(1.6, n)));
      card.append(curvePreview(c), h('div', { class: 'cmMeta' }, c.map(n => n.toFixed(2)).join(', ')),
        h('div', { class: 'row', style: 'margin-top:6px' },
          h('button', { class: 'btn', type: 'button', onclick: () => { bz = [Math.min(1, Math.max(0, c[0])), c[1], Math.min(1, Math.max(0, c[2])), c[3]]; commit(); go('flow'); window.vkTab('flow', 'Editor'); say('Curve loaded in Flow graph'); } }, 'Use this curve'),
          h('button', { class: 'btn', type: 'button', onclick: () => {
            const pr = store('presets') || {}, n = (p.title.slice(0, 22) + ' by ' + nameOf(p)).slice(0, 30);
            pr[n] = [Math.min(1, Math.max(0, c[0])), c[1], Math.min(1, Math.max(0, c[2])), c[3]]; store('presets', pr); renderPresets(); say('Saved to your presets');
          } }, 'Save to my presets')));
    }
    if (p.file_path) {
      const status = h('div', { class: 'cmMeta' }, mb(p.file_size || 0)), actions = h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' });
      const dl = h('button', { class: 'btn', type: 'button' }, 'Download');
      dl.onclick = async () => {
        dl.disabled = true; status.textContent = 'Downloading...';
        try {
          const dest = await download(p); status.textContent = 'Saved to ' + dest; dl.textContent = 'Download again';
          clear(actions);
          actions.append(h('button', { class: 'btn', type: 'button', onclick: () => reveal(dest) }, 'Show in folder'));
          if (p.kind === 'project') actions.append(h('button', { class: 'btn', type: 'button', onclick: async () => say(await jsx('vk_importFile(' + esc(dest) + ')')) }, 'Import into After Effects'));
          if (p.kind === 'ffx') actions.append(h('button', { class: 'btn', type: 'button', onclick: async () => say(await jsx('vk_applyFFXFile(' + esc(dest) + ')')) }, 'Apply to selected layers'));
          actions.append(dl);
        } catch (e) { status.textContent = e.message; }
        dl.disabled = false;
      };
      actions.append(dl);
      card.append(h('div', { class: 'cmFile' }, h('div', null, h('b', null, safe(p.file_name)), status), actions),
        h('div', { class: 'cmWarn' }, 'Only open projects and presets from people you trust. Files are not scanned.'));
    }
    let armed = false;
    if (mine || isOwner()) card.append(h('button', { class: 'cmDel', type: 'button', onclick: async e => {
      if (!armed) { armed = true; e.target.textContent = 'Click again to delete for good'; setTimeout(() => { armed = false; e.target.textContent = 'Delete post'; }, 4000); return; }
      try {
        await rest('posts?id=eq.' + p.id, 'DELETE');
        if (p.file_path) req(objUrl('', p.file_path), { method: 'DELETE' }).catch(() => {});
        openId = null; say('Post deleted'); loadList(); drawBrowse();
      } catch (e) { say(e.message); }
    } }, 'Delete post'));
    if (/^https:\/\/discord\.com\/channels\/\d+\/\d+$/.test(p.discord_url || '')) card.append(h('button', { class: 'btn', type: 'button', style: 'margin:6px 8px 0 0', onclick: () => window.cep.util.openURLInDefaultBrowser(p.discord_url) }, 'Open on Discord'));
    wrap.append(card);
    const rl = h('div', { class: 'card' }, h('b', null, 'Replies'), h('div', { id: 'cmReplies' }, h('div', { class: 'cmEmpty' }, 'Loading...')));
    const box = h('textarea', { maxlength: 2000, placeholder: 'Write a reply', 'aria-label': 'Reply' });
    const send = h('button', { class: 'btn main', type: 'button', style: 'width:100%;margin-top:6px', onclick: async () => {
      const body = box.value.trim(); if (!body) return;
      send.disabled = true;
      try { await rest('replies', 'POST', { post_id: p.id, user_id: A().id(), body }); box.value = ''; await loadReplies(p); } catch (e) { say(e.message); }
      send.disabled = false;
    } }, 'Reply');
    wrap.append(rl, h('div', { class: 'card' }, box, send));
    pane.append(wrap); loadReplies(p);
  }
  async function loadReplies(p) {
    const box = document.getElementById('cmReplies'); if (!box) return;
    try {
      const rows = (await rest('replies?post_id=eq.' + p.id + '&select=id,body,created_at,user_id,author_name,profiles(username)&order=created_at.asc&limit=300')) || [];
      clear(box);
      if (!rows.length) return box.append(h('div', { class: 'cmEmpty' }, 'No replies yet.'));
      rows.forEach(r => box.append(h('div', { class: 'cmReply' },
        h('div', { class: 'cmMeta' }, nameOf(r) + ' · ' + ago(r.created_at) + ' ', (r.user_id === A().id() || isOwner()) ? h('button', { class: 'cmDel', type: 'button', onclick: async () => { try { await rest('replies?id=eq.' + r.id, 'DELETE'); loadReplies(p); } catch (e) { say(e.message); } } }, 'delete') : null),
        h('div', { class: 'cmBody' }, r.body))));
    } catch (e) { clear(box).append(h('div', { class: 'cmEmpty' }, e.message)); }
  }
  async function download(p) {
    const r = await req(objUrl('authenticated/', p.file_path));
    const buf = Buffer.from(await r.arrayBuffer());
    const dir = path.join(os.homedir(), 'Documents', 'VK Community'); fs.mkdirSync(dir, { recursive: true });
    const ext = path.extname(safe(p.file_name)), stem = path.basename(safe(p.file_name), ext);
    let dest = path.join(dir, stem + ext), n = 1;
    while (fs.existsSync(dest)) dest = path.join(dir, stem + ' (' + (n++) + ')' + ext);
    fs.writeFileSync(dest, buf);
    rest('rpc/bump_download', 'POST', { p: p.id }).catch(() => {});
    return dest;
  }
  function reveal(file) {
    try { process.platform === 'win32' ? spawn('explorer.exe', ['/select,' + file]) : spawn('open', ['-R', file]); } catch (e) { say('Saved in ' + path.dirname(file)); }
  }

  /* ---------- new post ---------- */
  function drawNew() {
    const pane = clear(panes.post);
    if (!signedIn()) return gateMsg(pane);
    if (!me) return pane.append(claim());
    let file = '';
    const kindSel = h('select', { 'aria-label': 'Type of post' }, [['ffx', 'FFX preset (.ffx)'], ['project', 'Project file (.aep)'], ['flow', 'Flow curve']].map(([k, t]) => h('option', { value: k }, t)));
    const title = h('input', { type: 'text', maxlength: 80, placeholder: 'Title', 'aria-label': 'Title' });
    const body = h('textarea', { maxlength: 4000, placeholder: 'Say something about it', 'aria-label': 'Message' });
    const fileName = h('div', { class: 'stat' }, 'No file chosen');
    const pick = h('button', { class: 'btn', type: 'button', onclick: () => {
      const ext = kindSel.value === 'project' ? ['aep'] : ['ffx'];
      const r = window.cep.fs.showOpenDialogEx(false, false, 'Pick your .' + ext[0] + ' file', '', ext);
      if (!r || !r.data || !r.data[0]) return;
      const sz = fs.statSync(r.data[0]).size;
      if (sz > MAX) return say('That file is over 50 MB.');
      file = r.data[0]; fileName.textContent = path.basename(file) + ' · ' + mb(sz);
    } }, 'Choose file');
    const fileRow = h('div', { class: 'row', style: 'align-items:center' }, pick, fileName);
    const curveRow = h('div', { class: 'stat' });
    const sync = () => {
      const k = kindSel.value; file = ''; fileName.textContent = 'No file chosen';
      fileRow.style.display = k === 'project' || k === 'ffx' ? '' : 'none';
      curveRow.style.display = k === 'flow' ? '' : 'none';
      curveRow.textContent = 'Shares the curve in your Flow graph tab right now: ' + bz.map(n => n.toFixed(2)).join(', ');
    };
    kindSel.onchange = sync; sync();
    const status = h('div', { class: 'stat', style: 'margin-top:6px;min-height:16px' });
    const postBtn = h('button', { class: 'btn main', type: 'button', style: 'width:100%;margin-top:8px', onclick: async () => {
      const k = kindSel.value, t = title.value.trim();
      if (t.length < 3) return (status.textContent = 'Give it a title (3 to 80 characters).');
      if ((k === 'project' || k === 'ffx') && !file) return (status.textContent = 'Choose the file to share.');
      postBtn.disabled = true; status.textContent = '';
      try {
        const row = { user_id: A().id(), kind: k, title: t, body: body.value.trim() };
        if (k === 'flow') row.curve = bz.map(n => Math.round(n * 1000) / 1000);
        if (file) {
          status.textContent = 'Uploading...';
          const name = safe(path.basename(file)), key = A().id() + '/' + Date.now() + '-' + name;
          await req(objUrl('', key), { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'x-upsert': 'false' }, body: fs.readFileSync(file) });
          Object.assign(row, { file_path: key, file_name: name, file_size: fs.statSync(file).size });
        }
        const made = await rest('posts', 'POST', row, { Prefer: 'return=representation' });
        title.value = ''; body.value = ''; file = ''; sync(); status.textContent = '';
        say('Posted'); kind = ''; query = ''; openId = made && made[0] ? made[0].id : null;
        window.vkTab('community', 'Browse'); await loadList(); drawBrowse();
      } catch (e) { status.textContent = e.message; }
      postBtn.disabled = false;
    } }, 'Post');
    pane.append(h('div', { class: 'card' }, h('label', null, 'Type'), kindSel, h('label', { style: 'margin-top:8px' }, 'Title'), title, h('label', { style: 'margin-top:8px' }, 'Message'), body, h('div', { style: 'margin-top:8px' }, fileRow, curveRow), status, postBtn),
      h('div', { class: 'stat' }, 'Your post also appears in the VK Tools Discord.'),
      h('div', { class: 'stat' }, 'Be kind. No stolen work, no leaks, no ads. Posts that break the rules get removed and the account can be banned.'));
  }

  /* ---------- profile ---------- */
  function drawMe() {
    const pane = clear(panes.me);
    if (!signedIn()) return gateMsg(pane);
    if (!me) return pane.append(claim());
    pane.append(h('div', { class: 'card' }, h('div', { class: 'stat' }, 'You post as'), h('div', { style: 'font:600 18px var(--serif);margin-top:2px' }, '@' + me.username)),
      nameBox('Change username', 'Letters, numbers and underscores, 3 to 20 long. You can change it once every 7 days.', async v => {
        await rest('profiles?user_id=eq.' + A().id(), 'PATCH', { username: v }); await loadMe(); say('You are now @' + v); renderAll();
      }, me.username));
  }

  /* ---------- chat ---------- */
  let chatSeen = '';
  const chatOpen = () => sec.classList.contains('on') && panes.chat.classList.contains('on');
  function drawChat() {
    const pane = clear(panes.chat); chatSeen = '';
    if (!signedIn()) return gateMsg(pane);
    if (!me) return pane.append(claim());
    const input = h('input', { type: 'text', maxlength: 1000, placeholder: 'Message', 'aria-label': 'Chat message', autocomplete: 'off' });
    const send = h('button', { class: 'btn main', type: 'button', style: 'flex:0 0 auto' }, 'Send');
    send.onclick = async () => {
      const body = input.value.trim(); if (!body || send.disabled) return;
      send.disabled = true;
      try { await rest('chat_messages', 'POST', { user_id: A().id(), body }); input.value = ''; await loadChat(); } catch (e) { say(e.message); }
      send.disabled = false;
    };
    input.onkeydown = e => { if (e.key === 'Enter') send.onclick(); };
    pane.append(h('div', { class: 'card cmChat', id: 'cmChat' }, h('div', { class: 'cmEmpty' }, 'Loading...')),
      h('div', { class: 'row' }, input, send),
      h('div', { class: 'cmWarn' }, 'Everyone in the community can read this. A copy is kept for staff on Discord.'));
    if (chatOpen()) loadChat();
  }
  async function loadChat() {
    if (!signedIn() || !me) return;
    try {
      const rows = ((await rest('chat_messages?select=id,body,created_at,user_id,author_name,profiles(username)&order=created_at.desc&limit=100')) || []).reverse();
      const box = document.getElementById('cmChat'), sig = 'n' + rows.map(r => r.id).join();
      if (!box || sig === chatSeen) return;
      const atEnd = !chatSeen || box.scrollHeight - box.scrollTop - box.clientHeight < 40;
      chatSeen = sig; clear(box);
      if (!rows.length) box.append(h('div', { class: 'cmEmpty' }, 'No messages yet. Say hi.'));
      rows.forEach(r => box.append(h('div', { class: 'cmReply' },
        h('div', { class: 'cmMeta' }, nameOf(r) + ' · ' + ago(r.created_at) + ' ', (r.user_id === A().id() || isOwner()) ? h('button', { class: 'cmDel', type: 'button', onclick: async () => { try { await rest('chat_messages?id=eq.' + r.id, 'DELETE'); loadChat(); } catch (e) { say(e.message); } } }, 'delete') : null),
        h('div', { class: 'cmBody' }, r.body))));
      if (atEnd) box.scrollTop = box.scrollHeight;
    } catch (e) { say(e.message); }
  }
  // load straight away when the Chat tab is opened, then keep it fresh
  new MutationObserver(() => { if (chatOpen()) { chatSeen = ''; loadChat(); } }).observe(panes.chat, { attributes: true, attributeFilter: ['class'] });
  setInterval(() => { if (chatOpen() && document.hasFocus()) loadChat(); }, 5000);
  // replies written on Discord show up in an open post
  setInterval(() => {
    if (!openId || !me || !sec.classList.contains('on') || !panes.browse.classList.contains('on') || !document.hasFocus()) return;
    const p = posts.find(q => q.id === openId); if (p) loadReplies(p);
  }, 10000);

  function renderAll() { drawBrowse(); drawChat(); drawNew(); drawMe(); }
  let wasOn = false;
  async function wake() {
    renderAll();
    if (!signedIn()) return;
    try { if (!me) { await loadMe(); renderAll(); } if (me) await loadList(); } catch (e) { say(e.message); }
  }
  new MutationObserver(() => {
    const on = sec.classList.contains('on');
    if (on && !wasOn) wake();
    wasOn = on;
  }).observe(sec, { attributes: true, attributeFilter: ['class'] });
  // new posts show up on their own while the page is open
  setInterval(() => { if (sec.classList.contains('on') && !openId && me && document.hasFocus()) loadList(); }, 45000);
  window.VKCommunity = { open: wake };
  renderAll();
})();
