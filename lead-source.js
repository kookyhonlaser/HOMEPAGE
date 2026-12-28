// Keep only a coarse channel for this tab. Never persist referrer URLs, queries or click IDs.
(() => {
    const params = new URLSearchParams(location.search);
    const campaign = (params.get('utm_source') || '').toLowerCase();
    const paid = /^(cpc|ppc|paid|paid_search|paidsearch|display)$/i.test(params.get('utm_medium'));
    const engines = ['naver','google','daum','bing'];
    let channel = '';
    if (params.has('gclid') || params.has('gbraid') || params.has('wbraid')) channel = 'google_ad';
    else if (params.has('n_media') || params.has('n_ad')) channel = 'naver_ad';
    else if (paid) channel = ['google','naver'].includes(campaign) ? campaign+'_ad' : 'paid';
    else if (engines.includes(campaign)) channel = campaign;
    else if (campaign) channel = 'external';
    else if (document.referrer) {
        const host = new URL(document.referrer).hostname;
        if (host !== location.hostname && !/(^|\.)kooky\.co\.kr$/.test(host)) {
            channel = host.match(/(?:^|\.)(naver|google|bing)\.(?:com|co\.kr)$/)?.[1]
                || (/(^|\.)daum\.net$/.test(host) ? 'daum' : 'external');
        }
    }
    try {
        if (!channel) channel = sessionStorage.getItem('kh-channel') || 'direct';
        sessionStorage.setItem('kh-channel',channel);
    } catch { /* Browsing and submitting still work without storage. */ }
    window.khChannel = [...engines,'direct','external','google_ad','naver_ad','paid'].includes(channel)
        ? channel : 'direct';
})();
