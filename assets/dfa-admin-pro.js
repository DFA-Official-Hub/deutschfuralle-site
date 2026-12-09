/* DFA admin portal: dashboard, batches + attendance, reminders + email log, activity log, data check, accounts with roles,
   exports, notes/tags, More menu with typed confirms, payment proof + reference, privacy masking (WD-3).
   Loaded before dfa-admin.js; dfa-admin.js calls window.ADMPRO(api) once it knows the signed-in role. */
(function(){
'use strict';
window.ADMPRO=function(A){
/* R6b: document listeners are registered once per key (a re-init replaces them, so they never pile up) */
function docOn(k,type,fn){var R=window.__admProL||(window.__admProL={});if(R[k])document.removeEventListener(R[k][0],R[k][1]);R[k]=[type,fn];document.addEventListener(type,fn)}
var sb=A.sb,E=A.E,T=A.T,lab=A.lab,dlg=A.dlg,toast=A.toast,pk=A.pk,d=A.d,today=A.today,H=A.H,ADMIN=A.role==='admin';
function can(k){if(ADMIN)return true;var p=FLAGS.perms||A.perms;return !!(p&&p[k]&&!p.disabled)}
/* R5 money gate: fees, payments, balances, dues and refunds are for admins and staff with record_payments or discounts_refunds. The server omits them for everyone else; the UI leaves their places out instead of showing blanks. */
function money(){return can('record_payments')||can('discounts_refunds')}
function inv(action,body){var o=Object.assign({action:action},body||{});if(ADMIN&&SCOPE&&o.scope_branch===undefined)o.scope_branch=SCOPE;return DFA.invoke('admission',o)}
/* owner -> admins -> staff. TEAMADMIN: this staff login runs its own team (the server limits everything to it).
   SCOPE: the owner's "Team" picker (one team's students, or all); lists read directly by the owner use SE(). */
var TEAMADMIN=!!(A.team&&A.team.is_team_admin===true),SCOPE=0;try{SCOPE=ADMIN?(+sessionStorage.getItem('dfa-adm-scope')||0):0}catch(e){SCOPE=0}
function SE(cols,opt){/* ADMIN (owner) reads only */var q=sb.from('enrollments').select(cols,opt);return SCOPE?q.eq('branch_id',SCOPE):q}
function err(r,fb){return (r&&r.data&&r.data.error)||(r&&r.error&&(r.error.message||String(r.error)))||fb}
function body(){return document.getElementById('adm-body')}
function tm(x){return x?new Date(x).toLocaleTimeString('en-GB',{timeZone:'Asia/Karachi',hour:'2-digit',minute:'2-digit'}):''}
function dt(x){return x?new Date(x).toLocaleString('en-GB',{timeZone:'Asia/Karachi',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):''}
function num(n){return Number(n||0).toLocaleString('en-US')}
function skel(n){var s='<div class="adm-skel" aria-busy="true" aria-label="Loading">';for(var i=0;i<(n||3);i++)s+='<div></div>';return s+'</div>'}
var SLOTS={'12:00':'12:00–1:30 PM','14:00':'2:00–3:30 PM','18:30':'6:30–8:00 PM','21:00':'9:00–10:30 PM'};
var ADJ={discount:'Discount',scholarship:'Scholarship',refund:'Refund'};
var COURSE=function(code){return (A.courses().find(function(c){return c.code===code})||{})};
function cname(code){return COURSE(code).name||code||'–'}

/* ---------- hints for every new control (shown by the same tooltip as the rest of the portal) ---------- */
Object.assign(H,{
 dbCollected:'All payments received this calendar month (Pakistan time), minus refunds paid out this month. TEST records are left out.',
 dbOutstanding:'Total still to be paid by active and expired students (total fee minus paid).',
 dbOverdue:'Students whose next due date has passed and who still owe money.',
 dbSoon:'Students with a payment due in the next 7 days.',
 dbPending:'Registrations waiting for you to check the bank and click Payment received.',
 dbActive:'Students with open portal and book access.',
 dbNew:'New registrations this month (any status).',
 dbRefunds:'Refunds paid back to students this month.',
 dbChart:'Money received per month (payments minus refunds), last 6 months.',
 dbMethod:'How this month\'s payments arrived. "not set" = no method was picked when the payment was saved.',
 open:'Open this student in the Students tab.',
 waRem:'Open WhatsApp with a polite fee reminder for this student. Nothing is sent until you press send in WhatsApp.',
 mailRem:'Email the fee reminder (balance, due date and bank details) to this student now.',
 chips:'Filter the list. The number shows how many students are in each group.',
 sort:'Order of the list: newest registrations first, name A–Z, next due date (soonest first) or highest balance first.',
 size:'How many students to show per page.',
 bfilter:'Show only the students of one batch, or students without a batch.',
 tfilter:'Show only students with this tag.',
 page:'Go to the previous or next page of students.',
 exportBtn:'Download students, payments, accounts, discounts/refunds or attendance as an Excel or CSV file.',
 addStaff:'Invite a new staff member by name and email. They get a set-password email. You then choose what they are allowed to do. No password is shown here.',
 invitePending:'This person was invited and has not set a password yet. Send them a new link if the first one expired.',
 inviteResend:'Send a new set-password email. The previous link will stop working. At most once every five minutes.',
 staffName:'The staff member\'s name, as it should appear in the activity log.',
 presetPick:'Teacher and Front desk switch on a ready-made set of permissions. None / custom starts with everything off. You can change it later under Permissions.',
 staffEmail:'The email they will use to sign in. An invite is sent to this address.',
 scopeSel:'Owner only: show the students of one team (yours, Unassigned or one admin), or of all teams.',
 copyLink:'Copy this registration link. Registrations through it go to this team; the admin\'s name is never shown on the form.',
 leadAdd:'Make this website lead a pending student in the same team. You only need their email and course.',
 leadGive:'Owner only: give this website lead to a team (yours or an admin\'s).',
 adminInvite:'Invite a new admin by email. They set their own password and see only their own students and team.',
 moveStudents:'Give students of this team to another team. Each move is written to the activity log.',
 newLink:'Make a new registration link. The old link stops working; registrations through it go to Unassigned.',
 adminRename:'Change the name of this team (only you and the admin see it).',
 adminResend:'Send a new invite email. The previous link stops working.',
 adminOnOff:'Switch this admin and their team off or on. Their students stay with them.',
 adminRemove:'End this person\'s admin access. Their students and team stay in the (switched-off) team until you move them.',
 formSync:'Tick only once the Google Form sync script sends the Referral code to the site. Until then the Google Form links stay hidden in the portal, because a registration through them would land in Unassigned.',
 formPrefill:'The prefilled Google Form link for the Referral code question (ends with entry.NUMBER=).',
 staffPerms:'Choose what this staff member may do. Everything is off until you switch it on. Changes are saved in the activity log.',
 presetTeacher:'Switch on student list, batches, attendance, notes and tags. Everything else stays off.',
 presetDesk:'Switch on student list, contacts, name and contact edits, adding students, payments, slips, notes, reminders and documents. CNIC, date of birth and address stay with admins. Discounts, refunds, export and the activity log stay off.',
 presetClear:'Turn every permission off for this person.',
 staffDisable:'A disabled staff member can still sign in to their account, but cannot use the admin portal until you enable them again.',
 staffSave:'Save these permissions. The change is written to the activity log.',

 privacy:'Hide emails and phone numbers on student cards (useful when sharing your screen). Click a hidden value to see it.',
 more:'More actions for this student, including the ones that block access. Each asks you to confirm.',
 hist2:'Everything staff did for this student: payments, documents, revokes, certificates, notes, batch changes, attendance and corrections, with who and when.',
 pauseRem:'Stop automatic fee reminder emails for this student, until a date or until you resume them.',
 resumeRem:'Start automatic fee reminder emails again for this student.',
 markTest:'Mark this as a TEST record. TEST records are left out of the dashboard, exports and reminders, and only TEST records can be deleted.',
 unmarkTest:'Remove the TEST mark. The record counts as a real student again.',
 delTest:'Delete this TEST record and its documents for good. Only possible for records marked TEST.',
 revokeM:'Close this student\'s portal and book access now. Their record and documents stay. You must type REVOKE and give a reason.',
 restoreM:'Give a revoked student access again. The reason is kept in the activity log.',
 crevM:'Mark this certificate as not valid. The verify page stops showing it as valid. You must type REVOKE and give a reason.',
 removeM:'Delete this pending registration (spam or a duplicate). You must type DELETE and give a reason.',
 secClass:'Batch, attendance, tags, internal notes and fee reminders for this student. Notes and tags are visible to staff only, never to the student.',
 batchPick:'Put the student in a batch. The batch code on documents changes to the batch\'s code. Only batches of the same course are listed first.',
 att:'Attendance in held classes: present + late, out of all classes marked (excused absences are not counted).',
 tags:'Short labels for staff, for example "urdu", "pays on 5th", "vip". Used to filter the student list.',
 notes:'Internal notes for staff, for example "pays on the 5th" or "needs Urdu explanation". The student never sees them.',
 rem:'Automatic fee reminder emails for the open balance.',
 adj:'Discounts, scholarships and refunds for this student, each with its reason, who approved it and a receipt number.',
 adjBtn:'Record a discount or scholarship (lowers the total fee) or a refund (money paid back to the student), with reason and approval. Creates a receipt.',
 proofAdd:'Add the transaction ID and a photo or PDF of the payment slip for this payment.',
 proofView:'Open the payment slip saved with this payment.',
 ref:'Transaction ID or reference number from the bank, JazzCash or Easypaisa slip. Helps with disputes and audits.',
 proofFile:'Photo (JPG, PNG, WebP) or PDF of the payment slip, up to 5 MB. Big photos are made smaller automatically.',
 bNew:'Create a new batch: course, start date, class time, teacher and number of seats.',
 bCode:'Short code printed on documents, for example A1N-2612 (course + year + month). Capital letters, numbers and dashes only.',
 bCourse:'The course this batch teaches. Only students of this course are suggested for it.',
 bStart:'First class day.',
 bEnd:'Last class day (optional). Leave empty if not known yet.',
 bSlot:'Class time (Pakistan time).',
 bDays:'Class days, for example Mon–Fri or Mon, Wed, Fri.',
 bTeacher:'Teacher\'s name (staff only).',
 bCap:'Maximum number of students. You get a warning before the batch goes over.',
 bStatus:'planned = not started yet, running = classes going on, finished = course over, cancelled = will not run.',
 bNotes:'Anything staff should know about this batch (class link, room, changes).',
 roster:'Students in this batch with their status, fee balance and attendance. Add or remove students here.',
 attBtn:'Mark attendance for a class of this batch, or look at past classes.',
 bEdit:'Change this batch. Renaming the code updates every student in it.',
 bDel:'Delete this batch. Only possible when no student is in it.',
 bAdd:'Add students of this course who are not in a batch yet.',
 bRemove:'Take this student out of the batch. Their batch code goes back to the automatic course + month code.',
 sessDate:'Date of the class.',
 sessTopic:'What was taught (optional), for example "Lektion 3: Familie".',
 sessStatus:'held = the class took place. cancelled = no class (does not count for attendance).',
 attMark:'P = present, L = late, A = absent, E = excused (does not count against the student).',
 allP:'Mark every student present, then change only the ones who were not.',
 remSched:'When the three automatic reminders go out, in days relative to the due date. Negative = before, 0 = on the due date, positive = after.',
 remSend:'Email the fee reminder to this student now (it does not change the automatic schedule).',
 elog:'Every email the portal sent: what, to whom and when. Delivery shows Delivered or Bounced once the email provider confirms it.',
 elogProb:'Show only emails that failed or bounced.',
 actFilter:'Show only one kind of activity.',
 actFrom:'Show activity from this day (Pakistan time).',
 actTo:'Show activity up to this day (Pakistan time).',
 actQ:'Search the loaded activity for a name, student ID or word.',
 actMore:'Load older activity.',
 dqRun:'Check all records again.',
 roleSel:'user = website login only. staff = can use the admin portal but cannot revoke, refund, see Security or Settings. admin = everything.',
 acctTest:'Mark or unmark this login as a TEST account. Only TEST accounts can be deleted.',
 acctDel:'Delete this TEST login for good. Type DELETE to confirm.',
 acctQ:'Type any part of a username, name, email, phone or country.',
 roleF:'Show only one role.',
 testF:'Show only accounts marked TEST.',
 rvF:'Show all reviews, only visible or hidden ones, verified buyers, or low ratings (1–2 stars).',
 rvQ:'Search book, user or comment.'
});
Object.assign(H.tabs,{db:'Dashboard: money received this month, what is still open, who is late and who pays this week.',bt:'Batches: create batches, see each roster and mark attendance.',rm:'Reminders: automatic fee reminder schedule, who gets the next one, pauses and the email log.',ac:'Activity: who did what and when, for every student.',dq:'Data check: duplicate phones, missing details, test records and test logins.'});

/* ---------- privacy masking ---------- */
function maskEmail(v){var s=String(v),i=s.indexOf('@');if(i<1)return s.slice(0,1)+'•••';var u=s.slice(0,i),dm=s.slice(i+1),j=dm.lastIndexOf('.');return u.slice(0,1)+'•••@'+dm.slice(0,1)+'•••'+(j>0?dm.slice(j):'')}
function maskPhone(v){var s=String(v).replace(/\s+/g,'');return s.length<5?'•••':s.slice(0,3)+'•••'+s.slice(-2)}
function maskIp(v){var s=String(v);if(s.indexOf(':')>=0)return s.split(':').slice(0,2).join(':')+':•••';var p=s.split('.');return p.length===4?p[0]+'.'+p[1]+'.•••.•••':'•••'}
function mask(v,kind){if(!v)return '';var s=kind==='email'?maskEmail(v):kind==='ip'?maskIp(v):maskPhone(v);return '<button type="button" class="adm-mask" data-full="'+E(v)+'" data-m="'+E(s)+'" aria-label="Show hidden '+kind+'" title="Hidden for privacy. Click to show, click again to hide.">'+E(s)+'</button>'}
/* staff rows arrive masked from the server (pro_students); the real value comes from pro_reveal, which logs who looked */
function rmask(masked,kind,id){if(!masked)return '';
 /* R6: without See contact details there is nothing to click (the server refuses pro_reveal too) */
 if(!can('see_contacts'))return '<span class="adm-mask adm-mask-ro" title="Hidden for privacy. Ask an admin if you need contact details.">'+E(masked)+'</span>';
 return '<button type="button" class="adm-mask" data-rid="'+(+id)+'" data-f="'+(kind==='email'?'email':'phone')+'" data-m="'+E(masked)+'" aria-label="Show hidden '+kind+'" title="Hidden for privacy. Click to show it (this is saved in the activity log with your name).">'+E(masked)+'</button>'}
function reveal(id,field,why){if(!can('see_contacts'))return Promise.reject(new Error('You cannot see contact details. Ask an admin.'));return inv('pro_reveal',{id:id,field:field,why:why||''}).then(function(r){if(r.data&&r.data.ok)return r.data.value||'';throw new Error(err(r,'Could not show it.'))})}
docOn('p1','click',async function(ev){var b=ev.target.closest&&ev.target.closest('.adm-mask');if(!b)return;ev.preventDefault();
 if(b.dataset.rid&&b.dataset.full==null){if(b.disabled)return;b.disabled=true;try{b.dataset.full=await reveal(+b.dataset.rid,b.dataset.f,'card')}catch(e){b.disabled=false;return alert(e.message)}b.disabled=false}
 var on=b.classList.toggle('on');b.textContent=on?b.dataset.full:b.dataset.m});
/* QA2: contacts are hidden on screen by default; an admin can untick "Hide contacts" (remembered on this browser). */
function privacyOn(){try{return localStorage.getItem('dfa-adm-privacy')!=='0'}catch(e){return true}}

/* ---------- dialogs ---------- */
function confirmDlg(o){return new Promise(function(res){var done=false;function fin(v){if(!done){done=true;res(v)}}
 var g=dlg('<h3>'+E(o.title)+'</h3><div class="adm-warnbox">'+o.html+'</div>'+(o.reason?'<label class="adm-fl">Reason (kept in the activity log)<textarea name="reason" required minlength="3" maxlength="300" rows="2" title="Why you are doing this. Saved with your name and the time."></textarea></label>':'')+(o.word?'<label class="adm-fl">Type <b>'+E(o.word)+'</b>'+(o.wordHint?' ('+E(o.wordHint)+')':'')+' to confirm<input name="word" autocomplete="off" autocapitalize="characters" spellcheck="false" required title="Type the word exactly to unlock the button. This protects against a misclick."></label>':''));
 var f=g.querySelector('form'),ok=f.querySelector('[value=ok]');ok.textContent=o.ok||'Confirm';ok.classList.add('danger');ok.title='Do it now.';
 function nw(v){return String(v||'').replace(/\s+/g,'').toUpperCase()}function chk(){ok.disabled=!!o.word&&nw(f.word.value)!==nw(o.word)}f.addEventListener('input',chk);chk();
 f.onsubmit=function(ev){if(ev.submitter&&ev.submitter.value==='cancel'){fin(null);return}ev.preventDefault();if(!f.reportValidity())return;fin({reason:f.reason?f.reason.value.trim():'',word:f.word?nw(f.word.value):'',g:g,m:g.querySelector('.adm-dmsg'),ok:ok})};
 g.addEventListener('close',function(){fin(null)})})}
/* runs an action from a confirm dialog and keeps it open on error */
async function runIn(c,fn){c.ok.disabled=true;c.m.textContent='Working…';try{var r=await fn();if(r&&r.data&&r.data.ok){c.g.close();return r}c.m.textContent=err(r,'Something went wrong.');c.ok.disabled=false;return null}catch(e){c.m.textContent=String(e&&e.message||e);c.ok.disabled=false;return null}}

/* ---------- counts on the filter chips (cached 30 s) ---------- */
var CC=null,CCat=0,CCp=null;
function counts(force){if(!force&&CC&&Date.now()-CCat<30000)return Promise.resolve(CC);if(CCp&&!force)return CCp;var t=today();
 if(!ADMIN){CCp=inv('pro_students',{mode:'counts'}).then(function(r){CC=(r.data&&r.data.counts)||{};CCat=Date.now();CCp=null;return CC},function(){CCp=null;return {}});return CCp}
 function c(fn){var q=SE('id',{count:'exact',head:true});q=fn?fn(q):q;return q.then(function(r){return r.count||0},function(){return null})}
 CCp=Promise.all([c(),c(function(q){return q.eq('status','pending')}),c(function(q){return q.eq('status','active')}),c(function(q){return q.gt('balance_due',0).in('status',['active','expired'])}),c(function(q){return q.gt('balance_due',0).in('status',['active','expired']).lt('due_date',t)}),c(function(q){return q.eq('status','expired')}),c(function(q){return q.eq('status','revoked')}),sb.from('student_meta').select('enrollment_id',{count:'exact',head:true}).eq('is_test',true).then(function(r){return r.count||0},function(){return null})])
  .then(function(a){CC={all:a[0],pending:a[1],active:a[2],'fee pending':a[3],overdue:a[4],expired:a[5],revoked:a[6],test:a[7]};CCat=Date.now();CCp=null;return CC});return CCp}
function invalidate(){CCat=0;BATCHES=null;BATCHESp=null;TGp=null;TABC={}}

/* ---------- batches cache ---------- */
var BATCHES=null,BATCHESp=null;
async function batches(force){if(BATCHES&&!force)return BATCHES;if(BATCHESp&&!force)return BATCHESp;var bq=sb.from('batches').select('*');if(SCOPE)bq=bq.eq('branch_id',SCOPE);var p=BATCHESp=bq.order('start_date',{ascending:false}).then(function(r){if(BATCHESp===p)BATCHESp=null;BATCHES=r.error?[]:(r.data||[]);return BATCHES});return p}
/* ---------- QA2: per-session cache for the slower tabs, with "Updated hh:mm · Refresh" ---------- */
var TABC={};
function tabCache(k,fn,force){var c=TABC[k];if(!force&&c&&Date.now()-c.at<120000)return Promise.resolve(c.r);return Promise.resolve(fn()).then(function(r){if(r&&!r.error&&!(r.data&&r.data.error))TABC[k]={at:Date.now(),r:r};return r})}
function freshNote(k){var c=TABC[k];return '<p class="adm-mut adm-fresh">'+(c?'Updated '+new Date(c.at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})+' · ':'')+'<button type="button" class="adm-lnk" data-refresh="'+k+'" title="Load the latest data now.">Refresh</button></p>'}
docOn('p2','click',function(ev){var b=ev.target.closest&&ev.target.closest('[data-refresh]');if(!b)return;var k=b.dataset.refresh;delete TABC[k];if(k==='batches')BATCHES=null;var t=TABS2[k];if(t)t()});
var TABS2={};
/* a slow answer for a tab the admin already left is dropped instead of painting over the new tab */
function onTab(t){var s=document.querySelector('.adm-tabs [aria-selected="true"]');return !s||s.dataset.t===t}
function bLabel(b){return b.code+' · '+cname(b.course_code)+' · '+d(b.start_date)+(b.time_slot?' · '+SLOTS[b.time_slot]:'')+(b.status!=='planned'&&b.status!=='running'?' ('+b.status+')':'')}

/* students for the batch screens: admins read the table, staff get the masked list from the server */
async function enrList(o){if(ADMIN){var q=SE(o.cols);if(o.batch==='none')q=q.is('batch_id',null);else if(o.batch)q=q.eq('batch_id',o.batch);if(o.status)q=q.in('status',o.status);if(o.notRevoked)q=q.neq('status','revoked');return q.order('full_name').limit(500)}
 var r=await inv('pro_students',{batch:o.batch,status:o.status||(o.notRevoked?['pending','active','expired']:null),filter:'all',sort:'full_name.asc',size:500,pays:false});return r.data&&r.data.ok?{data:r.data.rows}:{data:[],error:{message:err(r,'Could not load the students.')}}}
/* =================================================================================================
   Student list helpers (used by dfa-admin.js enr())
   ================================================================================================= */
var CHIPH={all:'Every student.',pending:'Registered, payment not confirmed yet.',active:'Paid; portal and books open.','fee pending':'Active or expired students who still owe money.',overdue:'Students whose due date has passed and who still owe money.',expired:'Access period is over.',revoked:'Access removed by staff.',test:'Records marked TEST (left out of the dashboard, exports and reminders).'};
var CHIPS=[['all','All'],['pending','Pending'],['active','Active'],['fee pending','Fee pending'],['overdue','Overdue'],['expired','Expired'],['revoked','Revoked'],['test','TEST']];
function applyFilter(q,f){var t=today();if(f==='fee pending')return q.gt('balance_due',0).in('status',['active','expired']);if(f==='overdue')return q.gt('balance_due',0).in('status',['active','expired']).lt('due_date',t);if(f==='all'||f==='test')return q;return q.eq('status',f)}
function orSearch(s){var v=String(s).replace(/[,()*%\\]/g,' ').trim().slice(0,60);if(!v)return null;var p='*'+v+'*';return ['full_name','email','phone','student_id','batch_code','invoice_no','certificate_no'].map(function(k){return k+'.ilike.'+p}).join(',')}
var SORTS={'created_at.desc':'Newest first','created_at.asc':'Oldest first','full_name.asc':'Name A–Z','due_date.asc':'Next due date','balance_due.desc':'Highest balance'};
/** Runs the paged, sorted, searched student query. ST: {filter,q,sort,page,size,batch,tag} */
var FLAGS={staff_payments:false,perms:A.perms||null};
async function studentQuery(ST){var ids=null;
 if(!ADMIN){var rs=await inv('pro_students',{filter:ST.filter,q:ST.q,sort:ST.sort,page:ST.page,size:ST.size,batch:ST.batch,tag:ST.tag});if(!(rs.data&&rs.data.ok))return {error:{message:err(rs,'Could not load the students.')}};FLAGS=Object.assign({perms:A.perms||null},rs.data.flags||FLAGS);if(!FLAGS.perms)FLAGS.perms=A.perms||null;return {data:rs.data.rows,count:rs.data.count,pays:rs.data.pays}}
 if(ST.filter==='test'||ST.tag){var mq=sb.from('student_meta').select('enrollment_id');if(ST.filter==='test')mq=mq.eq('is_test',true);if(ST.tag)mq=mq.contains('tags',[ST.tag]);var mr=await mq;ids=(mr.data||[]).map(function(m){return m.enrollment_id});if(!ids.length)return {data:[],count:0}}
 var q=SE('*',{count:'exact'});q=applyFilter(q,ST.filter);if(ids)q=q.in('id',ids);
 var os=ST.q&&orSearch(ST.q);if(os)q=q.or(os);
 if(ST.batch==='none')q=q.is('batch_id',null);else if(ST.batch)q=q.eq('batch_id',+ST.batch);
 var s=(ST.sort||'created_at.desc').split('.');q=q.order(s[0],{ascending:s[1]==='asc',nullsFirst:false});if(s[0]!=='created_at')q=q.order('created_at',{ascending:false});
 return q.range(ST.page*ST.size,ST.page*ST.size+ST.size-1)}
var TGp=null,TGat=0;
function allTags(){if(TGp&&Date.now()-TGat<30000)return TGp;TGat=Date.now();TGp=sb.from('student_meta').select('tags').limit(2000).then(function(r){var s={};(r.data||[]).forEach(function(m){(m.tags||[]).forEach(function(t){s[t]=1})});return Object.keys(s).sort()},function(){TGp=null;return []});return TGp}
/* QA2 speed: the filter bar's three lookups start together (and alongside the student list) instead of one after another */
function warm(){try{counts();batches();allTags()}catch(e){}}
async function barHtml(ST,total){var cc=await counts(),bs=await batches(),tg=await allTags();
 var chips='<div class="adm-chips" role="group" aria-label="Filter students"'+T('chips')+'>'+CHIPS.filter(function(c){return (c[0]!=='test'||ADMIN||cc.test)&&(money()||(c[0]!=='fee pending'&&c[0]!=='overdue'))}).map(function(c){var n=cc[c[0]];return '<button type="button" class="adm-chip'+(ST.filter===c[0]?' on':'')+(c[0]==='overdue'&&n?' warn':'')+'" data-chip="'+E(c[0])+'" aria-pressed="'+(ST.filter===c[0])+'" title="'+E(CHIPH[c[0]]||'')+'">'+c[1]+(n==null?'':' <b>'+n+'</b>')+'</button>'}).join('')+'</div>';
 var pages=Math.max(1,Math.ceil(total/ST.size));
 return chips+'<div class="adm-bar adm-bar2x"><input type="search" id="enq" class="adm-q" value="'+E(ST.q)+'" placeholder="Search name, email, phone, ID, batch'+(money()?', invoice':'')+'" aria-label="Search students"'+T('search')+'>'+
  '<label class="adm-mut adm-nw">Sort <select id="ens"'+T('sort')+'>'+Object.keys(SORTS).filter(function(k){return money()||(k!=='due_date.asc'&&k!=='balance_due.desc')}).map(function(k){return '<option value="'+k+'"'+(ST.sort===k?' selected':'')+'>'+SORTS[k]+'</option>'}).join('')+'</select></label>'+
  '<label class="adm-mut adm-nw">Batch <select id="enb"'+T('bfilter')+'><option value="">All batches</option><option value="none"'+(ST.batch==='none'?' selected':'')+'>No batch</option>'+bs.map(function(b){return '<option value="'+b.id+'"'+(String(ST.batch)===String(b.id)?' selected':'')+'>'+E(b.code)+'</option>'}).join('')+'</select></label>'+
  (tg.length?'<label class="adm-mut adm-nw">Tag <select id="ent"'+T('tfilter')+'><option value="">Any tag</option>'+tg.map(function(t){return '<option'+(ST.tag===t?' selected':'')+'>'+E(t)+'</option>'}).join('')+'</select></label>':'')+
  '<span class="adm-mut" data-found>'+total+' found</span><span class="adm-sp"></span>'+
  (can('add_students')?'<button type="button" class="btn outline sm" id="enadd"'+T('add')+'>Add student</button>':'')+(can('export')?'<button type="button" class="btn outline sm" data-p="export"'+T('exportBtn')+'>Export</button>':'')+
  (ADMIN?'<label class="adm-ck adm-nw"'+T('privacy')+'><input type="checkbox" id="enpriv"'+(privacyOn()?' checked':'')+'> Hide contacts</label>':'')+'</div>'+
  '<div id="enform"></div>'+pager(ST,total,pages,'top')}
function pager(ST,total,pages,pos){if(total<=ST.size&&pos==='top')return '';return '<div class="adm-pager" data-pager="'+pos+'"><button type="button" class="btn outline sm" data-pg="-1"'+(ST.page<=0?' disabled':'')+T('page')+'>‹ Previous</button><span class="adm-mut">Page '+(ST.page+1)+' of '+pages+' · '+total+' students</span><button type="button" class="btn outline sm" data-pg="1"'+(ST.page+1>=pages?' disabled':'')+T('page')+'>Next ›</button><label class="adm-mut adm-nw">Show <select data-size'+T('size')+'>'+[25,50,100].map(function(n){return '<option'+(ST.size===n?' selected':'')+'>'+n+'</option>'}).join('')+'</select></label></div>'}
/** Wires chips, search (debounced), sort, filters, pager. go(patch) re-runs the list. */
function wireBar(B,ST,go){var tm=null;
 B.querySelectorAll('[data-chip]').forEach(function(b){b.onclick=function(){go({filter:b.dataset.chip,page:0})}});
 var q=B.querySelector('#enq');if(q){/* QA3: one timer per box (survives a re-draw), no re-draw when the text did not change, no re-draw mid-composition */
  q.oninput=function(e){clearTimeout(q._tm);if(e&&e.isComposing)return;q._tm=setTimeout(function(){if(q.value.trim()===ST.q)return;go({q:q.value.trim(),page:0},true)},400)};q.oncompositionend=function(){q.oninput()};q.onkeydown=function(e){if(e.key==='Enter'){clearTimeout(q._tm);go({q:q.value.trim(),page:0},true)}}}
 [['#ens','sort'],['#enb','batch'],['#ent','tag']].forEach(function(p){var s=B.querySelector(p[0]);if(s)s.onchange=function(){var o={page:0};o[p[1]]=s.value;go(o)}});
 B.querySelectorAll('[data-pg]').forEach(function(b){b.onclick=function(){go({page:Math.max(0,ST.page+ +b.dataset.pg)});scrollTo({top:0,behavior:'smooth'})}});
 B.querySelectorAll('[data-size]').forEach(function(s){s.onchange=function(){go({size:+s.value,page:0})}});
 var pv=B.querySelector('#enpriv');if(pv)pv.onchange=function(){try{localStorage.setItem('dfa-adm-privacy',pv.checked?'1':'0')}catch(e){}go({})};
 var ex=B.querySelector('[data-p=export]');if(ex)ex.onclick=function(){exportDlg(ST)}}

/* ---------- per-payment reference + proof (inside the payment history list) ---------- */
function proofOk(p){return !!(p.proof_file||/^https:\/\/drive\.google\.com\/(open\?id=|file\/d\/)[\w-]{15,}/.test(String(p.proof_url||'')))}
function histExtra(p){if(!p||!p.id||p.voided_at)return p&&p.reference?'<span class="adm-mut adm-nw">Ref '+E(p.reference)+'</span>':'';
 return (p.reference?'<span class="adm-mut adm-nw"'+T('ref')+'>Ref '+E(p.reference)+'</span>':'')+(proofOk(p)?'<button type="button" class="adm-lnk" data-p="proof-view" data-pid="'+p.id+'"'+T('proofView')+'>Proof</button>':'')+'<button type="button" class="adm-lnk" data-p="proof-add" data-pid="'+p.id+'"'+T('proofAdd')+'>'+(p.reference||proofOk(p)?'Edit ref/proof':'Add ref/proof')+'</button>'}
async function shrink(file){if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size<1.2e6)return file;try{var bm=await createImageBitmap(file),s=Math.min(1,1800/Math.max(bm.width,bm.height)),c=document.createElement('canvas');c.width=Math.round(bm.width*s);c.height=Math.round(bm.height*s);c.getContext('2d').drawImage(bm,0,0,c.width,c.height);var b=await new Promise(function(r){c.toBlob(r,'image/jpeg',0.82)});return b&&b.size<file.size?new File([b],'proof.jpg',{type:'image/jpeg'}):file}catch(e){return file}}
/* QA2: a slip must be a real, readable photo or PDF (a 1×1 or empty image is refused before upload) */
async function slipCheck(file){if(!file)return 'Pick the photo or PDF of the slip.';if(!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type))return 'Upload a photo (JPG, PNG, WebP) or a PDF.';
 if(file.size<200)return 'This file is empty or too small to be a payment slip. Pick the photo or PDF of the slip.';if(file.size>5*1024*1024)return 'The file must be smaller than 5 MB.';
 if(/^image\//.test(file.type)){try{var bm=await createImageBitmap(file);var w=bm.width,h=bm.height;if(bm.close)bm.close();if(w<10||h<10)return 'This image is too small to read ('+w+'×'+h+' pixels). Pick a clear photo of the slip.'}catch(e){return 'This image can\'t be opened. Pick another photo or a PDF of the slip.'}}return null}
async function uploadProof(pid,file,ref){var bad=await slipCheck(file);if(bad)throw new Error(bad);file=await shrink(file);if(file.size>5*1024*1024)throw new Error('The file must be smaller than 5 MB.');
 var r=await inv('pro_proof_upload',{payment_id:pid,type:file.type,size:file.size});if(!r.data||!r.data.ok)throw new Error(err(r,'Could not prepare the upload.'));
 var u=await sb.storage.from('documents').uploadToSignedUrl(r.data.path,r.data.token,file,{contentType:file.type});if(u.error)throw new Error(u.error.message);
 var a=await inv('pro_proof_attach',{payment_id:pid,path:r.data.path,reference:ref});if(!a.data||!a.data.ok||!a.data.has_proof)throw new Error(err(a,'Could not save the proof.'));
 /* never a false "Saved": read the payment back and check the slip is really on it */
 var ck=await sb.from('payments').select('id,proof_file').eq('id',pid).maybeSingle();if(ck.error||!ck.data||!ck.data.proof_file)throw new Error('The slip did not save. Try again.');return true}
function payFields(){return '<label class="adm-fl">Transaction ID / reference (optional)<input name="ref" maxlength="80" autocomplete="off" placeholder="e.g. TID 01234567"'+T('ref')+'></label><label class="adm-fl">Payment slip (optional)<input type="file" name="pfile" accept="image/jpeg,image/png,image/webp,application/pdf"'+T('proofFile')+'></label>'}
function proofDlg(p,after){var g=dlg('<h3>Reference and payment slip</h3><p class="adm-mut">Payment '+E(p.invoice_no||'')+' · '+E(pk(p.amount))+' · '+E(d(String(p.paid_on||'').slice(0,10)))+'</p><label class="adm-fl">Transaction ID / reference<input name="ref" maxlength="80" autocomplete="off" value="'+E(p.reference||'')+'"'+T('ref')+'></label><label class="adm-fl">'+(proofOk(p)?'Replace the payment slip (optional)':'Payment slip')+'<input type="file" name="pfile" accept="image/jpeg,image/png,image/webp,application/pdf"'+T('proofFile')+'></label>');
 var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Save';
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();ok.disabled=true;m.textContent='Saving…';
  try{var file=f.pfile.files[0];if(file)await uploadProof(p.id,file,f.ref.value);else{var r=await inv('pro_payment_ref',{payment_id:p.id,reference:f.ref.value});if(!r.data||!r.data.ok)throw new Error(err(r,'Could not save.'))}g.close();toast(file?'Slip saved':'Reference saved');after&&after()}catch(e){m.textContent=e.message;m.classList.add('adm-err');ok.disabled=false}}
 f.pfile.onchange=async function(){m.classList.remove('adm-err');m.textContent='';var bad=f.pfile.files[0]?await slipCheck(f.pfile.files[0]):null;if(bad){m.textContent=bad;m.classList.add('adm-err')}}}
async function openProof(pid){var w=window.open('','_blank');var r=await inv('pro_proof_url',{payment_id:pid});if(r.data&&r.data.url){if(w)w.location=r.data.url;else location.href=r.data.url}else{if(w)w.close();alert(err(r,'No payment slip saved.'))}}

/* =================================================================================================
   Card decoration: More menu, class/notes/tags section, adjustments, staff limits, privacy
   ================================================================================================= */
async function decorate(B,rows,PAYS,refresh){if(!rows.length)return;var ids=rows.map(function(x){return x.id}),seq0=B._seq;
 var R=await Promise.all([sb.from('student_meta').select('*').in('enrollment_id',ids),sb.from('student_notes').select('*').in('enrollment_id',ids).order('pinned',{ascending:false}).order('created_at',{ascending:false}).limit(500),sb.from('attendance_summary').select('*').in('enrollment_id',ids),(money()?sb.from('fee_adjustments').select('*').in('enrollment_id',ids).order('created_at'):Promise.resolve({data:[]})),batches(),(money()?sb.from('student_fee_pause').select('enrollment_id,reminders_paused,reminders_paused_until,pause_reason').in('enrollment_id',ids):Promise.resolve({data:[]}))]);
 var META={},NOTES={},ATT={},ADJS={};(R[0].data||[]).forEach(function(m){META[m.enrollment_id]=m});(R[1].data||[]).forEach(function(n){(NOTES[n.enrollment_id]=NOTES[n.enrollment_id]||[]).push(n)});(R[2].data||[]).forEach(function(a){ATT[a.enrollment_id]=a});(R[3].data||[]).forEach(function(a){(ADJS[a.enrollment_id]=ADJS[a.enrollment_id]||[]).push(a)});var BS=R[4];
 /* F1: the reminder pause is money data (student_fee_pause, read only with money access) */
 (R[5].data||[]).forEach(function(z){var o=META[z.enrollment_id]=META[z.enrollment_id]||{enrollment_id:z.enrollment_id};o.reminders_paused=z.reminders_paused;o.reminders_paused_until=z.reminders_paused_until;o.pause_reason=z.pause_reason});
 if(B._seq!==seq0)return; /* QA2: the list was redrawn while this loaded; the new draw decorates its own cards */
 var priv=privacyOn();
 rows.forEach(function(x){var card=B.querySelector('.adm-card[data-id="'+x.id+'"]');if(!card)return;var mt=META[x.id]||{},pend=x.status==='pending',act=x.status==='active'||x.status==='expired';
  card._x=x;card._meta=mt;card._notes=NOTES[x.id]||[];card._adjs=ADJS[x.id]||[];
  // header badges
  var tg=card.querySelector('.adm-tags');if(tg){var hb='';if(mt.is_test)hb+='<span class="adm-st st-test"'+T('markTest')+'>TEST</span>';var at=ATT[x.id];if(at&&at.pct!=null)hb+='<span class="adm-fee '+(at.pct>=75?'ok':at.pct>=50?'pp':'od')+'"'+T('att')+'>Attendance '+at.pct+'%</span>';if(mt.reminders_paused)hb+='<span class="adm-tag"'+T('pauseRem')+'>Reminders paused</span>';tg.insertAdjacentHTML('beforeend',hb)}
  // staff: hide admin-only buttons (the server refuses them anyway)
  /* a team admin (explicit server flag) keeps Payment received, plan, payment correction and the certificate actions for their own team; only rebuilding documents stays owner-only */
  if(!ADMIN){var hide=TEAMADMIN?[('[data-a=regen]'),('[data-a=rev]')]:[('[data-a=pay]'),('[data-a=plan]'),('[data-a=fix]'),('[data-a=regen]'),('[data-a=cert]'),('[data-a=hold]'),('[data-a=crev]'),('[data-a=rev]')];
    if(!can('edit_student_info'))hide.push('[data-a=info]','a.adm-pill[href^="doc.html"]','[data-doc]');
    if(!can('documents_emails'))hide.push('[data-a=resend]','[data-a=docs]','[data-p=resend]');
    if(!can('notes_tags'))hide.push('[data-p=note]','[data-p=tag]','[data-a=note]');
    if(!can('reminders')||!money())hide.push('[data-p=pause]','[data-p=resume]'); /* F2: reminders need money access too */
    if(!can('discounts_refunds'))hide.push('[data-p=adj]','[data-p=adj-void]','[data-a=adj]');
    if(!can('batches'))hide.push('[data-p=batch]','[data-a=batch]');
    if(!can('open_payment_slips')||!money())hide.push('[data-p=proof]','[data-p=proof-open]'); /* F3: slips need money access too */
    card.querySelectorAll(hide.join(',')).forEach(function(b){b.remove()})}
  // payment recording is off unless this staff member has record_payments (default off)
  if(!ADMIN&&!can('record_payments'))card.querySelectorAll('[data-a=inst],[data-p=proof-add]').forEach(function(b){b.remove()});
  // privacy: staff rows are masked by the server (click = logged reveal); admins can hide contacts on screen
  if(x.masked)card.querySelectorAll('.adm-r').forEach(function(r){var k=(r.querySelector('dt')||{}).textContent||'';var dd=r.querySelector('dd');if(!dd)return;if(/^Email/.test(k))dd.innerHTML=rmask(x.email,'email',x.id);else if(/^Mobile/.test(k))dd.innerHTML=rmask(x.phone,'phone',x.id)});
  else if(priv)card.querySelectorAll('.adm-r').forEach(function(r){var k=(r.querySelector('dt')||{}).textContent||'';var dd=r.querySelector('dd');if(!dd)return;if(/^Email/.test(k))dd.innerHTML=mask(x.email,'email');else if(/^Mobile/.test(k))dd.innerHTML=mask(x.phone,'phone')});
  // class, notes and tags
  var secs=card.querySelector('.adm-secs');if(secs&&!pend){var bopts=BS.filter(function(b){return b.course_code===x.course_code&&(b.status==='planned'||b.status==='running'||b.id===x.batch_id)}),other=BS.filter(function(b){return bopts.indexOf(b)<0&&(b.status==='planned'||b.status==='running'||b.id===x.batch_id)});
   var bsel='<select data-p="batch"'+T('batchPick')+' aria-label="Batch"><option value="">No batch'+(x.batch_id?'':' ('+E(x.batch_code||'–')+')')+'</option>'+bopts.map(function(b){return '<option value="'+b.id+'"'+(b.id===x.batch_id?' selected':'')+'>'+E(bLabel(b))+'</option>'}).join('')+(other.length?'<optgroup label="Other courses">'+other.map(function(b){return '<option value="'+b.id+'"'+(b.id===x.batch_id?' selected':'')+'>'+E(bLabel(b))+'</option>'}).join('')+'</optgroup>':'')+'</select>';
   var at2=ATT[x.id],att=at2?'<span class="adm-nw"><b>'+(at2.pct==null?'–':at2.pct+'%')+'</b> · '+at2.present+' present, '+at2.late+' late, '+at2.absent+' absent'+(at2.excused?', '+at2.excused+' excused':'')+'</span>':'<span class="adm-mut">No classes marked yet</span>';
   var tags=(mt.tags||[]).map(function(t){return '<span class="adm-tagchip">'+E(t)+'</span>'}).join('')+'<button type="button" class="adm-lnk" data-p="tags"'+T('tags')+'>'+((mt.tags||[]).length?'Edit':'Add tags')+'</button>';
   var ns=card._notes,nh=ns.slice(0,2).map(function(n){return '<li'+(n.pinned?' class="pin"':'')+'><span>'+E(n.body)+'</span><small class="adm-mut">'+E(d(n.created_at))+'</small></li>'}).join('');
   var notes=(nh?'<ul class="adm-notes">'+nh+'</ul>':'')+'<button type="button" class="adm-lnk" data-p="notes"'+T('notes')+'>'+(ns.length?'All notes ('+ns.length+') / add':'Add a note')+'</button>';
   var rem='';if(act&&x.balance_due>0){rem=mt.reminders_paused?'<span class="adm-nw">Paused'+(mt.reminders_paused_until?' until '+E(d(mt.reminders_paused_until)):'')+'</span>'+(mt.pause_reason?'<span class="adm-mut adm-blk">'+E(mt.pause_reason)+'</span>':''):'<span class="adm-nw">'+(x.reminder_stage>=3?'All 3 reminders sent':x.reminder_stage?'Reminder '+x.reminder_stage+' of 3 sent':'Automatic, none sent yet')+'</span>';rem+=' <button type="button" class="adm-lnk" data-p="'+(mt.reminders_paused?'resume':'pause')+'"'+T(mt.reminders_paused?'resumeRem':'pauseRem')+'>'+(mt.reminders_paused?'Resume':'Pause')+'</button>'}
   function row(k,v,h){return v?'<div class="adm-r"><dt>'+lab(h,k)+'</dt><dd>'+v+'</dd></div>':''}
   var html='<section class="adm-sec adm-sec-class"><h4 class="adm-sh">'+lab('secClass','Class, notes and tags')+'</h4><dl class="adm-dl">'+row('Batch',bsel,'batchPick')+row('Attendance',att,'att')+row('Tags',tags,'tags')+row('Notes',notes,'notes')+row('Fee reminders',rem,'rem')+'</dl></section>';
   var first=secs.querySelector('.adm-sec');if(first)first.insertAdjacentHTML('afterend',html);else secs.insertAdjacentHTML('afterbegin',html)}
  // adjustments in the fee section
  var fs=card.querySelector('.adm-sec-fee');if(fs&&!pend){var aj=card._adjs;var ah=aj.length?'<ol class="adm-sched adm-hist">'+aj.map(function(a){return '<li'+(a.voided_at?' class="adm-void"':'')+'><span class="adm-nw">'+E(d(a.adj_date))+'</span><b class="adm-nw">'+(a.kind==='refund'?'− ':'')+E(pk(a.amount))+'</b><span class="adm-tag">'+ADJ[a.kind]+'</span><span class="adm-mut adm-nw">'+E(a.receipt_no||'')+'</span><span class="adm-mut">'+E(a.reason)+' · approved by '+E(a.approved_by)+'</span>'+(a.voided_at?'<span class="adm-fee od"'+T('Void: '+(a.void_reason||''))+'>Void</span>':'<button type="button" class="adm-lnk" data-p="adj-print" data-adj="'+a.id+'" title="Open a printable receipt for this '+a.kind+'.">Receipt</button>'+(ADMIN?'<button type="button" class="adm-lnk" data-p="adj-void" data-adj="'+a.id+'" title="Cancel this '+a.kind+' (entered by mistake). It stays in the list marked Void'+(a.kind==='refund'?'':' and the total fee goes back up')+'.">Void</button>':''))+'</li>'}).join('')+'</ol>':'';
   var refunded=aj.filter(function(a){return a.kind==='refund'&&!a.voided_at}).reduce(function(s,a){return s+a.amount},0);
   if(ah){var dl=fs.querySelector('.adm-dl');var rowh='<div class="adm-r"><dt>'+lab('adj','Adjustments')+'</dt><dd>'+(refunded?'<span class="adm-blk">Refunded '+E(pk(refunded))+' · net received <b>'+E(pk((x.amount_paid||0)-refunded))+'</b></span>':'')+ah+'</dd></div>';if(dl)dl.insertAdjacentHTML('beforeend',rowh);else fs.insertAdjacentHTML('beforeend','<dl class="adm-dl">'+rowh+'</dl>')}
   if((ADMIN||TEAMADMIN)&&x.invoice_no){var ba=fs.querySelector('.adm-acts');var bh='<button type="button" class="btn outline sm" data-p="adjust"'+T('adjBtn')+'>Discount / refund</button>';if(ba)ba.insertAdjacentHTML('beforeend',bh);else fs.insertAdjacentHTML('beforeend','<div class="adm-acts">'+bh+'</div>')}}
  // More menu: destructive actions move here (typed confirm), plus history, reminders pause and TEST
  card.querySelectorAll('.adm-cf [data-a=rev],.adm-acts [data-a=rev],[data-a=crev][data-u="0"]').forEach(function(b){b.remove()});
  /* R6: only what this person can actually use: history needs the Activity log permission, pause/resume needs reminders + money */
  var items=[];if(ADMIN||can('view_activity'))items.push(['history','Activity history','hist2']);
  if(act&&x.balance_due>0&&(ADMIN||(can('reminders')&&money())))items.push(mt.reminders_paused?['resume','Resume fee reminders','resumeRem']:['pause','Pause fee reminders','pauseRem']);
  if(ADMIN||TEAMADMIN){if(ADMIN)items.push(mt.is_test?['untest','Remove TEST mark','unmarkTest']:['test','Mark as TEST record','markTest']);
   if(x.certificate_no&&!x.certificate_revoked_at)items.push(['crev','Revoke certificate…','crevM','danger']);
   if(act)items.push(['revoke','Revoke access…','revokeM','danger']);if(x.status==='revoked')items.push(['restore','Restore access…','restoreM']);
   /* permanent delete (a pending registration, a TEST record) is the owner's alone */
   if(ADMIN){if(pend)items.push(['remove','Remove registration…','removeM','danger']);if(mt.is_test)items.push(['deltest','Delete TEST record…','delTest','danger'])}}
  var foot=card.querySelector('.adm-cf');if(!items.length){if(foot)foot.remove();return} /* R6: no empty More menu */
  if(!foot){foot=document.createElement('footer');foot.className='adm-cf';card.appendChild(foot)}foot.innerHTML='';
  foot.insertAdjacentHTML('beforeend','<details class="adm-more"><summary class="btn outline sm"'+T('more')+'>More actions ▾</summary><div class="adm-menu" role="menu">'+items.map(function(i){return '<button type="button" role="menuitem" class="adm-mi'+(i[3]?' danger':'')+'" data-p="'+i[0]+'"'+T(i[2])+'>'+i[1]+'</button>'}).join('')+'</div></details>')});
 if(!B._proWired){B._proWired=true;B.addEventListener('click',function(ev){var el=ev.target.closest&&ev.target.closest('[data-p]');if(!el||el.tagName==='SELECT'||!B.contains(el))return;var card=el.closest('.adm-card');if(!card||!card._x)return;var dm=el.closest('details.adm-more');if(dm)dm.open=false;cardAction(el.dataset.p,el,card,B._refresh)});
  B.addEventListener('change',function(ev){var el=ev.target;if(el.dataset&&el.dataset.p==='batch'){var card=el.closest('.adm-card');var cid=card._x.id;assignBatch([cid],el.value||null,function(){return B._refreshOne?B._refreshOne(cid):B._refresh()},function(){el.value=card._x.batch_id||''})}})}
 B._refresh=refresh;B._pays=PAYS}
docOn('p3','click',function(ev){document.querySelectorAll('details.adm-more[open]').forEach(function(dm){if(!dm.contains(ev.target))dm.open=false})});
docOn('p4','keydown',function(ev){if(ev.key==='Escape')document.querySelectorAll('details.adm-more[open]').forEach(function(dm){dm.open=false})});

async function assignBatch(ids,bid,after,undo,force){var r=await inv('pro_assign_batch',{ids:ids,batch_id:bid?+bid:null,force:!!force});
 if(r.data&&r.data.ok){toast(bid?'Batch saved':'Removed from batch');invalidate();after&&after();return true}
 var c=r.data&&r.data.code;if((c==='full'||c==='course')&&confirm(r.data.error+'\n\nDo it anyway?'))return assignBatch(ids,bid,after,undo,true);
 if(!(c==='full'||c==='course'))alert(err(r,'Could not change the batch.'));undo&&undo();return false}

async function cardAction(a,el,card,refresh){var x=card&&card._x,mt=card&&card._meta||{};refresh=refresh||function(){};
 /* QA2: bound to this card's enrollment id; a card that was redrawn or moved does nothing */
 if(!x||!card.isConnected||+card.dataset.id!==x.id||(card.dataset.stid!=null&&card.dataset.stid!==String(x.student_id||''))){toast('The list changed under your click. Nothing was done. Try again.');return}
 var B0=body(),one=function(){return B0._refreshOne?B0._refreshOne(x.id):refresh()};
 if(a==='proof-view')return openProof(+el.dataset.pid);
 if(a==='proof-add'){var pays=(body()._pays||{})[x.id]||[],p=pays.find(function(y){return y.id===+el.dataset.pid});if(p)proofDlg(p,one);return}
 if(a==='history')return historyDlg(x);
 if(a==='notes')return notesDlg(x,card._notes,one);
 if(a==='tags')return tagsDlg(x,mt,one);
 if(a==='pause')return pauseDlg(x,one);
 if(a==='resume'){var r0=await sb.from('student_fee_pause').upsert({enrollment_id:x.id,reminders_paused:false},{onConflict:'enrollment_id'});if(r0.error)return alert(r0.error.message);toast('Fee reminders resumed');return one()}
 if(a==='adjust')return adjustDlg(x,one);
 if(a==='adj-print'){var aj=card._adjs.find(function(y){return y.id===+el.dataset.adj});return printAdj(x,aj)}
 if(a==='adj-void'){var av=card._adjs.find(function(y){return y.id===+el.dataset.adj});var cv=await confirmDlg({title:'Void '+av.kind+' '+av.receipt_no,html:'<p>'+E(ADJ[av.kind])+' of <b>'+E(pk(av.amount))+'</b> will be marked Void.'+(av.kind==='refund'?'':' The total fee goes back up by this amount.')+'</p>',reason:true,ok:'Void it'});if(!cv)return;if(await runIn(cv,function(){return inv('pro_adjust_void',{adjustment_id:av.id,reason:cv.reason})})){toast('Voided');refresh()}return}
 if(a==='test'||a==='untest')return testMark(x,a==='test',one);
 var who='<b>'+E(x.full_name||x.email)+'</b>'+(x.student_id?' ('+E(x.student_id)+')':'');
 if(a==='revoke'){var c1=await confirmDlg({title:'Revoke access',html:'<p>'+who+' will lose portal and book access now. Their record, payments and documents stay, and you can restore access later.</p>',word:'REVOKE',reason:true,ok:'Revoke access'});if(!c1)return;if(await runIn(c1,function(){return inv('pro_revoke',{id:x.id,reason:c1.reason,confirm:c1.word})})){toast('Access revoked');invalidate();refresh()}return}
 if(a==='restore'){var c2=await confirmDlg({title:'Restore access',html:'<p>'+who+' gets portal and book access again. The access end date is worked out again from the course length.</p>',reason:true,ok:'Restore access'});if(!c2)return;if(await runIn(c2,function(){return inv('pro_restore',{id:x.id,reason:c2.reason})})){toast('Access restored');invalidate();refresh()}return}
 if(a==='crev'){var c3=await confirmDlg({title:'Revoke certificate '+(x.certificate_no||''),html:'<p>The verify page will stop showing the certificate of '+who+' as valid. You can restore it later.</p>',word:'REVOKE',reason:true,ok:'Revoke certificate'});if(!c3)return;
  if(await runIn(c3,function(){return inv('cert_revoke',{id:x.id,undo:false,reason:c3.reason,confirm:c3.word})})){toast('Certificate revoked');one()}return}
 if(a==='remove'){var c4=await confirmDlg({title:'Remove registration',html:'<p>The pending registration of '+who+' will be deleted for good. Use this for spam or duplicates only.</p>',word:'DELETE',reason:true,ok:'Delete registration'});if(!c4)return;if(await runIn(c4,function(){return inv('pro_remove',{id:x.id,reason:c4.reason,confirm:c4.word})})){toast('Registration removed');invalidate();refresh()}return}
 if(a==='deltest'){var c5=await confirmDlg({title:'Delete TEST record',html:'<p>'+who+' is marked TEST. The record, its payments, notes, attendance and its PDF files in the portal storage will be deleted for good. Google Drive copies are not touched.</p>',word:'DELETE',ok:'Delete for good'});if(!c5)return;if(await runIn(c5,function(){return inv('pro_delete_test',{ids:[x.id],confirm:c5.word})})){toast('TEST record deleted');invalidate();refresh()}return}}

/* QA2: TEST mark / unmark shows the name and Student ID and asks for the Student ID to be typed; the server checks it too. */
async function testMark(x,on,after){var sid=x.student_id||'',word=sid||'TEST',who='<b>'+E(x.full_name||x.email||'–')+'</b>'+(sid?' · Student ID <b>'+E(sid)+'</b>':' · no Student ID yet');
 var c=await confirmDlg({title:on?'Mark as TEST record':'Remove the TEST mark',html:'<p>'+who+'</p><p>'+(on?'This record will be left out of the dashboard, exports and reminders.':'This record will count as a real student again (dashboard, exports, reminders).')+'</p>',word:word,wordHint:sid?'the Student ID':'no Student ID yet',reason:false,ok:on?'Mark as TEST':'Remove TEST mark'});if(!c)return;
 var rt=await runIn(c,function(){return inv('pro_mark_test',{id:x.id,on:on,confirm:c.word,expect_sid:sid||undefined})});if(!rt)return;toast((on?'Marked as TEST: ':'TEST mark removed: ')+(x.full_name||'')+(sid?' ('+sid+')':''));invalidate();return after&&after()}
/* ---------- small dialogs ---------- */
function notesDlg(x,notes,after){var me=A.me&&A.me.id;
 var list=notes.length?'<ul class="adm-notes adm-notes-full">'+notes.map(function(n){var mine=ADMIN||n.created_by===me;return '<li data-n="'+n.id+'"'+(n.pinned?' class="pin"':'')+'><span>'+E(n.body)+'</span><small class="adm-mut">'+E(dt(n.created_at))+(n.updated_at?' · edited':'')+'</small>'+(mine?'<span class="adm-nact"><button type="button" class="adm-lnk" data-na="pin" title="'+(n.pinned?'Unpin this note.':'Pin this note so it always shows first on the card.')+'">'+(n.pinned?'Unpin':'Pin')+'</button><button type="button" class="adm-lnk" data-na="del" title="Delete this note.">Delete</button></span>':'')+'</li>'}).join('')+'</ul>':'<p class="adm-mut">No notes yet.</p>';
 var g=dlg('<h3>Notes · '+E(x.full_name||x.email)+'</h3><p class="adm-mut">Internal notes for staff. The student never sees them.</p>'+list+'<label class="adm-fl">New note<textarea name="note" rows="3" maxlength="2000" placeholder="e.g. Pays on the 5th of every month"'+T('notes')+'></textarea></label><label class="adm-ck" title="Show this note first on the card."><input type="checkbox" name="pin"> Pin this note</label>');
 g.classList.add('adm-wide');var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Add note';f.querySelector('[value=cancel]').textContent='Close';var changed=false;
 g.addEventListener('close',function(){if(changed)after()});
 f.addEventListener('click',async function(ev){var b=ev.target.closest('[data-na]');if(!b)return;ev.preventDefault();var li=b.closest('[data-n]'),nid=+li.dataset.n,n=notes.find(function(y){return y.id===nid});
  if(b.dataset.na==='del'){if(!confirm('Delete this note?'))return;var r=await sb.from('student_notes').delete().eq('id',nid);if(r.error)return alert(r.error.message);li.remove();changed=true}
  else{var r2=await sb.from('student_notes').update({pinned:!n.pinned}).eq('id',nid);if(r2.error)return alert(r2.error.message);n.pinned=!n.pinned;li.classList.toggle('pin',n.pinned);b.textContent=n.pinned?'Unpin':'Pin';changed=true}});
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();var t=f.note.value.trim();if(!t){m.textContent='Write the note first.';return}ok.disabled=true;
  var r=await sb.from('student_notes').insert({enrollment_id:x.id,body:t,pinned:f.pin.checked,created_by:me});ok.disabled=false;if(r.error){m.textContent=r.error.message;return}changed=true;g.close();toast('Note added')}}
function tagsDlg(x,mt,after){var g=dlg('<h3>Tags · '+E(x.full_name||x.email)+'</h3><label class="adm-fl">Tags, separated by commas<input name="tags" maxlength="300" value="'+E((mt.tags||[]).join(', '))+'" placeholder="urdu, pays on 5th"'+T('tags')+'></label><p class="adm-mut">Up to 12 tags, 30 characters each. Use them to filter the student list.</p>');
 var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Save tags';
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();var t=f.tags.value.split(',').map(function(s){return s.trim()}).filter(Boolean);if(t.length>12){m.textContent='Use at most 12 tags.';return}ok.disabled=true;
  var r=await sb.from('student_meta').upsert({enrollment_id:x.id,tags:t},{onConflict:'enrollment_id'});ok.disabled=false;if(r.error){m.textContent=r.error.message;return}g.close();toast('Tags saved');after()}}
