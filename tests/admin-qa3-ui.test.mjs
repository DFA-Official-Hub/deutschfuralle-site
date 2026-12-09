/** QA round 3 — browser side: confirms name the student, search keeps its input, busy guard, batch activity row, attendance closes,
 *  slip check on Add installment, staff preset picker + confirm, cache versions. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => readFileSync(path.join(root, p), 'utf8');
const adm = rd('assets/dfa-admin.js'), pro = rd('assets/dfa-admin-pro.js'), css = rd('assets/dfa-admin-pro.css'), html = rd('admin.html');
const seg = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));

// 1. Name · Student ID in the three confirms
assert.ok(/'Save this '\+k\+' of '\+pk\(f\.amount\.value\)\+' for '\+\(x\.full_name\|\|x\.email\|\|'this student'\)\+' · '\+\(x\.student_id\|\|'no ID yet'\)/.test(pro), 'refund/discount confirm names the student');
assert.ok(/function whoLine\(x\)/.test(adm) && /function resendDlg\(id,cert,bal,x\)\{var who=whoLine\(x\)/.test(adm), 'Resend dialog builds Name · ID');
assert.ok(/Email to <b>'\+E\(who\)\+'<\/b> from admission@/.test(adm), 'Resend dialog body shows the student');
assert.ok(/confirm\('Email '\+it\.join\(', '\)\+' to '\+who\+' now\?'\)/.test(adm) && !/to this student now\?'\)\)return;var sb2/.test(adm), 'Email … now? confirm shows Name · ID');
assert.ok(/resendDlg\(id,b\.dataset\.cert==='1',b\.dataset\.bal==='1',rows\.find/.test(adm), 'caller passes the student row');

assert.ok(/confirm\('Email the fee reminder to '\+rowWho\(btn\)\+' now\?'\)/.test(pro) && !/fee reminder to this student now\?'\)\)return;btn/.test(pro), 'mailReminder confirm shows Name · Student ID');

// 2. search: same element across a re-render, one timer per box, no draw if text unchanged
assert.ok(/replaceChild\(oq,nq\)/.test(adm) && /setSelectionRange\(oqs,oqe\)/.test(adm), 'old search input is put back (value, focus, caret)');
assert.ok(/var oq=PRO&&keepFocus&&B\.querySelector\('#enq'\)/.test(adm), 'only search-driven draws reuse the input');
assert.ok(/clearTimeout\(q\._tm\)/.test(pro) && /q\.value\.trim\(\)===ST\.q\)return/.test(pro) && /e\.isComposing/.test(pro), 'debounce timer lives on the box, skips unchanged text and IME composition');
assert.ok(/},400\)};q\.oncompositionend/.test(pro), 'debounce is 400 ms');
assert.ok(/#adm-body\.adm-busy #enq\{pointer-events:auto\}/.test(css), 'search box stays usable while busy');

// 3. busy/disabled guard on card buttons while the list redraws
assert.ok(/B\.classList\.contains\('adm-busy'\)\|\|now<\(B\._settle\|\|0\)\|\|!card\.isConnected\|\|\(card\.dataset\.seq&&\+card\.dataset\.seq!==ENRSEQ\)/.test(adm), 'capture-phase click guard on .adm-card buttons');
assert.ok(/#adm-body\.adm-busy\{opacity:\.55;pointer-events:none/.test(css) && /B\.classList\.add\('adm-busy'\)/.test(adm) && /B\._settle=Date\.now\(\)\+400/.test(adm));

// 4. batch attendance activity row + attendance dialog closes with a toast
assert.ok(/r\.batch\?'<span class="adm-batch">'\+E\(r\.batch\.text\)/.test(pro), 'Student column shows the batch label');
assert.ok(/g\.close\(\);toast\('Attendance saved for '\+b\.code\+' on '\+d\(date\)\)\}/.test(pro) && !/pick\(date\)\};\n pick\(today\(\)\)/.test(pro), 'Save closes the dialog and toasts');

// 7. slipCheck on change in Add installment (and before saving)
{ const pay = seg(adm, 'function payDlg', 'function planDlg');
  assert.ok(/f\.pfile\.onchange=async function\(\)\{[^}]*PRO\.slipCheck\(f\.pfile\.files\[0\]\)/.test(pay), 'slipCheck runs when a slip is picked');
  assert.ok(/if\(file&&PRO\)\{var bad=await PRO\.slipCheck\(file\)/.test(pay) && pay.indexOf('PRO.slipCheck(file)') < pay.indexOf("action:'record_payment'"), 'and again before the payment is saved'); }

// 6. staff invite: preset picker, server values, confirm with name + email + preset
{ const dlg = seg(pro, 'function staffInviteDlg', 'function staffPermsDlg');
  assert.ok(/<select name="preset"/.test(dlg) && /value="none" selected/.test(dlg) && /value="teacher"/.test(dlg) && /value="front_desk"/.test(dlg), 'None/custom (default), Teacher, Front desk');
  assert.ok(/confirm\('Send this staff invite\?\\n\\nName: '\+nm\+'\\nEmail: '\+em\+'\\nStarts with: '\+PRESET_LAB\[k\]/.test(dlg), 'confirm shows name, email and preset');
  assert.ok(/inv\('pro_staff_invite',\{full_name:nm,email:em,preset:k(,branch_id:ADMIN&&f\.team&&\+f\.team\.value\|\|undefined)?\}\)/.test(dlg), 'sends the preset key only');
  assert.ok(/inv\('pro_staff_presets'\)/.test(pro) && !/'see_contacts','edit_student_info','add_students','record_payments'/.test(pro), 'preset values come from the server'); }

// cache versions
assert.ok(html.includes('dfa-admin-pro.css?v=10') && html.includes('dfa-admin-pro.js?v=22') && html.includes('dfa-admin.js?v=65') && html.includes('dfa-auth.js?v=47'));
console.log('admin-qa3-ui: all checks passed');
