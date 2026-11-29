// ----- LIGHTBOX (game page screenshots) -----
// Safe on any page: only binds when the lightbox markup exists.
(function () {
    const lightbox = document.getElementById('lightbox');
    if (!lightbox) return;

    const lightboxImg = document.getElementById('lightboxImg');
    const closeBtn = document.getElementById('lightboxClose');

    function open(src, alt) {
        lightboxImg.src = src;
        lightboxImg.alt = alt || 'Screenshot';
        lightbox.classList.add('open');
        document.body.style.overflow = 'hidden';
    }

    function close() {
        lightbox.classList.remove('open');
        document.body.style.overflow = '';
        lightboxImg.src = '';
    }

    document.querySelectorAll('.shot-frame img').forEach((img) => {
        img.addEventListener('click', () => open(img.src, img.alt));
    });

    closeBtn.addEventListener('click', close);
    lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox) close();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && lightbox.classList.contains('open')) close();
    });
})();


// ----- SCROLL REVEAL + HEADER SHADOW -----
(function () {
    const header = document.querySelector('.site-header');
    const onScroll = () => {
        if (!header) return;
        const away = window.scrollY > 8;
        header.classList.toggle('scrolled', away);
        header.classList.toggle('at-top', !away);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    const items = document.querySelectorAll('.reveal');
    if (!items.length) return;
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        items.forEach((el) => el.classList.add('in'));
        return;
    }
    document.documentElement.classList.add('js-reveal');
    const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
            if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    items.forEach((el, i) => {
        el.style.transitionDelay = (i % 4) * 70 + 'ms';
        io.observe(el);
    });
})();