function pauseDlg(x,after){var g=dlg('<h3>Pause fee reminders</h3><p class="adm-mut">'+E(x.full_name||x.email)+' gets no automatic reminder emails while paused. You can still send one by hand.</p><label class="adm-fl">Pause until (optional)<input type="date" name="until" min="'+today()+'" title="Reminders start again automatically after this day. Leave empty to pause until you resume them."></label><label class="adm-fl">Reason (optional)<input name="reason" maxlength="200" placeholder="e.g. salary comes on the 5th" title="Shown on the card and kept in the activity log."></label>');
 var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Pause reminders';
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();ok.disabled=true;var r=await sb.from('student_fee_pause').upsert({enrollment_id:x.id,reminders_paused:true,reminders_paused_until:f.until.value||null,pause_reason:f.reason.value.trim()||null},{onConflict:'enrollment_id'});ok.disabled=false;if(r.error){m.textContent=r.error.message;return}g.close();toast('Fee reminders paused');after()}}
function adjustDlg(x,after){var net=(x.amount_paid||0)-0;
 var g=dlg('<h3>Discount, scholarship or refund</h3><p class="adm-mut">'+E(x.full_name||x.email)+' · total fee '+E(pk(x.fee_total))+' · paid '+E(pk(x.amount_paid))+' · balance '+E(pk(x.balance_due))+'</p>'+
  '<fieldset class="adm-seg" title="Discount and scholarship lower the total fee (only the open balance can be lowered). Refund records money paid back to the student; the fee figures stay and the refund is shown next to them."><legend>Type</legend><label><input type="radio" name="kind" value="discount" checked> Discount</label><label><input type="radio" name="kind" value="scholarship"> Scholarship</label><label><input type="radio" name="kind" value="refund"> Refund</label></fieldset>'+
  '<label class="adm-fl">Amount (PKR)<input type="number" name="amount" min="1" max="1000000" step="1" required title="Whole rupees."></label><label class="adm-fl">Date<input type="date" name="date" value="'+today()+'" required title="Date of the discount, or the day the refund was paid."></label>'+
  '<label class="adm-fl">Reason<input name="reason" required minlength="3" maxlength="500" placeholder="e.g. sibling discount, left the course after week 1" title="Why. Printed on the receipt and kept in the activity log."></label><label class="adm-fl">Approved by<input name="appr" required minlength="2" maxlength="80" value="'+E((A.me&&(A.me.full_name||A.me.username))||'')+'" title="Who approved it (name)."></label>'+
  '<div data-rf hidden><label class="adm-fl">Paid back by<select name="method" title="How the money went back to the student.">'+A.mopts()+'</select></label><label class="adm-fl">Transaction ID / reference (optional)<input name="ref" maxlength="80" title="Reference of the transfer back to the student."></label></div><p class="adm-plan-sum" data-sum aria-live="polite"></p>');
 g.classList.add('adm-wide');var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]'),sm=f.querySelector('[data-sum]');ok.textContent='Save';
 function upd(){var k=f.kind.value,a=Math.round(+f.amount.value||0);f.querySelector('[data-rf]').hidden=k!=='refund';f.amount.max=k==='refund'?net:Math.max(x.balance_due||0,0);
  sm.className='adm-plan-sum';sm.innerHTML=!a?'':k==='refund'?'Refund <b>'+pk(a)+'</b>. Fee figures stay; the card shows "net received" '+pk(net-a)+'.':(a>(x.balance_due||0)?(sm.className+=' bad','More than the open balance ('+pk(x.balance_due)+'). Use a refund if money goes back.'):'Total fee '+pk(x.fee_total)+' → <b>'+pk((x.fee_total||0)-a)+'</b> · balance → <b>'+pk((x.balance_due||0)-a)+'</b>'+(Array.isArray(x.installment_plan)&&x.installment_plan.length?' · the last open installments get smaller':''))}
 f.addEventListener('input',upd);f.addEventListener('change',upd);upd();
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();if(!f.reportValidity())return;var k=f.kind.value;if(!confirm('Save this '+k+' of '+pk(f.amount.value)+' for '+(x.full_name||x.email||'this student')+' · '+(x.student_id||'no ID yet')+'?'))return;ok.disabled=true;m.textContent='Saving…';
  var r=await inv('pro_adjust',{id:x.id,kind:k,amount:+f.amount.value,date:f.date.value,reason:f.reason.value,approved_by:f.appr.value,method:f.method.value||undefined,reference:f.ref.value||undefined});ok.disabled=false;
  if(!r.data||!r.data.ok){m.textContent=err(r,'Could not save.');return}g.close();toast(ADJ[k]+' saved ('+r.data.adjustment.receipt_no+')');if(confirm('Open the printable receipt now?'))printAdj(x,r.data.adjustment);after()}}
