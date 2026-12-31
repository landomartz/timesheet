// Shared by the crew app (index.html) and the office page (office.html),
// so both always calculate hours the same way.
const $ = id => document.getElementById(id);
const DAYS = ['thu','fri','sat','sun','mon','tue','wed'];
const DS   = LANG==='es'
  ? {thu:'Jue',fri:'Vie',sat:'Sáb',sun:'Dom',mon:'Lun',tue:'Mar',wed:'Mié'}
  : {thu:'Thu',fri:'Fri',sat:'Sat',sun:'Sun',mon:'Mon',tue:'Tue',wed:'Wed'};

function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
const nameKey=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').trim().replace(/\s+/g,' ').toLowerCase();
function num(v){ return String(Math.round(v*100)/100); }
function csvText(rows){
  // A leading ' stops spreadsheets from running text that looks like a formula
  const q=v=>{ if(typeof v==='number') return num(v); v=String(v); if(/^[=+\-@\t\r]/.test(v)) v="'"+v; return '"'+v.replace(/"/g,'""')+'"'; };
  return '\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n');
}
function n2(v){ return v===0?'—':num(v); }
function hrs(j,d){ return parseFloat(j.hours?.[d])||0; }
function sumDays(o){ return DAYS.reduce((a,d)=>a+o[d],0); }

// Dates are 'YYYY-MM-DD' strings in local time; noon avoids daylight-saving shifts
function parseISO(iso){ return new Date(iso+'T12:00:00'); }
function toISO(d){ return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); }
function addDays(iso,n){ const d=parseISO(iso); d.setDate(d.getDate()+n); return toISO(d); }
function fmtDate(iso){ return iso ? parseISO(iso).toLocaleDateString('en-US',{month:'2-digit',day:'2-digit',year:'numeric'}) : ''; }
function thisWeekEnd(){ const d=new Date(); return addDays(toISO(d),(3-d.getDay()+7)%7); } // this or next Wednesday

// ═══════════════════════════════════════════════
//  HOURS
//  - Holiday hours are paid but not worked: they never count toward the 40.
//  - The first 40 WORKED hours are regular, the rest is overtime.
//  - Saturday fills last, so Saturday is the first day to become overtime.
//  Example: 37 worked + 8 holiday = 45 paid hours and no overtime.
// ═══════════════════════════════════════════════
const HOLIDAY='Holiday';
// Exact names only, so a job called "Holiday Inn" is still a normal job
function isHoliday(j){ return /^\s*((paid )?holidays?( pay)?|feriado|d[ií]a (festivo|feriado))\s*$/i.test(j.name||''); }

function calcWorker(w){
  const jobs=w.jobs||[];
  const jobCalcs=jobs.map(j=>{
    const c={isHol:isHoliday(j),reg:{},ot:{},hol:{}};
    DAYS.forEach(d=>{ c.reg[d]=0; c.ot[d]=0; c.hol[d]=c.isHol?hrs(j,d):0; });
    return c;
  });
  let left=40;
  ['thu','fri','sun','mon','tue','wed','sat'].forEach(d=>jobs.forEach((j,i)=>{
    if(jobCalcs[i].isHol) return;
    const h=hrs(j,d), r=Math.min(h,left);
    jobCalcs[i].reg[d]=r; jobCalcs[i].ot[d]=h-r; left-=r;
  }));
  const t={totalReg:0,totalOT:0,totalHol:0,totalHrs:0};
  jobCalcs.forEach(c=>{
    c.totalReg=sumDays(c.reg); c.totalOT=sumDays(c.ot); c.totalHol=sumDays(c.hol);
    c.totalHrs=c.totalReg+c.totalOT+c.totalHol;
    for(const k in t) t[k]+=c[k];
  });
  return {jobCalcs,...t};
}
function grossPay(c,rate){ return (c.totalReg+c.totalHol+c.totalOT*1.5)*(parseFloat(rate)||0); }

