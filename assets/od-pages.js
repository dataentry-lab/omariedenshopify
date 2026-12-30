/* od-pages.js: moving from page to page (30 Dec 2026, Theme settings > Movement). Loaded last, after theme.js.
   - before the page is left (pageswap): names the tapped photo and an open panel, so the browser can move them (assets/od-motion.css);
     the other half, for the new page, is a small script in the head of layout/theme.liquid
   - thin line under the header when a page takes longer than a moment, ring on a tapped menu link; both go away when nothing comes
   - remembers when the bag was changed: a page that was fetched before that reads the bag once
   window.OD.pages = { go(url, el), busy(el, on), stop(), waiting() } for the other files, always behind a guard. */
(function () {
  'use strict';
  const OD = window.OD;
  if (!OD || OD.pages || (OD.motion && OD.motion.pages === false)) return;
  const H = document.documentElement, $ = (s, c) => (c || document).querySelector(s);
  const ss = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { /* private window */ } return null; };

  /* ---------- waiting for the next page ---------- */
  let line = null, t1 = 0, t2 = 0, t3 = 0, ring = null, tapped = null;
  function busy(el, on) {
    if (!el) return;
    const r = $(':scope > .od-ring', el);
    if (on && !r) { const n = document.createElement('span'); n.className = 'od-ring'; n.setAttribute('aria-hidden', 'true'); el.classList.add('od-ringing'); el.setAttribute('aria-busy', 'true'); el.appendChild(n); }
    if (!on) { el.classList.remove('od-ringing'); el.removeAttribute('aria-busy'); r && r.remove(); }
  }
  function reset() {
    clearTimeout(t1); clearTimeout(t2); clearTimeout(t3);
    if (line) line.classList.remove('is-on');
    H.classList.remove('od-leaving');
    busy(ring, false); ring = null;
  }
  function wait(el) {
    reset();
    const menu = el && el.closest('[data-side-menu]'), mega = el && el.closest('[data-nav]');
    if (menu || mega) { ring = el; busy(el, true); }
    if (!menu) { // the side menu covers the page: the ring says enough
      t1 = setTimeout(() => {
        const h = $('[data-header]');
        if (!line) { line = document.createElement('div'); line.className = 'od-load' + (h ? '' : ' od-load--top'); (h || document.body).appendChild(line); line.offsetWidth; }
        line.classList.add('is-on');
      }, 120);
      t2 = setTimeout(() => H.classList.add('od-leaving'), 500);
    }
    t3 = setTimeout(reset, 20000); // nothing came: a file, a stopped page
  }
  /* the shopper closes the menu while the page is on its way: he does not want it any more */
  function stop() {
    if (!ring) return false;
    reset();
    window.stop();
    Array.prototype.forEach.call(document.images, (i) => { if (!i.complete && i.src) i.src = i.src; }); // photos that were stopped with it
    return true;
  }
  OD.pages = {
    go(url, el) { wait(el); tapped = el || null; window.location.href = url; },
    busy, stop, waiting: () => ring
  };

  /* last in line (window, after every document listener): a link somebody else handles is known by then */
  window.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !e.target.closest) return;
    const a = e.target.closest('a[href]');
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    let u; try { u = new URL(a.href); } catch (err) { return; }
    if (u.origin !== window.location.origin || /\.(pdf|zip|csv|xlsx?|docx?|jpe?g|png|webp|gif|svg|mp4)$/i.test(u.pathname)) return; // also mailto:, tel:, wa.me
    if (u.pathname === window.location.pathname && u.search === window.location.search) {
      if (u.hash) return;
      if (a.closest('[data-side-menu]') && OD.closeModal) { e.preventDefault(); OD.closeModal('menu'); return; } // already here
    }
    tapped = a;
    wait(a);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !stop()) reset(); }, true);
  document.addEventListener('click', (e) => { if (ring && e.target.closest && e.target.closest('[data-close-modal="menu"], [data-modal-backdrop="menu"], [data-sm-back]')) stop(); }, true);
  if (window.navigation && navigation.addEventListener) navigation.addEventListener('navigateerror', reset);

  /* ---------- the picture of this page, taken when it is left ---------- */
  const name = (el, n) => { el.style.viewTransitionName = n; el.setAttribute('data-od-vtn', ''); };
  const file = (el, a) => el && el.getAttribute(a) || '';
  function side(el, key) { // where an open panel goes when the next page is there
    const r = el.getBoundingClientRect(), w = window.innerWidth, h = window.innerHeight, start = OD.rtl ? 'right' : 'left', end = OD.rtl ? 'left' : 'right';
    if (key === 'menu') return start;
    if (r.width >= w - 2) return r.top > 20 && r.bottom >= h - 2 ? 'down' : r.height >= h - 2 ? end : 'fade';
    if (r.left <= 40 && r.right < w * .75) return 'left';
    if (r.right >= w - 40 && r.left > w * .25) return 'right';
    return 'fade';
  }
  function glide(out, to) {
    let path = ''; try { path = new URL(to).pathname; } catch (e) { return; }
    const main = $('[data-glide-main]');
    let el = null, a = '';
    if (/\/products\/[^/]+\/?$/.test(path)) {
      const card = tapped && tapped.closest('[data-product-card]'), l = card && $('.od-card__media a[href]', card);
      if (l && l.pathname === path) { el = $('.od-card__media[data-glide]', card); a = 'data-glide'; }
    } else if (main) { el = main; a = 'data-glide-main'; }
    if (!el || !file(el, a)) return;
    const r = el.getBoundingClientRect(), box = el.closest('.swiper'), b = a === 'data-glide-main' && box ? box.getBoundingClientRect() : r;
    if (r.bottom < 90 || r.top > window.innerHeight - 40 || Math.min(r.right, b.right) - Math.max(r.left, b.left) < r.width / 2) return; // another photo is shown, or not on screen
    const img = Array.prototype.find.call(el.querySelectorAll('img'), (i) => i.complete && i.naturalWidth && (i.currentSrc || i.src).indexOf('/' + file(el, a)) > -1);
    if (!img) return;
    const strip = img.closest('.od-strip'), off = strip ? img.getBoundingClientRect().left - r.left : 0;
    if (Math.abs(off) > 1) strip.scrollLeft += off; // tapped while the photos were still moving (swipe hint)
    name(el, 'od-photo');
    out.g = file(el, a); out.i = img.currentSrc || img.src; out.b = window.location.pathname;
  }
  window.addEventListener('pageswap', (e) => {
    if (typeof OD.cartCount === 'number') ss('od_cart_n', String(OD.cartCount));
    if (!e.viewTransition) return;
    const h = $('[data-header]'); if (h) name(h, 'od-header');
    const out = { t: Date.now(), h: !h ? 0 : h.getAttribute('data-dark') === 'true' && window.scrollY <= 40 ? 2 : 1 }, open = OD.openModals ? Array.from(OD.openModals) : [];
    const key = open[open.length - 1], panel = key && $('[data-modal="' + key + '"]'), mega = $('[data-nav-item].is-open > ._megaMenu_5jgb7_39');
    if (panel) {
      const veil = $('[data-modal-backdrop="' + key + '"]');
      name(panel, 'od-panel'); out.v = side(panel, key); if (veil) name(veil, 'od-veil');
    } else if (mega) { name(mega, 'od-panel'); out.v = 'up'; }
    else if (e.activation && e.activation.entry) glide(out, e.activation.entry.url);
    ss('od_vt', JSON.stringify(out));
  });

  /* the page may come back from the browser's memory (Back): without rings, line or open menu, and without a movement of its own */
  window.addEventListener('pagehide', () => {
    if (typeof OD.cartCount === 'number') ss('od_cart_n', String(OD.cartCount));
    reset();
    H.classList.add('od-still');
    if (OD.openModals && OD.closeModal) Array.from(OD.openModals).forEach((n) => { if (n !== 'search') OD.closeModal(n); }); // the search keeps its results for Back
    document.dispatchEvent(new CustomEvent('od:page:hide'));
  });
  window.addEventListener('pageshow', (e) => {
    reset(); tapped = null;
    if (!e.persisted) return;
    requestAnimationFrame(() => requestAnimationFrame(() => H.classList.remove('od-still')));
    let at = 0; try { at = +localStorage.getItem('od_cart_at') || 0; } catch (err) { /* private window */ }
    if (at > seen) { seen = at; fresh(); }
  });

  /* ---------- the bag was changed: when, by the clock of the shop ---------- */
  let seen = 0; try { seen = +localStorage.getItem('od_cart_at') || 0; } catch (e) { /* private window */ }
  const F = window.fetch;
  window.fetch = function (input) {
    const p = F.apply(this, arguments);
    try {
      const u = String(typeof input === 'string' ? input : (input && (input.url || input.href)) || '');
      if (/\/cart\/(add|change|update|clear)(\.js|\.json)?(\?|$)/.test(u)) p.then((r) => {
        if (!r.ok) return;
        seen = Date.parse(r.headers.get('date')) || Date.now();
        try { localStorage.setItem('od_cart_at', String(seen)); } catch (e) { /* private window */ }
      }, () => {});
    } catch (e) { /* not ours */ }
    return p;
  };
  function fresh() { // od-bag.js looks by itself for signed-in customers when the page comes back
    if (OD.cartDrawer && OD.cartDrawer.sync) OD.cartDrawer.sync();
  }
  if (OD.cartStale) { OD.cartStale = false; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fresh, { once: true }); else fresh(); }
})();
