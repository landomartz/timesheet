// Accounts and office database. Used by index.html and office.html.
const cloud = (()=>{
  const enabled=!!(CLOUD_CONFIG.url&&CLOUD_CONFIG.key);
  const db=enabled?supabase.createClient(CLOUD_CONFIG.url,CLOUD_CONFIG.key):null;
  const ok=({data,error})=>{ if(error) throw error; return data; };
  const rpc=async(fn,args)=>ok(await db.rpc(fn,args));

  async function me(){ // {user_id,name,role,company} or null; user without company → {user_id}
    const {data:{session}}=await db.auth.getSession();
    if(!session) return null;
    const id=session.user.id;
    const m=ok(await db.from('members').select('user_id,name,role,companies(name)').eq('user_id',id).maybeSingle());
    return m ? {user_id:id,name:m.name,role:m.role,company:m.companies.name} : {user_id:id};
  }
  return {
    enabled, me,
    signIn:async(email,password)=>ok(await db.auth.signInWithPassword({email,password})),
    signUp:async(email,password)=>ok(await db.auth.signUp({email,password})),
    signOut:async()=>{ await db.auth.signOut({scope:'local'}); },
    join:(code,name)=>rpc('join_company',{p_code:code,p_name:name}),
    submit:(week,data)=>rpc('submit_week',{p_week:week,p_data:data}),
    approve:(s,yes)=>rpc('set_approved',{p_id:s.id,p_approved:yes,p_seen:s.submitted_at}),
    removeMember:id=>rpc('remove_member',{p_user:id}),
    week:async w=>ok(await db.from('submissions').select('*').eq('week_ending',w).order('foreman_name')),
    team:async()=>ok(await db.from('members').select('user_id,name,role').order('name')),
    codes:async()=>ok(await db.from('invite_codes').select('role,code'))
  };
})();

// Sign-in window. Resolves with the member once signed in and in a company, or null if closed.
function requireMember(){
  return new Promise(async(resolve,reject)=>{
    let m; try{ m=await cloud.me(); }catch(e){ reject(e); return; }
    if(m?.role){ resolve(m); return; }
    const box=document.createElement('div'); box.className='overlay on';
    let mode=m?'join':'in';
    const done=v=>{ box.remove(); resolve(v); };
    const draw=()=>{
      const F=(id,label,attrs)=>`<label for="${id}">${t(label)}</label><input class="field" id="${id}" required ${attrs}>`;
      box.innerHTML=`<form class="mbox"><h2>${t({in:'Sign in',up:'Create account',join:'Join your company'}[mode])}</h2>
        ${mode==='join'
          ? F('c-name','Your name','autocomplete="name" maxlength="80"')+F('c-code','Company code','autocomplete="off" autocapitalize="characters"')
          : F('c-email','Email','type="email" autocomplete="email"')+F('c-pass','Password',`type="password" minlength="8" autocomplete="${mode==='up'?'new-password':'current-password'}"`)}
        <p class="err" role="alert" hidden></p>
        <div class="mbtns"><button type="button" class="btn" data-x>${t('Cancel')}</button><button class="btn btn-main">${t({in:'Sign in',up:'Create account',join:'Join'}[mode])}</button></div>
        <button type="button" class="linkbtn" data-swap>${t({in:'First time? Create an account',up:'I already have an account',join:'Use another account'}[mode])}</button></form>`;
      const fail=text=>{ const p=box.querySelector('.err'); p.textContent=t(text); p.hidden=false; };
      box.querySelector('[data-x]').onclick=()=>done(null);
      box.querySelector('[data-swap]').onclick=async()=>{ if(mode==='join') await cloud.signOut(); mode=mode==='in'?'up':'in'; draw(); };
      box.querySelector('form').onsubmit=async e=>{
        e.preventDefault();
        const b=box.querySelector('.btn-main'); b.disabled=true;
        try{
          if(mode==='join') await cloud.join($('c-code').value,$('c-name').value);
          else{
            const r=await cloud[mode==='in'?'signIn':'signUp']($('c-email').value.trim(),$('c-pass').value);
            if(!r.session){ mode='in'; draw(); fail('Check your email to confirm the account, then sign in.'); return; }
          }
          const now=await cloud.me();
          if(now?.role) done(now); else { mode='join'; draw(); }
        }catch(err){ fail(err.message); b.disabled=false; }
      };
      box.querySelector('input').focus({preventScroll:true});
    };
    document.body.append(box); draw();
  });
}
