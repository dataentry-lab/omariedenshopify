/* od-account.js - My Account page (sections/main-account.liquid)
   Tabs: [data-acct-tab="orders|returns|wishlists|credit|profile|address"] show the matching [data-acct-panel], update the title and
   the URL hash (pushState, back/forward + hashchange handled). Desktop: left column. Phone (up to 768px): no hash = the menu
   ([data-acct-menu]), a hash = that page ([data-acct-page]) with a back button; the two slide past each other (also "help").
   Order drawers open through theme.js (data-open-modal="order-<id>").
   Returns tab: GET /apps/returns/account (Cloudflare program omarieden-returns through the Shopify App Proxy),
   cancel a request: POST /apps/returns/cancel-request. Cancel an order: form inside the drawer, POST /apps/returns/cancel.
   Profile: edited in place, POST /apps/returns/profile. Addresses: assets/od-address.js.
   Track order: panel per order (snippets/account-track-drawer.liquid), GET /apps/returns/track?order=<id>.
   Load More: fetches the paginate next page, appends its order cards + drawers, moves the link on.
   Waiting: OD.ringBtn / OD.ringLink (thin ring, assets/od-cancel-items.js). */
(function () {
  'use strict';
  var OD = window.OD || {};
  var root = document.querySelector('[data-account]');
  if (!root) return;

  var TABS = ['orders', 'returns', 'wishlists', 'credit', 'profile', 'address', 'help'];
  var still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-acct-tab]'));
  var panels = Array.prototype.slice.call(root.querySelectorAll('[data-acct-panel]'));
  var title = root.querySelector('[data-acct-title]');
  var current = '';
  var ring = OD.ringBtn;

  /* '' = no page asked for: the menu on the phone, the orders on desktop. "help" is a page of the phone only */
  var small = window.matchMedia('(max-width: 768px)');
  function hash() {
    var h = (window.location.hash || '').replace(/^#/, '').toLowerCase();
    return TABS.indexOf(h) > -1 && (h !== 'help' || small.matches) ? h : '';
  }

  /* maroon marker that slides to the open tab (desktop) */
  var bar = root.querySelector('.od-acct__bar'), tabBox = root.querySelector('[data-acct-tabs]');
  function moveBar() {
    var a = tabBox && tabBox.querySelector('[data-acct-tab="' + current + '"]');
    if (!bar || !a || !a.offsetHeight) return;
    bar.style.height = a.offsetHeight + 'px';
    bar.style.transform = 'translateY(' + (a.parentNode.offsetTop + (a.offsetParent === a.parentNode ? a.offsetTop : 0)) + 'px)';
    if (!tabBox.classList.contains('has-bar')) { void bar.offsetWidth; tabBox.classList.add('has-bar'); }
  }
  window.addEventListener('resize', moveBar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveBar);
  /* plays a short entrance once: cls is an animation class in od-account.css */
  function play(el, cls) { if (!el || still) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  function show(name) {
    if (TABS.indexOf(name) === -1) name = 'orders';
    panels.forEach(function (p) { p.hidden = p.getAttribute('data-acct-panel') !== name; });
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-acct-tab') === name, desktop = t.classList.contains('_tab__link_dllx9_30');
      if (desktop) {
        t.classList.toggle('_active_dllx9_71', on);
        if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
      }
      if (on && title && desktop !== small.matches) title.textContent = t.getAttribute('data-acct-label') || t.textContent.trim();
    });
    root.setAttribute('data-acct-current', name);
    var moved = current && current !== name;
    current = name; moveBar();
    if (moved) panels.forEach(function (p) { if (!p.hidden) play(p, 'od-acct-in'); });
    if (name === 'returns') loadRx(false);
  }

  /* ---------- phone: menu and page ---------- */
  var menu = root.querySelector('[data-acct-menu]'), page = root.querySelector('[data-acct-page]'), menuY = 0, sliding = null;
  var head = document.querySelector('[data-header]');
  function measure() { /* the header stays on top while scrolling: the back button sits under it */
    if (!head) return;
    var p = window.getComputedStyle(head).position;
    root.style.setProperty('--acct-top', (p === 'sticky' || p === 'fixed' ? head.offsetHeight : 0) + 'px');
    root.style.setProperty('--acct-head', head.offsetHeight + 'px');
  }
  function jump(y) { window.scrollTo({ top: Math.max(0, y), behavior: 'instant' }); }
  /* both lie on top of each other while they move: the one that leaves keeps its place on the screen, then it is gone */
  function view(to, soft) {
    var from = root.getAttribute('data-view'), inn = to === 'menu' ? menu : page, out = to === 'menu' ? page : menu;
    if (from === to) return;
    if (sliding) sliding();
    if (!small.matches) { root.setAttribute('data-view', to); return; }
    var y = window.pageYOffset, was = out.getBoundingClientRect().top, base = root.getBoundingClientRect().top + y - (parseFloat(root.style.getPropertyValue('--acct-top')) || 0);
    if (from === 'menu') menuY = y;
    root.classList.add('is-sliding'); root.setAttribute('data-view', to); inn.inert = false;
    jump(to === 'menu' ? menuY : Math.min(y, base));
    out.style.top = (was - root.getBoundingClientRect().top) + 'px'; out.inert = true;
    var focus = to === 'menu' ? menu.querySelector('[data-acct-tab="' + current + '"]') : root.querySelector('[data-acct-back]');
    if (focus) focus.focus({ preventScroll: true });
    var end = function () { sliding = null; root.classList.remove('is-sliding'); out.style.top = ''; out.inert = false; runs.forEach(function (r) { r.cancel(); }); }, runs = [];
    sliding = end;
    if (!soft || still || !inn.animate) return end();
    var d = document.documentElement.dir === 'rtl' || document.body.dir === 'rtl' ? -1 : 1, o = { duration: 480, easing: 'cubic-bezier(.25,.8,.4,1)', fill: 'both' };
    var side = [{ transform: 'translateX(' + 100 * d + '%)' }, { transform: 'none' }], under = [{ transform: 'translateX(' + -26 * d + '%)', opacity: 0 }, { transform: 'none', opacity: 1 }];
    if (to === 'menu') { side.reverse(); }
    if (to === 'page') { under.reverse(); }
    runs = [page.animate(side, o), menu.animate(under, o)];
    runs[0].onfinish = function () { if (sliding === end) end(); };
  }
  /* draws what the address says. soft = with movement */
  function sync(soft) {
    var h = hash();
    if (h || !small.matches) show(h || 'orders');
    view(h ? 'page' : 'menu', soft);
  }
  function go(name) {
    if (name === hash() || (!hash() && !small.matches && name === 'orders')) return;
    try { window.history.pushState({ acct: name, menu: !hash() }, '', '#' + name); } catch (e) { window.location.hash = name; }
    sync(true);
  }
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-acct-tab]');
    if (t) { e.preventDefault(); go(t.getAttribute('data-acct-tab')); return; }
    if (e.target.closest('[data-acct-back]')) {
      if (window.history.state && window.history.state.menu) { window.history.back(); return; }
      try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch (err) { /* old browser */ }   /* opened from a link */
      sync(true);
    }
  });
  window.addEventListener('resize', measure);
  window.addEventListener('load', measure);
  var turn = function () { if (sliding) sliding(); measure(); sync(false); };
  if (small.addEventListener) small.addEventListener('change', turn); else if (small.addListener) small.addListener(turn);
  /* phone: an open order / track panel has its own step in the history, so "back" closes the panel and the page behind it stays.
     Closed in another way (cross, dark area, Escape): its step is taken back too */
  function panelOpen() { var n = ''; if (OD.openModals) OD.openModals.forEach(function (m) { if (root.querySelector('.od-acct-drawer[data-modal="' + m + '"]')) n = m; }); return n; }
  function panelStep() {
    var s = window.history.state || {}, n = panelOpen();
    if (n && s.panel === n) return;
    if (n && small.matches) { try { window.history[s.panel ? 'replaceState' : 'pushState']({ acct: s.acct, menu: s.menu, panel: n }, ''); } catch (e) { /* old browser */ } }
    else if (!n && s.panel) window.history.back();
  }
  function panelBack() {   /* after a step in the history: true = a panel was closed or opened */
    var want = (window.history.state || {}).panel || '', n = panelOpen();
    if (n && n !== want) OD.closeModal(n);
    if (want && n !== want && small.matches && OD.openModal && root.querySelector('.od-acct-drawer[data-modal="' + want + '"]')) OD.openModal(want);
    return n !== want;
  }
  var watch = window.MutationObserver ? new MutationObserver(panelStep) : null;
  document.addEventListener('od:modal:open', function (e) {
    var m = e.detail && root.querySelector('.od-acct-drawer[data-modal="' + e.detail.name + '"]');
    if (!m || !watch) return;
    watch.observe(m, { attributes: true, attributeFilter: ['class'] }); panelStep();
  });

  /* scroll position: ours while the menu and the pages change places, so the browser must not move the page too */
  var KEEP = 'od_acct_y', nav = (window.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
  function manual() { try { window.history.scrollRestoration = small.matches ? 'manual' : 'auto'; } catch (e) { /* old browser */ } }
  window.addEventListener('pagehide', function () { try { sessionStorage.setItem(KEEP, JSON.stringify([window.location.hash, window.pageYOffset, menuY])); } catch (e) { /* private window */ } });

  /* ---------- Sign out and links that open another page ---------- */
  function signingOut(a, on) {
    var row = a.closest('._tab_dllx9_30') || a.parentNode, end = a.querySelector('[data-acct-end]'), word = a.querySelector('[data-acct-out]');
    if (!!a._was === !!on) return;
    row.parentNode.classList.toggle('od-acct-leaving', on); row.classList.toggle('is-leaving', on);
    if (on) { a._was = [end.innerHTML, word.textContent]; end.innerHTML = '<span class="od-ring" aria-hidden="true"></span>'; word.textContent = T.signing_out; }
    else { end.innerHTML = a._was[0]; word.textContent = a._was[1]; a._was = null; }
  }
  root.addEventListener('click', function (e) {
    var a = e.target.closest('[data-acct-logout]');
    if (a) {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (a._was && e.isTrusted) { e.preventDefault(); return; }   /* second tap. od-bag.js saves the bag first and clicks once more by itself */
      signingOut(a, true); clearTimeout(a._t); a._t = setTimeout(function () { signingOut(a, false); }, 20000);
      try { sessionStorage.setItem('od_signed_out', Date.now()); } catch (err) { /* private window */ }   /* the page after it says "You are signed out" */
      return;
    }
    if ((a = e.target.closest('a.od-acct__btn--return, a.od-acct-return, a.od-acct-rx__start'))) OD.ringLink(a, e);
  });
  try { sessionStorage.removeItem('od_signed_out'); } catch (e) { /* private window */ }
  window.addEventListener('pageshow', function (e) { if (e.persisted) Array.prototype.forEach.call(root.querySelectorAll('[data-acct-logout]'), function (a) { signingOut(a, false); }); });

  /* pieces in the wishlist, on the menu row */
  function wlCount() {
    var el = root.querySelector('[data-acct-wl]'); if (!el || !OD.wlGet) return;
    var n = OD.wlGet().length, C = {}; try { C = JSON.parse(root.querySelector('[data-ci-t]').textContent); } catch (e) { C = {}; }
    el.textContent = !n ? '' : (n === 1 ? C.p1 : n === 2 ? C.p2n : AR && n % 100 >= 3 && n % 100 <= 10 ? C.pf : C.pm || '').replace('%n%', n);
  }
  document.addEventListener('od:wishlist', wlCount);

  /* ---------- strings + helpers ---------- */
  var T = {};
  try { T = JSON.parse(root.querySelector('[data-acct-t]').textContent); } catch (e) { T = {}; }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(path, body) {
    var o = { credentials: 'same-origin', headers: { 'Accept': 'application/json' } };
    if (body) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch('/apps/returns' + path, o).then(function (r) { return r.json().catch(function () { return { error: 'server' }; }); });
  }

  /* ---------- Returns and exchanges tab ---------- */
  var rxState = '';
  var AR = /^ar/.test(T.locale || '');
  var SYM = root.querySelector('[data-ci-sar]'); SYM = SYM ? SYM.innerHTML.trim() : 'SAR ';   /* riyal symbol */
  function money(n) { return '<span class="od-acct-inl" data-cur-skip>' + SYM + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</span>'; }   /* HTML */
  function when(iso, time) {
    if (!iso) return '';
    try {
      var d = new Date(iso), loc = AR ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', z = 'Asia/Riyadh';
      var day = d.toLocaleDateString(loc, { day: 'numeric', month: 'short', timeZone: z });
      return time ? day + (AR ? '، ' : ', ') + d.toLocaleTimeString(AR ? loc : 'en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: z }).toLowerCase() : day;
    } catch (e) { return ''; }
  }
  var TICK = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="3.2"/></svg>';
  /* rows: { t, d, on: 0 to come | 1 done | 2 now, more } ; dir 'h' = across, 'v' = down */
  function stepsHtml(rows, dir) {
    return '<ol class="od-acct-steps od-acct-steps--' + dir + '">' + rows.map(function (x, i) {
      var nx = rows[i + 1];
      return '<li class="' + (x.on ? 'is-done' : '') + (x.on === 2 ? ' is-now' : '') + '" style="--k:' + i + '"' + (x.on === 2 ? ' aria-current="step"' : '') + '>' +
        (nx ? '<u class="' + (nx.on ? 'is-full' : '') + '" aria-hidden="true"></u>' : '') + '<i aria-hidden="true">' + (x.on === 1 ? TICK : '') + '</i><span>' + esc(x.t) + '</span>' + (x.d ? '<small>' + esc(x.d) + '</small>' : '') + (x.more || '') + '</li>';
    }).join('') + '</ol>';
  }
  function rxCard(r, n) {
    var dates = r.dates || [r.at];
    var steps = stepsHtml((T.steps || []).map(function (x, i) { return { t: x, d: i < r.step ? when(dates[i]) : '', on: i + 1 < r.step || r.step === 4 ? (i < r.step ? 1 : 0) : (i + 1 === r.step ? 2 : 0) }; }), 'h');
    var st = r.status === 'OPEN' && r.step === 3 ? T.st.PICKUP : (T.st[r.status] || r.status);
    var pieces = (r.pieces || []).map(function (p) {
      return '<div class="od-acct-rx__piece">' + (p.image ? '<img alt="" loading="lazy" src="' + esc(p.image) + (p.image.indexOf('?') > -1 ? '&' : '?') + 'width=120">' : '<span class="od-acct-rx__noimg"></span>') +
        '<p>' + esc(p.name) + (p.qty > 1 ? ' &times;' + p.qty : '') + (p.get ? '<br><small>' + esc(T.rx_for) + ' ' + esc(p.get) + '</small>' : '') + '</p></div>';
    }).join('');
    return '<div class="od-acct-rx__card od-acct-in' + (r.stopped ? ' is-stopped' : '') + '" style="--n:' + (n || 0) + '" data-rx="' + esc(r.id) + '" data-order="' + esc(r.order_id) + '">' +
      '<div class="od-acct-rx__top"><h4>' + esc(r.exchange ? T.rx_exchange : T.rx_return) + ' <bdi dir="ltr">' + esc(r.name) + '</bdi></h4><span class="od-acct-rx__pill' + (r.status === 'CLOSED' ? ' is-ok' : '') + '">' + esc(st) + '</span></div>' +
      pieces + (r.refunded > 0 ? '<p class="od-acct-rx__money">' + esc(T.rx_refunded) + ': ' + money(r.refunded) + '</p>' : (!r.stopped && !r.exchange && r.step < 4 ? '<p class="od-acct-rx__money">' + esc(T.rx_later) + '</p>' : '')) +
      (r.stopped ? '' : steps) +
      (r.cancelable ? '<button type="button" class="_btn_lnddl_30 od-acct-rx__cancel" data-rx-cancel>' + esc(T.rx_cancel) + '</button><p class="od-acct-cancel__err" role="alert" data-rx-err hidden></p>' : '') + '</div>';
  }

  /* ---------- Track order panel ---------- */
  var K = T.track || {}, seen = {};
  var CITY = { riyadh: 'الرياض', dhahran: 'الظهران', dharan: 'الظهران', dammam: 'الدمام', khobar: 'الخبر', 'al khobar': 'الخبر', alkhobar: 'الخبر', 'al-khobar': 'الخبر', jeddah: 'جدة', makkah: 'مكة المكرمة', mecca: 'مكة المكرمة', madinah: 'المدينة المنورة', medina: 'المدينة المنورة', jubail: 'الجبيل', 'al jubail': 'الجبيل', tabuk: 'تبوك', abha: 'أبها', taif: 'الطائف', buraydah: 'بريدة', hail: 'حائل', manama: 'المنامة', 'kuwait city': 'مدينة الكويت', kuwait: 'الكويت', doha: 'الدوحة', dubai: 'دبي', 'abu dhabi': 'أبوظبي', muscat: 'مسقط' };
  function city(c) { c = String(c || ''); if (/^dharan$/i.test(c)) c = 'Dhahran'; return AR ? (CITY[c.toLowerCase()] || c) : c; }
  function put(t, o) { return String(t || '').replace(/\{(\w+)\}/g, function (m, k) { return o[k] == null ? m : AR && /^[\x00-\x7F]+$/.test(o[k]) ? '\u2068' + o[k] + '\u2069' : o[k]; }); }
  function kv(k, v) { return '<li><span>' + esc(k) + '</span><span>' + v + '</span></li>'; }
  var COPY = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 8h12v12H8z"/><path d="M16 8V4H4v12h4"/></svg>';
  function parcelHtml(d, p, box) {
    var c = p.own ? K.own : (p.company || K.courier), st = p.state, done = st === 'delivered', moving = !!p.way || done;
    var place = (p.updates || []).filter(function (u) { return u.city; })[0], sub = [];
    if (st === 'packed') sub.push(p.number ? K.s.ready : K.s.soon);
    if (st === 'way') { sub.push(p.own ? K.s.own : put(K.s.courier, { c: c })); if (!p.own) { if (p.expected) sub.push(put(K.s.expected, { d: when(p.expected) })); else if (place) sub.push(put(K.s.seen, { city: city(place.city) })); } }
    if (done && p.by) sub.push(put(K.s.by, { n: p.by }));
    if (st === 'attempted') sub.push(K.s.attempted);
    if (st === 'back') sub.push(K.s.back);
    var ups = (p.updates || []).map(function (u) { return '<li><span>' + esc(put(K.u[u.k], { c: c }) + (u.city && u.k !== 'collected' ? (AR ? '، ' : ', ') + city(u.city) : '')) + '</span><span>' + esc(when(u.at, true)) + '</span></li>'; }).join('');
    var rows = [{ t: K.st.received, d: when(d.received, true), on: 1 }, { t: K.st.packed, d: when(p.packed, true), on: moving ? 1 : 2 },
      { t: K.st.way, d: p.way ? when(p.way, true) : (done ? '' : K.later), on: done ? 1 : moving ? 2 : 0, more: ups ? '<ul class="od-acct-track__ups">' + ups + '</ul>' : '' },
      { t: K.st.delivered, d: done ? when(p.delivered, true) : (p.expected ? put(K.expected, { d: when(p.expected) }) : K.later), on: done ? 1 : 0 }];
    var info = kv(K.by, '<bdi>' + esc(c) + '</bdi>');
    if (p.number) info += kv(p.own ? K.number_own : K.number, '<bdi dir="ltr">' + esc(p.number) + '</bdi>');
    if (p.own && p.link) info += kv(K.link, '<button type="button" class="od-acct-track__copy" data-track-copy="' + esc(p.link) + '" title="' + esc(K.copy) + '"><bdi dir="ltr">track.omarieden.com</bdi>' + COPY + '</button>');
    if (box.getAttribute('data-city')) info += kv(K.address, '<bdi>' + esc(city(box.getAttribute('data-city'))) + '</bdi>');
    return '<span class="od-acct-rx__pill' + (done ? ' is-ok' : '') + '">' + esc(K.st[st]) + '</span><h3 class="od-acct-track__h">' + esc(K.h[st]) + '</h3>' + (sub.length ? '<p class="od-acct-track__s">' + esc(sub.join(' ')) + '</p>' : '') +
      '<div class="od-acct-track__box">' + stepsHtml(rows, 'v') + '</div>' +
      (p.number || p.company || p.link ? '<h4 class="od-acct-track__t">' + esc(K.details) + '</h4><div class="od-acct-track__box"><ul class="od-acct-track__kv">' + info + '</ul></div>' : '') +
      (!p.own && p.link ? '<a class="_btn_lnddl_30 od-acct-track__btn" href="' + esc(p.link) + '" target="_blank" rel="noopener">' + esc(p.company ? put(K.on, { c: p.company }) : K.on_any) + '</a>' : '');
  }
  var HELP = function () { return '<p class="od-acct-track__help">' + esc(K.help) + ' WhatsApp <a href="https://wa.me/966532135050" target="_blank" rel="noopener"><bdi dir="ltr">+966 53 213 5050</bdi></a></p>'; };
  function drawTrack(box, d) {
    var ps = d.parcels || [], ret = box.getAttribute('data-return'), h;
    if (!ps.length) h = '<span class="od-acct-rx__pill">' + esc(K.st.received) + '</span><h3 class="od-acct-track__h">' + esc(K.h.received) + '</h3><div class="od-acct-track__box">' +
      stepsHtml([{ t: K.st.received, d: when(d.received, true), on: 2 }, { t: K.st.packed, d: K.later, on: 0 }, { t: K.st.way, d: K.later, on: 0 }, { t: K.st.delivered, d: K.later, on: 0 }], 'v') + '</div>';
    else h = ps.map(function (p, i) { return (ps.length > 1 ? '<p class="od-acct-track__n">' + esc(put(K.parcel, { i: i + 1, n: ps.length })) + '</p>' : '') + parcelHtml(d, p, box); }).join('<hr class="od-acct-track__hr">');
    if (d.more) h += '<p class="od-acct-track__s">' + esc(K.more) + '</p>';
    if (ret && ps.length && !d.more && ps.every(function (p) { return p.state === 'delivered'; })) h += '<a class="_btn_lnddl_30 od-acct-track__btn od-acct__btn--return" href="' + esc(ret) + '">' + esc(T.return_exchange) + '</a>';
    box.innerHTML = '<div class="od-acct-in">' + h + HELP() + '</div>';
  }
  function loadTrack(box) {
    var id = box.getAttribute('data-acct-track'), c = seen[id];
    if (c && Date.now() - c.at < 60000) { drawTrack(box, c.d); return; }
    box.setAttribute('aria-busy', 'true');
    var bad = function () { box.innerHTML = '<p class="od-acct-track__s" role="alert">' + esc(K.err) + '</p><button type="button" class="_btn_lnddl_30 od-acct-track__btn" data-track-retry>' + esc(K.retry) + '</button>' + HELP(); };
    api('/track?order=' + encodeURIComponent(id)).then(function (d) {
      if (!d || !d.ok) return bad();
      seen[id] = { at: Date.now(), d: d }; drawTrack(box, d);
    }).catch(bad).then(function () { box.removeAttribute('aria-busy'); });
  }
  /* the word on each order card: packed, on the way, delivered (Shopify's page data only knows "fulfilled") */
  var states = null, live = null;
  function paintStates() {
    /* Arabic: Shopify prints the month in English */
    if (AR) Array.prototype.forEach.call(root.querySelectorAll('[data-acct-date]'), function (el) {
      var d = new Date(el.getAttribute('data-acct-date').replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
      if (!isNaN(d)) el.textContent = d.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' });
      el.removeAttribute('data-acct-date');
    });
    if (live && window.OD && OD.ciPaint) OD.ciPaint(root, live);   /* cancel single pieces: od-cancel-items.js */
    if (!states) return;
    Object.keys(states).forEach(function (id) {
      var word = K.st && K.st[states[id]]; if (!word) return;
      Array.prototype.forEach.call(root.querySelectorAll('[data-acct-order="' + id + '"] [data-acct-live], [data-modal="order-' + id + '"] [data-acct-live]'), function (el) { el.textContent = word; });
    });
  }
  paintStates();
  function loadStates() { return api('/track?all=1').then(function (d) { if (d && d.ok) { live = d; states = d.states || {}; paintStates(); } }).catch(function () {}); }
  if (root.querySelector('[data-acct-order]')) loadStates();
  root.addEventListener('od:acct:reload', loadStates);

  var back = null;
  document.addEventListener('click', function (e) { var o = e.target.closest && e.target.closest('[data-open-modal]'); if (o && root.contains(o)) back = o; }, true);
  document.addEventListener('od:modal:open', function (e) {
    var name = (e.detail && e.detail.name) || '', m = /^(track|order)-/.test(name) && root.querySelector('[data-modal="' + name + '"]');
    if (!m) return;
    var x = m.querySelector('[data-close-modal]'); if (x) setTimeout(function () { try { x.focus({ preventScroll: true }); } catch (err) {} }, 60);
    var box = m.querySelector('[data-acct-track]'); if (box) loadTrack(box);
  });
  root.addEventListener('keydown', function (e) {
    var x = e.target.closest && e.target.closest('.od-acct-drawer [data-close-modal]');
    if (x && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); x.click(); if (back && back.isConnected) back.focus({ preventScroll: true }); }
  });
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-track-retry]');
    if (b) { var bx = b.closest('[data-acct-track]'); bx.innerHTML = '<div class="od-skel od-acct-track__sk"></div>'; loadTrack(bx); return; }
    if ((b = e.target.closest('[data-track-copy]'))) {
      var url = b.getAttribute('data-track-copy'), ok = function () { if (!b.isConnected) return; b.classList.add('is-ok'); b.innerHTML = esc(K.copied) + ' ' + TICK; };
      var old = function () { var t = document.createElement('textarea'); t.value = url; t.style.cssText = 'position:fixed;opacity:0'; b.parentNode.appendChild(t); t.select(); try { if (document.execCommand('copy')) ok(); } catch (err) {} t.remove(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, old); else old();
    }
  });

  function loadRx(force) {
    var list = root.querySelector('[data-acct-rx-list]');
    if (!list || (rxState && !force)) return;
    rxState = 'loading';
    api('/account').then(function (d) {
      if (!d || !d.ok) { list.innerHTML = '<p class="od-acct-rx__msg">' + esc(T.rx_error) + '</p>'; rxState = ''; return; }
      rxState = 'done';
      list.innerHTML = d.requests.length ? d.requests.map(function (r, n) { return rxCard(r, n); }).join('') : '<p class="od-acct-rx__msg">' + esc(T.rx_empty) + '</p>';
    }).catch(function () { list.innerHTML = '<p class="od-acct-rx__msg">' + esc(T.rx_error) + '</p>'; rxState = ''; });
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-rx-cancel]');
    if (!b || !root.contains(b)) return;
    var card = b.closest('[data-rx]'), err = card.querySelector('[data-rx-err]');
    if (b.disabled) return;
    if (!b.hasAttribute('data-armed')) { b.setAttribute('data-armed', ''); b.textContent = T.rx_cancel_sure; return; }
    b.disabled = true; ring(b, true);
    api('/cancel-request', { order: card.getAttribute('data-order'), ret: card.getAttribute('data-rx'), locale: T.locale }).then(function (d) {
      if (d && d.ok) { loadRx(true); return; }
      ring(b, false); b.disabled = false; b.removeAttribute('data-armed'); b.textContent = T.rx_cancel;
      err.textContent = d && d.error === 'too_late' ? T.rx_too_late : (d && d.error === 'rate' ? T.err_rate : T.err); err.hidden = false;
    }).catch(function () { ring(b, false); b.disabled = false; b.removeAttribute('data-armed'); b.textContent = T.rx_cancel; err.textContent = T.err; err.hidden = false; });
  });

  /* ---------- Cancel order (form inside the order drawer) ---------- */
  function cancelBox(id) { return root.querySelector('[data-acct-cancel="' + id + '"]'); }
  function showCancel(box, on) {
    if (!box) return;
    var wrap = box.closest('.od-acct-drawer__container');
    box.classList.toggle('is-open', on); box.inert = !on;
    var rest = wrap.querySelector('[data-acct-drawer-rest]'); if (rest) { rest.hidden = on; if (!on) play(rest, 'od-acct-in'); }
    var opener = wrap.querySelector('[data-acct-cancel-show]'); if (opener) opener.hidden = on || box.hasAttribute('data-done');
  }
  root.addEventListener('click', function (e) {
    var t;
    if ((t = e.target.closest('[data-acct-cancel-open]'))) { showCancel(cancelBox(t.getAttribute('data-acct-cancel-open')), true); return; }
    if ((t = e.target.closest('[data-open-modal^="order-"]')) && !t.hasAttribute('data-acct-cancel-open')) {
      var bx = cancelBox(t.getAttribute('data-open-modal').replace('order-', '')); if (bx && !bx.hasAttribute('data-done')) showCancel(bx, false); return;
    }
    if ((t = e.target.closest('[data-acct-cancel-show]'))) { showCancel(t.closest('.od-acct-drawer__container').querySelector('[data-acct-cancel]'), true); return; }
    if ((t = e.target.closest('[data-acct-cancel-keep]'))) { showCancel(t.closest('[data-acct-cancel]'), false); return; }
    if ((t = e.target.closest('[data-reason]'))) {
      var box = t.closest('[data-acct-cancel]');
      Array.prototype.forEach.call(box.querySelectorAll('[data-reason]'), function (c) { var on = c === t; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      box.setAttribute('data-picked', t.getAttribute('data-reason'));
      box.querySelector('[data-acct-err="reason"]').hidden = true; return;
    }
    if ((t = e.target.closest('[data-acct-cancel-go]'))) {
      var bx2 = t.closest('[data-acct-cancel]'), id = bx2.getAttribute('data-acct-cancel');
      var reason = bx2.getAttribute('data-picked') || '', tick = bx2.querySelector('[data-acct-cancel-tick]');
      var eS = bx2.querySelector('[data-acct-err="server"]');
      bx2.querySelector('[data-acct-err="reason"]').hidden = !!reason;
      bx2.querySelector('[data-acct-err="tick"]').hidden = tick.checked;
      eS.hidden = true;
      if (!reason || !tick.checked || t.disabled) return;
      t.disabled = true; ring(t, true);
      api('/cancel', { order: id, reason: reason, locale: T.locale }).then(function (d) {
        if (d && d.ok) {
          ring(t, false); bx2.setAttribute('data-done', '');
          bx2.querySelector('[data-acct-cancel-form]').hidden = true;
          bx2.querySelector('[data-acct-cancel-done]').hidden = false; play(bx2.querySelector('[data-acct-cancel-done]'), 'od-acct-in');
          var card = root.querySelector('[data-acct-order="' + id + '"]');
          if (card) {
            var c = card.querySelector('[data-acct-cancel-open]'); if (c) c.remove();
            var s1 = card.querySelector('[data-acct-status]'); if (s1) s1.textContent = T.cancelled;
          }
          var s2 = bx2.closest('.od-acct-drawer__container').querySelector('[data-acct-drawer-rest] [data-acct-status]'); if (s2) s2.textContent = T.cancelled;
          return;
        }
        t.disabled = false; ring(t, false);
        eS.textContent = d && (d.error === 'packed' || d.error === 'already_cancelled') ? T.err_packed : (d && d.error === 'rate' ? T.err_rate : T.err); eS.hidden = false;
      }).catch(function () { t.disabled = false; ring(t, false); eS.textContent = T.err; eS.hidden = false; });
    }
  });
  document.addEventListener('change', function (e) { if (e.target.matches && e.target.matches('[data-acct-cancel-tick]')) { var b = e.target.closest('[data-acct-cancel]'); b.querySelector('[data-acct-err="tick"]').hidden = true; } });

  /* ---------- Profile: edit in place ----------
     POST /apps/returns/profile. The program takes the customer from Shopify's signed request and answers with the
     fresh profile, which is what gets drawn. */
  function meErr(d) {
    if (!d || !d.error) return T.me_err;
    var f = (T.me_fields || {})[d.field] || '';
    if (d.error === 'required' && f) return T.me_err_required.replace('%field%', f);
    if (d.error === 'invalid' && f) return T.me_err_invalid.replace('%field%', f);
    if (d.error === 'phone_taken') return T.me_err_phone_taken;
    if (d.error === 'rate') return T.me_err_rate;
    return T.me_err;
  }
  function meMsg(el, text, bad) {
    if (!el) return;
    el.textContent = text || ''; el.hidden = !text; el.classList.toggle('is-bad', !!bad);
    if (text && !bad) { el.insertAdjacentHTML('afterbegin', '<span class="od-acct-ok">' + TICK + '</span>'); play(el, 'od-acct-in'); }
  }
  function meMark(form, field) {
    Array.prototype.forEach.call(form.querySelectorAll('.is-bad-field'), function (x) { x.classList.remove('is-bad-field'); });
    var f = field && form.querySelector('[name="' + field + '"]');
    if (f) { f.classList.add('is-bad-field'); try { f.focus(); } catch (e) {} }
  }
  function meBusy(form, on) {
    var b = form.querySelector('[data-me-save]');
    if (b) { b.disabled = on; ring(b, on); }
  }
  function meSend(form, path, body, done) {
    var msg = form.querySelector('[data-me-msg]');
    meMsg(msg, ''); meMark(form, ''); meBusy(form, true);
    api(path, body).then(function (d) {
      meBusy(form, false);
      if (d && d.ok) { done(d, msg); return; }
      meMsg(msg, meErr(d), true); meMark(form, d && d.field);
    }).catch(function () { meBusy(form, false); meMsg(msg, T.me_err, true); });
  }

  var pf = root.querySelector('[data-me-profile]');
  if (pf) pf.addEventListener('submit', function (e) {
    e.preventDefault();
    meSend(pf, '/profile', { first: pf.elements.first.value, last: pf.elements.last.value, phone: pf.elements.phone.value }, function (d, msg) {
      if (d.profile) {
        pf.elements.first.value = d.profile.first; pf.elements.last.value = d.profile.last; pf.elements.phone.value = d.profile.phone;
        var ini = pf.querySelector('[data-me-initials]');
        if (ini) ini.textContent = ((d.profile.first || '').charAt(0) + (d.profile.last || '').charAt(0)).toUpperCase();
      }
      meMsg(msg, T.me_saved, false);
    });
  });

  /* a back swipe of the phone brings its own movement (hasUAVisualTransition): then none of ours */
  window.addEventListener('popstate', function (e) { var p = panelBack(); sync(!e.hasUAVisualTransition && !p); });
  window.addEventListener('hashchange', function () { sync(true); });
  measure(); manual();
  window.addEventListener('load', panelStep);   /* the page was loaded again on the step of a panel: the panel is closed now */
  document.addEventListener('DOMContentLoaded', wlCount);   /* theme.js runs after this file */
  if (small.addEventListener) small.addEventListener('change', manual);
  root.setAttribute('data-view', small.matches && !hash() ? 'menu' : 'page'); show(hash() || 'orders');
  if (small.matches && /^(back_forward|reload)$/.test(nav.type)) try {
    var kept = JSON.parse(sessionStorage.getItem(KEEP) || 'null');
    if (kept && kept[0] === window.location.hash) { menuY = kept[2] || 0; jump(kept[1] || 0); }
  } catch (e) { /* private window */ }

  /* ---------- Load More (paginate next page) ---------- */
  root.addEventListener('click', function (e) {
    var a = e.target.closest('[data-acct-more]');
    if (!a || !root.contains(a)) return;
    e.preventDefault();
    if (a.classList.contains('is-loading')) return;
    var href = a.getAttribute('href') || '';
    var url = href.split('#')[0];
    if (!url) return;
    a.classList.add('is-loading'); ring(a, true);
    fetch(url, { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var list = root.querySelector('[data-acct-orders]');
        var drawers = root.querySelector('[data-acct-drawers]');
        var cards = doc.querySelectorAll('[data-acct-orders] > [data-acct-order]');
        var newDrawers = doc.querySelectorAll('[data-acct-drawers] > *');
        Array.prototype.forEach.call(cards, function (c, n) {
          if (root.querySelector('[data-acct-order="' + c.getAttribute('data-acct-order') + '"]')) return;
          c = document.adoptNode(c); c.style.setProperty('--n', n); list.insertBefore(c, a); play(c, 'od-acct-in');
        });
        Array.prototype.forEach.call(newDrawers, function (d) {
          var name = d.getAttribute('data-modal') || d.getAttribute('data-modal-backdrop');
          if (name && root.querySelector('[data-modal="' + name + '"]') && d.hasAttribute('data-modal')) return;
          if (name && root.querySelector('[data-modal-backdrop="' + name + '"]') && d.hasAttribute('data-modal-backdrop')) return;
          drawers.appendChild(document.adoptNode(d));
        });
        paintStates();
        var next = doc.querySelector('[data-acct-more]');
        if (next && next.getAttribute('href') && next.getAttribute('href').split('#')[0] !== url) {
          a.setAttribute('href', next.getAttribute('href'));
        } else {
          a.remove();
        }
      })
      .catch(function () { window.location.href = href; })
      .then(function () { a.classList.remove('is-loading'); ring(a, false); });
  });
})();
