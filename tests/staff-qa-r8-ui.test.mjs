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
assert.match(dlgSrc, /if\(fail\)\{if\(g\.open\)note\(fail,true\);else toast\(fail\);return\}/, 'a failed save is never silent, even if the box is already gone');
assert.match(dlgSrc, /!permsMatch\(perms,dis,r\.data\)\?'The saved permissions do not match/, 'success still requires the stored flags to match');
assert.match(ADM, /if\(o\.dataset&&o\.dataset\.saving==='1'\)return/, 'a permission re-init does not close a dialog that is mid-save');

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

assert.ok(HTML.includes('dfa-admin-pro.js?v=17') && HTML.includes('dfa-admin.js?v=62') && HTML.includes('dfa-admin-pro.css?v=8'), 'cache-bust bumped');
console.log('staff-qa-r8-ui.test.mjs: OK');