function printAdj(x,a){if(!a)return;var w=window.open('','_blank');if(!w){alert('Allow pop-ups to open the receipt.');return}
 var t=a.kind==='refund'?'Refund Receipt':a.kind==='scholarship'?'Scholarship Confirmation':'Discount Confirmation';
 var rows=[['Receipt No.',a.receipt_no],['Date',d(a.adj_date)],['Student',x.full_name||''],['Student ID',x.student_id||''],['Course',cname(x.course_code)],['Batch',x.batch_code||''],['Amount',pk(a.amount)],['Reason',a.reason],['Approved by',a.approved_by]];
 if(a.kind==='refund'){rows.push(['Paid back by',(A.P.METHODS[a.method]||a.method||'–')]);if(a.reference)rows.push(['Reference',a.reference])}else rows.push(['Total fee',pk(a.fee_before)+' → '+pk(a.fee_after)]);
 if(a.voided_at)rows.push(['Status','VOID: '+(a.void_reason||'')]);
 w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>'+E(t+' '+a.receipt_no)+'</title><style>body{font:15px/1.5 system-ui,Segoe UI,sans-serif;color:#0d1712;max-width:720px;margin:32px auto;padding:0 20px}h1{font-size:22px;margin:0 0 4px}header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #06231a;padding-bottom:12px;margin-bottom:20px}table{width:100%;border-collapse:collapse}td{padding:9px 6px;border-bottom:1px solid #dfe7e2;vertical-align:top}td:first-child{color:#5d6b63;width:34%}.sig{margin-top:56px;display:flex;justify-content:space-between}.sig div{border-top:1px solid #0d1712;padding-top:6px;width:42%;font-size:13px;color:#5d6b63}footer{margin-top:36px;font-size:12px;color:#5d6b63}.void{color:#a32020;font-weight:700}@media print{button{display:none}}</style></head><body><header><div><h1>'+E(t)+'</h1><div>Deutsch Für Alle</div></div><div>'+E(a.receipt_no)+'</div></header>'+(a.voided_at?'<p class="void">VOID</p>':'')+'<table>'+rows.map(function(r){return '<tr><td>'+E(r[0])+'</td><td>'+E(r[1])+'</td></tr>'}).join('')+'</table><div class="sig"><div>Approved by</div><div>Received by (student)</div></div><footer>Deutsch Für Alle · www.deutschfuralle.com · contact.deutschfuralle@gmail.com</footer><p><button onclick="print()">Print or save as PDF</button></p></body></html>');w.document.close()}

/* ---------- activity ---------- */
var KINDS={'':'All activity','record_payment':'Payments','payment':'Payment corrections / proofs','activate':'Payment received (activations)','adjust':'Discounts, scholarships, refunds','resend':'Documents emailed','wa_links':'WhatsApp links','cert':'Certificates','revoked':'Revokes','restored':'Restores','student':'Students added/removed','student_info':'Student details changed','note':'Notes','tags':'Tags','batch':'Batches','attendance':'Attendance (class saves and marks)','reminder':'Reminders (pause/schedule)','marked_test':'TEST marks (mark and unmark)','email_resent':'Emails sent again','test_deleted':'TEST deletions','role':'Roles','account':'Accounts','set_emails':'Settings','export':'Exports'};
function actRows(rows,withStudent){return rows.map(function(r){return '<tr><td class="adm-nw">'+E(dt(r.created_at))+'</td><td>'+E(r.actor_name||(r.source==='audit'?'Staff':'System'))+'</td>'+(withStudent?'<td>'+(r.student?'<button type="button" class="adm-lnk" data-open="'+E(r.student.student_id||r.student.full_name||'')+'"'+T('open')+'>'+E(r.student.full_name||'')+'</button><small class="adm-mut adm-blk">'+E(r.student.student_id||'')+'</small>':(r.batch?'<span class="adm-batch">'+E(r.batch.text)+'</span>':'<span class="adm-mut">–</span>'))+'</td>':'')+'<td>'+E(r.summary)+'</td></tr>'}).join('')}
async function historyDlg(x){var g=dlg('<h3>Activity · '+E(x.full_name||x.email)+'</h3><div data-h>'+skel(4)+'</div>');g.classList.add('adm-wide');var f=g.querySelector('form');f.querySelector('[value=ok]').hidden=true;f.querySelector('[value=cancel]').textContent='Close';
 var R=await Promise.all([inv('pro_activity',{id:x.id,limit:200}),inv('pro_email_log',{id:x.id,limit:50})]);var h=g.querySelector('[data-h]');if(!R[0].data||!R[0].data.ok){h.textContent=err(R[0],'Could not load the activity.');return}
 var rows=R[0].data.rows,mails=(R[1].data&&R[1].data.rows)||[];
 h.innerHTML=(rows.length?'<div class="adm-scroll"><table class="adm"><thead><tr><th>When (PKT)</th><th>Who</th><th>What</th></tr></thead><tbody>'+actRows(rows,false)+'</tbody></table></div>':'<p class="adm-mut">Nothing logged yet. (Logging started with this update; older actions show only their last-sent date.)</p>')+(mails.length?'<h4>Emails</h4><div class="adm-scroll"><table class="adm"><thead><tr><th>When (PKT)</th><th>What</th><th>Status</th></tr></thead><tbody>'+mails.map(function(l){return '<tr><td class="adm-nw">'+E(dt(l.created_at))+'</td><td>'+E(l.kind)+(l.items&&l.items.length?' · '+E(l.items.join(', ')):'')+'</td><td>'+mailSt(l)+'</td></tr>'}).join('')+'</tbody></table></div>':'')}
function mailSt(l){var s=l.status==='sent'?(l.delivery==='bounced'?'<span class="adm-fee od" title="'+E(l.error||'The receiving mail server refused it.')+'">Bounced</span>':l.delivery==='complained'?'<span class="adm-fee od">Marked as spam</span>':l.delivery==='delivered'?'<span class="adm-fee ok">Delivered</span>':'<span class="adm-fee pp" title="Sent to the email provider. Delivery shows here once confirmed.">Sent</span>'):l.status==='off'?'<span class="adm-mut">Not sent (emails off)</span>':l.status==='skipped'?'<span class="adm-mut" title="'+E(l.error||'')+'">Not sent: '+E(l.error||'skipped')+'</span>':l.status==='error'?'<span class="adm-fee od" title="'+E(l.error||'')+'">Failed</span>':'<span class="adm-fee od" title="'+E(l.error||'')+'">'+E(l.status)+'</span>';return s}
async function activityTab(){var B=body(),S={kind:'',from:'',to:'',rows:[],q:''};
 B.innerHTML='<h3>Activity</h3><p class="adm-mut">Who did what and when. Times in Pakistan time (PKT). Logging started with this update.</p><div class="adm-bar"><select id="ack" class="adm-q" aria-label="Kind of activity"'+T('actFilter')+'>'+Object.keys(KINDS).map(function(k){return '<option value="'+k+'">'+KINDS[k]+'</option>'}).join('')+'</select><label class="adm-mut adm-nw">From <input type="date" id="acf"'+T('actFrom')+'></label><label class="adm-mut adm-nw">To <input type="date" id="act"'+T('actTo')+'></label><input type="search" id="acq" class="adm-q" placeholder="Search loaded activity" aria-label="Search activity"'+T('actQ')+'></div><div id="acl">'+skel(5)+'</div>';
 var LSEQ=0;async function load(more){var my=++LSEQ;var r=await inv('pro_activity',{kind:S.kind,from:S.from,to:S.to,limit:150,before:more&&S.rows.length?S.rows[S.rows.length-1].created_at:undefined});if(my!==LSEQ||!B.isConnected)return; /* QA2: an older answer never overwrites a newer filter */var L=B.querySelector('#acl');if(!r.data||!r.data.ok){L.textContent=err(r,'Could not load.');return}S.rows=more?S.rows.concat(r.data.rows):r.data.rows;S.more=r.data.more;draw()}
 function draw(){var q=S.q.toLowerCase(),rows=q?S.rows.filter(function(r){return (r.summary+' '+(r.actor_name||'')+' '+(r.student?r.student.full_name+' '+r.student.student_id:'')).toLowerCase().indexOf(q)>=0}):S.rows;var L=B.querySelector('#acl');
  L.innerHTML=rows.length?'<div class="adm-scroll"><table class="adm"><thead><tr><th>When (PKT)</th><th>Who</th><th>Student</th><th>What</th></tr></thead><tbody>'+actRows(rows,true)+'</tbody></table></div>'+(S.more?'<p><button type="button" class="btn outline sm" id="acm"'+T('actMore')+'>Load older</button></p>':''):'<p class="adm-mut">No activity found.</p>';var mb=L.querySelector('#acm');if(mb)mb.onclick=function(){load(true)}}
 B.querySelector('#ack').onchange=function(){S.kind=this.value;load()};B.querySelector('#acf').onchange=function(){S.from=this.value;load()};B.querySelector('#act').onchange=function(){S.to=this.value;load()};B.querySelector('#acq').oninput=function(){S.q=this.value.trim();draw()};load()}
docOn('p5','click',function(ev){var b=ev.target.closest&&ev.target.closest('[data-open]');if(!b)return;ev.preventDefault();var dlgEl=b.closest('dialog');if(dlgEl)dlgEl.close();A.openStudent(b.dataset.open)});

/* ---------- WhatsApp fee reminder (button only; the number is never shown) ---------- */
function waReminder(name,bal,due){var first=(String(name||'').trim().split(/\s+/)[0])||'Student';return 'Dear '+first+',\n\nThis is a friendly reminder from Deutsch Für Alle that your course fee of '+pk(bal)+(due?' was due on '+d(due):' is now due')+'.\n\nIf you have already paid, please send us the payment slip so we can update your record. If you need a few more days, just let us know.\n\nThank you,\nDeutsch Für Alle'}
async function openWaReminder(id){var w=window.open('','_blank');var x;
 if(ADMIN)x=(await sb.from('enrollments').select('full_name,phone,balance_due,due_date').eq('id',id).maybeSingle()).data;
 else{var rr=await inv('pro_students',{ids:[id],size:1,pays:false});x=rr.data&&rr.data.rows&&rr.data.rows[0];if(x){try{x.phone=x.has_phone?await reveal(id,'phone','whatsapp reminder'):''}catch(e){x.phone=''}}}
 var dig=x&&A.waDigits(x.phone);
 if(!dig){if(w)w.close();try{await navigator.clipboard.writeText(waReminder(x&&x.full_name,x&&x.balance_due,x&&x.due_date));toast('No usable mobile number. Message copied instead.')}catch(e){alert('No usable mobile number saved for this student.')}return}
 var u='https://wa.me/'+dig+'?text='+encodeURIComponent(waReminder(x.full_name,x.balance_due,x.due_date));if(w){w.opener=null;w.location=u}else window.open(u,'_blank','noopener')}
/* "Name · Student ID" of the student in the table row a button sits in */
function rowWho(b){var tr=b&&b.closest&&b.closest('tr'),l=tr&&tr.querySelector('.adm-lnk'),sm=tr&&tr.querySelector('td small'),n=l?l.textContent.trim():'',i=sm?sm.textContent.split(' · ')[0].trim():'';return (n&&n!=='–'?n:'this student')+' · '+(i||'no ID yet')}
async function mailReminder(id,btn){if(!confirm('Email the fee reminder to '+rowWho(btn)+' now?'))return;btn.disabled=true;var r,tries=0;do{r=await inv('resend',{id:id,items:['reminder']})}while(r.data&&r.data.retry&&++tries<5);btn.disabled=false;
 if(r.data&&r.data.ok&&r.data.email==='sent')toast('Reminder emailed');else alert(err(r,r.data&&r.data.email==='off'?'Student emails are switched off in Settings.':'Could not send.'))}

/* =================================================================================================
   Dashboard
   ================================================================================================= */
async function dashboardTab(){var B=body();TABS2.dash=dashboardTab;if(!TABC.dash)B.innerHTML='<h3>Dashboard</h3>'+skel(6);var r=await tabCache('dash',function(){return inv('pro_dashboard')});if(!onTab('db'))return;if(!r.data||!r.data.ok){B.innerHTML='<p>'+E(err(r,'Could not load the dashboard.'))+'</p>';return}var D=r.data;
 var month=new Date(D.today+'T00:00:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'});
 function tile(v,t,k,cls,go){return '<'+(go?'button type="button" data-go="'+go+'"':'div')+' class="adm-card sec-tile dash-tile'+(cls?' '+cls:'')+'"'+T(k)+'><b>'+v+'</b><span class="adm-mut">'+t+'</span></'+(go?'button':'div')+'>'}
 // R5 money gate: without record_payments / discounts_refunds the server sends only the head counts (no totals, charts or due lists)
 if(D.money===false){B.innerHTML='<h3>Dashboard</h3><p class="adm-mut">'+E(month)+' · Pakistan time · TEST records left out.</p>'+freshNote('dash')+'<div class="sec-tiles dash-tiles">'+
  tile(D.active,'active students','dbActive','','active')+tile(D.pending,'waiting for payment confirmation','dbPending',D.pending?'warn':'','pending')+tile(D.new_month,'new registrations this month','dbNew')+'</div>'+
  '<p class="adm-mut dash-nomoney">Fee totals, payments and due dates are shown only to staff who handle payments.</p>';
  B.querySelectorAll('[data-go]').forEach(function(b){b.onclick=function(){A.openFilter(b.dataset.go)}});return}
 var diff=D.collected_month-D.collected_prev;
 var max=Math.max.apply(null,D.months.map(function(m){return Math.abs(m.net)}).concat([1]));
 var chart='<div class="adm-card dash-chart"'+T('dbChart')+'><h4>Received per month</h4><div class="dash-bars">'+D.months.map(function(m){var h=Math.max(2,Math.round(100*Math.max(m.net,0)/max));return '<div class="dash-bar"><span class="dash-v">'+(m.net?num(Math.round(m.net/1000))+'k':'0')+'</span><i style="height:'+h+'%"></i><small>'+new Date(m.month+'-01T00:00:00').toLocaleDateString('en-GB',{month:'short'})+'</small></div>'}).join('')+'</div></div>';
 var meth=Object.keys(D.by_method);var mtot=meth.reduce(function(s,k){return s+D.by_method[k]},0);
 var methods='<div class="adm-card dash-chart"'+T('dbMethod')+'><h4>How it was paid ('+month+')</h4>'+(meth.length?'<ul class="dash-meth">'+meth.sort(function(a,b){return D.by_method[b]-D.by_method[a]}).map(function(k){var pc=Math.round(100*D.by_method[k]/(mtot||1));return '<li><span>'+E(A.P.METHODS[k]||k)+'</span><b>'+pk(D.by_method[k])+'</b><i style="width:'+pc+'%"></i></li>'}).join('')+'</ul>':'<p class="adm-mut">No payments yet this month.</p>')+'</div>';
 function lst(rows,kind){if(!rows.length)return '<p class="adm-mut">'+(kind==='od'?'Nobody is overdue.':'No payments due in the next 7 days.')+'</p>';
  return '<div class="adm-scroll"><table class="adm"><thead><tr><th>Student</th><th>Batch</th><th>Balance</th><th>'+(kind==='od'?'Was due':'Due')+'</th><th></th></tr></thead><tbody>'+rows.map(function(x){return '<tr><td data-l="Student"><button type="button" class="adm-lnk" data-open="'+E(x.student_id||x.name||'')+'"'+T('open')+'>'+E(x.name||'–')+'</button><small class="adm-mut adm-blk">'+E(x.student_id||'')+'</small></td><td data-l="Batch">'+E(x.batch||'–')+'</td><td data-l="Balance"><b>'+pk(x.balance)+'</b></td><td data-l="Due" class="adm-nw">'+E(d(x.due))+(kind==='od'?' <span class="adm-fee od">'+x.days+' day'+(x.days===1?'':'s')+' late</span>':'')+'</td><td class="adm-a" data-l="Remind">'+(x.has_phone?'<button type="button" class="btn sm adm-wa" data-wa="'+x.id+'"'+T('waRem')+'>WhatsApp</button>':'')+'<button type="button" class="btn outline sm" data-mr="'+x.id+'"'+T('mailRem')+'>Email reminder</button></td></tr>'}).join('')+'</tbody></table></div>'}
 B.innerHTML='<h3>Dashboard</h3><p class="adm-mut">'+E(month)+' · Pakistan time · TEST records left out'+(D.tests?' ('+D.tests+')':'')+'.</p>'+freshNote('dash')+'<div class="sec-tiles dash-tiles">'+
  tile(pk(D.collected_month),'received this month'+(D.collected_prev||D.collected_month?'<small class="adm-blk '+(diff>=0?'up':'down')+'">'+(diff>=0?'▲ ':'▼ ')+pk(Math.abs(diff))+' vs last month</small>':''),'dbCollected','ok')+
  tile(pk(D.outstanding),'still to be paid','dbOutstanding','','fee pending')+tile(D.overdue.length+' · '+pk(D.overdue_total),'overdue','dbOverdue',D.overdue.length?'warn':'','overdue')+tile(D.soon.length,'due in the next 7 days','dbSoon')+
  tile(D.pending,'waiting for payment confirmation','dbPending',D.pending?'warn':'','pending')+tile(D.active,'active students','dbActive','','active')+tile(D.new_month,'new registrations this month','dbNew')+(D.refunds_month?tile(pk(D.refunds_month),'refunded this month','dbRefunds'):'')+'</div>'+
  '<div class="dash-grid">'+chart+methods+'</div><section class="adm-card dash-list"><h4>'+lab('dbOverdue','Overdue')+'</h4>'+lst(D.overdue,'od')+'</section><section class="adm-card dash-list"><h4>'+lab('dbSoon','Due in the next 7 days')+'</h4>'+lst(D.soon,'soon')+'</section>';
 B.querySelectorAll('[data-go]').forEach(function(b){b.onclick=function(){A.openFilter(b.dataset.go)}});
 B.querySelectorAll('[data-wa]').forEach(function(b){b.onclick=function(){openWaReminder(+b.dataset.wa)}});B.querySelectorAll('[data-mr]').forEach(function(b){b.onclick=function(){mailReminder(+b.dataset.mr,b)}})}

/* =================================================================================================
   Batches, roster, attendance
   ================================================================================================= */
function suggestCode(course,start,slot,list,selfId){var k=COURSE(course).short_code||String(course||'').toUpperCase().slice(0,4);if(!start)return k;var c=k+'-'+start.slice(2,4)+start.slice(5,7);var taken=function(v){return list.some(function(b){return b.code===v&&b.id!==selfId})};if(!taken(c))return c;if(slot){var c2=c+'-'+slot.replace(':','');if(!taken(c2))return c2}for(var i=2;i<20;i++)if(!taken(c+'-'+i))return c+'-'+i;return c}
async function batchesTab(){var B=body();TABS2.batches=batchesTab;if(!BATCHES)B.innerHTML='<h3>Batches</h3>'+skel(4);var bs=await batches();if(!onTab('bt'))return;
 var by={},un={count:0};if(ADMIN){var cnt=await SE('batch_id,status').not('batch_id','is',null).neq('status','revoked');(cnt.data||[]).forEach(function(e){by[e.batch_id]=(by[e.batch_id]||0)+1});
 un=await SE('id',{count:'exact',head:true}).is('batch_id',null).in('status',['active','expired'])}else{var bc=await inv('pro_students',{mode:'batch_counts'});if(bc.data&&bc.data.ok){by=bc.data.by||{};un={count:bc.data.unassigned||0}}}
 var st={planned:'pp',running:'ok',finished:'',cancelled:'od'};
 B.innerHTML='<h3>Batches</h3>'+freshNote('batches')+'<p class="adm-mut">Each batch has a course, start date, class time (PKT), teacher and seats. Students keep their old batch code until you put them in a batch.'+(un.count?' <b>'+un.count+'</b> active student'+(un.count===1?' is':'s are')+' not in a batch yet.':'')+'</p><div class="adm-bar">'+(ADMIN||TEAMADMIN?'<button type="button" class="btn sm" id="bnew"'+T('bNew')+'>New batch</button>':'')+'<label class="adm-ck"><input type="checkbox" id="bold" title="Also show finished and cancelled batches."> Show finished and cancelled</label></div>'+
  (bs.length?'<div class="adm-cards bt-cards">'+bs.map(function(b){var n=by[b.id]||0,cap=b.capacity,pc=cap?Math.min(100,Math.round(100*n/cap)):0;return '<article class="adm-card bt-card'+(b.status==='finished'||b.status==='cancelled'?' bt-old':'')+'" data-b="'+b.id+'"><header class="adm-ch"><div class="adm-cid"><b class="adm-cn">'+E(b.code)+'</b><span class="adm-mut">'+E(cname(b.course_code))+'</span></div><div class="adm-tags"><span class="adm-fee '+(st[b.status]||'')+'"'+T('bStatus')+'>'+E(b.status)+'</span></div></header><dl class="adm-dl"><div class="adm-r"><dt>Starts</dt><dd>'+E(d(b.start_date))+(b.end_date?' → '+E(d(b.end_date)):'')+'</dd></div><div class="adm-r"><dt>Time</dt><dd>'+E(b.time_slot?SLOTS[b.time_slot]+' PKT':'–')+(b.days?' · '+E(b.days):'')+'</dd></div><div class="adm-r"><dt>Teacher</dt><dd>'+E(b.teacher||'–')+'</dd></div><div class="adm-r"><dt>Seats</dt><dd><span class="adm-nw">'+n+(cap?' of '+cap:'')+' taken</span>'+(cap?'<div class="adm-bar2'+(pc>=100?' full':'')+'"><span style="width:'+pc+'%"></span></div>':'')+'</dd></div>'+(b.notes?'<div class="adm-r"><dt>Notes</dt><dd>'+E(b.notes)+'</dd></div>':'')+'</dl><div class="adm-acts"><button type="button" class="btn sm" data-ba="roster"'+T('roster')+'>Roster ('+n+')</button>'+(can('attendance')?'<button type="button" class="btn outline sm" data-ba="att"'+T('attBtn')+'>Attendance</button>':'')+(ADMIN||TEAMADMIN?'<button type="button" class="btn outline sm" data-ba="edit"'+T('bEdit')+'>Edit</button>'+(n?'':'<button type="button" class="btn outline sm danger" data-ba="del"'+T('bDel')+'>Delete</button>'):'')+'</div></article>'}).join('')+'</div>':'<p class="adm-mut">No batches yet.'+(ADMIN||TEAMADMIN?' Click New batch to create the first one.':'')+'</p>'); var nb=B.querySelector('#bnew');if(nb)nb.onclick=function(){batchDlg(null,bs)};
 B.querySelectorAll('[data-ba]').forEach(function(btn){btn.onclick=async function(){var b=bs.find(function(y){return y.id===+btn.closest('[data-b]').dataset.b});var a=btn.dataset.ba;
  if(a==='edit')return batchDlg(b,bs);if(a==='roster')return rosterDlg(b);if(a==='att')return attendanceDlg(b);
  if(a==='del'){if(!confirm('Delete batch '+b.code+'? No students are in it.'))return;var r=await sb.from('batches').delete().eq('id',b.id);if(r.error)return alert(r.error.message);toast('Batch deleted');invalidate();batchesTab()}}})}
function batchDlg(b,list){var e=b||{status:'planned'};
 var g=dlg('<h3>'+(b?'Edit batch '+E(b.code):'New batch')+'</h3><div class="adm-grid2"><label class="adm-fl">Course<select name="course" required'+T('bCourse')+'>'+A.copts(e.course_code||'')+'</select></label><label class="adm-fl">Start date<input type="date" name="start" required value="'+E(e.start_date||'')+'"'+T('bStart')+'></label>'+
  '<label class="adm-fl">Class time (PKT)<select name="slot"'+T('bSlot')+'><option value="">Not set</option>'+Object.keys(SLOTS).map(function(k){return '<option value="'+k+'"'+(e.time_slot===k?' selected':'')+'>'+SLOTS[k]+'</option>'}).join('')+'</select></label><label class="adm-fl">Class days<input name="days" maxlength="40" value="'+E(e.days||'Mon–Fri')+'"'+T('bDays')+'></label>'+
  '<label class="adm-fl">Teacher<input name="teacher" maxlength="80" value="'+E(e.teacher||'')+'"'+T('bTeacher')+'></label><label class="adm-fl">Seats<input type="number" name="cap" min="1" max="500" value="'+E(e.capacity||'')+'"'+T('bCap')+'></label>'+
  '<label class="adm-fl">End date (optional)<input type="date" name="end" value="'+E(e.end_date||'')+'"'+T('bEnd')+'></label><label class="adm-fl">Status<select name="status"'+T('bStatus')+'>'+['planned','running','finished','cancelled'].map(function(s){return '<option'+(e.status===s?' selected':'')+'>'+s+'</option>'}).join('')+'</select></label></div>'+
  '<label class="adm-fl">Batch code<input name="code" required maxlength="24" pattern="[A-Z0-9][A-Z0-9\\-]{1,23}" value="'+E(e.code||'')+'" autocapitalize="characters"'+T('bCode')+'></label><p class="adm-mut" data-cs></p><label class="adm-fl">Notes (optional)<textarea name="notes" rows="2" maxlength="1000"'+T('bNotes')+'>'+E(e.notes||'')+'</textarea></label>');
 g.classList.add('adm-wide');var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]'),touched=!!b;ok.textContent=b?'Save batch':'Create batch';
 function sug(){if(touched)return;f.code.value=suggestCode(f.course.value,f.start.value,f.slot.value,list,b&&b.id);f.querySelector('[data-cs]').textContent=f.code.value?'Suggested from course + start month. You can change it.':''}
 f.code.addEventListener('input',function(){touched=true;f.code.value=f.code.value.toUpperCase().replace(/[^A-Z0-9-]/g,'')});['course','start','slot'].forEach(function(k){f[k].addEventListener('change',sug)});sug();
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();if(!f.reportValidity())return;if(f.end.value&&f.end.value<f.start.value){m.textContent='The end date is before the start date.';return}
  var row={code:f.code.value.trim(),course_code:f.course.value,start_date:f.start.value,end_date:f.end.value||null,time_slot:f.slot.value||null,days:f.days.value.trim()||null,teacher:f.teacher.value.trim()||null,capacity:f.cap.value?+f.cap.value:null,status:f.status.value,notes:f.notes.value.trim()||null};
  if(b&&row.code!==b.code&&!confirm('Rename '+b.code+' to '+row.code+'? Every student in this batch gets the new code (new documents will show it).'))return;
  ok.disabled=true;var r=b?await sb.from('batches').update(row).eq('id',b.id):await sb.from('batches').insert(row);ok.disabled=false;
  if(r.error){m.textContent=/batches_code_key|duplicate/.test(r.error.message)?'This batch code is already used. Pick another one.':/batches_code_check/.test(r.error.message)?'Use capital letters, numbers and dashes only (2 to 24 characters).':r.error.message;return}g.close();toast(b?'Batch saved':'Batch created');invalidate();batchesTab()}}
