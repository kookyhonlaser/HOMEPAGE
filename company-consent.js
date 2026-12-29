// The deployment stays dormant until the service and all three notices are verified.
(() => {
  const config = window.khCompanyPolicy;
  if (!config || config.version!=='kh-v1' || !config.transfer || !config.provision || !config.privacyURL) return;
  const consentKey='kh-company-v1';
  const dialog=document.createElement('dialog');
  dialog.style.cssText='margin:auto;width:min(92vw,580px);padding:24px;color:#16263b;line-height:1.7;max-height:85dvh;border:1px solid #cbd5e1';
  dialog.innerHTML=`<form method="dialog">
    <h2 style="font-size:20px;font-weight:700">기업별 제품 조회 분석 설정</h2>
    <p>선택 사항입니다. 동의하지 않아도 모든 제품 정보와 상담을 이용할 수 있습니다. 이 탭에서만 적용되며 하단 설정에서 언제든 철회할 수 있습니다.</p>
    <label style="display:block;margin:16px 0"><input type="checkbox"> [선택] 쿠키혼레이저의 기업별 제품 관심도 분석을 위한 수집·이용에 동의합니다. IP는 할당 기관 조회에만 사용하며 통계표에는 추정 법인명·조회일·제품별 조회수만 30일간 저장합니다. 문의 내역과 연결하지 않습니다.</label>
    <label style="display:block;margin:16px 0"><input type="checkbox"> [선택] 제3자 제공 동의 · <span></span></label>
    <label style="display:block;margin:16px 0"><input type="checkbox"> [선택] 국외 이전 동의 · <span></span></label>
    <a style="text-decoration:underline">개인정보 처리방침</a> · 문의 031-355-3164
    <div style="display:flex;gap:12px;margin-top:16px"><button value="no">거부 또는 철회</button><button value="yes" disabled>모두 선택 후 적용</button></div>
    </form>`;
  const parts=dialog.querySelectorAll('span');
  parts[0].textContent=config.provision;
  parts[1].textContent=config.transfer;
  dialog.querySelector('a').href=config.privacyURL;
  const options=[...dialog.querySelectorAll('input')];
  const yes=dialog.querySelector('[value=yes]');
  dialog.onchange=()=>{yes.disabled=!options.every(x=>x.checked)};
  const settings=document.createElement('button');
  settings.textContent='기업별 조회 분석 설정';
  settings.style.cssText='display:block;padding:14px;margin:auto;font-size:14px;text-decoration:underline';
  settings.onclick=()=>{dialog.returnValue='';dialog.showModal()};
  document.body.append(settings,dialog);
  let product='',sent='';
  function send(){
    if(!product||product===sent||sessionStorage.getItem(consentKey)!=='yes')return;
    sent=product;
    fetch('https://kzbchskpscdyzwqqcqhk.supabase.co/functions/v1/company-interest',{
      method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',referrerPolicy:'no-referrer',
      body:JSON.stringify({product,consent:config.version})
    }).catch(()=>{});
  }
  dialog.onclose=()=>{
    const approved=dialog.returnValue==='yes'&&options.every(x=>x.checked);
    sessionStorage.setItem(consentKey,approved?'yes':'no');
    if(!approved)options.forEach(x=>x.checked=false);
    dialog.onchange();
    send();
  };
  window.khCompanyView=()=>{
    const q=new URLSearchParams(location.search);
    const file=location.pathname.split('/').pop().replace(/\.html$/,'');
    let next=file;
    if((!file||file==='index')&&q.get('section')==='products'){
      const model=q.get('model');
      const cat=q.get('category');
      next=cat==='fiber'?(model==='prisa_e'?'prisa-e':model):cat==='prisa3d'?'prisa-3d':cat==='uv'?(model==='value'?'uv-stand':'prisa-uv'):cat==='co2'?'prisa-c':'';
    }
    product=['prisa','prisa-e','prisa-c','prisa-uv','prisa-3d','bpd','uv-stand','infinitemarker4'].includes(next)?next:'';
    if(!product){sent='';return}
    if(!sessionStorage.getItem(consentKey)&&!dialog.open)settings.click();
    send();
  };
})();
