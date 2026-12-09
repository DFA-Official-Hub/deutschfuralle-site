(function(){
var sb=DFA.sb,E=DFA.esc,app=document.getElementById('adm-app'),COURSES=[],PUB=null,ROLE='admin',PRO=null,TEAM=null;/* TEAM: set when a staff login runs its own team (owner -> admins -> staff) */
/* R5 money gate: admins and staff with record_payments or discounts_refunds see fees, payments and balances. The server leaves those fields out for everyone else. */
var MONEY=true;
var ST={filter:'all',q:'',sort:'created_at.desc',page:0,size:25,batch:'',tag:''};
function d(x){return x?new Date(x.length===10?x+'T00:00:00':x).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):''}
function today(){return new Date(Date.now()+5*3600e3).toISOString().slice(0,10)}
function sha256hex(s){var u=new TextEncoder().encode(String(s)),h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19,K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];function rr(x,n){return(x>>>n)|(x<<32-n)}var l=u.length,bit=l*8,withPad=new Uint8Array(((l+9+63)&~63));withPad.set(u);withPad[l]=0x80;new DataView(withPad.buffer).setUint32(withPad.length-4,bit>>>0);for(var i=0;i<withPad.length;i+=64){var w=new Uint32Array(64),dv=new DataView(withPad.buffer,i,64),a=h0,b=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7,j,t1,t2,s0,s1,ch,maj;for(j=0;j<16;j++)w[j]=dv.getUint32(j*4);for(j=16;j<64;j++){s0=rr(w[j-15],7)^rr(w[j-15],18)^(w[j-15]>>>3);s1=rr(w[j-2],17)^rr(w[j-2],19)^(w[j-2]>>>10);w[j]=(w[j-16]+s0+w[j-7]+s1)>>>0}for(j=0;j<64;j++){s1=rr(e,6)^rr(e,11)^rr(e,25);ch=(e&f)^(~e&g);t1=(h+s1+ch+K[j]+w[j])>>>0;s0=rr(a,2)^rr(a,13)^rr(a,22);maj=(a&b)^(a&c)^(b&c);t2=(s0+maj)>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0}h0=(h0+a)>>>0;h1=(h1+b)>>>0;h2=(h2+c)>>>0;h3=(h3+d)>>>0;h4=(h4+e)>>>0;h5=(h5+f)>>>0;h6=(h6+g)>>>0;h7=(h7+h)>>>0}return[h0,h1,h2,h3,h4,h5,h6,h7].map(function(x){return('00000000'+x.toString(16)).slice(-8)}).join('')}
var WA_BLOCK_SHA256='f80febdb20f6a6db52723abd3a8b8b80a0641b311a42f6913c4df4eb3c9a6aa0';
function waDigits(raw){var d=String(raw||'').replace(/\D+/g,'');if(!d)return'';if(d.indexOf('00')===0)d=d.slice(2);if(d.length===11&&d.charAt(0)==='0')d='92'+d.slice(1);else if(d.length===10&&d.charAt(0)==='3')d='92'+d;if(d.length<10||d.length>15)return'';if(sha256hex(d)===WA_BLOCK_SHA256)return'';return d}
function waMsg(name,id,batch,email){var first=(String(name||'').trim().split(/\s+/)[0])||'Student';return 'Dear '+first+',\n\nWelcome to Deutsch Für Alle! Your admission is confirmed (Student ID: '+(id||'—')+', Batch: '+(batch||'—')+').\n\nWe\'ve emailed your fee receipt and course documents to '+(email||'your email')+'. If you can\'t find the email in your inbox, please check your Spam or Promotions folder and mark it as "Not spam."\n\nIf you have any questions, feel free to reach out.\n\nBest regards,\nDeutsch Für Alle'}
function waUrl(phone,name,id,batch,email){var dig=waDigits(phone);if(!dig)return'';return 'https://wa.me/'+dig+'?text='+encodeURIComponent(waMsg(name,id,batch,email))}
function toast(msg){var t=document.getElementById('adm-toast');if(!t){t=document.createElement('div');t.id='adm-toast';t.className='adm-toast';t.setAttribute('role','status');document.body.appendChild(t)}t.textContent=msg;t.classList.add('on');clearTimeout(t._tm);t._tm=setTimeout(function(){t.classList.remove('on')},2600)}
async function copyWaMsg(name,id,batch,email){var text=waMsg(name,id,batch,email);try{if(navigator.clipboard&&navigator.clipboard.writeText)await navigator.clipboard.writeText(text);else throw new Error('no clipboard');toast('Message copied')}catch(err){var ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.left='-9999px';document.body.appendChild(ta);ta.select();try{document.execCommand('copy');toast('Message copied')}catch(e2){toast('Could not copy — select and copy manually')}document.body.removeChild(ta)}}
function table(cols,rows){return '<div class="adm-scroll"><table class="adm"><thead><tr>'+cols.map(function(c){return '<th>'+c+'</th>'}).join('')+'</tr></thead><tbody>'+rows.map(function(r){return '<tr'+(r.attr||'')+'>'+r.cells.map(function(c,i){return '<td data-l="'+cols[i]+'"'+(c.cls?' class="'+c.cls+'"':'')+'>'+(c.h!=null?c.h:E(c))+'</td>'}).join('')+'</tr>'}).join('')+'</tbody></table></div>'}
/* ---- hints: every control is written with a title attribute. On first hover/focus show() moves it to data-tip (so the browser's own tooltip doesn't appear twice) and shows one tooltip box linked with aria-describedby. The (i) buttons open it on tap. ---- */
var H={
 show:'Filter the list. pending = registered, payment not confirmed yet. active = paid, portal and books open. fee pending = active with fee still open. expired = access period over. revoked = access removed by staff.',
 search:'Type any part of a name, email, phone, Student ID, batch, invoice or certificate number.',
 add:'Add a student by hand (for example someone who registered on WhatsApp). They appear as pending. Nothing is emailed.',
 student:'Name, email and phone from the registration form, and the date they registered.',
 coursePend:'Pick the course the student paid for. It sets the course fee, the course length (access end date) and the batch code.',
 course:'The course this student is enrolled in.',
 status:'pending = waiting for you to confirm the payment. active = paid, portal and books open. expired = access period over. revoked = access removed by staff.',
 sid:'Permanent student number, given automatically when the student registers (DFA-year-running number). It never changes.',
 batch:'Course short code + start year + start month, for example A12-2611 = A1 + A2 Combined starting November 2026. Set automatically from the course and start date.',
 inv:'Invoice number of the first payment. Created when you click Payment received.',
 fee:'Paid so far, total fee, what is still open and when the next payment is due.',
 plan:'How the student pays. Full payment: the whole fee now. 2 installments: part now, the rest by a date set automatically (about the middle of the course). Custom plan: you choose 2 to 5 installments, each with its own amount and date.',
 first:'Amount received now. The rest becomes the balance, due around the middle of the course.',
 count:'How many installments in total, including the one paid today.',
 amt:'Amount of this installment in PKR. Filled in by splitting the course fee evenly; change it to what you agreed with the student.',
 due:'Due date of this installment. Filled in one month apart from the access start date; change it if you agreed another date (for example 20 days later). Reminder emails go 3 days before, on the day and 3 days after.',
 due1:'Installment 1 is the payment you are confirming now (paid today).',
 refill:'Fill the amounts and dates again from the course fee and the start date.',
 ptotal:'Sum of all installments compared with the course fee. If they differ, the sum becomes this student\'s total fee.',
 sched:'Installment plan. Payments fill installments in order. The next open installment is the due date used for reminder emails.',
 sent:'When documents were last emailed to the student, and what was sent.',
 cert:'Certificate number. Verify opens the public page that anyone can use to check it.',
 startPend:'First day of portal and book access. Access ends after the course length + 15 extra days. Also the date of installment 1.',
 access:'Portal and book access period: course length + 15 extra days.',
 docs:'Open the student\'s documents. The admission form and first fee receipt are created by Payment received; every extra payment adds a receipt.',
 proof:'Payment screenshot the student uploaded with the registration form. Check it against your bank before clicking Payment received.',
 formPill:'Open the Confirmation of Registration (admission form) PDF.',
 rcptPill:'Open this fee receipt PDF.',
 certPill:'Open the certificate.',
 acts:'What you can do with this student right now.',
 method:'How the money was paid: cash, bank transfer, JazzCash, Easypaisa or other. Optional; saved with the payment and shown in the payment history.',
 hist:'Every payment saved for this student: date, amount, how it was paid, receipt number and which installment it covers.',
 pay:'Use only after you see the money in the bank. Marks the first payment as received, activates the student (portal and books open), creates the invoice, admission form and fee receipt, and emails them with the welcome email if student emails are switched on.',
 remove:'Delete this pending registration for good (for example spam or a duplicate). This cannot be undone.',
 certify:'Issue the Course Participation Certificate now, instead of waiting for the automatic one after the course ends.',
 hold:'Stop the certificate from being issued automatically when the course ends (for example the student did not attend).',
 release:'Allow the certificate to be issued automatically after the course ends.',
 crev:'Mark this certificate as not valid. The verify page stops showing it as valid.',
 crestore:'Make this revoked certificate valid again on the verify page.',
 resend:'Email documents again. You choose: admission form, fee receipts, certificate or a payment reminder.',
 wa:'Prepare a welcome message for WhatsApp. You can add download links to the admission form, latest receipt and certificate, and you see the message before WhatsApp opens. Nothing is sent until you press send in WhatsApp.',
 wacopy:'Copy the welcome message so you can paste it into WhatsApp yourself (no usable phone number is saved).',
 inst:'Use when the student pays the next installment. Saves the payment, lowers the balance, creates a new receipt (for example Receipt 2 of 4) and can email it. With an installment plan, the next open installment becomes the new due date.',
 planEdit:'Change the amounts or dates of the installments for this student, or set up an installment plan. The total fee stays the same; installments already paid stay paid.',
 revoke:'Close this student\'s access to the portal and books now. Their record and documents stay.',
 info:'See and change the student details printed on the admission form and receipts (name, date of birth, CNIC, address…). Starts from the registration form; your changes are saved and logged.',
 secStudent:'Contact details and course. Use Edit student details to fix what is printed on documents.',
 infField:'Starts with the registration form answer. Change it only if it is wrong; leave it empty to use the form answer again.',
 inf_dob:'Date of birth exactly as it should print (day, month, year). Check it against the CNIC if unsure.',
 inf_email:'Email printed on documents only. The student still logs in with their registration email.',
 infForm:'Same as the registration form (Google Sheet).',
 infEdited:'Changed by staff. Documents use this value instead of the registration form.',
 infReason:'Optional note kept in the change history, for example where you checked the correct value.',
 fix:'Fix this payment if it was entered wrongly (amount, date or method), or void it. Needs a reason; the receipt is re-issued marked Revised and every change is logged.',
 fixEdit:'Keep the payment and correct its amount, date or method.',
 fixVoid:'The payment stays in the history marked Void but no longer counts towards the fee. Use for a duplicate or a payment that never arrived.',
 fixAmt:'The amount that really arrived, in whole rupees.',
 fixDate:'The date the money arrived. Printed on the receipt.',
 fixReason:'Why the payment is corrected. Saved in the change log with your name and the time.',
 revised:'This receipt was corrected. It keeps its number and is marked Revised.',
 voided:'Voided payment. Kept for the record; it does not count towards the fee.',
 regen:'Create the admission form and every fee receipt again from the current details and payments. Use after editing student details. Nothing is emailed.',
 statPaid:'Total of all counted payments.',
 statTotal:'Course fee for this student.',
 statBal:'Still to be paid, and the next due date.',
 waAdm:'Add a download link to the admission form (works for 48 hours).',
 waRcpt:'Add a download link to the most recent fee receipt (works for 48 hours).',
 waCert:'Add a download link to the certificate (only once it is issued).',
 waPrev:'Build the message with the ticked links so you can read it before WhatsApp opens.',
 tabs:{en:'Students: registrations, payments, documents and certificates.',rv:'Reviews: hide, verify or delete book reviews.',us:'Accounts: website logins, roles (user, staff, admin), TEST logins and device resets.',sc:'Security: sign-ins, failed sign-ins and lockouts of the last 30 days.',st:'Settings: switch student emails and certificate images on or off.'}
};
function mopts(){return '<option value="">Not set</option>'+Object.keys(P.METHODS).map(function(k){return '<option value="'+k+'">'+P.METHODS[k]+'</option>'}).join('')}
function histHtml(pays,canFix){pays=(pays||[]).slice().sort(function(a,b){return a.installment_no-b.installment_no});if(!pays.length)return '';return '<ol class="adm-sched adm-hist">'+pays.map(function(p){var v=!!p.voided_at;return '<li'+(v?' class="adm-void"':'')+'><span class="adm-nw">'+E(p.paid_on?d(String(p.paid_on).slice(0,10)):'–')+'</span><b class="adm-nw">'+E(pk(p.amount))+'</b><span class="adm-mut adm-nw">'+E(P.METHODS[p.method]||'Method not set')+'</span><span class="adm-mut adm-nw">'+E(p.invoice_no||'')+'</span>'+(p.installment_label&&!v?'<span class="adm-mut">'+E(p.installment_label)+'</span>':'')+(v?'<span class="adm-fee od"'+T(p.void_reason?'Void: '+p.void_reason:'voided')+'>Void</span>':p.revision?'<span class="adm-tag"'+T('revised')+'>Revised</span>':'')+(canFix&&!v&&p.id?'<button type="button" class="adm-lnk" data-a="fix" data-pid="'+p.id+'"'+T('fix')+'>Correct</button>':'')+(PRO?PRO.histExtra(p):'')+'</li>'}).join('')+'</ol>'}
function T(k){return ' title="'+E(typeof k==='string'&&H[k]?H[k]:k)+'"'}
function lab(k,t){return t+' <button type="button" class="adm-i" aria-label="What is '+E(t)+'?"'+T(k)+'>i</button>'}
(function(){var box=null,cur=null,shownAt=0;function hide(){if(box){box.hidden=true}if(cur){cur.removeAttribute('aria-describedby');cur._open=false;cur=null}}
 function show(el){var t=el.getAttribute('title');if(t){el.setAttribute('data-tip',t);el.removeAttribute('title')}t=el.getAttribute('data-tip');if(!t)return;
  if(!box){box=document.createElement('div');box.id='adm-tipbox';box.className='adm-tipbox';box.setAttribute('role','tooltip');document.body.appendChild(box)}
  var host=el.closest('dialog')||document.body;if(box.parentNode!==host)host.appendChild(box);
  if(cur&&cur!==el)cur.removeAttribute('aria-describedby');cur=el;box.textContent=t;box.hidden=false;shownAt=Date.now();el.setAttribute('aria-describedby','adm-tipbox');
  var r=el.getBoundingClientRect(),w=Math.min(300,innerWidth-16);box.style.maxWidth=w+'px';var bw=box.offsetWidth,bh=box.offsetHeight,x=Math.max(8,Math.min(r.left+r.width/2-bw/2,innerWidth-bw-8)),y=r.top-bh-8;if(y<8)y=r.bottom+8;box.style.left=x+'px';box.style.top=y+'px'}
 function tgt(ev){var el=ev.target&&ev.target.closest&&ev.target.closest('[title],[data-tip]');return el&&el.closest('#adm-app,.adm-dlg')?el:null}
 document.addEventListener('mouseover',function(ev){var el=tgt(ev);if(el)show(el);else if(cur&&!(cur===document.activeElement))hide()});
 document.addEventListener('focusin',function(ev){var el=tgt(ev);if(el&&!(el.closest('.adm-dlg')&&Date.now()-(+(el.closest('.adm-dlg').dataset.at||0))<400&&!el.classList.contains('adm-i')))show(el);else hide()});
 document.addEventListener('focusout',function(){setTimeout(function(){if(cur&&cur!==document.activeElement)hide()},0)});
 document.addEventListener('click',function(ev){var i=ev.target.closest&&ev.target.closest('.adm-i');if(i){ev.preventDefault();if(i._open){hide();i.blur()}else{i.focus();show(i);i._open=true}}});
 document.addEventListener('keydown',function(ev){if(ev.key==='Escape')hide()});addEventListener('scroll',function(){if(Date.now()-shownAt>400)hide()},{passive:true})})();
