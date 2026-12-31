(() => {
    const cases = document.getElementById('cases');
    const photos = [...document.querySelectorAll(cases ? '#cases img' : 'main img')];
    if (!photos.length) return;

    const viewer = document.createElement('dialog');
    viewer.id = 'case-viewer';
    viewer.setAttribute('aria-label', '적용사례 사진 확대');
    viewer.innerHTML = `
        <div class="cv-tools">
            <span aria-live="polite"></span>
            <button type="button" data-zoom>2배 확대</button>
            <button type="button" data-close autofocus aria-label="닫기">×</button>
        </div>
        <div class="cv-frame"><img alt=""></div>
        <div class="cv-controls">
            <button type="button" data-prev aria-label="이전 사진">←</button>
            <p aria-live="polite"></p>
            <button type="button" data-next aria-label="다음 사진">→</button>
        </div>`;
    document.body.append(viewer);
    const frame = viewer.querySelector('.cv-frame');
    const preview = frame.querySelector('img');
    const zoom = viewer.querySelector('[data-zoom]');
    let gallery = [];
    let current = 0;
    let opener;

    function setZoom(enlarged) {
        frame.classList.toggle('cv-large', enlarged);
        zoom.textContent = enlarged ? '화면 맞춤' : '2배 확대';
        frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;
        frame.scrollTop = (frame.scrollHeight - frame.clientHeight) / 2;
    }

    function show(index) {
        current = (index + gallery.length) % gallery.length;
        const photo = gallery[current];
        preview.src = photo.currentSrc || photo.src;
        preview.alt = photo.alt;
        viewer.querySelector('p').textContent = photo.alt;
        viewer.querySelector('span').textContent = (current + 1) + ' / ' + gallery.length;
        setZoom(false);
    }

    function open(photo) {
        opener = photo;
        gallery = photos.filter(item => item.getClientRects().length);
        viewer.querySelector('[data-prev]').hidden = gallery.length < 2;
        viewer.querySelector('[data-next]').hidden = gallery.length < 2;
        viewer.showModal();
        show(gallery.indexOf(photo));
    }

    for (const photo of photos) {
        photo.classList.add('case-zoomable');
        photo.tabIndex = 0;
        photo.setAttribute('role', 'button');
        photo.setAttribute('aria-haspopup', 'dialog');
        photo.setAttribute('aria-label', photo.alt + ' 확대 보기');
        photo.addEventListener('click', () => open(photo));
        photo.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                open(photo);
            }
        });
    }

    viewer.querySelector('[data-close]').onclick = () => viewer.close();
    viewer.querySelector('[data-prev]').onclick = () => show(current - 1);
    viewer.querySelector('[data-next]').onclick = () => show(current + 1);
    zoom.onclick = preview.onclick = () => setZoom(!frame.classList.contains('cv-large'));
    viewer.addEventListener('keydown', event => {
        if (event.key === 'ArrowLeft') show(current - 1);
        if (event.key === 'ArrowRight') show(current + 1);
    });
    viewer.addEventListener('click', event => {
        if (event.target === viewer) viewer.close();
    });
    viewer.addEventListener('close', () => {
        preview.removeAttribute('src');
        opener.focus({preventScroll: true});
    });
})();
