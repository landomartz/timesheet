// Crew clock. With a personal link (clock.html#token) this is the worker's
// screen; without one it is the foreman's. Until config.js is filled in, both
// run on made-up data that is forgotten when the page closes.
const token=location.hash.slice(1);
const DEMO=!cloud.enabled||location.search==='?demo'; // clock.html?demo shows it to people without touching real data
const QUARTER=15*6e4; // attendance: late or early by more than 7 minutes
const PAY_ROUND=30*6e4, PAY_SLACK=14*6e4; // pay: half hours, and no tap costs the worker more than 14 minutes (owner's rule, 2026-12-29)
const api=DEMO?demoApi():cloud;
let view=token?'worker':'crew', demoWorker='w1';
const PLACES=['White Cap','Home Depot','R&W','Office']; // where people go away from the job
let busy=false, st=null, note='', ask=false, skew=0;                    // worker
let starts=[], week=thisWeekEnd(), crew=[], sites=[], shifts=[], drafts={}, me=null, loadNo=0, past=[], pastWeek='', opened=[]; // foreman
addEventListener('hashchange',()=>location.reload());

const time=iso=>new Date(iso).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
const dayOf=iso=>toISO(new Date(iso));
const dayKey=iso=>DAYS[(new Date(iso).getDay()+3)%7];
const dayName=iso=>`${DS[dayKey(iso)]} ${new Date(iso).getDate()}`;

// Lunch: 30 minutes, once a day, on the person's longest shift. "No lunch" is
// remembered on this phone until the hours are approved.
// Hours of each job in one shift. The drive counts for the job they go TO.
// Lunch comes off the longest part. Null when the day was a single job.
let splits={};
function jobParts(s){
  if(!s.moves?.length) return null;
  const c=counted(s), q=x=>Math.min(+c.to,Math.max(+c.from,Math.round(new Date(x)/PAY_ROUND)*PAY_ROUND)), out=[];
  const add=(job,ms)=>{ const p=out.find(x=>nameKey(x.job)===nameKey(job)); if(p) p.hours+=ms/36e5; else out.push({job,hours:ms/36e5}); };
  let at=+c.from, job=s.site_name||s.in_note||'';
  s.moves.forEach(m=>{ if(!m.arrived_at) return; add(job,Math.max(0,q(m.left_at)-at)); at=Math.max(at,q(m.left_at)); job=m.site||m.note||''; });
  add(job,Math.max(0,+c.to-at));
  if(c.lunch){ const big=out.reduce((a,b)=>b.hours>a.hours?b:a); big.hours=Math.max(0,big.hours-.5); }
  return out;
}
const partsOf=s=>splits[s.id]||jobParts(s)?.map(p=>({job:p.job,hours:num(p.hours)}))||null;
function splitShift(id){
  const s=shifts.find(x=>x.id===id);
  splits[id]=[{job:s.site_name||'',hours:drafts[id]??num(counted(s).hours)},{job:s.out_site&&s.out_site!==s.site_name?s.out_site:'',hours:'0'}]; drawCrew();
}
function setPart(id,i,k,v){ const s=shifts.find(x=>x.id===id); splits[id]=partsOf(s); splits[id][i][k]=v; $('sum-'+id).textContent=partSum(splits[id]); }
const partSum=p=>t('Total %s h',num(p.reduce((a,x)=>a+(parseShift(x.hours)||0),0)));
// What is on screen for a shift: {h,parts}, or null after pointing at what is missing
function readShift(s){
  const p=partsOf(s);
  if(!p){ const h=parseShift($('h-'+s.id).value); if(h===null){ toast(t('Write the hours, from 0 to 24')); $('h-'+s.id).focus(); return null; } return {h}; }
  const parts=p.map(x=>({job:x.job.trim(),hours:parseShift(x.hours)})), h=Math.round(parts.reduce((a,x)=>a+(x.hours||0),0)*100)/100;
  if(parts.some(x=>x.hours===null)||h>24){ toast(t('Write the hours, from 0 to 24')); return null; }
  if(parts.some(x=>x.hours&&!x.job)){ toast(t('Write the name of each job')); return null; }
  return {h,parts:parts.filter(x=>x.hours)};
}
let noLunch=[]; try{ if(!DEMO) noLunch=JSON.parse(localStorage.getItem('csp_nolunch')||'[]'); }catch(e){}
// Deleted by the foreman: kept as approved with 0 hours, so it can be restored
const isGone=s=>s.hours!=null&&+s.hours===0;
const length=s=>new Date(s.ended_at)-new Date(s.started_at);
const longest=s=>!shifts.some(x=>x.id!==s.id&&!isGone(x)&&x.ended_at&&x.worker_id===s.worker_id&&dayOf(x.started_at)===dayOf(s.started_at)&&(length(x)>length(s)||length(x)===length(s)&&x.id<s.id));
function toggleLunch(id){
  noLunch=noLunch.includes(id)?noLunch.filter(x=>x!==id):[...noLunch,id].slice(-300);
  try{ if(!DEMO) localStorage.setItem('csp_nolunch',JSON.stringify(noLunch)); }catch(e){}
  delete drafts[id]; delete splits[id]; drawCrew();
}

