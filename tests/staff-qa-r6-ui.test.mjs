// node --test tests/staff-qa-r6-ui.test.mjs — QA round 6 (Dec 6), browser side.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const PRO = read('assets/dfa-admin-pro.js'), ADM = read('assets/dfa-admin.js'), HTML = read('admin.html');
const fn = (s, name) => { const i = s.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = s.indexOf('{', i); for (let k = j; k < s.length; k++) { if (s[k] === '{') d++; else if (s[k] === '}' && --d === 0) return s.slice(i, k + 1); } };

// 1/2: the resend outcome stays on the row; success text only after r.data.ok; the toast is not shown on failure
assert.match(PRO, /if\(!\(r\.data&&r\.data\.ok\)\)\{var w=r\.data&&r\.data\.retry_after,msg=err\(r,'Could not send a new invite\.'\)/);
assert.match(PRO, /rm\.textContent=msg;rm\.classList\.add\('adm-err'\)\}else alert\(msg\);return\}/, 'a refused/failed resend returns before any success text');
assert.match(PRO, /data-rmsg role="status" aria-live="polite">'\+\(a\.resend_in>0\?'You can send a new invite in '/, 'row status is announced');
assert.match(PRO, /data-isent>Last invite sent '\+E\(tm\(a\.invite_sent_at\)\)\+' PKT/, 'last send time is shown in PKT');
{ const i = PRO.indexOf("B.querySelectorAll('[data-ac=resend]')"), h = PRO.slice(i, PRO.indexOf('wireAcct(B,L,accountsTab)', i));
  assert.ok(i > 0 && h.length > 200); assert.doesNotMatch(h, /'Invite sent/, 'the resend path never says the first-invite "Invite sent" text');
  assert.ok(h.indexOf("toast('New invite sent") > h.indexOf('if(!(r.data&&r.data.ok))'), 'success toast only after the ok check'); }
// the first-invite "Invite sent" toast is only reached after r.data.ok (server: only after the mailer returned "sent")
assert.match(PRO, /if\(!\(r\.data&&r\.data\.ok\)\)\{m\.textContent=err\(r,'Could not send the invite\.'\);m\.classList\.add\('adm-err'\);return\}\n\s*g\.close\(\);toast\(r\.data\.warning\|\|\(k==='none'\?'Invite sent\./);
const tm = new Function('return ' + fn(PRO, 'tm'))();
assert.equal(tm('2026-12-06T16:59:46Z'), '21:59');
assert.equal(tm(''), '');

// 3: a pending card's Payment (activation) form is admin-only: activation is admin-only on the server
assert.match(ADM, /\(\(!MONEY&&!pend\)\|\|\(pend&&ROLE!=='admin'\)\?'':sec\(pend\?'Payment':'Fees and payments'/);

// 4: no "Show hidden email/phone" button without See contact details
const rm = fn(PRO, 'rmask');
for (const [perm, btn] of [[false, false], [true, true]]) {
  const f = new Function('can', 'E', 'return ' + rm)(() => perm, (x) => String(x));
  const h = f('a***@x.com', 'email', 7);
  assert.equal(/<button/.test(h), btn, 'see_contacts=' + perm);
  assert.equal(/Show hidden/.test(h), btn);
  assert.ok(h.includes('a***@x.com'), 'the masked value is still shown');
}

// 5: More actions only lists usable items, and is not rendered when empty
assert.match(PRO, /var items=\[\];if\(ADMIN\|\|can\('view_activity'\)\)items\.push\(\['history','Activity history','hist2'\]\);/);
assert.match(PRO, /if\(act&&x\.balance_due>0&&\(ADMIN\|\|\(can\('reminders'\)&&money\(\)\)\)\)items\.push\(/);
assert.match(PRO, /if\(!items\.length\)\{if\(foot\)foot\.remove\(\);return\}/, 'no empty More menu');

// 6: permissions re-checked on focus/visibility and every 3 minutes; any change re-renders
assert.match(ADM, /window\.addEventListener\('focus',function\(\)\{permCheck\(\)\}\)/);
assert.match(ADM, /document\.addEventListener\('visibilitychange',function\(\)\{if\(!document\.hidden\)permCheck\(\)\}\)/);
assert.match(ADM, /setInterval\(function\(\)\{permCheck\(true\)\},3\*60e3\)/);
assert.match(ADM, /PSIG=permSig\(ROLE,PERMS\);permWatch\(\);/);
assert.match(ADM, /if\(permSig\(p\.role,pm\)!==PSIG\)\{toast\('An admin changed your access\. Updating this page…'\);await init\(\)\}/);
assert.match(ADM, /ROLE=p\.role;MONEY=true;var PERMS=null;/, 'MONEY is reset on re-init');
const permSig = new Function('return ' + fn(ADM, 'permSig'))();
const T = { user_id: 'u', view_students: true, batches: true, see_contacts: false, updated_at: 'x' };
assert.equal(permSig('staff', T), permSig('staff', { ...T, updated_at: 'y' }), 'timestamps do not count');
assert.notEqual(permSig('staff', T), permSig('staff', { ...T, see_contacts: true }));
assert.notEqual(permSig('staff', T), permSig('staff', { ...T, disabled: true }));
assert.notEqual(permSig('staff', T), permSig('admin', null));
// 6: no "invoice" in the search hint without money access
assert.match(PRO, /placeholder="Search name, email, phone, ID, batch'\+\(money\(\)\?', invoice':''\)\+'"/);
assert.match(ADM, /placeholder="Search name, email, ID, batch'\+\(MONEY\?', invoice':''\)\+'"/);

assert.ok(HTML.includes('dfa-admin-pro.js?v=15') && HTML.includes('dfa-admin.js?v=61'), 'cache-bust bumped');
console.log('staff-qa-r6-ui.test.mjs: OK');
