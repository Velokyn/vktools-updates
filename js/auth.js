// Accounts: nobody gets past this screen without a confirmed email. Uses Supabase Auth.
(function () {
  // PASTE YOUR TWO VALUES HERE. While either one is empty, accounts stay switched off.
  const URL_ = 'https://khdtxdgdrvjvqlcjqhsb.supabase.co';   // https://xxxx.supabase.co
  const KEY = 'sb_publishable_EAs2DYVOyg0DlmNcLAu5WQ_whoppoyW';    // the "publishable" key (sb_publishable_...). NEVER the secret key.
  if (!URL_ || !KEY) return;

  const fs = require('fs'), path = require('path'), os = require('os');
  const dir = process.platform === 'win32' ? path.join(process.env.APPDATA, 'VKTools') : path.join(os.homedir(), 'Library', 'Application Support', 'VKTools');
  const file = path.join(dir, 'account.json'), keyFile = path.join(dir, 'key.txt');
  let session = null, locked = true, view = 'signup', email = '';
  try { session = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {}
  const keep = s => {
    session = s;
    try { fs.mkdirSync(dir, { recursive: true }); s ? fs.writeFileSync(file, JSON.stringify(s), { mode: 0o600 }) : fs.unlinkSync(file); } catch (e) {}
  };

  async function api(route, body, method, token) {
    let r, d;
    try {
      const h = { apikey: KEY, 'Content-Type': 'application/json' };
      if (token) h.Authorization = 'Bearer ' + token;
      r = await fetch(URL_ + '/auth/v1/' + route, { method: method || 'POST', headers: h, body: body && JSON.stringify(body) });
      d = await r.json().catch(() => ({}));
    } catch (e) { const x = new Error('Can\'t reach the server. Check your internet.'); x.offline = true; throw x; }
    if (!r.ok) {
      const x = new Error(d.msg || d.error_description || d.message || 'Something went wrong (' + r.status + ')');
      x.code = d.error_code; x.status = r.status; throw x;
    }
    return d;
  }

  const style = document.createElement('style');
  style.textContent = '#gate{position:fixed;inset:0;z-index:100;overflow-y:auto;background:var(--bg);display:flex;padding:20px}'
    + '#gate .box{margin:auto;width:100%;max-width:300px}#gate .mark{font:600 40px var(--serif);letter-spacing:.2em;color:var(--glow);text-align:center}'
    + '#gate h2{text-align:center;margin:10px 0 4px}#gate p{text-align:center;color:var(--muted);margin:0 0 16px}'
    + '#gate input{width:100%;margin-bottom:8px;padding:9px;background:#0d0806;color:var(--cream);border:1px solid var(--line);border-radius:8px;font:inherit}'
    + '#gate .btn{width:100%;text-align:center}#gate .link{display:block;margin:10px auto 0;background:none;border:0;color:var(--muted);cursor:pointer;font:inherit;text-decoration:underline}'
    + '#gate .msg{margin:10px 0 0;color:#d9826b}';
  document.head.appendChild(style);
  const gate = document.createElement('div'); gate.id = 'gate';
  document.body.appendChild(gate);
  // keep keyboard shortcuts from reaching the panel behind the front page
  window.addEventListener('keydown', e => { if (locked && !gate.contains(e.target)) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

  const views = {
    signup: ['Create account', 'Sign up to use VK Tools', ['email', 'password'], 'Sign up', [['login', 'I already have an account']]],
    login: ['Log in', 'Welcome back', ['email', 'password'], 'Log in', [['forgot', 'Forgot password?'], ['signup', 'Create an account']]],
    confirm: ['Check your email', 'Type the code we sent you', ['code'], 'Confirm', [['resend', 'Send a new code'], ['signup', 'Use a different email']]],
    forgot: ['Reset password', 'We\'ll email you a code', ['email'], 'Send code', [['login', 'Back to log in']]],
    reset: ['New password', 'Type the code from your email and a new password', ['code', 'password'], 'Save password', [['login', 'Back to log in']]]
  };
  const attrs = {
    email: 'type="text" placeholder="Email" autocomplete="email"',
    password: 'type="password" placeholder="Password (8+ characters)"',
    code: 'type="text" inputmode="numeric" placeholder="Code from the email" maxlength="10"'
  };
  function draw(v, note) {
    view = v;
    const [title, sub, fields, go, links] = views[v];
    gate.innerHTML = '<div class="box"><div class="mark">VK</div><h2>' + title + '</h2><p>' + sub + '</p>'
      + fields.map(f => '<input data-f="' + f + '" aria-label="' + f + '" ' + attrs[f] + '>').join('')
      + '<button type="button" class="btn main">' + go + '</button>'
      + links.map(([to, text]) => '<button type="button" class="link" data-to="' + to + '">' + text + '</button>').join('')
      + '<p class="msg" role="alert"></p></div>';
    const em = gate.querySelector('[data-f=email]'); if (em) em.value = email;
    say(note || '');
    gate.querySelector('.btn').onclick = submit;
    gate.querySelectorAll('input').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') submit(); });
    gate.querySelectorAll('.link').forEach(b => b.onclick = () => b.dataset.to === 'resend' ? resend() : draw(b.dataset.to));
    const first = gate.querySelector('input'); if (first) first.focus();
  }
  const say = t => { const m = gate.querySelector('.msg'); if (m) m.textContent = t; };
  const val = f => { const i = gate.querySelector('[data-f=' + f + ']'); return i ? i.value.trim() : ''; };
  async function resend() {
    try { await api('resend', { type: 'signup', email }); say('New code sent. Check spam too.'); } catch (e) { say(e.message); }
  }
  async function submit() {
    const btn = gate.querySelector('.btn'); if (btn.disabled) return;
    if (gate.querySelector('[data-f=email]')) email = val('email').toLowerCase();
    const pass = (gate.querySelector('[data-f=password]') || {}).value || '', code = val('code').replace(/\s/g, '');
    if (gate.querySelector('[data-f=email]') && !/^\S+@\S+\.\S+$/.test(email)) return say('Enter a real email address.');
    if ((view === 'signup' || view === 'reset') && pass.length < 8) return say('Use at least 8 characters for the password.');
    if (gate.querySelector('[data-f=code]') && !/^\d{6,10}$/.test(code)) return say('Enter the number from the email.');
    btn.disabled = true; say('');
    try {
      if (view === 'signup') {
        const d = await api('signup', { email, password: pass });
        if (d.access_token) throw new Error('Turn on "Confirm email" in Supabase first.');
        // Supabase answers with no identities when the email already has an account
        if (d.identities && !d.identities.length) return draw('login', 'That email already has an account. Log in.');
        draw('confirm');
      } else if (view === 'login') {
        try { enter(await api('token?grant_type=password', { email, password: pass })); }
        catch (e) {
          if (e.code !== 'email_not_confirmed') throw e;
          draw('confirm'); resend();
        }
      } else if (view === 'confirm') enter(await api('verify', { type: 'signup', email, token: code }));
      else if (view === 'forgot') { await api('recover', { email }); draw('reset'); }
      else if (view === 'reset') {
        // the code only works once, so remember the sign-in in case the new password is refused
        if (!submit.temp) submit.temp = await api('verify', { type: 'recovery', email, token: code });
        await api('user', { password: pass }, 'PUT', submit.temp.access_token);
        const s = submit.temp; submit.temp = null; enter(s);
      }
    } catch (e) { say(e.message); }
    finally { btn.disabled = false; }
  }

  function enter(s) {
    keep(s); locked = false; gate.style.display = 'none';
    const who = document.getElementById('acctEmail'); if (who) who.textContent = s.user.email;
    if (document.readyState === 'complete') linkCredits(); else window.addEventListener('load', linkCredits);
  }
  // Credits belong to a key. Save it on the account so it follows the person to a new computer.
  async function linkCredits() {
    try {
      const user = await api('user', null, 'GET', session.access_token);
      const saved = (user.user_metadata || {}).vk_key;
      let local = ''; try { local = fs.readFileSync(keyFile, 'utf8').trim(); } catch (e) {}
      if (saved) {
        window.VK_KEY = saved;
        if (saved !== local) { fs.writeFileSync(keyFile, saved); if (window.VKP && window.VKP.refresh) window.VKP.refresh(); }
      } else if (local) await api('user', { data: { vk_key: local } }, 'PUT', session.access_token);
    } catch (e) { console.log('Credits not linked: ' + e.message); }
  }
  async function refresh() {
    if (!session) return;
    try {
      const s = await api('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
      enter(s);
    } catch (e) {
      // offline or server trouble: stay signed in. Only a rejected sign-in locks the panel.
      if (e.status >= 400 && e.status < 500 && e.status !== 429) { keep(null); locked = true; gate.style.display = ''; draw('login', 'Please log in again.'); }
    }
  }

  const out = document.getElementById('signOut');
  if (out) out.onclick = async () => {
    const token = session && session.access_token;
    keep(null); locked = true; window.VK_KEY = ''; gate.style.display = ''; draw('login');
    if (token) api('logout?scope=local', null, 'POST', token).catch(() => {});
  };

  if (session && session.refresh_token && session.user) { enter(session); refresh(); }
  else draw('signup');
  setInterval(() => { if (!locked) refresh(); }, 45 * 60 * 1000);
})();
