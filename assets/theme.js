/* Omarieden Shopify theme — behaviour layer.
   Re-implements every interaction of the original React app (header, mega menu, modals,
   accordions, swipers, search, cart, wishlist, product variants, collection tools) on plain DOM + Shopify AJAX APIs. */
(function () {
  'use strict';
  const OD = window.OD || {};
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const on = (el, ev, fn, opt) => el && el.addEventListener(ev, fn, opt);
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const CLS = {
    headerScrolled: '_headerScrolled_kqzl1_17',
    darkNav: '_darkNav_10uue_37',
    darkNavItem: '_darkItem_10uue_184',
    darkTopItem: '_darkItem_1fb5v_154',
    dropdownActive: '_dropdownIconActive_10uue_180',
    mobileNavShow: '_show_1w9c3_35',
    accOpen: '_open_ve0fr_80',
    backTopVisible: '_visible_wlu9t_60',
    selectOpen: '_open_9l1c3_73',
    treeOpen: '_open_18lju_53',
    swatchSelected: '_swatchSelected_13l1w_301',
    sizeSelected: '_selected_j1gah_66',
    thumbActive: '_active_1cnez_180',
    thumbDisabled: '_ThumbArrowDisabled_1cnez_155'
  };

  /* ---------- money ---------- */
  function formatMoney(cents) {
    const n = (cents / 100).toFixed(2);
    const parts = n.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }
  const SAR = '<span class="_sar_1ef42_1"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1124.14 1256.39" width="11"><path d="M699.62,1113.02h0c-20.06,44.48-33.32,92.75-38.4,143.37l424.51-90.24c20.06-44.47,33.31-92.75,38.4-143.37l-424.51,90.24Z"></path><path d="M1085.73,895.8c20.06-44.47,33.32-92.75,38.4-143.37l-330.68,70.33v-135.2l292.27-62.11c20.06-44.47,33.32-92.75,38.4-143.37l-330.68,70.27V66.13c-50.67,28.45-95.67,66.32-132.25,110.99v403.35l-132.25,28.11V0c-50.67,28.44-95.67,66.32-132.25,110.99v525.69l-295.91,62.88c-20.06,44.47-33.33,92.75-38.42,143.37l334.33-71.05v170.26l-358.3,76.14c-20.06,44.47-33.32,92.75-38.4,143.37l375.04-79.7c30.53-6.35,56.77-24.4,73.83-49.24l68.78-101.97v-.02c7.14-10.55,11.3-23.27,11.3-36.97v-149.98l132.25-28.11v270.4l424.53-90.28Z"></path></svg></span>';
  /* the page's language root always ends with a slash: routes.root_url is "/" but "/ar" */
  const ROOT = String(OD.rootUrl || '/').replace(/\/?$/, '/');
  OD.formatMoney = formatMoney;
  OD.SAR = SAR;

  /* ---------- data-href navigation (original used <button onClick={navigate}>) ---------- */
  on(document, 'click', (e) => {
    const el = e.target.closest('[data-href]');
    if (!el) return;
    if (e.target.closest('a, button:not([data-href]), [data-wishlist-toggle], [data-card-swatch]')) return;
    const href = el.getAttribute('data-href');
    if (href) window.location.href = href;
  });

  /* ---------- toast (react-hot-toast look: olive pill, top-center) ---------- */
  function toast(message, type) {
    const host = $('[data-od-toaster]');
    if (!host) return;
    const wrap = document.createElement('div');
    wrap.className = 'od-toast-wrap';
    wrap.innerHTML = '<div class="od-toast od-toast--' + (type || 'success') + '" role="status" aria-live="polite"><span class="od-toast__icon">' +
      (type === 'error' ? '<svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="10" fill="#fff"/><path d="M6 6l8 8M14 6l-8 8" stroke="#bc2027" stroke-width="2" stroke-linecap="round"/></svg>' :
        '<svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="10" fill="#fff"/><path d="M5.5 10.5l3 3 6-6" stroke="#595b33" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>') +
      '</span><div class="od-toast__msg">' + message + '</div></div>';
    itemGone();
    host.appendChild(wrap);
    toastRoom(wrap);
    requestAnimationFrame(() => wrap.classList.add('is-in'));
    setTimeout(() => { wrap.classList.remove('is-in'); wrap.classList.add('is-out'); setTimeout(() => wrap.remove(), 400); }, 2200);
  }
  OD.toast = toast;
  /* message that names the piece (29 Dec 2026): { head, title, size, colour, go: 'cart' | 'wishlist', note }. Two lines + an arrow, the
     whole message is one button that opens the cart / the wishlist. The title is cut, size and colour stay. 3.5 s (6 s with a note),
     not while the mouse or the focus is on it. A new message fades over the old one, they never stack. */
  let itemNow = null, busyLast = null, goBack = null; // goBack = { name, el }: where the focus returns when the drawer a message opened is closed
  const canFocus = (el) => !!(el && el.isConnected && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  function itemGone(fade) {
    const w = itemNow; if (!w) return;
    itemNow = null; clearTimeout(w._t);
    w.classList.remove('is-in'); w.classList.add(fade ? 'is-swap' : 'is-out');
    setTimeout(() => w.remove(), 500);
  }
  /* never over the close button of an open drawer, on phones never over the bag icon (its number jumps after an add) */
  function toastRoom(wrap) {
    const box = wrap.firstElementChild.getBoundingClientRect(), top = $('[data-od-toaster]').getBoundingClientRect().top, last = Array.from(openModals).pop();
    const see = last ? $$('[data-modal="' + last + '"] [data-close-modal]') : (window.innerWidth < 992 ? $$('[data-header] [data-cart-count-wrap]').map((c) => c.parentNode) : []);
    let y = 0;
    see.forEach((el) => { const r = el.getBoundingClientRect(); if (r.width && r.top < top + box.height + 4 && r.bottom > top && r.left < box.right && r.right > box.left) y = Math.max(y, r.bottom + 12 - top); });
    if (y) wrap.style.top = Math.round(y) + 'px';
  }
  function toastGo(where, from) {
    goBack = from ? { name: where, el: from } : null;
    const has = (n) => openModals.has(n), shut = (keep) => Array.from(openModals).forEach((n) => n !== keep && closeModal(n));
    itemGone();
    if (where === 'wishlist') {
      shut('wishlist');
      if (has('wishlist')) return;
      if ($('[data-modal="wishlist"]') && OD.openWishlist) OD.openWishlist(); else window.location.href = String(OD.rootUrl || '/').replace(/\/?$/, '/') + 'pages/my-account#wishlists';
      return;
    }
    if ($('[data-cart-page]')) { shut(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    shut('cart');
    if (has('cart')) return;
    if (!$('[data-modal="cart"]')) window.location.href = OD.cartUrl;
    else if (OD.cartDrawer && OD.cartDrawer.open) OD.cartDrawer.open(); else openModal('cart');
  }
  /* read out politely by a screen reader; it is in the page from the start, a new one is often not read */
  function liveBox(host) {
    let live = $('[data-od-live]', host);
    if (!live) { live = document.createElement('div'); live.className = 'od-visually-hidden'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite'); live.setAttribute('data-od-live', ''); host.appendChild(live); }
    return live;
  }
  { const host = $('[data-od-toaster]'); if (host) liveBox(host); }
  function toastItem(o) {
    const host = $('[data-od-toaster]'); if (!host) return;
    const T = OD.t || {}, cart = o.go !== 'wishlist', part = (s) => '<bdi>' + wlEsc(s) + '</bdi>';
    const rest = [o.size ? String(T.wlBox || '__S__').replace('__S__', () => '\u2068' + o.size + '\u2069') : '', o.colour || ''].filter(Boolean);
    const live = liveBox(host), act = document.activeElement;
    let from = act && act !== document.body && !host.contains(act) ? act : busyLast; // a busy button is disabled and has lost the focus
    if (from && from.closest('[data-modal="quick-add"]') && OD.quickOpener) from = OD.quickOpener() || from; // the quick view closes by itself
    busyLast = null;
    const wrap = document.createElement('div');
    wrap.className = 'od-toast-wrap od-toast-wrap--item';
    wrap.innerHTML = '<button type="button" class="od-toast od-toast--item"><span class="od-toast__icon"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="10" fill="#fff"/><path d="M5.5 10.5l3 3 6-6" stroke="#595b33" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
      '<span class="od-toast__text"><span class="od-toast__head">' + wlEsc(o.head || '') + '</span>' +
      (o.title || rest.length ? '<span class="od-toast__line">' + (o.title ? '<bdi class="od-toast__title">' + wlEsc(o.title) + '</bdi>' : '') + (rest.length ? '<span class="od-toast__rest">' + (o.title ? '<i> · </i>' : '') + rest.map(part).join('<i> · </i>') + '</span>' : '') + '</span>' : '') +
      (o.note ? '<span class="od-toast__note">' + wlEsc(o.note) + '</span>' : '') + '</span>' +
      '<svg class="od-toast__go" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '<span class="od-visually-hidden">' + wlEsc((cart ? T.viewCart : T.viewWishlist) || '') + '</span></button>';
    const swap = !!itemNow; itemGone(true);
    $$('.od-toast-wrap:not(.od-toast-wrap--item)', host).forEach((w) => { w.classList.remove('is-in'); w.classList.add('is-out'); });
    host.appendChild(wrap); itemNow = wrap;
    const ti = $('.od-toast__title', wrap), re = $('.od-toast__rest', wrap); // very narrow phones: size and colour go under the title
    if (ti && re && (re.scrollWidth > re.clientWidth + 1 || (ti.scrollWidth > ti.clientWidth + 1 && ti.clientWidth < 60))) wrap.classList.add('is-long');
    toastRoom(wrap);
    if (swap) wrap.classList.add('is-swap');
    wrap.offsetWidth; // the start position is painted before it moves
    wrap.classList.remove('is-swap'); wrap.classList.toggle('is-still', swap); wrap.classList.add('is-in');
    live.textContent = ''; setTimeout(() => { live.textContent = [o.head, o.title].concat(rest, o.note || '').filter(Boolean).join(', '); }, 60);
    const btn = wrap.firstElementChild, stay = o.note ? 6000 : 3500, held = {};
    const run = (ms) => { clearTimeout(wrap._t); if (itemNow === wrap && !held.m && !held.f) wrap._t = setTimeout(() => itemNow === wrap && itemGone(), ms); };
    on(btn, 'pointerenter', (e) => { if (e.pointerType === 'mouse') { held.m = 1; clearTimeout(wrap._t); } });
    on(btn, 'pointerleave', () => { held.m = 0; run(1500); });
    on(btn, 'focus', () => { held.f = 1; clearTimeout(wrap._t); }); on(btn, 'blur', () => { held.f = 0; run(1500); });
    on(btn, 'click', () => toastGo(cart ? 'cart' : 'wishlist', from));
    run(stay);
  }
  OD.toastItem = toastItem;

  /* ---------- header ---------- */
  function initHeader() {
    const header = $('[data-header]');
    if (!header) return;
    const dark = header.getAttribute('data-dark') === 'true';
    const nav = $('[data-nav]', header);
    const icons = $$('img[data-icon-dark]', header);
    let scrolled = false;
    const setIcons = (variant) => icons.forEach((img) => { const s = img.getAttribute('data-icon-' + variant); if (s) img.src = s; });
    const update = () => {
      const y = window.scrollY || document.documentElement.scrollTop;
      const should = y > 40;
      if (should === scrolled) return;
      scrolled = should;
      header.classList.toggle(CLS.headerScrolled, scrolled);
      if (dark) {
        setIcons(scrolled ? 'light' : 'dark');
        nav && nav.classList.toggle(CLS.darkNav, !scrolled);
        $$('[data-nav-item]', header).forEach((li) => li.classList.toggle(CLS.darkNavItem, !scrolled));
        $$('._item_1fb5v_139', header).forEach((li) => li.classList.toggle(CLS.darkTopItem, !scrolled));
      }
    };
    on(window, 'scroll', update, { passive: true });
    update();
    // mega menu: dropdown arrow rotates while hovered (menu itself is shown by CSS :hover)
    $$('[data-nav-item]', header).forEach((li) => {
      const icon = $('[data-dropdown-icon]', li);
      on(li, 'mouseenter', () => icon && icon.classList.add(CLS.dropdownActive));
      on(li, 'mouseleave', () => icon && icon.classList.remove(CLS.dropdownActive));
    });
    // mobile nav
    const mobileNav = $('[data-mobile-nav]');
    on(document, 'click', (e) => {
      if (e.target.closest('[data-open-mobile-nav]')) { mobileNav && mobileNav.classList.add(CLS.mobileNavShow); lockPage(true); }
      if (e.target.closest('[data-close-mobile-nav]')) { mobileNav && mobileNav.classList.remove(CLS.mobileNavShow); lockPage(false); }
      const sub = e.target.closest('[data-open-submenu]');
      if (sub) openModal('submenu-' + sub.getAttribute('data-open-submenu'));
    });
  }

  /* ---------- modals (search / login / language / filter / mobile submenus) ---------- */
  const openModals = new Set();
  /* 30 Dec 2026: the page behind an open panel stands still. A scroll bar that takes room keeps its place (html.od-gutter,
     theme-shopify.css), so nothing jumps sideways; the scroll position is never touched (the body is not taken out of the flow). */
  function lockPage(on) {
    const d = document.documentElement, b = document.body;
    if (on) {
      if (b.style.overflow !== 'hidden') {
        const bar = window.innerWidth - d.clientWidth;
        if (bar > 0) { d.classList.add('od-gutter'); if (!(window.CSS && CSS.supports && CSS.supports('scrollbar-gutter', 'stable'))) b.style.paddingInlineEnd = bar + 'px'; }
      }
      b.style.overflow = 'hidden';
    } else { b.style.overflow = ''; b.style.paddingInlineEnd = ''; d.classList.remove('od-gutter'); }
  }
  OD.lockPage = lockPage;
  /* OD.settled() resolves when no panel is moving any more: heavy work (drawing rows, reading the bag) waits for it */
  const CALM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let moveEnd = 0;
  const moving = (ms) => { if (!CALM.matches) moveEnd = Math.max(moveEnd, performance.now() + ms); };
  OD.settled = () => new Promise((ok) => { const left = moveEnd - performance.now(); if (left > 0) setTimeout(ok, left); else ok(); });
  function openModal(name) {
    const modal = $('[data-modal="' + name + '"]');
    const backdrop = $('[data-modal-backdrop="' + name + '"]');
    if (!modal) return;
    lockPage(true);
    if (!openModals.has(name)) moving(540);
    modal.classList.add(modal.getAttribute('data-show-class'));
    backdrop && backdrop.classList.add(backdrop.getAttribute('data-show-class'));
    openModals.add(name);
    if (name === 'search') { const i = $('[data-search-input]', modal); i && setTimeout(() => i.focus({ preventScroll: true }), 120); }
    document.dispatchEvent(new CustomEvent('od:modal:open', { detail: { name } }));
  }
  function closeModal(name) {
    const modal = $('[data-modal="' + name + '"]');
    const backdrop = $('[data-modal-backdrop="' + name + '"]');
    if (!modal) return;
    const was = openModals.delete(name);
    if (was) moving(500);
    modal.classList.remove(modal.getAttribute('data-show-class'));
    backdrop && backdrop.classList.remove(backdrop.getAttribute('data-show-class'));
    if (goBack && goBack.name === name) {
      const to = goBack.el, a = document.activeElement; goBack = null;
      if (canFocus(to) && (!a || a === document.body || modal.contains(a))) to.focus({ preventScroll: true });
    }
    if (!openModals.size && !($('[data-mobile-nav]') && $('[data-mobile-nav]').classList.contains(CLS.mobileNavShow))) lockPage(false);
    if (was) document.dispatchEvent(new CustomEvent('od:modal:close', { detail: { name } }));
  }
  OD.openModal = openModal; OD.closeModal = closeModal; OD.toast = toast; OD.$ = $; OD.$$ = $$; OD.on = on; OD.debounce = debounce; OD.CLS = CLS; OD.openModals = openModals;
  on(document, 'click', (e) => {
    const o = e.target.closest('[data-open-modal]');
    if (o) { e.preventDefault(); openModal(o.getAttribute('data-open-modal')); return; }
    const c = e.target.closest('[data-close-modal]');
    if (c) { closeModal(c.getAttribute('data-close-modal')); return; }
    const b = e.target.closest('[data-modal-backdrop]');
    if (b) closeModal(b.getAttribute('data-modal-backdrop'));
  });
  on(document, 'keydown', (e) => { if (e.key === 'Escape') Array.from(openModals).forEach(closeModal); });

  /* ---------- accordions (height-animated, plus/minus icon swap) ---------- */
  /* 30 Dec 2026: grid rows instead of a measured height (.od-unfold, theme-shopify.css): no jump of the space under the text, no
     height to correct afterwards. The side menu's groups move by assets/od-menu.css and keep the old way here. */
  function setAccordion(acc, open) {
    const btn = $('[data-accordion-toggle]', acc);
    const content = $('[data-accordion-content]', acc);
    const img = btn && $('img[data-icon-plus]', btn);
    if (!content) return;
    btn && btn.classList.toggle(CLS.accOpen, open);
    if (img) img.src = img.getAttribute(open ? 'data-icon-minus' : 'data-icon-plus');
    if (!content.closest('[data-side-menu]')) {
      if (!content.classList.contains('od-unfold')) {
        const box = document.createElement('div');
        box.className = 'od-unfold__in';
        while (content.firstChild) box.appendChild(content.firstChild);
        content.appendChild(box);
        ['height', 'overflow', 'transition', 'margin-bottom'].forEach((p) => content.style.removeProperty(p));
        content.classList.add('od-unfold');
        content.offsetHeight; // the state before the tap is the start of the movement
      }
      content.toggleAttribute('data-accordion-open', open);
      return;
    }
    if (open) {
      content.style.height = content.scrollHeight + 'px';
      content.style.marginBottom = '16px';
      content.setAttribute('data-accordion-open', '');
      const done = () => { if (content.hasAttribute('data-accordion-open')) content.style.height = 'auto'; content.removeEventListener('transitionend', done); };
      content.addEventListener('transitionend', done);
    } else {
      content.style.height = content.scrollHeight + 'px';
      requestAnimationFrame(() => { content.style.height = '0px'; content.style.marginBottom = '0px'; });
      content.removeAttribute('data-accordion-open');
    }
  }
  on(document, 'click', (e) => {
    const t = e.target.closest('[data-accordion-toggle]');
    if (!t) return;
    if (e.target.closest('a')) return;
    const acc = t.closest('[data-accordion]');
    const content = $('[data-accordion-content]', acc);
    setAccordion(acc, !content.hasAttribute('data-accordion-open'));
  });
  OD.setAccordion = setAccordion;

  /* ---------- category tree toggles (filter drawer) ---------- */
  on(document, 'click', (e) => {
    const t = e.target.closest('[data-tree-toggle]');
    if (!t) return;
    e.preventDefault();
    const row = t.closest('._level1_18lju_60, ._level2_18lju_97');
    const children = row && row.nextElementSibling && row.nextElementSibling.hasAttribute('data-tree-children') ? row.nextElementSibling : null;
    const open = !t.classList.contains(CLS.treeOpen);
    t.classList.toggle(CLS.treeOpen, open);
    if (children) children.hidden = !open;
    const acc = t.closest('[data-accordion]');
    const content = acc && $('[data-accordion-content]', acc);
    if (content && content.hasAttribute('data-accordion-open')) content.style.height = 'auto';
  });

  /* ---------- back to top ---------- */
  OD.setAccordion = setAccordion;
  function initBackToTop() {
    const btn = $('[data-back-to-top]');
    if (!btn) return;
    const update = () => btn.classList.toggle(CLS.backTopVisible, (window.scrollY || 0) > 800);
    on(window, 'scroll', update, { passive: true }); update();
    on(btn, 'click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  /* ---------- custom select (sort dropdown, contact topic, FAQ category) ---------- */
  /* the list opens and closes softly (30 Dec 2026): it fades away before it is hidden */
  function showList(list, show) {
    if (!list) return;
    clearTimeout(list._t); list.classList.remove('is-bye');
    if (show || list.hidden || CALM.matches) { list.hidden = !show; return; }
    list.classList.add('is-bye');
    list._t = setTimeout(() => { list.hidden = true; list.classList.remove('is-bye'); }, 180);
  }
  on(document, 'click', (e) => {
    const opt = e.target.closest('[data-select-options] li');
    let box = e.target.closest('[data-select]');
    let list = null;
    if (opt) {
      list = opt.closest('[data-select-options]');
      box = box || (list.parentElement && list.parentElement.querySelector('[data-select]'));
    }
    $$('[data-select].' + CLS.selectOpen).forEach((b) => { if (b !== box) { b.classList.remove(CLS.selectOpen); const l = b.parentElement.querySelector('[data-select-options]'); showList(l, false); } });
    if (!box) return;
    if (!list) list = box.parentElement.querySelector('[data-select-options]');
    if (opt) {
      const value = opt.getAttribute('data-value') != null ? opt.getAttribute('data-value') : opt.textContent.trim();
      const label = $('[data-select-label]', box);
      if (label) { label.textContent = opt.textContent.trim(); label.classList.remove('_placeholder_9l1c3_76'); label.classList.add('_value_9l1c3_91'); }
      const input = box.parentElement.querySelector('input[type=hidden]');
      if (input) { input.value = value; input.dispatchEvent(new Event('change', { bubbles: true })); }
      box.classList.remove(CLS.selectOpen); showList(list, false);
      box.dispatchEvent(new CustomEvent('od:select', { detail: { value, label: opt.textContent.trim() }, bubbles: true }));
      return;
    }
    const open = !box.classList.contains(CLS.selectOpen);
    box.classList.toggle(CLS.selectOpen, open);
    showList(list, open);
  });

  /* ---------- swipers ---------- */
  function initSwipers(root) {
    if (typeof Swiper === 'undefined') return;
    const rtl = !!OD.rtl;
    const CHEVRON = '<svg class="swiper-navigation-icon" width="11" height="20" viewBox="0 0 11 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M0.38296 20.0762C0.111788 19.805 0.111788 19.3654 0.38296 19.0942L9.19758 10.2796L0.38296 1.46497C0.111788 1.19379 0.111788 0.754138 0.38296 0.482966C0.654131 0.211794 1.09379 0.211794 1.36496 0.482966L10.4341 9.55214C10.8359 9.9539 10.8359 10.6053 10.4341 11.007L1.36496 20.0762C1.09379 20.3474 0.654131 20.3474 0.38296 20.0762Z" fill="currentColor"></path></svg>';
    $$('[data-swiper]', root).forEach((el) => {
      if (el.swiper) return;
      // arrows may sit outside the swiper (wrapper .od-carousel) so they can hang over the container edges
      const nav = (sel) => $(sel, el) || (el.parentElement && el.parentElement.classList.contains('od-carousel') ? $(sel, el.parentElement) : null);
      $$('.swiper-button-prev, .swiper-button-next', el.parentElement && el.parentElement.classList.contains('od-carousel') ? el.parentElement : el).forEach((b) => { if (!b.children.length) b.innerHTML = CHEVRON; });
      const kind = el.getAttribute('data-swiper');
      const common = { speed: 300, spaceBetween: 30 };
      let opts = {};
      if (kind === 'hero') {
        const slides = $$('.swiper-slide', el).length;
        opts = { slidesPerView: 1, loop: slides > 1, autoplay: slides > 1 ? { delay: parseInt(el.getAttribute('data-autoplay') || '5500', 10), disableOnInteraction: false } : false, pagination: { el: $('.swiper-pagination', el), clickable: true } };
        if (el.getAttribute("data-effect") === "fade") { opts.effect = "fade"; opts.fadeEffect = { crossFade: true }; opts.speed = parseInt(el.getAttribute("data-speed") || "1400", 10); }
      } else if (kind === 'cards') {
        // mobile (round 6): ~2.3 cards so the third peeks in, thin line under the row (od-carousel CSS)
        opts = { slidesPerView: 5, breakpoints: { 0: { slidesPerView: 2.3, spaceBetween: 10 }, 480: { slidesPerView: 2.3, spaceBetween: 12 }, 768: { slidesPerView: 4 }, 1024: { slidesPerView: 4 }, 1280: { slidesPerView: 5 } },
          navigation: { nextEl: nav('.swiper-button-next'), prevEl: nav('.swiper-button-prev') }, watchOverflow: true };
      } else if (kind === 'reels') {
        // Omarieden Reels tiles (round 8): 6 per row on desktop (setting 4-7), 2.3 on mobile with the thin line, arrows like the product sliders
        const per = parseInt(el.getAttribute('data-per-row') || '6', 10);
        opts = { slidesPerView: per, spaceBetween: 12, breakpoints: { 0: { slidesPerView: 2.3, spaceBetween: 10 }, 768: { slidesPerView: Math.min(per, 4), spaceBetween: 12 }, 1024: { slidesPerView: per, spaceBetween: 12 } },
          navigation: { nextEl: nav('.swiper-button-next'), prevEl: nav('.swiper-button-prev') }, watchOverflow: true };
      } else if (kind === 'product') {
        opts = { slidesPerView: 1, navigation: { nextEl: $('.swiper-button-next', el), prevEl: $('.swiper-button-prev', el) }, pagination: { el: $('.swiper-pagination', el), clickable: true }, watchOverflow: true };
      } else if (kind === 'space') {
        opts = { slidesPerView: 1, loop: true, navigation: { nextEl: $('.swiper-button-next', el), prevEl: $('.swiper-button-prev', el) } };
      } else if (kind === 'looks') {
        const cols = parseInt(el.getAttribute('data-columns') || '3', 10);
        opts = { slidesPerView: 1, spaceBetween: 16, breakpoints: { 0: { slidesPerView: 1 }, 768: { slidesPerView: cols } },
          navigation: { nextEl: $('.swiper-button-next', el), prevEl: $('.swiper-button-prev', el) }, watchOverflow: true };
      } else if (kind === 'trending') {
        // original: 2.5 cards visible on desktop (slide width 289.2px inside the 768px column)
        opts = { slidesPerView: 2.5, spaceBetween: 30, breakpoints: { 0: { slidesPerView: 1.2 }, 768: { slidesPerView: 2 }, 1024: { slidesPerView: 2.5 } },
          navigation: { nextEl: el.parentElement.querySelector('.trending-swiper-button-next-custom'), prevEl: el.parentElement.querySelector('.trending-swiper-button-prev-custom') }, watchOverflow: true };
      }
      const sw = new Swiper(el, Object.assign({}, common, opts));
      // phones: a thin line under the row shows where you are (17 Dec 2026, replaces the dots; hidden from 768px by CSS)
      if (kind === 'cards' || kind === 'reels') {
        const line = nav('.swiper-pagination');
        if (line) {
          line.classList.add('od-line'); line.setAttribute('aria-hidden', 'true'); line.innerHTML = '<i></i>';
          const draw = () => {
            const n = sw.slides.length || 1, per = Number(sw.params.slidesPerView) || 1, w = Math.max(0.12, Math.min(1, per / n));
            line.classList.toggle('is-locked', per >= n);
            line.firstChild.style.width = (w * 100) + '%';
            line.firstChild.style.insetInlineStart = (Math.max(0, Math.min(1, sw.progress || 0)) * (1 - w) * 100) + '%';
          };
          sw.on('progress', draw); sw.on('resize', draw); sw.on('breakpoint', draw); draw();
        }
      }
      if (!rtl) { /* swiper adds swiper-rtl automatically from dir */ }
      el.classList.add('swiper-backface-hidden');
      return sw;
    });
  }
  OD.initSwipers = initSwipers;

  /* ---------- product card helpers (swatch → image) ---------- */
  on(document, 'click', (e) => {
    const sw = e.target.closest('[data-card-swatch]');
    if (!sw) return;
    e.preventDefault(); e.stopPropagation();
    const card = sw.closest('[data-product-card]');
    $$('[data-card-swatch]', card).forEach((b) => { b.classList.remove(CLS.swatchSelected); b.setAttribute('aria-pressed', 'false'); });
    sw.classList.add(CLS.swatchSelected); sw.setAttribute('aria-pressed', 'true');
    if (card && card.hasAttribute('data-od-card')) return; // od-card.js swaps the photos per colour (round 9)
    const img = $('[data-card-image]', card);
    const src = sw.getAttribute('data-image');
    if (img && src) { img.removeAttribute('srcset'); img.src = src; }
  });

  /* ---------- wishlist (browser storage, per device) ----------
     13 Dec 2026: signed-in customers' wishlists are saved to their account (Cloudflare program omarieden-returns through
     the Shopify App Proxy, /apps/returns/wishlist), so they follow the customer to every device and the team sees them
     (customer metafield custom.wishlist + monitor page Wishlists). Guests keep the device-only list. Switch: Theme
     settings > Wishlist. A change made on this device is marked dirty until the program has it, so it is never lost.
     24 Dec 2026: an entry remembers the exact piece: { handle, id: product, colour, v: variant, size, from, at }.
       size filled = that size, v = its variant. size '' = any size, v = the first variant of the colour (the same id on the
       English and the Arabic site, so one colour with two names is one piece). One row per product + colour + size.
       Entries saved before have no v / size: any size; without a colour they stand for every colour of the product.
       from = bag | product | card | quick (quick view). The drawer and the wishlist page are drawn by assets/od-card.js. */
  const WL_KEY = 'od_wishlist' + (OD.customerId ? '_' + OD.customerId : '');
  const WL_SYNC = !!(OD.customerId && OD.wlSync);
  const WL_DIRTY = WL_KEY + '_dirty', WL_SEEN = WL_KEY + '_synced';
  let wlPushT = 0, wlRev = 0;
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
  const lc = (s) => String(s == null ? '' : s).trim().toLowerCase();
  function wlGet() { try { const l = JSON.parse(localStorage.getItem(WL_KEY) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  /* o.quiet = came from the account, nothing to send back; o.silent = not a shopper action (analytics); o.edit = other colour / size of a row */
  function wlSet(list, o) {
    o = o || {};
    try { localStorage.setItem(WL_KEY, JSON.stringify(list)); } catch (e) {}
    wlRev++;
    if (WL_SYNC && !o.quiet) { lsSet(WL_DIRTY, '1'); clearTimeout(wlPushT); wlPushT = setTimeout(wlPush, 700); }
    if (o.quiet || o.silent) list.__sync = true;
    if (o.edit) list.__edit = true;
    document.dispatchEvent(new CustomEvent('od:wishlist', { detail: list }));
  }
  const wlRow = (i) => ({ handle: i.handle, id: i.id || '', colour: i.colour === '' ? null : i.colour, v: i.v || '', size: i.size || '', from: i.from || '', at: i.at });
  function wlPush() {
    const rev = wlRev;
    fetch('/apps/returns/wishlist', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ f: 2, seen: Number(lsGet(WL_SEEN)) || 0, list: wlGet() }) })
      .then((r) => r.json()).then((j) => {
        if (!j || !j.ok || rev !== wlRev) return; // changed again meanwhile: the next send clears the mark
        lsSet(WL_DIRTY, null); lsSet(WL_SEEN, String(j.t || Date.now()));
        if (Array.isArray(j.list)) wlSet(j.list.map(wlRow), { quiet: true }); // a piece came back from the bag on another device
      }).catch(() => {});
  }
  const wlSameColour = (a, b) => !!(a.v && a.v === b.v) || lc(a.colour) === lc(b.colour);
  function wlSame(a, b) {
    if (a.handle !== b.handle || !!a.size !== !!b.size) return false;
    if (a.size && a.v && b.v) return a.v === b.v;
    return wlSameColour(a, b) && lc(a.size) === lc(b.size);
  }
  function wlUnion(a, b) {
    const out = [];
    a.concat(b).forEach((i) => { if (i && i.handle && !out.some((x) => wlSame(x, i))) out.push(i); });
    return out.filter((i) => i.size || !out.some((x) => x.size && x.handle === i.handle && wlSameColour(x, i)));
  }
  function wlBoot() {
    if (!WL_SYNC) return Promise.resolve();
    const rev = wlRev;
    return fetch('/apps/returns/wishlist', { credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then((r) => r.json()).then((j) => {
        if (!j || !j.ok || !Array.isArray(j.list)) return;
        const server = j.list.map(wlRow);
        let guest = []; try { guest = JSON.parse(lsGet('od_wishlist') || '[]'); } catch (e) {}
        const local = wlGet();
        let list, push = false;
        if (lsGet(WL_DIRTY)) { list = local; push = true; }
        else if (rev !== wlRev) return;
        else if (!lsGet(WL_SEEN)) { list = wlUnion(server, local); push = list.length !== server.length; }
        else list = server;
        if (guest.length) { list = wlUnion(list, guest); push = true; lsSet('od_wishlist', null); }
        if (push) lsSet(WL_DIRTY, '1'); else lsSet(WL_SEEN, String(j.t || Date.now()));
        wlSet(list, { quiet: true });
        if (push) wlPush();
      }).catch(() => {});
  }
  /* does a row belong to this colour of this product? ids = the variants of the colour (known from the product data in the page) */
  const wlInColour = (i, handle, colour, ids) => i.handle === handle && ((!i.v && !i.colour) || !colour || lc(i.colour) === lc(colour) || !!(i.v && ids && ids.indexOf(i.v) > -1));
  /* v given (product page) = that size or an any-size row; not given (cards) = any row of the colour */
  const wlHit = (i, handle, colour, o) => wlInColour(i, handle, colour, o.ids) && (o.v == null || !i.size || i.v === String(o.v));
  function wlHas(handle, colour, o) { return wlGet().some((i) => wlHit(i, handle, colour || '', o || {})); }
  /* adds one row; a size replaces the any-size row of its colour. Returns false when the piece is already there */
  function wlAdd(e, ids, o) {
    let list = wlGet();
    if (list.some((i) => wlSame(i, e))) return false;
    if (e.size) list = list.filter((i) => i.size || !(i.v || i.colour || !e.colour) || !wlInColour(i, e.handle, e.colour || '', ids));
    list.push({ handle: e.handle, id: e.id || '', colour: e.colour || '', v: e.v ? String(e.v) : '', size: e.size || '', from: e.from || '', at: Date.now() });
    wlSet(list, o);
    return true;
  }
  const wlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /* "OS", "U", "One size" ... are no sizes to name in a message */
  const noSize = (s) => /^(default title|o\/?s|n\/?s|u|tu|uni|unique|one[ -]?size|free[ -]?size|no size|n\/?a|مقاس واحد|مقاس موحد)$/i.test(String(s == null ? '' : s).trim());
  function wlToast(title, colour, size) {
    const T = OD.t;
    let first = false; try { first = !sessionStorage.getItem('od_wl_hint'); } catch (e) {}
    first = first && !OD.customerId && OD.wlSync;
    if (first) { try { sessionStorage.setItem('od_wl_hint', '1'); } catch (e) {} }
    toastItem({ head: T.addedToWishlist, title, colour, size: noSize(size) ? '' : size, go: 'wishlist', note: first ? T.wlSignIn : '' });
  }
  /* o: ids, v (product page: the selected variant), size (only when the shopper picked one), label (size as shown), from */
  function wlToggle(handle, id, colour, o) {
    colour = colour || ''; o = o || {};
    const list = wlGet(), has = list.some((i) => wlHit(i, handle, colour, o));
    if (has) { wlSet(list.filter((i) => !wlHit(i, handle, colour, o))); toast(OD.t.removedFromWishlist); return false; }
    wlAdd({ handle, id, colour, v: o.size ? o.v : (o.ids && o.ids[0]), size: o.size || '', from: o.from || 'card' }, o.ids);
    wlToast(o.title, colour, o.size ? o.label || o.size : '');
    return true;
  }
  /* bag > "Move to wishlist": el carries the exact piece */
  function wlFromBag(el) {
    const a = (n) => el.getAttribute(n) || '', e = { handle: a('data-handle'), id: a('data-product-id'), colour: a('data-colour'), v: a('data-variant-id'), size: a('data-size'), from: 'bag' };
    if (!e.handle) return;
    wlAdd(e, [e.v]);
    let title = a('data-title'); // else the name written on the same bag line
    for (let n = el.parentElement; n && !title && n !== document.body; n = n.parentElement) { const l = $$('a[href*="/products/"]', n).find((x) => x.textContent.trim()); if (l) title = l.textContent.trim(); }
    wlToast(title, e.colour, e.size);
  }
  /* another colour / size for one row (wishlist drawer + page); the row it becomes may exist already */
  function wlEdit(old, now, o) {
    const at = (l) => l.findIndex((i) => wlSame(i, old));
    let list = wlGet(); if (at(list) < 0) return;
    now = Object.assign({}, list[at(list)], now);
    if (list.some((i) => !wlSame(i, old) && wlSame(i, now))) list = list.filter((i) => !wlSame(i, old));
    else list[at(list)] = now;
    wlSet(list, Object.assign({ edit: true }, o));
  }
  function wlDrop(e) { const l = wlGet(), n = l.filter((i) => !wlSame(i, e)); if (n.length !== l.length) wlSet(n); }
  /* the shopper put a piece in the bag, from anywhere (24 Dec 2026): that size leaves the wishlist, and so does an any-size row of its
     colour. Called by OD.addToCart only: the shared bag (od-bag.js) and the gift script add with their own requests */
  function wlBought(vid, data) {
    vid = String(vid);
    const x = ((data && data.items) || []).find((i) => String(i.variant_id || i.id) === vid) || {}, ids = bcSame[vid] || [vid];
    const c = (x.options_with_values || []).find((o) => /^(colou?r|اللون|لون)$/i.test(String(o.name || '').trim())), colour = c ? lc(c.value) : '';
    const list = wlGet(), left = list.filter((i) => !(i.size ? i.v === vid : (i.v ? ids.indexOf(i.v) > -1 : i.handle === x.handle && (i.colour ? !!colour && lc(i.colour) === colour : !colour))
      || (!i.size && i.v && i.handle === x.handle && !!colour && lc(i.colour) === colour)));
    if (left.length !== list.length) wlSet(left);
  }
  /* pieces that stayed in the bag for too long (Theme settings > Wishlist). Signed in: the program has already put them in the
     account list, read it again. Guest: true only when they are really stored, the bag line is removed after that. */
  function wlBack(rows, stored) {
    if (stored && WL_SYNC) return wlBoot();
    rows.forEach((e) => wlAdd(e, e.ids || [e.v], { silent: true }));
    const l = wlGet(); return rows.every((e) => l.some((i) => wlSame(i, e)));
  }
  /* colour of a heart: its own data-wishlist-colour, else the colour its card is showing right now */
  function wlColourOf(el) {
    const own = el.getAttribute('data-wishlist-colour');
    if (own != null) return own;
    const card = el.closest('[data-product-card]');
    return card ? (card.getAttribute('data-color-value') || '') : '';
  }
  /* variants of the colour a card shows, from the card's own JSON */
  function wlIdsOf(el, colour) {
    const card = el.closest('[data-product-card]'); if (!card) return null;
    if (card.__wlj === undefined) { const s = $('script[data-card-json]', card); try { card.__wlj = s ? JSON.parse(s.textContent) : null; } catch (e) { card.__wlj = null; } }
    const d = card.__wlj; if (!d || !Array.isArray(d.variants)) return null;
    const k = (d.options || []).findIndex((o) => o && (o.name === d.color || /^(colou?r|اللون|لون)$/i.test(String(o.name || '').trim())));
    return d.variants.filter((v) => k < 0 || !colour || v['option' + (k + 1)] === colour).map((v) => String(v.id));
  }
  function wlPaint(root) {
    const list = wlGet(), known = new Set(list.map((i) => i.handle));
    $$('[data-wishlist-toggle]', root).forEach((el) => {
      const img = $('img', el), h = el.getAttribute('data-wishlist-handle'), c = wlColourOf(el);
      const active = known.has(h) && (list.some((i) => wlHit(i, h, c, {})) || list.some((i) => i.v && i.handle === h) && list.some((i) => wlHit(i, h, c, { ids: wlIdsOf(el, c) })));
      el.classList.toggle('is-active', active);
      if (img) img.src = active ? OD.assets.wishlistFilled : OD.assets.wishlist;
    });
  }
  on(document, 'click', (e) => {
    const t = e.target.closest('[data-wishlist-toggle]');
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    const c = wlColourOf(t), ids = wlIdsOf(t, c) || undefined, card = t.closest('[data-product-card]'), name = card && $('[data-card-name-link]', card);
    const title = t.getAttribute('data-wishlist-title') || (card && card.__wlj && card.__wlj.title) || (name ? name.textContent.trim() : '');
    if (wlToggle(t.getAttribute('data-wishlist-handle'), t.getAttribute('data-wishlist-id'), c, { ids, title, from: 'card' })) heartPop(t);
  });
  /* the heart that was just filled swells once (.od-pop, theme-shopify.css) */
  function heartPop(el) {
    const img = el && $('img', el); if (!img) return;
    img.classList.remove('od-pop'); img.offsetWidth; img.classList.add('od-pop');
    setTimeout(() => img.classList.remove('od-pop'), 600);
  }
  OD.heartPop = heartPop;
  on(document, 'od:wishlist', () => wlPaint(document));
  wlBoot();
  OD.wishlist = { get: wlGet, set: wlSet, has: wlHas, toggle: wlToggle, paint: wlPaint };
  OD.wlAdd = wlAdd; OD.wlFromBag = wlFromBag; OD.wlEdit = wlEdit; OD.wlDrop = wlDrop; OD.wlBack = wlBack; OD.wlSame = wlSame;

  /* ---------- cart ---------- */
  async function cartRequest(url, body) {
    let r, data;
    try {
      r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
      data = await r.json();
    } catch (e) { throw new TypeError(OD.t.cartError); } // no connection: our own words, not the browser's "Failed to fetch"
    if (!r.ok) throw new Error(data.description || data.message || OD.t.cartError);
    if (OD.bagClock) OD.bagClock.after(url, data); // how long a piece has been in the bag (snippets/bag-time.liquid)
    return data;
  }
  function setCartCount(n) {
    $$('[data-cart-count]').forEach((el) => (el.textContent = n));
    $$('[data-cart-count-wrap]').forEach((el) => { el.style.setProperty('display', n > 0 ? 'flex' : 'none', 'important'); });
    OD.cartCount = n;
  }
  /* the number on the bag icon jumps once after an add */
  function bumpCount() {
    $$('[data-cart-count-wrap]').forEach((el) => { el.classList.remove('od-bump'); el.offsetWidth; el.classList.add('od-bump'); setTimeout(() => el.classList.remove('od-bump'), 500); });
  }
  /* what was added, in words, from the answer of /cart/add.js (page language). eu = brand label -> the size the page shows */
  function addedPiece(data, variantId, eu) {
    const x = ((data && data.items) || [data || {}]).find((i) => String(i.variant_id || i.id) === String(variantId)) || {};
    const opts = x.product_has_only_default_variant ? [] : x.options_with_values || [], c = opts.find((o) => /colou?r|اللون|^لون$/i.test(String(o.name || '').trim()));
    const size = opts.filter((o) => o !== c && !noSize(o.value)).map((o) => (eu ? eu(o.value) : o.value)).filter((s) => !noSize(s)).join(' / ');
    return { title: x.product_title || '', size, colour: c && !/^default title$/i.test(c.value) ? c.value : '' };
  }
  /* ---------- pre-order (10 Nov 2026): pay now, ship later ----------
     A pre-order line carries the line item property "Pre-order" = the dispatch text ("Dispatches by 15 December 2026").
     addToCart(id, qty, po): po = { on, text } from the product data (product page, quick add) adds it at once;
     po = false means "known, not a pre-order"; po left out = unknown (Shop the Look, cart trending "+", JS cards):
     the product is looked up through sections/od-preorder.liquid after the add and the line is updated. */
  const PO_KEY = 'Pre-order';
  const poCache = {};
  function poLookup(handle) {
    if (!handle || !OD.preorder) return Promise.resolve(null);
    if (!(handle in poCache)) {
      const root = String(OD.rootUrl || '/').replace(/\/?$/, '/');
      poCache[handle] = fetch(root + 'products/' + encodeURIComponent(handle) + '?section_id=od-preorder', { headers: { Accept: 'text/html' } })
        .then((r) => (r.ok ? r.text() : ''))
        .then((html) => { const m = html.match(/<script[^>]*data-po-json[^>]*>([\s\S]*?)<\/script>/); try { return m ? JSON.parse(m[1]) : null; } catch (e) { return null; } })
        .catch(() => null);
    }
    return poCache[handle];
  }
  /* ---------- barcode on the order line (20 Nov 2026) ----------
     Every bag line carries the hidden line item property "_Barcode" = the variant barcode, so the team sees it under the SKU
     on the order page in Shopify admin. The leading underscore keeps it out of the checkout; the bag, the emails and the
     packing slip do not print it. The barcode comes from the product data already in the page (product page json, card json);
     when the variant is not known there (Shop the Look, some JS cards) the product is read once after the add and the line is updated.
     Switch: Theme settings > Order details. */
  const BC_KEY = '_Barcode';
  const bcMap = {};     // variant id -> barcode ('' = the variant has none)
  const bcFetch = {};   // handle -> promise
  const bcSame = {};    // variant id -> all variants of its colour, in product order (wishlist)
  function bcLearn(p) {
    const vs = (p && p.variants) || [], k = ((p && p.options) || []).findIndex((o) => /^(colou?r|اللون|لون)$/i.test(String((o && o.name) || o || '').trim())), by = {};
    vs.forEach((v) => { if (v && v.id != null) (by[k < 0 ? '' : v['option' + (k + 1)] != null ? v['option' + (k + 1)] : (v.options || [])[k]] ||= []).push(String(v.id)); });
    Object.keys(by).forEach((c) => by[c].forEach((id) => { bcSame[id] = by[c]; }));
    ((p && p.variants) || []).forEach((v) => { if (v && v.id != null && 'barcode' in v) bcMap[String(v.id)] = v.barcode ? String(v.barcode).trim() : ''; });
  }
  function bcKnown(variantId) {
    const k = String(variantId);
    if (!(k in bcMap)) { // card json blobs that were never opened (bag "Trending now", sliders)
      $$('script[data-card-json]:not([data-bc]), script[data-product-json]:not([data-bc])').forEach((n) => { n.setAttribute('data-bc', ''); try { bcLearn(JSON.parse(n.textContent)); } catch (e) { /* skip */ } });
    }
    return k in bcMap ? bcMap[k] : null;
  }
  function bcLookup(variantId, handle) {
    const known = bcKnown(variantId);
    if (known !== null || !handle) return Promise.resolve(known || '');
    if (!(handle in bcFetch)) {
      const root = String(OD.rootUrl || '/').replace(/\/?$/, '/');
      bcFetch[handle] = fetch(root + 'products/' + encodeURIComponent(handle) + '.js', { headers: { Accept: 'application/json' } })
        .then((r) => (r.ok ? r.json() : null)).then((p) => { bcLearn(p); }).catch(() => {});
    }
    return bcFetch[handle].then(() => bcMap[String(variantId)] || '');
  }
  OD.bcLearn = bcLearn; OD.bcKey = BC_KEY;
  /* after an add: lines that still miss the pre-order note (unknown product) or the barcode get them in ONE change request */
  async function lineFix(data, needPo) {
    const items = (data && data.items) || [];
    let done = 0;
    for (const it of items) {
      const props = Object.assign({}, it.properties || {});
      let changed = false;
      if (needPo && OD.preorder && !props[PO_KEY]) {
        const info = await poLookup(it.handle);
        if (info && info.on && !info.closed) { props[PO_KEY] = info.text; changed = true; }
      }
      if (OD.barcodeLine && !props[BC_KEY]) {
        const bc = await bcLookup(it.variant_id || it.id, it.handle);
        if (bc) { props[BC_KEY] = bc; changed = true; }
      }
      if (!changed) continue;
      try {
        await cartRequest(OD.cartChangeUrl + '.js', { id: it.key, quantity: it.quantity, properties: props });
        it.properties = props;
        done++;
      } catch (e) { /* this line stays as it is, the others go on */ }
    }
    return done;
  }
  /* 21 Nov 2026: the WHOLE bag. A line that was put in the bag before the barcode build went live (20 Nov), or that came from
     a page left open or another device, has no barcode, and the add above only completes the line it just added. So every page
     load checks the bag once and completes the lines that miss it (one change request per line, in the background).
     Event od:cart:healed tells the bag drawer and the bag page to draw the lines again (their keys change with the property). */
  let bagHealing = null;
  function bagHeal() {
    if (!OD.barcodeLine || !OD.cartUrl) return Promise.resolve(0);
    if (bagHealing) return bagHealing;
    bagHealing = (async () => {
      let n = 0;
      try {
        const cart = await fetch(OD.cartUrl + '.js', { cache: 'no-store', headers: { Accept: 'application/json' } }).then((r) => r.json());
        const miss = ((cart && cart.items) || []).filter((it) => !it.gift_card && !(it.properties && it.properties[BC_KEY]));
        if (miss.length) n = await lineFix({ items: miss }, false);
      } catch (e) { /* the bag stays as it is */ }
      bagHealing = null;
      if (n) document.dispatchEvent(new CustomEvent('od:cart:healed', { detail: { lines: n } }));
      return n;
    })();
    return bagHealing;
  }
  OD.bagHeal = bagHeal;
  OD.poLookup = poLookup; OD.poKey = PO_KEY;
  /* the cart does not open any more (29 Dec 2026): the button shows a tick (setDone), a message names the piece */
  async function addToCart(variantId, quantity, po, o) {
    const line = { id: variantId, quantity: quantity || 1 };
    const props = {};
    if (po && po.on && po.text) props[PO_KEY] = po.text;
    if (OD.barcodeLine) { const bc = bcKnown(variantId); if (bc) props[BC_KEY] = bc; }
    if (Object.keys(props).length) line.properties = props;
    const data = await cartRequest(OD.cartAddUrl + '.js', { items: [line] });
    if ((po === undefined && OD.preorder) || OD.barcodeLine) { try { await lineFix(data, po === undefined); } catch (e) { /* the line stays without the note */ } }
    try { bcKnown(variantId); wlBought(variantId, data); } catch (e) { /* the wishlist stays as it is */ }
    toastItem(Object.assign({ head: OD.t.addedToCart, go: 'cart' }, addedPiece(data, variantId, o && o.eu)));
    setCartCount((OD.cartCount || 0) + (quantity || 1));
    bumpCount();
    // the cart drawer draws itself again in the background and corrects the count
    document.dispatchEvent(new CustomEvent('od:cart:add', { detail: { data } }));
    if (!OD.cartDrawer) {
      try { const cart = await fetch(OD.cartUrl + '.js', { headers: { Accept: 'application/json' } }).then((r) => r.json()); setCartCount(cart.item_count); return cart; } catch (e) { /* ignore */ }
    }
    return data;
  }
  /* button feedback (29 Dec 2026): thin ring while it works, then a drawn tick (setDone), then the text again. The text stays in place
     (invisible), so the size never changes; the button takes no second tap until the text is back. */
  function setLoading(btn, on) {
    if (!btn) return;
    if (on) {
      if (btn.classList.contains('od-busy')) return;
      const sp = document.createElement('span');
      sp.className = 'od-btn-spinner';
      sp.style.color = getComputedStyle(btn).color; // .od-busy hides the text by making it transparent
      sp.innerHTML = '<span class="od-ring" aria-hidden="true"></span>';
      btn._foc = document.activeElement === btn; btn._off = false; busyLast = btn;
      btn.classList.add('od-busy');
      btn.setAttribute('aria-busy', 'true');
      btn.disabled = true;
      btn.appendChild(sp);
    } else {
      clearTimeout(btn._done);
      btn.classList.remove('od-busy', 'od-done');
      btn.removeAttribute('aria-busy');
      btn.disabled = !!btn._off;
      const sp = btn.querySelector('.od-btn-spinner');
      sp && sp.remove();
      if (btn._foc && !btn.disabled && document.activeElement === document.body) btn.focus({ preventScroll: true }); // a disabled button loses the focus
      btn._foc = false;
    }
  }
  function setDone(btn, ms) {
    if (!btn) return;
    setLoading(btn, true);
    btn.classList.add('od-done'); btn.removeAttribute('aria-busy');
    btn.querySelector('.od-btn-spinner').innerHTML = '<svg class="od-tick" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="11"/><path d="M8.5 13.4l3.2 3.2 6-6.6"/></svg>';
    clearTimeout(btn._done);
    btn._done = setTimeout(() => setLoading(btn, false), ms || 1700);
  }
  /* new text / state for a button that may be busy (product page: another size was picked meanwhile) */
  function btnState(btn, text, off) {
    if (btn.classList.contains('od-done')) setLoading(btn, false);
    const sp = btn.querySelector('.od-btn-spinner');
    btn.textContent = text;
    if (sp) { btn.appendChild(sp); btn._off = off; } else btn.disabled = off;
  }
  OD.setDone = setDone;
  OD.addToCart = addToCart; OD.setCartCount = setCartCount; OD.cartRequest = cartRequest; OD.setLoading = setLoading;
  on(document, 'click', async (e) => {
    const b = e.target.closest('[data-add-to-cart]');
    if (!b) return;
    e.preventDefault();
    const id = b.getAttribute('data-variant-id') || (b.form && b.form.querySelector('[name=id]') && b.form.querySelector('[name=id]').value);
    if (!id) return toast(OD.t.cartError, 'error');
    // product page button: data-po-text = the dispatch text ("" = not a pre-order); no attribute = unknown
    const pt = b.getAttribute('data-po-text');
    const po = pt === null ? undefined : (pt ? { on: true, text: pt } : false);
    if (b.classList.contains('od-busy')) return;
    const root = b.closest('[data-product-root]');
    setLoading(b, true);
    try { await addToCart(id, 1, po, { eu: (s) => (root && OD.sizeEU ? OD.sizeEU(root, s) : s) }); setDone(b); }
    catch (err) { setLoading(b, false); toast(err.message, 'error'); }
  });

  OD.wlToggle = wlToggle; OD.wlHas = wlHas; OD.wlPaint = wlPaint; OD.wlGet = wlGet;
  /* ---------- search overlay (predictive) ---------- */
  /* 8 Dec 2026: colours switched off for the website, for products read in the browser (search popup, wishlist) */
  const hcCache = {};
  function hcLookup(handle) {
    if (!OD.colourHide || !handle) return Promise.resolve([]);
    if (!hcCache[handle]) hcCache[handle] = fetch(ROOT + 'products/' + encodeURIComponent(handle) + '?section_id=od-hidden-colours', { headers: { Accept: 'text/html' } }).then((r) => (r.ok ? r.text() : '')).then((t) => { const m = t.match(/data-hc-json>([^<]*)</); return m ? JSON.parse(m[1]) : []; }).catch(() => []);
    return hcCache[handle];
  }
  const fullProduct = (handle) => Promise.all([fetch(ROOT + 'products/' + handle + '.js', { headers: { Accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null), hcLookup(handle)]).then((a) => { if (a[0]) a[0].hidden = a[1] || []; return a[0]; });
  OD.fullProduct = fullProduct;
  OD.hcLookup = hcLookup;
  function cardHTML(p) {
    const img = p.featured_image || (p.image && p.image.src) || p.image || OD.assets.fallback;
    const price = p.price != null ? (typeof p.price === 'number' ? formatMoney(p.price) : String(p.price).replace(/[^\d.,]/g, '')) : '';
    const color = p.options ? p.options.find((o) => /colou?r|لون/i.test(o.name || o)) : null;
    const values = color && color.values ? color.values : [];
    const swatches = values.map((v, i) => '<button type="button" title="' + v + '" aria-label="' + v + '" aria-pressed="' + (i === 0) + '" class="_swatch_13l1w_280 ' + (i === 0 ? CLS.swatchSelected : '') + ' " style="background: ' + (OD.swatchColor ? OD.swatchColor(v, p.swatches) : String(v).toLowerCase()) + ';"></button>').join('');
    return '<div class="_new_in_trend_card_13l1w_130" data-product-card data-handle="' + p.handle + '">' +
      '<div class="_new_in_trend_card__innercard_13l1w_181">' +
      '<div class="_new_in_trend_card__innercard__wishlist_with_new_13l1w_196"><div class="_globalImg_1tf1q_38 _wishlistIcon_13l1w_356" data-wishlist-toggle data-wishlist-handle="' + p.handle + '" data-wishlist-id="' + p.id + '"><img alt="' + (p.title || '') + '" src="' + OD.assets.wishlist + '"></div><div></div></div>' +
      '<a href="' + (p.url || (ROOT + 'products/' + p.handle)) + '" class="_globalImg_1tf1q_38 _new_in_trend_card__innercard_thumbnel_13l1w_206" style="display:block"><img alt="' + (p.title || '') + '" src="' + img + '" data-card-image></a></div>' +
      '<div class="' + (OD.rtl ? '_new_in_trend_card__detailsRtl_13l1w_220' : '_new_in_trend_card__detailsLtr_13l1w_215') + ' _new_in_trend_card__product_details_13l1w_224">' +
      '<div class="' + (OD.rtl ? '_new_in_trend_card__colorsRtl_13l1w_139' : '_new_in_trend_card__colorsLtr_13l1w_139') + '">' + swatches + '</div>' +
      '<p class="_new_in_trend_card__product_details__brand_13l1w_231">' + (p.vendor ? '<a class="od-brand-link" href="' + OD.vendorUrl(p.vendor) + '">' + p.vendor + '</a>' : '') + '</p>' +
      '<p class="_new_in_trend_card__product_details__product_name_13l1w_246">' + (p.title || '') + '</p>' +
      '<div class="_priceRow_13l1w_392"><p class="_new_in_trend_card__product_details__product_price_13l1w_260 null">' + SAR + price + '</p></div></div></div>';
  }
  OD.cardHTML = cardHTML;
  /* swatch CSS background for a colour value (round 7): per-product swatches from product-json (Shopify colour/image) win,
     then the theme map "NAME:#hex" or "NAME:#hex,#hex[,#hex]" (split circle), then the name itself as a CSS colour */
  const swatchMap = {};
  /* names from snippets/swatch-aliases.liquid: Arabic name -> English name, NAME -> colour (17 Dec 2026) */
  const swatchAlias = {};
  String(OD.swatchAlias || '').split('|').forEach((x) => { const i = x.indexOf('='); if (i > 0) swatchAlias[x.slice(0, i).trim()] = x.slice(i + 1).trim(); });
  String(OD.swatchMap || '').split(/\r?\n/).forEach((line) => { const i = line.indexOf(':'); if (i > 0) swatchMap[line.slice(0, i).trim().toUpperCase()] = line.slice(i + 1).trim(); });
  /* round 9: "Multicolour" values (Multicolor / Multi-colour ...) use the theme setting image (OD.multiSwatchImage) */
  OD.isMultiColour = (value) => /^multicolou?r$/.test(String(value || '').toLowerCase().replace(/[^a-z\u0600-\u06ff]/g, ''));
  OD.swatchColor = (value, swatches) => {
    const own = swatches && swatches[value]; // the colour's own swatch, by the name shown in this language
    const en = swatchAlias[String(value || '').trim()];
    if (en && en.indexOf('#') < 0) value = en;
    if (OD.multiSwatchImage && OD.isMultiColour(value)) return 'url(' + OD.multiSwatchImage + ') center / cover no-repeat';
    if (own) return own;
    const key = String(value || '').trim().toUpperCase();
    let out = swatchMap[key] || (String(swatchAlias[key] || '').indexOf('#') === 0 ? swatchAlias[key] : '');
    if (out.indexOf(',') > -1) {
      const c = out.split(',').map((x) => x.trim()).filter(Boolean);
      out = c.length === 2 ? 'linear-gradient(135deg, ' + c[0] + ' 50%, ' + c[1] + ' 50%)' : 'linear-gradient(135deg, ' + c[0] + ' 33.4%, ' + c[1] + ' 33.4%, ' + c[1] + ' 66.7%, ' + c[2] + ' 66.7%)';
    }
    return out || String(value || '').toLowerCase().replace(/\s+/g, '');
  };
  /* brand -> all products of that vendor (same page as the Brands list, /collections/vendors?q=NAME) */
  OD.vendorUrl = (vendor) => ((OD.rootUrl || '/').replace(/\/$/, '') + '/collections/vendors?q=' + encodeURIComponent(vendor || '').replace(/%20/g, '+'));
  function initSearch() {
    const modal = $('[data-modal="search"]');
    if (!modal) return;
    const input = $('[data-search-input]', modal);
    const clear = $('[data-search-clear]', modal);
    const results = $('[data-search-results]', modal);
    const skeleton = '<div class="_resultContainer_j9u6d_82"><div class="_resultContainer__content_j9u6d_86"><div class="od-skel od-skel--line" style="width:120px"></div><div class="od-skel od-skel--line" style="width:60%"></div><div class="od-skel od-skel--line" style="width:45%"></div><div class="_products_j9u6d_246"><div class="_products__grid_j9u6d_281">' + '<div class="od-skel od-skel--card"></div>'.repeat(4) + '</div></div></div></div>';
    /* brands / categories matcher (27 Oct 2026): vendor + menu category lists are printed in the modal (data-vendors,
       data-cats, data-depts, data-colours), the query is matched in the browser with typo tolerance. Brand wins
       (alone or at the start of the phrase), then an unambiguous category (optionally with a colour word), else plain search. */
    const jsonOf = (sel, fb) => { try { const n = $(sel, modal); return n ? (JSON.parse(n.textContent) || fb) : fb; } catch (e) { return fb; } };
    const vendors = jsonOf('[data-vendors]', []);
    const cats = jsonOf('[data-cats]', []);
    const depts = jsonOf('[data-depts]', []);
    const colourWords = jsonOf('[data-colours]', {});
    const tt = (k, fb) => modal.getAttribute('data-t-' + k) || fb;
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* NFD splits a hamza or madda from its letter (U+0653 to U+0655): these marks go too, so "أسود" and "اسود" are one word */
    const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u0640\u064b-\u0655\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
    const colours = {}; // the words of the list, written the way norm() writes the query
    Object.keys(colourWords).forEach((w) => { colours[norm(w)] = colourWords[w]; });
    const words = (s) => String(s || '').toLowerCase().split(/[\s\-_.,&/+]+/).filter(Boolean);
    const lev = (a, b) => {
      if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
      let prev = new Array(b.length + 1).fill(0).map((_, i) => i), cur = new Array(b.length + 1);
      for (let i = 1; i <= a.length; i++) { cur[0] = i; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); const t = prev; prev = cur; cur = t; }
      return prev[b.length];
    };
    const allowed = (len) => (len <= 5 ? 1 : len <= 9 ? 2 : Math.floor(len * 0.25));
    /* score of a name against the query: 0 exact, 0.5 query is a prefix (still typing), 1..n typo distance, null no match.
       `rest` = query words left after the name (brand + something). */
    const scoreName = (name, q) => {
      const nn = norm(name); if (nn.length < 2) return null;
      const nq = norm(q); if (nq.length < 2) return null;
      if (nq === nn) return { score: 0, rest: '' };
      if (nq.length >= 3 && nn.indexOf(nq) === 0) return { score: 0.5, rest: '' };
      const d = lev(nq, nn);
      if (d <= allowed(nn.length) && nq.length >= Math.min(3, nn.length)) return { score: d, rest: '' };
      // name at the start of a longer phrase: compare the first k words
      const qw = words(q), nw = words(name);
      if (qw.length > nw.length && nw.length) {
        const head = norm(qw.slice(0, nw.length).join(' '));
        const d2 = lev(head, nn);
        if (head === nn) return { score: 0.1, rest: qw.slice(nw.length).join(' ') };
        if (d2 <= allowed(nn.length) && head.length >= 4) return { score: 0.1 + d2, rest: qw.slice(nw.length).join(' ') };
      }
      return null;
    };
    const best = (list, q, getName) => {
      const hits = [];
      list.forEach((item) => { const r = scoreName(getName(item), q); if (r && r.score <= 2.5) hits.push({ item, score: r.score, rest: r.rest }); });
      hits.sort((a, b) => a.score - b.score || getName(a.item).length - getName(b.item).length);
      const top = hits[0];
      const ambiguous = hits.length > 1 && hits[1].score === top.score && norm(getName(hits[1].item)) !== norm(getName(top.item));
      return { hits, top: top && top.score <= 2.5 && !ambiguous ? top : null };
    };
    const matchBrands = (q) => best(vendors, q, (v) => v);
    const matchCats = (q) => {
      // strip a colour word first ("black dress" -> colour Black, query "dress")
      let colour = null, word = ''; const qw = words(q);
      const kept = qw.filter((w) => { const key = norm(w); if (!colour && colours[key]) { colour = colours[key]; word = w; return false; } return true; });
      const r = best(cats, kept.join(' '), (c) => c.n);
      // the same category name under several departments = ambiguous for the button, all of them in the line
      const names = {}; r.hits.forEach((h) => { names[norm(h.item.n)] = (names[norm(h.item.n)] || 0) + 1; });
      if (r.top && names[norm(r.top.item.n)] > 1) r.top = null;
      // singular / plural tolerance is covered by the typo distance (dress / dresses = 2)
      return { hits: r.hits, top: r.top, colour, word };
    };
    /* the Arabic pages: Shopify's suggestions answer only on the address without the language ("Unsupported buyer locale" on /ar), the
       pieces are then read in the language of the page and every link stays there. Colours are a product field with English and Arabic
       values side by side, so the category link carries both. */
    const other = ROOT !== '/';
    const colourUrl = (c, colour) => other && colour ? c.u + (c.u.indexOf('?') > -1 ? '&' : '?') + [colour].concat(Object.keys(colourWords).filter((w) => colourWords[w] === colour && !/^[a-z]/i.test(w)).slice(0, 1)).map((v) => 'filter.p.m.custom.color_filter=' + encodeURIComponent(v)).join('&') : c.u + (colour ? (c.u.indexOf('?') > -1 ? '&' : '?') + encodeURIComponent(modal.getAttribute('data-colour-param') || 'filter.v.option.color') + '=' + encodeURIComponent(colour) : '');
    /* a category without a piece in that colour opens whole: the shop is asked first (sections/od-count.liquid), once per address */
    const inStock = new Map();
    const catUrl = (c, colour) => { const u = colourUrl(c, colour); return colour && inStock.get(u) !== true ? c.u : u; };
    const askColours = (q) => {
      const c = matchCats(q); if (!c.top || !c.colour) return Promise.resolve();
      const list = [c.top.item].concat(c.hits.slice(0, 4).map((h) => h.item)).map((x) => colourUrl(x, c.colour));
      return Promise.all(list.filter((u, i) => list.indexOf(u) === i && !inStock.has(u)).map((u) => fetch(u + '&section_id=od-count').then((r) => (r.ok ? r.text() : '')).then((t) => {
        const m = t.match(/data-od-count="(\d+)"/); if (m) inStock.set(u, +m[1] > 0);
      }).catch(() => {})));
    };
    const decide = (q) => {
      const b = matchBrands(q);
      const c0 = b.top && b.top.score >= 1 ? matchCats(q) : null;
      // a typo-level brand match loses to an exact / prefix category match ("jeans" is the category, not AG Jeans)
      if (b.top && !(c0 && c0.hits.length && c0.hits[0].score <= 0.5)) return { kind: 'brand', name: b.top.item, url: OD.vendorUrl(b.top.item), brands: b.hits.slice(0, 5).map((h) => h.item), cats: [] };
      const c = matchCats(q);
      if (c.top) return { kind: 'cat', name: c.top.item.n, asked: c.colour, colour: inStock.get(colourUrl(c.top.item, c.colour)) ? c.colour : null, word: c.word, url: catUrl(c.top.item, c.colour), brands: b.hits.slice(0, 5).map((h) => h.item), cats: c.hits.slice(0, 6).map((h) => h.item) };
      return { kind: 'none', brands: b.hits.slice(0, 5).map((h) => h.item), cats: c.hits.slice(0, 6).map((h) => h.item) };
    };
    let lastDecision = null;
    /* 19 Nov 2026: the predictive search gives no sizes, only the lowest price and the highest before price of the
       product. On products whose price depends on the size these belong to two different sizes, so the card read
       -64% on a -60% piece. Every result is now read in full (the same data the product page uses) before its card
       is drawn; the card then shows the price pair of the first size that can be bought, exactly like the page. */
    const fullCache = {};
    const fullOf = (p) => {
      const h = p && p.handle; if (!h) return Promise.resolve(null);
      if (!fullCache[h]) fullCache[h] = fullProduct(h);
      return fullCache[h];
    };
    const render = (q, data, full) => {
      const queries = (data.resources.results.queries || []).slice(0, 10);
      const products = (data.resources.results.products || []).slice(0, 5);
      const hl = (s) => s.replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<strong>$1</strong>');
      let html = '<div class="_resultContainer_j9u6d_82"><div class="_resultContainer__content_j9u6d_86">';
      if (queries.length) {
        html += '<div class="_suggestions_j9u6d_200"><h3 class="_suggestions__title_j9u6d_203">' + OD.t.suggestion + '</h3><div class="_suggestions__list_j9u6d_218">' +
          queries.map((s) => '<div class="_suggestions__item_j9u6d_222" data-suggestion="' + s.text.replace(/"/g, '&quot;') + '">' + hl(s.text) + '</div>').join('') + '</div></div>';
      }
      const dec = decide(q); lastDecision = dec;
      if (dec.brands.length) {
        html += '<div class="od-search-brands" data-search-brands><span class="od-search-brands__label">' + esc(tt('brands', 'Brands')) + '</span>' +
          dec.brands.map((v) => '<a class="od-search-brands__link" href="' + esc(OD.vendorUrl(v)) + '">' + esc(v) + '</a>').join('') + '</div>';
      }
      if (dec.cats.length) {
        html += '<div class="od-search-brands od-search-cats" data-search-cats><span class="od-search-brands__label">' + esc(tt('categories', 'Categories')) + '</span>' +
          dec.cats.map((c) => '<a class="od-search-brands__link" href="' + esc(catUrl(c, dec.kind === 'cat' ? dec.asked : null)) + '">' + esc(c.p) + '</a>').join('') + '</div>';
      }
      const label = dec.kind === 'brand' ? tt('search-brand', 'Search __NAME__').replace('__NAME__', dec.name)
        : dec.kind === 'cat' ? tt('shop-cat', 'Shop __NAME__').replace('__NAME__', other && dec.colour ? dec.name + ' ' + tt('in-colour', '__COLOUR__').replace('__COLOUR__', dec.word) : (dec.colour ? dec.colour + ' ' : '') + dec.name) : '';
      const buttons = dec.kind === 'none'
        ? '<button type="button" class="_btn_lnddl_30 _viewAllBtn_j9u6d_377" data-search-submit>' + OD.t.viewResults + '</button>'
        : '<a class="_btn_lnddl_30 _viewAllBtn_j9u6d_377 od-search-go" href="' + esc(dec.url) + '" data-search-go>' + esc(label) + '</a>' +
          // brand match: the brand button alone (client, 28 Oct); category match keeps the "View all results" text link
          (dec.kind === 'brand' ? '' : '<button type="button" class="od-search-viewall" data-search-submit>' + esc(tt('view-all', 'View all results')) + '</button>');
      if (products.length) {
        // fallback only (the full read failed): lowest price with the LOWEST before price, never the highest
        const norm = (p) => ({ id: p.id, handle: p.handle, title: p.title, vendor: p.vendor, url: p.url, featured_image: p.featured_image && (p.featured_image.url || p.featured_image.src || p.featured_image), price: p.price_min || p.price, compare_at_price: p.compare_at_price_min || p.compare_at_price_max || null, tags: p.tags || [], available: p.available !== false,
          variants: p.variants && p.variants.length ? p.variants.map((v) => ({ id: v.id, title: v.title, available: v.available !== false, price: v.price, compare_at_price: v.compare_at_price || null, option1: v.option1, option2: v.option2, option3: v.option3, options: v.options, featured_image: v.featured_image || null, featured_media: v.featured_media || null })) : undefined,
          options: p.options || [], media: p.media || null, images: p.images || null });
        html += '<h3 class="_products__title_j9u6d_265">' + OD.t.products + '</h3><div class="_products_j9u6d_246"><div class="_products__grid_j9u6d_281">' +
          products.map((p, i) => {
            const f = full && full[i];
            if (f && f.variants && f.variants.length && OD.cardHTML && OD.cardHTML !== cardHTML) return OD.cardHTML(Object.assign({}, f, { url: (p.url || (ROOT + 'products/' + f.handle)).split('?')[0] }), null);
            return OD.cardsHTML ? OD.cardsHTML(norm(p)).join('') : (OD.cardHTML || cardHTML)(norm(p));
          }).join('') + '</div></div>';
        html += '<div class="od-search-actions">' + buttons + '</div>';
      } else {
        html += '<p class="_suggestions__title_j9u6d_203 od-search-none">' + esc(tt('no-match', 'No products match "__TERMS__".').replace('__TERMS__', q)) + '</p>';
        if (dec.kind !== 'none') html += '<div class="od-search-actions">' + buttons + '</div>';
        else if (depts.length) html += '<div class="od-search-brands od-search-try"><span class="od-search-brands__label">' + esc(tt('try', 'Try:')) + '</span>' + depts.map((d) => '<a class="od-search-brands__link" href="' + esc(d.u) + '">' + esc(d.n) + '</a>').join('') + '</div>';
      }
      html += '</div></div>';
      results.innerHTML = html;
      OD.initCards && OD.initCards(results); // full cards (photos, dots) since 19 Nov 2026
      $$('[data-wishlist-toggle]', results).length && wlPaint(results);
    };
    const run = debounce(async () => {
      const q = input.value.trim();
      if (clear) clear.style.display = q ? '' : 'none';
      if (!q) { results.hidden = true; results.innerHTML = ''; return; }
      results.hidden = false; results.innerHTML = skeleton;
      try {
        const url = (other ? '/search/suggest' : OD.predictiveSearchUrl) + '?q=' + encodeURIComponent(q) + '&resources[type]=product,query&resources[limit]=5&resources[limit_scope]=each&resources[options][unavailable_products]=last&resources[options][fields]=title,product_type,variants.title,vendor,tag';
        const colours = askColours(q);
        const data = await fetch(url, { headers: { Accept: 'application/json' } }).then((r) => r.json());
        const full = await Promise.all(((data.resources.results.products || []).slice(0, 5)).map(fullOf));
        await colours;
        if (other) (data.resources.results.products || []).forEach((p) => { p.url = ROOT + 'products/' + p.handle; });
        if (input.value.trim() !== q) return; // a newer search is already on its way
        render(q, data, full);
      } catch (err) { results.innerHTML = ''; }
    }, 250);
    on(input, 'input', run);
    on(clear, 'click', () => { input.value = ''; run(); input.focus(); });
    on($('[data-search-form]', modal), 'submit', (e) => {
      // Enter follows the same rule as the button: brand / unambiguous category page, else the normal results page
      const q = input.value.trim(), first = decide(q);
      if (first.kind === 'none' || !first.url) return;
      e.preventDefault();
      if (first.kind === 'brand') window.location.href = first.url;
      else askColours(q).then(() => { window.location.href = decide(q).url; });
    });
    on(modal, 'click', (e) => {
      const s = e.target.closest('[data-suggestion]');
      if (s) { input.value = s.getAttribute('data-suggestion'); $('[data-search-form]', modal).submit(); }
      if (e.target.closest('[data-search-submit]')) $('[data-search-form]', modal).submit(); // form.submit() skips the submit handler = always the results page
    });
    on(document, 'od:modal:open', (e) => { if (e.detail.name === 'search' && input.value) run(); });
  }

  /* ---------- language drawer ---------- */
  function initLocalization() {
    const form = $('[data-localization-form]');
    if (!form) return;
    on(form, 'click', (e) => {
      const l = e.target.closest('[data-locale-option]');
      const c = e.target.closest('[data-country-option]');
      if (l) { $('[data-locale-input]', form).value = l.getAttribute('data-locale-option'); form.submit(); }
      if (c && !(window.OD && window.OD.currency)) { $('[data-country-input]', form).value = c.getAttribute('data-country-option'); form.submit(); }
    });
  }

  /* ---------- collection / search toolbar: moved to assets/od-listing.js (AJAX sort / filter, skeletons, grid toggle, infinite scroll) ---------- */
  function initCollectionTools() {}

  /* ---------- product page ---------- */
  function initProduct() {
    const root = $('[data-product-root]');
    if (!root) return;
    const product = JSON.parse($('[data-product-json]', root).textContent);
    bcLearn(product);
    const colorName = root.getAttribute('data-color-option');
    const sizeName = root.getAttribute('data-size-option');
    const optName = (o) => (typeof o === 'string' ? o : o.name);
    const colorIdx = product.options.findIndex((o) => optName(o) === colorName);
    const sizeIdx = product.options.findIndex((o) => optName(o) === sizeName);
    const selected = product.options.map(() => null);
    const initial = product.variants.find((v) => v.id === parseInt(root.getAttribute('data-selected-variant'), 10)) || product.variants.find((v) => v.available) || product.variants[0];
    initial.options.forEach((v, i) => (selected[i] = v));
    const priceEl = $('[data-product-price]', root);
    const compareEl = $('[data-product-compare]', root);
    const idInput = $('[name="id"]', root);
    const addBtn = $('[data-add-to-cart]', root);
    const styleCode = $('[data-style-code]', root);
    const findVariant = () => product.variants.find((v) => v.options.every((o, i) => selected[i] === null || o === selected[i]));
    const paint = () => {
      const v = findVariant();
      $$('[data-option-index]', root).forEach((wrap) => {
        const i = parseInt(wrap.getAttribute('data-option-index'), 10);
        const label = $('[data-option-value-label]', wrap);
        if (label) label.textContent = selected[i] || '';
        $$('[data-option-value]', wrap).forEach((el) => {
          const val = el.getAttribute('data-option-value');
          const active = val === selected[i];
          if (i === colorIdx) { const d = $('div', el); d && d.classList.toggle('_selected_a8uha_45', active); d && d.classList.toggle('undefined', !active); }
          else { const d = $('._wrapper_j1gah_59', el); d && d.classList.toggle(CLS.sizeSelected, active); }
          // availability for size when colour chosen
          if (i === sizeIdx && colorIdx > -1) {
            const exists = product.variants.some((pv) => pv.options[i] === val && pv.options[colorIdx] === selected[colorIdx] && pv.available);
            el.classList.toggle('_disabled_j1gah_71', !exists);
          }
        });
      });
      if (v) {
        idInput && (idInput.value = v.id);
        addBtn && addBtn.setAttribute('data-variant-id', v.id);
        priceEl && (priceEl.innerHTML = SAR + formatMoney(v.price));
        if (compareEl) { compareEl.style.display = v.compare_at_price > v.price ? '' : 'none'; compareEl.innerHTML = SAR + formatMoney(v.compare_at_price || 0); }
        if (OD.saleBadgePaint && v.available) OD.saleBadgePaint(root, v.price, v.compare_at_price); // Sale badge follows the selected size (18 Nov 2026)
        const canBuy = v.available && root.getAttribute('data-po') !== 'closed'; // pre-order cap reached = sold out
        if (addBtn) btnState(addBtn, canBuy ? addBtn.getAttribute('data-label-add') : addBtn.getAttribute('data-label-sold'), !canBuy);
        { const lim = $('[data-lim-note]', root); if (lim) lim.hidden = !canBuy; } // 21 Nov 2026: limited availability note only on a size that can be bought
        // 16 Nov 2026: Notify me on a sold-out size (assets/od-notify.js); data-nm = on when the product offers it
        OD.nmPaint && OD.nmPaint(root, !v.available && root.getAttribute('data-nm') === 'on', { variantId: v.id, handle: product.handle, size: sizeIdx > -1 ? (OD.sizeEU ? OD.sizeEU(root, v.options[sizeIdx]) : v.options[sizeIdx]) : '', soon: root.getAttribute('data-cs') === 'on' });
        if (styleCode && v.sku && !styleCode.getAttribute('data-fixed')) styleCode.textContent = v.sku;
        if (colorIdx > -1 && window.odGallery && window.odGallery.setColour) window.odGallery.setColour(selected[colorIdx]);
        if (v.featured_media && window.odGallery && !fromGallery) window.odGallery.goToMedia(v.featured_media.id);
      } else {
        if (addBtn) btnState(addBtn, addBtn.getAttribute('data-label-unavailable'), true);
        OD.nmPaint && OD.nmPaint(root, false);
        { const lim = $('[data-lim-note]', root); if (lim) lim.hidden = true; }
      }
      root.__wlPaint && root.__wlPaint();
      // 18 Nov 2026: size guide (assets/od-size.js): EU on the size boxes + "On the label" line
      OD.sizePaint && OD.sizePaint(root, sizeIdx > -1 ? selected[sizeIdx] : null);
    };
    let fromGallery = false, sizeTapped = false;
    on(root, 'click', (e) => {
      const el = e.target.closest('[data-option-value]');
      if (!el) return;
      e.preventDefault();
      const i = parseInt(el.closest('[data-option-index]').getAttribute('data-option-index'), 10);
      selected[i] = el.getAttribute('data-option-value');
      if (i === sizeIdx) sizeTapped = true; // the page preselects a size; only a tapped one is saved with the heart
      /* 15 Dec 2026: if the chosen colour has no variant in the current size, switch to the nearest available variant of that colour */
      if (i === colorIdx && !findVariant()) {
        const alt = product.variants.find((pv) => pv.options[i] === selected[i] && pv.available) || product.variants.find((pv) => pv.options[i] === selected[i]);
        if (alt) { alt.options.forEach((o, k) => { selected[k] = o; }); sizeTapped = false; }
      }
      paint();
    });
    paint();

    /* ---- photos per colour (round 7): a photo belongs to a colour when it is that colour's variant image,
       or its alt text is the colour name (optionally "Colour - description"). No match = shared photo. ---- */
    const galleryMode = colorIdx > -1 && product.options.length ? (OD.galleryColorMode || 'filter') : 'off';
    const colourValues = colorIdx > -1 ? ((typeof product.options[colorIdx] === 'object' && product.options[colorIdx].values) || product.variants.map((pv) => pv.options[colorIdx]).filter((x, k, arr) => arr.indexOf(x) === k)) : [];
    const mediaColour = {};
    // alt-group rule (27 Oct 2026): photos sharing the alt text of a colour's variant image belong to that colour
    // (Soft Goat: alt = brand colour OLIVE / MOCHA, option = store colour Green / Beige)
    const altColour = {};
    product.variants.forEach((pv) => { const a = pv.featured_media && String(pv.featured_media.alt || '').trim().toLowerCase(); if (a && !(a in altColour)) altColour[a] = pv.options[colorIdx]; });
    (product.media || []).forEach((m) => {
      const byVariant = product.variants.find((pv) => pv.featured_media && pv.featured_media.id === m.id);
      if (byVariant) { mediaColour[m.id] = byVariant.options[colorIdx]; return; }
      const alt = String(m.alt || '').trim().toLowerCase();
      if (!alt) return;
      if (alt in altColour) { mediaColour[m.id] = altColour[alt]; return; }
      const hit = colourValues.find((c) => { const cl = String(c).trim().toLowerCase(); return alt === cl || /^[\s\-|:,]/.test(alt.slice(cl.length)) && alt.startsWith(cl); });
      if (hit) mediaColour[m.id] = hit;
    });
    const colourOf = (el) => (el ? mediaColour[el.getAttribute('data-media-id')] || null : null);

    // gallery: thumbnails + swiper + hover zoom
    const gallery = $('[data-swiper="product"]', root);
    const wrapper = gallery && $('.swiper-wrapper', gallery);
    const allSlides = gallery ? $$('.swiper-slide', gallery) : [];
    const thumbs = $$('[data-thumb]', root);
    const scroll = $('[data-thumb-scroll]', root);
    const up = $('[data-thumb-up]', root), down = $('[data-thumb-down]', root);
    const visibleSlides = () => (gallery ? $$('.swiper-slide', gallery) : []);
    const activeMediaId = () => { const s = visibleSlides()[gallery.swiper.activeIndex]; return s ? s.getAttribute('data-media-id') : null; };
    const setActive = (mediaId) => thumbs.forEach((t) => t.classList.toggle(CLS.thumbActive, t.getAttribute('data-media-id') == mediaId));
    const updateArrows = () => {
      if (!scroll) return;
      up && up.classList.toggle(CLS.thumbDisabled, scroll.scrollTop <= 0); up && (up.disabled = scroll.scrollTop <= 0);
      const end = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 1;
      down && down.classList.toggle(CLS.thumbDisabled, end); down && (down.disabled = end);
    };
    let currentColour = null;
    const applyFilter = (colour) => {
      if (!gallery || !gallery.swiper || galleryMode !== 'filter' || colour === currentColour) return;
      currentColour = colour;
      const keep = (id) => !mediaColour[id] || mediaColour[id] === colour;
      const kept = allSlides.filter((s) => keep(s.getAttribute('data-media-id')));
      if (!kept.length) return;
      // rebuild the wrapper in the original order with only this colour's photos (plus shared ones)
      allSlides.forEach((s) => { if (s.parentNode === wrapper) wrapper.removeChild(s); });
      kept.forEach((s) => { s.style.transform = ''; wrapper.appendChild(s); });
      thumbs.forEach((t) => { t.style.display = keep(t.getAttribute('data-media-id')) ? '' : 'none'; });
      gallery.swiper.update();
      gallery.swiper.slideTo(0, 0);
      setActive(activeMediaId());
      setTimeout(updateArrows, 50);
    };
    if (gallery) {
      const wait = setInterval(() => {
        if (!gallery.swiper) return; clearInterval(wait);
        gallery.swiper.on('slideChange', () => {
          const id = activeMediaId();
          setActive(id);
          // two-way sync: scrolling onto another colour's photo selects that colour
          if (galleryMode === 'sync' && colorIdx > -1) {
            const c = mediaColour[id];
            if (c && c !== selected[colorIdx]) { selected[colorIdx] = c; fromGallery = true; paint(); fromGallery = false; }
          }
        });
        window.odGallery = {
          goToMedia: (id) => { const i = visibleSlides().findIndex((s) => s.getAttribute('data-media-id') == id); if (i > -1) gallery.swiper.slideTo(i); },
          setColour: applyFilter
        };
        if (colorIdx > -1) applyFilter(selected[colorIdx]);
        const first = findVariant();
        if (first && first.featured_media) window.odGallery.goToMedia(first.featured_media.id);
      }, 50);
      thumbs.forEach((t) => on(t, 'click', () => { const id = t.getAttribute('data-media-id'); window.odGallery && window.odGallery.goToMedia(id); setActive(id); }));
      on(up, 'click', () => { scroll.scrollBy({ top: -120, behavior: 'smooth' }); });
      on(down, 'click', () => { scroll.scrollBy({ top: 120, behavior: 'smooth' }); });
      on(scroll, 'scroll', updateArrows); setTimeout(updateArrows, 300);
      $$('._zoomWrap_1cnez_226', gallery).forEach((wrap) => {
        const img = $('img', wrap);
        on(wrap, 'mousemove', (e) => { const r = wrap.getBoundingClientRect(); img.style.transformOrigin = ((e.clientX - r.left) / r.width * 100) + '% ' + ((e.clientY - r.top) / r.height * 100) + '%'; img.style.transform = 'scale(2)'; });
        on(wrap, 'mouseleave', () => { img.style.transformOrigin = '50% 50%'; img.style.transform = 'scale(1)'; });
      });
    }
    // wishlist button on PDP
    const wb = $('[data-pdp-wishlist]', root);
    if (wb) {
      // the heart follows the selected colour + size (24 Dec 2026): filled for that size or an any-size row of the colour
      const wbColour = () => (colorIdx > -1 ? selected[colorIdx] || '' : '');
      const manySizes = sizeIdx > -1 && new Set(product.variants.map((pv) => pv.options[sizeIdx])).size > 1;
      const wbPiece = () => {
        const v = findVariant(), size = sizeTapped && manySizes && v ? selected[sizeIdx] : '';
        return { ids: product.variants.filter((pv) => colorIdx < 0 || pv.options[colorIdx] === selected[colorIdx]).map((pv) => String(pv.id)), v: v ? String(v.id) : '', size, label: size && OD.sizeEU ? OD.sizeEU(root, size) : size, title: product.title, from: 'product' };
      };
      const paintWb = () => { const img = $('img', wb), on_ = wlHas(product.handle, wbColour(), wbPiece()); img.src = on_ ? OD.assets.wishlistFilled : OD.assets.wishlist; wb.setAttribute('aria-pressed', String(on_)); };
      on(wb, 'click', (e) => { e.preventDefault(); const saved = wlToggle(product.handle, product.id, wbColour(), wbPiece()); paintWb(); if (saved) heartPop(wb); });
      root.__wlPaint = paintWb;
      on(document, 'od:wishlist', paintWb);
      paintWb();
    }
  }

  /* ---------- product recommendations (You might also like) ---------- */
  async function initRecommendations() {
    const box = $('[data-recommendations]');
    if (!box || box.getAttribute('data-performed') === 'true') return;
    try {
      const html = await fetch(box.getAttribute('data-url')).then((r) => r.text());
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const fresh = $('[data-recommendations]', doc);
      if (fresh && fresh.innerHTML.trim()) { box.innerHTML = fresh.innerHTML; initSwipers(box); wlPaint(box); }
    } catch (err) { /* keep fallback */ }
  }

  /* ---------- cart page ---------- */
  function initCartPage() {
    const page = $('[data-cart-page]');
    if (!page) return;
    // quantity, remove, move to wishlist and drawing the lines again: assets/od-cart.js (29 Dec 2026)
    on(page, 'click', (e) => {
      const promoBtn = e.target.closest('[data-promo-apply]');
      if (promoBtn) {
        const input = $('[data-promo-input]', page);
        const code = input && input.value.trim();
        if (code) window.location.href = OD.rootUrl.replace(/\/$/, '') + '/discount/' + encodeURIComponent(code) + '?redirect=' + encodeURIComponent(OD.cartUrl);
      }
    });
    on(page, 'input', (e) => { if (e.target.matches('[data-promo-input]')) { const b = $('[data-promo-apply]', page); b && (b.disabled = !e.target.value.trim()); } });
    on(page, 'keydown', (e) => { if (e.target.matches('[data-promo-input]') && e.key === 'Enter') { e.preventDefault(); $('[data-promo-apply]', page).click(); } });
  }

  /* ---------- misc: FAQ search + category tabs, brands A-Z, contact counter, textarea counter ---------- */
  function initMisc() {
    // character counter
    $$('[data-char-counter]').forEach((ta) => {
      const out = $(ta.getAttribute('data-char-counter'));
      const max = ta.maxLength || 200;
      const upd = () => out && (out.textContent = out.getAttribute('data-template').replace('{n}', ta.value.length).replace('{max}', max));
      on(ta, 'input', upd); upd();
    });
    // FAQ
    const faq = $('[data-faq]');
    if (faq) {
      const cards = $$('[data-faq-cat]', faq);
      const groups = $$('[data-faq-group]', faq);
      const search = $('[data-faq-search]', faq);
      const show = (cat) => {
        cards.forEach((c) => c.classList.toggle('_selected_1seg6_37', c.getAttribute('data-faq-cat') === cat));
        cards.forEach((c) => c.classList.toggle('undefined', c.getAttribute('data-faq-cat') !== cat));
        groups.forEach((g) => (g.hidden = g.getAttribute('data-faq-group') !== cat));
        const lbl = $('[data-faq-select] [data-select-label]', faq); if (lbl) { const c = cards.find((x) => x.getAttribute('data-faq-cat') === cat); lbl.textContent = c ? c.textContent.trim() : cat; }
      };
      cards.forEach((c) => on(c, 'click', () => show(c.getAttribute('data-faq-cat'))));
      on($('[data-faq-select]', faq), 'od:select', (e) => show(e.detail.value));
      on(search, 'input', () => {
        const q = search.value.trim().toLowerCase();
        $$('[data-faq-item]', faq).forEach((it) => (it.hidden = q && !it.textContent.toLowerCase().includes(q)));
        groups.forEach((g) => { if (q) g.hidden = !$$('[data-faq-item]:not([hidden])', g).length; });
        if (!q) show(cards.find((c) => c.classList.contains('_selected_1seg6_37')).getAttribute('data-faq-cat'));
      });
    }
    // brands A-Z
    const brands = $('[data-brands]');
    if (brands) {
      const letters = $$('[data-letter]', brands);
      const items = $$('[data-brand]', brands);
      const input = $('[data-brand-search]', brands);
      const clear = $('[data-brand-clear]', brands);
      const heading = $('[data-brands-heading]', brands);
      const apply = () => {
        const letter = (letters.find((l) => l.classList.contains('_active_omffk_73')) || {}).getAttribute ? letters.find((l) => l.classList.contains('_active_omffk_73')).getAttribute('data-letter') : 'all';
        const q = (input ? input.value : '').trim().toLowerCase();
        items.forEach((it) => {
          const name = it.textContent.trim();
          const first = name.charAt(0).toUpperCase();
          const okLetter = letter === 'all' || (letter === '0-9' ? /[0-9]/.test(first) : first === letter);
          it.hidden = !(okLetter && (!q || name.toLowerCase().includes(q)));
        });
        heading && (heading.textContent = letter === 'all' ? heading.getAttribute('data-all') : letter);
        clear && clear.style.setProperty('display', q ? '' : 'none', 'important');
      };
      letters.forEach((l) => on(l, 'click', () => { letters.forEach((x) => x.classList.toggle('_active_omffk_73', x === l)); apply(); }));
      on(input, 'input', apply); on(clear, 'click', () => { input.value = ''; apply(); });
      apply();
    }
    // login popover → Shopify login (new customer accounts show an email code screen)
    /* login popover (18 Oct 2026): plain links to the hosted sign-in, nothing to wire */
    // quantity steppers outside cart (generic)
    on(document, 'click', (e) => {
      const s = e.target.closest('[data-qty-step]'); if (!s) return;
      const input = $(s.getAttribute('data-qty-step')); if (!input) return;
      const n = Math.max(1, (parseInt(input.value, 10) || 1) + (s.getAttribute('data-dir') === '-' ? -1 : 1));
      input.value = n; input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  /* ---------- shop the look drawer ---------- */
  on(document, 'click', async (e) => {
    const btn = e.target.closest('[data-stl-add]');
    if (!btn) return;
    const item = btn.closest('[data-stl-item]');
    const input = $('[data-stl-variant]', item);
    const id = input && input.value;
    if (!id) { item.classList.add('is-shake'); setTimeout(() => item.classList.remove('is-shake'), 1200); return; }
    if (btn.classList.contains('od-busy')) return;
    setLoading(btn, true);
    try { await addToCart(id, 1); setDone(btn); } catch (err) { setLoading(btn, false); toast(err.message, 'error'); }
  });
  on(document, 'od:select', (e) => {
    const item = e.target.closest && e.target.closest('[data-stl-item]');
    if (!item) return;
    const input = $('[data-stl-variant]', item);
    if (input) input.value = e.detail.value;
    const opt = $('[data-select-options] li[data-value="' + e.detail.value + '"]', item);
    const price = $('[data-stl-price]', item);
    if (opt && price && opt.getAttribute('data-price')) price.innerHTML = SAR + formatMoney(parseInt(opt.getAttribute('data-price'), 10));
    item.classList.remove('is-shake');
  });

  /* ---------- boot ---------- */
  OD.initSwipers = initSwipers;

  /* ---------- images fade in when loaded (site-wide, lazy images only) ---------- */
  function fadeImages(root) {
    $$('img[loading="lazy"]:not(.od-img):not([data-card-image-hover])', root || document).forEach((img) => {
      img.classList.add('od-img');
      const done = () => img.classList.add('is-loaded');
      if (img.complete && img.naturalWidth) done();
      else { img.addEventListener('load', done, { once: true }); img.addEventListener('error', done, { once: true }); }
    });
  }
  OD.fadeImages = fadeImages;

  function boot() {
    initHeader();
    initBackToTop();
    initSwipers(document);
    initSearch();
    initLocalization();
    initCollectionTools();
    initProduct();
    initRecommendations();
    initCartPage();
    initMisc();
    wlPaint(document);
    setCartCount(OD.cartCount || 0);
    // bag lines without the hidden barcode (older bags) are completed in the background
    if (OD.barcodeLine && (OD.cartCount || 0) > 0) setTimeout(bagHeal, 600);
    fadeImages(document);
    if ('MutationObserver' in window) {
      let queued = false;
      new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; fadeImages(document); }); }).observe(document.body, { childList: true, subtree: true });
    }
    // theme editor: re-init swipers when sections are (re)loaded
    document.addEventListener('shopify:section:load', (e) => { initSwipers(e.target); fadeImages(e.target); OD.initCards && OD.initCards(e.target); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
