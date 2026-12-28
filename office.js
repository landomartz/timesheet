// Office page: one week, all foremen together.
let week=thisWeekEnd(), sheets=[], team=[], codes=[], me=null;

const nameKey=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').trim().replace(/\s+/g,' ').toLowerCase();

// Put each worker's hours from every foreman together BEFORE calculating
// overtime: 24 h with one foreman + 24 h with another is 8 h of overtime,
// which neither sheet shows on its own.
function mergeWorkers(list){
  const all=new Map();
  list.forEach(s=>(s.data.workers||[]).forEach(w=>{
    const k=nameKey(w.name); if(!k) return;
    const m=all.get(k)||{name:w.name.trim(),role:w.role||'',foremen:new Set(),jobs:[]};
    all.set(k,m); m.foremen.add(s.foreman_name);
    (w.jobs||[]).forEach(j=>{
      if(!isHoliday(j)){ m.jobs.push({name:(j.name||s.data.job?.site||'(no job name)').trim(),costCode:j.costCode||'',hours:j.hours||{}}); return; }
      // The same holiday on two sheets is paid once
      let h=m.jobs.find(isHoliday);
      if(!h){ h={name:HOLIDAY,costCode:'',hours:{}}; m.jobs.push(h); }
      DAYS.forEach(d=>{ const v=Math.max(hrs(h,d),hrs(j,d)); if(v) h.hours[d]=v; });
    });
  }));
  return [...all.values()].map(w=>({...w,foremen:[...w.foremen],calc:calcWorker(w),
    longDay:DAYS.find(d=>w.jobs.filter(j=>!isHoliday(j)).reduce((a,j)=>a+hrs(j,d),0)>24)}))
    .sort((a,b)=>a.name.localeCompare(b.name));
}
function jobCosts(workers){
  const all=new Map();
  workers.forEach(w=>w.jobs.forEach((j,i)=>{
    const c=w.calc.jobCalcs[i]; if(!c.totalHrs) return;
    const k=nameKey(j.name)+'|'+j.costCode;
    const m=all.get(k)||{name:j.name,costCode:j.costCode,reg:0,ot:0,hol:0};
    m.reg+=c.totalReg; m.ot+=c.totalOT; m.hol+=c.totalHol; all.set(k,m);
  }));
  return [...all.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.costCode.localeCompare(b.costCode));
}