async function rosterDlg(b){var g=dlg('<h3>Roster · '+E(b.code)+'</h3><div data-r>'+skel(4)+'</div>');g.classList.add('adm-wide');var f=g.querySelector('form'),ok=f.querySelector('[value=ok]');ok.hidden=true;f.querySelector('[value=cancel]').textContent='Close';var changed=false;g.addEventListener('close',function(){if(changed&&location.hash==='#batches')batchesTab()});
 async function load(){var R=await Promise.all([enrList({cols:'id,full_name,student_id,status'+(money()?',balance_due':''),batch:b.id}),enrList({cols:'id,full_name,student_id,status,course_code',batch:'none',status:['active','expired','pending']})]);
  var ids=(R[0].data||[]).map(function(x){return x.id}),att={};if(ids.length){var a=await sb.from('attendance_summary').select('*').in('enrollment_id',ids);(a.data||[]).forEach(function(z){att[z.enrollment_id]=z})}
  var rows=R[0].data||[],free=(R[1].data||[]).filter(function(x){return x.course_code===b.course_code}),others=(R[1].data||[]).filter(function(x){return x.course_code!==b.course_code});
  g.querySelector('[data-r]').innerHTML='<p class="adm-mut">'+E(cname(b.course_code))+' · starts '+E(d(b.start_date))+(b.time_slot?' · '+E(SLOTS[b.time_slot])+' PKT':'')+(b.teacher?' · '+E(b.teacher):'')+' · '+rows.length+(b.capacity?' of '+b.capacity:'')+' seats taken</p>'+
   (rows.length?'<div class="adm-scroll"><table class="adm"><thead><tr><th>Student</th><th>Status</th>'+(money()?'<th>Balance</th>':'')+'<th>Attendance</th><th></th></tr></thead><tbody>'+rows.map(function(x){var z=att[x.id];return '<tr data-sid="'+x.id+'"><td data-l="Student"><button type="button" class="adm-lnk" data-open="'+E(x.student_id||x.full_name||'')+'"'+T('open')+'>'+E(x.full_name||x.email)+'</button><small class="adm-mut adm-blk">'+E(x.student_id||'')+'</small></td><td data-l="Status"><span class="adm-st st-'+x.status+'">'+x.status+'</span></td>'+(money()?'<td data-l="Balance">'+(x.balance_due>0?'<b>'+pk(x.balance_due)+'</b>':'<span class="adm-fee ok">Paid</span>')+'</td>':'')+'<td data-l="Attendance">'+(z&&z.pct!=null?z.pct+'% ('+z.marked+' classes)':'–')+'</td><td class="adm-a"><button type="button" class="btn outline sm" data-rm'+T('bRemove')+'>Remove</button></td></tr>'}).join('')+'</tbody></table></div>':'<p class="adm-mut">No students in this batch yet.</p>')+
   '<details class="adm-add2" open><summary'+T('bAdd')+'>Add students ('+free.length+' of this course without a batch)</summary>'+(free.length||others.length?'<div class="adm-pick">'+free.map(function(x){return '<label class="adm-ck"><input type="checkbox" value="'+x.id+'"> '+E(x.full_name||'–')+' <small class="adm-mut">'+E(x.student_id||'')+' · '+x.status+'</small></label>'}).join('')+(others.length?'<details><summary class="adm-mut" title="Students of other courses (for example after a course change).">Other courses ('+others.length+')</summary>'+others.map(function(x){return '<label class="adm-ck"><input type="checkbox" value="'+x.id+'"> '+E(x.full_name||'–')+' <small class="adm-mut">'+E(x.student_id||'')+' · '+E(cname(x.course_code))+'</small></label>'}).join('')+'</details>':'')+'</div><p><button type="button" class="btn sm" data-addsel title="Put the ticked students in this batch.">Add ticked students</button></p>':'<p class="adm-mut">Everyone is already in a batch.</p>')+'</details>'+
   '<p class="adm-acts"><button type="button" class="btn outline sm" data-print title="Open a printable class list with an empty attendance column.">Print class list</button></p>';
  var R2=g.querySelector('[data-r]');
  R2.querySelectorAll('[data-rm]').forEach(function(x){x.onclick=async function(){var sid=+x.closest('[data-sid]').dataset.sid;if(!confirm('Take this student out of '+b.code+'?'))return;if(await assignBatch([sid],null)){changed=true;load()}}});
  var ad=R2.querySelector('[data-addsel]');if(ad)ad.onclick=async function(){var ids2=[].map.call(R2.querySelectorAll('.adm-pick input:checked'),function(c){return +c.value});if(!ids2.length)return alert('Tick at least one student.');if(await assignBatch(ids2,b.id)){changed=true;load()}};
  R2.querySelector('[data-print]').onclick=function(){var w=window.open('','_blank');if(!w)return;w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>'+E(b.code)+' class list</title><style>body{font:14px system-ui,sans-serif;margin:24px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #999;padding:6px;text-align:left}th{background:#eef3ef}@media print{button{display:none}}</style></head><body><h2>'+E(b.code)+' · '+E(cname(b.course_code))+'</h2><p>'+E(d(b.start_date))+(b.time_slot?' · '+E(SLOTS[b.time_slot])+' PKT':'')+(b.teacher?' · Teacher: '+E(b.teacher):'')+'</p><table><tr><th>#</th><th>Student</th><th>Student ID</th>'+'<th style="width:9%"></th>'.repeat(6)+'</tr>'+rows.map(function(x,i){return '<tr><td>'+(i+1)+'</td><td>'+E(x.full_name||'')+'</td><td>'+E(x.student_id||'')+'</td>'+'<td></td>'.repeat(6)+'</tr>'}).join('')+'</table><p><button onclick="print()">Print</button></p></body></html>');w.document.close()}}
 load()}
async function attendanceDlg(b){var g=dlg('<h3>Attendance · '+E(b.code)+'</h3><div data-a>'+skel(4)+'</div>');g.classList.add('adm-wide');var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Save attendance';f.querySelector('[value=cancel]').textContent='Close';
 var R=await Promise.all([enrList({cols:'id,full_name,student_id,status',batch:b.id,notRevoked:true}),sb.from('class_sessions').select('*').eq('batch_id',b.id).order('session_date',{ascending:false})]);var S=R[0].data||[],SS=R[1].data||[],cur=null,marks={};
 var box=g.querySelector('[data-a]');if(!S.length){box.innerHTML='<p class="adm-mut">Put students in this batch first (Roster).</p>';ok.hidden=true;return}
 async function pick(date){cur=SS.find(function(s){return s.session_date===date})||null;marks={};if(cur){var a=await sb.from('attendance').select('*').eq('session_id',cur.id);(a.data||[]).forEach(function(z){marks[z.enrollment_id]=z.status})}draw(date)}
 function draw(date){box.innerHTML='<div class="adm-bar"><label class="adm-mut adm-nw adm-stk">Class date <input type="date" name="sd" value="'+E(date)+'" max="'+today()+'"'+T('sessDate')+'></label>'+(SS.length?'<label class="adm-mut adm-nw adm-stk">Past classes <select name="past" title="Open a class you already marked.">'+'<option value="">Pick…</option>'+SS.map(function(s){return '<option value="'+s.session_date+'"'+(s.session_date===date?' selected':'')+'>'+E(d(s.session_date))+(s.status==='cancelled'?' (cancelled)':'')+'</option>'}).join('')+'</select></label>':'')+'<label class="adm-mut adm-nw adm-stk">Class status <select name="sst"'+T('sessStatus')+'><option value="held">held</option><option value="cancelled"'+(cur&&cur.status==='cancelled'?' selected':'')+'>cancelled</option></select></label></div><label class="adm-fl">Topic (optional)<input name="topic" maxlength="200" value="'+E(cur&&cur.topic||'')+'"'+T('sessTopic')+'></label>'+
  '<p><button type="button" class="btn outline sm" data-allp'+T('allP')+'>Everyone present</button> <span class="adm-mut">'+(cur?'Saved class. Change marks and save again.':'New class: not saved yet.')+'</span></p><div class="adm-scroll"><table class="adm att"><thead><tr><th>Student</th><th'+T('attMark')+'>Mark</th></tr></thead><tbody>'+S.map(function(x){var v=marks[x.id]||'';return '<tr data-e="'+x.id+'"><td>'+E(x.full_name||'')+'<small class="adm-mut adm-blk">'+E(x.student_id||'')+'</small></td><td><div class="att-seg" role="radiogroup" aria-label="Attendance for '+E(x.full_name||'')+'">'+[['present','P'],['late','L'],['absent','A'],['excused','E']].map(function(o){return '<label class="att-'+o[0]+'" title="'+o[0]+'"><input type="radio" name="m'+x.id+'" value="'+o[0]+'"'+(v===o[0]?' checked':'')+'><span>'+o[1]+'</span></label>'}).join('')+'</div></td></tr>'}).join('')+'</tbody></table></div>';
  box.querySelector('[name=sd]').onchange=function(){pick(this.value)};var ps=box.querySelector('[name=past]');if(ps)ps.onchange=function(){if(this.value)pick(this.value)};box.querySelector('[data-allp]').onclick=function(){box.querySelectorAll('input[value=present]').forEach(function(r){r.checked=true})}}
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();var date=box.querySelector('[name=sd]').value;if(!date){m.textContent='Pick the class date.';return}
  var st=box.querySelector('[name=sst]').value,rows=[];S.forEach(function(x){var r=box.querySelector('input[name=m'+x.id+']:checked');if(r)rows.push({enrollment_id:x.id,status:r.value})});
  if(st==='held'&&rows.length<S.length&&!confirm((S.length-rows.length)+' student(s) have no mark. Save anyway?'))return;ok.disabled=true;m.textContent='Saving…';
  /* QA2: one call saves the class and every mark together and writes ONE activity line for the save */
  var s1=await sb.rpc('attendance_save',{p_batch:b.id,p_date:date,p_topic:box.querySelector('[name=topic]').value.trim()||null,p_status:st,p_marks:rows});
  if(s1.error||!s1.data){ok.disabled=false;m.textContent=String(s1.error&&s1.error.message||'Could not save.').replace(/^DFA: /,'');return}
  ok.disabled=false;m.textContent='';g.close();toast('Attendance saved for '+b.code+' on '+d(date))};
 pick(today())}

/* =================================================================================================
   Reminders + email log
   ================================================================================================= */
async function remindersTab(){var B=body();TABS2.rem=remindersTab;if(!TABC.rem)B.innerHTML='<h3>Fee reminders</h3>'+skel(5);var r=await tabCache('rem',function(){return inv('pro_reminders')});if(!onTab('rm'))return;if(!r.data||!r.data.ok){B.innerHTML='<p>'+E(err(r,'Could not load.'))+'</p>';return}var D=r.data,o=D.offsets;
 function word(x){return +x===0?'on the due date':+x<0?(-x)+' day'+(x==-1?'':'s')+' before':x+' day'+(x==1?'':'s')+' after'}
 B.innerHTML='<h3>Fee reminders</h3>'+freshNote('rem')+(!D.emails?'<p class="adm-warnbox">Student emails are switched <b>OFF</b> in Settings, so no automatic reminders go out right now.</p>':'')+
  '<div class="adm-card"><h4>'+lab('remSched','Schedule')+'</h4><p>Three automatic emails per open installment: <b>'+word(o[0])+'</b>, <b>'+word(o[1])+'</b> and <b>'+word(o[2])+'</b>. Each goes out once, at about 10:00 AM PKT. They stop when the balance is paid, when a student is paused, and for TEST records.</p>'+
  (ADMIN?'<form class="adm-bar" id="rmf"><label class="adm-mut adm-nw">1st <input type="number" name="a" min="-30" max="60" value="'+o[0]+'" style="width:70px"'+T('remSched')+'></label><label class="adm-mut adm-nw">2nd <input type="number" name="b" min="-30" max="60" value="'+o[1]+'" style="width:70px"'+T('remSched')+'></label><label class="adm-mut adm-nw">3rd <input type="number" name="c" min="-30" max="60" value="'+o[2]+'" style="width:70px"'+T('remSched')+'></label><span class="adm-mut">days from the due date</span><button class="btn outline sm" title="Save the new schedule. It applies from the next daily run.">Save schedule</button><span class="adm-mut" data-rmm role="status"></span></form>':'')+'</div>'+
  '<h4>Students with an open balance ('+D.rows.length+')</h4>'+(D.money===false?'<p class="adm-mut">Amounts and due dates are shown only to staff who handle payments.</p>':'')+(D.rows.length?'<div class="adm-scroll"><table class="adm"><thead><tr><th>Student</th>'+(D.money!==false?'<th>Balance</th><th>Due</th><th>Sent</th>':'')+'<th>Last reminder</th><th>Next reminder</th><th></th></tr></thead><tbody>'+D.rows.map(function(x){return '<tr data-id="'+x.id+'"'+(x.test?' class="is-hidden"':'')+'><td data-l="Student"><button type="button" class="adm-lnk" data-open="'+E(x.student_id||x.name||'')+'"'+T('open')+'>'+E(x.name||'–')+'</button><small class="adm-mut adm-blk">'+E(x.student_id||'')+(x.test?' · TEST':'')+'</small></td>'+(D.money!==false?'<td data-l="Balance"><b>'+pk(x.balance)+'</b></td><td data-l="Due" class="adm-nw">'+E(d(x.due)||'–')+(x.due&&x.due<D.today?' <span class="adm-fee od">late</span>':'')+'</td><td data-l="Sent">'+x.stage+' of 3</td>':'')+'<td data-l="Last">'+(x.last?E(dt(x.last.created_at))+'<br>'+mailSt(x.last):'–')+'</td><td data-l="Next">'+(x.paused?'<span class="adm-tag">Paused'+(x.paused_until?' until '+E(d(x.paused_until)):'')+'</span>'+(x.pause_reason?'<small class="adm-mut adm-blk">'+E(x.pause_reason)+'</small>':''):x.test?'<span class="adm-mut">TEST: none</span>':x.next?E(d(x.next.date))+' <small class="adm-mut">(#'+x.next.stage+')</small>':x.status!=='active'?'<span class="adm-mut">Access expired: none</span>':!D.emails?'<span class="adm-mut">Emails off</span>':'<span class="adm-mut">All sent</span>')+'</td><td class="adm-a"><button type="button" class="btn outline sm" data-rs'+T('remSend')+' aria-label="Email a fee reminder now to '+E(x.name||'this student')+'">Email reminder now</button><button type="button" class="btn outline sm" data-rp="'+(x.paused?0:1)+'"'+T(x.paused?'resumeRem':'pauseRem')+'>'+(x.paused?'Resume':'Pause')+'</button></td></tr>'}).join('')+'</tbody></table></div>':'<p class="adm-mut">Nobody has an open balance.</p>')+
  '<h4>'+lab('elog','Email log')+'</h4><div class="adm-bar"><label class="adm-ck"'+T('elogProb')+'><input type="checkbox" id="elp"> Problems only</label><select id="elk" class="adm-q" aria-label="Kind of email" title="Show only one kind of email."><option value="">All emails</option><option value="reminder">Reminders</option><option value="welcome">Welcome</option><option value="payment">Payment receipts</option><option value="resend">Resent documents</option><option value="certificate">Certificates</option><option value="adjustment">Discount / refund receipts</option><option value="docs">Document errors</option></select></div><div id="ell">'+skel(3)+'</div><p class="adm-mut">Delivered / Bounced appears once the email provider reports it (needs the Resend webhook, set up by an admin). Until then emails show as Sent.</p>';
 var fm=B.querySelector('#rmf');if(fm)fm.onsubmit=async function(ev){ev.preventDefault();var v=[fm.a.value,fm.b.value,fm.c.value].join(','),mm=fm.querySelector('[data-rmm]');mm.textContent='Saving…';var x=await inv('pro_reminder_settings',{offsets:v});mm.textContent=x.data&&x.data.ok?'Saved.':err(x,'Could not save.');if(x.data&&x.data.ok)remindersTab()};
 B.querySelectorAll('[data-rs]').forEach(function(b){b.onclick=function(){mailReminder(+b.closest('[data-id]').dataset.id,b)}});
 B.querySelectorAll('[data-rp]').forEach(function(b){b.onclick=async function(){var id=+b.closest('[data-id]').dataset.id;if(b.dataset.rp==='1')return pauseDlg({id:id,full_name:b.closest('tr').querySelector('.adm-lnk').textContent},remindersTab);var x=await sb.from('student_fee_pause').upsert({enrollment_id:id,reminders_paused:false},{onConflict:'enrollment_id'});if(x.error)return alert(x.error.message);toast('Fee reminders resumed');remindersTab()}});
 async function log(){var L=B.querySelector('#ell');var x=await inv('pro_email_log',{status:B.querySelector('#elp').checked?'problem':'',kind:B.querySelector('#elk').value,limit:200});if(!x.data||!x.data.ok){L.textContent=err(x,'Could not load.');return}
  L.innerHTML=x.data.rows.length?'<div class="adm-scroll"><table class="adm"><thead><tr><th>When (PKT)</th><th>Student</th><th>Email</th><th>Status</th>'+(ADMIN?'<th></th>':'')+'</tr></thead><tbody>'+x.data.rows.map(function(l){return '<tr data-log="'+l.id+'"><td class="adm-nw">'+E(dt(l.created_at))+'</td><td>'+(l.student?'<button type="button" class="adm-lnk" data-open="'+E(l.student.student_id||l.student.full_name||'')+'"'+T('open')+'>'+E(l.student.full_name||'')+'</button><small class="adm-mut adm-blk">'+E(l.student.student_id||'')+'</small>':'–')+'</td><td>'+E(MAILK[String(l.kind).replace(/-\d+$/,'')]||l.kind)+(l.items&&l.items.length?' · '+E(l.items.filter(function(i){return !/^ADJ:/.test(i)}).join(', ')):'')+'</td><td>'+mailSt(l)+'</td>'+(ADMIN?'<td class="adm-a"><button type="button" class="btn outline sm" data-resend="'+l.id+'" title="Send this email to the student again. A new line is added to this log.">Resend</button></td>':'')+'</tr>'}).join('')+'</tbody></table></div>':'<p class="adm-mut">No emails found.</p>'}
 B.querySelector('#elp').onchange=log;B.querySelector('#elk').onchange=log;log();
 B.querySelector('#ell').addEventListener('click',async function(ev){var b=ev.target.closest('[data-resend]');if(!b)return;var tr=b.closest('tr'),who=tr.children[1].textContent.trim(),what=tr.children[2].textContent.trim();
  if(!confirm('Send this email again?\n\nStudent: '+who+'\nEmail: '+what))return;b.disabled=true;b.textContent='Sending…';var r,tries=0;do{r=await inv('email_resend',{log_id:+b.dataset.resend})}while(r.data&&r.data.retry&&++tries<5);b.disabled=false;b.textContent='Resend';
  if(r.data&&r.data.ok&&(r.data.email==='sent'||r.data.email===undefined))toast('Email sent again');else alert(err(r,r.data&&r.data.email==='off'?'Student emails are switched off in Settings.':'Could not send.'));log()})}
var MAILK={welcome:'Welcome + documents',payment:'Payment receipt',reminder:'Fee reminder','reminder-manual':'Fee reminder (by hand)',resend:'Documents resent',certificate:'Certificate',adjustment:'Discount / refund receipt',docs:'Documents'};

/* =================================================================================================
   Data check (admin): duplicates, missing details, test records and test logins
   ================================================================================================= */
var TESTLIKE=/\b(test|testing|demo|dummy|sample|asdf|qwerty|xyz)\b|^(abc|aaa+|xxx+)$/i;
function normPhone(p){var s=String(p||'').replace(/\D+/g,'');if(s.indexOf('00')===0)s=s.slice(2);if(s.length===11&&s[0]==='0')s='92'+s.slice(1);else if(s.length===10&&s[0]==='3')s='92'+s;return s.length>=10?s:''}
function normName(n){return String(n||'').toLowerCase().replace(/[^a-z\u0600-\u06ff]+/g,' ').trim()}
async function dataCheckTab(){var B=body();B.innerHTML='<h3>Data check</h3>'+skel(5);
 var R=await Promise.all([sb.from('enrollments').select('id,full_name,student_id,email,phone,course_code,status,fee_total,balance_due,due_date,batch_id,created_at').order('created_at',{ascending:false}).limit(5000),sb.from('student_meta').select('enrollment_id,is_test'),inv('pro_accounts')]);
 if(R[0].error){B.textContent=R[0].error.message;return}var X=R[0].data||[],TS={};(R[1].data||[]).forEach(function(m){if(m.is_test)TS[m.enrollment_id]=1});var ACC=(R[2].data&&R[2].data.ok&&R[2].data.rows)||[],me2=R[2].data&&R[2].data.me;var t=today();
 var groups=[];function grp(key,title,hint,rows,why){if(rows.length)groups.push({key:key,title:title,hint:hint,rows:rows,why:why})}
 function dupBy(fn){var m={};X.forEach(function(x){var k=fn(x);if(k)(m[k]=m[k]||[]).push(x)});var out=[];Object.keys(m).forEach(function(k){if(m[k].length>1)out=out.concat(m[k].map(function(x){return Object.assign({_g:k},x)}))});return out}
 grp('phone','Same mobile number on more than one registration','Often the same person registered twice, or a parent used one number for two children.',dupBy(function(x){return normPhone(x.phone)}),function(x){return 'Same number as '+(X.filter(function(y){return y.id!==x.id&&normPhone(y.phone)===x._g}).map(function(y){return y.student_id||y.full_name}).join(', '))});
 grp('email','Same email on more than one registration','The same email registered more than once.',dupBy(function(x){return String(x.email||'').trim().toLowerCase()}),function(x){return 'Same email as '+(X.filter(function(y){return y.id!==x.id&&String(y.email||'').trim().toLowerCase()===x._g}).map(function(y){return y.student_id||y.full_name}).join(', '))});
 grp('name','Same name on more than one registration','Could be a duplicate, or two people with the same name. Check phone and email.',dupBy(function(x){var n=normName(x.full_name);return n.split(' ').length>1?n:''}),function(){return 'Same name'});
 grp('missing','Missing details','Name, mobile number or course is empty.',X.filter(function(x){return !String(x.full_name||'').trim()||!normPhone(x.phone)||!x.course_code}),function(x){return 'Missing: '+[!String(x.full_name||'').trim()&&'name',!normPhone(x.phone)&&(x.phone?'valid mobile number':'mobile number'),!x.course_code&&'course'].filter(Boolean).join(', ')});
 grp('nofee','Active without a fee','Active students with no total fee saved. The dashboard and reminders cannot work for them.',X.filter(function(x){return x.status==='active'&&!(x.fee_total>0)}),function(){return 'No total fee'});
 grp('oldpending','Pending for more than 14 days','Registrations still waiting for payment after two weeks. Follow up or remove them.',X.filter(function(x){return x.status==='pending'&&Date.now()-Date.parse(x.created_at)>14*864e5}),function(x){return 'Registered '+d(x.created_at)});
 grp('late30','Overdue more than 30 days','Balance still open a month after the due date.',X.filter(function(x){return (x.status==='active'||x.status==='expired')&&x.balance_due>0&&x.due_date&&(Date.parse(t)-Date.parse(x.due_date))>30*864e5}),function(x){return pk(x.balance_due)+' due since '+d(x.due_date)});
 grp('nobatch','Active without a batch','Put them in a batch in the Batches tab or on the student card.',X.filter(function(x){return x.status==='active'&&!x.batch_id}),function(){return 'No batch'});
 grp('testlike','Looks like a test record','The name or email contains words like "test" or "demo". Mark it TEST if it is not a real student.',X.filter(function(x){return !TS[x.id]&&(TESTLIKE.test(x.full_name||'')||TESTLIKE.test(String(x.email||'').split('@')[0]))}),function(){return 'Test-like name or email'});
 var tests=X.filter(function(x){return TS[x.id]});
 // accounts
 var accDup=(function(){var m={};ACC.forEach(function(a){var k=normPhone(a.phone);if(k)(m[k]=m[k]||[]).push(a)});var o=[];Object.keys(m).forEach(function(k){if(m[k].length>1)o=o.concat(m[k])});return o})();
 var accName=(function(){var m={};ACC.forEach(function(a){var k=normName(a.full_name);if(k&&k.indexOf(' ')>0)(m[k]=m[k]||[]).push(a)});var o=[];Object.keys(m).forEach(function(k){if(m[k].length>1)o=o.concat(m[k])});return o})();
 var accTest=ACC.filter(function(a){return a.is_test||TESTLIKE.test(a.username||'')||TESTLIKE.test(a.full_name||'')||TESTLIKE.test(String(a.email||'').split('@')[0])});
 var priv=privacyOn();
 function srow(x,why,sel){return '<tr data-id="'+x.id+'"><td>'+(sel?'<input type="checkbox" class="dq-ck" value="'+x.id+'" aria-label="Select '+E(x.full_name||'')+'">':'')+'</td><td data-l="Student"><button type="button" class="adm-lnk" data-open="'+E(x.student_id||x.email||x.full_name||'')+'"'+T('open')+'>'+E(x.full_name||'(no name)')+'</button><small class="adm-mut adm-blk">'+E(x.student_id||'')+(TS[x.id]?' · <b>TEST</b>':'')+'</small></td><td data-l="Contact">'+mask(x.email,'email')+(x.phone?'<br>'+mask(x.phone,'phone'):'')+'</td><td data-l="Status"><span class="adm-st st-'+x.status+'">'+x.status+'</span></td><td data-l="Why">'+E(why)+'</td><td class="adm-a">'+(TS[x.id]?'<button type="button" class="btn outline sm" data-dq="untest"'+T('unmarkTest')+'>Remove TEST</button>':'<button type="button" class="btn outline sm" data-dq="test"'+T('markTest')+'>Mark TEST</button>')+'</td></tr>'}
 function stable(rows,why,sel){return '<div class="adm-scroll"><table class="adm"><thead><tr><th></th><th>Student</th><th>Contact</th><th>Status</th><th>Why</th><th></th></tr></thead><tbody>'+rows.map(function(x){return srow(x,why(x),sel)}).join('')+'</tbody></table></div>'}
 function arow(a){var self=a.id===me2;return '<tr data-u="'+E(a.id)+'"><td data-l="Login"><b>'+E(a.username||'–')+'</b><small class="adm-mut adm-blk">'+E(a.full_name||'')+(a.is_test?' · <b>TEST</b>':'')+'</small></td><td data-l="Contact">'+mask(a.email,'email')+(a.phone?'<br>'+mask(a.phone,'phone'):'')+'</td><td data-l="Role">'+E(a.role)+'</td><td data-l="Students">'+(a.enrolled.length?E(a.enrolled.join(', ')):'<span class="adm-mut">none</span>')+'</td><td class="adm-a">'+(self||a.role==='admin'?'':'<button type="button" class="btn outline sm" data-ac="test" data-on="'+(a.is_test?0:1)+'"'+T('acctTest')+'>'+(a.is_test?'Remove TEST':'Mark TEST')+'</button>'+(a.is_test?'<button type="button" class="btn outline sm danger" data-ac="del"'+T('acctDel')+'>Delete login</button>':''))+'</td></tr>'}
 function atable(rows){return '<div class="adm-scroll"><table class="adm"><thead><tr><th>Login</th><th>Contact</th><th>Role</th><th>Students</th><th></th></tr></thead><tbody>'+rows.map(arow).join('')+'</tbody></table></div>'}
 var issues=groups.reduce(function(s,g){return s+g.rows.length},0);
 B.innerHTML='<h3>Data check</h3><p class="adm-mut">Checks '+X.length+' registrations and '+ACC.length+' logins. Nothing is changed until you click a button. Only records marked TEST can be deleted, and every action is saved in the activity log.</p><div class="adm-bar"><button type="button" class="btn outline sm" id="dqrun"'+T('dqRun')+'>Check again</button><span>'+(issues?'<b>'+issues+'</b> things to look at':'No problems found')+'</span></div>'+
  groups.map(function(g){return '<details class="adm-card dq-grp" open><summary><b>'+E(g.title)+'</b> <span class="adm-fee pp">'+g.rows.length+'</span></summary><p class="adm-mut">'+E(g.hint)+'</p>'+stable(g.rows,g.why,false)+'</details>'}).join('')+
  '<details class="adm-card dq-grp" open><summary><b>TEST records</b> <span class="adm-fee">'+tests.length+'</span></summary><p class="adm-mut">Records marked TEST are left out of the dashboard, exports and reminders. Tick the ones to delete for good (their documents in the website storage are deleted too; files in Google Drive are not touched).</p>'+(tests.length?stable(tests,function(){return 'Marked TEST'},true)+'<p><button type="button" class="btn sm danger" id="dqdel"'+T('delTest')+'>Delete ticked TEST records</button></p>':'<p class="adm-mut">No records are marked TEST. Open a student card → More actions → Mark as TEST.</p>')+'</details>'+
  (accDup.length?'<details class="adm-card dq-grp" open><summary><b>Logins with the same mobile number</b> <span class="adm-fee pp">'+accDup.length+'</span></summary>'+atable(accDup)+'</details>':'')+
  (accName.length?'<details class="adm-card dq-grp"><summary><b>Logins with the same name</b> <span class="adm-fee pp">'+accName.length+'</span></summary>'+atable(accName)+'</details>':'')+
  '<details class="adm-card dq-grp" open><summary><b>Test logins</b> <span class="adm-fee">'+accTest.length+'</span></summary><p class="adm-mut">Website logins that are marked TEST or look like tests. A login can only be deleted after it is marked TEST, and only if all its registrations are TEST too.</p>'+(accTest.length?atable(accTest):'<p class="adm-mut">None found.</p>')+'</details>';
 B.querySelector('#dqrun').onclick=dataCheckTab;
 B.querySelectorAll('[data-dq]').forEach(function(b){b.onclick=async function(){var id=+b.closest('[data-id]').dataset.id,on=b.dataset.dq==='test',x=X.find(function(y){return y.id===id});if(!x)return;await testMark(x,on,dataCheckTab)}});
 var del=B.querySelector('#dqdel');if(del)del.onclick=async function(){var ids=[].map.call(B.querySelectorAll('.dq-ck:checked'),function(c){return +c.value});if(!ids.length)return alert('Tick the TEST records to delete.');
  var names=ids.map(function(i){var x=X.find(function(y){return y.id===i});return '<li>'+E(x.full_name||x.email)+(x.student_id?' ('+E(x.student_id)+')':'')+'</li>'}).join('');
  var c=await confirmDlg({title:'Delete '+ids.length+' TEST record'+(ids.length===1?'':'s'),html:'<p>These records, their payments, notes and attendance, and their documents in website storage will be deleted for good:</p><ul>'+names+'</ul>',word:'DELETE',reason:true,ok:'Delete for good'});if(!c)return;
  var r=await runIn(c,function(){return inv('pro_delete_test',{ids:ids,confirm:c.word,reason:c.reason})});if(r){toast(r.data.deleted+' TEST record'+(r.data.deleted===1?'':'s')+' deleted');invalidate();dataCheckTab()}};
 wireAcct(B,ACC,dataCheckTab)}
function wireAcct(B,ACC,again){
 B.querySelectorAll('[data-ac=test]').forEach(function(b){b.onclick=async function(){var u=b.closest('[data-u]').dataset.u,on=b.dataset.on==='1';if(!confirm(on?'Mark this login as TEST?':'Remove the TEST mark from this login?'))return;b.disabled=true;var r=await inv('pro_account_test',{user_id:u,on:on});if(!(r.data&&r.data.ok)){b.disabled=false;return alert(err(r,'Could not save.'))}toast(on?'Login marked TEST':'TEST mark removed');again()}});
 B.querySelectorAll('[data-ac=del]').forEach(function(b){b.onclick=async function(){var u=b.closest('[data-u]').dataset.u,a=ACC.find(function(y){return y.id===u});if(!a)return;var who='<b>'+E(a.full_name||'(no name)')+'</b> <span class="adm-mut">('+E([a.username,a.email].filter(Boolean).join(' · ')||'no username')+')</span>';
  /* R7: show the display name as well as the username / email, so the right TEST login is deleted */
  var c=await confirmDlg({title:'Delete TEST login',html:'<p>The website login '+who+' will be deleted for good. Its registrations are not deleted here.</p>',word:'DELETE',reason:true,ok:'Delete login'});if(!c)return;if(await runIn(c,function(){return inv('pro_account_delete',{user_id:u,confirm:c.word,reason:c.reason})})){toast('Login deleted');again()}}})}

/* =================================================================================================
   Accounts (admin): roles, TEST logins, device reset, masked contacts
   ================================================================================================= */
async function accountsTab(){var B=body();B.innerHTML='<h3>Accounts</h3>'+skel(5);var r=await inv('pro_accounts',{scope_branch:0});if(!r.data||!r.data.ok){B.innerHTML='<p>'+E(err(r,'Could not load the accounts.'))+'</p>';return}var L=r.data.rows,me2=r.data.me,priv=privacyOn();
 var cnt={user:0,staff:0,admin:0};L.forEach(function(a){cnt[a.role]=(cnt[a.role]||0)+1});
 B.innerHTML=(TEAMADMIN?'<h3>Your team</h3>'+myLinkCard(A.team)+'<p class="adm-mut">'+L.length+' team member'+(L.length===1?'':'s')+'. You see only the teachers and staff you added. Emails':'<h3>Accounts</h3><p class="adm-mut">'+L.length+' website logins: '+cnt.admin+' admin, '+cnt.staff+' staff, '+cnt.user+' users. Admins of their own team are managed on the Admins tab. Emails')+' and phone numbers are hidden; click one to see it. For each staff member you choose what they may do; new staff start with everything off.</p><div class="adm-bar adm-staff-add"><button type="button" class="btn" id="acadd"'+T('addStaff')+'>Add a staff member</button></div><div class="adm-bar"><span id="acnt">'+L.length+' accounts</span><input type="search" id="acq" class="adm-q" placeholder="Search username, name, email, phone, country" aria-label="Search accounts"'+T('acctQ')+'><select id="acr" class="adm-q" aria-label="Role"'+T('roleF')+'><option value="">All roles</option><option value="admin">Admins</option><option value="staff">Staff</option><option value="user">Users</option></select><label class="adm-ck"'+T('testF')+'><input type="checkbox" id="act"> TEST only</label></div>'+
  '<div class="adm-scroll"><table class="adm"><thead><tr><th>Login</th><th>Contact</th><th>Country</th><th>Joined</th><th>Last sign-in (PKT)</th><th>Students</th><th>Role</th><th></th></tr></thead><tbody>'+L.map(function(a){var self=a.id===me2;return '<tr data-u="'+E(a.id)+'" data-r="'+E(a.role)+'" data-t="'+(a.is_test?1:0)+'" data-q="'+E([a.username,a.full_name,a.email,a.phone,a.country].join(' ').toLowerCase())+'"'+(a.is_test?' class="is-hidden"':'')+'><td data-l="Login"><b>'+E(a.username||'–')+'</b>'+(self?' <span class="adm-tag">you</span>':'')+(a.is_test?' <span class="adm-tag">TEST</span>':'')+(a.role==='staff'&&a.disabled?' <span class="adm-tag"'+T('staffDisable')+'>Disabled</span>':'')+(a.pending_invite?' <span class="adm-tag"'+T('invitePending')+'>Invite pending</span>'+(a.invite_sent_at?'<small class="adm-mut adm-blk" data-isent>Last invite sent '+E(tm(a.invite_sent_at))+' PKT</small>':''):'')+'<small class="adm-mut adm-blk">'+E(a.full_name||'')+'</small>'+(!TEAMADMIN&&a.branch_name&&!a.admin_of?'<small class="adm-mut adm-blk" data-team>Team: '+E(a.branch_name==='Owner'?'yours':a.branch_name)+'</small>':'')+'</td><td data-l="Contact">'+mask(a.email,'email')+(a.confirmed?'':' <small class="adm-mut">(not confirmed)</small>')+(a.phone?'<br>'+mask(a.phone,'phone'):'')+'</td><td data-l="Country">'+E(a.country||'')+'</td><td data-l="Joined" class="adm-nw">'+E(d(a.created_at))+'</td><td data-l="Last sign-in" class="adm-nw">'+E(a.last_sign_in_at?dt(a.last_sign_in_at):'never')+'</td><td data-l="Students">'+(a.enrolled.length?E(a.enrolled.join(', ')):'<span class="adm-mut">–</span>')+'</td><td data-l="Role">'+(self||TEAMADMIN||a.admin_of?'<b>'+E(a.admin_of?'admin · '+a.admin_of.name:a.role)+'</b>':'<select class="adm-q" data-role aria-label="Role of '+E(a.username||'')+'"'+T('roleSel')+'>'+['user','staff','admin'].map(function(x){return '<option'+(a.role===x?' selected':'')+'>'+x+'</option>'}).join('')+'</select>')+'</td><td class="adm-a">'+(a.role==='staff'&&!a.admin_of?'<button type="button" class="btn outline sm" data-ac="perms"'+T('staffPerms')+'>Permissions</button>':'')+(a.pending_invite?'<button type="button" class="btn outline sm" data-ac="resend"'+T('inviteResend')+'>Resend invite</button><small class="adm-mut adm-blk" data-rmsg role="status" aria-live="polite">'+(a.resend_in>0?'You can send a new invite in '+Math.ceil(a.resend_in/60)+' min.':'')+'</small>':'')+(TEAMADMIN?'':'<button type="button" class="btn outline sm" data-dev title="Sign this account out of the online book reader on all devices, so the student can use up to 2 new devices.">Reset devices</button>')+(self||a.role==='admin'||TEAMADMIN?'':'<button type="button" class="btn outline sm" data-ac="test" data-on="'+(a.is_test?0:1)+'"'+T('acctTest')+'>'+(a.is_test?'Remove TEST':'Mark TEST')+'</button>'+(a.is_test?'<button type="button" class="btn outline sm danger" data-ac="del"'+T('acctDel')+'>Delete</button>':''))+'</td></tr>'}).join('')+'</tbody></table></div><p class="adm-mut" id="acnone" hidden>No matching accounts.</p>';
 var q=B.querySelector('#acq'),rs=B.querySelector('#acr'),tt=B.querySelector('#act');function f(){var s=q.value.trim().toLowerCase(),n=0;B.querySelectorAll('tr[data-u]').forEach(function(tr){var ok=(!s||tr.dataset.q.indexOf(s)>=0)&&(!rs.value||tr.dataset.r===rs.value)&&(!tt.checked||tr.dataset.t==='1');tr.hidden=!ok;if(ok)n++});B.querySelector('#acnt').textContent=(n===L.length?'':n+' of ')+L.length+' accounts';B.querySelector('#acnone').hidden=!!n}
 q.oninput=f;rs.onchange=f;tt.onchange=f;
 B.querySelectorAll('[data-role]').forEach(function(s){var was=s.value;s.onchange=async function(){var u=s.closest('[data-u]').dataset.u,a=L.find(function(y){return y.id===u}),to=s.value;
  var msg=to==='admin'?'Make '+(a.username||'this user')+' an ADMIN? Admins can do everything, including revokes, refunds, Security and Settings.':to==='staff'?'Make '+(a.username||'this user')+' STAFF? Staff can work with students, batches, attendance, notes and reminders. Phone and email stay hidden until they click (each click is logged). They cannot record payments (unless an admin switches it on), revoke, refund, export, delete or see Security and Settings.':'Make '+(a.username||'this user')+' a normal user? They lose access to the admin portal.';
  if(!confirm(msg)){s.value=was;return}s.disabled=true;var x=await inv('pro_role_set',{user_id:u,role:to});s.disabled=false;if(!(x.data&&x.data.ok)){s.value=was;return alert(err(x,'Could not change the role.'))}was=to;a.role=to;s.closest('tr').dataset.r=to;toast('Role changed to '+to)}});
 B.querySelectorAll('[data-dev]').forEach(function(b){b.onclick=async function(){var uid=b.closest('[data-u]').dataset.u;if(!confirm('Reset all devices for this account? They will need to sign in again on each device.'))return;var res=await DFA.invoke('security',{action:'reset_devices',user_id:uid});alert(res.data&&res.data.ok?'Devices cleared. The student can now sign in on up to 2 new devices.':(res.data&&res.data.error)||'Could not reset devices.')}});
 var add=B.querySelector('#acadd');if(add)add.onclick=function(){staffInviteDlg(accountsTab)};
 B.querySelectorAll('[data-ac=perms]').forEach(function(b){b.onclick=function(){var id=b.closest('[data-u]').dataset.u,a=L.find(function(x){return x.id===id});if(a)staffPermsDlg(a,accountsTab)}});
 B.querySelectorAll('[data-ac=resend]').forEach(function(b){b.onclick=async function(){var u=b.closest('[data-u]').dataset.u,a=L.find(function(y){return y.id===u});if(!a)return;if(!confirm('Send a new invite email to '+(a.full_name||a.username||'this person')+'?\n\nThe previous link will stop working.'))return;b.disabled=true;var rm=b.parentNode.querySelector('[data-rmsg]');if(rm){rm.classList.remove('adm-err');rm.textContent='Sending…'}var r=a.admin_of?await inv('pro_admin_resend',{user_id:u}):await inv('pro_staff_invite_resend',{user_id:u});b.disabled=false;
  /* R6: the outcome stays on the row (a refused or failed resend can't be mistaken for a sent one) */
  if(!(r.data&&r.data.ok)){var w=r.data&&r.data.retry_after,msg=err(r,'Could not send a new invite.')+(w?' (about '+Math.ceil(w/60)+' min)':'');if(rm){rm.textContent=msg;rm.classList.add('adm-err')}else alert(msg);return}
  var at=tm(r.data.sent_at||new Date().toISOString());if(rm)rm.textContent='New invite sent '+at+' PKT. The earlier link no longer works.';var is=b.closest('tr')&&b.closest('tr').querySelector('[data-isent]');if(is)is.textContent='Last invite sent '+at+' PKT';toast('New invite sent. The earlier link no longer works.')}});
 wireAcct(B,L,accountsTab)}


var PERM_UI=[
  ['view_students','View students','See the student list and cards. Contacts stay hidden until they are revealed (and each reveal is logged).'],
  ['see_contacts','See contact details','Click to reveal a student\'s email or phone. Each reveal is logged.'],
  ['edit_student_info','Edit student details','Change the name (and, if they can see contacts, email and phone) printed on the admission form and receipts. CNIC, date of birth and address stay with admins.'],
  ['add_students','Add students','Add a new pending registration by name, email, course and phone.'],
  ['record_payments','Record payments','Record a payment and attach a payment slip.'],
  ['open_payment_slips','Open payment slips','Open a saved payment slip. Each open is logged.'],
  ['discounts_refunds','Discounts and refunds','Add or void a discount, scholarship or refund.'],
  ['batches','Batches','See batches and assign students to a batch. Creating or deleting a batch stays with admins.'],
  ['attendance','Attendance','Mark attendance for a class.'],
  ['notes_tags','Notes and tags','Add and edit internal notes and tags on a student.'],
  ['reminders','Reminders','See the reminder list and pause or resume automatic fee reminder emails.'],
  ['documents_emails','Documents and emails','See delivery status and resend course documents.'],
  ['export','Export','Download lists this person can already see, as Excel or CSV.'],
  ['view_activity','Activity log','See who did what and when.']
];
/* Staff presets come from the server (the same values it writes), fetched once. */
var PRESETS=null;
function getPresets(){if(!PRESETS)PRESETS=inv('pro_staff_presets').then(function(r){return r.data&&r.data.ok?r.data.presets:(PRESETS=null,null)}).catch(function(){PRESETS=null;return null});return PRESETS}
var PRESET_LAB={none:'None / custom',teacher:'Teacher',front_desk:'Front desk'};
function presetList(set){var on=PERM_UI.filter(function(x){return set&&set[x[0]]}).map(function(x){return x[1]});return on.length?on.join(', '):'nothing (every permission off)'}
function staffInviteDlg(again){
  var g=dlg('<h3>Add a staff member</h3><label>Name <input name="n" required maxlength="100" autocomplete="name"'+T('staffName')+'></label><label>Email <input name="e" type="email" required maxlength="120" autocomplete="email"'+T('staffEmail')+'></label><label>Start with <select name="preset"'+T('presetPick')+' disabled aria-busy="true"><option value="none" selected>'+PRESET_LAB.none+' (everything off)</option><option value="teacher">'+PRESET_LAB.teacher+'</option><option value="front_desk">'+PRESET_LAB.front_desk+'</option></select></label>'+(ADMIN?'<label data-teamw hidden>Team <select name="team" title="Which team this staff member joins: yours, or one admin\'s team."><option value="">Yours</option></select></label>':'')+'<p class="adm-mut" data-pdesc aria-live="polite">Loading the presets\u2026</p><p class="adm-mut">They will get an email to set their own password. No password is shown here. You can change their permissions any time.</p>');
  var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]'),pd=g.querySelector('[data-pdesc]'),P=null;ok.textContent='Send invite';
  getPresets().then(function(x){P=x;f.preset.disabled=false;f.preset.removeAttribute('aria-busy');if(!x){[].forEach.call(f.preset.options,function(o){if(o.value!=='none')o.disabled=true});pd.textContent='The presets could not be loaded. You can still add them with everything off and set permissions afterwards.';return}upd()});
  function upd(){var k=f.preset.value;pd.textContent=k==='none'?'Everything stays off until you switch on their permissions.':(PRESET_LAB[k]+' switches on: '+presetList(P&&P[k])+'. Everything else stays off.')}
  f.preset.onchange=upd;
  if(ADMIN&&f.team)loadBranches().then(function(d){var o=d.rows.filter(function(b){return b.kind==='admin'&&!b.disabled});if(!o.length)return;f.team.innerHTML='<option value="">Yours</option>'+o.map(function(b){return '<option value="'+b.id+'">'+E(b.name)+'</option>'}).join('');g.querySelector('[data-teamw]').hidden=false},function(){});
  f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();if(!f.reportValidity())return;m.classList.remove('adm-err');
    var nm=f.n.value.trim(),em=f.e.value.trim(),k=f.preset.value;
    if(!confirm('Send this staff invite?\n\nName: '+nm+'\nEmail: '+em+'\nStarts with: '+PRESET_LAB[k]+(k==='none'?' (everything off)':'\nPermissions on: '+presetList(P&&P[k]))))return;
    ok.disabled=true;m.textContent='Sending the invite…';
    var r=await inv('pro_staff_invite',{full_name:nm,email:em,preset:k,branch_id:ADMIN&&f.team&&+f.team.value||undefined});ok.disabled=false;
    if(!(r.data&&r.data.ok)){m.textContent=err(r,'Could not send the invite.');m.classList.add('adm-err');return}
    g.close();toast(r.data.warning||(k==='none'?'Invite sent. Set their permissions next.':'Invite sent with the '+PRESET_LAB[k]+' preset. You can change it under Permissions.'));if(again)again()}
}
function staffPermsDlg(a,again){
  var p=a.perms||{};
  function row(k,lab,hint,on){return '<label class="adm-perm"><input type="checkbox" name="'+k+'"'+(on?' checked':'')+'><span><b>'+E(lab)+'</b><small class="adm-mut">'+E(hint)+'</small></span></label>'}
  var body='<p class="adm-mut">Permissions for <b>'+E(a.full_name||a.username)+'</b>. Everything is off until you switch it on.</p>'+
    '<div class="adm-presets"><button type="button" class="btn outline sm" data-pre="teacher"'+T('presetTeacher')+'>Teacher</button><button type="button" class="btn outline sm" data-pre="front_desk"'+T('presetDesk')+'>Front desk</button><button type="button" class="btn outline sm" data-pre="clear"'+T('presetClear')+'>Clear all</button></div>'+
    '<div class="adm-perms">'+PERM_UI.map(function(x){return row(x[0],x[1],x[2],!!p[x[0]])}).join('')+'</div>'+
    '<label class="adm-perm adm-perm-off"><input type="checkbox" name="disabled"'+(a.disabled?' checked':'')+'><span><b>Disable this staff member</b><small class="adm-mut">They can still sign in to the site, but cannot use the admin portal until you turn this off.</small></span></label>';
  var g=dlg('<h3>Staff permissions</h3>'+body);g.classList.add('adm-wide');
  var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Save';
  function apply(set){PERM_UI.forEach(function(x){var i=f.elements[x[0]];if(i)i.checked=!!set[x[0]]})}
  /* R7 (QA): the first Teacher preset + Save saved "no change". The preset click waited for pro_staff_presets (~1 s, not cached yet)
     before ticking the boxes, so a quick Save read the old, all-off boxes, and the late preset then landed on a closed dialog.
     Now: presets are fetched when the dialog opens, preset buttons wait for them, Save is blocked while a preset is still being
     applied or a save is running (no double submit), and the result is checked against what the server stored. */
  var NAME=a.full_name||a.username||'this staff member',busy=0,pend=0,saveSeq=0,PL={teacher:'Teacher',front_desk:'Front desk'};
  var pres=[].slice.call(f.querySelectorAll('[data-pre]')).filter(function(b){return b.dataset.pre!=='clear'});
  var cancel=f.querySelector('[value=cancel]');
  function sync(){ok.disabled=!!(busy||pend);ok.setAttribute('aria-busy',busy||pend?'true':'false');if(cancel){cancel.disabled=!!busy;cancel.setAttribute('aria-busy',busy?'true':'false')}g.dataset.saving=busy?'1':''}
  /* R8: Cancel, Esc and the dialog cancel event must not close the box while Save is still running */
  g.addEventListener('cancel',function(ev){if(busy)ev.preventDefault()});

  function note(t,bad){m.textContent=t;m.classList.toggle('adm-err',!!bad)}
  pres.forEach(function(b){b.disabled=true;b.setAttribute('aria-busy','true')});pend++;sync(); /* Save waits for the presets too (about a second) */
  var PP=getPresets();PP.then(function(P){pend--;sync();pres.forEach(function(b){b.disabled=false;b.removeAttribute('aria-busy')});if(!P)note('The presets could not be loaded. Switch the permissions on by hand.',true)});
  f.addEventListener('change',function(ev){if(ev.target&&ev.target.type==='checkbox')note('Changes are not saved yet. Press Save.')});
  f.querySelectorAll('[data-pre]').forEach(function(b){b.onclick=async function(ev){ev.preventDefault();var n=b.dataset.pre;if(n==='clear'){apply({});note('Everything switched off. Press Save to keep it.');return}
    pend++;sync();note('Applying the '+PL[n]+' preset…');var P=await PP;if(!P){PP=getPresets();P=await PP}pend--;sync();
    if(!g.open)return;if(!P||!P[n]){note('The preset could not be loaded. Switch the permissions on by hand.',true);return}
    apply(P[n]);note(PL[n]+' preset applied. Press Save to keep it.')}});
  f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel'){if(busy)ev.preventDefault();return}ev.preventDefault();if(busy||pend)return;busy=1;sync();note('Saving…');
    var perms={};PERM_UI.forEach(function(x){perms[x[0]]=!!(f.elements[x[0]]&&f.elements[x[0]].checked)});var dis=!!(f.elements.disabled&&f.elements.disabled.checked);
    var r=null,stored=null,pending=0,gen=++saveSeq;
    /* R8c: on timeout, wait a bit longer for the original request. Never say "Nothing was changed" unless a definite 4xx and a re-fetch show the flags are still the starting ones. A late settle updates the box or a toast. */
    try{
      var req=inv('pro_staff_perms',{user_id:a.id,perms:perms,disabled:dis});
      var first=await waitSettle(req,PERM_SAVE_MS);
      if(first.timedOut){note('Checking…');var extra=await waitSettle(req,PERM_SAVE_WAIT_MS);if(extra.timedOut)pending=1;else if('value' in extra)r=extra.value}
      else if('value' in first)r=first.value;
      if(!(r&&r.data&&r.data.ok))stored=await readStoredPerms(a.id);
      var out=permsSaveOutcome(perms,dis,{perms:p,disabled:!!a.disabled},r,stored,{pending:!!pending});
      if(!out.ok){
        var fail=out.server?err(r,'Could not save the permissions.')+' Nothing was changed.':out.msg;
        if(g.open)note(fail,true);else toast(fail);
        if(pending)req.then(function(v){lateResult(gen,v)},function(){lateResult(gen,null)});
        return
      }
      var msg=permsSavedToast(NAME,perms,dis,p,!!a.disabled);
      if(g.open)g.close();toast(msg);if(again)again()
    }finally{if(gen===saveSeq){busy=0;sync()}}
    function lateResult(gen,r){if(gen!==saveSeq)return;Promise.resolve(r&&r.data&&r.data.ok?null:readStoredPerms(a.id)).then(function(stored){
      if(gen!==saveSeq)return;
      var out=permsSaveOutcome(perms,dis,{perms:p,disabled:!!a.disabled},r,stored,{});
      if(out.ok){var msg=permsSavedToast(NAME,perms,dis,p,!!a.disabled);if(g.open)g.close();toast(msg);if(again)again()}
      else{var fail=out.server?err(r,'Could not save the permissions.')+' Nothing was changed.':out.msg;if(g.open)note(fail,true);else toast(fail)}
    })}
}
}
/* R7: Save only reports success when the server's stored row equals what was sent */
function permsMatch(sent,dis,res){var p=res&&res.perms;if(!p)return false;if(!!res.disabled!==!!dis)return false;return PERM_UI.every(function(x){return !!p[x[0]]===!!sent[x[0]]})}
var PERM_SAVE_MS=25000;
function withTimeout(p,ms){ms=ms==null?PERM_SAVE_MS:ms;return new Promise(function(res,rej){var t=setTimeout(function(){rej(Object.assign(new Error('timeout'),{code:'timeout'}))},ms);Promise.resolve(p).then(function(v){clearTimeout(t);res(v)},function(e){clearTimeout(t);rej(e)})})}
async function readStoredPerms(id){try{var r=await withTimeout(inv('pro_accounts'),15000);var rows=r&&r.data&&(r.data.rows||r.data)||[];var row=(Array.isArray(rows)?rows:[]).find(function(x){return x&&x.id===id});if(!row)return null;var pm=row.perms||{};return {perms:pm,disabled:!!(row.disabled||pm.disabled)}}catch(e){return null}}
var PERM_SAVE_WAIT_MS=10000;
/* A 4xx response means the server refused the write. 5xx, 546, a missing status, a throw or a timeout are not certain. */
function isDefiniteHttpError(r){if(!r||(r.data&&r.data.ok))return false;var st=r.error&&r.error.context&&r.error.context.status;return typeof st==='number'&&st>=400&&st<500}
/* Resolves {value}, {error} or {timedOut:true}. Does not cancel the underlying request. */
function waitSettle(p,ms){return new Promise(function(res){var done=0,t=setTimeout(function(){if(!done){done=1;res({timedOut:true})}},ms);Promise.resolve(p).then(function(v){if(!done){done=1;clearTimeout(t);res({value:v})}},function(e){if(!done){done=1;clearTimeout(t);res({error:e})}})})}
/* "Nothing was changed" only when a definite 4xx came back and a re-fetch still shows the starting flags. A late request can still match what was picked → success. */
function permsSaveOutcome(picked,dis,before,res,stored,info){info=info||{};if(res&&res.data&&res.data.ok){if(permsMatch(picked,dis,res.data))return {ok:true};return {ok:false,msg:'The saved permissions do not match what you picked. Close this, reload the list and check again.'}}
  if(stored&&permsMatch(picked,dis,stored))return {ok:true,late:true};
  if(info.pending)return {ok:false,pending:true,msg:'Could not confirm the save. Please reopen and check.'};
  if(isDefiniteHttpError(res)&&stored&&permsMatch(before.perms||{},!!before.disabled,stored))return {ok:false,server:true,msg:'Could not save the permissions. Nothing was changed.'};
  return {ok:false,msg:'Could not confirm the save. Please reopen and check.'}}