// ═══════════════════════════════════════════════
//  PDF — same layout as the paper sheet, one page per worker
// ═══════════════════════════════════════════════
function parseMoney(s){ const v=parseFloat(String(s).replace(/,(?=\d{3}(\D|$))/g,'').replace(',','.')); return v>=0?Math.round(v*100)/100:''; }
function money(v){ return '$'+(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function sumReceipts(list){ return list.reduce((a,r)=>a+(r.amount||0),0); }
function receiptLine(r,i){ return [`#${i+1}`,r.store,r.amount===''?'':money(r.amount),r.job].filter(Boolean).join(' - '); }

function buildPDF(job,workers,receipts=[]){
  const doc=new jspdf.jsPDF({unit:'pt',format:'letter'});
  const L=36, R=576, W=R-L, JOBW=112, TYPEW=32, COLW=(W-JOBW-TYPEW)/8;
  const text=(s,x,y,size,bold,align,color)=>{
    doc.setFont('helvetica',bold?'bold':'normal').setFontSize(size).setTextColor(color||'#000');
    doc.text(String(s),x,y,{align:align||'left'});
  };
  const fit=(s,w,size,bold)=>{ // shorten to one line
    doc.setFont('helvetica',bold?'bold':'normal').setFontSize(size);
    s=String(s||'');
    if(doc.getTextWidth(s)<=w) return s;
    while(s && doc.getTextWidth(s+'...')>w) s=s.slice(0,-1);
    return s+'...';
  };
  const line=(x1,y1,x2,y2,w,color)=>{ doc.setLineWidth(w).setDrawColor(color||'#000').line(x1,y1,x2,y2); };

  let first=true;
  const page=()=>{ if(!first) doc.addPage(); first=false; };

  workers.forEach(w=>{
    page();
    const c=calcWorker(w);

    // Header
    const title=(job.company||'Timesheet').toUpperCase();
    let size=18; // long company names get smaller before they get cut
    doc.setFont('helvetica','bold');
    while(size>11 && doc.setFontSize(size).getTextWidth(title)>370) size-=.5;
    text(fit(title,370,size,true),L,54,size,true);
    text(fit(w.name,330,13,true),L,72,13,true);
    text(fit([w.role,w.rate?'$'+parseFloat(w.rate).toFixed(2)+'/hr':''].filter(Boolean).join(' - '),330,9),L,85,9,false,'left','#444');
    const meta=[];
    if(job.site) meta.push([fit(job.site,190,9,true),true]);
    if(job.foreman) meta.push([fit('Foreman: '+job.foreman,190,9),false]);
    if(job.weekend) meta.push(['WEEK ENDING: '+fmtDate(job.weekend),true]);
    meta.forEach(([s,b],k)=>text(s,R,85-(meta.length-1-k)*13,9,b,'right'));
    line(L,92,R,92,2.5);

    // Table
    const slots=Math.max(5,w.jobs.length), top=104, headH=20;
    const rowH=Math.min(22,490/(slots*2));
    const fs=Math.min(10,rowH*.6), colX=k=>L+JOBW+TYPEW+COLW*k;
    const bottom=top+headH+rowH*slots*2;
    doc.setFillColor('#000').rect(L,top,W,headH,'F');
    text('JOB',L+5,top+13,8,true,'left','#fff');
    ['THUR','FRI','SAT','SUN','MON','TUE','WED','TOTAL'].forEach((h,k)=>text(h,colX(k)+COLW/2,top+13,8,true,'center','#fff'));
    doc.setFillColor('#efefef').rect(L+JOBW,top+headH,TYPEW,bottom-top-headH,'F');
    for(let s=0;s<slots;s++){
      const y=top+headH+s*rowH*2, j=w.jobs[s], jc=c.jobCalcs[s];
      const base=r=>y+rowH*r+rowH/2+fs*.35;
      if(j){
        text(fit(j.name||`Job ${s+1}`,JOBW-9,fs,true),L+5,base(0),fs,true);
        if(j.costCode) text(fit(j.costCode,JOBW-9,fs*.8),L+5,base(1),fs*.8,false,'left','#444');
      }
      const rows=jc&&jc.isHol ? [['HOL','hol','totalHol'],['','ot','totalOT']] : [['REG','reg','totalReg'],['OT','ot','totalOT']];
      rows.forEach(([label,key,tot],r)=>{
        text(label,L+JOBW+TYPEW/2,base(r),fs*.8,true,'center');
        if(!jc) return;
        DAYS.forEach((d,k)=>{ if(jc[key][d]>0) text(num(jc[key][d]),colX(k)+COLW/2,base(r),fs,false,'center'); });
        if(jc[tot]>0) text(num(jc[tot]),colX(7)+COLW/2,base(r),fs,true,'center');
      });
      line(L+JOBW,y+rowH,R,y+rowH,.5,'#aaa');
      line(L,y+rowH*2,R,y+rowH*2,1.5);
    }
    for(let k=1;k<8;k++) line(colX(k),top+headH,colX(k),bottom,.5,'#aaa');
    line(colX(0),top+headH,colX(0),bottom,.5,'#999');
    line(L+JOBW,top,L+JOBW,bottom,1.5);
    doc.setLineWidth(1.5).setDrawColor('#000').rect(L,top,W,bottom-top);

    // Weekly totals
    const ty=bottom+26;
    text('WEEKLY TOTALS',L,ty+14,10,true);
    const sums=[[c.totalHrs,'TOTAL','#000'],[c.totalReg,'REGULAR','#15803d']];
    if(c.totalHol) sums.push([c.totalHol,'HOLIDAY','#1d4ed8']);
    sums.push([c.totalOT,'OVERTIME','#b45309']);
    sums.forEach(([v,label,color],k)=>{
      const x=R-38-(sums.length-1-k)*76;
      text(num(v),x,ty+10,18,true,'center',color);
      text(label,x,ty+22,7,true,'center','#555');
    });

    // Signatures
    const sy=ty+68, sw=(W-60)/3;
    ['WORKER SIGNATURE','FOREMAN / SUPERVISOR','DATE'].forEach((s,k)=>{
      const x=L+k*(sw+30);
      line(x,sy,x+sw,sy,1); text(s,x,sy+10,7,false,'left','#555');
    });
  });

  // Receipts: a list with the total, then the photos, two per page
  const perPage=28;
  for(let from=0;from<receipts.length;from+=perPage){
    page();
    text('RECEIPTS',L,54,18,true);
    text(fit([job.company,job.foreman&&'Foreman: '+job.foreman].filter(Boolean).join(' - '),330,9),L,72,9);
    if(job.weekend) text('WEEK ENDING: '+fmtDate(job.weekend),R,72,9,true,'right');
    line(L,80,R,80,2.5);
    text('#',L+4,98,8,true); text('STORE / ITEM',L+30,98,8,true); text('JOB',L+270,98,8,true); text('AMOUNT',R-4,98,8,true,'right');
    let y=104; line(L,y,R,y,1);
    receipts.slice(from,from+perPage).forEach((r,k)=>{
      text(from+k+1,L+4,y+14,10); text(fit(r.store||'-',230,10),L+30,y+14,10); text(fit(r.job||'-',180,10),L+270,y+14,10);
      text(r.amount===''?'-':money(r.amount),R-4,y+14,10,false,'right');
      y+=20; line(L,y,R,y,.5,'#aaa');
    });
    if(from+perPage>=receipts.length) text('TOTAL  '+money(sumReceipts(receipts)),R-4,y+22,13,true,'right');
  }
  receipts.forEach((r,i)=>{
    if(i%2===0) page();
    const bw=(W-18)/2, bh=670, x=L+(i%2)*(bw+18), k=Math.min(bw/r.w,bh/r.h);
    text(fit(receiptLine(r,i),bw,9,true),x,50,9,true);
    doc.addImage(r.img,'JPEG',x,60,r.w*k,r.h*k);
  });
  return doc;
}

function pdfName(job,who){
  const n=['Timesheet',job.company,who||job.site,job.weekend].filter(Boolean).join(' - ');
  return n.replace(/[^\p{L}\p{N} \-_]/gu,'').trim()+'.pdf';
}
function saveFile(file){
  const url=URL.createObjectURL(file), a=document.createElement('a');
  a.href=url; a.download=file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
let toastTimer;
function toast(text){
  $('toast').textContent=text; $('toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('toast').classList.remove('on'),3500);
}

// ═══════════════════════════════════════════════
//  SELF UPDATE
//  Phones keep a copy of the page for about 10 minutes. When the app is opened
//  or comes back to the front, get the page fresh and reload if it is newer.
//  Hours are saved as they are typed, so a reload loses nothing.
// ═══════════════════════════════════════════════
async function checkUpdate(){
  try{
    const r=await fetch(location.href.split('#')[0],{cache:'reload'}); // also replaces the phone's copy
    if(!r.ok) return;
    const now=document.querySelector('meta[name=app-version]').content;
    const next=(await r.text()).match(/name="app-version" content="(\d+)"/)?.[1];
    if(!next || +next<=+now || sessionStorage.getItem('csp_update')===next) return;
    if(document.querySelector('.overlay.on') || document.activeElement?.matches('input,select,textarea')) return; // busy: next time
    sessionStorage.setItem('csp_update',next); // try each version once, never loop
    location.reload();
  }catch(e){} // no signal: keep working with this version
}
checkUpdate();
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) checkUpdate(); });