/* ---- course order (Ali, Nov 2026); courses not listed (legacy) follow in their old order ---- */
var C_ORDER=['a1-normal','a1-super','a1-crash','a1-a2','a2-normal','a2-super','b1','b2'];
function sortCourses(list){return list.slice().sort(function(a,b){var i=C_ORDER.indexOf(a.code),j=C_ORDER.indexOf(b.code);if(i<0)i=99;if(j<0)j=99;return i-j||(a.duration_days||0)-(b.duration_days||0)})}
/* ---- custom installment plan editor (pending activation and the Change plan dialog) ---- */
var P=window.DFA_PLAN;
function pk(n){return 'PKR '+Number(n||0).toLocaleString('en-US')}
function cfee(code){var c=COURSES.find(function(x){return x.code===code});return c?Number(c.fee_pkr)||0:0}
function planBox(n,rows,o){o=o||{};var h='<div class="adm-plan" data-planbox><label class="adm-mut adm-nw">'+lab('count','Installments')+' <select data-pn'+T('count')+'>'+[2,3,4,5].map(function(k){return '<option'+(k===n?' selected':'')+'>'+k+'</option>'}).join('')+'</select></label> <button type="button" class="btn outline sm" data-prefill'+T('refill')+'>Auto-fill again</button><ol class="adm-plan-rows">';
 rows.forEach(function(x,i){var pu=typeof o.paidUpTo==='function'?o.paidUpTo(rows.length):o.paidUpTo,lock=pu&&i<pu;h+='<li class="adm-plan-row"><span class="adm-plan-no">'+(i+1)+'</span><label>PKR <input type="number" min="1" max="1000000" step="1" inputmode="numeric" data-pa value="'+E(x.amount)+'"'+T('amt')+' aria-label="Installment '+(i+1)+' amount"'+(lock?' disabled':'')+'></label><label>Due <input type="date" data-pd value="'+E(x.due)+'"'+T(i===0&&o.first?'due1':'due')+' aria-label="Installment '+(i+1)+' due date"'+((i===0&&o.first)||lock?' disabled':'')+'></label>'+(lock?'<span class="adm-fee ok">Paid</span>':i===0&&o.first?'<span class="adm-mut">paid today</span>':'')+'</li>'});
 return h+'</ol><p class="adm-plan-sum" data-psum'+T('ptotal')+' aria-live="polite"></p></div>'}
function readPlan(box){return [].map.call(box.querySelectorAll('.adm-plan-row'),function(li){return {amount:Math.round(Number(li.querySelector('[data-pa]').value)),due:li.querySelector('[data-pd]').value}})}
function planSum(box,fee){var rows=readPlan(box),s=rows.reduce(function(a,x){return a+(x.amount||0)},0),el=box.querySelector('[data-psum]');
 var t=today(),past=[].filter.call(box.querySelectorAll('[data-pd]'),function(inp){return !inp.disabled&&inp.value&&inp.value<t}).map(function(inp){return inp.closest('.adm-plan-row').querySelector('.adm-plan-no').textContent});
 el.className='adm-plan-sum'+((fee&&s!==fee)||past.length?' bad':'');el.innerHTML=(past.length?'<span class="adm-blk">Installment '+past.join(', ')+(past.length>1?' are':' is')+' dated before today: the overdue reminder email would go out on the next daily run. Check the date.</span>':'')+'Total <b>'+pk(s)+'</b>'+(fee?' · '+(box.closest('dialog')?'total fee ':'course fee ')+pk(fee)+(s===fee?' ✓':' · <b>'+(s>fee?pk(s-fee)+' more':pk(fee-s)+' less')+' than the fee</b>'):'');return s}
/** Wires a plan box. get() returns {fee,start}; o.first locks row 1's date to the start date. */
function wirePlan(host,get,o){o=o||{};function build(n){var g=get(),rows=o.rows?o.rows(n):P.suggest(g.fee,n,g.start||today());
  host.innerHTML=planBox(rows.length,rows,o);var box=host.querySelector('[data-planbox]');
  box.querySelector('[data-pn]').onchange=function(){build(+this.value)};box.querySelector('[data-prefill]').onclick=function(){build(+box.querySelector('[data-pn]').value)};
  box.addEventListener('input',function(){planSum(box,get().fee)});planSum(box,get().fee)}
 build(o.n||3);return {rebuild:function(){var b=host.querySelector('[data-pn]');build(b?+b.value:(o.n||3))},
  setStart:function(s){var box=host.querySelector('[data-planbox]');if(!box||!P.isDate(s))return;var ds=box.querySelectorAll('[data-pd]'),sd=P.suggestDates(s,ds.length);ds.forEach(function(inp,i){inp.value=sd[i]})},
  read:function(){return readPlan(host.querySelector('[data-planbox]'))}}}
/** Rows for the Change plan dialog: installments already paid stay as they are; the rest of the fee is split over the remaining ones. */
function livePays(p){return (p||[]).filter(function(y){return !y.voided_at})}
function planRowsActive(x,n,pays){var paid=Number(x.amount_paid)||0,fee=Number(x.fee_total)||0,cur=Array.isArray(x.installment_plan)&&x.installment_plan.length?x.installment_plan:null,locked=P.lockedRows(cur,paid,livePays(pays));
 if(cur&&cur.length===n)return {rows:cur.map(function(r){return {amount:r.amount,due:r.due}}),paidUpTo:locked.length};
 var keep=locked.map(function(r){return {amount:r.amount,due:r.due}}),used=keep.reduce(function(a,r){return a+r.amount},0),rest=P.splitEven(Math.max(fee-used,0),Math.max(n-keep.length,1));
 var nx=cur?P.next(cur,paid):null,firstOpen=nx?nx.due:(x.due_date||null),base=keep.length?keep[keep.length-1].due:(x.start_date||today());
 rest.forEach(function(a,i){keep.push({amount:a,due:i===0&&firstOpen?firstOpen:P.addMonths(firstOpen||base,firstOpen?i:i+1)})});
 return {rows:keep,paidUpTo:locked.length}}
/** Schedule list for an active student with a custom plan. */
function schedHtml(x,pays){var st=P.status(x.installment_plan,x.amount_paid,pays),t=today();
 return '<ol class="adm-sched"'+T('sched')+'>'+st.map(function(s){var od=s.status!=='paid'&&s.due<t;return '<li><span class="adm-plan-no">'+E(s.no)+'</span><span class="adm-nw">'+E(pk(s.amount))+'</span><span class="adm-mut adm-nw">due '+E(d(s.due))+'</span><span class="adm-fee '+(s.status==='paid'?'ok':od?'od':'pp')+'">'+E(s.status==='paid'?'Paid'+(s.paid_on?' '+d(s.paid_on):''):s.status==='partial'?pk(s.left)+' open':od?'Overdue':'Due')+'</span></li>'}).join('')+'</ol>'}
var ADM_KEYS=['view_students','see_contacts','edit_student_info','add_students','record_payments','open_payment_slips','discounts_refunds','batches','attendance','notes_tags','reminders','documents_emails','export','view_activity'];
/* owner -> admins -> staff: {id,name,link,form_link} when this staff login is an admin of its own team, else null */
async function teamMe(){try{var r=await DFA.invoke('admission',{action:'pro_me'});return r&&r.data&&r.data.ok&&r.data.is_team_admin===true&&r.data.branch?Object.assign({is_team_admin:true},r.data.branch):null}catch(e){return null}}
/* owner, or a team admin (explicit server flag is_team_admin, never the role string): may run the students they can see, within their own scope */
function isFull(){return ROLE==='admin'||!!(TEAM&&TEAM.is_team_admin===true)}
var TABS=[['db','Dashboard','dashboard'],['ad','Admins','admins',1],['en','Students','students'],['ld','Leads','leads'],['bt','Batches','batches'],['rm','Reminders','reminders'],['ac','Activity','activity'],['rv','Reviews','reviews'],['us','Accounts','accounts',1],['dq','Data check','data-check',1],['sc','Security','security',1],['st','Settings','settings',1]];
async function loadCourses(){try{var c=JSON.parse(sessionStorage.getItem('dfa-adm-courses')||'null');if(c&&Date.now()-c.at<10*60e3&&Array.isArray(c.list)&&c.list.length){COURSES=c.list;sb.from('courses').select('*').order('duration_days').then(function(r){if(r.data&&r.data.length){COURSES=sortCourses(r.data);try{sessionStorage.setItem('dfa-adm-courses',JSON.stringify({at:Date.now(),list:COURSES}))}catch(e){}}});return}}catch(e){}
 COURSES=sortCourses((await sb.from('courses').select('*').order('duration_days')).data||[]);try{sessionStorage.setItem('dfa-adm-courses',JSON.stringify({at:Date.now(),list:COURSES}))}catch(e){}}