function permsSavedToast(name,perms,dis,prevP,prevDis){var on=PERM_UI.filter(function(x){return perms[x[0]]}).map(function(x){return x[1]});var same=!!prevDis===dis&&PERM_UI.every(function(x){return !!prevP[x[0]]===perms[x[0]]});return (same?'Saved, nothing changed for ':'Saved for ')+name+': '+(dis?'staff access switched off.':on.length?on.join(', ')+'.':'everything off.')}

/* =================================================================================================
   Reviews
   ================================================================================================= */
async function reviewsTab(){var B=body();TABS2.rv=reviewsTab;if(!TABC.rv)B.innerHTML='<h3>Reviews</h3>'+skel(4);var r=await tabCache('rv',function(){return sb.from('reviews').select('*').order('created_at',{ascending:false})});if(!onTab('rv'))return;if(r.error){B.textContent=r.error.message;return}var L=r.data||[];
 if(!L.length){B.innerHTML='<h3>Reviews</h3>'+freshNote('rv')+'<p class="adm-mut">No reviews yet.</p>';return}
 var vis=L.filter(function(x){return !x.hidden}),avg=vis.length?(vis.reduce(function(s,x){return s+(+x.rating||0)},0)/vis.length):0;
 function stars(n){n=+n||0;return '<span class="adm-stars" aria-label="'+n+' of 5 stars">'+'★'.repeat(n)+'<span>'+'★'.repeat(Math.max(0,5-n))+'</span></span>'}
 B.innerHTML='<h3>Reviews</h3>'+freshNote('rv')+'<div class="sec-tiles"><div class="adm-card sec-tile"><b>'+L.length+'</b><span class="adm-mut">reviews</span></div><div class="adm-card sec-tile"><b>'+avg.toFixed(1)+'</b><span class="adm-mut">average stars (visible reviews)</span></div><div class="adm-card sec-tile'+(L.length-vis.length?' warn':'')+'"><b>'+(L.length-vis.length)+'</b><span class="adm-mut">hidden</span></div><div class="adm-card sec-tile'+(L.filter(function(x){return x.rating<=2&&!x.hidden}).length?' warn':'')+'"><b>'+L.filter(function(x){return x.rating<=2&&!x.hidden}).length+'</b><span class="adm-mut">visible with 1–2 stars</span></div></div>'+
  '<div class="adm-bar"><span id="rvc">'+L.length+' reviews</span><select id="rvf" class="adm-q" aria-label="Filter reviews"'+T('rvF')+'><option value="">All reviews</option><option value="vis">Visible</option><option value="hid">Hidden</option><option value="vb">Verified buyers</option><option value="low">1–2 stars</option></select><input type="search" id="rvq" class="adm-q" placeholder="Search book, user, comment" aria-label="Search reviews"'+T('rvQ')+'></div>'+
  '<div class="adm-scroll"><table class="adm"><thead><tr><th>Book</th><th>User</th><th>Stars</th><th>Comment</th><th>Date</th><th>Status</th><th></th></tr></thead><tbody>'+L.map(function(x){return '<tr data-id="'+x.id+'" data-h="'+(x.hidden?1:0)+'" data-v="'+(x.verified_buyer?1:0)+'" data-s="'+(+x.rating||0)+'" data-q="'+E([x.book_slug,x.username,x.comment].join(' ').toLowerCase())+'"'+(x.hidden?' class="is-hidden"':'')+'><td data-l="Book"><a href="books/'+E(x.book_slug)+'.html#reviews" target="_blank" rel="noopener">'+E(x.book_slug)+'</a></td><td data-l="User">'+E(x.username||'')+'</td><td data-l="Stars">'+stars(x.rating)+'</td><td data-l="Comment" class="adm-c">'+E(x.comment||'')+'</td><td data-l="Date" class="adm-nw">'+E(d(x.created_at))+'</td><td data-l="Status">'+(x.hidden?'Hidden':'Visible')+(x.verified_buyer?'<br><b>Verified buyer</b>':'')+'</td><td class="adm-a"><button type="button" class="btn outline sm" data-a="hide" title="'+(x.hidden?'Show this review on the book page again.':'Hide this review from the book page. It is not deleted.')+'">'+(x.hidden?'Show':'Hide')+'</button><button type="button" class="btn outline sm" data-a="vb" title="'+(x.verified_buyer?'Remove the Verified buyer badge.':'Add a Verified buyer badge (you know this person bought the book).')+'">'+(x.verified_buyer?'Unverify':'Verify buyer')+'</button>'+(ADMIN?'<button type="button" class="btn outline sm danger" data-a="del" title="Delete this review for good.">Delete</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div><p class="adm-mut" id="rvnone" hidden>No matching reviews.</p>';
 var fs=B.querySelector('#rvf'),q=B.querySelector('#rvq');function f(){var s=q.value.trim().toLowerCase(),v=fs.value,n=0;B.querySelectorAll('tr[data-id]').forEach(function(tr){var D=tr.dataset,ok=(!s||D.q.indexOf(s)>=0)&&(!v||(v==='vis'&&D.h==='0')||(v==='hid'&&D.h==='1')||(v==='vb'&&D.v==='1')||(v==='low'&&+D.s<=2));tr.hidden=!ok;if(ok)n++});B.querySelector('#rvc').textContent=(n===L.length?'':n+' of ')+L.length+' reviews';B.querySelector('#rvnone').hidden=!!n}
 fs.onchange=f;q.oninput=f;
 B.querySelectorAll('[data-a]').forEach(function(b){b.onclick=async function(){var id=+b.closest('[data-id]').dataset.id,x=L.find(function(y){return y.id===id}),res;
  if(b.dataset.a==='del'){if(!confirm('Delete this review by '+(x.username||'this user')+' for good? Hiding keeps it, deleting does not.'))return;res=await sb.from('reviews').delete().eq('id',id)}
  else if(b.dataset.a==='hide'){if(!x.hidden&&!confirm('Hide this review from the book page?'))return;res=await sb.from('reviews').update({hidden:!x.hidden}).eq('id',id)}
  else res=await sb.from('reviews').update({verified_buyer:!x.verified_buyer}).eq('id',id);
  if(res.error)return alert(res.error.message);toast('Saved');var keep={f:fs.value,q:q.value};await reviewsTab();var B2=body();if(B2.querySelector('#rvf')){B2.querySelector('#rvf').value=keep.f;B2.querySelector('#rvq').value=keep.q;B2.querySelector('#rvf').onchange()}}})}

/* =================================================================================================
   Export (CSV / Excel)
   ================================================================================================= */
function safeCell(v){if(v==null)return '';if(typeof v==='number'||typeof v==='boolean')return v;var s=String(v);return /^[=+\-@\t\r]/.test(s)?"'"+s:s}
function toCsv(rows){if(!rows.length)return '';var k=Object.keys(rows[0]);function q(v){v=safeCell(v);v=String(v);return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}return '\ufeff'+[k.map(q).join(',')].concat(rows.map(function(r){return k.map(function(c){return q(r[c])}).join(',')})).join('\r\n')}
function saveBlob(blob,name){var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1500)}
/* SheetJS 0.18.5 pinned by hash: the browser refuses the file if jsDelivr ever serves anything else */
var XLSX_SRC='https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',XLSX_SRI='sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw';
var XLSXp=null;function loadXlsx(){if(window.XLSX)return Promise.resolve(window.XLSX);if(XLSXp)return XLSXp;XLSXp=new Promise(function(res,rej){var s=document.createElement('script');s.src=XLSX_SRC;s.integrity=XLSX_SRI;s.crossOrigin='anonymous';s.referrerPolicy='no-referrer';s.onload=function(){window.XLSX?res(window.XLSX):rej(new Error('Excel library did not load.'))};s.onerror=function(){XLSXp=null;rej(new Error('Could not load the Excel library. Try CSV instead.'))};document.head.appendChild(s)});return XLSXp}
async function fetchAll(mk){var out=[],from=0,step=1000;for(;;){var r=await mk().range(from,from+step-1);if(r.error)throw new Error(r.error.message);out=out.concat(r.data||[]);if(!r.data||r.data.length<step)break;from+=step;if(from>50000)break}return out}
var EXP={students:'Students',payments:'Payments',adjustments:'Discounts, scholarships and refunds',attendance:'Attendance',accounts:'Website logins'};
function exportDlg(ST){if(!can('export'))return alert('You do not have permission to export. Ask an admin.');ST=ST||{};
 var g=dlg('<h3>Export data</h3><label class="adm-fl">What<select name="what" title="Which list to download.">'+Object.keys(EXP).filter(function(k){return money()||(k!=='payments'&&k!=='adjustments')}).map(function(k){return '<option value="'+k+'">'+EXP[k]+'</option>'}).join('')+'</select></label><div class="adm-grid2"><label class="adm-fl">From<input type="date" name="from" title="First day to include (Pakistan time). Leave empty for no limit."></label><label class="adm-fl">To<input type="date" name="to" max="'+today()+'" title="Last day to include. Leave empty for up to today."></label></div><p class="adm-mut" data-dn>Students: registration date. Payments: payment date. Refunds: date. Attendance: class date. Logins: join date.</p><div class="adm-bar" data-q><button type="button" class="btn outline sm" data-rg="m" title="This calendar month.">This month</button><button type="button" class="btn outline sm" data-rg="pm" title="Last calendar month.">Last month</button><button type="button" class="btn outline sm" data-rg="y" title="This calendar year.">This year</button><button type="button" class="btn outline sm" data-rg="" title="No date limit.">All time</button></div><label class="adm-fl" data-stw>Status<select name="status" title="Only students with this status. The filter of the student list is used by default."><option value="">All statuses</option><option value="pending">Pending</option><option value="active">Active</option>'+(money()?'<option value="fee pending">Fee pending</option><option value="overdue">Overdue</option>':'')+'<option value="expired">Expired</option><option value="revoked">Revoked</option></select></label><label class="adm-fl">File<select name="fmt" title="Excel opens directly in Excel and Google Sheets. CSV works everywhere."><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV</option></select></label><label class="adm-ck" title="TEST records are left out unless you tick this."><input type="checkbox" name="tests"> Include TEST records</label>');
 var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Download';
 if(ST.filter&&ST.filter!=='all'&&ST.filter!=='test')f.status.value=ST.filter;
 f.what.onchange=function(){g.querySelector('[data-stw]').hidden=f.what.value!=='students'};
 g.querySelectorAll('[data-rg]').forEach(function(b){b.onclick=function(){var t=today(),y=+t.slice(0,4),mo=+t.slice(5,7),r=b.dataset.rg;function iso(Y,M,D){return new Date(Date.UTC(Y,M-1,D)).toISOString().slice(0,10)}
  if(r==='m'){f.from.value=iso(y,mo,1);f.to.value=t}else if(r==='pm'){f.from.value=iso(y,mo-1,1);f.to.value=iso(y,mo,0)}else if(r==='y'){f.from.value=iso(y,1,1);f.to.value=t}else{f.from.value='';f.to.value=''}}});
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();var w=f.what.value,from=f.from.value,to=f.to.value,inc=f.tests.checked;if(!money()&&(w==='payments'||w==='adjustments')){m.textContent='Payments and refunds are only for staff who handle payments.';return}if(from&&to&&from>to){m.textContent='"From" is after "To".';return}
  ok.disabled=true;m.textContent='Collecting data…';
  try{var meta=await fetchAll(function(){return sb.from('student_meta').select('enrollment_id,is_test,tags')});var TST={},TAG={};meta.forEach(function(x){if(x.is_test)TST[x.enrollment_id]=1;TAG[x.enrollment_id]=(x.tags||[]).join(', ')});
   var en=await fetchAll(function(){return SE('*').order('created_at',{ascending:true})});var EN={};en.forEach(function(e){EN[e.id]=e});var bs=await batches();var BN={};bs.forEach(function(b){BN[b.id]=b});
   var tsFrom=from?new Date(from+'T00:00:00+05:00').toISOString():null,tsTo=to?new Date(new Date(to+'T00:00:00+05:00').getTime()+864e5).toISOString():null;
   var rows=[];
   if(w==='students'){var keep=en.filter(function(e){return (inc||!TST[e.id])&&(!tsFrom||e.created_at>=tsFrom)&&(!tsTo||e.created_at<tsTo)});var st=f.status.value,t=today();
    if(st)keep=keep.filter(function(e){return st==='fee pending'?(e.status==='active'||e.status==='expired')&&e.balance_due>0:st==='overdue'?(e.status==='active'||e.status==='expired')&&e.balance_due>0&&e.due_date&&e.due_date<t:e.status===st});
    var att=await fetchAll(function(){return sb.from('attendance_summary').select('*')});var AT={};att.forEach(function(a){AT[a.enrollment_id]=a});
    rows=keep.map(function(e){return {'Student ID':e.student_id||'','Name':e.full_name||'','Email':e.email||'','Mobile':e.phone||'','City':e.city||'','Country':e.country||'','Date of birth':e.dob||'','Course':cname(e.course_code),'Batch':e.batch_code||'','Class time':e.batch_id&&BN[e.batch_id]&&BN[e.batch_id].time_slot?SLOTS[BN[e.batch_id].time_slot]:'','Teacher':e.batch_id&&BN[e.batch_id]?BN[e.batch_id].teacher||'':'','Status':e.status,'Registered':d(e.created_at),'Access until':e.end_date?d(e.end_date):'','Total fee':e.fee_total,'Paid':e.amount_paid,'Balance':e.balance_due,'Next due':e.due_date||'','Invoice no.':e.invoice_no||'','Certificate no.':e.certificate_no||'','Attendance %':AT[e.id]&&AT[e.id].pct!=null?AT[e.id].pct:'','Tags':TAG[e.id]||'','TEST':TST[e.id]?'yes':''}})}
   else if(w==='payments'){var ps=await fetchAll(function(){var q=sb.from('payments').select('*').order('paid_on',{ascending:true});if(from)q=q.gte('paid_on',from);if(to)q=q.lte('paid_on',to);return q});
    rows=ps.filter(function(p){return inc||!TST[p.enrollment_id]}).map(function(p){var e=EN[p.enrollment_id]||{};return {'Date':p.paid_on,'Student ID':e.student_id||'','Name':e.full_name||'','Course':cname(e.course_code),'Batch':e.batch_code||'','Amount':p.amount,'Method':(A.P.METHODS||{})[p.method]||p.method||'','Transaction ID':p.reference||'','Invoice no.':p.invoice_no||'','Proof':p.proof_file?'yes':'','Void':p.voided_at?'VOID '+(p.void_reason||''):'','Saved at':dt(p.created_at),'TEST':TST[p.enrollment_id]?'yes':''}})}
   else if(w==='adjustments'){var as=await fetchAll(function(){var q=sb.from('fee_adjustments').select('*').order('adj_date',{ascending:true});if(from)q=q.gte('adj_date',from);if(to)q=q.lte('adj_date',to);return q});
    rows=as.filter(function(a){return inc||!TST[a.enrollment_id]}).map(function(a){var e=EN[a.enrollment_id]||{};return {'Date':a.adj_date,'Receipt no.':a.receipt_no,'Kind':ADJ[a.kind]||a.kind,'Student ID':e.student_id||'','Name':e.full_name||'','Amount':a.amount,'Reason':a.reason||'','Approved by':a.approved_by||'','Method':a.method||'','Reference':a.reference||'','Fee before':a.fee_before,'Fee after':a.fee_after,'Void':a.voided_at?'VOID '+(a.void_reason||''):'','TEST':TST[a.enrollment_id]?'yes':''}})}
   else if(w==='attendance'){var ss=await fetchAll(function(){var q=sb.from('class_sessions').select('*').order('session_date',{ascending:true});if(from)q=q.gte('session_date',from);if(to)q=q.lte('session_date',to);return q});var SS={};ss.forEach(function(s){SS[s.id]=s});var ids=ss.map(function(s){return s.id}),at=[];
    for(var i=0;i<ids.length;i+=200){var part=ids.slice(i,i+200);at=at.concat(await fetchAll(function(){return sb.from('attendance').select('*').in('session_id',part)}))}
    rows=at.filter(function(a){return inc||!TST[a.enrollment_id]}).map(function(a){var s=SS[a.session_id]||{},e=EN[a.enrollment_id]||{},b=BN[s.batch_id]||{};return {'Class date':s.session_date,'Batch':b.code||'','Topic':s.topic||'','Class':s.status||'','Student ID':e.student_id||'','Name':e.full_name||'','Mark':a.status,'Note':a.note||''}}).sort(function(x,y){return (x['Class date']+x.Batch+x.Name).localeCompare(y['Class date']+y.Batch+y.Name)})}
   else if(w==='accounts'){var r=await inv('pro_accounts');if(!(r.data&&r.data.ok))throw new Error(err(r,'Could not load accounts.'));
    rows=r.data.rows.filter(function(a){return (inc||!a.is_test)&&(!tsFrom||a.created_at>=tsFrom)&&(!tsTo||a.created_at<tsTo)}).map(function(a){return {'Username':a.username||'','Name':a.full_name||'','Email':a.email||'','Email confirmed':a.confirmed?'yes':'no','Mobile':a.phone||'','Country':a.country||'','Role':a.role,'Joined':d(a.created_at),'Last sign-in':a.last_sign_in_at?dt(a.last_sign_in_at):'','Registrations':a.enrolled.join(', '),'TEST':a.is_test?'yes':''}})}
   if(!money())rows=rows.map(function(r){['Total fee','Paid','Balance','Next due','Amount','Fee before','Fee after'].forEach(function(k){delete r[k]});return r});
   if(!rows.length){m.textContent='Nothing to export for these choices.';ok.disabled=false;return}
   var name='dfa-'+w+'-'+(from||'all')+(to?'-to-'+to:'')+'-'+today();
   if(f.fmt.value==='csv')saveBlob(new Blob([toCsv(rows)],{type:'text/csv;charset=utf-8'}),name+'.csv');
   else{m.textContent='Building the Excel file…';var X2=await loadXlsx();var safe=rows.map(function(r){var o={};Object.keys(r).forEach(function(k){o[k]=safeCell(r[k])});return o});var ws=X2.utils.json_to_sheet(safe);ws['!cols']=Object.keys(rows[0]).map(function(k){return {wch:Math.min(40,Math.max(k.length,...rows.slice(0,200).map(function(r){return String(r[k]==null?'':r[k]).length})))+2}});var wb=X2.utils.book_new();X2.utils.book_append_sheet(wb,ws,EXP[w].slice(0,31).replace(/[\\\/?*\[\]:]/g,' '));var out=X2.write(wb,{bookType:'xlsx',type:'array'});saveBlob(new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),name+'.xlsx')}
   inv('pro_export_log',{what:EXP[w]+' ('+rows.length+' rows)',from:from,to:to}).catch(function(){});
   g.close();toast(rows.length+' rows exported')}catch(e){m.textContent=String(e&&e.message||e);ok.disabled=false}}}

