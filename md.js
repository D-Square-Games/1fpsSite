// ===== Tiny, safe Markdown renderer shared by the News pages and the publisher =====
// Everything is HTML-escaped first, so post text can never inject markup or scripts.
// Supports: # ## ### headings, **bold**, *italic*, `code`, [links](url), ![images](url),
// - bullet and 1. numbered lists, > quotes, ``` code blocks, --- rules,
// and a YouTube embed on its own line:  {{youtube https://youtu.be/VIDEOID}}
(function (g) {
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
    const okUrl = (u) => {
        u = String(u).trim();
        return /^(https?:|mailto:)/i.test(u) || !/^[a-z][a-z0-9+.\-]*:/i.test(u) ? u : '#';
    };
    const ytId = (s) => {
        s = String(s).trim();
        const m = s.match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/)([\w-]{11})/);
        if (m) return m[1];
        return /^[\w-]{11}$/.test(s) ? s : null;
    };

    function inline(text, opt) {
        let t = esc(text);
        const codes = [];
        t = t.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
        t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, u) => {
            let url = unesc(u);
            if (opt.img) url = opt.img(url);
            return '<img src="' + esc(okUrl(url)) + '" alt="' + alt + '" loading="lazy" decoding="async">';
        });
        t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, u) =>
            '<a href="' + esc(okUrl(unesc(u))) + '" target="_blank" rel="noopener">' + label + '</a>');
        t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
        t = t.replace(/\u0000(\d+)\u0000/g, (m, i) => '<code>' + codes[+i] + '</code>');
        return t;
    }

    const isBlockStart = (ln) =>
        /^```/.test(ln) || /^#{1,3}\s/.test(ln) || /^>\s?/.test(ln) || /^\s*[-*]\s+/.test(ln) ||
        /^\s*\d+\.\s+/.test(ln) || /^(-{3,}|\*{3,})\s*$/.test(ln) || /^\{\{\s*youtube\s/i.test(ln);

    function render(md, opt) {
        opt = opt || {};
        const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
        const out = [];
        let i = 0;
        while (i < lines.length) {
            const ln = lines[i];
            if (!ln.trim()) { i++; continue; }
            let m;
            if (/^```/.test(ln)) {
                const buf = [];
                i++;
                while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
                i++;
                out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>');
                continue;
            }
            if ((m = ln.match(/^\{\{\s*youtube\s+(.+?)\s*\}\}\s*$/i))) {
                const id = ytId(m[1]);
                if (id) out.push('<div class="md-embed"><iframe src="https://www.youtube.com/embed/' + id +
                    '" title="Video" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>');
                i++;
                continue;
            }
            if ((m = ln.match(/^(#{1,3})\s+(.*)$/))) {
                const lv = m[1].length + 1;
                out.push('<h' + lv + '>' + inline(m[2], opt) + '</h' + lv + '>');
                i++;
                continue;
            }
            if (/^(-{3,}|\*{3,})\s*$/.test(ln)) { out.push('<hr>'); i++; continue; }
            if (/^>\s?/.test(ln)) {
                const buf = [];
                while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
                out.push('<blockquote>' + buf.map((b) => inline(b, opt)).join('<br>') + '</blockquote>');
                continue;
            }
            if (/^\s*[-*]\s+/.test(ln)) {
                const buf = [];
                while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) buf.push(lines[i++].replace(/^\s*[-*]\s+/, ''));
                out.push('<ul>' + buf.map((b) => '<li>' + inline(b, opt) + '</li>').join('') + '</ul>');
                continue;
            }
            if (/^\s*\d+\.\s+/.test(ln)) {
                const buf = [];
                while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) buf.push(lines[i++].replace(/^\s*\d+\.\s+/, ''));
                out.push('<ol>' + buf.map((b) => '<li>' + inline(b, opt) + '</li>').join('') + '</ol>');
                continue;
            }
            const buf = [];
            while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) buf.push(lines[i++]);
            if (!buf.length) { buf.push(lines[i++]); }
            const only = buf.length === 1 && /^!\[[^\]]*\]\([^)\s]+\)$/.test(buf[0].trim());
            out.push('<p' + (only ? ' class="md-img"' : '') + '>' + buf.map((b) => inline(b, opt)).join('<br>') + '</p>');
        }
        return out.join('\n');
    }

    // Plain-text version (for summaries / descriptions)
    function plain(md) {
        return String(md || '')
            .replace(/```[\s\S]*?```/g, ' ')
            .replace(/^#{1,3}\s.*$/gm, ' ')
            .replace(/\{\{\s*youtube[^}]*\}\}/gi, ' ')
            .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
            .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
            .replace(/^[#>\-\*\d\.\s]+/gm, '')
            .replace(/[*`_]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function slugify(s) {
        const t = String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
            .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
        return t || 'post';
    }

    g.MD = { render, plain, slugify, esc, ytId };
})(window);
