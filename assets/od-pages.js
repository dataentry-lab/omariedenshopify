/* od-pages.js: moving from page to page (30 Dec 2026, Theme settings > Movement). Loaded last, after theme.js.
   - before the page is left (pageswap): names the tapped photo and an open panel, so the browser can move them (assets/od-motion.css);
     the other half, for the new page, is a small script in the head of layout/theme.liquid
   - answer to a tap in the same moment: the page softens (not the tapped photo), thin line under the header, ring on a menu link; all go away when nothing comes
   - remembers when the bag was changed: a page that was fetched before that reads the bag once
   window.OD.pages = { go(url, el), busy(el, on), stop(), waiting() } for the other files, always behind a guard. */
(function () {
  'use strict';
  const OD = window.OD;
  if (!OD || OD.pages || (OD.motion && OD.motion.pages === false)) return;
  const H = document.documentElement, $ = (s, c) => (c || document).querySelector(s);
  const ss = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { /* private window */ } return null; };

  /* ---------- waiting for the next page ---------- */
  let line = null, sheet = null, t3 = 0, over = null, since = 0, ring = null, tapped = null, t5 = 0, t6 = 0, going = '';
  function busy(el, on) {
    if (!el) return;
    const r = $(':scope > .od-ring', el);
    if (on && !r) { const n = document.createElement('span'); n.className = 'od-ring'; n.setAttribute('aria-hidden', 'true'); el.classList.add('od-ringing'); el.setAttribute('aria-busy', 'true'); el.appendChild(n); }
    if (!on) { el.classList.remove('od-ringing'); el.removeAttribute('aria-busy'); r && r.remove(); }
  }
  function reset(now) {
    clearTimeout(t3); clearTimeout(t5); clearTimeout(t6); going = ''; H.classList.remove('od-quick');
    if (line) line.classList.remove('is-on');
    unshell(now === true);
    if (sheet) { sheet.remove(); sheet = null; }
    busy(ring, false); ring = null;
  }
  /* the page softens, the tapped photo stays as it is */
  function soften(el, late) {
    const y = window.scrollY, h = window.innerHeight, top = Math.max(0, y - h), end = Math.min(H.scrollHeight, y + 2 * h), card = el && el.closest('[data-product-card]'), m = card && $('.od-card__media', card), r = m && m.getBoundingClientRect();
    sheet = document.createElement('div');
    sheet.className = 'od-soften' + (late ? ' od-late' : ''); sheet.setAttribute('aria-hidden', 'true');
    sheet.style.top = top + 'px'; sheet.style.height = end - top + 'px';
    if (r) { const a = r.top + y - top; sheet.style.clipPath = 'path(evenodd,"M0 0H' + H.clientWidth + 'V' + (end - top) + 'H0ZM' + r.left + ' ' + a + 'H' + r.right + 'V' + (a + r.height) + 'H' + r.left + 'Z")'; }
    document.body.appendChild(sheet); void getComputedStyle(sheet).opacity;
    sheet.classList.add('is-on');
  }
  function pull(late) { // the thin line
    const h = $('[data-header]');
    if (!line) { line = document.createElement('div'); (h || document.body).appendChild(line); }
    line.style.cssText = ''; // no running line where nobody can put it right in the moment the page is left: a whole one that breathes
    line.className = 'od-load' + (h ? '' : ' od-load--top') + (late ? ' od-late' : '') + (window.PageRevealEvent ? '' : ' od-load--whole');
    void getComputedStyle(line).opacity;
    line.classList.add('is-on');
  }
  /* late: the pointer rested on this link, so the page is probably here already. Then it simply appears, without a line or a dip before it. */
  function wait(el, late) {
    reset(true);
    const menu = el && el.closest('[data-side-menu]'), mega = el && el.closest('[data-nav]');
    if (menu || mega) { ring = el; busy(el, true); }
    if (!menu) { // the side menu covers the page: the ring says enough
      pull(late);
      if (!OD.openModals || !OD.openModals.size) soften(el, late);
    }
    if (el && el.href && late !== null) t5 = setTimeout(() => shell(el, menu, 140), 60); // it should be here already and is not: the answer can come any moment
    t3 = setTimeout(reset, 20000); // nothing came: a file, a stopped page
  }

  /* ---------- when to leave ----------
     With the first bytes of the next page the browser stops drawing this one, and the shop sends the rest .4 to 2 s later: a movement that still runs
     then stands still half way. So this page moves first and is left after that.
     - Browsers with speculation rules (Chrome, Edge, Android): the page is asked for in the moment of the tap and comes in meanwhile, waiting here costs
       nothing. It is left as soon as the movement has ended: everything stands in its place then, so nobody sees that it is no longer drawn, and the
       real page shows the moment it is complete (waiting for the usual time of a page, as before, made it .2 to .3 s later in the client's Chrome).
     - The others (Safari): asking and leaving are one step there. 40 ms after the first moved picture, with shorter movements (.od-quick): the answer
       needs 180 ms or more, so everything stands in its place by then.
     - Asked for long ago (early loading, pointer on the link): it is here, leave at once. */
  const asked = new Map(), LINE = navigator.connection || {}, RULES = !!(window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules'));
  const usual = () => Math.min(1000, Math.max(300, +ss('od_ms') || 650));
  /* Chrome loads nothing early while a service worker controls the page (seen 30 Dec 2026: an empty /serviceworker.js, not from this theme) */
  const SW = () => !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  /* left over from the old website (push messages, before Shopify): its file is empty today, but it keeps Chrome from loading pages early */
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) navigator.serviceWorker.getRegistrations().then((g) => g.forEach((r) => {
      const w = r.active || r.waiting || r.installing;
      if (w && new URL(w.scriptURL).origin === window.location.origin && new URL(w.scriptURL).pathname === '/serviceworker.js') r.unregister();
    })).catch(() => {});
  } catch (e) { /* not allowed here */ }
  const early = () => RULES && !SW() && !LINE.saveData && +(ss('od_sr') || 0) < Date.now();
  /* TEST ONLY, take out before going live: an address with #still switches all movement between pages off in this tab (early loading stays), #move switches it on again */
  const mode = window.location.hash; if (mode === '#still') ss('od_still', '1'); if (mode === '#move') ss('od_still', '');
  const still = () => ss('od_still') === '1';
  window.addEventListener('pageswap', (e) => { if (still() && e.viewTransition) e.viewTransition.skipTransition(); });
  function leave(a, u) { // true = this file goes to the page itself
    if (still()) return false;
    if (!kind(u) || a.closest('[data-listing-ajax], [data-listing-cats]')) { wait(a, over === a.href && performance.now() - since > 250); return false; }
    const now = Date.now(), at = asked.get(a.href) || (over === a.href && performance.now() - since > 150 ? now - (performance.now() - since) + 150 : 0), age = at ? now - at : 0, ask = early();
    if (ask && age > usual() + 300) { wait(a, true); return false; }
    const menu = a.closest('[data-side-menu]');
    wait(a, null);
    if (!ask) H.classList.add('od-quick');
    shell(a, menu);
    if (!sh) { H.classList.remove('od-quick'); return false; }
    going = a.href;
    if (ask && !at) {
      const s = document.createElement('script'); s.type = 'speculationrules';
      s.textContent = JSON.stringify({ prefetch: [{ source: 'list', urls: [a.href], eagerness: 'immediate' }] });
      document.head.appendChild(s); asked.set(a.href, now);
    }
    const go = () => { ss('od_go', JSON.stringify([ask ? at || now : 0, Date.now(), u.pathname + u.search])); window.location.href = a.href; };
    const whole = () => { if (line) { line.style.cssText = 'transition:transform .1s ease-out;transform:none'; } t6 = setTimeout(go, 140); }; // it reaches its end, then this page stands still
    if (ask) t6 = setTimeout(whole, (sh.leaving ? 500 : a.closest('[data-nav]') ? 400 : 310) - 140);
    else requestAnimationFrame(() => requestAnimationFrame(() => { if (going === a.href) t6 = setTimeout(go, 40); }));
    return true;
  }
  /* how long this page was on its way, for the next tap */
  const learn = () => { try {
    const n = performance.getEntriesByType('navigation')[0], g = JSON.parse(ss('od_go') || 'null'); ss('od_go', '');
    if (!n || n.type !== 'navigate' || n.transferSize === 0 && !g) return;
    const mine = g && g[2] === window.location.pathname + window.location.search && Math.abs(performance.timeOrigin - g[1]) < 2000, got = n.deliveryType === 'navigational-prefetch', was = usual();
    if (mine && g[0] && !got) ss('od_sr', String(Date.now() + 600000)); // asked for, not used (switched off in the browser): ten minutes like the others
    if (got && !(mine && g[1] - g[0] < 3000)) return;
    const ms = got ? (n.responseEnd < 60 ? g[1] - g[0] - 120 : performance.timeOrigin + n.responseEnd - g[0]) : n.responseEnd - n.requestStart;
    if (ms > 0) ss('od_ms', String(Math.round(Math.min(1000, Math.max(300, (was + ms) / 2)))));
  } catch (e) { /* no matter */ } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', learn, { once: true }); else learn();

  /* ---------- the shell: what the next page looks like, built on this one ----------
     Nobody waits for the next page: the photo goes to its place on the product page now, while this
     page has nothing else to do, with brand, name and price from the card; for a listing its title and grey places. Same markup and classes as
     sections/main-product.liquid and main-collection.liquid, so the places are the real ones. The page that arrives lies over it (.12s). */
  let sh = null;
  const box = (w, h, m) => '<i class="od-sh" style="width:' + w + ';height:' + h + 'px;margin-top:' + (m || 0) + 'px"></i>';
const CHEV = '<svg viewBox="0 0 24 24" width="14" height="14" style="visibility:hidden"></svg>', GREY = '<i class="od-sh od-sh--in" style="width:120px"></i>';
  const CRUMBS = '<div class="od-crumbs-wrap od-shell__in"><div class="_container_1kxnl_30"><div class="od-crumbs"><ol class="od-crumbs__list"><li><span class="od-crumbs__current">&nbsp;' + GREY + '</span><span class="od-crumbs__sep">' + CHEV + '</span></li></ol><span class="od-crumbs__back">' + CHEV + '&nbsp;' + GREY + '</span></div></div></div>';
  function kind(u) {
    const root = String(OD.rootUrl || '/').replace(/\/$/, ''), p = root && u.pathname.indexOf(root + '/') === 0 ? u.pathname.slice(root.length) : u.pathname;
    return /^\/products\/[^/]+\/?$/.test(p) ? 'product' : /^\/collections\/[^/]+(\/[^/]+)?\/?$/.test(p) ? 'list' : '';
  }
  function money(from) { // a price of the card in the size and wording of the product page (od-currency.js writes other currencies)
    if (!from) return '';
    const n = from.cloneNode(true);
    n.querySelectorAll('[data-od-sar]').forEach((x) => { const t = x.nextSibling, was = x.getAttribute('data-od-shown'); if (t && t.nodeType === 3 && was) t.data = t.data.replace(was, x.getAttribute('data-od-sar')); x.removeAttribute('data-od-shown'); x.removeAttribute('data-od-sar'); x.style.display = ''; });
    return n.innerHTML;
  }
  function productShell(card) {
    const q = (s) => $(s, card), txt = (n) => { const d = document.createElement('i'); d.textContent = n ? n.textContent.trim() : ''; return d.innerHTML; };
    const was = q('[data-card-compare]'), n = Math.min(q('[data-card-dots]') ? q('[data-card-dots]').children.length : 1, 6) || 1;
    return CRUMBS + '<div class="_container_1kxnl_30 _YouMayLike_drley_30"><div class="_ProductDetailslArea_drley_46"><div class="_ProductMedia_1cnez_30">' +
      '<div class="_ProductThumbnail_1cnez_107 od-shell__in"><span class="_ThumbArrow_1cnez_137 _ThumbArrowDisabled_1cnez_155" style="visibility:hidden"></span><div class="_ThumbScroll_1cnez_126">' + '<div class="_MediaCol_1cnez_160"><div class="_globalImg_1tf1q_38"><i class="od-sh" style="width:100%;height:100%"></i></div></div>'.repeat(n) + '</div></div>' +
      '<div class="_ProductGallery_1cnez_184"><div class="_Gallery_1cnez_200"><div class="swiper sliderBorder product_carousel"><div class="swiper-wrapper"><div class="swiper-slide"><div class="_zoomWrap_1cnez_226"><div class="od-shell__photo"></div></div></div></div></div></div></div></div>' +
      '<div class="_ProductDetails_1fx6h_36 od-shell__in"><div class="undefined _Grid_1fx6h_59"><div>' +
      '<div class="_ProductBrand_1fx6h_141"><h2><span class="od-brand-link">' + txt(q('.od-card__brand')) + '</span></h2></div><div class="_ProductTitle_1fx6h_156"><h1>' + txt(q('.od-card__name')) + '</h1></div>' +
      '<div class="_ProductPrice_1fx6h_203"><p><span>' + money(q('[data-card-price]')) + '</span>' + (was && !was.hidden ? ' <span class="_strikeThrough_1tn6c_30" style="text-decoration:line-through;opacity:.6;margin-inline-start:8px">' + money(was) + '</span>' : '') + '</p></div></div>' +
      '<div>' + box('90px', 12, 8) + box('24px', 24, 14) + box('190px', 12, 26) + box('70px', 12, 26) + '<div style="display:flex;gap:8px">' + box('100px', 44, 14).repeat(3) + '</div>' + box('100%', 50, 40) + '</div></div></div></div></div>';
  }
  function listShell(title) {
    const phone = window.innerWidth < 768, segs = String(title || '').split(' - '), esc = (t) => { const d = document.createElement('i'); d.textContent = t; return d.innerHTML; };
    const name = title ? segs.map((t) => '<span class="od-listing__seg">' + esc(t.trim()) + '</span>').join('<span class="od-listing__sep"> - </span>') : '<i class="od-sh od-sh--in" style="width:min(300px,60vw);height:.7em"></i>&nbsp;';
    return CRUMBS + '<div class="od-shell__in"><div class="_container_1kxnl_30 _pc_1ajxu_31 od-listing"><div class="od-listing__title"><h1 class="od-listing__heading' + (OD.rtl ? ' od-listing__heading--rtl' : '') + (segs.length > 1 ? ' od-listing__heading--split' : '') + '"><span class="od-listing__name">' + name + '</span></h1></div>' +
      '<div class="od-listing__toolbar">' + ('<div class="od-listing__cats is-set">' + '<span class="od-cat od-sh" style="width:120px;border-color:transparent">&nbsp;</span>'.repeat(phone ? 3 : 4) + '</div>') +
      '<div class="od-listing__controls">' + '<div class="od-listing__control"><div class="_filterButtonWithIcon_1xi50_34 od-listing__filter od-sh" style="border-color:transparent;background:#ede5d8">&nbsp;</div></div>'.repeat(2) + '</div></div>' +
      '<div class="_ProductCollection_1ajxu_41 od-listing__grid" data-cols="' + (ss('od_grid_cols') === '5' ? 5 : 4) + '">' + ('<div><i class="od-sh"></i>' + box('40%', 10, 14) + box('70%', 10, 10) + '</div>').repeat(phone ? 4 : 10) + '</div></div></div>';
  }
  /* the header as the next page will have it at its top: solid, not the light one over a banner and without the shadow of a scrolled page */
  function solid(on) {
    const h = $('[data-header]'), C = OD.CLS || {};
    if (!h || !C.headerScrolled) return false;
    if (h.getAttribute('data-dark') !== 'true') { if (on && !h.classList.contains(C.headerScrolled)) return false; h.classList.toggle(C.headerScrolled, !on); return true; }
    if (on && window.scrollY > 40) return false;
    h.classList.toggle(C.headerScrolled, on);
    h.querySelectorAll('img[data-icon-dark]').forEach((i) => { const u = i.getAttribute(on ? 'data-icon-light' : 'data-icon-dark'); if (u) i.src = u; });
    const nav = $('[data-nav]', h); if (nav) nav.classList.toggle(C.darkNav, !on);
    h.querySelectorAll('[data-nav-item]').forEach((x) => x.classList.toggle(C.darkNavItem, !on));
    h.querySelectorAll('._item_1fb5v_139').forEach((x) => x.classList.toggle(C.darkTopItem, !on));
    return true;
  }
  /* the header as a still picture for the moment in which the next page has none yet (browsers without page transitions) */
  function bar(h) {
    const n = h.cloneNode(true), r = h.getBoundingClientRect();
    n.querySelectorAll('script, style, template, ._megaMenu_5jgb7_39, .od-load, .od-ring').forEach((x) => x.remove());
    [n].concat(Array.from(n.querySelectorAll('*'))).forEach((x) => Array.from(x.attributes).forEach((t) => { if (t.name === 'id' || t.name.indexOf('data-') === 0) x.removeAttribute(t.name); }));
    return '<div class="od-shell__head" aria-hidden="true" inert style="height:' + r.height + 'px">' + n.outerHTML + '</div>';
  }
  function shell(a, menu, brief) {
    let u; try { u = new URL(a.href); } catch (e) { return; }
    const k = kind(u), open = OD.openModals ? OD.openModals.size : 0, header = $('[data-header]'), main = $('#MainContent');
    if (!k || !main || !header || sh || (open && !(menu && open === 1))) return;
    const card = k === 'product' && a.closest('[data-product-card]'), l = card && $('.od-card__media a[href]', card);
    if (k === 'product' && !(l && l.pathname === u.pathname)) return; // no card, so nothing is known about the product
    const media = card && $('.od-card__media', card), calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let first = null, r = null, pics = [];
    if (media) {
      media.getAnimations && media.getAnimations({ subtree: true }).forEach((n) => n.cancel()); // tapped during the swipe hint
      r = media.getBoundingClientRect();
      const all = Array.from(media.querySelectorAll('img.od-card__img')), over = all.find((i) => i.hasAttribute('data-card-image-hover') && i.complete && i.naturalWidth && +getComputedStyle(i).opacity > .5 && !i.closest('.od-strip'));
      first = all.find((i) => i.complete && i.naturalWidth && (i.currentSrc || i.src).indexOf('/' + media.getAttribute('data-glide')) > -1) || null;
      if (first) pics = over && over !== first ? [first, over] : [first];
    }
    const dark = header.getAttribute('data-dark') === 'true';
    const top = dark ? header.getBoundingClientRect().height : main.getBoundingClientRect().top + window.scrollY;
    const el = document.createElement('div');
    el.className = 'od-shell'; el.setAttribute('aria-hidden', 'true');
    el.style.top = top + 'px'; el.style.width = H.clientWidth + 'px';
    el.innerHTML = k === 'product' ? productShell(card) : listShell(a.getAttribute('data-od-t') || (/\/collections\/vendors/.test(u.pathname) ? u.searchParams.get('q') : ''));
    const photo = $('.od-shell__photo', el);
    pics.forEach((i) => { const n = new Image(); n.alt = ''; n.src = i.currentSrc || i.src; n.decoding = 'sync'; photo.appendChild(n); });
    if (photo && !first) photo.classList.add('od-sh');
    if (!sheet) soften(null, false);
    if (menu) pull(false);
    H.classList.add('od-shelled');
    document.body.appendChild(el);
    if (OD.currencyPass && OD.currency && OD.currency.now !== 'SAR') OD.currencyPass();
    sh = { el, k, solid: solid(true), focus: document.activeElement, fly: null, file: first ? media.getAttribute('data-glide') : '', src: first ? first.currentSrc || first.src : '', photo };
    if (menu && open) { const m = ring; busy(m, false); ring = null; OD.closeModal('menu'); sh.leaving = Date.now(); }
    else if (ring) { busy(ring, false); ring = null; document.dispatchEvent(new CustomEvent('od:mega:close')); }
    if (first && !calm && r.bottom > 60 && r.top < window.innerHeight) {
      const b = photo.getBoundingClientRect(), z = r.width / b.width;
      sh.fly = photo.animate([{ transform: 'translate(' + (r.left - b.left) + 'px,' + (r.top - b.top + (r.height - b.height * z) / 2) + 'px) scale(' + z + ')' }, { transform: 'none' }], { duration: brief || (H.classList.contains('od-quick') ? 220 : 280), easing: 'cubic-bezier(.2,.8,.2,1)' });
    } else if (photo) photo.classList.add('od-shell__in');
    sheet.style.clipPath = ''; sheet.classList.remove('od-late'); sheet.classList.add('is-full');
    el.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
    if (!window.PageRevealEvent || calm) ss('od_sh', JSON.stringify({ t: Date.now(), u: u.pathname + u.search, h: el.outerHTML, k: bar(header) }));
    sh.t = setTimeout(() => { // when nothing moves any more: the old page can no longer be reached, and it is said once
      sh.quiet = [main].concat(Array.from(main.parentElement.children).filter((x) => x.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_PRECEDING));
      sh.quiet.forEach((x) => { x.inert = true; });
      const s = document.createElement('div'); s.className = 'od-visually-hidden'; s.setAttribute('role', 'status'); document.body.appendChild(s); s.textContent = (OD.motion && OD.motion.wait) || ''; sh.say = s;
    }, 330);
    sh.end = setTimeout(() => unshell(false), 10000); // no answer: this page again, the line goes on
  }
  function unshell(now) {
    const s = sh; if (!s) return;
    if (!now) ss('od_sh', '');
    sh = null; clearTimeout(s.t); clearTimeout(s.end);
    (s.quiet || []).forEach((x) => { x.inert = false; });
    if (s.say) s.say.remove();
    if (s.solid) solid(false);
    H.classList.remove('od-shelled');
    if (s.focus && s.focus !== document.body && document.activeElement !== s.focus && s.focus.isConnected && !now) try { s.focus.focus({ preventScroll: true }); } catch (e) { /* gone */ }
    const both = [s.el, sheet]; sheet = null;
    if (now) both.forEach((n) => n && n.remove());
    else both.forEach((n) => { if (n) { n.classList.add('is-off'); setTimeout(() => n.remove(), 200); } });
  }
  let near = null, t4 = 0;
  document.addEventListener('pointerover', (e) => {
    const a = e.pointerType === 'mouse' && e.target.closest && e.target.closest('a[href]') || null;
    if ((a && a.href) === over) return;
    over = a && a.href; since = e.timeStamp;
    clearTimeout(t4); if (near) { near.classList.remove('od-near'); near = null; }
    if (a) t4 = setTimeout(() => { near = a; a.classList.add('od-near'); }, 100); // fetched now (speculation rules, layout/theme.liquid)
  }, { passive: true });
  /* the shopper closes the menu while the page is on its way: he does not want it any more */
  function stop() {
    if (!ring && !sh) return false;
    reset();
    window.stop();
    Array.prototype.forEach.call(document.images, (i) => { if (!i.complete && i.src) i.src = i.src; }); // photos that were stopped with it
    return true;
  }
  OD.pages = {
    go(url, el) {
      tapped = el || null;
      let u; try { u = new URL(url, window.location.href); } catch (e) { /* the browser says so */ }
      if (going && u && going === u.href) return;
      if (!(el && u && el.href === u.href && leave(el, u))) { if (!(el && el.href)) wait(el); window.location.href = url; }
    },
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
    if (going === a.href) { e.preventDefault(); return; } // tapped twice
    tapped = a;
    if (leave(a, u)) e.preventDefault();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !stop()) reset(); }, true);
  document.addEventListener('click', (e) => { if (ring && e.target.closest && e.target.closest('[data-close-modal="menu"], [data-modal-backdrop="menu"], [data-sm-back]')) stop(); }, true);
  if (window.navigation && navigation.addEventListener) {
    navigation.addEventListener('navigateerror', reset);
    navigation.addEventListener('navigate', (e) => { if (e.navigationType === 'traverse' && !e.destination.sameDocument && !(OD.openModals && OD.openModals.size)) wait(null, true); }); // Back: mostly there at once
  }

  /* ---------- the pages the shopper will probably open, before the tap ----------
     The browser fetches a link that gets the class .od-ahead (speculation rules, layout/theme.liquid): the HTML only, nothing runs, nothing is counted.
     Only when the page is at rest: loaded, no panel, .3s without scrolling, one link after the other, nearest to the middle of the screen first.
     Limits, because the shop refuses an address that asks too often (429): per page 10 products on a computer and 6 on a phone (about 80 KB each), at most 5 and 3 of them at one rest,
     4 links of a menu, 1 way back to the listing, and 20 a minute over all pages. Never with Save-Data, a slow line or a page in the background. */
  (function ahead() {
    const S = window.HTMLScriptElement, net = LINE, small = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
    let off = false; const done = new Set(), left = { product: small ? 6 : 10, menu: 4, back: 1 }; let turn = 0;
    const get = (k) => { try { return JSON.parse(ss(k) || '[]'); } catch (e) { return []; } };
    /* the page before asked for this one early, but it did not come from there: twice = refused, ten minutes without */
    try {
      const n = performance.getEntriesByType('navigation')[0], me = get('od_pf').find((x) => x[1] === window.location.pathname + window.location.search);
      if (n && me && n.type === 'navigate') {
        const age = Date.now() - performance.now() - me[0];
        if (n.deliveryType === 'navigational-prefetch') ss('od_pf_miss', '0');
        else if (age > 2500 && age < 240000) { const m = (+ss('od_pf_miss') || 0) + 1; ss('od_pf_miss', String(m)); if (m > 1) { ss('od_pf_off', String(Date.now() + 600000)); ss('od_pf_miss', '0'); } }
      }
    } catch (e) { /* no matter */ }
    if (!S || !S.supports || !S.supports('speculationrules')) return;
    /* the browser counts the answer time of the shop as distance and calls a good office line "3g": half the numbers then, nothing only below .7 Mbit */
    const slow = net.effectiveType === '3g', most = slow ? 10 : 20;
    if (slow) { left.product /= 2; left.menu = 2; }
    const quick = () => !/2g/.test(net.effectiveType || '') && !(net.effectiveType === '3g' && net.downlink < .7);
    const may = () => !off && !SW() && !document.hidden && !net.saveData && quick() && +(ss('od_pf_off') || 0) < Date.now() && !sh && !sheet;
    OD.pages.refused = () => { off = true; ss('od_pf_off', String(Date.now() + 600000)); };
    function ask(a, kindOf) {
      const u = new URL(a.href), key = u.pathname + u.search, now = Date.now(), log = get('od_pf').filter((x) => now - x[0] < 300000);
      if (left[kindOf] < 1 || done.has(key) || key === window.location.pathname + window.location.search || !kind(u) || log.filter((x) => now - x[0] < 60000).length >= most) return false;
      done.add(key); left[kindOf]--; log.push([now, key]); ss('od_pf', JSON.stringify(log.slice(-40)));
      a.classList.add('od-ahead'); asked.set(a.href, now);
      return true;
    }
    let t = 0, busyTill = 0, tries = 0;
    const calm = (ms) => { clearTimeout(t); t = setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(next, { timeout: 1000 }) : next()), ms); };
    function next() {
      if (left.product < 1 && left.back < 1) return;
      if (!may()) { if (!off && !document.hidden && tries++ < 8) calm(1200); return; } // the line is measured anew all the time: a bad moment is not the end
      if ((OD.openModals && OD.openModals.size) || Date.now() < busyTill) return calm(400);
      const h = window.innerHeight, w = window.innerWidth, way = left.back && $('[data-glide-main]') && Array.from(document.querySelectorAll('[data-breadcrumbs] li a, .od-crumbs__back')).filter((x) => x.offsetWidth).pop();
      if (way && ask(way, 'back')) return calm(450);
      left.back = 0;
      let best = null, d = 1e9;
      document.querySelectorAll('[data-product-card] .od-card__media a[href]').forEach((a) => {
        if (a.classList.contains('od-ahead')) return;
        const r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        if (!r.width || x < 0 || x > w || y < 60 || y > h) return;
        const u = new URL(a.href); if (done.has(u.pathname + u.search)) return;
        const far = Math.abs(y - h / 2) + Math.abs(x - w / 2) / 4;
        if (far < d) { d = far; best = a; }
      });
      if (best && turn < (slow ? 2 : small ? 3 : 5) && ask(best, 'product')) { turn++; calm(small ? 600 : 400); }
    }
    let y0 = window.scrollY;
    const rest = () => { busyTill = Date.now() + 300; if (Math.abs(window.scrollY - y0) > window.innerHeight / 3) { y0 = window.scrollY; turn = 0; } calm(320); };
    window.addEventListener('scroll', rest, { passive: true, capture: true });
    ['touchstart', 'touchmove', 'touchend'].forEach((n) => window.addEventListener(n, rest, { passive: true }));
    document.addEventListener('od:modal:close', () => calm(700));
    document.addEventListener('visibilitychange', () => calm(600));
    const go = () => calm(small ? 900 : 500);
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
    window.addEventListener('pageshow', (e) => { if (e.persisted) { left.product = Math.max(left.product, 2); go(); } });
    /* a group of the menu was opened: its first links on screen */
    let t2 = 0;
    const group = (root) => { clearTimeout(t2); t2 = setTimeout(() => {
      if (!may() || !root) return;
      const list = Array.from(root.querySelectorAll('a[href]')).filter((a) => { const r = a.getBoundingClientRect(); return r.width && r.top > 0 && r.bottom < window.innerHeight && r.left >= 0 && r.right <= window.innerWidth && getComputedStyle(a).visibility !== 'hidden'; });
      let n = 0, i = 0; const one = () => { while (i < list.length && n < 2) { if (ask(list[i++], 'menu')) { n++; t2 = setTimeout(one, 400); return; } } }; one();
    }, 650); };
    document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-sm-open], [data-sm-acc-btn]'); if (b) group(b.closest('[data-sm-acc]') || $('[data-side-menu]')); });
    document.addEventListener('pointerover', (e) => { const li = e.pointerType === 'mouse' && e.target.closest && e.target.closest('[data-nav-item]'); if (li && li !== group.li) { group.li = li; const m = $('._megaMenu_5jgb7_39', li); if (m) group(m); } }, { passive: true });
  })();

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
    if (el.getAnimations) el.getAnimations({ subtree: true }).forEach((n) => n.cancel()); // tapped during the swipe hint: one whole photo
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
    if (line && line.classList.contains('is-on')) line.style.cssText = 'transition:none;transform:none'; // from here on nothing moves: a whole line, not a half one
    if (!e.viewTransition) return;
    const h = $('[data-header]'); if (h) name(h, 'od-header');
    const out = { t: Date.now(), h: !h ? 0 : h.getAttribute('data-dark') === 'true' && window.scrollY <= 40 && !(sh && sh.solid) ? 2 : 1 }, open = OD.openModals ? Array.from(OD.openModals) : [];
    const key = open[open.length - 1], panel = key && $('[data-modal="' + key + '"]'), mega = $('[data-nav-item].is-open > ._megaMenu_5jgb7_39');
    if (sh && !panel) {
      out.s = 1; out.i = sh.src; out.p = sh.file; out.b = window.location.pathname;
      const left = sh.fly && sh.fly.playState === 'running' ? sh.fly.effect.getTiming().duration - (sh.fly.currentTime || 0) : 0, m = sh.leaving && Date.now() - sh.leaving < 480 && $('[data-modal="menu"]');
      if (left > 60) { name(sh.photo, 'od-photo'); out.g = sh.file; out.r = Math.max(140, Math.round(left)); }
      if (m) { name(m, 'od-panel'); out.v = side(m, 'menu'); }
    } else if (panel) {
      const veil = $('[data-modal-backdrop="' + key + '"]');
      name(panel, 'od-panel'); out.v = side(panel, key); if (veil) name(veil, 'od-veil');
    } else if (mega) { name(mega, 'od-panel'); out.v = 'up'; }
    else if (e.activation && e.activation.entry) glide(out, e.activation.entry.url);
    ss('od_vt', JSON.stringify(out));
  });

  /* the page may come back from the browser's memory (Back): without rings, line or open menu, and without a movement of its own */
  window.addEventListener('pagehide', () => {
    if (typeof OD.cartCount === 'number') ss('od_cart_n', String(OD.cartCount));
    reset(true);
    H.classList.add('od-still');
    if (OD.openModals && OD.closeModal) Array.from(OD.openModals).forEach((n) => { if (n !== 'search') OD.closeModal(n); }); // the search keeps its results for Back
    document.dispatchEvent(new CustomEvent('od:page:hide'));
  });
  window.addEventListener('pageshow', (e) => {
    reset(true); tapped = null;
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
    p.then((r) => { if (r.status === 429 && OD.pages.refused) OD.pages.refused(); }, () => {});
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