// Suggested hours: coming in before the start of the day doesn't add time, and
// the rest goes to the nearest half hour, ties in the worker's favor. Out: 6:14
// is 6:00, 6:15 is 6:30. In: 7:15 is 7:00, 7:16 is 7:30. A second shift can't start before the
// time already paid for the one before it.
const minute=x=>Math.floor(new Date(x)/6e4)*6e4;
const payIn=x=>Math.ceil((minute(x)-PAY_ROUND+PAY_SLACK+6e4)/PAY_ROUND)*PAY_ROUND;
const payOut=x=>Math.floor((minute(x)+PAY_ROUND-PAY_SLACK-6e4)/PAY_ROUND)*PAY_ROUND;
const planned=(day,k)=>(starts.find(s=>s.day===day)?.[k]||starts.find(s=>!s.day)?.[k]||'').slice(0,5);
const startAt=day=>planned(day,'at');
function counted(s){
  const day=dayOf(s.started_at), at=startAt(day), real=+new Date(s.started_at), open=at?+new Date(`${day}T${at}:00`):0;
  const first=Math.max(open,...shifts.filter(x=>x.id!==s.id&&!isGone(x)&&x.worker_id===s.worker_id&&x.ended_at&&dayOf(x.started_at)===day&&new Date(x.ended_at)<=real).map(x=>payOut(x.ended_at)));
  const from=Math.max(first,payIn(real)), end=+new Date(s.ended_at), to=payOut(end);
  const worked=Math.max(0,(to-from)/36e5), lunch=worked>5&&longest(s)&&!noLunch.includes(s.id);
  // Minutes worked that rounding leaves out, so the foreman sees it before approving
  const lost=Math.max(0,Math.floor((end-Math.max(first,real)-worked*36e5)/6e4));
  return {from:new Date(from),to:new Date(to),worked,lunch,lost,hours:worked-(lunch?.5:0),early:open-real>60*6e4}; // over an hour early: maybe the day started earlier
}
const say=e=>toast(t(ES[e?.message]?e.message:'Something went wrong. Check your signal and try again.'));

// Resolves with null when the phone gives no location; the punch still counts, but is marked
function whereAmI(){
  return new Promise(ok=>{
    if(!navigator.geolocation) return ok(null);
    navigator.geolocation.getCurrentPosition(
      p=>ok({lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy*3.28084}),
      ()=>ok(null),{enableHighAccuracy:true,timeout:12000,maximumAge:0});
  });
}

// ─── WORKER ───────────────────────────────────────────────────
async function loadWorker(){
  try{ st=await api.clockStatus(DEMO?demoWorker:token); skew=new Date(st.now)-Date.now(); }
  catch(e){ if(!st){ $('clock').innerHTML=`<section class="panel clockbox"><p class="err">${t(ES[e?.message]?e.message:'Something went wrong. Check your signal and try again.')}</p><button class="btn" onclick="loadWorker()">${t('Try again')}</button></section>`; return; } }
  drawWorker();
}
function elapsed(){
  const m=Math.max(0,Math.floor((Date.now()+skew-new Date(st.open.started_at))/60000));
  return `${Math.floor(m/60)} h ${String(m%60).padStart(2,'0')} min`;
}
const lastMove=s=>s?.moves?.at(-1);
const driving=s=>!!lastMove(s)&&!lastMove(s).arrived_at;
const jobNow=s=>lastMove(s)?lastMove(s).site||lastMove(s).note:s.site_name;
function drawWorker(){
  const o=st.open, go=driving(o), main=!o?'in':go?'arrive':'out';
  $('clock').innerHTML=`${demoNote()}<section class="panel clockbox">
    <h2>${esc(st.name)}</h2><p>${esc(st.company)}</p>
    <div class="clockstate">${o?`${t('Working since %s',time(o.started_at))}<b id="elapsed">${elapsed()}</b>${go?`<span>${t('Driving to another job since %s',time(lastMove(o).left_at))}</span>`:jobNow(o)?`<span>${esc(jobNow(o))}</span>`:''}`:t('You are not clocked in')}</div>
    <button class="punch ${main==='out'?'out':'in'}" id="punch" onclick="punch('${main}')" ${busy?'disabled':''}>${busy?t('One moment...'):t({in:'Clock in',out:'Clock out',arrive:'I arrived'}[main])}</button>
    ${o&&!busy?`<button class="btn second" onclick="punch('${go?'out':'leave'}')">${t(go?'Clock out':'Going to another job')}</button>${go?'':`<p>${t('Your time keeps counting on the way.')}</p>`}`:''}
    <p id="punch-note" role="status">${note||t('Your location is checked only when you tap, to confirm you are at the job. Your foreman sees the distance, not where you are.')}</p>
    ${ask?`<div class="ask"><strong>${t('Where are you?')}</strong><div>${PLACES.map(p=>`<button class="btn" onclick="sendNote('${esc(p)}')">${esc(t(p))}</button>`).join('')}</div>
      <form onsubmit="event.preventDefault();sendNote($('where').value)"><input class="field" id="where" maxlength="60" required placeholder="${t('Another place')}" aria-label="${t('Another place')}"><button class="btn">${t('Send')}</button></form></div>`:''}
  </section>
  ${st.recent.length?`<section class="panel"><h2>${t('My last days')}</h2>${st.recent.map(s=>`<div class="row"><div class="who">${dayName(s.started_at)}<small>${time(s.started_at)} – ${s.ended_at?time(s.ended_at):(o&&s.started_at===o.started_at?t('now'):t('no clock out'))}</small></div>
    ${s.hours!=null?`<strong>${num(s.hours)} h</strong><span class="tag ok">${t('Approved')}</span>`:s.ended_at?`<span class="tag wait">${t('In review')}</span>`:''}</div>`).join('')}</section>`:''}`;
}
async function punch(step){
  if(busy) return;
  busy=true; ask=false; note=t(step==='leave'?'One moment...':'Checking your location...'); drawWorker();
  const pos=step==='leave'?null:await whereAmI();
  try{
    st=await api.clockPunch(DEMO?demoWorker:token,step,pos); skew=new Date(st.now)-Date.now();
    const s=step==='out'?st.recent[0]:st.open, m=lastMove(s)||{};
    const [at,place,ft,text]={in:[s?.started_at,s?.in_place,s?.in_ft,'Clocked in at %s.'],out:[s?.ended_at,s?.out_place,s?.out_ft,'Clocked out at %s.'],
      leave:[m.left_at,'here',0,'You left at %s. Your time keeps counting. Tap "I arrived" at the next job.'],arrive:[m.arrived_at,m.place,m.ft,'You arrived at %s.']}[step];
    ask=!!at&&place!=='here';
    note=`<strong>${at?t(text,time(at)):''}</strong> `+
      (step==='leave'?'':!pos?t('Your phone did not share its location. Your foreman will see that.')
       :place==='far'?t('You are about %s from the job. Your foreman will see that.',feet(ft)):'');
  }catch(e){ note=`<span class="err">${t(ES[e?.message]?e.message:'Not saved. Check your signal and tap again. If it keeps failing, tell your foreman the time.')}</span>`; }
  busy=false; drawWorker();
}
async function sendNote(where){
  try{ st=await api.clockNote(DEMO?demoWorker:token,where); ask=false; note=t('Your foreman will see: %s',esc(t(where))); }catch(e){ say(e); return; }
  drawWorker();
}
const feet=f=>f>=5280?`${(f/5280).toFixed(1)} mi`:`${f} ft`;