function openTab(t){var b=app.querySelector('.adm-tabs [data-t="'+t+'"]');if(b)b.click()}
/* R6: permission changes apply without a reload: re-check on focus / when the tab becomes visible and every 3 minutes (staff only) */
var PSIG=null,PWATCH=false,PLAST=0,PBUSY=false;
function permSig(role,pm){if(role!=='staff')return String(role||'');var o=pm||{};return 'staff|'+Object.keys(o).filter(function(k){return typeof o[k]==='boolean'}).sort().map(function(k){return k+(o[k]?1:0)}).join(',')}
async function permCheck(force){if(PBUSY||PSIG===null)return;if(!force&&Date.now()-PLAST<20e3)return;PLAST=Date.now();PBUSY=true;
 try{var p=await DFA.profile();if(!p)return;var pm=null;if(p.role==='staff'){var r=await sb.from('staff_permissions').select('*').eq('user_id',p.id).maybeSingle();if(r.error)return;pm=r.data||{disabled:false}}
  if(TEAM){var t2=await teamMe();if(!t2||t2.id!==TEAM.id){toast('The owner changed your access. Updating this page…');await init()}return}
  if(permSig(p.role,pm)!==PSIG){toast('An admin changed your access. Updating this page…');await init()}}catch(e){}finally{PBUSY=false}}
function permWatch(){if(PWATCH)return;PWATCH=true;window.addEventListener('focus',function(){permCheck()});document.addEventListener('visibilitychange',function(){if(!document.hidden)permCheck()});setInterval(function(){permCheck(true)},3*60e3)}
/* R6b: listeners on window/document are registered once per key; a re-init replaces the old one instead of adding another */
function on1(k,el,type,fn){var R=window.__admL||(window.__admL={});if(R[k])R[k][0].removeEventListener(R[k][1],R[k][2]);R[k]=[el,type,fn];el.addEventListener(type,fn)}
/* R6b: a re-init (e.g. a permission change) first closes every open dialog, so nothing (amounts, contacts) stays on screen from the old access */
function closeDialogs(){document.querySelectorAll('dialog.adm-dlg').forEach(function(o){if(o.dataset&&o.dataset.saving==='1')return;try{o.close()}catch(e){}o.remove()})}
async function init(){closeDialogs();var p=await DFA.profile();
 if(!p||(p.role!=='admin'&&p.role!=='staff')){app.innerHTML='<div class="ac-card"><h2>Not available</h2><p>This page is for site staff only. <a href="account.html">Go to your account</a>.</p></div>';return}
 ROLE=p.role;MONEY=true;var PERMS=null;TEAM=null;
 /* owner -> admins -> staff: an admin is a staff login that runs its own team; the server gives them every section for their own students only */
 if(ROLE==='staff'){TEAM=await teamMe();if(TEAM){PERMS={disabled:false};ADM_KEYS.forEach(function(k){PERMS[k]=true});PSIG='team|'+TEAM.id;permWatch()}}
 if(ROLE==='staff'&&!TEAM){var sp=await sb.from('staff_permissions').select('*').eq('user_id',p.id).maybeSingle();PERMS=sp.data||{disabled:false};MONEY=!PERMS.disabled&&!!(PERMS.record_payments||PERMS.discounts_refunds);PSIG=permSig(ROLE,PERMS);permWatch();
  if(PERMS.disabled){app.innerHTML='<div class="ac-card"><h2>Staff access is off</h2><p>An admin has switched off your staff access. If you think this is a mistake, please ask an admin. <a href="account.html">Go to your account</a>.</p></div>';return}}
 await loadCourses();
 if(window.ADMPRO)PRO=window.ADMPRO({sb:sb,E:E,T:T,lab:lab,dlg:dlg,toast:toast,pk:pk,d:d,today:today,H:H,P:P,role:ROLE,perms:PERMS,me:p.id,team:TEAM,courses:function(){return COURSES},copts:copts,mopts:mopts,waDigits:waDigits,
  openStudent:function(q){ST.q=String(q||'');ST.filter='all';ST.page=0;ST.batch='';ST.tag='';if(location.hash==='#students')enr();else openTab('en')},
  openFilter:function(f){ST.filter=f||'all';ST.q='';ST.page=0;if(location.hash==='#students')enr();else openTab('en')}});
 var tabs=TABS.filter(function(t){return !t[3]||ROLE==='admin'||(TEAM&&t[0]==='us')}).filter(function(t){return PRO||['en','rv','us','sc','st'].indexOf(t[0])>=0}).filter(function(t){
  if(ROLE!=='staff')return true;
  if(TEAM&&t[0]==='rv')return false; /* reviews stay with the owner */
  if(t[0]==='db'||t[0]==='rv'||t[0]==='en')return !!(PERMS&&PERMS.view_students);
  if(t[0]==='bt')return !!(PERMS&&(PERMS.batches||PERMS.attendance));
  if(t[0]==='rm')return !!(PERMS&&PERMS.reminders&&MONEY); /* F2: reminders need money access too */
  if(t[0]==='ac')return !!(PERMS&&PERMS.view_activity);
  if(t[0]==='ld')return !!(PERMS&&PERMS.view_students); /* website leads of my team */
  if(t[0]==='us')return !!TEAM; /* an admin's Accounts tab lists only their own team */
  return false;
 });
 if(ROLE==='staff'&&!tabs.length){app.innerHTML='<div class="ac-card"><h2>No access yet</h2><p>An admin has not switched on any sections for you yet. If you think this is a mistake, please ask an admin. <a href="account.html">Go to your account</a>.</p></div>';return}
 app.innerHTML='<div class="adm-top">'+(TEAM?'<span class="adm-tag adm-role" title="You run your own team: you see only your own students, and you add your own teachers and staff under Accounts.">Admin'+(TEAM.name?' · '+E(TEAM.name):'')+'</span>':'')+(ROLE==='admin'&&PRO&&PRO.scopeSel?PRO.scopeSel():'')+(ROLE==='staff'&&!TEAM?'<span class="adm-tag adm-role" title="You can use the sections an admin has switched on for you. Contacts stay hidden until you click them (logged). Accounts, Security and Settings are for admins.">Staff</span>':'')+'<label class="adm-tabsel-w"><span class="sr-only">Section</span><select class="adm-tabsel" aria-label="Section" title="Go to another section of the admin portal.">'+tabs.map(function(t){return '<option value="'+t[0]+'">'+t[1]+'</option>'}).join('')+'</select></label></div><div class="ac-tabs adm-tabs" role="tablist">'+tabs.map(function(t,i){return '<button type="button" role="tab" aria-selected="'+(i===0)+'" data-t="'+t[0]+'"'+T(H.tabs[t[0]]||t[1])+'>'+t[1]+'</button>'}).join('')+'</div><div id="adm-body"></div>';
 var RUN={en:function(){enr()},st:settings,sc:security};if(!PRO){RUN.rv=reviews;RUN.us=users}else Object.keys(PRO.tabs).forEach(function(k){RUN[k]=PRO.tabs[k]});
 var NAME={};tabs.forEach(function(t){NAME[t[0]]=t[2]});var sel=app.querySelector('.adm-tabsel');if(ROLE==='admin'&&PRO&&PRO.wireScope)PRO.wireScope(app,function(){var c=app.querySelector('.adm-tabs [aria-selected="true"]');if(c)RUN[c.dataset.t]()});
 app.querySelectorAll('.adm-tabs [data-t]').forEach(function(b){b.onclick=function(){app.querySelectorAll('.adm-tabs [data-t]').forEach(function(x){x.setAttribute('aria-selected',x===b)});sel.value=b.dataset.t;try{var tb2=b.parentNode,l=b.offsetLeft-tb2.offsetLeft;if(l<tb2.scrollLeft||l+b.offsetWidth>tb2.scrollLeft+tb2.clientWidth)tb2.scrollLeft=l-24}catch(e){}RUN[b.dataset.t]();try{history.replaceState(null,'','#'+NAME[b.dataset.t])}catch(e){}}});
 sel.onchange=function(){openTab(sel.value)};
 var tb=app.querySelector('.adm-tabs');function tf(){var r=tb.scrollLeft+tb.clientWidth<tb.scrollWidth-2;tb.classList.toggle('fade-r',r);tb.classList.toggle('fade-l',tb.scrollLeft>2)}tb.addEventListener('scroll',tf,{passive:true});on1('resize',window,'resize',tf);tf();
 function fromHash(){var h=location.hash.slice(1);for(var k in NAME)if(NAME[k]===h)return k;return null}
 openTab(fromHash()||(PRO?'db':'en'));
 on1('hash',window,'hashchange',function(){var t=fromHash();var b=t&&app.querySelector('.adm-tabs [data-t="'+t+'"]');if(b&&b.getAttribute('aria-selected')!=='true')b.click()});
 on1('slash',document,'keydown',function(ev){if(ev.key!=='/'||ev.ctrlKey||ev.metaKey||ev.altKey)return;var a=document.activeElement;if(a&&(/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)||a.isContentEditable)||document.querySelector('dialog[open]'))return;ev.preventDefault();var q=document.getElementById('enq');if(q){q.focus();q.select()}else{openTab('en');setTimeout(function(){var q2=document.getElementById('enq');if(q2)q2.focus()},600)}});
 if(PRO)PRO.counts()}
function qf(B,inp,sel,noun){var i=B.querySelector(inp),c=B.querySelector('[data-cnt]');if(!i)return;var em=document.createElement('p');em.className='adm-mut adm-empty';em.hidden=true;em.textContent='No matching '+noun;var all=B.querySelectorAll(sel);var host=all.length?all[0].closest('.adm-cards,.adm-scroll'):null;if(host)host.parentNode.insertBefore(em,host.nextSibling);
 i.oninput=function(){var q=i.value.trim().toLowerCase(),n=0;all.forEach(function(el){var h=!!q&&el.dataset.q.indexOf(q)<0;el.hidden=h;if(!h)n++});if(c)c.textContent=q?n+' of '+all.length+' '+c.dataset.cnt:c.dataset.t;em.hidden=!(q&&all.length&&!n)}}
/* Hidden courses (courses.active = false, e.g. legacy a2/c1) stay out of the picker unless a record already uses one. */
function copts(sel){return '<option value="">Pick course…</option>'+COURSES.filter(function(c){return c.active!==false||c.code===sel}).map(function(c){return '<option value="'+c.code+'"'+(c.code===sel?' selected':'')+'>'+E(c.name)+' ('+c.duration_days+' days)</option>'}).join('')}
function dlg(html){
 /* QA2: a second click on the same button replaces the dialog instead of stacking another copy on top */
 var t0=(/<h3>([\s\S]*?)<\/h3>/.exec(html)||[])[1]||'';document.querySelectorAll('dialog.adm-dlg').forEach(function(o){if(o.dataset.t===t0){try{o.close()}catch(e){}o.remove()}});
 var g=document.createElement('dialog');g.className='adm-dlg';g.dataset.t=t0;g.innerHTML='<form method="dialog">'+html+'<p class="adm-dmsg adm-mut" role="status"></p><div class="adm-acts"><button class="btn sm" value="ok">Save</button><button class="btn outline sm" value="cancel" formnovalidate>Cancel</button></div></form>';document.body.appendChild(g);g.addEventListener('close',function(){g.remove()});g.dataset.at=Date.now();g.showModal();return g}
function whoLine(x){return x?(x.full_name||x.email||'this student')+' · '+(x.student_id||'no ID yet'):'this student'}
/* F5: the server sends has_docs (not the invoice number) to staff without money access */
function hasDocs(x){return !!(x&&(x.invoice_no||x.has_docs))}
/* R8: failed file jobs on the Files row. The server already sanitised last_error (staff get a fixed sentence). Escape and cap anyway. */
function jobErrHtml(jobs,already){var seen=String(already||'');return ((jobs||[]).filter(function(j){return j&&j.last_error&&j.last_error!==seen}).map(function(j){var t=String(j.last_error).slice(0,180);return '<span class="adm-mut adm-blk adm-err" data-jerr="'+E(j.kind||'')+'">'+E((j.label||'File job')+': '+t)+'</span>'}).join(''))}
async function attachJobErrors(rows){if(!rows||!rows.length)return;try{var r=await DFA.invoke('admission',{action:'pro_doc_jobs',ids:rows.map(function(x){return x.id})});var by=(r.data&&r.data.ok&&r.data.jobs)||{};rows.forEach(function(x){x.jobs=by[x.id]||by[String(x.id)]||[]})}catch(e){rows.forEach(function(x){if(!x.jobs)x.jobs=[]})}}

