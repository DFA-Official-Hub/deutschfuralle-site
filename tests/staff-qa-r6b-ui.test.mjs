// node --test tests/staff-qa-r6b-ui.test.mjs — Head of Tech round 21 client fixes on #28.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const PRO = read('assets/dfa-admin-pro.js'), ADM = read('assets/dfa-admin.js'), HTML = read('admin.html');
const fn = (s, name) => { const i = s.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = s.indexOf('{', i); for (let k = j; k < s.length; k++) { if (s[k] === '{') d++; else if (s[k] === '}' && --d === 0) return s.slice(i, k + 1); } };
const fakeTarget = () => { const L = []; return { L, addEventListener: (t, f) => L.push([t, f]), removeEventListener: (t, f) => { const i = L.findIndex((x) => x[0] === t && x[1] === f); if (i >= 0) L.splice(i, 1); } }; };

// (1) init() first closes and removes every open admin dialog
assert.match(ADM, /async function init\(\)\{closeDialogs\(\);var p=await DFA\.profile\(\);/, 'closeDialogs is the first thing init does');
{ const log = []; const dl = (id, bad, saving) => ({ dataset: saving ? { saving: '1' } : {}, close() { log.push('close' + id); if (bad) throw new Error('not open'); }, remove() { log.push('remove' + id); } });
  const document = { querySelectorAll: (sel) => { assert.equal(sel, 'dialog.adm-dlg'); return [dl(1), dl(2, true), dl(3, false, true)]; } };
  new Function('document', fn(ADM, 'closeDialogs') + ';closeDialogs()')(document);
  assert.deepEqual(log, ['close1', 'remove1', 'close2', 'remove2'], 'every dialog is closed and removed, even one that throws on close; a mid-save dialog is left alone'); }

// (2) window/document listeners in init (admin.js) and in ADMPRO (pro.js) are registered once per key
{ const on1 = new Function('window', fn(ADM, 'on1') + ';return on1')({});
  const w = fakeTarget(); for (let i = 0; i < 3; i++) { on1('hash', w, 'hashchange', () => i); on1('slash', w, 'keydown', () => i); }
  assert.equal(w.L.filter((x) => x[0] === 'hashchange').length, 1); assert.equal(w.L.filter((x) => x[0] === 'keydown').length, 1);
  assert.equal(w.L.find((x) => x[0] === 'hashchange')[1](), 2, 'the newest handler (current state) wins'); }
assert.match(ADM, /on1\('hash',window,'hashchange',function\(\)\{var t=fromHash\(\);/);
assert.match(ADM, /on1\('slash',document,'keydown',function\(ev\)\{if\(ev\.key!=='\/'/);
assert.match(ADM, /on1\('resize',window,'resize',tf\)/);
assert.doesNotMatch(ADM, /[^.\w]addEventListener\('hashchange'/, 'no bare hashchange listener left');
{ const init = ADM.slice(ADM.indexOf('async function init()'), ADM.indexOf('\nfunction qf', ADM.indexOf('async function init()'))); assert.doesNotMatch(init, /(^|[^.\w])(document\.|window\.)?addEventListener\('(keydown|hashchange|resize|click|focus)'/, 'init adds no raw window/document listeners'); assert.ok(init.length > 2000); }
{ const document = fakeTarget(); const docOn = new Function('document', 'window', fn(PRO, 'docOn') + ';return docOn')(document, {});
  for (let i = 0; i < 3; i++) { docOn('p1', 'click', () => i); docOn('p4', 'keydown', () => i); }
  assert.equal(document.L.length, 2, 'three re-inits still leave one click + one keydown'); }
{ const body = PRO.slice(PRO.indexOf('window.ADMPRO=function(A){'));
  assert.doesNotMatch(body, /(^|\n)document\.addEventListener\(/, 'ADMPRO registers no raw document listeners');
  assert.equal((body.match(/\ndocOn\('p\d','(click|keydown)',/g) || []).length, 5, 'the 5 document listeners go through docOn'); }

// (3) pending card, non-admin: course as plain text, no start-date picker (both are activation, which is admin-only)
assert.match(ADM, /var PA=pend&&ROLE==='admin';\n\s*var crs=pend&&!PA\?'<span class="adm-nw">'\+E\(/);
assert.match(ADM, /var acc=pend&&!PA\?'':pend\?'<label class="adm-mut adm-nw">Start <input type="date" data-s/);
assert.ok(HTML.includes('dfa-admin-pro.js?v=18') && HTML.includes('dfa-admin.js?v=62'), 'cache-bust bumped');
console.log('staff-qa-r6b-ui.test.mjs: OK');
