const Sales = (() => {
    'use strict';
    const stages = {new:'신규',contact:'상담 중',sample:'샘플 검토',quoted:'견적 발송',won:'구매 완료',lost:'계약 불발',excluded:'통계 제외'};
    const channels = {direct:'직접·출처 없음',naver:'네이버',google:'구글',daum:'다음',bing:'빙',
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
            <p class="my-3 text-sm text-slate-600">관리자 전용 · 고객에게 표시되지 않습니다. 유입 경로 · ${source(channel)}</p>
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
        box.innerHTML = `<h3 class="text-xl font-bold mb-2">견적 및 구매 전환</h3>
            <p class="text-sm text-slate-600">선택 기간에 접수된 문의의 현재 영업 결과입니다. ‘통계 제외’는 집계하지 않습니다.</p>
            <div class="overflow-x-auto"><table class="w-full text-right my-4" style="min-width:700px">
            <thead><tr><th class="text-left">유입 경로</th><th>문의</th><th>견적 발송</th><th>구매</th><th>문의 → 견적</th><th>문의 → 구매</th><th>견적 → 구매</th></tr></thead>
            <tbody>${row('전체',total)}${data.sort((a,b)=>b.leads-a.leads).map(r=>row(source(r.channel),r)).join('')}</tbody></table></div>
            <p class="text-sm text-slate-500">견적 → 구매는 발송 이력이 있는 건만 계산합니다. 영업 단계가 미입력된 기존 문의도 문의 수에 포함됩니다.</p>`;
    }
    const filter = document.querySelector('#salesFilter select');
    if (filter) filter.insertAdjacentHTML('beforeend',options);
    return {list,detail,report};
})();
