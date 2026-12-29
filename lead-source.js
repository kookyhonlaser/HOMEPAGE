// Keep only approved labels for this tab. Never persist referrer URLs, queries or click IDs.
(() => {
    const params = new URLSearchParams(location.search);
    const campaign = (params.get('utm_source') || '').toLowerCase();
    const paid = /^(cpc|ppc|paid|paid_search|paidsearch|display)$/i.test(params.get('utm_medium'));
    const engines = ['naver','google','daum','bing'];
    const aiHosts = {
        'chatgpt.com':'chatgpt', 'chat.openai.com':'chatgpt', 'perplexity.ai':'perplexity',
        'copilot.microsoft.com':'copilot', 'gemini.google.com':'gemini', 'claude.ai':'claude'
    };
    const aiChannels = Object.values(aiHosts);
    const aiSource = value => aiChannels.includes(value) ? value :
        aiHosts[Object.keys(aiHosts).find(host => value === host || value.endsWith('.'+host))];
    let channel = '';
    if (params.has('gclid') || params.has('gbraid') || params.has('wbraid')) channel = 'google_ad';
    else if (params.has('n_media') || params.has('n_ad')) channel = 'naver_ad';
    else if (paid) channel = ['google','naver'].includes(campaign) ? campaign+'_ad' : 'paid';
    else if (engines.includes(campaign)) channel = campaign;
    else if (aiSource(campaign)) channel = aiSource(campaign);
    else if (campaign) channel = 'external';
    else if (document.referrer) {
        const host = new URL(document.referrer).hostname;
        if (host !== location.hostname && !/(^|\.)kooky\.co\.kr$/.test(host)) {
            channel = aiSource(host) || host.match(/(?:^|\.)(naver|google|bing)\.(?:com|co\.kr)$/)?.[1]
                || (/(^|\.)daum\.net$/.test(host) ? 'daum' : 'external');
        }
    }
    window.khAIEntry = aiChannels.includes(channel) ? channel : null;
    // Store only approved campaign labels and known public entry pages.
    const landingPages = new Set(['home','infinitemarker4','prisa','prisa-e','prisa-3d','prisa-uv','prisa-c','uv-stand','bpd',
        'laser-marking-machine','co2-laser-marking-machine','fiber-laser-marking-machine','uv-laser-marking-machine',
        '3d-laser-marking','laser-marking-service','qr-datamatrix-laser-marking','laser-marking-automation',
        'sic-laser-marking','fly-laser-marking','video-vision-inspection','video-fly-character','video-fly-data-matrix',
        'case-automotive-dpm-grade-b','case-vision-position-inspection','case-glass-laser-marking',
        'case-plastic-cap-qr-laser-marking','why-kookyhon-laser']);
    const terms = new Map(Object.entries({
        engraving:'레이저 각인 업체',service:'레이저 마킹 임가공',fiber:'파이버 레이저 마킹기',
        uv:'UV 레이저 마킹기',co2:'CO2 레이저 마킹기',matrix:'데이터매트릭스 레이저 마킹',
        dpm:'자동차 부품 DPM 마킹',vision:'비전 위치 보정 레이저 마킹',automation:'레이저 마킹 검사 자동화',
        curved:'3D 곡면 레이저 마킹기',fly:'플라잉 레이저 마킹기',sic:'SiC 웨이퍼 레이저 마킹',
        prisa:'PRISA',prisa_e:'PRISA-E',bpd:'BPD',prisa_3d:'PRISA-3D',prisa_uv:'PRISA-UV',prisa_c:'PRISA-C'
    }));
    const canonical = s => s.toLowerCase().replace(/\s/g,'');
    const tag = canonical(params.get('utm_term') || params.get('n_keyword') || '');
    const matched = [...terms].find(([code,label])=>tag===code || tag===canonical(label));
    const path = location.pathname.split('/').pop().replace(/\.html$/,'');
    const entry = !path || path==='index' ? 'home' : path;
    const fresh = !!channel || !!tag;
    let landing = landingPages.has(entry) ? entry : 'unknown';
    let term = matched?.[0] || 'unknown';
    try {
        if (!fresh) {
            const stored = sessionStorage.getItem('kh-entry');
            if (landingPages.has(stored)) landing = stored;
            const previous = sessionStorage.getItem('kh-term');
            if (terms.has(previous)) term = previous;
        }
        sessionStorage.setItem('kh-entry',landing);
        sessionStorage.setItem('kh-term',term);
    } catch { /* Optional attribution only. */ }
    window.khAttribution = ';entry='+landing+';term='+term;


    try {
        if (!channel) channel = sessionStorage.getItem('kh-channel') || 'direct';
        sessionStorage.setItem('kh-channel',channel);
    } catch { /* Browsing and submitting still work without storage. */ }
    window.khChannel = [...engines,...aiChannels,'direct','external','google_ad','naver_ad','paid'].includes(channel)
        ? channel : 'direct';
})();
