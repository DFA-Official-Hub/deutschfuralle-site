// node --test tests/staff-qa-r7-ui.test.mjs — QA recheck follow-ups (Dec 6, 22:53 PKT): preset + Save race, Delete TEST login name, red refused-resend text.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const PRO = read('assets/dfa-admin-pro.js'), CSS = read('assets/dfa-admin-pro.css'), HTML = read('admin.html');
const fn = (s, name) => { const i = s.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = s.indexOf('{', i); for (let k = j; k < s.length; k++) { if (s[k] === '{') d++; else if (s[k] === '}' && --d === 0) return s.slice(i, k + 1); } };
const dlgSrc = fn(PRO, 'staffPermsDlg');

// 1) the race: presets are fetched when the dialog opens; preset buttons and Save wait for them
assert.match(dlgSrc, /pres\.forEach\(function\(b\)\{b\.disabled=true;b\.setAttribute\('aria-busy','true'\)\}\);pend\+\+;sync\(\);/);
assert.match(dlgSrc, /var PP=getPresets\(\);PP\.then\(function\(P\)\{pend--;sync\(\);/);
assert.match(dlgSrc, /function sync\(\)\{ok\.disabled=!!\(busy\|\|pend\);/, 'Save is disabled while presets load / apply or a save runs');
assert.match(dlgSrc, /pend\+\+;sync\(\);note\('Applying the '\+PL\[n\]\+' preset…'\);var P=await PP;/, 'a preset click blocks Save until the boxes are ticked');
assert.match(dlgSrc, /if\(!g\.open\)return;/, 'a late preset never lands on a closed dialog');
assert.match(dlgSrc, /ev\.preventDefault\(\);if\(busy\|\|pend\)return;busy=1;sync\(\);/, 'no double submit, no save while a preset is pending');
// the old pattern (await the network inside the click, Save always enabled) is gone
assert.doesNotMatch(dlgSrc, /var P=await getPresets\(\);if\(!P\|\|!P\[n\]\)/);
// clear saved / failed result
assert.match(dlgSrc, /note\(err\(r,'Could not save the permissions\.'\)\+' Nothing was changed\.',true\);return\}/);
assert.match(dlgSrc, /if\(!permsMatch\(perms,dis,r\.data\)\)\{note\('The saved permissions do not match what you picked\./);
assert.match(dlgSrc, /toast\(\(same\?'Saved, nothing changed for ':'Saved for '\)\+NAME\+': '/);
assert.match(dlgSrc, /function note\(t,bad\)\{m\.textContent=t;m\.classList\.toggle\('adm-err',!!bad\)\}/);
const PERM_UI = [['a'], ['b']];
const permsMatch = new Function('PERM_UI', 'return ' + fn(PRO, 'permsMatch'))(PERM_UI);
assert.equal(permsMatch({ a: true, b: false }, false, { perms: { a: true, b: false, disabled: false }, disabled: false }), true);
assert.equal(permsMatch({ a: true, b: false }, false, { perms: { a: false, b: false }, disabled: false }), false, 'a stored all-off row is not reported as the Teacher save');
assert.equal(permsMatch({ a: true }, true, { perms: { a: true }, disabled: false }), false, 'disabled must match too');
assert.equal(permsMatch({ a: true }, false, { ok: true }), false, 'no perms back = not confirmed');

// 2) Delete TEST login confirm shows the display name and the username / email
assert.match(PRO, /var who='<b>'\+E\(a\.full_name\|\|'\(no name\)'\)\+'<\/b> <span class="adm-mut">\('\+E\(\[a\.username,a\.email\]\.filter\(Boolean\)\.join\(' · '\)\|\|'no username'\)\+'\)<\/span>';/);
assert.match(PRO, /html:'<p>The website login '\+who\+' will be deleted for good\./);
// 3) the refused-resend row text uses the error colour (adm-mut alone would win otherwise)
assert.match(CSS, /\.adm-dmsg\.adm-err,\.adm-mut\.adm-err,\[data-rmsg\]\.adm-err\{color:#a32020;font-weight:600\}/);
assert.match(PRO, /if\(rm\)\{rm\.textContent=msg;rm\.classList\.add\('adm-err'\)\}/);
assert.ok(HTML.includes('dfa-admin-pro.js?v=16') && HTML.includes('dfa-admin-pro.css?v=8') && HTML.includes('dfa-admin.js?v=61'), 'cache-bust bumped');
console.log('staff-qa-r7-ui.test.mjs: OK');
