/* Omarieden analytics events (3 Dec 2026).
   The theme only PUBLISHES events through Shopify.analytics.publish; a custom pixel in Shopify
   (Settings > Customer events) subscribes and sends them to Google Analytics 4. Shopify itself holds back the
   pixel until the visitor's cookie choice allows it, so nothing here talks to Google.
   No name, email, phone or address is ever published. Switch: Theme settings > Analytics. */
(function () {
  'use strict';
  var OD = window.OD = window.OD || {};
  if (OD.an) return;
  var doc = document;

  function pub(name, data) {
    try {
      var s = window.Shopify;
      if (s && s.analytics && typeof s.analytics.publish === 'function') s.analytics.publish(name, data || {});
    } catch (e) {}
  }
  OD.an = { pub: pub };

  function q(sel, root) { return (root || doc).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }
  function txt(el) { return ((el && (el.getAttribute('aria-label') || el.textContent)) || '').replace(/\s+/g, ' ').trim().slice(0, 60); }
  function pageHandle() { var m = location.pathname.match(/\/products\/([^\/?#]+)/); return m ? decodeURIComponent(m[1]) : ''; }
  function cardOf(el) { return el.closest ? el.closest('[data-od-card]') : null; }
  function debounce(fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); }; }

  /* ---------- session facts, once per page ---------- */
  function displayCurrency() {
    var c = doc.documentElement.getAttribute('data-od-cur');
    if (c) return c;
    try { c = localStorage.getItem('od_currency'); } catch (e) {}
    return c || 'SAR';
  }
  function session() {
    var s = window.Shopify || {};
    pub('od_session', {
      lang: (s.locale || doc.documentElement.lang || '').slice(0, 2),
      country: s.country || '',
      cur: displayCurrency(),
      template: (doc.body && doc.body.className.match(/template-([a-z0-9-]+)/) || [])[1] || ''
    });
  }

  /* ---------- item context: department / group / category / sale percent per product ---------- */
  var seen = {};
  function ctxFromCards(root) {
    var items = [];
    qa('[data-od-card][data-an]', root).forEach(function (c) {
      var h = c.getAttribute('data-handle');
      if (!h) return;
      var an = (c.getAttribute('data-an') || '').split('|');
      var p = c.getAttribute('data-sale-pct');
      var sig = an.join('|') + '|' + (p || '');
      if (seen[h] === sig) return;
      seen[h] = sig;
      items.push({ h: h, d: an[0] || '', g: an[1] || '', c: an[2] || '', p: p ? +p : 0 });
    });
    for (var i = 0; i < items.length; i += 60) pub('od_ctx', { items: items.slice(i, i + 60) });
  }
  function ctxFromProductPage() {
    var el = q('[data-product-json]');
    if (!el) return;
    try {
      var p = JSON.parse(el.textContent), d = '', g = '', c = '';
      (p.tags || []).forEach(function (t) {
        var k = String(t).split(':');
        if (k.length !== 2) return;
        if (k[0] === 'dept' && !d) d = k[1];
        if (k[0] === 'subdept' && !g) g = k[1];
        if (k[0] === 'cat' && !c) c = k[1];
      });
      var pct = p.compare_at_price && p.price ? Math.round((1 - p.price / p.compare_at_price) * 100) : 0;
      pub('od_ctx', { items: [{ h: p.handle, d: d, g: g, c: c, p: pct }] });
    } catch (e) {}
  }
  var scanCtx = debounce(function () { ctxFromCards(doc); }, 500);

  /* ---------- wishlist: compare the list before and after ---------- */
  var wlPrev = null;
  function wlKey(i) { return (i.handle || '') + '|' + (i.colour || i.v || '') + '|' + (i.size ? i.v || i.size : ''); }
  function wlSnapshot(list) { var m = {}; (list || []).forEach(function (i) { m[wlKey(i)] = i; }); return m; }
  function wlInit() {
    try { wlPrev = wlSnapshot(OD.wlGet ? OD.wlGet() : []); } catch (e) { wlPrev = {}; }
    doc.addEventListener('od:wishlist', function (e) {
      var list = (e && e.detail) || [];
      var now = wlSnapshot(list), prev = wlPrev || {};
      if (list.__sync || list.__edit) { wlPrev = now; return; } /* account sync, piece back from the bag, other size of a row: not a shopper adding or removing */
      Object.keys(now).forEach(function (k) { if (!prev[k]) pub('od_wishlist', { action: 'add', h: now[k].handle, colour: now[k].colour || '', size: now[k].size || '', from: now[k].from || '', n: list.length }); });
      Object.keys(prev).forEach(function (k) { if (!now[k]) pub('od_wishlist', { action: 'remove', h: prev[k].handle, colour: prev[k].colour || '', size: prev[k].size || '', n: list.length }); });
      wlPrev = now;
    });
  }

  /* ---------- clicks ---------- */
  function sectionKey(el) {
    var s = el.closest ? el.closest('.shopify-section') : null;
    if (!s || !s.id) return '';
    return s.id.replace(/^shopify-section-/, '').replace(/^template--\d+__/, '').slice(0, 60);
  }
  doc.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el;
    try {
      if ((el = t.closest('[data-card-quickadd]'))) { pub('od_quick_view', { h: (cardOf(el) || {}).getAttribute ? cardOf(el).getAttribute('data-handle') : '' }); return; }
      if ((el = t.closest('[data-sz-open]'))) { pub('od_size_guide', { h: pageHandle() }); return; }
      if ((el = t.closest('[data-nm-go]'))) { pub('od_notify_click', { h: pageHandle() }); return; }
      if ((el = t.closest('[data-option-value]'))) {
        var idx = el.getAttribute('data-option-index');
        var scope = el.closest('[data-product-root]');
        var colourOpt = scope ? (scope.getAttribute('data-color-option') || '') : '';
        var kind = '';
        var title = el.closest('[data-option-index]') ? el.closest('[data-option-index]').querySelector('h3') : null;
        var name = title ? txt(title) : '';
        if (colourOpt && name.toLowerCase().indexOf(colourOpt.toLowerCase()) === 0) kind = 'colour'; else kind = 'option_' + (idx || '');
        pub('od_variant_pick', { h: pageHandle(), kind: kind, value: el.getAttribute('data-option-value') || '' });
        return;
      }
      if ((el = t.closest('[data-sort-select] [data-value]'))) { pub('od_sort', { value: el.getAttribute('data-value') || '' }); return; }
      if ((el = t.closest('[data-modal="language"]'))) {
        var c = t.closest('[data-country-option]'), u = t.closest('[data-currency-option]');
        if (c) pub('od_locale', { kind: 'country', value: c.getAttribute('data-country-option') || '' });
        else if (u) pub('od_locale', { kind: 'currency', value: u.getAttribute('data-currency-option') || '' });
        else if (t.closest('a,button,li')) pub('od_locale', { kind: 'language', value: txt(t.closest('a,button,li')) });
        return;
      }
      if ((el = t.closest('[data-modal="search"] [data-suggestion], [data-modal="search"] .od-search-actions a, [data-modal="search"] [data-search-go], [data-modal="search"] a'))) {
        var inp = q('[data-search-input]');
        var card = el.closest('[data-od-card]');
        pub('od_search_click', { term: inp ? inp.value.trim().slice(0, 80) : '', kind: card ? 'product' : (el.hasAttribute('data-suggestion') ? 'suggestion' : 'shortcut'), h: card ? card.getAttribute('data-handle') : '', href: (el.getAttribute('href') || '').slice(0, 120) });
        return;
      }
      /* a product card link: which piece, from where, in which position */
      if ((el = t.closest('a[href*="/products/"]'))) {
        var cd = cardOf(el);
        if (cd && !t.closest('[data-wishlist-toggle],[data-card-quickadd]') && !t.closest('[data-modal="search"]')) {
          var grid = cd.parentElement, pos = grid ? Array.prototype.indexOf.call(grid.children, cd) + 1 : 0;
          pub('od_select_item', { h: cd.getAttribute('data-handle'), colour: cd.getAttribute('data-color-value') || '', pos: pos, list: (doc.title || '').slice(0, 80), path: location.pathname.slice(0, 120) });
          return;
        }
      }
      /* menu, banners and footer links */
      if ((el = t.closest('a[href]'))) {
        var href = (el.getAttribute('href') || '').slice(0, 120);
        if (t.closest('header, .shopify-section-group-header-group')) { pub('od_nav_click', { area: 'header', text: txt(el), href: href }); return; }
        if (t.closest('footer, .shopify-section-group-footer-group')) { pub('od_nav_click', { area: 'footer', text: txt(el), href: href }); return; }
        if (!cardOf(el) && el.closest('.shopify-section')) { pub('od_banner_click', { section: sectionKey(el), text: txt(el), href: href }); }
      }
    } catch (err) {}
  }, true);

  /* ---------- filters ---------- */
  doc.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.closest || !t.closest('[data-modal="filter"], [data-fp]')) return;
    if (t.type !== 'checkbox' && t.type !== 'radio') return;
    var name = t.getAttribute('name') || '';
    if (!name) return;
    pub('od_filter', { group: name.replace(/^filter\./, '').slice(0, 60), value: (t.value || '').slice(0, 60), checked: !!t.checked });
  }, true);

  /* ---------- search typing (after a pause) ---------- */
  var typed = debounce(function (input) {
    var v = (input.value || '').trim();
    if (v.length >= 2) pub('od_search_typed', { term: v.slice(0, 80) });
  }, 1400);
  doc.addEventListener('input', function (e) {
    var t = e.target;
    if (t && t.hasAttribute && t.hasAttribute('data-search-input')) typed(t);
  }, true);

  /* ---------- currency ---------- */
  doc.addEventListener('od:currency', function (e) { pub('od_currency', { cur: e && e.detail ? e.detail.currency : displayCurrency() }); });

  /* ---------- scroll depth ---------- */
  var marks = { 25: 0, 50: 0, 75: 0, 100: 0 };
  function onScroll() {
    var h = doc.documentElement, max = (h.scrollHeight - window.innerHeight);
    if (max < 200) return;
    var p = Math.round((window.scrollY / max) * 100);
    Object.keys(marks).forEach(function (k) { if (!marks[k] && p >= +k) { marks[k] = 1; pub('od_scroll', { pct: +k }); } });
  }
  window.addEventListener('scroll', debounce(onScroll, 200), { passive: true });

  /* ---------- start ---------- */
  function start() {
    session();
    ctxFromProductPage();
    ctxFromCards(doc);
    wlInit();
    try {
      new MutationObserver(function (m) {
        for (var i = 0; i < m.length; i++) { if (m[i].addedNodes && m[i].addedNodes.length) { scanCtx(); return; } }
      }).observe(doc.body, { childList: true, subtree: true });
    } catch (e) {}
    doc.addEventListener('od:listing:loaded', function () { scanCtx(); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})();
