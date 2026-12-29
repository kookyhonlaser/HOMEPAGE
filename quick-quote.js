(() => {
    const dialog = document.getElementById('quickQuote');
    const form = dialog.querySelector('form');
    const fields = form.elements;
    const result = dialog.querySelector('.q-result');
    const status = dialog.querySelector('[role=status]');
    const error = dialog.querySelector('[role=alert]');
    const retry = dialog.querySelector('.q-retry');
    const submit = form.querySelector('button[type=submit]');
    const close = dialog.querySelector('.q-close');
    const model = dialog.querySelector('.q-model');
    let started, pending, busy = false;

    function lock(value) {
        busy = value;
        dialog.querySelector('.q-finish').disabled = close.disabled = retry.disabled = submit.disabled = value;
        form.querySelector('fieldset').disabled = value;
    }

    function open(modelName) {
        if (dialog.open) return;
        started = Date.now();
        model.textContent = modelName;
        error.textContent = status.textContent = '';
        form.hidden = false;
        result.hidden = retry.hidden = true;
        dialog.showModal();
        fields.reply.focus({preventScroll:true});
    }

    document.querySelectorAll('[data-quote]').forEach(button => {
        button.addEventListener('click', () => open(button.dataset.quote));
    });
    const requested = new URLSearchParams(location.search).get('quote');
    const routes = new Map([
        ['prisa','PRISA'], ['prisa_e','PRISA-E'], ['bpd','BPD'], ['uv_value','UV 스탠드형'],
        ['prisa3d','PRISA-3D'], ['uv','PRISA-UV'], ['fiber','파이버 레이저 마킹기'], ['co2','PRISA-C'],
        ['laser','레이저 마킹기'], ['automation','레이저 마킹 자동화'],
        ['code','QR · Data Matrix 마킹'], ['sic','SiC 마킹']
    ]);
    if (routes.has(requested)) {
        open(routes.get(requested));
        const url = new URL(location.href);
        url.searchParams.delete('quote');
        history.replaceState(history.state, '', url);
    }
    dialog.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
    dialog.addEventListener('close', () => {
        form.reset();
        form.querySelector('details').open = false;
        pending = null;
    });
    close.onclick = dialog.querySelector('.q-finish').onclick = () => dialog.close();

    async function sendFile() {
        lock(true);
        status.textContent = '첨부 파일을 저장하고 있습니다.';
        try {
            await uploadInquiryAttachment(pending.file, pending.code, pending.secret);
            status.textContent = '첨부 파일이 저장되었습니다.';
            pending = null;
            retry.hidden = true;
        } catch {
            status.textContent = '견적 요청은 접수됐지만 첨부 파일은 저장되지 않았습니다. 창을 닫기 전에 다시 시도해 주세요.';
            retry.hidden = false;
        } finally { lock(false); }
    }
    retry.onclick = sendFile;
    form.onsubmit = async e => {
        e.preventDefault();
        if (busy || form.hidden) return;
        error.textContent = '';
        const contact = fields.reply.value.trim();
        const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
        const phone = /^\+?[\d ()-]+$/.test(contact) && /^\d{8,15}$/.test(contact.replace(/\D/g,''));
        if (!phone && !email) {
            error.textContent = '회신받을 전화번호 또는 이메일 주소를 확인해 주세요.';
            fields.reply.focus();
            return;
        }
        if (fields.website.value || Date.now() - started < 3000) {
            error.textContent = '잠시 후 다시 요청해 주세요.';
            return;
        }
        const file = fields.drawing.files[0];
        const invalid = validateInquiryAttachment(file);
        if (invalid) { error.textContent = invalid; return; }
        const secret = crypto.randomUUID();
        const message = [
            '[공개항목] 상담유형=private;닉네임=private;업체명=private;성함=private' + (window.khAttribution || '') + ';source=' + (window.khChannel || 'unknown'),
            '[상담 유형] 레이저 장비 견적 문의',
            '[개인정보 수집·이용 동의] 동의',
            '[간편 견적] ' + model.textContent + ' 가격·납기 문의',
            '마킹 소재: ' + fields.material.value,
            '회신 방법: ' + (email ? '이메일' : '전화'),
            fields.memo.value.trim()
        ].join('\n');
        const payload = {
            p_nickname:'간편 견적', p_company:fields.company.value.trim() || '업체명 미입력',
            p_name:'간편 견적 · ' + model.textContent, p_phone:phone ? contact : '이메일 회신',
            p_email:email ? contact : '', p_visibility:'private', p_customer_password:secret, p_message:message
        };
        lock(true);
        submit.textContent = '접수 중…';
        try {
            const response = await supabaseClient.rpc('submit_inquiry', payload);
            if (response.error) {
                error.textContent = response.error.message.includes('15분') ? '문의 접수가 잠시 제한되었습니다. 15분 후 다시 시도해 주세요.' : '접수에 실패했습니다. 031-355-3164로 문의해 주세요.';
                return;
            }
            const code = (Array.isArray(response.data) ? response.data[0] : response.data)?.public_code;
            if (!code) throw new Error();
            form.hidden = true;
            result.hidden = false;
            dialog.querySelector('.q-code').textContent = '접수번호 ' + code;
            dialog.scrollTop = 0;
            if (file) {
                pending = {file, code, secret};
                await sendFile();
            }
        } catch {
            error.textContent = '접수 결과를 확인할 수 없습니다. 중복 접수 전 031-355-3164로 확인해 주세요.';
        } finally {
            lock(false);
            submit.textContent = '예상 가격 및 납기 요청하기';
        }
    };
})();
