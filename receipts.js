// Receipts: photos kept on this phone (IndexedDB), grouped by week ending.
// This week's receipts stay in memory so the PDF can be built instantly:
// iPhones only open the share sheet right after a tap.
let receipts=[], otherWeeks={}, receiptLoad=0;

const receiptDB=(()=>{
  let open;
  const db=()=>open||(open=new Promise((ok,no)=>{
    const r=indexedDB.open('crewsheet',1);
    r.onupgradeneeded=()=>{ r.result.createObjectStore('receipts',{keyPath:'id'}); r.result.createObjectStore('photos',{keyPath:'id'}); };
    r.onsuccess=()=>ok(r.result); r.onerror=()=>{ open=null; no(r.error); };
  }));
  const tx=async(mode,fn)=>{ const d=await db(); return new Promise((ok,no)=>{
    const t=d.transaction(['receipts','photos'],mode), q=fn(t.objectStore('receipts'),t.objectStore('photos'));
    t.oncomplete=()=>ok(q?.result); t.onabort=t.onerror=()=>no(t.error); }); };
  return {
    all:()=>tx('readonly',r=>r.getAll()),
    photo:id=>tx('readonly',(r,p)=>p.get(id)),
    add:(m,img)=>tx('readwrite',(r,p)=>{ r.add(m); p.add({id:m.id,img}); }),
    save:m=>tx('readwrite',r=>r.put(m)),
    remove:id=>tx('readwrite',(r,p)=>{ r.delete(id); p.delete(id); })
  };
})();
const receiptMeta=({id,week,store,amount,job,w,h})=>({id,week,store,amount,job,w,h});

async function loadReceipts(){
  const n=++receiptLoad, week=job.weekend;
  try{
    const all=await receiptDB.all();
    const mine=await Promise.all(all.filter(r=>r.week===week).sort((a,b)=>a.id<b.id?-1:1).map(async r=>({...r,img:(await receiptDB.photo(r.id)).img})));
    if(n!==receiptLoad) return; // the week changed meanwhile
    receipts=mine; otherWeeks={};
    all.forEach(r=>{ if(r.week!==week) otherWeeks[r.week]=(otherWeeks[r.week]||0)+1; });
  }catch(e){ if(n===receiptLoad) receipts=[]; }
  renderReceipts();
}

// Smaller photo: still readable, but light enough to text or email
async function shrinkPhoto(file){
  const url=URL.createObjectURL(file);
  try{
    const i=new Image(); i.src=url; await i.decode();
    const k=Math.min(1,1600/Math.max(i.naturalWidth,i.naturalHeight));
    const c=document.createElement('canvas'); c.width=Math.round(i.naturalWidth*k); c.height=Math.round(i.naturalHeight*k);
    const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(i,0,0,c.width,c.height);
    return {img:c.toDataURL('image/jpeg',.7),w:c.width,h:c.height};
  }finally{ URL.revokeObjectURL(url); }
}
async function addReceipts(input){
  const files=[...input.files], week=job.weekend; input.value='';
  if(!files.length) return;
  if(!week){ toast(t('Choose the week ending first')); return; }
  let bad=0, unsaved=0;
  for(const f of files){
    let p; try{ p=await shrinkPhoto(f); }catch(e){ bad++; continue; }
    const m={id:`${Date.now()}-${Math.random().toString(36).slice(2,8)}`,week,store:'',amount:'',job:job.site||'',w:p.w,h:p.h};
    try{ await receiptDB.add(m,p.img); }catch(e){ unsaved++; }
  }
  navigator.storage?.persist?.().catch(()=>{}); // ask the phone not to clear them
  await loadReceipts();
  toast(unsaved?t('The phone could not save the photo. Free up space and try again.'):bad?t('That photo could not be read'):t('Receipt added'));
}
function editReceipt(i,key,input){
  const r=receipts[i];
  if(key==='amount'){
    const clean=input.value.replace(/[^\d.,]/g,''); if(clean!==input.value) input.value=clean;
    r.amount=parseMoney(clean);
  } else r[key]=input.value;
  receiptDB.save(receiptMeta(r)).catch(()=>toast(t('The phone could not save this change')));
  $('receipt-total').textContent=receiptTotal();
}
async function removeReceipt(i){
  if(!confirm(t('Delete this receipt?'))) return;
  try{ await receiptDB.remove(receipts[i].id); }catch(e){ toast(t('The phone could not save this change')); }
  loadReceipts();
}
function receiptTotal(){
  return receipts.length ? `${receipts.length===1?t('1 receipt'):t('%s receipts',receipts.length)} · ${money(sumReceipts(receipts))}` : '';
}
function renderReceipts(){
  $('receipt-list').innerHTML=receipts.map((r,i)=>`<div class="receipt">
    <button class="thumb" onclick="viewReceipt(${i})" aria-label="${t('See photo')}"><img src="${r.img}" alt=""></button>
    <div class="rfields">
      <input class="field" placeholder="${t('Store or what it was')}" aria-label="${t('Store or what it was')}" maxlength="80" value="${esc(r.store)}" oninput="editReceipt(${i},'store',this)">
      <input class="field" placeholder="$" aria-label="${t('Amount')}" inputmode="decimal" maxlength="10" value="${r.amount===''?'':r.amount.toFixed(2)}" oninput="editReceipt(${i},'amount',this)">
      <input class="field" placeholder="${t('Job name')}" aria-label="${t('Job name')}" maxlength="80" list="dl-jobs" value="${esc(r.job)}" oninput="editReceipt(${i},'job',this)">
    </div>
    <button class="icon" onclick="removeReceipt(${i})" aria-label="${t('Delete receipt')}">${ICON_X}</button></div>`).join('');
  $('receipt-total').textContent=receiptTotal();
  $('btn-receipts').hidden=!receipts.length;
  const w=Object.keys(otherWeeks).sort().reverse();
  $('receipt-other').hidden=!w.length;
  $('receipt-other').textContent=w.length?t('Saved from other weeks: %s. Change the week ending to see them.',w.slice(0,4).map(x=>`${fmtDate(x)} (${otherWeeks[x]})`).join(', ')):'';
}
function viewReceipt(i){
  const o=document.createElement('div'); o.className='overlay on photo';
  o.innerHTML=`<img src="${receipts[i].img}" alt="${t('Receipt')}"><button class="btn">${t('Close')}</button>`;
  o.onclick=()=>o.remove(); document.body.append(o);
}
function sendReceipts(){
  if(!window.jspdf){ toast(t('PDF tool did not load. Check your connection and reload the page.')); return; }
  const file=new File([buildPDF(job,[],receipts).output('blob')],pdfName(job,job.foreman).replace(/^Timesheet/,'Receipts'),{type:'application/pdf'});
  if(canSharePDF()) sharePDF(file,emailSubject().replace(/^Timesheet/,'Receipts'));
  else{ saveFile(file); toast(t('PDF downloaded')); }
}
