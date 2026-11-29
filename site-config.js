// ===== Central site settings: edit values here =====
window.SITE = {
    // Public address of the site (used for share previews, sitemap and RSS made by the News publisher).
    base: 'https://d-square-games.github.io/1fpsSite/',
    // GitHub repo + branch the News publisher writes to.
    repo: 'D-Square-Games/1fpsSite',
    branch: 'main',
    // Privacy-friendly analytics (https://www.goatcounter.com). Put your site code here,
    // e.g. 'onefps' for onefps.goatcounter.com. Leave '' to keep analytics off.
    goatcounter: ''
};

// Analytics loads only when configured, and never for visitors with Do Not Track on.
(function () {
    var code = window.SITE.goatcounter;
    if (!code || navigator.doNotTrack === '1') return;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://gc.zgo.at/count.js';
    s.setAttribute('data-goatcounter', 'https://' + code + '.goatcounter.com/count');
    document.head.appendChild(s);
})();