// ═══════════════════════════════════════════════
//  VIEW
// ═══════════════════════════════════════════════
const cell=(v,cls)=>`<td class="${v?cls:''}">${v?num(v):''}</td>`;
function draw(){
  const workers=mergeWorkers(sheets), jobs=jobCosts(workers);
  const sum=k=>workers.reduce((a,w)=>a+w.calc[k],0);
  const missing=team.filter(m=>m.role==='foreman'&&!sheets.some(s=>s.foreman_id===m.user_id));
  $('totals').innerHTML=me?esc(me.company):'';
  $('office').innerHTML=`
    ${cloud.enabled?'':'<div id="demo-note">'+t('Demo. These people and hours are made up. Nothing here is saved.')+'</div>'}
    <div class="weekbar">
      <button class="btn" onclick="go(-7)" aria-label="${t('Previous week')}">‹</button>
      <strong>${t('Week ending %s',fmtDate(week))}</strong>
      <button class="btn" onclick="go(7)" aria-label="${t('Next week')}">›</button>
      <button class="btn btn-main push" onclick="payrollCSV()">${t('Payroll file')}</button>
    </div>
    <section class="panel"><h2>${t('Foremen')}</h2>
      <p>${t('%s sent, %s missing',sheets.length,missing.length)}</p>
      ${sheets.map((s,i)=>{ const yes=s.status==='approved'; return `<div class="row">
        <div class="who"><b>${esc(s.foreman_name)}</b><small>${t('%s, sent %s',nWorkers((s.data.workers||[]).length),new Date(s.submitted_at).toLocaleString(LANG==='es'?'es-US':'en-US',{weekday:'short',hour:'numeric',minute:'2-digit'}))}</small></div>
        <span class="tag ${yes?'ok':'wait'}">${!yes?t('To review'):s.approved_by?t('Approved by %s',esc(s.approved_by)):t('Approved')}</span>
        <button class="btn" onclick="sheetPDF(${i})">PDF</button>
        <button class="btn${yes?'':' btn-main'}" onclick="approve(${i},${!yes})">${t(yes?'Reopen':'Approve')}</button></div>`; }).join('')}
      ${missing.map(m=>`<div class="row"><div class="who"><b>${esc(m.name)}</b></div><span class="tag no">${t('Not sent')}</span></div>`).join('')}
    </section>
    <section class="panel"><h2>${t('Payroll')}</h2>
      <p>${t('Hours from all foremen added together, so overtime is right for people who work on two crews.')}</p>
      <div class="tablewrap"><table class="grid"><thead><tr><th>${t('Worker')}</th><th>${t('Regular')}</th><th>${t('Overtime')}</th><th>${t('Holiday')}</th><th>${t('Total')}</th></tr></thead>
      <tbody>${workers.map(w=>`<tr><td>${esc(w.name)}${w.foremen.length>1?`<small>${t('On %s sheets: %s',w.foremen.length,esc(w.foremen.join(', ')))}</small>`:''}${w.longDay?`<small class="warn">${t('More than 24 h on %s. Check it.',DS[w.longDay])}</small>`:''}</td>
        ${cell(w.calc.totalReg,'reg')}${cell(w.calc.totalOT,'ot')}${cell(w.calc.totalHol,'hol')}<td><b>${num(w.calc.totalHrs)}</b></td></tr>`).join('')||`<tr><td colspan="5">${t('No hours yet for this week')}</td></tr>`}</tbody>
      ${workers.length?`<tfoot><tr><td>${nWorkers(workers.length)}</td><td>${num(sum('totalReg'))}</td><td>${num(sum('totalOT'))}</td><td>${num(sum('totalHol'))}</td><td>${num(sum('totalHrs'))}</td></tr></tfoot>`:''}</table></div>
    </section>
    <section class="panel"><div class="weekbar" style="padding-right:12px;padding-top:10px"><h2 style="padding-top:4px">${t('Hours by job')}</h2><button class="btn push" onclick="jobsCSV()">${t('Job file')}</button></div>
      <div class="tablewrap"><table class="grid"><thead><tr><th>${t('Job')}</th><th>${t('Regular')}</th><th>${t('Overtime')}</th><th>${t('Total')}</th></tr></thead>
      <tbody>${jobs.map(j=>`<tr><td>${esc(j.name)}${j.costCode?`<small>${esc(j.costCode)}</small>`:''}</td>${cell(j.reg+j.hol,'')}${cell(j.ot,'ot')}<td><b>${num(j.reg+j.ot+j.hol)}</b></td></tr>`).join('')}</tbody></table></div>
    </section>
    <section class="panel"><h2>${t('People and codes')}</h2>
      <p>${t('New people create an account and type the code. The foreman code lets them send hours. The office code lets them see and approve everything, so share it only with the office. Removing someone changes both codes.')}</p>
      ${codes.map(c=>`<div class="row"><div class="who">${t(c.role==='office'?'Office code':'Foreman code')}</div><b>${esc(c.code)}</b></div>`).join('')}
      ${team.map((m,i)=>`<div class="row"><div class="who"><b>${esc(m.name)}</b><small>${t(m.role==='office'?'Office':'Foreman')}</small></div>${m.user_id===me?.user_id?'':`<button class="btn btn-red" onclick="removePerson(${i})">${t('Remove')}</button>`}</div>`).join('')}
    </section>
    ${cloud.enabled?`<button class="linkbtn" onclick="signOut()">${t('Sign out')}</button>`:''}`;
}

// ═══════════════════════════════════════════════
//  ACTIONS
// ═══════════════════════════════════════════════
async function run(fn){ try{ await fn(); }catch(e){ toast(t(e.message||'Something went wrong. Try again.')); } }
let loadId=0;
async function load(){
  const id=++loadId, w=week;
  const r=cloud.enabled ? await Promise.all([cloud.week(w),cloud.team(),cloud.codes()]) : demo(w);
  if(id!==loadId) return; // a newer week was chosen meanwhile
  [sheets,team,codes]=r; draw();
}
function go(n){ week=addDays(week,n); run(load); }
function approve(i,yes){ run(async()=>{
  const s=sheets[i];
  if(cloud.enabled){ await cloud.approve(s,yes); await load(); }
  else{ s.status=yes?'approved':'submitted'; draw(); }
  toast(yes?`${t('Approved')}: ${s.foreman_name}`:t('%s can send changes again',s.foreman_name));
}); }
function removePerson(i){ run(async()=>{
  const m=team[i];
  if(!confirm(t('Remove %s? Their past timesheets stay. Both company codes will change.',m.name))) return;
  if(cloud.enabled){ await cloud.removeMember(m.user_id); await load(); } else { team.splice(i,1); draw(); }
}); }
function sheetPDF(i){
  const s=sheets[i], job={...s.data.job,weekend:s.week_ending};
  if(!s.data.workers.length){ toast(t('This sheet has no workers')); return; }
  saveFile(new File([buildPDF(job,s.data.workers).output('blob')],pdfName(job,s.foreman_name),{type:'application/pdf'}));
}
async function signOut(){ await cloud.signOut(); location.reload(); }