function resendDlg(id,cert,bal,x){var who=whoLine(x);var g=dlg('<h3>Resend documents</h3><p class="adm-mut">Email to <b>'+E(who)+'</b> from admission@. Choose what to send.</p><label class="adm-ck" title="Attach the Confirmation of Registration PDF."><input type="checkbox" name="i" value="admission" checked> Admission form</label>'+(MONEY?'<label class="adm-ck" title="Attach every fee receipt this student has."><input type="checkbox" name="i" value="receipt" checked> Fee receipt(s)</label>':'')+'<label class="adm-ck'+(cert?'':' adm-dis')+'" title="Attach the participation certificate (only once it is issued)."><input type="checkbox" name="i" value="certificate"'+(cert?'':' disabled')+'> Certificate'+(cert?'':' (not issued)')+'</label>'+(MONEY?'<label class="adm-ck'+(bal?'':' adm-dis')+'" title="Add a fee reminder with the open balance, due date and bank details."><input type="checkbox" name="i" value="reminder"'+(bal?'':' disabled')+'> Payment reminder'+(bal?'':' (no balance due)')+'</label>':'')+'');
 var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg');f.querySelector('[value=ok]').textContent='Email to student';f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();var it=[].map.call(f.querySelectorAll('input[name=i]:checked'),function(x){return x.value});if(!it.length){m.textContent='Pick at least one item.';return}
  if(!confirm('Email '+it.join(', ')+' to '+who+' now?'))return;var sb2=f.querySelector('[value=ok]');sb2.disabled=true;m.textContent='Sending…';var r,tries=0;do{r=await DFA.invoke('admission',{action:'resend',id:id,items:it});if(r.data&&r.data.retry)m.textContent='Preparing documents… ('+(++tries)+')'}while(r.data&&r.data.retry&&tries<5);sb2.disabled=false;
  if(r.data&&r.data.ok&&r.data.email==='sent'){g.close();alert('Sent: '+r.data.items.join(', '));enr(document.getElementById('enf').value)}else m.textContent=(r.data&&r.data.error)||(r.data&&r.data.email==='off'?'Email sending is switched off.':'Could not send.')}}
function regenRun(id,m,onlyReceipts){var done=[],n=0;return (async function loop(){while(n<12){n++;var r=await DFA.invoke('admission',{action:'regen_docs',id:id,done:done,receipts_only:!!onlyReceipts});if(!r.data||r.data.error){if(m)m.textContent=(r.data&&r.data.error)||'Could not rebuild the documents.';return false}if(!r.data.remaining&&!r.data.built){if(m)m.textContent='Documents rebuilt.';return true}done.push(r.data.built);if(m)m.textContent='Rebuilding documents… '+done.length+' done'+(r.data.remaining?', '+r.data.remaining+' to go':'')}return false})()}
function infoDlg(id){var g=dlg('<h3>Student details on documents</h3><p class="adm-mut">Loading…</p>');g.classList.add('adm-wide');var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]');ok.textContent='Save details';ok.disabled=true;
 DFA.invoke('admission',{action:'student_info_get',id:id}).then(function(r){var D=r.data;if(!D||D.error){f.querySelector('.adm-mut').textContent=(D&&D.error)||'Could not load the details.';return}
  var hist=(D.history||[]).filter(function(h){return h.kind==='student_info'});
  var lockContact=D.contacts_shown===false,rows=D.fields.map(function(F){var k=F.key,v=D.effective[k]||'',rg=D.registration[k]||'',ov=D.overrides&&D.overrides[k],hideC=lockContact&&(k==='email'||k==='phone');var hk=H['inf_'+k]?'inf_'+k:'infField',at=' data-reg="'+E(rg)+'"'+(hideC?' readonly':'') ,inp=k==='dob'?'<input type="date" name="dob"'+T(hk)+' value="'+E(/^\d{4}-\d{2}-\d{2}$/.test(v)?v:'')+'"'+at+'>':k==='address'?'<textarea name="address" rows="2"'+T(hk)+at+'>'+E(v)+'</textarea>':'<input name="'+k+'"'+T(hk)+' value="'+E(v)+'"'+(k==='email'?' type="email"':k==='phone'?' inputmode="tel"':'')+at+'>';
   return '<label class="adm-fl adm-if'+(ov?' adm-ov':'')+'" data-k="'+k+'"><span class="adm-ifh">'+E(F.label)+'<span class="adm-tag"'+T(ov?'infEdited':'infForm')+'>'+(ov?'Edited':'From form')+'</span></span>'+inp+'<small class="adm-mut">Registration form: '+(rg?E(k==='dob'?d(rg)||rg:rg):'<i>empty</i>')+'</small></label>'}).join('');
  f.querySelector('.adm-mut').outerHTML='<p class="adm-mut">These details are printed on the admission form and receipts. Each field starts with the registration form answer; change it only if it is wrong. Leave a field empty to go back to the form answer. The login email ('+E(D.login_email)+') does not change here.</p>'+(D.has_registration?'':'<p class="adm-warn">No registration form row was found for this email, so most fields are empty. Fill them in here.</p>')+'<div class="adm-ifg" data-if>'+rows+'</div>'+(D.has_certificate?'<p class="adm-warn" data-certw hidden>A certificate is already issued. If you change the name, the certificate is made again with the new name (same number and verify code). Copies sent earlier keep the old name.</p>':'')+'<label class="adm-fl">Reason (optional)<input name="reason" maxlength="300" placeholder="For example: date of birth checked against CNIC"'+T('infReason')+'></label>'+(hist.length?'<details class="adm-histd"><summary>Change history ('+hist.length+')</summary><ul>'+hist.map(function(h){return '<li><b>'+E(new Date(h.changed_at).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}))+'</b> · '+E(h.changed_by)+(h.reason?' · '+E(h.reason):'')+'<br>'+Object.keys(h.new_values||{}).map(function(k){return E(k)+': '+E((h.old_values||{})[k]||'–')+' → '+E(h.new_values[k]||'–')}).join('; ')+'</li>'}).join('')+'</ul></details>':'');
  ok.disabled=false;
  f.addEventListener('input',function(ev){var l=ev.target.closest('.adm-if');if(!l)return;if(l.dataset.k==='full_name'){var cw=f.querySelector('[data-certw]');if(cw)cw.hidden=ev.target.value.trim()===(D.effective.full_name||'')}var x=ev.target,rg=x.dataset.reg||'',ch=x.value.trim()&&x.value.trim()!==rg;l.classList.toggle('adm-ov',!!ch);var t=l.querySelector('.adm-tag');t.textContent=ch?'Edited':'From form'});
  f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();if(!f.reportValidity())return;var info={};D.fields.forEach(function(F){if(D.contacts_shown===false&&(F.key==='email'||F.key==='phone'))return;var x=f.elements[F.key];info[F.key]=x?x.value:''});ok.disabled=true;m.textContent='Saving…';
   var s=await DFA.invoke('admission',{action:'student_info_save',id:id,info:info,reason:f.elements.reason.value});if(!s.data||s.data.error){ok.disabled=false;var err=(s.data&&s.data.error)||'Could not save.';m.textContent=err;if(s.data&&(s.data.code==='conflict'||err==='Record changed, reload')){var rb=document.createElement('button');rb.type='button';rb.className='adm-sbtn';rb.textContent='Reload';rb.onclick=function(){g.close();infoDlg(id)};m.appendChild(document.createTextNode(' '));m.appendChild(rb)}return}
   if(s.data.unchanged){g.close();toast('Nothing changed.');return}
   if(s.data.regen&&confirm('Saved. Rebuild the admission form'+(s.data.certificate?', receipts and certificate':' and receipts')+' now with the new details? (Nothing is emailed.)')){await regenRun(id,m)}g.close();toast('Student details saved.');enr(document.getElementById('enf').value)}})}
function fixDlg(x,p,pays){var live=(pays||[]).filter(function(y){return !y.voided_at}),paid=+x.amount_paid||0,fee=+x.fee_total||0;
 var g=dlg('<h3>Correct payment '+E(p.invoice_no||'')+'</h3><p class="adm-mut">Saved: <b>'+E(pk(p.amount))+'</b> on '+E(d(String(p.paid_on||'').slice(0,10))||'–')+' · '+E(P.METHODS[p.method]||'method not set')+'.</p><div data-cf><label class="adm-ck"'+T('fixEdit')+'><input type="radio" name="mode" value="edit" checked'+T('fixEdit')+'> Change amount, date or method</label><label class="adm-ck"'+T('fixVoid')+'><input type="radio" name="mode" value="void"'+T('fixVoid')+'> Void this payment (entered by mistake)</label><div data-fe><label class="adm-fl">Correct amount (PKR)<input type="number" name="amount" min="1" step="1" value="'+(+p.amount||'')+'" required'+T('fixAmt')+'></label><label class="adm-fl">Date received<input type="date" name="paid_on" max="'+today()+'" value="'+E(String(p.paid_on||'').slice(0,10))+'" required'+T('fixDate')+'></label><label class="adm-fl">Paid by<select name="method"'+T('method')+'>'+mopts()+'</select></label></div><label class="adm-fl">Reason (required)<input name="reason" required minlength="3" maxlength="300" placeholder="For example: typed 7 instead of 6,500"'+T('fixReason')+'></label><p class="adm-sum" data-fs aria-live="polite"></p><p class="adm-mut adm-small">The receipt keeps number '+E(p.invoice_no||'')+' and is issued again marked <b>Revised</b> (the earlier PDF is kept). Later receipts, the admission form, the balance and reminders are updated. Nothing is emailed; use Resend documents afterwards if needed. The change is logged with your name and the reason.</p></div>');
 g.classList.add('adm-wide');var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]'),fs=f.querySelector('[data-fs]');ok.textContent='Save correction';f.elements.method.value=p.method||'';
 function upd(){var vd=f.elements.mode.value==='void';f.querySelector('[data-fe]').hidden=vd;f.elements.amount.required=!vd;f.elements.paid_on.required=!vd;var na=vd?0:Math.max(+f.elements.amount.value||0,0),np=paid-(+p.amount||0)+na;
  fs.innerHTML='Paid so far: <b>'+pk(paid)+'</b> → <b>'+pk(np)+'</b>'+(fee?' · Balance: '+pk(Math.max(fee-paid,0))+' → <b>'+pk(Math.max(fee-np,0))+'</b>'+(np>fee?' <span class="adm-warn">More than the fee of '+pk(fee)+'</span>':np>=fee?' · <span class="adm-fee ok">Paid in full</span>':''):'');ok.disabled=fee&&np>fee}
 f.addEventListener('input',upd);f.addEventListener('change',upd);upd();
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();if(!f.reportValidity())return;var vd=f.elements.mode.value==='void';
  if(!confirm(vd?'Void payment '+(p.invoice_no||'')+' of '+pk(p.amount)+'? It stays in the history but no longer counts.':'Change payment '+(p.invoice_no||'')+' from '+pk(p.amount)+' to '+pk(f.elements.amount.value)+'?'))return;ok.disabled=true;m.textContent='Saving…';
  var r=await DFA.invoke('admission',{action:'payment_correct',id:x.id,payment_id:p.id,void:vd,amount:+f.elements.amount.value,paid_on:f.elements.paid_on.value,method:f.elements.method.value,reason:f.elements.reason.value});
  if(!r.data||r.data.error){ok.disabled=false;m.textContent=(r.data&&r.data.error)||'Could not save the correction.';return}
  if(r.data.warning)alert(r.data.warning);m.textContent='Saved. Paid '+pk(r.data.amount_paid)+', balance '+pk(r.data.balance_due)+'. Rebuilding documents…';await regenRun(x.id,m);g.close();toast('Payment corrected.');enr(document.getElementById('enf').value)}}
