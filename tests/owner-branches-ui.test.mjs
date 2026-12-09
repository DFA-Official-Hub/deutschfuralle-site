// node tests/owner-branches-ui.test.mjs — owner -> admins -> staff in the admin portal UI (dfa-admin.js v63, dfa-admin-pro.js v20, css v10).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const adm = read('assets/dfa-admin.js'), pro = read('assets/dfa-admin-pro.js'), html = read('admin.html'), reg = read('registration.html'), css = read('assets/dfa-admin-pro.css');
const seg = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a) + 1));

// 1. cache-bust
assert.ok(html.includes('dfa-admin.js?v=65') && html.includes('dfa-admin-pro.js?v=23') && html.includes('dfa-admin-pro.css?v=10'), 'pins bumped');
// 2. Admins tab exists, owner only (4th field = admin only), and is wired to adminsTab
assert.match(adm, /\['ad','Admins','admins',1\]/);
assert.match(pro, /ad:adminsTab,ld:leadsTab\}/);
// 3. an admin (TEAM) is recognised through pro_me, gets every section for their own students, an Accounts tab with only their team, and no Reviews
assert.match(adm, /async function teamMe\(\)\{try\{var r=await DFA\.invoke\('admission',\{action:'pro_me'\}\)/);
assert.match(adm, /if\(TEAM\)\{PERMS=\{disabled:false\};ADM_KEYS\.forEach\(function\(k\)\{PERMS\[k\]=true\}\)/);
assert.match(adm, /return !t\[3\]\|\|ROLE==='admin'\|\|\(TEAM&&t\[0\]==='us'\)/);
assert.match(adm, /if\(t\[0\]==='us'\)return !!TEAM;/);
assert.match(adm, /if\(TEAM&&t\[0\]==='rv'\)return false;/);
assert.ok(!/\(TEAM&&t\[0\]==='(sc|st|dq|ad)'\)/.test(adm), 'Security, Settings, Data check and Admins never open for an admin');
assert.match(adm, /role:ROLE,perms:PERMS,me:p\.id,team:TEAM,/);
// the keys an admin gets are exactly the staff permission keys (no extra power through the UI)
const keys = JSON.parse(adm.match(/var ADM_KEYS=(\[[^\]]+\])/)[1].replace(/'/g, '"'));
const prolog = read('supabase/functions/admission/prologic.ts');
const permKeys = JSON.parse(prolog.match(/export const PERM_KEYS = (\[[\s\S]*?\])/)[1].replace(/\s+/g, '').replace(/,\]/, ']'));
assert.deepEqual([...keys].sort(), [...permKeys].sort());
// 4. owner scope picker: only the owner's calls carry scope_branch; the owner's direct reads go through SE()
assert.match(pro, /function inv\(action,body\)\{var o=Object\.assign\(\{action:action\},body\|\|\{\}\);if\(ADMIN&&SCOPE&&o\.scope_branch===undefined\)o\.scope_branch=SCOPE;/);
assert.match(pro, /SCOPE=ADMIN\?\(\+sessionStorage\.getItem\('dfa-adm-scope'\)\|\|0\):0/);
assert.match(pro, /function SE\(cols,opt\)\{[^}]*return SCOPE\?q\.eq\('branch_id',SCOPE\):q\}/);
assert.match(adm, /ROLE==='admin'&&PRO&&PRO\.scopeSel\?PRO\.scopeSel\(\):''/);
// owner management calls never inherit a team filter
for (const a of ['pro_branches', 'pro_reassign', 'pro_admin_invite', 'pro_branch_save', 'pro_admin_disable', 'pro_admin_remove', 'pro_branch_code', 'pro_reg_form', 'pro_accounts'])
  for (const m of pro.matchAll(new RegExp("inv\\('" + a + "',\\{[^)]*\\}\\)", 'g'))) assert.ok(/scope_branch:0/.test(m[0]), a + ' sends scope_branch:0: ' + m[0]);
// 5. Admins tab: typed confirms for remove and new link; reassign has a target, ids and an optional reason
const at = seg(pro, 'async function adminsTab', 'function adminInviteDlg');
assert.match(at, /c!=='REMOVE'/); assert.match(at, /c2!=='NEW LINK'/);
assert.match(pro, /inv\('pro_reassign',\{ids:ids,to_branch:\+f\.to\.value,reason:/);
assert.match(at, /Unassigned: '\+un\.students\+' to give out/);
// 6. an admin's Accounts: their own links, no role picker, no TEST/delete or device reset; admins in the owner's list resend through pro_admin_resend
const acc = seg(pro, 'async function accountsTab', 'var PERM_UI=');
assert.match(acc, /TEAMADMIN\?'<h3>Your team<\/h3>'\+myLinkCard\(A\.team\)/);
assert.match(acc, /self\|\|TEAMADMIN\|\|a\.admin_of\?'<b>'/);
assert.match(acc, /self\|\|a\.role==='admin'\|\|TEAMADMIN\?'':/);
assert.match(acc, /a\.admin_of\?await inv\('pro_admin_resend',\{user_id:u\}\):await inv\('pro_staff_invite_resend',\{user_id:u\}\)/);
assert.match(acc, /a\.role==='staff'&&!a\.admin_of\?'<button type="button" class="btn outline sm" data-ac="perms"/);
// batches: an admin creates and edits their own batches (RLS keeps them in their team)
assert.ok((pro.match(/ADMIN\|\|TEAMADMIN\?/g) || []).length >= 3);
// 7. registration page carries the opaque code only; no admin identity, no private contacts
assert.match(reg, /branch_code:REF\|\|null/);
assert.ok(!/deutschfuraalle@gmail\.com/.test(reg + pro + adm));
assert.ok(!/admin_user|admin_of|full_name/.test(seg(reg, 'var GFORM_PREFILL', 'window.sendForm')), 'nothing about admins on the public page');
assert.match(css, /\.adm-mylink\{/);
console.log('owner-branches-ui ok');

// Round 26: website leads tab + accurate link wording
{
  const adm = readFileSync(new URL('../assets/dfa-admin.js', import.meta.url), 'utf8');
  assert.match(adm, /\['ld','Leads','leads'\]/);
  assert.match(adm, /t\[0\]==='ld'\)return !!\(PERMS&&PERMS\.view_students\)/);
  const lt = seg(pro, 'async function leadsTab', '/* ---------- public API');
  assert.match(lt, /inv\('pro_leads'/);
  assert.match(lt, /inv\('pro_add_student',\{lead_id:x\.id/);
  assert.match(lt, /can\('add_students'\)\?'<button[^']*data-ld="add"'\+T\('leadAdd'\)/);
  assert.match(lt, /ADMIN\?'<button[^']*data-ld="give"'\+T\('leadGive'\)/);
  assert.match(lt, /inv\('pro_lead_assign',\{lead_id:x\.id,to_branch:\+f\.to\.value,scope_branch:0\}\)/);
  assert.ok(!/Everyone who registers through them shows up in your list/.test(pro), 'old inaccurate wording is gone');
  assert.match(pro, /<b>Website link:<\/b> the registration lands in your <b>Leads<\/b> tab/);
  assert.match(pro, /<b>Google Form link:<\/b> the registration goes straight into your student list/);
}
console.log('owner-branches-ui round 26: OK');

// Round 27: link card says "you and the owner"; the Google Form link is shown only once the owner ticks that the sync script passes the code
{
  const pro = readFileSync(new URL('../assets/dfa-admin-pro.js', import.meta.url), 'utf8');
  assert.match(pro, /only you and the owner see what comes in through them/);
  assert.ok(!/nobody else sees what comes in through them/.test(pro));
  assert.match(pro, /'\+\(t\.form_link\?'<b>Google Form link:<\/b>/);
  assert.match(pro, /id="adsync"'\+\(d\.form_sync_ready\?' checked':''\)/);
  assert.match(pro, /sync_ready:!!\(B\.querySelector\('#adsync'\)&&B\.querySelector\('#adsync'\)\.checked\)/);
  console.log('owner-branches-ui round 27: OK');
}