function csv(name,rows){
  // A leading ' stops spreadsheets from running text that looks like a formula
  const q=v=>{ if(typeof v==='number') return num(v); v=String(v); if(/^[=+\-@\t\r]/.test(v)) v="'"+v; return '"'+v.replace(/"/g,'""')+'"'; };
  saveFile(new File(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')],`${name} ${week}.csv`,{type:'text/csv'}));
}
function ready(){
  if(!sheets.length){ toast(t('No hours yet for this week')); return false; }
  const n=sheets.filter(s=>s.status!=='approved').length;
  return !n || confirm(t('Not approved yet: %s. Download anyway?',n));
}
function payrollCSV(){
  if(!ready()) return;
  csv('Payroll',[['Employee','Week ending','Regular hours','Overtime hours','Holiday hours','Total hours'],
    ...mergeWorkers(sheets).map(w=>[w.name,week,w.calc.totalReg,w.calc.totalOT,w.calc.totalHol,w.calc.totalHrs])]);
}
function jobsCSV(){
  if(!ready()) return;
  const rows=[['Job','Cost code','Employee','Week ending','Regular hours','Overtime hours','Holiday hours']];
  mergeWorkers(sheets).forEach(w=>w.jobs.forEach((j,i)=>{ const c=w.calc.jobCalcs[i];
    if(c.totalHrs) rows.push([j.name,j.costCode,w.name,week,c.totalReg,c.totalOT,c.totalHol]); }));
  csv('Hours by job',rows);
}

// ═══════════════════════════════════════════════
//  DEMO (only while config.js is empty)
// ═══════════════════════════════════════════════
function demo(w){
  const day=(...h)=>Object.fromEntries(DAYS.map((d,i)=>[d,h[i]||'']));
  const W=(name,...jobs)=>({name,role:'Laborer',rate:'',jobs:jobs.map(([n,c,...h])=>({name:n,costCode:c,hours:day(...h)}))});
  const hol=['Holiday','',0,8], F='1-Foundations', M='4-Masonry';
  const S=(id,name,status,workers)=>({id,foreman_id:id,foreman_name:name,week_ending:w,status,approved_by:status==='approved'?'Office':'',
    submitted_at:addDays(w,-1)+'T15:30:00',data:{job:{company:'Demo Concrete',site:'Demo site',foreman:name},workers}});
  return [[
    S('1','Foreman A','approved',[W('Worker One',['Oak St',F,9,0,0,0,9.5,9.5,9],hol),W('Worker Two',['Oak St',F,10,0,6,0,10,10,10],hol)]),
    S('2','Foreman B','submitted',[W('Worker Three',['River Plaza',M,8,0,0,0,8,8,8],hol),W('Worker One',['River Plaza',M,0,0,7,0,0,0,0],hol)])
  ],[{user_id:'0',name:'Office',role:'office'},{user_id:'1',name:'Foreman A',role:'foreman'},{user_id:'2',name:'Foreman B',role:'foreman'},{user_id:'3',name:'Foreman C',role:'foreman'}],
  [{role:'foreman',code:'DEMO-FOREMAN'},{role:'office',code:'DEMO-OFFICE'}]];
}

async function start(){
  if(cloud.enabled){
    me=await requireMember();
    if(!me){ $('office').innerHTML=`<section class="panel"><h2>${t('Office')}</h2><p>${t('Sign in to see the timesheets.')}</p><div class="row"><button class="btn btn-main" onclick="run(start)">${t('Sign in')}</button></div></section>`; return; }
    if(me.role!=='office'){ $('office').innerHTML=`<section class="panel"><h2>${t('This page is for the office')}</h2><p>${t('Your account is for a foreman. Send your hours from the CrewSheet app.')}</p><div class="row"><a class="btn" href="./">${t('Open CrewSheet')}</a><button class="btn" onclick="signOut()">${t('Sign out')}</button></div></section>`; return; }
  } else me={user_id:'0',company:'Demo Concrete'};
  await load();
}
run(start);