/* =================================================================================================
   Owner -> admins -> staff (Ali, Dec 2026): the owner's Admins tab and Team picker; an admin's own registration link
   ================================================================================================= */
var BRANCHES=null;
function loadBranches(force){if(BRANCHES&&!force)return BRANCHES;BRANCHES=inv('pro_branches',{scope_branch:0}).then(function(r){if(!(r.data&&r.data.ok)){BRANCHES=null;throw new Error(err(r,'Could not load the admins.'))}return r.data},function(e){BRANCHES=null;throw e});return BRANCHES}
function brLabel(b){return b.kind==='owner'?'You (owner)':b.kind==='unassigned'?'Unassigned':b.name+(b.disabled?' (off)':'')}
function scopeSel(){return '<label class="adm-scope-w"'+T('scopeSel')+'><span class="sr-only">Team</span><select class="adm-q adm-scope" aria-label="Show students of"><option value="0">All teams</option></select></label>'}
function wireScope(root,again){var s=root.querySelector('.adm-scope');if(!s)return;
  loadBranches().then(function(d){s.innerHTML='<option value="0">All teams</option>'+d.rows.map(function(b){return '<option value="'+b.id+'"'+(+b.id===SCOPE?' selected':'')+'>'+E(brLabel(b))+' ('+b.students+')</option>'}).join('')},function(){});
  s.onchange=function(){SCOPE=+s.value||0;try{sessionStorage.setItem('dfa-adm-scope',String(SCOPE))}catch(e){}invalidate();toast(SCOPE?'Showing one team. Pick All teams to see everyone.':'Showing all teams');if(again)again()}}
