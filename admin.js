// ===== News publisher =====
// Writes posts to the GitHub repo (news/posts.json + one HTML page per post + feed.xml + sitemap.xml)
// in a single commit. GitHub Pages then redeploys the site by itself.
(function () {
    const CFG = window.SITE;
    const TAGS = { Announcement: '#facc15', Devlog: '#22d3ee', Update: '#34d399', Event: '#fb7185' };
    const $ = (s) => document.querySelector(s);

    const state = { token: '', repo: CFG.repo, branch: CFG.branch, posts: [], editing: null, pending: {}, coverPath: null };

    // ---------------------------------------------------------------- storage
    const store = {
        get(k) { try { return localStorage.getItem(k) || sessionStorage.getItem(k) || ''; } catch (e) { return ''; } },
        set(k, v, persist) {
            try { (persist ? localStorage : sessionStorage).setItem(k, v); (persist ? sessionStorage : localStorage).removeItem(k); } catch (e) { /* ignore */ }
        },
        del(k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { /* ignore */ } }
    };

    // ---------------------------------------------------------------- GitHub API
    async function api(path, opt) {
        opt = opt || {};
        const headers = Object.assign({
            Authorization: 'Bearer ' + state.token,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28'
        }, opt.body ? { 'Content-Type': 'application/json' } : {}, opt.headers || {});
        const r = await fetch('https://api.github.com' + path, Object.assign({}, opt, { headers }));
        if (!r.ok) {
            let m = '';
            try { m = (await r.json()).message; } catch (e) { /* ignore */ }
            const err = new Error('GitHub said ' + r.status + (m ? ': ' + m : ''));
            err.status = r.status;
            throw err;
        }
        return r;
    }
    const json = async (path, opt) => (await api(path, opt)).json();

    async function readRepoText(path) {
        try {
            const r = await api('/repos/' + state.repo + '/contents/' + path + '?ref=' + encodeURIComponent(state.branch),
                { headers: { Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' });
            return await r.text();
        } catch (e) {
            if (e.status === 404) return null;
            throw e;
        }
    }
    async function fetchPosts() {
        const t = await readRepoText('news/posts.json');
        if (!t) return [];
        try { return JSON.parse(t).posts || []; } catch (e) { throw new Error('news/posts.json is not valid JSON'); }
    }
    async function getTemplate() {
        const t = await readRepoText('news/post-template.html');
        if (!t) throw new Error('news/post-template.html is missing from the repo');
        return t;
    }

    async function commit(files, message) {
        const repo = state.repo, branch = state.branch;
        const ref = await json('/repos/' + repo + '/git/ref/heads/' + encodeURIComponent(branch));
        const parentSha = ref.object.sha;
        const parent = await json('/repos/' + repo + '/git/commits/' + parentSha);
        const tree = [];
        for (const f of files) {
            if (f.delete) { tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null }); continue; }
            const blob = await json('/repos/' + repo + '/git/blobs', {
                method: 'POST',
                body: JSON.stringify(f.base64 ? { content: f.base64, encoding: 'base64' } : { content: f.content, encoding: 'utf-8' })
            });
            tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
        }
        const nt = await json('/repos/' + repo + '/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: parent.tree.sha, tree }) });
        const nc = await json('/repos/' + repo + '/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: nt.sha, parents: [parentSha] }) });
        await json('/repos/' + repo + '/git/refs/heads/' + encodeURIComponent(branch), { method: 'PATCH', body: JSON.stringify({ sha: nc.sha }) });
        return nc.sha;
    }

    // ---------------------------------------------------------------- building the site files
    const longDate = (iso) => new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const clip = (t, n) => (t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t);

    function postHtml(p, tpl) {
        const url = CFG.base + 'news/' + p.id + '.html';
        const og = p.cover ? CFG.base + p.cover : CFG.base + 'og-image.jpg';
        const desc = p.summary || clip(MD.plain(p.body), 160);
        const cover = p.cover
            ? '            <figure class="post-cover"><img src="' + MD.esc(p.cover.replace(/^news\//, '')) + '" alt=""></figure>'
            : '';
        const ld = JSON.stringify({
            '@context': 'https://schema.org', '@type': 'NewsArticle', headline: p.title, datePublished: p.date,
            image: [og], mainEntityOfPage: url,
            author: { '@type': 'Organization', name: '1FPS Games' },
            publisher: { '@type': 'Organization', name: '1FPS Games', logo: { '@type': 'ImageObject', url: CFG.base + 'logo.png' } }
        }).replace(/</g, '\\u003c');
        const map = {
            TITLE: MD.esc(p.title), DESC: MD.esc(desc), URL: url, OG: og, TAG: MD.esc(p.tag), COLOR: TAGS[p.tag] || '#facc15',
            DATEISO: p.date, DATE: longDate(p.date), COVER: cover, LD: ld
        };
        let out = tpl;
        Object.keys(map).forEach((k) => { out = out.split('%%' + k + '%%').join(map[k]); });
        return out.split('%%BODY%%').join(MD.render(p.body));
    }
    function feedXml(posts) {
        const items = posts.slice(0, 30).map((p) =>
            '    <item>\n      <title>' + xml(p.title) + '</title>\n      <link>' + CFG.base + 'news/' + p.id + '.html</link>\n' +
            '      <guid isPermaLink="true">' + CFG.base + 'news/' + p.id + '.html</guid>\n' +
            '      <pubDate>' + new Date(p.date).toUTCString() + '</pubDate>\n' +
            '      <category>' + xml(p.tag) + '</category>\n' +
            '      <description>' + xml(p.summary || clip(MD.plain(p.body), 160)) + '</description>\n    </item>\n').join('');
        return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n' +
            '    <title>1FPS Games news</title>\n    <link>' + CFG.base + 'news.html</link>\n' +
            '    <atom:link href="' + CFG.base + 'feed.xml" rel="self" type="application/rss+xml" />\n' +
            '    <description>Announcements, updates and devlogs from 1FPS Games.</description>\n    <language>en</language>\n' +
            (posts.length ? '    <lastBuildDate>' + new Date(posts[0].date).toUTCString() + '</lastBuildDate>\n' : '') +
            items + '  </channel>\n</rss>\n';
    }
    function sitemapXml(posts) {
        const pages = ['', 'dome.html', 'fast-food-wars.html', 'black-ballz.html', 'nepa-wahala.html', 'news.html', 'press.html'];
        return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
            pages.map((u) => '  <url><loc>' + CFG.base + u + '</loc></url>\n').join('') +
            posts.map((p) => '  <url><loc>' + CFG.base + 'news/' + p.id + '.html</loc><lastmod>' + p.date.slice(0, 10) + '</lastmod></url>\n').join('') +
            '</urlset>\n';
    }
    function filesFor(posts, tpl) {
        const files = [
            { path: 'news/posts.json', content: JSON.stringify({ posts }, null, 2) + '\n' },
            { path: 'feed.xml', content: feedXml(posts) },
            { path: 'sitemap.xml', content: sitemapXml(posts) }
        ];
        posts.forEach((p) => files.push({ path: 'news/' + p.id + '.html', content: postHtml(p, tpl) }));
        return files;
    }

    // ---------------------------------------------------------------- UI helpers
    function status(msg, kind, html) {
        const s = $('#status');
        s.className = 'status' + (kind ? ' ' + kind : '');
        if (html) s.innerHTML = msg; else s.textContent = msg || '';
    }
    function busy(on) { $('#publish').disabled = on; $('#delete').disabled = on; }
    const fmtShort = (iso) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    const toLocalInput = (iso) => {
        const d = new Date(iso);
        const off = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - off).toISOString().slice(0, 16);
    };

    function renderPreview() {
        const box = $('#preview');
        box.innerHTML = MD.render($('#body').value, {
            img: (u) => {
                const key = 'news/' + u;
                if (state.pending[key]) return 'data:image/jpeg;base64,' + state.pending[key];
                return /^img\//.test(u) ? 'news/' + u : u;
            }
        });
        // YouTube refuses to play inside pages opened straight from a file (error 153).
        // The published post is fine, so show a thumbnail placeholder in that case.
        if (location.protocol === 'file:') {
            box.querySelectorAll('.md-embed iframe').forEach((f) => {
                const m = f.src.match(/embed\/([\w-]{11})/);
                if (!m) return;
                const a = document.createElement('a');
                a.href = 'https://youtu.be/' + m[1];
                a.target = '_blank';
                a.rel = 'noopener';
                a.className = 'md-embed yt-ph';
                a.innerHTML = '<img alt="" src="https://i.ytimg.com/vi/' + m[1] + '/hqdefault.jpg"><span>▶ Video preview plays on the live site. Open it on YouTube</span>';
                f.closest('.md-embed').replaceWith(a);
            });
        }
    }

    function renderList() {
        const ul = $('#postList');
        ul.replaceChildren();
        $('#noPosts').hidden = state.posts.length > 0;
        state.posts.forEach((p) => {
            const li = document.createElement('li');
            const b = document.createElement('button');
            b.type = 'button';
            if (p.id === state.editing) b.className = 'on';
            const t = document.createElement('b'); t.textContent = p.title;
            const s = document.createElement('small'); s.textContent = p.tag + ' · ' + fmtShort(p.date) + (p.pinned ? ' · pinned' : '');
            b.append(t, s);
            b.addEventListener('click', () => loadPost(p));
            li.appendChild(b);
            ul.appendChild(li);
        });
    }

    function setCover(src) {
        const prev = $('#coverPrev');
        prev.replaceChildren();
        if (src) { const i = document.createElement('img'); i.src = src; i.alt = ''; prev.appendChild(i); }
        else { const sp = document.createElement('span'); sp.textContent = 'No cover'; prev.appendChild(sp); }
        $('#coverClear').hidden = !src;
    }

    function resetEditor() {
        state.editing = null; state.coverPath = null; state.pending = {};
        $('#title').value = ''; $('#tag').value = 'Announcement'; $('#date').value = '';
        $('#summary').value = ''; $('#body').value = ''; $('#pinned').checked = false;
        setCover('');
        $('#delete').hidden = true;
        $('#publish').textContent = 'Publish';
        status('');
        renderPreview(); renderList();
    }
    function loadPost(p) {
        state.editing = p.id; state.coverPath = null; state.pending = {};
        $('#title').value = p.title; $('#tag').value = p.tag; $('#date').value = toLocalInput(p.date);
        $('#summary').value = p.summary || ''; $('#body').value = p.body || ''; $('#pinned').checked = !!p.pinned;
        setCover(p.cover || '');
        $('#delete').hidden = false;
        $('#publish').textContent = 'Save changes';
        status('Editing "' + p.title + '"');
        renderPreview(); renderList();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // ---------------------------------------------------------------- images
    async function toJpegBase64(file, maxW) {
        const bmp = await createImageBitmap(file);
        const r = Math.min(1, maxW / bmp.width);
        const c = document.createElement('canvas');
        c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0b0d10'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg', 0.86).split(',')[1];
    }
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

    // ---------------------------------------------------------------- editor actions
    function wrapSel(before, after, placeholder) {
        const ta = $('#body');
        const a = ta.selectionStart, b = ta.selectionEnd;
        const sel = ta.value.slice(a, b) || placeholder;
        ta.setRangeText(before + sel + after, a, b, 'end');
        ta.focus(); persistDraft(); renderPreview();
    }
    function linePrefix(prefix) {
        const ta = $('#body');
        const a = ta.selectionStart, b = ta.selectionEnd;
        const sel = ta.value.slice(a, b) || 'text';
        ta.setRangeText(sel.split('\n').map((l) => prefix + l).join('\n'), a, b, 'end');
        ta.focus(); persistDraft(); renderPreview();
    }
    function insertBlock(text) {
        const ta = $('#body');
        const a = ta.selectionStart;
        const pre = a > 0 && ta.value[a - 1] !== '\n' ? '\n\n' : '';
        ta.setRangeText(pre + text + '\n\n', a, ta.selectionEnd, 'end');
        ta.focus(); persistDraft(); renderPreview();
    }

    // ---------------------------------------------------------------- draft autosave
    function persistDraft() {
        if (state.editing) return;
        try {
            localStorage.setItem('news.draft', JSON.stringify({
                title: $('#title').value, tag: $('#tag').value, summary: $('#summary').value,
                body: $('#body').value, pinned: $('#pinned').checked
            }));
        } catch (e) { /* ignore */ }
    }
    function restoreDraft() {
        try {
            const d = JSON.parse(localStorage.getItem('news.draft') || 'null');
            if (!d || !(d.title || d.body)) return;
            $('#title').value = d.title || ''; $('#tag').value = d.tag || 'Announcement';
            $('#summary').value = d.summary || ''; $('#body').value = d.body || ''; $('#pinned').checked = !!d.pinned;
            status('Restored your unsaved draft.');
        } catch (e) { /* ignore */ }
    }

    // ---------------------------------------------------------------- publish / delete
    async function publish() {
        const title = $('#title').value.trim();
        const body = $('#body').value.trim();
        if (!title || !body) { status('Add a title and some text first.', 'err'); return; }
        busy(true);
        try {
            status('Checking the latest posts…');
            const posts = await fetchPosts();
            const existing = state.editing ? posts.find((p) => p.id === state.editing) : null;
            let id = existing ? existing.id : MD.slugify(title);
            if (!existing) { const base = id; let n = 2; while (posts.some((p) => p.id === id)) id = base + '-' + n++; }
            const di = $('#date').value;
            const date = di ? new Date(di).toISOString() : (existing ? existing.date : new Date().toISOString());
            let cover = existing ? existing.cover || '' : '';
            if (state.coverPath !== null) cover = state.coverPath;
            const post = {
                id, title, date, tag: $('#tag').value, cover,
                summary: $('#summary').value.trim() || clip(MD.plain(body), 160),
                body, pinned: $('#pinned').checked
            };
            const next = (existing ? posts.map((p) => (p.id === id ? post : p)) : [post].concat(posts))
                .sort((a, b) => new Date(b.date) - new Date(a.date));
            status('Building pages…');
            const files = filesFor(next, await getTemplate());
            Object.keys(state.pending).forEach((path) => {
                if (cover === path || body.includes(path.replace(/^news\//, ''))) files.push({ path, base64: state.pending[path] });
            });
            status('Publishing to GitHub…');
            await commit(files, (existing ? 'Edit news: ' : 'Publish news: ') + title);
            state.posts = next;
            try { localStorage.removeItem('news.draft'); } catch (e) { /* ignore */ }
            const link = CFG.base + 'news/' + id + '.html';
            resetEditor();
            status('Published! It will be live in about a minute: <a href="' + link + '" target="_blank" rel="noopener">open the post</a>', 'ok', true);
        } catch (e) {
            status(explain(e), 'err');
        } finally { busy(false); }
    }

    async function remove() {
        if (!state.editing) return;
        const p = state.posts.find((x) => x.id === state.editing);
        if (!p || !confirm('Delete "' + p.title + '"? This removes it from the website.')) return;
        busy(true);
        try {
            status('Deleting…');
            const posts = (await fetchPosts()).filter((x) => x.id !== p.id);
            const files = filesFor(posts, await getTemplate());
            files.push({ path: 'news/' + p.id + '.html', delete: true });
            await commit(files, 'Delete news: ' + p.title);
            state.posts = posts;
            resetEditor();
            status('Deleted. The site will update in about a minute.', 'ok');
        } catch (e) { status(explain(e), 'err'); } finally { busy(false); }
    }

    function explain(e) {
        const m = e && e.message ? e.message : String(e);
        if (e && e.status === 401) return 'GitHub rejected the token (expired or wrong). Disconnect and paste a new one.';
        if (e && e.status === 403) return m + ' - the token probably lacks "Contents: Read and write" for this repo.';
        if (e && e.status === 404) return m + ' - check the repository name, branch and that the token can access this repo.';
        return m;
    }

    // ---------------------------------------------------------------- connect
    async function connect() {
        const repo = $('#repo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '');
        const branch = $('#branch').value.trim() || 'main';
        const token = $('#token').value.trim();
        const st = $('#setupStatus');
        st.className = 'status';
        if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !token) { st.textContent = 'Fill in the repository (owner/name) and the token.'; st.classList.add('err'); return; }
        state.repo = repo; state.branch = branch; state.token = token;
        st.textContent = 'Connecting…';
        try {
            const info = await json('/repos/' + repo);
            if (info.permissions && !info.permissions.push) throw new Error('This token can read the repo but not write to it. Give it "Contents: Read and write".');
            state.posts = (await fetchPosts()).sort((a, b) => new Date(b.date) - new Date(a.date));
            const persist = $('#remember').checked;
            store.set('adm.token', token, persist); store.set('adm.repo', repo, true); store.set('adm.branch', branch, true);
            enterApp();
        } catch (e) {
            state.token = '';
            st.textContent = explain(e); st.classList.add('err');
        }
    }
    function enterApp() {
        $('#setup').hidden = true; $('#app').hidden = false;
        $('#conn').hidden = false; $('#conn').textContent = state.repo + ' (' + state.branch + ')';
        $('#disconnect').hidden = false;
        renderList(); restoreDraft(); renderPreview();
    }
    function disconnect() {
        store.del('adm.token'); state.token = '';
        $('#app').hidden = true; $('#setup').hidden = false;
        $('#conn').hidden = true; $('#disconnect').hidden = true; $('#token').value = '';
    }

    // ---------------------------------------------------------------- wire up
    function init() {
        $('#repo').value = store.get('adm.repo') || CFG.repo;
        $('#branch').value = store.get('adm.branch') || CFG.branch;
        const saved = store.get('adm.token');
        if (saved) { $('#token').value = saved; $('#remember').checked = !!localStorage.getItem('adm.token'); connect(); }

        $('#connect').addEventListener('click', connect);
        $('#token').addEventListener('keydown', (e) => { if (e.key === 'Enter') connect(); });
        $('#disconnect').addEventListener('click', disconnect);
        $('#newPost').addEventListener('click', resetEditor);
        $('#publish').addEventListener('click', publish);
        $('#delete').addEventListener('click', remove);
        ['#title', '#tag', '#summary', '#pinned'].forEach((s) => $(s).addEventListener('input', persistDraft));
        $('#body').addEventListener('input', () => { persistDraft(); renderPreview(); });

        $('#coverBtn').addEventListener('click', () => $('#coverFile').click());
        $('#coverFile').addEventListener('change', async (e) => {
            const f = e.target.files[0]; e.target.value = '';
            if (!f) return;
            try {
                status('Preparing cover…');
                const b64 = await toJpegBase64(f, 1600);
                const path = 'news/img/' + uid() + '-cover.jpg';
                state.pending[path] = b64; state.coverPath = path;
                setCover('data:image/jpeg;base64,' + b64);
                status('');
            } catch (err) { status('Could not read that image.', 'err'); }
        });
        $('#coverClear').addEventListener('click', () => { state.coverPath = ''; setCover(''); });

        $('#imgFile').addEventListener('change', async (e) => {
            const f = e.target.files[0]; e.target.value = '';
            if (!f) return;
            try {
                status('Preparing image…');
                const b64 = await toJpegBase64(f, 1400);
                const name = uid() + '.jpg';
                state.pending['news/img/' + name] = b64;
                insertBlock('![describe the image](img/' + name + ')');
                status('');
            } catch (err) { status('Could not read that image.', 'err'); }
        });

        document.querySelectorAll('[data-fmt]').forEach((b) => b.addEventListener('click', () => {
            const f = b.dataset.fmt;
            if (f === 'bold') wrapSel('**', '**', 'bold text');
            else if (f === 'italic') wrapSel('*', '*', 'italic text');
            else if (f === 'h2') linePrefix('## ');
            else if (f === 'ul') linePrefix('- ');
            else if (f === 'quote') linePrefix('> ');
            else if (f === 'link') { const u = prompt('Link address (https://...)'); if (u) wrapSel('[', '](' + u + ')', 'link text'); }
            else if (f === 'image') $('#imgFile').click();
            else if (f === 'video') { const u = prompt('YouTube link'); if (u && MD.ytId(u)) insertBlock('{{youtube ' + u.trim() + '}}'); else if (u) status('That does not look like a YouTube link.', 'err'); }
        }));
    }
    init();

    // exposed for testing the build step without touching GitHub
    window.__admin = { postHtml, filesFor, feedXml, sitemapXml };
})();
