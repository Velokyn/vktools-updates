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
  style.textContent = `
#gate{position:fixed;inset:0;z-index:100;overflow-y:auto;display:flex;padding:22px 20px;background:
  radial-gradient(90% 55% at 50% -8%,rgba(var(--rgb),.20),transparent 70%),
  radial-gradient(70% 45% at 50% 108%,rgba(var(--rgb),.09),transparent 70%),var(--bg)}
#gate .pat{position:absolute;inset:-30px;overflow:hidden;font:600 11px var(--serif);letter-spacing:.5em;color:var(--glow);opacity:.05;line-height:2.1;white-space:pre;pointer-events:none;animation:gDrift 60s linear infinite}
@keyframes gDrift{to{transform:translate(-140px,-70px)}}
#gate .box{position:relative;margin:auto;width:100%;max-width:300px;animation:gIn .6s cubic-bezier(.2,.8,.2,1) backwards}
@keyframes gIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
#gate .mark{font:600 46px/1 var(--serif);letter-spacing:.22em;padding-left:.22em;color:var(--glow);text-align:center;text-shadow:0 0 28px rgba(var(--rgb),.55),0 0 2px rgba(var(--rgb),.9)}
#gate .brand{text-align:center;margin:8px 0 0;color:var(--muted);font:600 9.5px var(--serif);letter-spacing:.5em;padding-left:.5em;text-transform:uppercase}
#gate .orn{display:flex;align-items:center;gap:10px;margin:16px 0 18px;color:var(--tan)}
#gate .orn::before,#gate .orn::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,rgba(var(--rgb),.4))}
#gate .orn::after{transform:scaleX(-1)}
#gate .orn i{width:6px;height:6px;transform:rotate(45deg);border:1px solid currentColor;box-shadow:0 0 8px rgba(var(--rgb),.5)}
#gate .seg{display:grid;grid-template-columns:1fr 1fr;gap:2px;padding:3px;margin-bottom:18px;border:1px solid var(--line);border-radius:10px;background:rgba(13,8,6,.7)}
#gate .seg button{border:0;border-radius:7px;padding:7px 0;background:none;color:var(--muted);font:600 10.5px var(--serif);letter-spacing:.16em;text-transform:uppercase;cursor:pointer;transition:background-color .2s,color .2s,box-shadow .2s}
#gate .seg button:hover{color:var(--cream)}
#gate .seg button.on{background:var(--glow);color:#1a110b;box-shadow:0 0 16px rgba(var(--rgb),.35)}
#gate h2{margin:0 0 4px;text-align:center;font:600 13px var(--serif);letter-spacing:.2em;color:var(--cream);text-transform:uppercase}
#gate .sub{margin:0 0 18px;text-align:center;color:var(--muted)}
#gate .fld{display:block;position:relative;margin-bottom:11px;animation:gIn .5s cubic-bezier(.2,.8,.2,1) backwards}
#gate .fld:nth-of-type(2){animation-delay:.05s}#gate .fld:nth-of-type(3){animation-delay:.1s}
#gate .fld span{display:block;margin:0 0 4px 2px;color:var(--muted);font:600 9.5px var(--serif);letter-spacing:.2em;text-transform:uppercase}
#gate .fld input{width:100%;padding:10px 12px;background:rgba(13,8,6,.85);color:var(--cream);border:1px solid var(--line);border-radius:9px;font:inherit;font-size:13px;outline:0;transition:border-color .2s,box-shadow .2s}
#gate .fld input::placeholder{color:#6b5a4c}
#gate .fld input:focus{border-color:var(--tan);box-shadow:0 0 0 3px rgba(var(--rgb),.13),0 0 18px rgba(var(--rgb),.12)}
#gate .fld.pw input{padding-right:40px}
#gate .eye{position:absolute;right:4px;bottom:3px;width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:7px;background:none;color:var(--muted);cursor:pointer}
#gate .eye:hover{color:var(--glow)}#gate .eye svg{width:16px;height:16px}
#gate .btn{position:relative;width:100%;margin-top:6px;padding:11px;border-radius:9px;text-align:center;font:600 11px var(--serif);letter-spacing:.2em;text-transform:uppercase;box-shadow:0 0 22px rgba(var(--rgb),.22)}
#gate .btn:hover{box-shadow:0 0 28px rgba(var(--rgb),.42)}
#gate .btn.busy{color:transparent}
#gate .btn.busy::after{content:"";position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;border:2px solid rgba(26,17,11,.25);border-top-color:#1a110b;border-radius:50%;animation:gSpin .7s linear infinite}
@keyframes gSpin{to{transform:rotate(360deg)}}
#gate .link{display:block;margin:12px auto 0;background:none;border:0;color:var(--muted);cursor:pointer;font:inherit;font-size:11.5px;transition:color .2s}
#gate .link:hover{color:var(--glow)}
#gate .msg{min-height:18px;margin:12px 0 0;text-align:center;color:#e0907a;font-size:11.5px}
#gate .msg.ok{color:var(--glow)}
#gate .msg.shake{animation:gShake .4s}
@keyframes gShake{20%,60%{transform:translateX(-5px)}40%,80%{transform:translateX(5px)}}
#gate .foot{margin:22px 0 0;text-align:center;color:#6b5a4c;font:600 8.5px var(--serif);letter-spacing:.34em;padding-left:.34em;text-transform:uppercase}
#gate button:focus-visible{outline:2px solid var(--glow);outline-offset:2px}
@media (prefers-reduced-motion:reduce){#gate .pat,#gate .box,#gate .fld,#gate .msg.shake{animation:none}}`;
  document.head.appendChild(style);
  const gate = document.createElement('div'); gate.id = 'gate';
  document.body.appendChild(gate);
  // keep keyboard shortcuts from reaching the panel behind the front page
  window.addEventListener('keydown', e => {
    if (!locked) return;
    if (e.key === 'Escape' && session && gate.style.display !== 'none') { e.stopImmediatePropagation(); e.preventDefault(); return back_(); }
    if (!gate.contains(e.target)) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  const views = {
    signup: ['Create account', 'Sign up to use VK Tools', ['email', 'password'], 'Create account', [['forgot', 'Forgot password?']]],
    login: ['Welcome back', 'Log in to pick up where you left off', ['email', 'password'], 'Log in', [['forgot', 'Forgot password?']]],
    confirm: ['Check your email', 'Type the code we sent you', ['code'], 'Confirm', [['resend', 'Send a new code'], ['signup', 'Use a different email']]],
    forgot: ['Reset password', 'We\'ll email you a code', ['email'], 'Send code', [['login', 'Back to log in']]],
    reset: ['New password', 'Type the code from your email and a new password', ['code', 'password'], 'Save password', [['login', 'Back to log in']]]
  };
  const labels = { email: 'Email', password: 'Password', code: 'Code' };
  const attrs = {
    email: 'type="text" placeholder="you@email.com" autocomplete="email" spellcheck="false"',
    password: 'type="password" placeholder="8+ characters"',
    code: 'type="text" inputmode="numeric" placeholder="123456" maxlength="10" autocomplete="one-time-code"'
  };
  const eyeIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const pattern = Array(40).fill('VK   '.repeat(22)).join('\n');
  let manual = false;   // the screen was opened on purpose while already signed in
  function draw(v, note) {
    view = v;
    const [title, sub, fields, go, links] = views[v];
    const tabs = v === 'signup' || v === 'login'
      ? '<div class="seg" role="tablist"><button type="button" role="tab" data-to="login" class="' + (v === 'login' ? 'on' : '') + '" aria-selected="' + (v === 'login') + '">Log in</button><button type="button" role="tab" data-to="signup" class="' + (v === 'signup' ? 'on' : '') + '" aria-selected="' + (v === 'signup') + '">Sign up</button></div>' : '';
    const backBtn = session && manual ? '<button type="button" class="link" data-to="back">Back to VK Tools</button>' : '';
    gate.innerHTML = '<div class="pat" aria-hidden="true">' + pattern + '</div><div class="box"><div class="mark">VK</div><div class="brand">Tools</div><div class="orn" aria-hidden="true"><i></i></div>'
      + tabs + '<h2>' + title + '</h2><p class="sub">' + sub + '</p>'
      + fields.map(f => '<label class="fld' + (f === 'password' ? ' pw' : '') + '"><span>' + labels[f] + '</span><input data-f="' + f + '" ' + attrs[f] + '>'
        + (f === 'password' ? '<button type="button" class="eye" aria-label="Show password" title="Show password">' + eyeIcon + '</button>' : '') + '</label>').join('')
      + '<button type="button" class="btn main">' + go + '</button>'
      + links.map(([to, text]) => '<button type="button" class="link" data-to="' + to + '">' + text + '</button>').join('') + backBtn
      + '<p class="msg" role="alert"></p><div class="foot">Velokyn</div></div>';
    const em = gate.querySelector('[data-f=email]'); if (em) em.value = email;
    const pw = gate.querySelector('[data-f=password]'); if (pw && v === 'login') pw.placeholder = 'Your password';
    say(note || '');
    gate.querySelector('.btn').onclick = submit;
    gate.querySelectorAll('input').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') submit(); });
    gate.querySelectorAll('.link, .seg button').forEach(b => b.onclick = () => {
      const to = b.dataset.to; if (to === 'resend') return resend(); if (to === 'back') return back_();
      if (to !== view) draw(to);
    });
    const eye = gate.querySelector('.eye');
    if (eye) eye.onclick = () => { const i = gate.querySelector('[data-f=password]'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); eye.style.color = show ? 'var(--glow)' : ''; i.focus(); };
    const first = gate.querySelector('input'); if (first) first.focus();
  }
  const back_ = () => { manual = false; locked = false; gate.style.display = 'none'; };
  const say = (t, good) => {
    const m = gate.querySelector('.msg'); if (!m) return;
    m.textContent = t; m.classList.toggle('ok', !!good); m.classList.remove('shake');
    if (t && !good) { void m.offsetWidth; m.classList.add('shake'); }
  };
  const val = f => { const i = gate.querySelector('[data-f=' + f + ']'); return i ? i.value.trim() : ''; };
  async function resend() {
    try { await api('resend', { type: 'signup', email }); say('New code sent. Check spam too.', true); } catch (e) { say(e.message); }
  }
  async function submit() {
    const btn = gate.querySelector('.btn'); if (btn.disabled) return;
    if (gate.querySelector('[data-f=email]')) email = val('email').toLowerCase();
    const pass = (gate.querySelector('[data-f=password]') || {}).value || '', code = val('code').replace(/\s/g, '');
    if (gate.querySelector('[data-f=email]') && !/^\S+@\S+\.\S+$/.test(email)) return say('Enter a real email address.');
    if ((view === 'signup' || view === 'reset') && pass.length < 8) return say('Use at least 8 characters for the password.');
    if (gate.querySelector('[data-f=code]') && !/^\d{6,10}$/.test(code)) return say('Enter the number from the email.');
    btn.disabled = true; btn.classList.add('busy'); say('');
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
    finally { btn.disabled = false; btn.classList.remove('busy'); }
  }

  function enter(s) {
    keep(s); locked = false; manual = false; gate.style.display = 'none';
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
    keep(null); locked = true; manual = false; window.VK_KEY = ''; gate.style.display = ''; draw('login');
    if (token) api('logout?scope=local', null, 'POST', token).catch(() => {});
  };

  // Bring the screen back on purpose. It stays on top until the person logs in again or goes back.
  function show(v) {
    manual = !!session; locked = true; gate.style.display = '';
    const f = document.getElementById('find'); if (f) f.classList.remove('show');
    draw(v || 'login', session ? 'You are signed in as ' + session.user.email + '.' : '');
    if (session) { const m = gate.querySelector('.msg'); if (m) m.classList.add('ok'); }
  }
  window.VKAuth = {
    show,
    email: () => session && session.user && (!locked || manual) ? String(session.user.email || '').toLowerCase() : '',
    token: () => session ? session.access_token : '',
    id: () => session && session.user ? session.user.id : '',
    sb: { url: URL_, key: KEY },        // public values only, used by the community page
    refresh: () => refresh()
  };
  // Type gate (or login, password, signin) in the search box, then Enter
  document.addEventListener('keydown', e => {
    if (e.target.id !== 'findQ' || e.key !== 'Enter') return;
    if (!/^\s*(gate|login|log in|password|signin|sign in)\s*$/i.test(e.target.value)) return;
    e.stopPropagation(); e.preventDefault(); e.target.value = '';
    show('login');
  }, true);

  if (session && session.refresh_token && session.user) { enter(session); refresh(); }
  else draw('signup');
  setInterval(() => { if (!locked) refresh(); }, 45 * 60 * 1000);
})();
