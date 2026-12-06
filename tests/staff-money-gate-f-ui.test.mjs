// node --test tests/staff-money-gate-f-ui.test.mjs — money gate follow-ups F1–F5, browser side.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const PRO = read('assets/dfa-admin-pro.js'), ADM = read('assets/dfa-admin.js'), HTML = read('admin.html');
// F1: pause read/written in student_fee_pause, only with money access; student_meta no longer carries it
assert.doesNotMatch(PRO + ADM, /from\('student_meta'\)\.upsert\(\{[^}]*reminders_paused/, 'no pause writes to student_meta');
assert.equal((PRO.match(/sb\.from\('student_fee_pause'\)\.upsert\(\{enrollment_id:(x\.)?id,reminders_paused:/g) || []).length, 3, 'pause dialog + both resume buttons write student_fee_pause');
assert.match(PRO, /money\(\)\?sb\.from\('student_fee_pause'\)\.select\('enrollment_id,reminders_paused,reminders_paused_until,pause_reason'\)/, 'cards read the pause only with money access');
// F2: Reminders tab and pause/resume items need money access too
assert.match(ADM, /if\(t\[0\]==='rm'\)return !!\(PERMS&&PERMS\.reminders&&MONEY\);/, 'Reminders tab hidden without money');
assert.match(PRO, /if\(!can\('reminders'\)\|\|!money\(\)\)hide\.push\('\[data-p=pause\]','\[data-p=resume\]'\);/, 'pause/resume hidden without money');
// F3: payment slip buttons need money access too
assert.match(PRO, /if\(!can\('open_payment_slips'\)\|\|!money\(\)\)hide\.push\('\[data-p=proof\]','\[data-p=proof-open\]'\);/, 'slip buttons hidden without money');
// F5: no invoice number, no receipt pills, no receipt / reminder resend options without money; documents still work via has_docs
assert.match(ADM, /function hasDocs\(x\)\{return !!\(x&&\(x\.invoice_no\|\|x\.has_docs\)\)\}/);
assert.match(ADM, /var L=\[\];if\(hasDocs\(x\)&&!pend\)\{/); assert.match(ADM, /var docBtns=hasDocs\(x\)&&!pend\?/);
assert.match(ADM, /if\(!MONEY\)\{feeBody='';feeBtns=''\}\}/, 'no Invoice No. row without money');
assert.match(ADM, /\(MONEY\?'<label class="adm-ck" title="Attach every fee receipt this student has\.">/, 'resend: Fee receipt(s) only with money');
assert.match(ADM, /\(MONEY\?'<label class="adm-ck'\+\(bal\?'':' adm-dis'\)\+'" title="Add a fee reminder/, 'resend: Payment reminder only with money');
assert.ok(HTML.includes('dfa-admin-pro.js?v=16') && HTML.includes('dfa-admin.js?v=61'), 'cache-bust bumped');
console.log('staff-money-gate-f-ui.test.mjs: OK');