// ─── FOREMAN ──────────────────────────────────────────────────
async function startCrew(){
  if(!DEMO){
    try{ me=await requireMember(); }catch(e){ say(e); }
    if(!me){ $('clock').innerHTML=`<section class="panel clockbox"><p>${t('Sign in to see your crew.')}</p><button class="btn btn-main" onclick="startCrew()">${t('Sign in')}</button></section>`; return; }
  }
  await loadCrew();
}
async function loadCrew(quiet){
  const n=++loadNo;
  // Local midnight, so a day is the foreman's day
  const range=w=>[new Date(addDays(w,-6)+'T00:00:00').toISOString(),new Date(addDays(w,1)+'T00:00:00').toISOString()], asked=week;
  try{
    const r=await Promise.all([api.crew(),api.sites(),api.shifts(...range(week)),api.starts(),
      // The three weeks before, for the attendance list. One request each: a big crew's month doesn't fit in one answer
      ...(pastWeek===asked?[past]:[Promise.all([1,2,3].map(i=>api.shifts(...range(addDays(asked,-7*i))))).then(x=>x.flat())])]);
    if(n!==loadNo) return;
    [crew,sites,shifts,starts,past]=r; pastWeek=asked;
  }catch(e){ if(n!==loadNo) return; if(!quiet) say(e); if(!$('clock').children.length) drawCrew(); return; }
  if(quiet && document.activeElement?.matches('#clock input,#clock select')) return; // don't close the keyboard
  drawCrew();
}
const isOpen=s=>!s.ended_at&&s.hours==null&&Date.now()-new Date(s.started_at)<16*36e5;
function placeTag(place,ft,label,site,where){
  const [css,text]={here:['ok',site?esc(site):t('at the job')],unsure:['wait',t('location not exact')],far:['no',t('%s away',feet(ft||0))],none:['no',t('no location')],nosite:['wait',t('no job saved')],foreman:['wait',t('typed by the foreman')]}[place]||['wait',''];
  return `<span class="tag ${css}">${t(label)}: ${text}</span>${where?`<span class="tag">${t('Says: %s',esc(t(where)))}</span>`:''}`;
}