function copyBtn(v,label){return v?'<button type="button" class="btn outline sm" data-copy="'+E(v)+'"'+T('copyLink')+'>'+E(label)+'</button>':''}
function wireCopy(B){B.querySelectorAll('[data-copy]').forEach(function(b){b.onclick=async function(){try{await navigator.clipboard.writeText(b.dataset.copy);toast('Link copied')}catch(e){prompt('Copy this link:',b.dataset.copy)}}})}
function myLinkCard(t){if(!t)return '';return '<div class="adm-card adm-mylink"><p><b>Your registration links</b></p><p class="adm-mut">Share these with your students; only you and the owner see what comes in through them, and your name is not shown. <b>Website link:</b> the registration lands in your <b>Leads</b> tab, where you add it as a student. '+(t.form_link?'<b>Google Form link:</b> the registration goes straight into your student list. ':'')+'Registrations without your link go to the owner.</p><div class="adm-bar">'+(t.link?'<code class="adm-code">'+E(t.link)+'</code>'+copyBtn(t.link,'Copy website link'):'')+(t.form_link?copyBtn(t.form_link,'Copy Google Form link'):'')+'</div></div>'}
async function adminsTab(){var B=body();B.innerHTML='<h3>Admins</h3>'+skel(4);var d;try{d=await loadBranches(true)}catch(e){B.innerHTML='<p>'+E(String(e&&e.message||e))+'</p>';return}if(!onTab('ad'))return;
  var R=d.rows,un=R.find(function(b){return b.kind==='unassigned'});
  B.innerHTML='<h3>Admins</h3><p class="adm-mut">You are the owner and see everything. Each admin sees only their own students and adds their own teachers and staff. An admin\'s website link puts registrations in their Leads tab; their Google Form link puts them straight into their student list (once the form has the Referral code question). A registration without a (working) link lands in <b>Unassigned</b> (Students and Leads) for you to give to someone.</p>'+
   '<div class="adm-bar"><button type="button" class="btn" id="adinv"'+T('adminInvite')+'>Add an admin</button>'+(un&&un.students?'<button type="button" class="btn outline" data-move="'+un.id+'"'+T('moveStudents')+'>Unassigned: '+un.students+' to give out</button>':'<span class="adm-mut">Unassigned: none waiting</span>')+'</div>'+
   '<div class="adm-scroll"><table class="adm adm-admins"><thead><tr><th>Team</th><th>Admin</th><th>Team members</th><th>Students</th><th>Links</th><th></th></tr></thead><tbody>'+R.map(function(b){var a=b.admin;
    return '<tr data-b="'+b.id+'"><td data-l="Team"><b>'+E(brLabel(b))+'</b>'+(b.disabled?' <span class="adm-tag">Switched off</span>':'')+'</td><td data-l="Admin">'+(b.kind==='admin'?(a?E(a.full_name||a.username||'')+(a.invite_pending?' <span class="adm-tag"'+T('invitePending')+'>Invite pending</span>':'')+(a.active?'':' <span class="adm-tag">No admin access</span>'):'<span class="adm-mut">Removed</span>'):'<span class="adm-mut">–</span>')+'</td><td data-l="Team members">'+b.team+'</td><td data-l="Students">'+b.students+(b.active?' <small class="adm-mut">('+b.active+' active)</small>':'')+'</td><td data-l="Links">'+copyBtn(b.link,'Website link')+copyBtn(b.form_link,'Google Form link')+'</td><td class="adm-a">'+
     (b.students?'<button type="button" class="btn outline sm" data-move="'+b.id+'"'+T('moveStudents')+'>Move students</button>':'')+
     (b.kind==='admin'?'<button type="button" class="btn outline sm" data-ad="rename"'+T('adminRename')+'>Rename</button>'+(a&&a.invite_pending?'<button type="button" class="btn outline sm" data-ad="resend"'+T('adminResend')+'>Resend invite</button>':'')+(a?'<button type="button" class="btn outline sm" data-ad="'+(b.disabled?'on':'off')+'"'+T('adminOnOff')+'>'+(b.disabled?'Switch on':'Switch off')+'</button><button type="button" class="btn outline sm danger" data-ad="remove"'+T('adminRemove')+'>Remove admin</button>':''):'')+
     (b.kind!=='unassigned'?'<button type="button" class="btn outline sm" data-ad="code"'+T('newLink')+'>New link</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div>'+
   '<details class="adm-card"><summary>Google Form setup</summary><p class="adm-mut">For the Google Form links, the form needs the optional question "Referral code" (see tools/registration-branch-code.gs). Paste its prefilled link here (it ends with <code>entry.NUMBER=</code>).</p><label class="adm-ck"'+T('formSync')+'><input type="checkbox" id="adsync"'+(d.form_sync_ready?' checked':'')+'> The form\'s sync script passes the Referral code (tick only after it is updated)</label><div class="adm-bar"><input class="adm-q" id="adpre" maxlength="300" placeholder="https://docs.google.com/forms/d/e/.../viewform?usp=pp_url&amp;entry.123=" value="'+E(d.form_prefill||'')+'"'+T('formPrefill')+'><button type="button" class="btn outline sm" id="adpres"'+T('formPrefill')+'>Save</button></div></details>';
  wireCopy(B);
  var ai=B.querySelector('#adinv');if(ai)ai.onclick=function(){adminInviteDlg(adminsTab)};
  var ap=B.querySelector('#adpres');if(ap)ap.onclick=async function(){var r=await inv('pro_reg_form',{prefill:B.querySelector('#adpre').value.trim(),sync_ready:!!(B.querySelector('#adsync')&&B.querySelector('#adsync').checked),scope_branch:0});if(!(r.data&&r.data.ok))return alert(err(r,'Could not save.'));toast('Saved');BRANCHES=null;adminsTab()};
  B.querySelectorAll('[data-move]').forEach(function(b){b.onclick=function(){moveDlg(R,+b.dataset.move,adminsTab)}});
  B.querySelectorAll('[data-ad]').forEach(function(btn){btn.onclick=async function(){var b=R.find(function(y){return y.id===+btn.closest('[data-b]').dataset.b}),w=btn.dataset.ad,r;if(!b)return;
    if(w==='rename'){var nm=prompt('New name for this team:',b.name);if(!nm)return;r=await inv('pro_branch_save',{branch_id:b.id,name:nm,scope_branch:0})}
    else if(w==='resend'){if(!confirm('Send a new invite email to '+(b.admin.full_name||'this admin')+'?\n\nThe previous link will stop working.'))return;r=await inv('pro_admin_resend',{user_id:b.admin.id,scope_branch:0})}
    else if(w==='off'||w==='on'){if(!confirm(w==='off'?'Switch off '+b.name+'? They and their team can no longer use the portal, and their link sends new registrations to Unassigned. Their students stay with them.':'Switch '+b.name+' back on?'))return;r=await inv('pro_admin_disable',{branch_id:b.id,on:w==='off',scope_branch:0})}
    else if(w==='remove'){var c=prompt('Remove '+(b.admin.full_name||'this admin')+' as admin? Their login becomes a normal website login. Their students and team stay under "'+b.name+'" (switched off) until you move them.\n\nType REMOVE to confirm.');if(c!=='REMOVE')return;r=await inv('pro_admin_remove',{branch_id:b.id,confirm:'REMOVE',scope_branch:0})}
    else if(w==='code'){var c2=prompt('Make a new registration link for '+brLabel(b)+'? The old link stops working (registrations through it go to Unassigned).\n\nType NEW LINK to confirm.');if(c2!=='NEW LINK')return;r=await inv('pro_branch_code',{branch_id:b.id,confirm:'NEW LINK',scope_branch:0})}
    if(!(r&&r.data&&r.data.ok))return alert(err(r,'Could not save.'));toast('Saved');BRANCHES=null;adminsTab()}})}
function adminInviteDlg(again){
  var g=dlg('<h3>Add an admin</h3><label>Name <input name="n" required maxlength="100" autocomplete="name" title="The admin\'s full name."></label><label>Email <input name="e" type="email" required maxlength="120" autocomplete="email" title="Where the invite goes. They choose their own password."></label><label>Team name <input name="b" required maxlength="80" placeholder="e.g. Lahore team" title="Only you and this admin see the team name. It is never shown on the registration form."></label><p class="adm-mut">They get an email to set their own password. No password is shown here. They will see only their own students and can add their own teachers and staff.</p>');
  var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Send invite';
  f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();if(!f.reportValidity())return;m.classList.remove('adm-err');
    var nm=f.n.value.trim(),em=f.e.value.trim(),bn=f.b.value.trim();if(!confirm('Send this admin invite?\n\nName: '+nm+'\nEmail: '+em+'\nTeam: '+bn))return;
    ok.disabled=true;m.textContent='Sending the invite…';var r=await inv('pro_admin_invite',{full_name:nm,email:em,branch_name:bn,scope_branch:0});ok.disabled=false;
    if(!(r.data&&r.data.ok)){m.textContent=err(r,'Could not send the invite.');m.classList.add('adm-err');return}
    g.close();toast('Invite sent. Their registration links are on the Admins tab.');BRANCHES=null;if(again)again()}}
async function moveDlg(R,from,again){/* ADMIN (owner) only: the Admins tab */
  var src=R.find(function(b){return b.id===from});/* ADMIN only */var q=await sb.from('enrollments').select('id,full_name,student_id,status,course_label').eq('branch_id',from).order('created_at',{ascending:false}).limit(500);var L=q.data||[];
  var to=R.filter(function(b){return b.id!==from&&b.kind!=='unassigned'&&!b.disabled});
  var g=dlg('<h3>Move students</h3><p class="adm-mut">From <b>'+E(brLabel(src))+'</b>. Each move is written to the activity log. A student\'s batch is cleared when it belongs to the old team.</p><label>To <select name="to" required title="The team that gets these students.">'+to.map(function(b){return '<option value="'+b.id+'">'+E(brLabel(b))+'</option>'}).join('')+'</select></label><label class="adm-ck"><input type="checkbox" data-all> Select all</label><div class="adm-scroll adm-move">'+L.map(function(e){return '<label class="adm-ck"><input type="checkbox" name="id" value="'+e.id+'"> '+E(e.full_name||'')+' <small class="adm-mut">'+E(e.student_id||'')+' · '+E(e.status)+' · '+E(e.course_label||'')+'</small></label>'}).join('')+'</div><label>Reason (optional) <input name="why" maxlength="300" title="Saved in the activity log with each move."></label>');
  var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Move';
  var al=g.querySelector('[data-all]');if(al)al.onchange=function(){var on=this.checked;f.querySelectorAll('[name=id]').forEach(function(c){c.checked=on})};
  f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();var ids=[].map.call(f.querySelectorAll('[name=id]:checked'),function(c){return +c.value});if(!ids.length){m.textContent='Pick at least one student.';return}
    var tb=to.find(function(b){return b.id===+f.to.value});if(!confirm('Move '+ids.length+' student'+(ids.length===1?'':'s')+' to '+brLabel(tb)+'?'))return;
    ok.disabled=true;var r=await inv('pro_reassign',{ids:ids,to_branch:+f.to.value,reason:f.why.value.trim()||null,scope_branch:0});ok.disabled=false;
    if(!(r.data&&r.data.ok)){m.textContent=err(r,'Could not move the students.');m.classList.add('adm-err');return}
    g.close();toast(r.data.moved+' moved');invalidate();BRANCHES=null;if(again)again()}}

/* Website leads (registration.html): the server puts each in the team of its link code; staff/admins add them as students */
async function leadsTab(){var B=body();B.innerHTML='<h3>Leads</h3>'+skel(4);var r=await inv('pro_leads',{});if(!onTab('ld'))return;
  if(!(r.data&&r.data.ok)){B.innerHTML='<h3>Leads</h3><p>'+E(err(r,'Could not load the website leads.'))+'</p>';return}var L=r.data.rows;
  B.innerHTML='<h3>Leads</h3><p class="adm-mut">People who sent the registration form on the website'+(ADMIN?' (each in the team of the link they came from; without a link: Unassigned)':' through your team\'s link')+'. Add one as a student once you have their email.</p>'+
   (L.length?'<div class="adm-scroll"><table class="adm"><thead><tr><th>Date</th><th>Name</th><th>WhatsApp</th><th>Course</th>'+(ADMIN?'<th>Team</th>':'')+'<th>Status</th><th></th></tr></thead><tbody>'+L.map(function(x){
    return '<tr data-l="'+E(x.id)+'"><td data-l="Date" class="adm-nw">'+E(d(x.created_at))+'</td><td data-l="Name"><b>'+E(x.name)+'</b>'+(x.is_test?' <span class="adm-tag">TEST</span>':'')+(x.message?'<small class="adm-mut adm-blk">'+E(x.message)+'</small>':'')+'</td><td data-l="WhatsApp">'+E(x.phone||'')+(x.email?'<br><small>'+E(x.email)+'</small>':'')+'</td><td data-l="Course">'+E(x.course)+' <small class="adm-mut">'+E(x.timing)+'</small></td>'+(ADMIN?'<td data-l="Team">'+E(x.branch_name||'')+'</td>':'')+
     '<td data-l="Status">'+(x.enrollment_id?'Student '+E(x.student_id||'(pending)'):'New')+'</td><td class="adm-a">'+(!x.enrollment_id&&can('add_students')?'<button type="button" class="btn outline sm" data-ld="add"'+T('leadAdd')+'>Add as student</button>':'')+(!x.enrollment_id&&ADMIN?'<button type="button" class="btn outline sm" data-ld="give"'+T('leadGive')+'>Give to team</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="adm-mut">No website leads yet.</p>');
  B.querySelectorAll('[data-ld]').forEach(function(b){b.onclick=function(){var x=L.find(function(y){return y.id===b.closest('[data-l]').dataset.l});if(!x)return;if(b.dataset.ld==='add')leadAddDlg(x,leadsTab);else leadGiveDlg(x,leadsTab)}})}
function leadAddDlg(x,again){
  var g=dlg('<h3>Add as student</h3><p class="adm-mut"><b>'+E(x.name)+'</b> becomes a pending student in the same team as the lead. Name and WhatsApp number come from the lead.</p><label>Email <input name="e" type="email" required maxlength="200" title="The student\'s email (their login and where documents go)." value="'+E(x.email&&x.email.indexOf('•')<0?x.email:'')+'"></label><label>Course <select name="c" required title="The course they are joining.">'+(A.copts?A.copts(''):'')+'</select></label>');
  var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Add student';
  f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();if(!f.reportValidity())return;ok.disabled=true;m.classList.remove('adm-err');
    var res=await inv('pro_add_student',{lead_id:x.id,email:f.e.value.trim(),course_code:f.c.value});ok.disabled=false;
    if(!(res.data&&res.data.ok)){m.textContent=err(res,'Could not add the student.');m.classList.add('adm-err');return}
    g.close();toast('Added as a pending student');invalidate();if(again)again()}}
function leadGiveDlg(x,again){loadBranches().then(function(d){var to=d.rows.filter(function(b){return b.kind!=='unassigned'&&!b.disabled});
  var g=dlg('<h3>Give to team</h3><p class="adm-mut">Website lead <b>'+E(x.name)+'</b>.</p><label>Team <select name="to" required title="The team that gets this lead.">'+to.map(function(b){return '<option value="'+b.id+'">'+E(brLabel(b))+'</option>'}).join('')+'</select></label>');
  var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Give';
  f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();ok.disabled=true;var res=await inv('pro_lead_assign',{lead_id:x.id,to_branch:+f.to.value,scope_branch:0});ok.disabled=false;
    if(!(res.data&&res.data.ok)){m.textContent=err(res,'Could not save.');m.classList.add('adm-err');return}g.close();toast('Lead given to the team');if(again)again()}},function(e){alert(String(e&&e.message||e))})}

/* ---------- public API used by dfa-admin.js ---------- */
return {
 tabs:{db:dashboardTab,bt:batchesTab,rm:remindersTab,ac:activityTab,dq:dataCheckTab,us:accountsTab,rv:reviewsTab,ad:adminsTab,ld:leadsTab},scopeSel:scopeSel,wireScope:wireScope,
 decorate:decorate,counts:counts,pager:pager,invalidate:invalidate,studentQuery:studentQuery,barHtml:barHtml,wireBar:wireBar,
 histExtra:histExtra,payFields:payFields,uploadProof:uploadProof,mask:mask,privacyOn:privacyOn,exportDlg:exportDlg,
 cardAction:cardAction,confirmDlg:confirmDlg,reveal:reveal,flags:function(){return FLAGS},SLOTS:SLOTS,proofOk:proofOk,safeCell:safeCell,toCsv:toCsv,suggestCode:suggestCode,normPhone:normPhone,
 warm:warm,testMark:testMark,slipCheck:slipCheck
};
};
})();
