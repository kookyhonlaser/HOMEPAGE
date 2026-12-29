(() => {
    const header = document.querySelector('header.site-header');
    const menu = header.querySelector('#siteMenu');
    const dropdown = header.querySelector('.lt-menu');
    const isMain = !!document.querySelector('main.site-main, #home.page-section');

    function closeMenu() {
        menu.open = false;
        menu.querySelector('details').open = false;
    }
    window.updateSiteHeader = section => {
        const active = section === 'contact' ? 'inquiry_board' : section;
        for (const item of header.querySelectorAll('[data-section]')) {
            if (item.dataset.section === active) item.setAttribute('aria-current', 'true');
            else item.removeAttribute('aria-current');
        }
    };
    if (isMain) {
        window.updateSiteHeader(document.querySelector('.page-section.active')?.id || 'home');
    }
    document.addEventListener('click', event => {
        const link = event.target.closest('a');
        if (menu.open && (link || !menu.contains(event.target))) closeMenu();
        if (!isMain || !link || !header.contains(link) || !window.showSection ||
            event.defaultPrevented || event.button || event.ctrlKey || event.shiftKey ||
            event.altKey || event.metaKey) return;
        const url = new URL(link.href);
        if (!url.pathname.endsWith('/index.html') || !url.searchParams.has('section')) return;
        event.preventDefault();
        window.showSection(url.searchParams.get('section'));
    });
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        if (menu.open) {
            closeMenu();
            menu.querySelector('summary').focus();
        } else if (dropdown.matches(':hover, :focus-within')) {
            dropdown.classList.add('dismissed');
            dropdown.querySelector('a').focus();
        }
    });
    dropdown.addEventListener('pointerenter', () => dropdown.classList.remove('dismissed'));
    dropdown.addEventListener('focusout', e => {
        if (!dropdown.contains(e.relatedTarget)) dropdown.classList.remove('dismissed');
    });
    matchMedia('(min-width:1200px)').addEventListener('change', event => { if (event.matches) closeMenu(); });
    window.addEventListener('pageshow', event => { if (event.persisted) closeMenu(); });
})();
