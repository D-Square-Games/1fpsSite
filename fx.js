// ===== Trailer backgrounds, hover previews, card tilt =====
// Progressive enhancement: the site works fully without any of this.
(function () {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saveData = navigator.connection && navigator.connection.saveData;
    const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const bigScreen = matchMedia('(min-width: 760px)').matches;

    const GAMES = {
        'ZiWMfXYbk38': { name: 'NEPA Wahala', href: 'nepa-wahala.html' },
        '28WbuoMh-0k': { name: 'Dome 3.0', href: 'dome.html' },
        'Bq3saqY6ze4': { name: 'Fast Food Wars', href: 'fast-food-wars.html' },
        'yVCKELmYBIY': { name: 'Black Ballz', href: 'black-ballz.html' }
    };

    // ---- tiny loader for the YouTube IFrame API ----
    let apiPromise = null;
    function loadYT() {
        if (apiPromise) return apiPromise;
        apiPromise = new Promise((resolve) => {
            if (window.YT && window.YT.Player) return resolve(window.YT);
            const prev = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(window.YT); };
            const s = document.createElement('script');
            s.src = 'https://www.youtube.com/iframe_api';
            s.async = true;
            document.head.appendChild(s);
        });
        return apiPromise;
    }

    const PLAYER_VARS = {
        autoplay: 1, mute: 1, controls: 0, modestbranding: 1, playsinline: 1, rel: 0,
        disablekb: 1, fs: 0, iv_load_policy: 3, showinfo: 0
    };

    // 1) Full-bleed trailer behind the hero / page header.
    //    Several ids -> random one first, then a different random one each time one ends.
    //    One id -> loops.
    document.querySelectorAll('[data-bg-trailers]').forEach((host) => {
        if (reduced || saveData || !bigScreen) return;
        const ids = host.dataset.bgTrailers.split(',').map((s) => s.trim()).filter(Boolean);
        if (!ids.length) return;

        const layer = document.createElement('div');
        layer.className = 'bg-video';
        layer.setAttribute('aria-hidden', 'true');
        const mount = document.createElement('div');
        layer.appendChild(mount);
        host.prepend(layer);

        const label = host.querySelector('[data-now-playing]');
        const soundBtn = host.querySelector('[data-sound]');
        let current = null;
        const pick = () => {
            const pool = ids.length > 1 ? ids.filter((i) => i !== current) : ids;
            return pool[Math.floor(Math.random() * pool.length)];
        };
        const setLabel = (id) => {
            if (!label || !GAMES[id]) return;
            label.href = GAMES[id].href;
            label.querySelector('[data-now-name]').textContent = GAMES[id].name;
            label.hidden = false;
        };

        loadYT().then((YT) => {
            current = pick();
            let player;
            const next = () => {
                layer.classList.remove('playing');
                current = pick();
                setTimeout(() => { player.loadVideoById(current); setLabel(current); }, 450);
            };
            player = new YT.Player(mount, {
                videoId: current,
                playerVars: PLAYER_VARS,
                events: {
                    onReady: (e) => { e.target.mute(); e.target.playVideo(); setLabel(current); },
                    onStateChange: (e) => {
                        if (e.data === YT.PlayerState.PLAYING) {
                            // wait a beat so YouTube's title strip is gone before we reveal it
                            setTimeout(() => layer.classList.add('playing'), 900);
                        } else if (e.data === YT.PlayerState.ENDED) {
                            if (ids.length > 1) next(); else { e.target.seekTo(0); e.target.playVideo(); }
                        }
                    },
                    onError: () => { if (ids.length > 1) next(); }
                }
            });
            if (soundBtn) {
                soundBtn.hidden = false;
                soundBtn.addEventListener('click', () => {
                    const muted = player.isMuted();
                    if (muted) { player.unMute(); player.setVolume(60); } else { player.mute(); }
                    soundBtn.classList.toggle('on', muted);
                    soundBtn.setAttribute('aria-pressed', String(muted));
                    soundBtn.querySelector('[data-sound-text]').textContent = muted ? 'Sound on' : 'Sound off';
                });
            }
        });
    });

    // 2) Homepage cards: hover to preview the trailer inside the art
    function cardEmbed(id) {
        const q = new URLSearchParams({
            autoplay: '1', mute: '1', controls: '0', loop: '1', playlist: id, modestbranding: '1',
            playsinline: '1', rel: '0', disablekb: '1', fs: '0', iv_load_policy: '3'
        });
        const f = document.createElement('iframe');
        f.src = 'https://www.youtube.com/embed/' + id + '?' + q.toString();
        f.title = '';
        f.setAttribute('aria-hidden', 'true');
        f.tabIndex = -1;
        f.allow = 'autoplay; encrypted-media';
        return f;
    }
    document.querySelectorAll('.game-card[data-trailer]').forEach((card) => {
        if (!canHover || reduced || saveData) return;
        const art = card.querySelector('.game-art');
        let timer = null;
        let layer = null;
        const start = () => {
            timer = setTimeout(() => {
                layer = document.createElement('div');
                layer.className = 'card-video';
                const frame = cardEmbed(card.dataset.trailer);
                layer.appendChild(frame);
                art.appendChild(layer);
                const l = layer;
                frame.addEventListener('load', () => setTimeout(() => l.classList.add('playing'), 2200));
            }, 280);
        };
        const stop = () => {
            clearTimeout(timer);
            if (layer) { layer.remove(); layer = null; }
        };
        card.addEventListener('mouseenter', start);
        card.addEventListener('mouseleave', stop);
        card.addEventListener('focusin', start);
        card.addEventListener('focusout', stop);
    });

    // 4) Trailer cards open a video modal
    const modal = document.getElementById('videoModal');
    if (modal) {
        const frameBox = modal.querySelector('.vm-frame');
        const openVideo = (id, portrait) => {
            frameBox.classList.toggle('portrait', !!portrait);
            const f = document.createElement('iframe');
            f.src = 'https://www.youtube.com/embed/' + id + '?autoplay=1&rel=0&modestbranding=1&playsinline=1';
            f.title = 'Trailer';
            f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
            f.allowFullscreen = true;
            frameBox.replaceChildren(f);
            modal.hidden = false;
            document.body.style.overflow = 'hidden';
        };
        const closeVideo = () => {
            modal.hidden = true;
            frameBox.replaceChildren();
            document.body.style.overflow = '';
        };
        // delegated, so cards added later (devlogs) work too
        document.addEventListener('click', (e) => {
            const b = e.target.closest('[data-yt]');
            if (b) openVideo(b.dataset.yt, b.dataset.short === '1');
        });
        modal.querySelector('.vm-close').addEventListener('click', closeVideo);
        modal.addEventListener('click', (e) => { if (e.target === modal) closeVideo(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeVideo(); });
    }

    // 5) Live Discord count (silently skipped if the request is blocked)
    const dc = document.querySelector('[data-discord-count]');
    if (dc) {
        fetch('https://discord.com/api/v9/invites/WssYAMDsBj?with_counts=true')
            .then((r) => (r.ok ? r.json() : Promise.reject()))
            .then((d) => {
                const n = d.approximate_presence_count;
                if (n) { dc.textContent = n.toLocaleString() + ' online right now'; dc.hidden = false; }
            })
            .catch(() => {});
    }

    // 7) Latest devlogs: rendered from devlogs.json (edit that file to add or reorder)
    const devHost = document.querySelector('[data-devlogs]');
    if (devHost) {
        const fmt = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        fetch('devlogs.json')
            .then((r) => (r.ok ? r.json() : Promise.reject()))
            .then((d) => {
                const frag = document.createDocumentFragment();
                d.items.forEach((it) => {
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'devlog-card' + (it.short ? ' is-short' : '');
                    b.dataset.yt = it.id;
                    if (it.short) b.dataset.short = '1';
                    b.setAttribute('aria-label', 'Play: ' + it.title);
                    const thumb = document.createElement('span');
                    thumb.className = 'dl-thumb';
                    const img = document.createElement('img');
                    img.src = 'https://i.ytimg.com/vi/' + it.id + '/hqdefault.jpg';
                    img.alt = '';
                    img.loading = 'lazy';
                    img.decoding = 'async';
                    const play = document.createElement('span');
                    play.className = 'dl-play';
                    play.setAttribute('aria-hidden', 'true');
                    play.textContent = '▶';
                    const tag = document.createElement('span');
                    tag.className = 'dl-tag';
                    tag.textContent = it.short ? 'Short' : 'Video';
                    thumb.append(img, play, tag);
                    const meta = document.createElement('span');
                    meta.className = 'dl-meta';
                    const t = document.createElement('b');
                    t.textContent = it.title;
                    const dt = document.createElement('small');
                    dt.textContent = fmt(it.date);
                    meta.append(t, dt);
                    b.append(thumb, meta);
                    frag.appendChild(b);
                });
                devHost.replaceChildren(frag);
            })
            .catch(() => {});
    }

    // 8) Share button on game pages: native share sheet, or copy the link
    document.querySelectorAll('[data-share]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const url = location.href.split('#')[0];
            const label = btn.querySelector('[data-share-text]');
            try {
                if (navigator.share) { await navigator.share({ title: document.title, url }); return; }
                await navigator.clipboard.writeText(url);
                label.textContent = 'Link copied!';
                setTimeout(() => { label.textContent = 'Share'; }, 1800);
            } catch (e) { /* user cancelled */ }
        });
    });

    // 6) Cards with screenshots slowly cycle through them (a trailer on hover plays on top)
    if (!reduced && !saveData) {
        document.querySelectorAll('.game-card[data-shots]').forEach((card) => {
            const urls = card.dataset.shots.split('|').filter(Boolean);
            if (urls.length < 2) return;
            const art = card.querySelector('.game-art');
            const box = document.createElement('div');
            box.className = 'card-shots';
            const imgs = urls.map((u, i) => {
                const im = document.createElement('img');
                im.alt = '';
                im.decoding = 'async';
                im.dataset.src = u;
                box.appendChild(im);
                return im;
            });
            art.appendChild(box);
            let i = -1;
            let started = false;
            const step = () => {
                i = (i + 1) % imgs.length;
                const im = imgs[i];
                if (!im.src) im.src = im.dataset.src;
                imgs.forEach((x) => x.classList.toggle('on', x === im));
            };
            const io = new IntersectionObserver((es) => {
                if (es[0].isIntersecting && !started) { started = true; setTimeout(step, 1200); setInterval(step, 3600); }
            }, { threshold: 0.4 });
            io.observe(card);
        });
    }

    // 3) Cards tilt toward the cursor and carry a light that follows it
    if (canHover && !reduced) {
        document.querySelectorAll('.game-card').forEach((card) => {
            card.addEventListener('mousemove', (e) => {
                const r = card.getBoundingClientRect();
                const x = (e.clientX - r.left) / r.width;
                const y = (e.clientY - r.top) / r.height;
                card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
                card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
                card.style.setProperty('--rx', ((0.5 - y) * 6).toFixed(2) + 'deg');
                card.style.setProperty('--ry', ((x - 0.5) * 8).toFixed(2) + 'deg');
            });
            card.addEventListener('mouseleave', () => {
                card.style.setProperty('--rx', '0deg');
                card.style.setProperty('--ry', '0deg');
            });
        });
    }
})();