var WA_PORTAL='https://www.deutschfuralle.com/portal.html';
function waDlg(x){var dig=waDigits(x.phone),cert=x.certificate_no&&!x.certificate_revoked_at,MK=!!x.masked;if(MK)dig=x.has_phone?'reveal':'';
 var g=dlg('<h3>WhatsApp '+E((x.full_name||'student').split(/\s+/)[0])+'</h3><p class="adm-mut">The welcome message opens in WhatsApp; you press send yourself. WhatsApp links can\'t carry files, so ticked documents are added as download links that stop working after 48 hours. The student can always download them from the portal.</p><div data-wad><label class="adm-ck"'+T('waAdm')+'><input type="checkbox" name="i" value="admission"> Admission form</label><label class="adm-ck"'+T('waRcpt')+'><input type="checkbox" name="i" value="receipt"> Latest fee receipt</label><label class="adm-ck'+(cert?'':' adm-dis')+'"'+T('waCert')+'><input type="checkbox" name="i" value="certificate"'+(cert?'':' disabled')+'> Certificate'+(cert?'':' (not issued)')+'</label><button type="button" class="btn outline sm" data-wap'+T('waPrev')+'>Preview message</button><label class="adm-fl" data-wapv hidden>Message preview<textarea rows="9" readonly title="The exact text WhatsApp will open with. You can still edit it in WhatsApp before sending."></textarea></label></div>');
 g.classList.add('adm-wide');var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),ok=f.querySelector('[value=ok]'),pv=f.querySelector('[data-wapv]'),ta=pv.querySelector('textarea'),text='';ok.textContent=dig?'Open WhatsApp':'Copy message';ok.disabled=true;
 f.addEventListener('change',function(ev){if(ev.target.name==='i'){ok.disabled=true;pv.hidden=true}});
 if(MK)f.querySelectorAll('[data-wad] .adm-ck').forEach(function(l){l.remove()});
 f.querySelector('[data-wap]').onclick=async function(){var it=[].map.call(f.querySelectorAll('input[name=i]:checked'),function(c){return c.value}),b=this,em=x.email;
  if(MK){try{em=await PRO.reveal(x.id,'email','whatsapp message')}catch(e){m.textContent=e.message;return}}
  text=waMsg(x.full_name,x.student_id,x.batch_code,em);
  if(it.length){b.disabled=true;m.textContent='Preparing links…';var r,tries=0;do{r=await DFA.invoke('admission',{action:'wa_links',id:x.id,items:it});if(r.data&&r.data.retry)m.textContent='Preparing documents… ('+(++tries)+')'}while(r.data&&r.data.retry&&tries<5);b.disabled=false;
   if(!r.data||!r.data.ok){m.textContent=(r.data&&r.data.error)||'Could not prepare the links.';return}
   text=text.replace(/\n\nBest regards,/,'\n\nYour documents (links work until '+r.data.expires+'):\n'+r.data.links.map(function(l){return '• '+l.label+': '+l.url}).join('\n')+'\nYou can also download them any time from your student portal: '+r.data.portal+'\n\nBest regards,')}
  m.textContent='';ta.value=text;pv.hidden=false;ok.disabled=false};
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();if(!text)return;
  if(dig==='reveal'){var w=window.open('','_blank');try{dig=waDigits(await PRO.reveal(x.id,'phone','whatsapp message'))}catch(e){dig=''}if(!dig&&w)w.close();if(dig){var u='https://wa.me/'+dig+'?text='+encodeURIComponent(text);if(w){w.opener=null;w.location=u}else window.open(u,'_blank','noopener');g.close();return}}
  if(dig){window.open('https://wa.me/'+dig+'?text='+encodeURIComponent(text),'_blank','noopener');g.close();return}
  try{await navigator.clipboard.writeText(text);toast('Message copied. Paste it into WhatsApp.');g.close()}catch(_){ta.focus();ta.select();m.textContent='Copy the text above (Ctrl+C).'}}}
function payDlg(id,bal,x){var nx=x&&Array.isArray(x.installment_plan)?P.next(x.installment_plan,x.amount_paid):null,pre=nx?Math.min(nx.left,bal):bal;
 var g=dlg('<h3>Add an installment payment</h3><p class="adm-mut">Balance due: PKR '+bal.toLocaleString('en-US')+'.'+(nx?' Next: installment '+nx.no+' of '+nx.of+', '+pk(nx.left)+' due '+d(nx.due)+'.':'')+' A new receipt is created for this payment.</p><label class="adm-fl">Amount received (PKR)<input type="number" name="amt" min="1" max="'+bal+'" value="'+pre+'" required title="Money received in this payment. Filled in with the next installment; change it if the student paid a different amount (it can cover more than one installment)."></label><label class="adm-fl">Date received<input type="date" name="dt" value="'+today()+'" required title="Date the money arrived. Printed on the receipt."></label><label class="adm-fl">Paid by (optional)<select name="pm" title="'+E(H.method)+'">'+mopts()+'</select></label>'+(PRO?PRO.payFields():'')+'<label class="adm-fl">Or a link to the payment slip (optional)<input type="url" name="pf" placeholder="https://drive.google.com/…" title="Link to the payment screenshot (for example on Google Drive), kept with the payment for your records. Use this or upload the slip above."></label><label class="adm-ck" title="Email the new receipt to the student. Only sent when student emails are switched on in Settings."><input type="checkbox" name="em" checked> Email the receipt to the student</label>');
 var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg');f.querySelector('[value=ok]').textContent='Save payment';
 /* QA3: the slip is checked as soon as it is picked (same rules as Add ref/proof), and again before the payment is saved */
 if(f.pfile&&PRO)f.pfile.onchange=async function(){m.classList.remove('adm-err');m.textContent='';var bad=f.pfile.files[0]?await PRO.slipCheck(f.pfile.files[0]):null;if(bad){m.textContent=bad;m.classList.add('adm-err')}};
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();if(!f.reportValidity())return;var sb2=f.querySelector('[value=ok]');m.classList.remove('adm-err');
  var file=f.pfile&&f.pfile.files[0],ref=f.ref?f.ref.value.trim():'';if(file&&PRO){var bad=await PRO.slipCheck(file);if(bad){m.textContent=bad;m.classList.add('adm-err');return}}sb2.disabled=true;m.textContent='Saving…';if(file&&file.size>15*1024*1024){sb2.disabled=false;m.textContent='The slip file is too big. Pick one under 15 MB (it is made smaller before upload).';return}
  var r=await DFA.invoke('admission',{action:'record_payment',id:id,amount:+f.amt.value,paid_on:f.dt.value,proof_url:f.pf.value||null,method:f.pm.value||undefined,email:f.em.checked,reference:ref||undefined});
  var pw='';if(r.data&&r.data.ok&&file&&r.data.payment&&r.data.payment.id){m.textContent='Uploading the payment slip…';try{await PRO.uploadProof(r.data.payment.id,file,ref)}catch(e){pw='\nThe payment is saved, but the slip did not upload ('+(e&&e.message||e)+'). Use Add ref/proof in the payment history to try again.'}}sb2.disabled=false;
  if(r.data&&r.data.ok){g.close();PRO&&PRO.invalidate();alert('Payment saved ('+r.data.payment.invoice_no+'). Balance now PKR '+Number(r.data.balance_due||0).toLocaleString('en-US')+'. Receipt email: '+(r.data.email==='sent'?'sent':r.data.email)+(r.data.warning?'\n'+r.data.warning:'')+pw);enr(document.getElementById('enf').value)}else m.textContent=(r.data&&r.data.error)||'Could not save the payment.'}}
function planDlg(x,pays){var fee=Number(x.fee_total)||0,cur=Array.isArray(x.installment_plan)?x.installment_plan:null;
 var g=dlg('<h3>'+(cur?'Change installment plan':'Set installment plan')+'</h3><p class="adm-mut">Total fee '+pk(fee)+' · paid so far '+pk(x.amount_paid)+'. Installments already paid stay as they are. The amounts must add up to the total fee. The first open installment becomes the due date for reminder emails.</p><div data-pdh></div>');
 g.classList.add('adm-wide');var f=g.querySelector('form'),m=g.querySelector('.adm-dmsg'),host=g.querySelector('[data-pdh]'),ok=f.querySelector('[value=ok]');ok.textContent='Save plan';ok.title='Save this schedule. Nothing is emailed.';
 var ed=wirePlan(host,function(){return {fee:fee,start:x.start_date||today()}},{n:cur?cur.length:Math.max(2,Math.min(5,(x.amount_paid>0?1:0)+2)),rows:function(n){return planRowsActive(x,n,pays).rows},paidUpTo:function(){return P.lockedRows(Array.isArray(x.installment_plan)&&x.installment_plan.length?x.installment_plan:null,x.amount_paid,livePays(pays)).length}});
 f.onsubmit=async function(ev){if(ev.submitter&&ev.submitter.value==='cancel')return;ev.preventDefault();var np=P.normalize(ed.read());if(np.error){m.textContent=np.error;return}
  if(fee&&np.total!==fee){m.textContent='The installments add up to '+pk(np.total)+', but the total fee is '+pk(fee)+'. Make them match.';return}
  ok.disabled=true;m.textContent='Saving…';var r=await DFA.invoke('admission',{action:'set_plan',id:x.id,installments:np.plan.map(function(y){return {amount:y.amount,due:y.due}})});ok.disabled=false;
  if(r.data&&r.data.ok){g.close();toast('Plan saved'+(r.data.due_date?'. Next due '+d(r.data.due_date):''));enr(document.getElementById('enf').value)}else m.textContent=(r.data&&r.data.error)||'Could not save the plan.'}}
