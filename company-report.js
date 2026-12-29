(() => {
  const names = {prisa:'PRISA','prisa-e':'PRISA-E','prisa-c':'PRISA-C','prisa-uv':'PRISA-UV',
    'prisa-3d':'PRISA-3D','uv-stand':'UV 스탠드형',bpd:'BPD',infinitemarker4:'InfiniteMarker4'};
  function render(box, rows) {
    const firms = new Map();
    let total=0, matched=0;
    for(const {company,day,product,views} of rows) {
      const n=Number(views);
      total+=n;
      if(!company) continue;
      matched+=n;
      const firm=firms.get(company)||{company,days:new Set(),views:0,products:new Map(),latest:''};
      firm.views+=n;
      firm.days.add(day);
      if(day>firm.latest) firm.latest=day;
      firm.products.set(product,(firm.products.get(product)||0)+n);
      firms.set(company,firm);
    }
    const sorted=[...firms.values()].sort((a,b)=>b.views-a.views||b.latest.localeCompare(a.latest));
    box.innerHTML=`<h3>방문 기업 추정 및 관심 제품</h3>
      <p>분석에 동의한 제품·소프트웨어 조회만 집계합니다. 보관 기간은 오늘 포함 최근 30일입니다.</p>
      <p class="kh-wait" hidden>인증키 설정 대기 · 기업 방문 분석이 꺼져 있습니다.</p>
      <div class="kh-totals"><div>전체 조회<strong>${total}회</strong></div><div>기업명 추정<strong>${firms.size}개사</strong></div>
      <div>기업 미확인<strong>${total-matched}회</strong></div><div>기업 추정 조회<strong>${matched}회 ${total ? Math.round(matched*100/total)+"%" : ""}</strong>
      <progress max="${total||1}" value="${matched}" aria-label="기업 추정 조회 비중"></progress></div></div>
      <div class="kh-firm kh-head"><span>IP 할당 기관 (추정 기업)</span><span>주요 조회 제품 · 상위 2개</span><span>조회수 ↓</span><span>방문 일수</span><span>최근 방문일</span></div>
      <div class="kh-list"></div>
      <p class="kh-caution">KISA에 등록된 IP 할당 기관은 실제 소속과 다를 수 있습니다. 통신사·공용망 및 판별이 어려운 경우는 미확인으로 집계합니다. 조회는 구매 의사를 의미하지 않습니다.</p>`;
    box.querySelector('.kh-wait').hidden=Boolean(window.khCompanyReady);
    const list=box.querySelector('.kh-list');
    if(!sorted.length) list.textContent='선택한 기간에 표시할 기업이 없습니다.';
    for(const f of sorted){
      const el=document.createElement('div');
      el.className='kh-firm';
      el.innerHTML=`<strong></strong><div class="kh-products"></div>
        <div><progress max="${sorted[0].views}" value="${f.views}" aria-hidden="true"></progress><small>조회 </small>${f.views}회</div>
        <div><small>방문 </small>${f.days.size}일</div><div><small>최근 </small><time></time></div>`;
      el.querySelector('strong').textContent=f.company;
      el.querySelector('time').textContent=f.latest.slice(5).replace('-','.');
      for(const [product,n] of [...f.products].sort((a,b)=>b[1]-a[1]).slice(0,2)){
        const label=document.createElement('span');
        label.textContent=names[product]+' '+n+'회';
        el.querySelector('.kh-products').append(label);
      }
      list.append(el);
    }
  }
  window.khCompanyReport=render;
})();
