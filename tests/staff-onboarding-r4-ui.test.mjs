/** R4 browser side, run for real: the staff invite landing on account.html (token exchange, "Set your password", strong-password rule, hand-off to admin.html),
 *  the null-guarded Add-student button (and an audit lock for every other direct querySelector(...).on… binding), the preset picker's loading state,
 *  and cache versions. Runs the real assets/dfa-account.js in a sandbox with a fake page; no network. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => readFileSync(path.join(root, p), 'utf8');
const acc = rd('assets/dfa-account.js'), adm = rd('assets/dfa-admin.js'), pro = rd('assets/dfa-admin-pro.js');
const eq = (a, b, m) => assert.equal(JSON.stringify(a), JSON.stringify(b), m);
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };

function page(search, o = {}) {
  const calls = { verify: [], update: [], gate: [], replace: [], seq: [], urlAtVerify: [], signOut: 0, exchange: 0 };
  const loc = { search, pathname: '/account.html', href: 'https://www.deutschfuralle.com/account.html' + search };
  const msgEl = { textContent: '', className: '' };
  const app = { innerHTML: '', dataset: {}, onForm: null,
    querySelector(sel) {
      const m = /<form data-f="(\w+)"/.exec(this.innerHTML);
      if (sel === 'form' && m) { const f = { dataset: { f: m[1] }, pw: { value: '' }, pw2: { value: '' }, email: { value: '' }, querySelector: () => f._btn, _btn: { disabled: false, dataset: {}, textContent: 'Save' }, onsubmit: null }; app.form = f; return f; }
      if (sel === '.ac-msg' && this.innerHTML.includes('ac-msg')) return msgEl;
      return null;
    },
    querySelectorAll() { return []; } };
  const session = o.noSession ? null : { user: { id: 'u1', email: 'new.staff@example.com', user_metadata: { full_name: 'Sara Khan' } } };
  let have = o.preSession ? session : null;
  const sb = { auth: {
    verifyOtp: async (a) => { calls.seq.push('verify'); calls.urlAtVerify.push(loc.search); calls.verify.push(a); if (o.verifyError) return { data: {}, error: { message: 'Token has expired or is invalid' } }; have = session; return { data: { session, user: session.user }, error: null }; },
    exchangeCodeForSession: async () => { calls.exchange++; return { data: {}, error: { message: 'PKCE code verifier not found' } }; },
    getSession: async () => ({ data: { session: have } }),
    updateUser: async (a) => { calls.update.push(a); return o.updateError ? { data: {}, error: { message: o.updateError } } : { data: { user: session.user }, error: null }; },
    onAuthStateChange() {}, signOut: async () => { calls.signOut++; have = null; } } };
  const DFA = { sb, esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    FEATURES: { turnstile: false, google: false }, SITE: 'https://www.deutschfuralle.com', eyes() {}, turnstile: async () => null, remember: () => true, regionName: (x) => x,
    pwCheck: (pw, em) => pw.length < 10 ? 'Use at least 10 characters.' : !/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/\d/.test(pw) ? 'Use capital and small letters and a number.' : em && pw.toLowerCase().includes(em.split('@')[0].toLowerCase()) ? 'Do not use your email name in the password.' : null,
    profile: async () => ({ role: o.role || 'staff', full_name: 'Sara Khan' }), gate: async (s) => { calls.gate.push(!!s); return o.gateResult === undefined ? true : o.gateResult; }, devId: () => 'd1' };
  const ctx = { document: { getElementById: () => app, querySelector: () => null }, location: loc, history: { replaceState: (a, b, url) => { calls.seq.push('replace'); calls.replace.push(url); loc.search = url.includes('?') ? '?' + url.split('?')[1] : ''; } },
    URLSearchParams, setTimeout: (fn) => setImmediate(fn), clearTimeout() {}, Promise, DFA, fetch: async () => ({}), localStorage: { getItem() {}, setItem() {} }, sessionStorage: { removeItem() {} }, console };
  vm.createContext(ctx); vm.runInContext(acc, ctx);
  return { app, calls, loc, msgEl };
}
const submit = async (t, pw, pw2 = pw) => { const f = t.app.form; f.pw.value = pw; f.pw2.value = pw2; await f.onsubmit({ preventDefault() {} }); await flush(); };

// ---- 1. invite landing: any browser (token_hash + verifyOtp, no PKCE), clean address bar, "Set your password"
{ const t = page('?mode=invite&token_hash=HASH123&type=invite'); await flush();
  eq(t.calls.verify, [{ token_hash: 'HASH123', type: 'invite' }], 'the token is exchanged with verifyOtp');
  assert.equal(t.calls.exchange, 0, 'no PKCE code exchange: works in a browser that never asked for anything');
  eq(t.calls.replace, ['/account.html?mode=invite'], 'the token is removed from the address bar at once');
  eq(t.calls.seq, ['replace', 'verify'], 'B23: history.replaceState runs BEFORE verifyOtp');
  eq(t.calls.urlAtVerify, ['?mode=invite'], 'B23: when verifyOtp runs the address bar no longer holds the token (it is only in memory)');
  assert.ok(t.app.innerHTML.includes('Set your password') && t.app.innerHTML.includes('Welcome, Sara.') && t.app.innerHTML.includes('data-f="invite"'), 'lands on Set your password, greets by first name');
  assert.ok(!t.app.innerHTML.includes('Welcome back') && !t.app.innerHTML.includes('Log in</button>'), 'not the plain log in form');
  assert.ok(/name="pw"[^>]*data-strength/.test(t.app.innerHTML) && /name="pw2"/.test(t.app.innerHTML) && !t.app.innerHTML.includes('new.staff@example.com'), 'two password boxes with the strength hint'); }
// reload after the token was used: the session is still there, so the form is shown again (and no second verify)
{ const t = page('?mode=invite', { preSession: true }); await flush(); assert.equal(t.calls.verify.length, 0); assert.ok(t.app.innerHTML.includes('Set your password')); }
// ---- 2. expired / used link, or no session: the log in form with a plain, helpful message (no token left in the URL)
{ const t = page('?mode=invite&token_hash=OLD&type=invite', { verifyError: true }); await flush();
  assert.ok(t.app.innerHTML.includes('Welcome back'), 'falls back to the log in form'); assert.match(t.msgEl.textContent, /expired or was already used/); assert.match(t.msgEl.textContent, /Forgot your password/); eq(t.calls.replace, ['/account.html?mode=invite']); }
{ const t = page('?mode=invite'); await flush(); assert.ok(t.app.innerHTML.includes('Welcome back')); assert.match(t.msgEl.textContent, /expired or was already used/); assert.equal(t.calls.verify.length, 0); }
// ---- 3. strong-password rule and match check run before anything is saved
{ const t = page('?mode=invite&token_hash=H&type=invite'); await flush();
  await submit(t, 'short'); assert.equal(t.msgEl.textContent, 'Use at least 10 characters.'); assert.equal(t.calls.update.length, 0);
  await submit(t, 'alllowercase12'); assert.match(t.msgEl.textContent, /capital and small letters and a number/); assert.equal(t.calls.update.length, 0);
  await submit(t, 'New.staff-9999'); assert.match(t.msgEl.textContent, /email name/); assert.equal(t.calls.update.length, 0, 'password may not contain the email name');
  await submit(t, 'Strong-Pass-2026', 'Strong-Pass-2027'); assert.equal(t.msgEl.textContent, 'The two passwords do not match.'); assert.equal(t.calls.update.length, 0); }
// ---- 4. a leaked/weak password is refused with a plain message; the person stays on the step
{ const t = page('?mode=invite&token_hash=H&type=invite', { updateError: 'Password is known to be weak and easy to guess (pwned)' }); await flush();
  await submit(t, 'Strong-Pass-2026'); assert.match(t.msgEl.textContent, /data leak or is too weak/); assert.equal(t.loc.href.endsWith('admin.html'), false); assert.equal(t.app.form._btn.disabled, false, 'button usable again'); }
// ---- 5. success: password saved, device check runs, clear message, then admin.html
{ const t = page('?mode=invite&token_hash=H&type=invite'); await flush();
  await submit(t, 'Strong-Pass-2026');
  eq(t.calls.update, [{ password: 'Strong-Pass-2026' }], 'only the password is sent');
  eq(t.calls.gate, [true], 'the usual device check still runs');
  assert.equal(t.loc.href, 'admin.html', 'staff go to the admin portal');
  assert.match(t.msgEl.textContent, /password is saved/i, 'clear success message'); }
// device check refused (code not entered): we stay put
{ const t = page('?mode=invite&token_hash=H&type=invite', { gateResult: false }); await flush(); await submit(t, 'Strong-Pass-2026'); assert.equal(t.loc.href.endsWith('admin.html'), false); }
// other modes are untouched: no mode -> log in; reset keeps its own view
{ const t = page(''); await flush(); assert.ok(t.app.innerHTML.includes('Welcome back')); assert.equal(t.calls.verify.length, 0); }
{ const t = page('?mode=reset', { preSession: true }); await flush(); assert.ok(t.app.innerHTML.includes('Choose a new password')); }
// source guards: nothing in the invite path depends on PKCE or puts a token anywhere
assert.ok(/verifyOtp\(\{token_hash:th,type:'invite'\}\)/.test(acc) && !/exchangeCodeForSession/.test(acc) && !/recovery'\?'recovery'/.test(acc));
assert.ok(acc.indexOf("history.replaceState(null,'',location.pathname+'?mode=invite')") < acc.indexOf('sb.auth.verifyOtp({token_hash:th'), 'source order: replaceState before verifyOtp');
assert.ok(/history\.replaceState\(null,'',location\.pathname\+'\?mode=invite'\)/.test(acc));
assert.ok(rd('account.html').includes('dfa-account.js?v=45'), 'account.js cache-bust bumped');

// ---- 6. Add student button: only drawn with add_students, and its binding is null-guarded
assert.ok(/can\('add_students'\)\?'<button type="button" class="btn outline sm" id="enadd"/.test(pro), 'the button is drawn only with add_students');
assert.ok(/var enAdd=B\.querySelector\('#enadd'\);[^\n]*if\(enAdd\)enAdd\.onclick=function\(\)\{/.test(adm) && !/B\.querySelector\('#enadd'\)\.onclick/.test(adm), '#enadd binding is guarded');
{ // run the real draw code path for the guard: a box without #enadd must not throw
  const guard = /var enAdd=B\.querySelector\('#enadd'\);[^\n]*if\(enAdd\)enAdd\.onclick=function\(\)\{/.exec(adm)[0];
  const B = { querySelector: () => null }; assert.doesNotThrow(() => vm.runInNewContext('(function(B){' + guard.replace(/function\(\)\{$/, 'function(){}') + '})', {})(B)); }
// audit lock: every OTHER direct `querySelector('…').on…=` / `.addEventListener` binding in the admin scripts targets markup that is always drawn in the same function.
// A new unguarded binding fails here: guard it (if(el)el.onclick=…) or add it below after checking the element is always there.
const direct = (s) => [...s.matchAll(/querySelector\('([^']+)'\)\.(on[a-z]+\s*=|on[a-z]+\(\)|addEventListener)/g)].map((m) => m[1]).sort();
const ALWAYS = {
  adm: ['#enf', '[data-pn]', '[data-prefill]', '[data-wap]', 'form'].sort(),   // #enf: non-PRO list only; the rest sit in dialogs built a line earlier
  pro: ['#ack', '#acf', '#act', '#acq', '[data-print]', '[name=sd]', '[data-allp]', '#elp', '#elk', '#ell', '#dqrun', '#rvf', '[name=sd]'].sort(),
};
const dedupe = (a) => [...new Set(a)];
assert.deepEqual(dedupe(direct(adm)), dedupe(ALWAYS.adm), 'dfa-admin.js: unexpected unguarded querySelector(...).on… binding');
assert.deepEqual(dedupe(direct(pro)), dedupe(ALWAYS.pro), 'dfa-admin-pro.js: unexpected unguarded querySelector(...).on… binding');
assert.ok(!direct(adm).concat(direct(pro)).some((s) => /enadd|data-p=export|data-p=|add|export/.test(s)), 'no permission-gated button is bound without a guard');

// ---- 7. Add-staff preset picker: disabled with a loading line until the server presets arrive; never "nothing" while loading
{ const dlg = pro.slice(pro.indexOf('function staffInviteDlg'), pro.indexOf('function staffPermsDlg'));
  assert.ok(/<select name="preset"'\+T\('presetPick'\)\+' disabled aria-busy="true">/.test(dlg), 'picker starts disabled');
  assert.ok(/data-pdesc aria-live="polite">Loading the presets\\u2026</.test(dlg), 'description starts as a loading line');
  assert.ok(/getPresets\(\)\.then\(function\(x\)\{P=x;f\.preset\.disabled=false;f\.preset\.removeAttribute\('aria-busy'\)/.test(dlg), 'picker is enabled only after the presets answer (or failed)');
  assert.ok(!/Everything stays off until you switch on their permissions\.<\/p>/.test(dlg), 'the static "everything off" line is gone from the markup');
  assert.ok(/presets could not be loaded/.test(dlg), 'a failed load still explains itself and keeps None usable'); }
// ---- 8. cache versions
const html = rd('admin.html');
assert.ok(html.includes('dfa-admin-pro.css?v=10') && html.includes('dfa-admin-pro.js?v=22') && html.includes('dfa-admin.js?v=65') && html.includes('dfa-auth.js?v=47'));

// ---- 9. a link can only ever be exchanged as an invite (the page ignores a type in the URL)
{ const t = page('?mode=invite&token_hash=HASH456&type=recovery'); await flush();
  eq(t.calls.verify, [{ token_hash: 'HASH456', type: 'invite' }], 'the type always comes from the page, not the URL');
  eq(t.calls.seq, ['replace', 'verify'], 'replaceState first here too'); }

// ---- 10. Accounts: Resend invite is shown only on pending invites, confirms, and never receives a link back
{ const acc = pro.slice(pro.indexOf('async function accountsTab'), pro.indexOf('function staffInviteDlg'));
  assert.ok(/a\.pending_invite\?' <span class="adm-tag"'\+T\('invitePending'\)\+'>Invite pending<\/span>'/.test(acc), 'Invite pending tag');
  assert.ok(/a\.pending_invite\?'<button type="button" class="btn outline sm" data-ac="resend"'\+T\('inviteResend'\)\+'>Resend invite<\/button><small class="adm-mut adm-blk" data-rmsg/.test(acc), 'Resend invite button is gated on pending_invite');
  assert.ok(/inv\('pro_staff_invite_resend',\{user_id:u\}\)/.test(acc));
  assert.ok(/confirm\('Send a new invite email to '\+\(a\.full_name\|\|a\.username\|\|'this person'\)\+'\?\\n\\nThe previous link will stop working\.'\)/.test(acc));
  assert.ok(/toast\('New invite sent\. The earlier link no longer works\.'\)/.test(acc)); // R6: clearer success text, shown only after ok
  assert.ok(!/token_hash|hashed_token|action_link/.test(acc), 'the Accounts UI never touches the link'); }
{ const fn = rd('supabase/functions/admission/pro.ts');
  const inv = fn.slice(fn.indexOf('a === "pro_staff_invite"'), fn.indexOf('a === "pro_staff_invite_resend"'));
  assert.ok(/This email already has an invite\. Use Resend invite on their row in the list below\./.test(inv));
  const rs = fn.slice(fn.indexOf('a === "pro_staff_invite_resend"'), fn.indexOf('a === "pro_staff_perms"'));
  const okLine = rs.split('\n').filter((l) => /return json\(\{ ok: true/.test(l)).join('\n'); // R6: ok also carries sent_at (a time), never a link
  assert.ok(/return json\(\{ ok: true, resent: true, sent_at: at, previous_invite_replaced: true \}\)/.test(okLine) && !/tokenHash|hashed_token|link|token/i.test(okLine), 'resend response has no link'); }

console.log('staff-onboarding-r4-ui: all checks passed');