var ENRSEQ=0;
/* QA2: one card = one function, so a single card can be redrawn in place (refreshOne) after tags, batch, certificate or TEST changes. */
function cardHtml(x,PAYS){var pend=x.status==='pending';
  /* R6b: course and start date on a pending card are part of activation (admin-only): staff see the course as text, no date picker */
  var PA=pend&&isFull();
  var crs=pend&&!PA?'<span class="adm-nw">'+E((COURSES.find(function(c){return c.code===x.course_code})||{}).name||x.course_label||'–')+'</span>':pend?'<select data-c'+T('coursePend')+' aria-label="Course">'+copts(x.course_code)+'</select>'+(x.course_label&&!x.course_code?'<span class="adm-mut adm-blk">Form: '+E(x.course_label)+'</span>':''):'<span class="adm-nw">'+E((COURSES.find(function(c){return c.code===x.course_code})||{}).name||x.course_label||'–')+'</span>';
  var L=[];if(hasDocs(x)&&!pend){L.push('<a class="adm-pill" target="_blank" rel="noopener" href="doc.html?id='+x.id+'&type=admission"'+T('formPill')+'>Admission form</a>');if(MONEY)L.push(DFA.receiptPills(x.id,PAYS[x.id],'adm-pill',x.invoice_no,x.installment_plan&&x.installment_plan.length))}
  if(x.receipt_url&&/^https:\/\/drive\.google\.com\/(open\?id=|file\/d\/|uc\?(export=\w+&)?id=)[\w-]{15,}/.test(x.receipt_url))L.push('<a class="adm-pill" href="'+E(x.receipt_url)+'" target="_blank" rel="noopener"'+T('proof')+'>Payment proof</a>');
  var cert='';if(x.certificate_no){cert='<span class="adm-nw">'+E(x.certificate_no)+'</span>'+(x.certificate_revoked_at?' <b>(revoked)</b>':'')+' <a class="adm-tl" target="_blank" rel="noopener" href="verify.html?code='+encodeURIComponent(x.certificate_code||'')+'"'+T('cert')+'>Verify</a>';L.push('<a class="adm-pill" target="_blank" rel="noopener" href="doc.html?id='+x.id+'&type=cert"'+T('certPill')+'>Certificate</a>');}else if(x.certificate_hold)cert='On hold';
  var acc=pend&&!PA?'':pend?'<label class="adm-mut adm-nw">Start <input type="date" data-s value="'+today()+'"'+T('startPend')+'></label>':(x.start_date?'<span class="adm-nw">'+d(x.start_date)+' → '+d(x.end_date)+'</span>':'');
  var fee='',hasPlan=Array.isArray(x.installment_plan)&&x.installment_plan.length;
  if(!pend&&x.fee_total){var od=x.balance_due>0&&x.due_date&&x.due_date<today();fee='<span class="adm-nw">Paid '+pk(x.amount_paid)+' / Total '+pk(x.fee_total)+'</span>'+(x.balance_due>0?'<span class="adm-blk">Balance <b>'+pk(x.balance_due)+'</b>'+(x.due_date?' · due '+d(x.due_date):'')+'</span>':'')+' <span class="adm-fee '+(x.balance_due<=0?'ok':od?'od':'pp')+'">'+(x.balance_due<=0?'Paid in full':od?'Overdue':'Partially paid')+'</span>'+(hasPlan?schedHtml(x,livePays(PAYS[x.id])):'')}
  if(pend)fee='<label class="adm-mut adm-nw">'+lab('plan','Plan')+' <select data-plan'+T('plan')+'><option value="full">Full payment</option><option value="two">2 installments</option><option value="custom">Custom plan (2 to 5 installments)</option></select></label> <label class="adm-mut adm-nw" data-faw hidden>First payment PKR <input type="number" min="1" step="1" data-fa style="width:110px"'+T('first')+'></label><div data-pw hidden></div><label class="adm-mut adm-nw">'+lab('method','Paid by')+' <select data-pm'+T('method')+'>'+mopts()+'</select></label>'+(PRO?' <label class="adm-mut adm-nw">Transaction ID <input data-ref maxlength="80" autocomplete="off" style="width:150px" placeholder="optional"'+T('ref')+'></label>':'');
  var sent=x.last_docs_sent_at?'<span class="adm-mut"'+T('sent')+'>'+new Date(x.last_docs_sent_at).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+(x.last_docs_sent_items?' · '+E(x.last_docs_sent_items):'')+'</span>':'';
  function row(k,v,h){return v?'<div class="adm-r"><dt>'+(h?lab(h,k):k)+'</dt><dd>'+v+'</dd></div>':''}
  function sec(t,h,body,btns,cls){return body||btns?'<section class="adm-sec'+(cls?' '+cls:'')+'"><h4 class="adm-sh">'+lab(h,t)+'</h4>'+(body?'<dl class="adm-dl">'+body+'</dl>':'')+(btns?'<div class="adm-acts">'+btns+'</div>':'')+'</section>':''}
  function bt(a,txt,hint,cls,attrs){return '<button type="button" class="btn sm'+(cls?' '+cls:'')+'" data-a="'+a+'"'+T(hint)+(attrs||'')+'>'+txt+'</button>'}
  var paidSt=x.balance_due<=0,od2=!pend&&x.balance_due>0&&x.due_date&&x.due_date<today(),act=x.status==='active'||x.status==='expired';
  var tags='<span class="adm-st st-'+x.status+'"'+T('status')+'>'+x.status+'</span>'+(!pend&&x.fee_total?'<span class="adm-fee '+(paidSt?'ok':od2?'od':'pp')+'"'+T('fee')+'>'+(paidSt?'Paid in full':od2?'Overdue':'Partially paid')+'</span>':'')+(x.welcome_sent_at?'<span class="adm-mut">Welcome sent</span>':'');
  var head='<header class="adm-ch"><div class="adm-cid"><b class="adm-cn">'+E(x.full_name||'–')+'</b><span class="adm-mut">'+[x.student_id&&E(x.student_id),x.batch_code&&E(x.batch_code),'Registered '+d(x.created_at)].filter(Boolean).join(' · ')+'</span></div><div class="adm-tags">'+tags+'</div></header>';
  var who=row('Email',E(x.email))+row('Mobile',x.phone&&'<span class="adm-nw">'+E(x.phone)+'</span>')+row('Course',crs,pend?'coursePend':'course')+row('Access',acc,pend?'startPend':'access');
  var feeBody,feeBtns='';
  if(pend){feeBody=row('Plan',fee,'plan');feeBtns=bt('pay','Payment received','pay')+bt('rev','Remove','remove','outline danger')}
  else{var stat=x.fee_total?'<div class="adm-stats"><div'+T('statPaid')+'><small>Paid</small><b>'+pk(x.amount_paid)+'</b></div><div'+T('statTotal')+'><small>Total fee</small><b>'+pk(x.fee_total)+'</b></div><div class="'+(x.balance_due>0?(od2?'od':'pp'):'ok')+'"'+T('statBal')+'><small>Balance</small><b>'+pk(x.balance_due)+'</b>'+(x.balance_due>0&&x.due_date?'<small>due '+d(x.due_date)+'</small>':'')+'</div></div><div class="adm-bar2" role="progressbar" aria-label="Fee paid" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(Math.min(100,100*(x.amount_paid||0)/x.fee_total))+'"><span style="width:'+Math.min(100,100*(x.amount_paid||0)/x.fee_total).toFixed(1)+'%"></span></div>'+(hasPlan?schedHtml(x,livePays(PAYS[x.id])):''):'';
   feeBody=(stat?'<div class="adm-r adm-full"><dd>'+stat+'</dd></div>':'')+row('Invoice No.',x.invoice_no&&'<span class="adm-nw">'+E(x.invoice_no)+'</span>','inv')+row('Payments',histHtml(PAYS[x.id],act),'hist');
   if(x.balance_due>0)feeBtns=bt('inst','Add installment payment','inst','',' data-bal="'+x.balance_due+'"')+bt('plan',hasPlan?'Change installment plan':'Set installment plan','planEdit','outline');
   if(!MONEY){feeBody='';feeBtns=''}} /* F5: no invoice number without money access */
  var docBody=row('Files',(L.length?'<div class="adm-links">'+L.join('')+'</div>':'')+(x.docs_error?'<span class="adm-mut adm-blk">'+E(x.docs_error)+'</span>':'')+jobErrHtml(x.jobs,x.docs_error)+(!L.length&&pend?'<span class="adm-mut">No receipt uploaded</span>':''),'docs')+row('Last sent',sent,'sent');
  var docBtns=hasDocs(x)&&!pend?bt('resend','Resend documents','resend','outline',' data-cert="'+(x.certificate_no&&!x.certificate_revoked_at?1:0)+'" data-bal="'+(x.balance_due>0?1:0)+'"')+bt('regen','Rebuild documents','regen','outline')+(x.last_docs_sent_at?(waDigits(x.phone)||x.has_phone?bt('wa','WhatsApp student','wa','adm-wa'):bt('wacopy','WhatsApp message','wacopy','outline')):''):'';
  var certBtns=act&&!x.certificate_no?bt('cert','Issue participation certificate','certify','outline',' data-end="'+E(x.end_date||'')+'"')+bt('hold',x.certificate_hold?'Release certificate hold':'Hold certificate',x.certificate_hold?'release':'hold','outline',' data-h="'+(x.certificate_hold?0:1)+'"'):'';
  if(x.certificate_no)certBtns+=bt('crev',x.certificate_revoked_at?'Restore certificate':'Revoke certificate',x.certificate_revoked_at?'crestore':'crev','outline'+(x.certificate_revoked_at?'':' danger'),' data-u="'+(x.certificate_revoked_at?1:0)+'"');
  var foot=x.status==='active'?'<footer class="adm-cf">'+bt('rev','Revoke','revoke','outline danger')+'</footer>':'';
  return '<article class="adm-card" data-id="'+x.id+'" data-stid="'+E(x.student_id||'')+'" data-seq="'+ENRSEQ+'" data-q=""'+E([x.full_name,x.email,x.phone,x.student_id,x.batch_code,x.invoice_no,x.certificate_no].join(' ').toLowerCase())+'">'+head+'<div class="adm-secs">'+
   sec('Student','secStudent',who,bt('info','Edit student details','info','outline'))+
   ((!MONEY&&!pend)||(pend&&!isFull())?'':sec(pend?'Payment':'Fees and payments',pend?'plan':'fee',feeBody,feeBtns,'adm-sec-fee'))+
   (pend&&!L.length&&!x.docs_error&&!((x.jobs||[]).some(function(j){return j&&j.last_error}))?'':sec('Documents','docs',docBody,docBtns))+
   (pend?'':sec('Certificate','cert',row('Number',cert,'cert'),certBtns))+'</div>'+foot+'</article>'}
function wireCards(B,rows,PAYS,filter){B.querySelectorAll('[data-plan]').forEach(function(p){var card=p.closest('.adm-card'),dd=p.closest('dd'),pw=dd.querySelector('[data-pw]'),cs=card.querySelector('[data-c]'),ss=card.querySelector('[data-s]'),ed=null;
  p.onchange=function(){dd.querySelector('[data-faw]').hidden=p.value!=='two';pw.hidden=p.value!=='custom';if(p.value==='custom'&&!ed)ed=pw._ed=wirePlan(pw,function(){return {fee:cfee(cs.value),start:ss.value}},{first:true,n:3})};
  cs.addEventListener('change',function(){if(ed)ed.rebuild()});ss.addEventListener('change',function(){if(ed)ed.setStart(ss.value)})});
 B.querySelectorAll('[data-doc]').forEach(function(a){a.onclick=async function(ev){ev.preventDefault();var w=window.open('','_blank'),t=a.textContent;a.textContent='Opening…';var r5=await DFA.invoke('admission',{action:'doc_file_admin',id:+a.dataset.di,kind:a.dataset.doc});a.textContent=t;
  if(r5.data&&r5.data.url){if(w)w.location=r5.data.url;else location.href=r5.data.url}else{if(w)w.close();alert((r5.data&&r5.data.error)||'Could not open the document.')}}});
 B.querySelectorAll('[data-ci]').forEach(function(a){a.onclick=async function(ev){ev.preventDefault();var w=window.open('','_blank');a.textContent='Creating…';var r4=await DFA.invoke('admission',{action:'cert_file_admin',id:+a.dataset.ci});a.textContent='View image';
  if(r4.data&&r4.data.url){if(w)w.location=r4.data.url;else location.href=r4.data.url}else{if(w)w.close();alert((r4.data&&r4.data.error)||'Could not create the certificate image.')}}});
 B.querySelectorAll('[data-a]').forEach(function(b){b.onclick=async function(){var tr=b.closest('[data-id]'),id=+tr.dataset.id,res;
  /* QA2: the action is bound to this card's enrollment id + Student ID; a card that re-rendered under the click does nothing */
  var x0=rows.find(function(y){return y.id===id});if(!x0||!tr.isConnected||(tr.dataset.stid||'')!==String(x0.student_id||'')){toast('The list changed under your click. Nothing was done. Try again.');return}
  var WHO=(x0.full_name||x0.email||'this student')+(x0.student_id?' · '+x0.student_id:''),SID=x0.student_id||undefined;function cfm(t){return confirm('Student: '+WHO+'\n\n'+t)}
  if(b.dataset.a==='hold'||b.dataset.a==='crev'){var hold=b.dataset.a==='hold',on=hold?b.dataset.h==='1':b.dataset.u!=='1';
   if(!cfm(hold?(on?'Hold this certificate? It will NOT be issued automatically when the course ends (e.g. the student did not attend).':'Release the hold? The certificate will be issued automatically after the course ends.'):(on?'Revoke this certificate? The verify page will stop showing it as valid.':'Restore this certificate as valid?')))return;
   var cr='';if(!hold&&on){cr=(prompt('Student: '+WHO+'\n\nWhy is this certificate revoked? (kept in the activity log)')||'').trim();if(cr.length<3)return alert('Write a short reason to revoke the certificate.')}
   b.disabled=true;res=await DFA.invoke('admission',hold?{action:'cert_hold',id:id,hold:on,expect_sid:SID}:{action:'cert_revoke',id:id,undo:!on,expect_sid:SID,confirm:on?'REVOKE':undefined,reason:on?cr:undefined});b.disabled=false;
   if(res.error||(res.data&&res.data.error)){alert((res.data&&res.data.error)||'Something went wrong.');return}refreshOne(id);return}
  if(b.dataset.a==='cert'){var end=b.dataset.end?new Date(Date.parse(b.dataset.end)-15*864e5).toISOString().slice(0,10):'',today=new Date().toISOString().slice(0,10);
   if(end&&end>today){if(!cfm('This course ends on '+end+'. Issue the participation certificate early anyway?'))return}else if(!cfm('Issue a Course Participation Certificate for this student?'))return;
   var mail=cfm('Also email the certificate to the student now?\n\nOK = email it, Cancel = issue only. (Emailing works only when certificates are switched on in Settings; the email log shows the result.)');
   var bt0=b.textContent;b.disabled=true;b.textContent='Issuing…';res=await DFA.invoke('admission',{action:'certify',id:id,email:mail,expect_sid:SID});b.disabled=false;b.textContent=bt0;
   if(res.error||(res.data&&res.data.error)){alert((res.data&&res.data.error)||'Could not issue the certificate.');return}
   var em=res.data.email;alert('Certificate '+res.data.certificate_no+' issued for '+WHO+'.\nVerify link: '+DFA.SITE+'/verify.html?code='+res.data.certificate_code+(em?'\nEmail: '+(em.status==='sent'?'sent':em.status==='skipped'?'not sent ('+(em.error||'skipped')+')':em.status==='off'?'not sent (student emails are off)':'failed'+(em.error?' ('+em.error+')':'')):''));refreshOne(id);return}
  if(b.dataset.a==='pay'){var c=tr.querySelector('[data-c]').value,s=tr.querySelector('[data-s]').value,pl=tr.querySelector('[data-plan]').value,fa=tr.querySelector('[data-fa]').value,inst;if(!c)return alert('Pick the course first.');
   if(pl==='custom'){var pw=tr.querySelector('[data-pw]'),ed=pw&&pw._ed;if(!ed)return alert('Set up the installments first.');var np=P.normalize(ed.read());if(np.error)return alert(np.error);
    var cf=cfee(c);if(cf&&np.total!==cf&&!cfm('The installments add up to '+pk(np.total)+', but the course fee is '+pk(cf)+'.\n\n'+pk(np.total)+' will be this student\'s total fee. Continue?'))return;
    inst=np.plan.map(function(x){return {amount:x.amount,due:x.due}})}
   if(!cfm('Have you checked that this fee is really in the bank account?\n\n'+(inst?'Mark installment 1 of '+inst.length+' ('+pk(inst[0].amount)+') as received':'Mark payment received')+' and open access from '+s+'? This creates the invoice, admission form and fee receipt (and emails them to the student when emails are switched on).'))return;
   var label0=b.textContent;b.disabled=true;b.textContent='Activating…';
   try{
    res=await DFA.invoke('admission',{action:'activate',id:id,expect_sid:SID,course_code:c,start_date:s,plan:pl,first_amount:pl==='two'&&fa?+fa:undefined,installments:inst,method:tr.querySelector('[data-pm]').value||undefined,reference:(tr.querySelector('[data-ref]')||{}).value||undefined});PRO&&PRO.invalidate();
    if(res.data&&res.data.error){alert('Could not activate: '+res.data.error);return}
    var en=res.data&&res.data.enrollment;if(!en){alert((res.data&&res.data.error)||'Could not activate (no enrollment returned).');return}
    var warn=[],wm='not sent',labels={admission:'Creating admission form…',receipt:'Creating fee receipt…',welcome:'Sending welcome email…'};
    for(var n=0;n<8;n++){
     var st=await DFA.invoke('admission',{action:'docs_status',id:id});
     if(st.data&&st.data.ready&&(st.data.welcome_sent||(st.data.jobs||[]).some(function(j){return j.kind==='welcome'&&(j.status==='done'||j.status==='skipped')}))){wm=st.data.welcome_sent?'sent':((st.data.jobs||[]).some(function(j){return j.kind==='welcome'&&j.status==='skipped'})?'not sent (student emails are switched off)':'sent');break}
     var next=((st.data&&st.data.jobs)||[]).find(function(j){return j.status==='pending'||j.status==='error'});
     b.textContent=(next&&labels[next.kind])||'Preparing documents…';
     var rb=await DFA.invoke('admission',{action:'process_docs',id:id});
     if(rb.data&&rb.data.error){
      // one automatic retry (e.g. after a 546 / cold start)
      b.textContent='Retrying…';
      rb=await DFA.invoke('admission',{action:'process_docs',id:id});
     }
     if(rb.data&&rb.data.error){warn.push(rb.data.error);break}
     if(rb.data&&rb.data.step==='welcome'){wm=rb.data.email==='sent'?'sent':rb.data.email==='already sent'?'already sent earlier':rb.data.email==='off'?'not sent (student emails are switched off)':(rb.data.email||'not sent');}
     if(rb.data&&rb.data.done){if(!warn.length&&wm==='not sent'){var st2=await DFA.invoke('admission',{action:'docs_status',id:id});wm=st2.data&&st2.data.welcome_sent?'sent':wm==='not sent'&&!(st2.data&&st2.data.ready)?'not sent (documents missing)':wm;}break}
    }
    if(warn.length&&wm==='not sent')wm='not sent (documents missing)';
    alert('Activated until '+d(en.end_date)+'.\nWelcome email: '+wm+(warn.length?'\n\nProblem: '+warn.join('\n')+'\nThe student is active. Use Resend documents to send the documents later.':''));
    enr(filter);
   }catch(err){alert('Activation interrupted: '+(err&&err.message?err.message:err)+'. Check the student list — they may already be active. Use Resend documents if needed.');try{enr(filter)}catch(_e){}}
   finally{b.disabled=false;b.textContent=label0}
   return}
  if(b.dataset.a==='wa'){waDlg(rows.find(function(y){return y.id===id}));return}
  if(b.dataset.a==='info'){infoDlg(id);return}
  if(b.dataset.a==='fix'){var xx=rows.find(function(y){return y.id===id});fixDlg(xx,(PAYS[id]||[]).find(function(p){return p.id===+b.dataset.pid}),PAYS[id]);return}
  if(b.dataset.a==='regen'){if(!cfm('Create the admission form and all fee receipts again with the current details? Nothing is emailed.'))return;var t0=b.textContent;b.disabled=true;var mm={set textContent(v){b.textContent=v.length>40?'Rebuilding…':v}};var okk=await regenRun(id,mm);b.disabled=false;b.textContent=t0;toast(okk?'Documents rebuilt.':'Could not rebuild all documents. Try again.');return}
  if(b.dataset.a==='wacopy'){waDlg(rows.find(function(y){return y.id===id}));return}
  if(b.dataset.a==='resend'){resendDlg(id,b.dataset.cert==='1',b.dataset.bal==='1',rows.find(function(y){return y.id===id}));return}
  if(b.dataset.a==='inst'){payDlg(id,+b.dataset.bal,rows.find(function(y){return y.id===id}));return}
  if(b.dataset.a==='plan'){planDlg(rows.find(function(y){return y.id===id}),PAYS[id]);return}
  if(!cfm(b.textContent+' this enrollment?'))return;
  res=b.textContent==='Remove'?await sb.from('enrollments').delete().eq('id',id):await sb.from('enrollments').update({status:'revoked'}).eq('id',id);if(res.error)alert(res.error.message);enr(filter)}})}
