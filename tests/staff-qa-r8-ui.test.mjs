// node --test tests/staff-qa-r8-ui.test.mjs — R8: Cancel/Esc during Save stay blocked; Files row shows safe job errors.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const PRO = read('assets/dfa-admin-pro.js'), ADM = read('assets/dfa-admin.js'), HTML = read('admin.html');
const fn = (s, name) => { const i = s.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = s.indexOf('{', i); for (let k = j; k < s.length; k++) { if (s[k] === '{') d++; else if (s[k] === '}' && --d === 0) return s.slice(i, k + 1); } };
const dlgSrc = fn(PRO, 'staffPermsDlg');

// 1) while Save is running: Cancel is disabled, Esc/cancel is prevented, the box stays open until the request ends
assert.match(dlgSrc, /g\.addEventListener\('cancel',function\(ev\)\{if\(busy\)ev\.preventDefault\(\)\}\)/);
assert.match(dlgSrc, /if\(ev\.submitter&&ev\.submitter\.value==='cancel'\)\{if\(busy\)ev\.preventDefault\(\);return\}/);
assert.match(dlgSrc, /if\(cancel\)\{cancel\.disabled=!!busy;cancel\.setAttribute\('aria-busy',busy\?'true':'false'\)\}g\.dataset\.saving=busy\?'1':''\}/);
assert.match(dlgSrc, /note\('Saving…'\)/);
assert.match(dlgSrc, /try\{r=await withTimeout\(inv\('pro_staff_perms'/);
assert.match(dlgSrc, /finally\{busy=0;sync\(\)\}/, 'busy is always cleared, even when invoke throws or times out');
assert.match(dlgSrc, /if\(!r\)\{note\('Checking…'\);stored=await readStoredPerms\(a\.id\)\}/, 'a throw or timeout re-reads the stored flags once');
assert.match(dlgSrc, /if\(!out\.ok\)\{var fail=out\.server\?err\(r,'Could not save the permissions\.'\)\+' Nothing was changed\.'\:out\.msg;if\(g\.open\)note\(fail,true\);else toast\(fail\);return\}/, 'a failed save is never silent, even if the box is already gone');
assert.match(PRO, /var PERM_SAVE_MS=25000/);
assert.match(PRO, /The saved permissions do not match what you picked/, 'success still requires the stored flags to match');
assert.match(ADM, /if\(o\.dataset&&o\.dataset\.saving==='1'\)return/, 'a permission re-init does not close a dialog that is mid-save');


const CSS = read('assets/dfa-admin-pro.css');
assert.match(CSS, /#adm-app \.btn:disabled,\.adm-dlg \.btn:disabled,#adm-app button:disabled,\.adm-dlg button:disabled\{opacity:\.45;cursor:not-allowed\}/);
assert.match(CSS, /#adm-app \.btn:disabled:hover,\.adm-dlg \.btn:disabled:hover\{transform:none;box-shadow:none\}/);

// 1b) B30-1: withTimeout + truthful outcome after a throw or a 25s timeout (the server may still have saved)
assert.equal(fn(PRO, 'withTimeout').includes('code:\'timeout\''), true);
const withTimeout = new Function('return ' + fn(PRO, 'withTimeout'))();
assert.equal(await withTimeout(Promise.resolve(7), 200), 7);
await assert.rejects(() => withTimeout(Promise.reject(new Error('boom')), 200), (e) => e.message === 'boom');
const late = new Promise((res) => setTimeout(() => res('late'), 80));
await assert.rejects(() => withTimeout(late, 20), (e) => e && e.code === 'timeout');
assert.equal(await late, 'late', 'the underlying request is not cancelled; a late save can still land');

const PERM_UI = [['view_students'], ['reminders'], ['record_payments'], ['discounts_refunds']];
const permsMatch = new Function('PERM_UI', 'return ' + fn(PRO, 'permsMatch'))(PERM_UI);
const permsSaveOutcome = new Function('PERM_UI', 'permsMatch', 'return ' + fn(PRO, 'permsSaveOutcome'))(PERM_UI, permsMatch);
const teacher = { view_students: true, reminders: true, record_payments: false, discounts_refunds: false };
const allOff = { view_students: false, reminders: false, record_payments: false, discounts_refunds: false };
const before = { perms: allOff, disabled: false };
assert.equal(permsSaveOutcome(teacher, false, before, { data: { ok: true, perms: teacher, disabled: false } }, null).ok, true);
assert.equal(permsSaveOutcome(teacher, false, before, { data: { ok: true, perms: allOff, disabled: false } }, null).msg, 'The saved permissions do not match what you picked. Close this, reload the list and check again.');
assert.equal(permsSaveOutcome(teacher, false, before, { data: { ok: false, error: 'no' } }, null).server, true);
// throw / timeout, no response: late success when the stored flags now match what was picked
const lateOk = permsSaveOutcome(teacher, false, before, null, { perms: teacher, disabled: false });
assert.equal(lateOk.ok, true);
assert.equal(lateOk.late, true);
// stored flags still match the ones we started with
assert.equal(permsSaveOutcome(teacher, false, before, null, { perms: allOff, disabled: false }).msg, 'Could not save the permissions. Nothing was changed.');
// could not re-read, or a third state
assert.equal(permsSaveOutcome(teacher, false, before, null, null).msg, 'Could not confirm the save. Please reopen and check.');
assert.equal(permsSaveOutcome(teacher, false, before, null, { perms: { view_students: true, reminders: false, record_payments: false, discounts_refunds: false }, disabled: false }).msg, 'Could not confirm the save. Please reopen and check.');

// 2) Files row: escaped, truncated, skip a duplicate of docs_error, load via pro_doc_jobs
const jobFn = fn(ADM, 'jobErrHtml');
assert.match(ADM, /DFA\.invoke\('admission',\{action:'pro_doc_jobs',ids:rows\.map\(function\(x\)\{return x\.id\}\)\}/);
assert.match(ADM, /\+jobErrHtml\(x\.jobs,x\.docs_error\)/);
assert.match(ADM, /await attachJobErrors\(r\.data\)/);
assert.match(ADM, /await attachJobErrors\(\[x\]\)/, 'a single-card refresh also loads job errors');
assert.match(ADM, /pend&&!L.length&&!x.docs_error&&!\(\(x.jobs\|\|\[\]\)\.some\(function\(j\)\{return j&&j.last_error\}\)\)/, 'a pending card with a failed job still shows Documents');
const E = (t) => String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const jobErrHtml = new Function('E', 'return ' + jobFn)(E);
const html = jobErrHtml([
  { kind: 'admission', label: 'Admission form', last_error: 'Could not create the document <script>' },
  { kind: 'welcome', label: 'Welcome email', last_error: 'Failed (an admin can see the details)' },
  { kind: 'x', label: 'File job', last_error: 'x'.repeat(200) },
], 'Failed (an admin can see the details)');
assert.match(html, /data-jerr="admission"/);
assert.match(html, /Admission form: Could not create the document &lt;script&gt;/);
assert.doesNotMatch(html, /<script>/);
assert.doesNotMatch(html, /Welcome email/, 'the same sentence as docs_error is not repeated');
assert.ok(html.includes('data-jerr="x"') && html.includes('x'.repeat(180)) && !html.includes('x'.repeat(181)));
assert.equal(jobErrHtml([], 'anything'), '');
assert.equal(jobErrHtml([{ kind: 'a', last_error: '' }], ''), '');

assert.ok(HTML.includes('dfa-admin-pro.js?v=18') && HTML.includes('dfa-admin.js?v=62') && HTML.includes('dfa-admin-pro.css?v=9'), 'cache-bust bumped');
console.log('staff-qa-r8-ui.test.mjs: OK');
