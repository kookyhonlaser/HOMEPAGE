const Sales = (() => {
    'use strict';
    const stages = {new:'신규',contact:'상담 중',sample:'샘플 검토',quoted:'견적 발송',won:'구매 완료',lost:'계약 불발',excluded:'통계 제외'};
    const aiChannels = {chatgpt:'ChatGPT',perplexity:'Perplexity',copilot:'Copilot',gemini:'Gemini',claude:'Claude'};
    const channels = {...aiChannels,direct:'직접·출처 없음',naver:'네이버',google:'구글',daum:'다음',bing:'빙',
        naver_ad:'네이버 광고',google_ad:'구글 광고',paid:'기타 광고',external:'기타 유입',unknown:'기록 없음'};
    const source = key => Object.hasOwn(channels,key) ? channels[key] : channels.unknown;
    const options = Object.entries(stages).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
    const today = () => new Date(Date.now()+32400000).toISOString().slice(0,10);
    const active = row => !['won','lost','excluded'].includes(row.stage);
    const due = row => active(row) && row.follow_up && row.follow_up <= today();
    const warning = '영업 정보를 불러올 수 없습니다. 관리자 권한과 데이터베이스 설정을 확인해 주세요.';
    let version = 0;
    async function list(items) {
        const token = ++version;
        const bar = document.getElementById('salesFilter');
        const rows = Array.from(document.querySelectorAll('#inquiryTable tr'));
        const filter = bar.querySelector('select');
        const msg = bar.querySelector('span');
        filter.disabled = true;
        filter.onchange = null;
        msg.textContent = '';
        if (!items.length) return;
        const records = new Map();
        for (let i=0;i<items.length;i+=80) {
            const {data,error} = await supabaseClient.from('inquiry_sales')
                .select('inquiry_id,stage,follow_up').in('inquiry_id',items.slice(i,i+80).map(x=>x.id));
            if (token !== version) return;
            if (error) { msg.textContent = warning; return; }
            data.forEach(x=>records.set(x.inquiry_id,x));
        }
        const deals = items.map(item=>records.get(item.id) || {stage:'new'});
        deals.forEach((deal,i)=>{
            const label = document.createElement('div');
            label.className = 'mt-2 text-sm whitespace-nowrap ' + (due(deal)?'text-red-700':'text-blue-800');
            label.textContent = stages[deal.stage] + (active(deal) && deal.follow_up ? ' · '+deal.follow_up : '');
            rows[i].cells[2].append(label);
        });
        filter.disabled = false;
        filter.onchange = ()=>{
            let count = 0;
            deals.forEach((deal,i)=>{
                const show = !filter.value || (filter.value==='due' ? due(deal) : filter.value===deal.stage);
                rows[i].hidden = !show;
                if (show) count++;
            });
            msg.textContent = `최근 문의 목록 중 ${count}건 · 오늘까지 연락할 문의 ${deals.filter(due).length}건`;
        };
        filter.onchange();
    }

    async function detail(item) {
        const box = document.getElementById('salesDetail');
        box.textContent = '영업 정보 조회 중…';
        const {data,error} = await supabaseClient.from('inquiry_sales').select('*').eq('inquiry_id',item.id).maybeSingle();
        if (error) {box.textContent = warning; return;}
        const channel = item.message?.split('\n')[0].match(/^\[공개항목\].*;source=([a-z_]+)$/)?.[1];
        box.innerHTML = `<h3 class="text-xl font-bold">영업 진행 관리</h3>
            <p class="my-3 text-sm text-slate-600">관리자 전용 · 고객에게 표시되지 않습니다. 유입 경로 · ${source(channel)} · 첫 방문 ${attribution(item.message).page} · 지정 키워드 ${attribution(item.message).term}</p>
            <form><fieldset>
            <div class="flex flex-wrap gap-4 items-end">
            <label>영업 단계<select name="stage" class="block border p-2 mt-1">${options}</select></label>
            <label>다음 연락일<input class="block border p-2 mt-1" name="follow" type="date"></label>
            <label class="py-2"><input type="checkbox" name="quoted"> 견적 발송 이력 있음</label></div>
            <label class="block mt-4">내부 메모<textarea name="note" maxlength="2000" rows="3" class="block w-full border p-3 mt-1" placeholder="샘플 검토 결과, 협의 사항, 다음 연락 내용"></textarea></label>
            <p class="text-sm text-slate-600 my-3">테스트·스팸은 ‘통계 제외’로 지정하세요. 구매 완료는 실제 발주를 확인한 뒤 선택하세요.</p>
            <button type="submit" class="kh-btn-primary px-5 py-3">영업 정보 저장</button>
            <span role="status" class="ml-2"></span></fieldset></form>`;
        const form = box.querySelector('form'), f = form.elements, status = box.querySelector('[role=status]');
        f.stage.value = data?.stage || 'new';
        f.follow.value = data?.follow_up || '';
        f.quoted.checked = !!data?.quoted;
        f.note.value = data?.note || '';
        function sync() {
            if (f.stage.value==='quoted') f.quoted.checked = true;
            f.quoted.disabled = f.stage.value==='quoted';
        }
        sync();
        f.stage.onchange = sync;
        form.oninput = ()=>status.textContent = '저장 전';
        form.onsubmit = async e=>{
            e.preventDefault();
            const record = {inquiry_id:item.id,stage:f.stage.value,quoted:f.quoted.checked,
                follow_up:f.follow.value || null,note:f.note.value.trim()};
            const group = form.querySelector('fieldset');
            group.disabled = true;
            status.textContent = '저장 중…';
            try {
                const result = await supabaseClient.from('inquiry_sales').upsert(record).select('inquiry_id').single();
                if (result.error) throw result.error;
                status.textContent = '저장했습니다.';
                f.note.value = record.note;
            } catch {status.textContent = '저장하지 못했습니다. 로그인과 연결을 확인하세요.';}
            finally {group.disabled = false;}
        };
    }

    const pages = {
        home:'홈·기존 메뉴',prisa:'PRISA','prisa-e':'PRISA-E','prisa-3d':'PRISA-3D','prisa-uv':'PRISA-UV',
        'prisa-c':'PRISA-C','uv-stand':'UV 스탠드형',bpd:'BPD',
        'laser-marking-machine':'산업용 마킹기','fiber-laser-marking-machine':'파이버','co2-laser-marking-machine':'CO₂',
        'uv-laser-marking-machine':'UV','laser-marking-service':'임가공','3d-laser-marking':'곡면 마킹',
        'qr-datamatrix-laser-marking':'QR·데이터매트릭스','laser-marking-automation':'자동화',
        'sic-laser-marking':'SiC','fly-laser-marking':'플라잉','video-vision-inspection':'영상 · 비전 검사',
        'video-fly-character':'영상 · 문자','video-fly-data-matrix':'영상 · 데이터매트릭스',
        'case-automotive-dpm-grade-b':'자동차 DPM','case-vision-position-inspection':'비전 검사',
        'case-glass-laser-marking':'유리 사례','case-plastic-cap-qr-laser-marking':'플라스틱 사례','why-kookyhon-laser':'회사 안내',infinitemarker4:'InfiniteMarker4'
    };
    const keywords = new Map(Object.entries({
        engraving:'레이저 각인 업체',service:'레이저 마킹 임가공',fiber:'파이버 레이저 마킹기',
        uv:'UV 레이저 마킹기',co2:'CO2 레이저 마킹기',matrix:'데이터매트릭스 레이저 마킹',
        dpm:'자동차 부품 DPM 마킹',vision:'비전 위치 보정 레이저 마킹',automation:'레이저 마킹 검사 자동화',
        curved:'3D 곡면 레이저 마킹기',fly:'플라잉 레이저 마킹기',sic:'SiC 웨이퍼 레이저 마킹',
        prisa:'PRISA',prisa_e:'PRISA-E',bpd:'BPD',prisa_3d:'PRISA-3D',prisa_uv:'PRISA-UV',prisa_c:'PRISA-C'
    }));
    function attribution(message) {
        const m = message?.split('\n',1)[0].match(/^\[공개항목\].*;entry=([a-z0-9-]+);term=([a-z0-9_]+);source=([a-z_]+)$/);
        return {page:Object.hasOwn(pages,m?.[1]) ? pages[m[1]] : '기록 없음',
            term:keywords.get(m?.[2]) || '미지정', channel:source(m?.[3])};
    }
    async function breakdown(start,end,token,box,row,total) {
        const byTerm = new Map(), byPage = new Map();
        const until = new Date(Date.parse(end+'T00:00:00+09:00')+86400000).toISOString();
        let count = 0, cursor = 0;
        for (;;) {
            const {data,error} = await supabaseClient.from('inquiries')
                .select('id,message,inquiry_sales(stage,quoted)').gte('created_at',start+'T00:00:00+09:00')
                .lt('created_at',until).gt('id',cursor).order('id').limit(200);
            if (token!==request) return;
            if (error) throw error;
            for (const item of data) {
                const deal = Array.isArray(item.inquiry_sales) ? item.inquiry_sales[0] : item.inquiry_sales;
                if (deal?.stage==='excluded') continue;
                count++;
                const {term,page,channel}=attribution(item.message);
                for (const [map,label] of [[byTerm,term==='미지정' ? term : channel+' · '+term],[byPage,page]]) {
                    const stats=map.get(label) || {leads:0,quotes:0,purchases:0,quoted_wins:0};
                    stats.leads++;
                    if (deal?.quoted) stats.quotes++;
                    if (deal?.stage==='won') {
                        stats.purchases++;
                        if (deal.quoted) stats.quoted_wins++;
                    }
                    map.set(label,stats);
                }
            }
            if (data.length<200) break;
            cursor=data[data.length-1].id;
        }
        if (token!==request) return;
        if (count!==total.leads) throw new Error('Refresh required');
        const table = (name,map)=>`<div class="overflow-x-auto"><table class="w-full text-right my-4" style="min-width:780px">
            <thead><tr><th class="text-left">${name}</th><th>문의</th><th>견적 발송</th><th>구매</th><th>문의 → 견적</th><th>문의 → 구매</th><th>견적 → 구매</th></tr></thead>
            <tbody>${[...map].sort((a,b)=>b[1].leads-a[1].leads).map(([k,v])=>row(k,v)).join('')}</tbody></table></div>`;
        box.innerHTML=`<h3 class="text-xl font-bold mt-6">키워드·첫 방문 페이지별 전환</h3>
            <p class="text-sm text-slate-600 mt-2">광고·링크에 지정한 키워드만 표시합니다. 자연검색어와 이전 문의는 미지정으로 집계합니다. 첫 방문 페이지는 현재 탭의 유입 기준입니다.</p>
            ${count ? table('유입 경로 · 지정 키워드',byTerm)+table('첫 방문 페이지',byPage) : '<p>선택한 기간에 집계 대상 문의가 없습니다.</p>'}
            <details><summary class="cursor-pointer">광고 링크에 사용할 키워드 코드</summary><p>예시　https://www.kooky.co.kr/laser-marking-service.html?utm_source=naver&amp;utm_medium=cpc&amp;utm_term=engraving</p>
            <p class="text-sm">${[...keywords].map(([k,v])=>v+' ('+k+')').join(' · ')}</p></details>`;
    }


    let request = 0;
    async function report(start,end) {
        const token = ++request;
        const box = document.getElementById('salesReport');
        box.textContent = '전환 통계 조회 중…';
        const {data,error} = await supabaseClient.rpc('sales_summary',{p_start:start,p_end:end});
        if (token!==request) return;
        if (error) {box.textContent = warning;return;}
        const rate = (n,d)=>d ? (100*n/d).toFixed(1)+'%' : '—';
        const total = {};
        for (const key of ['leads','quotes','purchases','quoted_wins'])
            total[key] = data.reduce((sum,row)=>sum+Number(row[key]),0);
        const row = (label,r)=>`<tr class="border-t"><th class="py-3 text-left">${label}</th>
            <td>${Number(r.leads)}</td><td>${Number(r.quotes)}</td><td>${Number(r.purchases)}</td>
            <td>${rate(r.quotes,r.leads)}</td><td>${rate(r.purchases,r.leads)}</td>
            <td>${rate(r.quoted_wins,r.quotes)}</td></tr>`;
        const ai = data.filter(r=>Object.hasOwn(aiChannels,r.channel));
        const sumAI = field => ai.reduce((sum,r)=>sum+Number(r[field]),0);
        box.innerHTML = `<h3 class="text-xl font-bold mb-2">견적 및 구매 전환</h3>
            <p class="text-sm text-slate-600">선택 기간에 접수된 문의의 현재 영업 결과입니다. ‘통계 제외’는 집계하지 않습니다.</p>
            <div class="overflow-x-auto"><table class="w-full text-right my-4" style="min-width:700px">
            <thead><tr><th class="text-left">유입 경로</th><th>문의</th><th>견적 발송</th><th>구매</th><th>문의 → 견적</th><th>문의 → 구매</th><th>견적 → 구매</th></tr></thead>
            <tbody>${row('전체',total)}${data.sort((a,b)=>b.leads-a.leads).map(r=>row(source(r.channel),r)).join('')}</tbody></table></div>
            <h4 class="font-bold mt-5">AI 서비스에서 유입된 문의</h4>
            <p>문의 ${sumAI('leads')}건 · 견적 발송 ${sumAI('quotes')}건 · 구매 ${sumAI('purchases')}건</p>
            <p class="text-sm text-slate-500">위 표에 포함된 수치입니다. AI 서비스의 출처 도메인이나 지정 링크로 확인된 문의만 집계합니다. 출처 없는 방문과 일반 검색 결과에 포함된 AI 답변은 구분할 수 없습니다.</p>
            <p class="text-sm text-slate-500">견적 → 구매는 발송 이력이 있는 건만 계산합니다. 영업 단계가 미입력된 기존 문의도 문의 수에 포함됩니다.</p>`;
        const more = document.createElement('div');
        more.style.overflowWrap='anywhere';
        box.append(more);
        more.textContent='키워드별 통계 조회 중…';
        try {await breakdown(start,end,token,more,row,total);}
        catch {more.textContent='상세 전환 통계를 불러오지 못했습니다. 다시 조회해 주세요.';}
    }
    const filter = document.querySelector('#salesFilter select');
    if (filter) filter.insertAdjacentHTML('beforeend',options);
    return {list,detail,report};
})();
