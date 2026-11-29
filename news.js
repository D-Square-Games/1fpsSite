// ===== News: renders the list page and the homepage strip from news/posts.json =====
(function () {
    const TAGS = { Announcement: '#facc15', Devlog: '#22d3ee', Update: '#34d399', Event: '#fb7185' };
    const colorOf = (t) => TAGS[t] || '#facc15';
    const listHost = document.querySelector('[data-news-list]');
    const stripHost = document.querySelector('[data-news-strip]');
    if (!listHost && !stripHost) return;

    const fmt = (iso) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    const el = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    };
    const sortPosts = (a) => a.slice().sort((x, y) => (y.pinned ? 1 : 0) - (x.pinned ? 1 : 0) || new Date(y.date) - new Date(x.date));

    function cover(p, wrapCls) {
        const wrap = el('div', wrapCls);
        if (p.cover) {
            const img = el('img');
            img.src = p.cover;
            img.alt = '';
            img.loading = 'lazy';
            img.decoding = 'async';
            wrap.appendChild(img);
        } else {
            wrap.appendChild(el('div', 'cover-ph', p.tag || 'News'));
        }
        return wrap;
    }
    function meta(p) {
        const m = el('div', 'n-meta');
        m.appendChild(el('span', 'tag-chip', p.tag || 'News'));
        m.appendChild(el('span', '', fmt(p.date)));
        if (p.pinned) m.appendChild(el('span', 'n-pin', '📌 Pinned'));
        return m;
    }
    const link = (p, cls) => {
        const a = el('a', cls);
        a.href = 'news/' + encodeURIComponent(p.id) + '.html';
        a.style.setProperty('--c', colorOf(p.tag));
        return a;
    };

    function featured(p) {
        const a = link(p, 'news-feature');
        a.appendChild(cover(p, 'nf-cover'));
        const b = el('div', 'nf-body');
        b.append(meta(p), el('h2', '', p.title), el('p', '', p.summary || ''), el('span', 'n-more', 'Read more →'));
        a.appendChild(b);
        return a;
    }
    function row(p) {
        const a = link(p, 'news-row');
        a.appendChild(cover(p, 'nr-cover'));
        const b = el('div', 'nr-body');
        b.append(meta(p), el('h3', '', p.title), el('p', '', p.summary || ''), el('span', 'n-more', 'Read more →'));
        a.appendChild(b);
        return a;
    }
    function card(p) {
        const a = link(p, 'news-card');
        a.appendChild(cover(p, 'nc-cover'));
        const b = el('div', 'nc-body');
        b.append(meta(p), el('h3', '', p.title), el('p', '', p.summary || ''));
        a.appendChild(b);
        return a;
    }

    fetch('news/posts.json', { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : { posts: [] }))
        .catch(() => ({ posts: [] }))
        .then((data) => {
            const posts = sortPosts(data.posts || []);

            if (stripHost) {
                if (!posts.length) return; // nothing to show: the whole section stays hidden
                posts.slice(0, 3).forEach((p) => stripHost.appendChild(card(p)));
                const sec = stripHost.closest('section');
                if (sec) sec.hidden = false;
            }

            if (listHost) {
                const filters = document.querySelector('[data-news-filters]');
                let active = 'All';
                const draw = () => {
                    listHost.replaceChildren();
                    const shown = posts.filter((p) => active === 'All' || p.tag === active);
                    if (!shown.length) {
                        const e = el('div', 'news-empty');
                        e.append(el('b', '', posts.length ? 'Nothing here yet' : 'No news yet'),
                            el('span', '', posts.length ? 'Try another filter.' : 'Announcements, updates and devlogs will show up here. Follow us to catch the first one.'));
                        listHost.appendChild(e);
                        return;
                    }
                    shown.forEach((p, i) => listHost.appendChild(i === 0 ? featured(p) : row(p)));
                };
                if (filters) {
                    const tags = ['All'].concat(Object.keys(TAGS).filter((t) => posts.some((p) => p.tag === t)));
                    if (posts.length && tags.length > 2) {
                        tags.forEach((t) => {
                            const b = el('button', 'filter-chip' + (t === 'All' ? ' on' : ''), t);
                            b.type = 'button';
                            if (t !== 'All') b.style.setProperty('--c', colorOf(t));
                            b.addEventListener('click', () => {
                                active = t;
                                filters.querySelectorAll('.filter-chip').forEach((x) => x.classList.toggle('on', x === b));
                                draw();
                            });
                            filters.appendChild(b);
                        });
                    }
                }
                draw();
            }
        });
})();