// Who was late, left early or did not clock in, from the REAL times. "Late" uses
// the nearest quarter hour, so 7:07 is not late. A day counts as
// missed only if somebody else in the crew worked it.
function attendance(){
  const all=[...past,...shifts].filter(s=>!isGone(s)), today=toISO(new Date()), workdays=[...new Set(all.map(s=>dayOf(s.started_at)))].sort().reverse();
  return crew.map(w=>{
    const days=[], since=w.created_at?dayOf(w.created_at):'';
    workdays.forEach(d=>{
      const mine=all.filter(s=>s.worker_id===w.id&&dayOf(s.started_at)===d).sort((a,b)=>a.started_at<b.started_at?-1:1);
      if(!mine.length){ if(d>=since&&d<today) days.push({d,missed:true}); return; }
      const first=mine[0], last=mine.at(-1), at=startAt(d), fin=planned(d,'finish'), q=x=>Math.round(new Date(x)/QUARTER)*QUARTER, on=x=>+new Date(`${d}T${x}:00`);
      const late=at&&q(first.started_at)>on(at)?Math.floor((new Date(first.started_at)-on(at))/6e4):0;
      const early=fin&&(!at||fin>at)&&last.ended_at&&q(last.ended_at)<on(fin)?Math.ceil((on(fin)-new Date(last.ended_at))/6e4):0;
      days.push({d,first,last,late,early});
    });
    const n=k=>days.filter(x=>x[k]).length;
    return {w,days,late:n('late'),early:n('early'),missed:n('missed')};
  }).sort((a,b)=>b.late+b.early+b.missed-a.late-a.early-a.missed);
}
const mins=m=>m<60?`${m} min`:`${Math.floor(m/60)} h${m%60?` ${m%60} min`:''}`;
function attendanceHTML(){
  return attendance().map(({w,days,late,early,missed})=>`<details class="att" ${opened.includes(w.id)?'open':''} ontoggle="opened=this.open?[...new Set([...opened,'${w.id}'])]:opened.filter(x=>x!=='${w.id}')">
    <summary><strong>${esc(w.name)}</strong><span class="tags">${late?`<span class="tag no">${t('Late: %s',late)}</span>`:''}${early?`<span class="tag wait">${t('Left early: %s',early)}</span>`:''}${missed?`<span class="tag">${t('No clock in: %s',missed)}</span>`:''}${late||early||missed?'':`<span class="tag ok">${t(days.length?'All good':'No days yet')}</span>`}</span></summary>
    ${days.map(x=>`<div class="attday"><span>${dayName(x.d+'T12:00:00')}</span><span>${x.missed?t('did not clock in'):`${time(x.first.started_at)} – ${x.last.ended_at?time(x.last.ended_at):isOpen(x.last)?t('now'):t('no clock out')}`}</span><span class="err">${[x.late&&t('%s late',mins(x.late)),x.early&&t('%s early',mins(x.early))].filter(Boolean).join(', ')}</span></div>`).join('')}</details>`).join('');
}
const looksGood=s=>s.hours==null&&s.ended_at&&s.in_place==='here'&&s.out_place==='here'&&(s.moves||[]).every(m=>m.arrived_at&&m.place==='here')&&(!s.out_site||s.out_site===(lastMove(s)||{site:s.site_name}).site)&&!splits[s.id]&&!counted(s).early;
function drawCrew(){
  const now=shifts.filter(isOpen), review=shifts.filter(s=>s.hours==null&&!isOpen(s)), done=shifts.filter(s=>s.hours!=null&&!isGone(s)), gone=shifts.filter(isGone);
  const good=review.filter(looksGood).length, current=week===thisWeekEnd();
  const keep={}; ['new-worker','new-site','new-radius','f-who','f-day','f-in','f-out'].forEach(id=>{ if($(id)) keep[id]=$(id).value; });
  const counts=s=>{ if(!s.ended_at||s.hours!=null) return ''; const c=counted(s);
    return `<small>${c.worked?t('Counts %s – %s',time(c.from),time(c.to))+(c.lunch?t(', minus 30 min lunch'):''):t('Counts 0 h')}${c.lost?`<br><span class="err">${t('Rounding takes off %s min',c.lost)}</span>`:''}</small>${c.early?`<small class="err">${t('Came in over an hour early. If the day started earlier, change the start above.')}</small>`:''}`; };
  // Real times at each place: Job A 7:00 – 11:00, drive 11:00 – 11:35, Job B 11:35 – 3:30
  const route=s=>{ let from=s.started_at, job=s.site_name||s.in_note; const out=[], leg=(n,a,b)=>out.push(`${esc(n||t('job without name'))} ${time(a)} – ${b?time(b):t('now')}`);
    s.moves.forEach(m=>{ leg(job,from,m.left_at); leg(t('Drive'),m.left_at,m.arrived_at||s.ended_at); from=m.arrived_at; job=m.site||m.note; }); if(from) leg(job,from,s.ended_at); return out.join('<br>'); };
  const partsHTML=s=>`<div class="parts">${partsOf(s).map((p,i)=>`<div><input class="field" list="dl-sites" maxlength="80" placeholder="${t('Job name')}" aria-label="${t('Job name')}" value="${esc(p.job)}" oninput="setPart('${s.id}',${i},'job',this.value)"><input class="field" inputmode="decimal" maxlength="5" aria-label="${t('Hours')}" value="${esc(p.hours)}" oninput="setPart('${s.id}',${i},'hours',this.value)"></div>`).join('')}<strong id="sum-${s.id}">${partSum(partsOf(s))}</strong></div>`;
  const card=s=>`<div class="row shift"><button class="del" onclick="removeShift('${s.id}')" aria-label="${t('Delete')}: ${esc(s.worker_name)}, ${dayName(s.started_at)} ${time(s.started_at)}">×</button><div class="who"><strong>${esc(s.worker_name)}</strong><small>${dayName(s.started_at)} · ${time(s.started_at)} – ${s.ended_at?time(s.ended_at):t('no clock out')}${s.site_name&&!s.moves?.length?' · '+esc(s.site_name):''}</small>${(s.moves||[]).length?`<small>${route(s)}</small>`:''}${counts(s)}
      <div class="tags">${placeTag(s.in_place,s.in_ft,'In','',s.in_note)}${s.ended_at&&s.out_place?placeTag(s.out_place,s.out_ft,'Out',s.out_site!==(lastMove(s)||{site:s.site_name}).site&&s.out_site,s.out_note):''}</div>
      ${s.hours==null&&s.ended_at&&(counted(s).lunch||noLunch.includes(s.id))?`<button class="nolunch" aria-pressed="${noLunch.includes(s.id)}" onclick="toggleLunch('${s.id}')">${t('No lunch')}</button>`:''}${s.hours==null&&s.ended_at&&!partsOf(s)?`<button class="nolunch" onclick="splitShift('${s.id}')">${t('Two jobs')}</button>`:''}</div>
    ${s.hours!=null?`<strong>${s.parts?s.parts.map(p=>`${esc(p.job)}: ${num(p.hours)} h`).join('<br>'):`${num(s.hours)} h`}</strong><button class="linkbtn" onclick="review('${s.id}',true)">${t('Change')}</button>`
      :!s.ended_at?`<label class="hrs">${t('Clock out')}<input class="field" type="time" id="o-${s.id}" value="${esc(drafts[s.id]||'')}" oninput="drafts['${s.id}']=this.value"></label><button class="btn" onclick="closeShift('${s.id}')">${t('Save')}</button>`
      :partsOf(s)?`${partsHTML(s)}<button class="btn btn-main" onclick="review('${s.id}')">${t('Approve')}</button>`
      :`<label class="hrs">${t('Hours')}<input class="field" id="h-${s.id}" inputmode="decimal" maxlength="5" value="${esc(drafts[s.id]??num(counted(s).hours))}" oninput="drafts['${s.id}']=this.value"></label><button class="btn btn-main" onclick="review('${s.id}')">${t('Approve')}</button>`}</div>`;
  const hoursOf=d=>`<label>${t('Start')}<input class="field d-start" type="time" value="${planned(d,'at')}" onchange="saveStart(${d?`'${d}'`:null},'at',this.value)"></label><label>${t('Finish')}<input class="field d-finish" type="time" value="${planned(d,'finish')}" onchange="saveStart(${d?`'${d}'`:null},'finish',this.value)"></label>`;
  const byDay=list=>[...new Set(list.map(s=>dayOf(s.started_at)))].sort().map(d=>`<div class="row dayrow"><strong>${DS[dayKey(d+'T12:00:00')]} ${parseISO(d).getDate()}</strong>${hoursOf(d)}</div>${list.filter(s=>dayOf(s.started_at)===d).map(card).join('')}`).join('');
  $('clock').innerHTML=`${demoNote()}
  <div class="weekbar"><button class="btn" onclick="moveWeek(-7)" aria-label="${t('Previous week')}">‹</button><strong>${t('Week ending %s',fmtDate(week))}</strong><button class="btn" onclick="moveWeek(7)" aria-label="${t('Next week')}" ${current?'disabled':''}>›</button>
    <button class="btn push" onclick="loadCrew()">${t('Refresh')}</button></div>
  ${current?`<section class="panel"><h2>${t('Working now')} (${now.length})</h2>${now.map(s=>`<div class="row"><div class="who"><strong>${esc(s.worker_name)}</strong><small>${t('since %s',time(s.started_at))}${driving(s)?'':jobNow(s)?' · '+esc(jobNow(s)):''}</small></div>${driving(s)?`<span class="tag">${t('Driving to another job since %s',time(lastMove(s).left_at))}</span>`:lastMove(s)?placeTag(lastMove(s).place,lastMove(s).ft,'Arrived','',lastMove(s).note):placeTag(s.in_place,s.in_ft,'In','',s.in_note)}<button class="btn" onclick="closeShift('${s.id}',true)">${t('Clock out')}</button></div>`).join('')||`<p>${t('Nobody is clocked in.')}</p>`}</section>`:''}
  <section class="panel"><h2>${t('To review')} (${review.length})</h2>
    <p>${t('30 minutes of lunch are already taken off when someone works more than 5 hours. Take off any other time they did not work, then approve. Location is only checked when they tap.')}</p>
    ${good>1?`<div class="row"><button class="btn" onclick="approveGood()">${t('Approve the %s that were at the job',good)}</button></div>`:''}
    ${byDay(review)}</section>
  <section class="panel"><h2>${t('Approved')} (${done.length})</h2>${byDay(done)}
    <div class="row"><button class="btn btn-main" onclick="fill()" ${done.length||gone.length?'':'disabled'}>${t('Put in the timesheet')}</button></div>
    ${gone.length?`<details class="att" ${showGone?'open':''} ontoggle="showGone=this.open"><summary><strong>${t('Deleted')} (${gone.length})</strong></summary>${gone.map(s=>`<div class="row"><div class="who"><strong>${esc(s.worker_name)}</strong><small>${span(s)}</small></div><button class="linkbtn" onclick="review('${s.id}',true)">${t('Restore')}</button></div>`).join('')}</details>`:''}</section>
  <section class="panel"><h2>${t('Attendance')}</h2><p>${t('This week and the three before, with the real times. Tap a name to see each day.')}</p>${attendanceHTML()}</section>
  <section class="panel"><h2>${t('Somebody forgot?')}</h2><p>${t('Add their time here. It is marked as typed by you.')}</p>
    <form class="row forgot" onsubmit="addForgot(event)"><select class="field" id="f-who" aria-label="${t('Worker')}">${crew.map(w=>`<option value="${w.id}">${esc(w.name)}</option>`).join('')}</select>
      <label>${t('Day')}<input class="field" type="date" id="f-day" required value="${toISO(new Date())}"></label><label>${t('In')}<input class="field" type="time" id="f-in" required value="${startAt(toISO(new Date()))}"></label><label>${t('Out')}<input class="field" type="time" id="f-out"></label><button class="btn" ${crew.length?'':'disabled'}>${t('Save')}</button></form>
    <p>${t('Leave "Out" empty if they are still working.')}</p></section>
  <section class="panel"><h2>${t('Usual hours')}</h2><p>${t('Coming in before the start does not add time. For a different day, like a 5 AM pour or a day you sent everyone home early, change it on that day. The finish only shows who left early.')}</p>
    <div class="row dayrow">${hoursOf('')}</div></section>
  <section class="panel"><h2>${t('My crew')}</h2><p>${t('Text each person their own link. It opens their clock, with no account or password.')}</p>
    ${crew.map(w=>`<div class="row person"><strong class="who">${esc(w.name)}</strong><button class="btn" onclick="sendLink('${w.id}')">${t('Send link')}</button><button class="linkbtn" onclick="act('newLink','${w.id}','Change this link? The old one will stop working.')">${t('New link')}</button><button class="linkbtn err" onclick="act('dropWorker','${w.id}','Remove this person? Their hours stay.')">${t('Remove')}</button></div>`).join('')}
    <form class="row" onsubmit="addWorker(event)"><input class="field who" id="new-worker" maxlength="80" required placeholder="${t('Full name')}" aria-label="${t('Full name')}"><button class="btn">${t('+ Add')}</button></form></section>
  <section class="panel"><h2>${t('Job places')}</h2><p>${t('Stand in the middle of the job and save it here. The clock compares each tap with this place.')}</p>
    ${sites.map(s=>`<div class="row"><div class="who"><strong>${esc(s.name)}</strong><small>${t('%s ft around',s.radius_ft)}</small></div><button class="linkbtn err" onclick="act('dropSite','${s.id}','Remove this job place?')">${t('Remove')}</button></div>`).join('')}
    <form class="row" onsubmit="addSite(event)"><input class="field who" id="new-site" maxlength="80" required placeholder="${t('Job name')}" aria-label="${t('Job name')}">
      <select class="field" id="new-radius" aria-label="${t('Distance')}">${[200,300,500,1000,2000].map(r=>`<option value="${r}"${r===300?' selected':''}>${r} ft</option>`).join('')}</select><button class="btn" id="btn-site">${t('Save this place')}</button></form></section>
  <datalist id="dl-sites">${sites.map(s=>`<option value="${esc(s.name)}">`).join('')}</datalist>
  ${DEMO?'':`<div class="row"><a class="linkbtn" href="./">${t('Open the timesheet')}</a><button class="linkbtn push" onclick="leave()">${t('Sign out')}</button></div>`}`;
  for(const id in keep) $(id).value=keep[id];
}
async function leave(){ await cloud.signOut(); location.reload(); }
function moveWeek(n){ week=addDays(week,n); drafts={}; splits={}; loadCrew(); }
function parseShift(v){ const s=String(v).trim().replace(',','.'); return /^(\d+\.?\d*|\.\d+)$/.test(s)&&+s<=24?Math.round(s*100)/100:null; }
async function review(id,undo){
  const s=shifts.find(x=>x.id===id), v=undo?{h:null}:readShift(s);
  if(!v) return;
  try{
    await api.review(id,v.h,s.ended_at,v.parts);
    if(!undo){ delete drafts[id]; delete splits[id]; }
    else if(s.parts) splits[id]=s.parts.map(p=>({job:p.job,hours:num(p.hours)}));
    else if(!isGone(s)) drafts[id]=num(s.hours);
  }catch(e){ say(e); }
  await loadCrew();
}
let showGone=false;
const span=s=>`${dayName(s.started_at)} · ${time(s.started_at)} – ${s.ended_at?time(s.ended_at):t('no clock out')}`;
async function removeShift(id){
  const s=shifts.find(x=>x.id===id);
  if(!confirm(t('Delete these hours?')+'\n'+s.worker_name+'\n'+span(s))) return;
  try{ await api.review(id,0,s.ended_at,null); delete drafts[id]; delete splits[id]; toast(t('Deleted')); }catch(e){ say(e); }
  await loadCrew();
}
async function saveStart(day,key,value){
  if(day&&!value) return;
  const own=starts.find(s=>(s.day||null)===day)||{}, v={at:own.at,finish:own.finish,[key]:value};
  // Hours typed by hand stay; the rest follow the new start
  try{ await api.setStart(day,v.at,v.finish); }catch(e){ say(e); return; }
  document.activeElement?.blur(); await loadCrew();
}
// A clock out earlier than the clock in belongs to the next day
function endOf(startISO,at){ const e=new Date(`${dayOf(startISO)}T${at}:00`); if(e<=new Date(startISO)) e.setDate(e.getDate()+1); return e.toISOString(); }
async function closeShift(id,rightNow){
  const s=shifts.find(x=>x.id===id), at=rightNow?'':$('o-'+id).value;
  if(rightNow){ if(!confirm(t('Clock out %s now?',s.worker_name))) return; }
  else if(!at){ $('o-'+id).focus(); return; }
  try{ await api.endShift(id,rightNow?new Date().toISOString():endOf(s.started_at,at)); delete drafts[id]; }catch(e){ say(e); }
  await loadCrew();
}
async function addForgot(e){
  e.preventDefault();
  const a=new Date(`${$('f-day').value}T${$('f-in').value}:00`).toISOString(), out=$('f-out').value;
  try{ await api.addShift($('f-who').value,a,out?endOf(a,out):null); $('f-out').value=''; toast(t('Saved')); }catch(x){ say(x); return; }
  await loadCrew();
}
async function approveGood(){
  const list=[]; for(const s of shifts.filter(looksGood)){ const v=readShift(s); if(!v) return; list.push({s,...v}); }
  if(!confirm(t('Approve these hours?')+'\n'+list.map(({s,h})=>`${s.worker_name}, ${dayName(s.started_at)}: ${h} h`).join('\n'))) return;
  const r=await Promise.allSettled(list.map(({s,h,parts})=>api.review(s.id,h,s.ended_at,parts)));
  r.forEach((x,i)=>{ if(x.status==='fulfilled') delete drafts[list[i].s.id]; });
  const bad=r.find(x=>x.status==='rejected'); if(bad) say(bad.reason);
  await loadCrew();
}
async function act(fn,id,question){
  if(!confirm(t(question))) return;
  try{ await api[fn](id); }catch(e){ say(e); }
  await loadCrew();
}
async function addWorker(e){
  e.preventDefault(); const f=$('new-worker'), name=f.value.trim(); if(!name) return;
  if(crew.some(w=>nameKey(w.name)===nameKey(name))){ toast(t('That name is already on the list')); return; } // hours are matched by name
  try{ await api.addWorker(name); f.value=''; }catch(x){ say(x); return; }
  await loadCrew();
}
async function addSite(e){
  e.preventDefault(); const name=$('new-site').value.trim(), radius=+$('new-radius').value; if(!name) return;
  $('btn-site').disabled=true; toast(t('Checking your location...'));
  const p=await whereAmI();
  $('btn-site').disabled=false;
  if(!p){ toast(t('Your phone did not share its location. Allow it and try again.')); return; }
  if(p.acc>300){ toast(t('The location is not exact enough here. Go outside and try again.')); return; }
  try{ await api.addSite(name,p.lat,p.lng,radius); $('new-site').value=''; toast(t('Place saved')); }catch(x){ say(x); return; }
  await loadCrew();
}
async function sendLink(id){
  if(DEMO){ toast(t('In the demo there are no links. Use "See as worker" above.')); return; }
  const w=crew.find(x=>x.id===id), url=location.href.split(/[?#]/)[0]+'#'+w.token;
  const text=t('%s, this is your clock for work. It is only for you:',w.name)+' '+url;
  if(navigator.share&&matchMedia('(pointer:coarse)').matches){
    try{ await navigator.share({text}); return; }catch(e){ if(e.name==='AbortError') return; }
  }
  try{ await navigator.clipboard.writeText(text); toast(t('Link copied')); }catch(e){ prompt(t('Copy this link'),url); }
}

// Approved hours into the saved timesheet. For each worker and day with clock
// hours, those replace what the sheet had that day, except paid holiday.
// Running it twice gives the same sheet. Returns what would be replaced.
function mergeClock(saved,list,weekEnd){
  const d=structuredClone(saved); d.workers=d.workers||[]; d.job=d.job||{}; d.job.weekend=weekEnd;
  const byWorker=new Map(), replaced=[];
  list.forEach(s=>{
    const k=nameKey(s.worker_name), w=byWorker.get(k)||{name:s.worker_name,days:{}}; byWorker.set(k,w);
    const day=w.days[dayKey(s.started_at)]??={};
    (s.parts||[{job:s.site_name||d.job.site||'',hours:s.hours}]).forEach(p=>{
      const job=Object.keys(day).find(n=>nameKey(n)===nameKey(p.job))??p.job; // the same job written differently
      day[job]=Math.round(((day[job]||0)+Number(p.hours))*100)/100;
    });
  });
  byWorker.forEach((c,k)=>{
    let w=d.workers.find(x=>nameKey(x.name)===k);
    if(!w&&!Object.values(c.days).some(x=>Object.values(x).some(Boolean))) return; // only deleted hours
    if(!w){ w={name:c.name,role:'',rate:'',jobs:[]}; (d.job.holidays||[]).forEach(h=>{ let j=w.jobs.find(isHoliday); if(!j) w.jobs.push(j={name:HOLIDAY,costCode:'',hours:{}}); j.hours[h]=8; }); d.workers.push(w); }
    for(const day in c.days){
      const old=w.jobs.filter(j=>!isHoliday(j)&&hrs(j,day));
      const same=old.length===Object.values(c.days[day]).filter(Boolean).length&&old.every(j=>Math.abs((c.days[day][Object.keys(c.days[day]).find(n=>nameKey(n)===nameKey(j.name))]||0)-hrs(j,day))<.001);
      if(same) continue;
      if(old.length) replaced.push(`${w.name}, ${DS[day]}: ${num(old.reduce((a,j)=>a+hrs(j,day),0))} → ${num(Object.values(c.days[day]).reduce((a,b)=>a+b,0))} h`);
      old.forEach(j=>delete j.hours[day]);
      for(const name in c.days[day]){
        if(!c.days[day][name]) continue;
        let j=w.jobs.find(x=>!isHoliday(x)&&nameKey(x.name)===nameKey(name))||w.jobs.find(x=>!x.name&&!DAYS.some(y=>hrs(x,y)));
        if(!j) w.jobs.push(j={name:'',costCode:'',hours:{}});
        if(!j.name) j.name=name;
        j.hours[day]=c.days[day][name];
      }
    }
    if(!w.jobs.length) w.jobs.push({name:'',costCode:'',hours:{}});
  });
  return {data:d,replaced};
}
function fill(){
  if(DEMO){ toast(t('In the real app, these hours go to your timesheet and the PDF.')); return; }
  let saved={}; try{ saved=JSON.parse(localStorage.getItem('csp_v2')||'{}'); }catch(e){}
  const sheetWeek=saved.job?.weekend, hasHours=(saved.workers||[]).some(w=>(w.jobs||[]).some(j=>DAYS.some(d=>hrs(j,d))));
  if(hasHours&&sheetWeek&&sheetWeek!==week){
    alert(t('Your timesheet still has hours for the week ending %s. Send it and clear its hours first, then come back.',fmtDate(sheetWeek))); return; }
  const {data,replaced}=mergeClock(saved,shifts.filter(s=>s.hours!=null),week);
  if(!data.job.foreman) data.job.foreman=me.name;
  const left=shifts.filter(s=>s.hours==null).length;
  if(left&&!confirm(t('%s without approval will not be included. Continue?',left))) return;
  if(replaced.length&&!confirm(t('The timesheet already has other hours on these days. Replace them?')+'\n'+replaced.join('\n'))) return;
  try{ localStorage.setItem('csp_v2',JSON.stringify(data)); }catch(e){ toast(t('The phone could not save this change')); return; }
  location.href='./';
}

// ─── DEMO ─────────────────────────────────────────────────────
function demoNote(){
  return DEMO?`<div id="demo-note">${t('Demo with made-up people. Nothing is saved.')} <button class="linkbtn" onclick="swapDemo()">${t(view==='crew'?'See as worker':'See as foreman')}</button></div>`:'';
}
function swapDemo(){ view=view==='crew'?'worker':'crew'; note=''; st=null; start(); scrollTo(0,0); }
function demoApi(){
  const at=(ago,h,m)=>{ const d=new Date(); d.setDate(d.getDate()-ago); d.setHours(h,m,0,0); return d.toISOString(); };
  let n=0; const id=()=>'x'+(++n), ago=h=>new Date(Date.now()-h*36e5).toISOString();
  const people=[{id:'w1',name:'Ana Lopez'},{id:'w2',name:'Ben Ortiz'},{id:'w3',name:'Carl Reed'}], places=[{id:'s1',name:'Sample Job',radius_ft:300},{id:'s2',name:'Second Job',radius_ft:300}];
  const S=(w,a,b,x={})=>({id:id(),worker_id:w.id,worker_name:w.name,site_name:'Sample Job',started_at:a,ended_at:b,in_place:'here',in_ft:40,out_place:b?'here':null,out_ft:b?60:null,hours:null,...x});
  const [a,b,c]=people;
  // Finished shifts go on this work week's earlier days, or earlier today on a Thursday
  const back=Math.min(1,(new Date().getDay()+3)%7);
  const list=back?[S(a,at(1,7,0),at(1,15,30)),S(b,at(1,7,5),at(1,15,30),{out_site:'Second Job',moves:[{left_at:at(1,11,0),arrived_at:at(1,11,35),site:'Second Job',place:'here',ft:50}]}),S(c,at(1,7,2),at(1,17,40),{out_place:'far',out_ft:9800,out_note:'Home Depot'})]
                 :[S(a,at(0,0,5),at(0,0,20)),S(b,at(0,0,5),at(0,0,20)),S(c,at(0,0,5),at(0,0,25),{out_place:'far',out_ft:1850})];
  list.push(S(b,ago(.4),null),S(c,ago(.3),null,{in_place:'none',in_ft:null,site_name:null}));
  const begin=[{day:null,at:'07:00',finish:'15:30'}];
  // Whatever time the demo is opened, today's people just started
  if(back){ const d=new Date(Math.floor((Date.now()-24*6e4)/QUARTER)*QUARTER); begin.push({day:toISO(d),at:`${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`}); }
  // Earlier weeks, so the attendance list has something to show
  for(let d=back+1;d<=17;d++){
    const wd=new Date(at(d,12,0)).getDay(); if(wd===0||wd===6) continue;
    people.forEach((w,i)=>{ if(i===2&&wd===1) return; list.push(S(w,at(d,i===2&&wd%2?7:6,i===2&&wd%2?25:55),at(d,i===1&&wd===5?14:15,i===1&&wd===5?0:32),{hours:8})); });
  }
  const dist=(p,s)=>{ const r=Math.PI/180, q=Math.sin((s.lat-p.lat)*r/2)**2+Math.cos(s.lat*r)*Math.cos(p.lat*r)*Math.sin((s.lng-p.lng)*r/2)**2; return 2*20902231*Math.asin(Math.min(1,Math.sqrt(q))); };
  const status=w=>({name:people.find(p=>p.id===w).name,company:'Sample Company',now:new Date().toISOString(),
    open:list.find(s=>s.worker_id===w&&isOpen(s))||null,recent:list.filter(s=>s.worker_id===w).sort((x,y)=>x.started_at<y.started_at?1:-1)});
  return {
    clockStatus:async w=>structuredClone(status(w)),
    clockPunch:async(w,step,p)=>{
      // The sample job has no real place, so only places saved in the demo are measured
      const real=places.filter(s=>s.lat!=null), near=p&&real.map(s=>({s,d:dist(p,s)})).sort((x,y)=>x.d-x.s.radius_ft-y.d+y.s.radius_ft)[0];
      const place=!p?'none':!near?'nosite':near.d<=near.s.radius_ft&&p.acc<=1000?'here':near.d-p.acc<=near.s.radius_ft?'unsure':'far';
      const ft=near?Math.round(near.d):null, name=place==='here'||place==='unsure'?near.s.name:null, now=new Date().toISOString(), o=status(w).open;
      const m=lastMove(o);
      if(step==='leave'&&o&&!driving(o)) (o.moves??=[]).push({left_at:now});
      if(step==='arrive'&&driving(o)) Object.assign(m,{arrived_at:now,site:name,place,ft});
      if(step==='in'&&!o) list.push(S(people.find(x=>x.id===w),now,null,{in_place:place,in_ft:ft,site_name:name}));
      if(step==='out'&&o) Object.assign(o,{ended_at:now,out_place:place,out_ft:ft,out_site:name});
      return structuredClone(status(w));
    },
    clockNote:async(w,where)=>{ const s=status(w).recent[0]; if(!s.ended_at&&lastMove(s)) lastMove(s).note=where; else s[s.ended_at?'out_note':'in_note']=where; return structuredClone(status(w)); },
    crew:async()=>people.slice(), sites:async()=>places.slice(),
    shifts:async(from,to)=>structuredClone(list.filter(s=>s.started_at>=from&&s.started_at<to).sort((x,y)=>x.started_at<y.started_at?-1:1)),
    addWorker:async name=>{ people.push({id:id(),name}); }, newLink:async()=>{},
    dropWorker:async w=>{ if(w!=='w1') people.splice(people.findIndex(p=>p.id===w),1); else toast(t('This one stays in the demo')); },
    addSite:async(name,lat,lng,radius_ft)=>{ places.push({id:id(),name,lat,lng,radius_ft}); },
    dropSite:async s=>{ places.splice(places.findIndex(p=>p.id===s),1); },
    starts:async()=>structuredClone(begin),
    setStart:async(day,at,finish)=>{ const i=begin.findIndex(b=>b.day===day); if(i>=0) begin.splice(i,1); if(at||finish) begin.push({day,at,finish}); },
    addShift:async(w,a,b)=>{
      const end=b||new Date().toISOString();
      if(a>new Date().toISOString()||b&&new Date(b)>Date.now()+3e5||end<=a||new Date(end)-new Date(a)>16*36e5) throw new Error('Check the times');
      if(list.some(s=>s.worker_id===w&&s.started_at<end&&(s.ended_at||new Date().toISOString())>a)) throw new Error('This person already has hours at that time');
      list.push(S(people.find(p=>p.id===w),a,b,{in_place:'foreman',in_ft:null,out_place:b?'foreman':null,out_ft:null,site_name:null}));
    },
    endShift:async(i,b)=>{ const s=list.find(x=>x.id===i); if(b<=s.started_at||new Date(b)>Date.now()+3e5) throw new Error('Check the times'); Object.assign(s,{ended_at:b,out_place:'foreman',out_ft:null}); },
    review:async(i,h,seen,parts)=>{ Object.assign(list.find(s=>s.id===i),{hours:h,parts:h===null?null:parts||null}); }
  };
}

function start(){ return view==='worker'?loadWorker():startCrew(); }
start();
setInterval(()=>{
  if(document.hidden||busy) return;
  if(view==='worker'){ if(st?.open&&$('elapsed')) $('elapsed').textContent=elapsed(); }
  else if(DEMO||me) loadCrew(true);
},60000);
document.addEventListener('visibilitychange',()=>{ if(document.hidden||busy) return; if(view==='worker') loadWorker(); else if(DEMO||me) loadCrew(true); });