/* Redraws one student's card from fresh data (admins); staff lists come masked from the server, so they reload the list. */
async function refreshOne(id){var B=document.getElementById('adm-body'),old=B&&B.querySelector('.adm-card[data-id="'+id+'"]');PRO&&PRO.invalidate();
 if(!old||ROLE!=='admin')return enr();old.classList.add('adm-busy1');
 var R=await Promise.all([sb.from('enrollments').select('*').eq('id',id).maybeSingle(),sb.from('payments').select('*').eq('enrollment_id',id)]);
 var x=R[0].data;if(!x||!old.isConnected)return enr();var PAYS={};PAYS[id]=R[1].data||[];
 await attachJobErrors([x]);
 var tmp=document.createElement('div');tmp.innerHTML=cardHtml(x,PAYS);var nc=tmp.firstElementChild;old.replaceWith(nc);
 var all=Object.assign(B._pays||{},PAYS);wireCards(nc,[x],PAYS,ST.filter);
 if(PRO)await PRO.decorate(B,[x],all,B._refresh||function(){enr()}).catch(function(e){console.warn('decorate',e)});return nc}
/* QA2 (wrong student after a re-render): clicks on a student card are ignored while the list is loading, for 400 ms after it
   was drawn, when the card is no longer on the page or belongs to an older draw, and when the same button is clicked twice in a row. */
document.addEventListener('click',function(ev){var t=ev.target&&ev.target.closest&&ev.target.closest('.adm-card button,.adm-card summary,.adm-card select,.adm-card a[data-doc],.adm-card a[data-ci]');if(!t)return;
 var B=document.getElementById('adm-body'),card=t.closest('.adm-card');if(!B||!card||!B.contains(card))return;
 var now=Date.now(),dbl=t.tagName!=='SELECT'&&t._at&&now-t._at<700;if(t.tagName!=='SELECT')t._at=now;
 if(B.classList.contains('adm-busy')||now<(B._settle||0)||!card.isConnected||(card.dataset.seq&&+card.dataset.seq!==ENRSEQ)||dbl){ev.preventDefault();ev.stopImmediatePropagation()}},true);
async function enr(filter,keepFocus){if(typeof filter==='string'&&filter)ST.filter=filter;filter=ST.filter;var seq=++ENRSEQ;var B=document.getElementById('adm-body');
 if(!B.querySelector('.adm-cards,.adm-empty0'))B.innerHTML='<div class="adm-skel" aria-busy="true" aria-label="Loading"><div></div><div></div><div></div></div>';else B.classList.add('adm-busy');
 var r;if(PRO){if(PRO.warm)PRO.warm();r=await PRO.studentQuery(ST);if(!r.error&&r.data&&!r.data.length&&ST.page>0&&r.count){ST.page=Math.max(0,Math.ceil(r.count/ST.size)-1);r=await PRO.studentQuery(ST)}}
 else{var q=sb.from('enrollments').select('*').order('created_at',{ascending:false}).limit(300);if(filter==='fee pending')q=q.gt('balance_due',0).in('status',['active','expired']);else if(filter!=='all')q=q.eq('status',filter);r=await q}
 if(seq!==ENRSEQ)return;if(r.error){B.classList.remove('adm-busy');B.textContent=r.error.message;return}r.data=r.data||[];var total=PRO?(r.count||0):r.data.length;
 /* QA2 speed: the filter bar (counts, batches, tags) loads while the payments load */
 var barP=PRO?PRO.barHtml(ST,total):null;
 var PAYS={},pids=r.data.filter(function(x){return x.invoice_no}).map(function(x){return x.id});if(r.pays){r.pays.forEach(function(p){(PAYS[p.enrollment_id]=PAYS[p.enrollment_id]||[]).push(p)})}else if(pids.length){var pr=await sb.from('payments').select('*').in('enrollment_id',pids);(pr.data||[]).forEach(function(p){(PAYS[p.enrollment_id]=PAYS[p.enrollment_id]||[]).push(p)})}
 if(seq!==ENRSEQ)return;
 var FILTERS=['all','pending','active','fee pending','overdue','expired','revoked','test'];if(FILTERS.indexOf(filter)<0)FILTERS.push(filter);
 var h=PRO?(await barP)+'<select id="enf" hidden aria-hidden="true" tabindex="-1" title="Current filter (internal)">'+FILTERS.map(function(s){return '<option'+(s===filter?' selected':'')+'>'+s+'</option>'}).join('')+'</select>'
  :'<div class="adm-bar"><label>'+lab('show','Show')+' <select id="enf"'+T('show')+'>'+['all','pending','active','fee pending','expired','revoked'].map(function(s){return '<option'+(s===filter?' selected':'')+'>'+s+'</option>'}).join('')+'</select></label><input type="search" id="enq" class="adm-q" placeholder="Search name, email, ID, batch'+(MONEY?', invoice':'')+'" aria-label="Search students"'+T('search')+'><span data-cnt="found" data-t="'+r.data.length+' found">'+r.data.length+' found</span><button type="button" class="btn outline sm" id="enadd"'+T('add')+'>Add student</button></div><div id="enform"></div>';
 if(seq!==ENRSEQ)return;
 await attachJobErrors(r.data);
 h+=r.data.length?'<div class="adm-cards">'+r.data.map(function(x){return cardHtml(x,PAYS)}).join('')+'</div>':'<p class="adm-mut adm-empty0">'+(ST.q?'No student matches “'+E(ST.q)+'”. Check the spelling or clear the search.':'Nothing here.')+'</p>';
  if(PRO&&total>ST.size)h+=PRO.pager(ST,total,Math.max(1,Math.ceil(total/ST.size)),'bottom');
  /* QA3: the search box is the same element before and after drawing, so its text, focus and caret are never reset (fast typing can't lose letters) */
  var oq=PRO&&keepFocus&&B.querySelector('#enq'),oqf=!!(oq&&document.activeElement===oq),oqs=oq?oq.selectionStart:0,oqe=oq?oq.selectionEnd:0;
  B.innerHTML=h;
  if(oq){var nq=B.querySelector('#enq');if(nq){nq.parentNode.replaceChild(oq,nq);if(oqf){oq.focus();try{oq.setSelectionRange(oqs,oqe)}catch(e){}}}}
 /* QA2: cards stay locked while loading and for a moment after drawing, so a click can't land on a card that just moved */
 B.classList.remove('adm-busy');B._seq=seq;B._settle=Date.now()+400;B._refreshOne=refreshOne;
 if(PRO){PRO.wireBar(B,ST,function(patch,kf){Object.assign(ST,patch);enr(null,kf)});if(keepFocus&&!oq){var qi=B.querySelector('#enq');if(qi){qi.focus();var L0=qi.value.length;try{qi.setSelectionRange(L0,L0)}catch(e){}}}}else B.querySelector('#enf').onchange=function(){enr(this.value)};wireCards(B,r.data,PAYS,filter);if(!PRO)qf(B,'#enq','.adm-card','students');

 var enAdd=B.querySelector('#enadd');/* R4: the Add button only exists with the add_students permission */if(enAdd)enAdd.onclick=function(){var f=B.querySelector('#enform');f.innerHTML='<form class="adm-add"><input name="email" type="email" placeholder="Student email" required title="The student\'s email. They must use it to log in to the portal."><input name="name" placeholder="Full name" title="Name as it should appear on documents and certificates."><select name="course" required title="Course the student wants to join.">'+copts('')+'</select><input name="phone" type="tel" placeholder="Mobile (optional)" maxlength="20" title="Mobile number with country code, for example 03001234567 or +49 151 2345678.">'+(ROLE==='admin'?'<label class="adm-ck adm-nw" title="Practice records are left out of the dashboard, exports and reminders. Ticked for you when the name contains TEST."><input type="checkbox" name="istest" title="Mark this new record as TEST (practice). Ticked for you when the name contains TEST."> TEST record</label>':'')+'<button class="btn sm" title="Save as a pending student. Then use Payment received when the fee is in the bank.">Add as pending</button></form>';
  /* QA2: a name with the word TEST suggests the TEST mark (the admin can untick it) */
  var fm0=f.querySelector('form'),tk=fm0.istest,touched=false;if(tk){tk.onchange=function(){touched=true};fm0.name.oninput=function(){if(!touched)tk.checked=/\btest\b/i.test(fm0.name.value)}}
  f.querySelector('form').onsubmit=async function(e){e.preventDefault();var fm=this,sbm=fm.querySelector('button');sbm.disabled=true;var ist=!!(fm.istest&&fm.istest.checked);var res=await DFA.invoke('admission',{action:'pro_add_student',email:fm.email.value,full_name:fm.name.value,course_code:fm.course.value,phone:fm.phone.value,source:'manual',is_test:ist});
   if(res.data&&res.data.code==='duplicate'&&confirm(res.data.error+'\n\nAdd another registration anyway?'))res=await DFA.invoke('admission',{action:'pro_add_student',email:fm.email.value,full_name:fm.name.value,course_code:fm.course.value,phone:fm.phone.value,source:'manual',is_test:ist,force:true});
   sbm.disabled=false;if(!(res.data&&res.data.ok))return alert((res.data&&res.data.error)||'Could not add the student.');if(ist)toast(res.data.is_test?'Added and marked as TEST':'Added, but the TEST mark was not saved. Use More actions to mark it.');PRO&&PRO.invalidate();ST.q='';enr('pending')}};
 if(PRO)PRO.decorate(B,r.data,PAYS,function(){PRO.invalidate();enr()}).catch(function(e){console.warn('decorate',e)});}
