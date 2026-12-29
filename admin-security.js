(() => {
 const uid='3be6094d-994e-4f8a-95db-7eb0cf602e32';
 const auth=supabaseClient.auth;
 const byId=id=>document.getElementById(id);
 let interval, busy=false;
 async function permitted(session){
   if(session?.user?.id!==uid)return false;
   const {data,error}=await auth.mfa.getAuthenticatorAssuranceLevel();
   return !error && data && (data.currentLevel==='aal2'||data.nextLevel==='aal1');
 }
 window.khPermitted=permitted;
 async function verify(factor,qr){
   const dialog=document.createElement('dialog');
   dialog.style.cssText='margin:auto;padding:22px;max-width:min(94vw,400px);border:1px solid #cbd5e1';
   dialog.innerHTML='<form><h2 class="text-xl font-bold">인증 앱 확인</h2><p class="my-3"></p><label>인증번호 6자리<input class="border block p-3 my-3 w-full" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label><div role="alert"></div><button class="kh-btn-primary p-3" type="submit">확인</button> <button type="button" class="p-3">취소</button></form>';
   dialog.querySelector('p').textContent=qr?'인증 앱으로 QR을 스캔하고 번호를 입력하세요. 등록하면 백업 PC에서도 다시 인증해야 합니다.':'인증 앱에 표시된 번호를 입력하세요.';
   if(qr){
     const img=new Image();img.alt='인증 앱 등록용 코드';img.width=190;img.src=qr;
     dialog.querySelector('p').after(img);
   }
   document.body.append(dialog);
   return new Promise(resolve=>{
     const [ok,cancel]=dialog.querySelectorAll('button');
     cancel.onclick=()=>dialog.close();
     dialog.oncancel=e=>{if(ok.disabled)e.preventDefault()};
     dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='ok')};
     dialog.querySelector('form').onsubmit=async e=>{
       e.preventDefault();ok.disabled=cancel.disabled=true;
       try{
         const {error}=await auth.mfa.challengeAndVerify({factorId:factor,code:dialog.querySelector('input').value});
         if(error)throw error;
         dialog.close('ok');
       }catch{dialog.querySelector('[role=alert]').textContent='인증번호를 다시 확인해 주세요.'}
       finally{ok.disabled=cancel.disabled=false}
     };
     dialog.showModal();
   });
 }
 async function monitor(){
   const status=byId('securityCounts');if(!status)return;
   try{
     const {data:d,error}=await supabaseClient.rpc('kh_security_counts');
     if(error||!d||!Number.isFinite(d.logins))throw Error();
     const warning=d.logins>=5||d.uploads>=5||d.attempts>=10||d.inquiries>=6||d.blocked>0;
     status.style.color=warning?'#a13123':'#34516c';
     status.textContent=(warning?'주의 · 활동 확인 필요  ':'')+'최근 15분 로그인 '+d.logins+'건 · 문의 '+d.inquiries+'건 · 첨부 '+d.uploads+'건 | 검사 대기 '+d.pending+'건 · 차단 '+d.blocked+'건';
   }catch{status.textContent='보안 집계를 불러오지 못했습니다.'}
 }
 async function show(session){
   if(!session)return;
   if(session.user?.id!==uid){await auth.signOut();return}
   if(!await permitted(session)){
     const factors=await auth.mfa.listFactors();
     const factor=factors.data?.totp?.[0];
     if(!factor||!await verify(factor.id)||!await permitted(session)){await auth.signOut();return}
   }
   byId('loginBox').classList.add('hidden');
   byId('panel').classList.remove('hidden');
   byId('loginInfo').textContent=session.user.email+' 계정으로 로그인 중';
   const enroll=byId('enrollMfa');
   const state=await auth.mfa.getAuthenticatorAssuranceLevel();
   enroll.disabled=state.data?.currentLevel==='aal2';
   if(enroll.disabled)enroll.textContent='2단계 인증 적용 중';
   enroll.onclick=async()=>{
     if(!confirm('인증 앱과 복구 수단을 준비하세요. 등록 후 이 PC 백업 도구에 다시 로그인해야 합니다. 계속할까요?'))return;
     enroll.disabled=true;
     try{
       const {data,error}=await auth.mfa.enroll({factorType:'totp',friendlyName:'KookyHon '+Date.now()});
       if(error)throw error;
       if(await verify(data.id,data.totp.qr_code))location.reload();
       else await auth.mfa.unenroll({factorId:data.id});
     }catch{alert('인증 앱 등록을 완료하지 못했습니다.')}
     finally{enroll.disabled=false}
   };
   clearInterval(interval);void monitor();interval=setInterval(()=>{if(!document.hidden)void monitor()},60000);
   await loadInquiries('all');
 }
 window.khStart=async()=>{
   if(!byId('loginBox'))return;
   const status=byId('loginMessage');
   try{await show((await auth.getSession()).data.session)}
   catch{status.textContent='인증 상태를 확인할 수 없습니다. 다시 로그인해 주세요.'}
 };
 window.login=async()=>{
   const input=byId('adminPassword'), status=byId('loginMessage'), submit=byId('loginBox').querySelector('button');
   if(busy||!input.value)return;
   const until=Number(sessionStorage.getItem('khWait')||0);
   if(until>Date.now()){status.textContent='잠시 후 다시 시도해 주세요.';return}
   busy=true;submit.disabled=true;status.textContent='';
   try{
     const {data,error}=await auth.signInWithPassword({email:ADMIN_EMAIL,password:input.value});
     if(error||data.user?.id!==uid)throw Error();
     sessionStorage.removeItem('khFailures');
     await show(data.session);
   }catch{
     const n=Number(sessionStorage.getItem('khFailures')||0)+1;
     sessionStorage.setItem('khFailures',String(n));
     if(n>=5)sessionStorage.setItem('khWait',String(Date.now()+60000));
     status.textContent=n>=5?'여러 번 실패했습니다. 1분 후 다시 시도하세요.':'로그인 정보 또는 연결 상태를 확인하세요.';
   }finally{input.value='';busy=false;submit.disabled=false}
 };
 auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){clearInterval(interval);for(const id of ['panel','detailPanel'])byId(id)?.classList.add('hidden');byId('loginBox')?.classList.remove('hidden')}});
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
})();