async function settings(){var B=document.getElementById('adm-body');B.innerHTML='<p>Loading…</p>';
 var r=await DFA.invoke('admission',{action:'settings_get'});if(!r.data||r.data.error){B.innerHTML='<p>'+E((r.data&&r.data.error)||'Could not load settings.')+'</p>'+(r.data&&r.data.relogin?'<a class="btn sm" href="account.html?next=%2Fadmin.html%23settings">Log in again</a>':'');return}var S=r.data;
 function card(k,t,desc,on){return '<div class="adm-card adm-set"><label class="adm-sw"><input type="checkbox" role="switch" data-k="'+k+'"'+(on?' checked':'')+'><span class="adm-sw-ui" aria-hidden="true"></span><span><b>'+t+'</b><span class="adm-mut adm-blk">'+desc+'</span></span></label><p class="adm-mut adm-blk" data-m="'+k+'">Currently '+(on?'<b>ON</b>':'<b>OFF</b>')+'</p></div>'}
 B.innerHTML='<h3>Settings</h3><div class="adm-cards">'+card('cert','Show certificates to students (portal + email)','When ON, students see their certificate image in the portal and on the verify page, copies are saved to Drive, and you can email certificates with Resend documents. When OFF, only you can preview them.',S.certificates)+
  card('mail','Student emails on/off','When ON, the site emails students from admission@: registration confirmation, welcome with documents, payment receipts, Resend documents and automatic fee reminders. When OFF, nothing is emailed.'+(S.forced?' (Note: a server setting currently forces this '+E(S.forced)+'.)':'')+(S.smtp?'':' (Email login is not set up on the server.)'),S.emails)+'</div>';
 B.querySelectorAll('[data-k]').forEach(function(i){i.onchange=async function(){var on=i.checked,k=i.dataset.k,m=B.querySelector('[data-m="'+k+'"]');
  if(!confirm(k==='cert'?(on?'Show certificate images to students (portal, verify page, email) and save copies to Drive?':'Hide certificate images from students?'):(on?'Switch student emails ON?':'Switch ALL student emails OFF (including fee reminders)?'))){i.checked=!on;return}
  i.disabled=true;m.textContent='Saving…';var x=await DFA.invoke('admission',k==='cert'?{action:'cert_images',on:on}:{action:'set_emails',on:on});i.disabled=false;
  if(!x.data||x.data.error){i.checked=!on;m.textContent=(x.data&&x.data.error)||'Could not save.';return}var now=k==='cert'?x.data.public:x.data.emails;i.checked=!!now;m.innerHTML='Currently <b>'+(now?'ON':'OFF')+'</b>';if(k==='cert')PUB=!!now}})}
var EVN={login_ok:'Signed in',login_fail:'Failed sign-in',lockout:'Locked (too many attempts)',code_sent:'Email code sent',code_ok:'Email code confirmed',code_fail:'Wrong email code',device_blocked:'Refused: device limit',devices_reset:'Devices reset',pw_changed:'Password changed',signup_ok:'Sign-up check passed',signup_blocked:'Sign-up blocked','2fa_change':'2FA setting changed'};
async function security(){var B=document.getElementById('adm-body');B.innerHTML='<p>Loading…</p>';
 var r=await DFA.invoke('security',{action:'history',limit:500});if(!r.data||r.data.error){B.innerHTML='<p>'+E((r.data&&r.data.error)||'Could not load the login history.')+'</p>';return}
 var L=r.data.events||[],since=Date.now()-30*864e5,c={};L.forEach(function(x){if(Date.parse(x.created_at)>=since)c[x.kind]=(c[x.kind]||0)+1});
 var tile=function(n,t,cl){return '<div class="adm-card sec-tile'+(cl?' '+cl:'')+'"><b>'+(n||0)+'</b><span class="adm-mut">'+t+'</span></div>'};
 var dt=function(x){return new Date(x).toLocaleString('en-GB',{timeZone:'Asia/Karachi',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})};
 B.innerHTML='<h3>Security</h3><p class="adm-mut">Last 30 days (latest 500 events). Times in Pakistan time (PKT). Emails and IP addresses are hidden; click one to see it. Search still finds them. A security summary is emailed to you on the 1st of every month.</p><div class="sec-tiles">'+tile(c.login_ok,'sign-ins')+tile(c.login_fail,'failed sign-ins',c.login_fail?'warn':'')+tile(c.lockout,'lockouts',c.lockout?'warn':'')+tile(c.code_sent,'email codes sent')+tile(c.device_blocked,'device limit refusals')+tile(c.signup_blocked,'blocked sign-ups')+'</div>'+
  '<div class="adm-bar"><span id="sec-cnt">'+L.length+' events</span><select id="sec-k" class="adm-q" aria-label="Filter events" title="Show only one kind of event, for example failed sign-ins."><option value="">All events</option>'+Object.keys(EVN).map(function(k){return '<option value="'+k+'">'+EVN[k]+'</option>'}).join('')+'</select><input type="search" id="sec-q" class="adm-q" placeholder="Search email, IP, country, device" aria-label="Search login history" title="Type any part of an email, IP address, country or device."></div>'+
  table(['Time (PKT)','Event','Account','Device','Approx. location','IP'],L.map(function(x){return {attr:' data-k="'+E(x.kind)+'" data-q="'+E([x.email,x.ip,x.country,x.city,x.detail].join(' ').toLowerCase())+'"'+(/fail|lock|blocked/.test(x.kind)?' class="sec-bad"':''),cells:[{h:'<span class="adm-nw">'+dt(x.created_at)+'</span>'},EVN[x.kind]||x.kind,PRO&&x.email?{h:PRO.mask(x.email,'email')}:x.email||'',x.detail||'',[x.city,x.country].filter(Boolean).join(', '),PRO&&x.ip?{h:PRO.mask(x.ip,'ip')}:x.ip||'']}}))+'<p class="adm-mut" id="sec-none" hidden>No matching events.</p>';
 var k=B.querySelector('#sec-k'),q=B.querySelector('#sec-q');function f(){var t=q.value.trim().toLowerCase(),n=0;B.querySelectorAll('tr[data-k]').forEach(function(tr){var ok=(!k.value||tr.dataset.k===k.value)&&(!t||tr.dataset.q.indexOf(t)>=0);tr.hidden=!ok;if(ok)n++});B.querySelector('#sec-cnt').textContent=(n===L.length?'':n+' of ')+L.length+' events';B.querySelector('#sec-none').hidden=!!n}
 k.onchange=f;q.oninput=f}
async function reviews(){var B=document.getElementById('adm-body');B.innerHTML='<p>Loading…</p>';
 var r=await sb.from('reviews').select('*').order('created_at',{ascending:false});if(r.error){B.textContent=r.error.message;return}
 if(!r.data.length){B.innerHTML='<p>No reviews yet.</p>';return}
 B.innerHTML=table(['Book','User','Stars','Comment','Date','Status','Actions'],r.data.map(function(x){return {attr:' data-id="'+x.id+'"'+(x.hidden?' class="is-hidden"':''),cells:[{h:'<a href="books/'+E(x.book_slug)+'.html#reviews">'+E(x.book_slug)+'</a>'},x.username,String(x.rating),{cls:'adm-c',h:E(x.comment)},d(x.created_at),{h:(x.hidden?'Hidden':'Visible')+(x.verified_buyer?'<br><b>Verified buyer</b>':'')},{cls:'adm-a',h:'<button type="button" class="btn outline sm" data-a="hide" title="'+(x.hidden?'Show this review on the book page again.':'Hide this review from the book page. It is not deleted.')+'">'+(x.hidden?'Show':'Hide')+'</button><button type="button" class="btn outline sm" data-a="vb" title="'+(x.verified_buyer?'Remove the Verified buyer badge.':'Add a Verified buyer badge (you know this person bought the book).')+'">'+(x.verified_buyer?'Unverify':'Verify buyer')+'</button><button type="button" class="btn outline sm danger" data-a="del" title="Delete this review for good.">Delete</button>'}]}}));
 B.querySelectorAll('[data-a]').forEach(function(b){b.onclick=async function(){var tr=b.closest('[data-id]'),id=+tr.dataset.id,x=r.data.find(function(y){return y.id===id}),res;
  if(b.dataset.a==='del'){if(!confirm('Delete this review for good?'))return;res=await sb.from('reviews').delete().eq('id',id)}
  else res=await sb.from('reviews').update(b.dataset.a==='hide'?{hidden:!x.hidden}:{verified_buyer:!x.verified_buyer}).eq('id',id);
  if(res.error)alert(res.error.message);reviews()}})}
async function users(){var B=document.getElementById('adm-body');B.innerHTML='<p>Loading…</p>';
 var r=await sb.from('profiles').select('*').order('created_at',{ascending:false});if(r.error){B.textContent=r.error.message;return}
 B.innerHTML='<div class="adm-bar"><span data-cnt="accounts" data-t="'+r.data.length+' account'+(r.data.length===1?'':'s')+'">'+r.data.length+' account'+(r.data.length===1?'':'s')+'</span><input type="search" id="usq" class="adm-q" placeholder="Search username, name, phone, country" aria-label="Search accounts" title="Type any part of a username, name, phone or country."></div>'+table(['Username','Name','Country','Phone','Role','Joined','Reader'],r.data.map(function(x){return {attr:' data-u="'+x.id+'" data-q="'+E([x.username,x.full_name,x.phone,x.country,x.role].join(' ').toLowerCase())+'"',cells:[x.username,x.full_name||'',x.country||'',x.phone||'',x.role,d(x.created_at),{cls:'adm-a',h:'<button type="button" class="btn outline sm" data-a="dev" title="Sign this account out of the online book reader on all devices, so the student can use up to 2 new devices.">Reset devices</button>'}]}}));
 qf(B,'#usq','tr[data-u]','accounts');
 B.querySelectorAll('[data-a=dev]').forEach(function(b){b.onclick=async function(){var uid=b.closest('[data-u]').dataset.u;if(!confirm('Reset all devices for this account? They will need to sign in again on each device.'))return;var res=await DFA.invoke('security',{action:'reset_devices',user_id:uid});alert(res.data&&res.data.ok?'Devices cleared. The student can now sign in on up to 2 new devices.':(res.data&&res.data.error)||'Could not reset devices.')}})}
init();})();
