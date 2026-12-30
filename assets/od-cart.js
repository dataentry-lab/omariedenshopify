/* od-cart.js: the bag, drawer ("Shopping Bag") and bag page (/cart). Loaded after theme.js, uses window.OD helpers.
   29 Dec 2026: rows stay in the page. Every answer of the shop is compared with what is shown and only the difference is touched:
   a row folds away, a new one unfolds with its photo already loaded, numbers change in place. Nothing is drawn again, photos never reload.
   - remove / quantity / move to wishlist show at once (counted here), the request follows; the shop's answer corrects it or puts it back
   - requests go out one at a time, only the last wish of a row is sent
   - the drawer opens on the header bag icon; after an add (od:cart:add) it is only brought up to date, it does not open
   - 2.5 s after a change the section as Liquid prints it is read and compared (translations, discounts), again only differences are touched
   Who else touches the bag: od-bag.js, od-bagtime.js and snippets/bag-out.liquid call OD.cartDrawer.render(cart); od-gwp.js, bagHeal and
   od-bag.js send od:cart:healed; od-currency.js converts prices that appear. */
(function () {
  'use strict';
  const OD = window.OD;
  if (!OD) return;
  const $ = OD.$, $$ = OD.$$, on = OD.on;
  const SECTION = 'cart-drawer', DUR = 500, EASE = 'cubic-bezier(.4,0,.2,1)';

  const drawer = () => $('[data-cart-drawer]');
  const inner = () => $('[data-cart-drawer-content]');
  const pageEl = () => $('[data-cart-page]');
  const isCartPage = () => document.body.classList.contains('template-cart') || (OD.cartUrl && window.location.pathname.replace(/\/$/, '') === OD.cartUrl.replace(/\/$/, ''));
  const isOpen = () => !!(OD.openModals && OD.openModals.has('cart'));
  const still = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* the two places a bag is shown */
  const DRAWER = { name: 'drawer', root: inner, moving: () => isOpen() && !document.hidden, row: '[data-cartd-item]', host: '[data-cartd-items]', bag: '[data-cartd-bag]', empty: '[data-cartd-empty]', foot: '[data-cartd-footer]',
    count: '[data-cart-drawer-count]', sub: '[data-cartd-subtotal]', price: '_checkoutCard__right__details__price_1tn6c_95', was: '_strikeThrough_1tn6c_34 od-cartd-item__was' };
  const PAGE = { name: 'page', root: pageEl, moving: () => !document.hidden, row: '[data-cartp-item]', host: '[data-cartp-items]', bag: '[data-cartp-bag]', empty: '[data-cartp-empty]', foot: '[data-cartp-sum]',
    count: '[data-cartp-count]', sub: '[data-cartp-subtotal]', price: '_checkoutCard__right__details__price_1jlsq_98', was: '_strikeThrough_1tn6c_30 od-cartp-was' };

  /* ---------- trending swiper (1 card per view inside the 480px panel) ---------- */
  function initSwiper(root) {
    if (typeof Swiper === 'undefined') return;
    $$('[data-cartd-swiper]', root).forEach((el) => {
      if (el.swiper) return;
      const wrap = el.parentElement;
      new Swiper(el, {
        slidesPerView: 1,
        spaceBetween: 16,
        speed: 300,
        watchOverflow: true,
        navigation: { nextEl: wrap.querySelector('.trending-swiper-button-next-custom'), prevEl: wrap.querySelector('.trending-swiper-button-prev-custom') }
      });
      el.classList.add('swiper-backface-hidden');
    });
  }

  /* ---------- text and money ---------- */
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const attr = (name) => { const d = drawer(); return d ? (d.getAttribute(name) || '') : ''; };
  const money = (cents) => (OD.SAR || '') + OD.formatMoney(cents);
  /* an amount that is always in riyals (never converted by od-currency.js), symbol and number never break apart */
  const inSar = (cents) => '<span class="od-sum" data-cur-skip>' + money(cents) + '</span>';
  /* text without spaces, for comparing, with converted prices read back in riyals: what od-currency.js changed is not a difference */
  function plain(el) {
    if (!el) return '';
    const c = el.cloneNode(true);
    $$('[data-od-shown]', c).forEach((s) => {
      const t = s.nextSibling, shown = s.getAttribute('data-od-shown');
      if (t && t.nodeType === 3 && t.data.indexOf(shown) === 0) t.data = (s.getAttribute('data-od-sar') || '') + t.data.slice(shown.length);
    });
    return c.textContent.replace(/\s+/g, '');
  }
  const setText = (el, v) => { v = String(v); if (el && el.textContent !== v) el.textContent = v; };
  function same(el, html) { const d = document.createElement('div'); d.innerHTML = html; return plain(el) === plain(d); }
  const setHTML = (el, html) => { if (el && !same(el, html)) el.innerHTML = html; };
  const foreign = () => { const c = OD.currency; return !!(c && c.now && c.now !== 'SAR'); };
  const centsOf = (el) => { const m = /\d[\d,]*(\.\d+)?/.exec(plain(el)); return m ? Math.round(parseFloat(m[0].replace(/,/g, '')) * 100) : 0; };
  /* the subtotal runs softly to its new value; the text node is changed, not the element */
  function roll(el, cents, move) {
    if (!el) return;
    const from = centsOf(el);
    clearTimeout(el.__rt);
    const sym = $('._sar_1ef42_1', el), t = sym && sym.nextSibling;
    const put = (v) => { const s = OD.formatMoney(v); if (t && t.nodeType === 3) { if (sym.hasAttribute('data-od-shown')) { sym.removeAttribute('data-od-shown'); sym.removeAttribute('data-od-sar'); } if (t.data !== s) t.data = s; } else el.innerHTML = money(v); };
    el.__to = cents;
    if (from === cents) return;
    if (!move || still() || foreign() || !t || t.nodeType !== 3) { put(cents); return; }
    const t0 = performance.now();
    (function f() {
      if (el.__to !== cents) return;
      const p = Math.min(1, (performance.now() - t0) / 450), e = 1 - Math.pow(1 - p, 3);
      put(p < 1 ? Math.round((from + (cents - from) * e) / 100) * 100 : cents);
      if (p < 1) requestAnimationFrame(f);
    })();
    el.__rt = setTimeout(() => { if (el.__to === cents) put(cents); }, 520);
  }

  /* ---------- one motion for everything: height, spacing, line and opacity together ---------- */
  const PROPS = ['height', 'padding-top', 'padding-bottom', 'margin-top', 'margin-bottom', 'border-top-width', 'border-bottom-width'];
  const size = (el) => { const c = getComputedStyle(el); return PROPS.map((p) => (p === 'height' ? el.getBoundingClientRect().height + 'px' : c.getPropertyValue(p))); };
  const put = (el, v) => PROPS.forEach((p, i) => el.style.setProperty(p, v[i], 'important'));
  const clean = (el) => PROPS.concat('opacity', 'transition', 'overflow', 'box-sizing', 'min-height', 'flex').forEach((p) => el.style.removeProperty(p));
  function fold(el, show, move, done) {
    if (!el) return;
    clearTimeout(el.__ft);
    const mid = el.__folding;
    if (!move || still()) { clean(el); el.__folding = false; el.hidden = !show; done && done(); return; }
    if (!mid && el.hidden === !show) { done && done(); return; }
    const was = mid ? size(el) : null, op = mid ? getComputedStyle(el).opacity : (el.hidden ? '0' : '1'), hid = el.hidden;
    el.hidden = false;
    clean(el);
    const hold = () => { el.style.setProperty('overflow', 'hidden', 'important'); el.style.setProperty('box-sizing', 'border-box', 'important'); el.style.setProperty('flex', 'none', 'important'); };
    hold();
    const full = size(el), zero = PROPS.map(() => '0px');
    el.style.setProperty('min-height', '0', 'important');
    el.style.setProperty('transition', 'none', 'important');
    put(el, was || (hid ? zero : full)); el.style.opacity = op;
    void el.offsetHeight;
    el.style.setProperty('transition', PROPS.map((p) => p + ' ' + DUR + 'ms ' + EASE).join(',') + ',opacity ' + (show ? '.4s ease .1s' : '.32s ease'), 'important');
    put(el, show ? full : zero); el.style.opacity = show ? '1' : '0';
    el.__folding = true;
    el.__ft = setTimeout(() => { el.__folding = false; clean(el); el.hidden = !show; done && done(); }, DUR + 30);
  }

  /* ---------- a row ---------- */
  function sized(src, w) {
    if (!src) return attr('data-icon-fallback');
    src = String(src).replace(/^\/\//, 'https://');
    if (/[?&]width=/.test(src)) return src;
    return src + (src.indexOf('?') > -1 ? '&' : '?') + 'width=' + w;
  }
  const PO_ICON = '<svg class="od-po-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const poOf = (item) => (item.properties && item.properties[OD.poKey || 'Pre-order']) || '';
  /* the same piece when its key changed (barcode or pre-order note added to the line, "bag:" keys of od-bag.js) */
  const sigOf = (item) => item.variant_id + (item.properties && item.properties._gwp ? '|g' : '') + (poOf(item) ? '|po' : '');
  function rowSig(row) {
    const w = $('[data-variant-id]', row);
    return (w ? w.getAttribute('data-variant-id') : '') + (row.hasAttribute('data-gwp') ? '|g' : '') + ($('.od-po-line', row) ? '|po' : '');
  }
  const keyOf = (row) => row.getAttribute('data-key') || '';
  function pricesHTML(c, item) {
    const p = (cls, v) => '<p class="' + c.price + ' ' + cls + '">' + money(v) + '</p>';
    return p('null', item.final_line_price) + (item.original_line_price > item.final_line_price ? p(c.was, item.original_line_price) : '');
  }
  const optsOf = (item) => (!item.product_has_only_default_variant && Array.isArray(item.options_with_values) ? item.options_with_values : []);
  function infoHTML(item) {
    const colorName = attr('data-color-name'), sizeName = attr('data-size-name'), opts = optsOf(item);
    const optsHTML = opts.length ? '<div class="_checkoutCard__right__details__info__textConfig_1tn6c_156 od-cartd-item__options">' + opts.map((o) => {
      const label = o.name === sizeName ? attr('data-t-size') : (o.name === colorName ? attr('data-t-color') : o.name);
      return '<p><span>' + esc(label) + ':</span><span>' + esc(o.value) + '</span></p>';
    }).join('') + '</div>' : '';
    // pre-order line (10 Nov 2026): the line item property "Pre-order" holds the dispatch text
    const po = poOf(item);
    return '<div class="_checkoutCard__right__details__info__text_1tn6c_122 od-cartd-item__text"><p>' + esc(item.vendor) + '</p><p><a href="' + esc(item.url) + '" class="od-cartd-item__link">' + esc(item.product_title) + '</a></p></div>' + optsHTML +
      (item.properties && item.properties._gwp && OD.gwp ? '<p class="od-gwp-tag">' + esc(OD.gwp.t.tag) + '</p>' : '') +
      (po ? '<p class="od-po-line">' + PO_ICON + '<span>' + esc(attr('data-t-po')) + ': ' + esc(po) + '</span></p>' : '');
  }
  function itemHTML(item) {
    const colorName = attr('data-color-name'), opts = optsOf(item);
    const colourOpt = opts.find((o) => o.name === colorName || /colou?r|اللون/i.test(o.name || ''));
    const itemColour = colourOpt ? colourOpt.value : '';
    const itemSize = opts.filter((o) => o !== colourOpt).map((o) => o.value).join(' / ');
    const gift = item.properties && item.properties._gwp;
    const step = (d, icon, t) => '<button type="button" class="_globalImg_1tf1q_38 _incDec__icon_58mpv_99 od-cartd-qty__btn" data-cartd-change data-step="' + d + '" data-qty="' + (item.quantity + d) + '" aria-label="' + esc(attr(t)) + '"><img alt="" src="' + esc(attr(icon)) + '" width="16" height="16"></button>';
    return '<div class="_checkoutCard_1tn6c_70 od-cartd-item" data-cartd-item data-key="' + esc(item.key) + '"' + (gift ? ' data-gwp' : '') + '>' +
      '<a class="_globalImg_1tf1q_38 _checkoutCard__pImg_1tn6c_77 od-cartd-item__img" href="' + esc(item.url) + '"><img alt="' + esc(item.product_title) + '" src="' + esc(sized(item.image, 300)) + '"></a>' +
      '<div class="_checkoutCard__right_1tn6c_82 od-cartd-item__right">' +
        '<div class="_checkoutCard__right__details_1tn6c_88 od-cartd-item__details">' +
          '<div class="_checkoutCard__right__details__info_1tn6c_115 od-cartd-item__info" data-line-info>' + infoHTML(item) + '</div>' +
          '<div class="od-cartd-item__prices" data-line-prices>' + pricesHTML(DRAWER, item) + '</div>' +
        '</div>' +
        '<div class="_incDec_58mpv_55 od-cartd-qty" dir="ltr">' + step(-1, 'data-icon-minus', 'data-t-decrease') +
          '<div class="_incDec__q_58mpv_80" data-line-qty aria-live="polite">' + item.quantity + '</div>' + step(1, 'data-icon-plus', 'data-t-increase') +
        '</div>' +
        '<div class="_checkoutCard__right__icons_1tn6c_175 od-cartd-item__actions">' +
          '<button type="button" class="undefined _border_9vfph_30 _iconWithText_9vfph_36 od-cartd-item__wl" data-cartd-wishlist data-handle="' + esc(item.handle) + '" data-product-id="' + esc(item.product_id) + '" data-variant-id="' + esc(item.variant_id) + '" data-colour="' + esc(itemColour) + '" data-size="' + esc(itemSize) + '"><div class="_globalImg_1tf1q_38 _iconWithText__icon_9vfph_45"><img alt="" src="' + esc(attr('data-icon-wishlist')) + '" width="16" height="16"></div><p>' + esc(attr('data-t-wishlist')) + '</p></button>' +
          '<button type="button" class="undefined _border_9vfph_30 _iconWithText_9vfph_36 od-cartd-item__trash" data-cartd-change data-qty="0" aria-label="' + esc(attr('data-t-remove')) + '"><div class="_globalImg_1tf1q_38 _iconWithText__icon_9vfph_45"><img alt="" src="' + esc(attr('data-icon-trash')) + '" width="16" height="16"></div></button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }
  /* only what differs; false = something only Liquid can write is missing (bag page) */
  function updateRow(c, row, item) {
    if (keyOf(row) !== String(item.key)) row.setAttribute('data-key', item.key);
    setText($('[data-line-qty]', row), item.quantity);
    $$('[data-step]', row).forEach((b) => { const q = String(item.quantity + parseInt(b.getAttribute('data-step'), 10)); if (b.getAttribute('data-qty') !== q) b.setAttribute('data-qty', q); });
    setHTML($('[data-line-prices]', row), pricesHTML(c, item));
    const info = $('[data-line-info]', row), po = poOf(item);
    if (!info) return c !== PAGE;
    if (po && plain(info).indexOf(String(po).replace(/\s+/g, '')) < 0 || !po && $('.od-po-line', row)) {
      if (c === PAGE) return false;
      info.innerHTML = infoHTML(item);
    }
    return true;
  }

  /* ---------- what the shopper wants and what the shop has said ---------- */
  let last = null;            // the shop's last answer
  const want = new Map();     // row key -> { key, sig, qty }: asked for, not confirmed yet
  let writes = 0;             // counts bag requests of this file: an older answer never overwrites a newer one
  let running = null, resync = false;
  const wantOf = (cart, item) => {
    if (want.has(item.key)) return want.get(item.key);
    if (want.size) for (const w of want.values()) if (w.sig === sigOf(item) && !cart.items.some((i) => i.key === w.key)) return w;
    return null;
  };
  function view(cart) {
    if (!want.size) return cart;
    let dq = 0, dt = 0;
    const items = cart.items.map((i) => {
      const w = wantOf(cart, i);
      if (!w || w.qty === i.quantity) return i;
      const n = Object.assign({}, i, { quantity: w.qty, final_line_price: Math.round(i.final_line_price / i.quantity * w.qty), original_line_price: Math.round(i.original_line_price / i.quantity * w.qty) });
      dq += n.quantity - i.quantity; dt += n.final_line_price - i.final_line_price;
      return n;
    }).filter((i) => i.quantity > 0);
    return Object.assign({}, cart, { items, item_count: Math.max(0, (cart.item_count || 0) + dq), total_price: Math.max(0, (cart.total_price || 0) + dt), items_subtotal_price: Math.max(0, (cart.items_subtotal_price || 0) + dt) });
  }
  /* before the first answer: the bag as the page printed it */
  function printed() {
    const c = [PAGE, DRAWER].find((x) => x.root() && $(x.row, x.root()));
    if (!c) return { items: [], item_count: 0, total_price: 0, items_subtotal_price: 0 };
    const root = c.root(), rows = $$(c.row, root).filter((r) => !r.__gone);
    const items = rows.map((r) => {
      const p = $$('[data-line-prices] p', r), q = parseInt(($('[data-line-qty]', r) || {}).textContent, 10) || 1, f = centsOf(p[0]), sig = rowSig(r);
      const line = $('.od-po-line span', r), props = {};
      if (r.hasAttribute('data-gwp')) props._gwp = '1';
      if (line) props[OD.poKey || 'Pre-order'] = line.textContent.replace(/^[^:]*:\s*/, '');
      return { key: keyOf(r), variant_id: sig.split('|')[0], quantity: q, final_line_price: f, original_line_price: p[1] ? centsOf(p[1]) : f, properties: props };
    });
    return { __page: true, items, item_count: items.reduce((n, i) => n + i.quantity, 0), total_price: centsOf($(c.sub, root)), items_subtotal_price: items.reduce((n, i) => n + i.final_line_price, 0) };
  }

  /* ---------- bring one place in line ---------- */
  const rowsOf = (c, root) => $$(c.row, root).filter((r) => !r.__gone);
  function line(c, root) { // no hairline above the first row
    rowsOf(c, root).forEach((r, i) => r.classList.toggle('is-first', i === 0));
  }
  function leave(c, root, row, move) {
    row.__gone = true; row.inert = true; row.setAttribute('aria-hidden', 'true');
    fold(row, false, move && row.offsetHeight > 0, () => { if (row.__gone) row.remove(); });
  }
  function back(row, move) {
    row.__gone = false; row.inert = false; row.removeAttribute('aria-hidden');
    fold(row, true, move);
  }
  function photo(src) { // the photo is there before the row unfolds; never waits longer than 0.8 s
    if (!src) return Promise.resolve();
    const i = new Image(); i.src = src;
    return Promise.race([i.decode ? i.decode().catch(() => {}) : new Promise((ok) => { i.onload = i.onerror = ok; }), new Promise((ok) => setTimeout(ok, 800))]);
  }
  function place(c, root, cart, row, item) { // behind the row of the piece before it
    const host = $(c.host, root), i = cart.items.findIndex((x) => x.key === item.key), rows = rowsOf(c, root).filter((r) => r !== row);
    let prev = null;
    for (let n = i - 1; n >= 0 && !prev; n--) prev = rows.find((r) => keyOf(r) === String(cart.items[n].key)) || null;
    if (prev) prev.after(row); else host.prepend(row);
  }
  function match(cart, rows) {
    const got = new Map(), free = new Set(rows);
    const take = (item, r) => { got.set(item, r); free.delete(r); };
    cart.items.forEach((item) => { const r = rows.find((x) => free.has(x) && !x.__gone && keyOf(x) === String(item.key)); if (r) take(item, r); });
    cart.items.forEach((item) => { if (got.has(item)) return; const r = Array.from(free).find((x) => !x.__gone && rowSig(x) === sigOf(item)); if (r) take(item, r); });
    cart.items.forEach((item) => { if (got.has(item)) return; const r = Array.from(free).find((x) => x.__gone && keyOf(x) === String(item.key)); if (r) take(item, r); });
    return { got, left: Array.from(free).filter((r) => !r.__gone) };
  }
  const coming = { drawer: new Set(), page: new Set() };
  function draw(c) {
    const root = c.root();
    if (!root || !last) return;
    const cart = view(last), n = cart.item_count || 0, move = c.moving();
    paintTotals(c, root, cart, move);
    if (c === DRAWER) { const sk = $('[data-cartd-skeleton]', root); if (sk) sk.hidden = true; }
    const host = $(c.host, root);
    if (!host) { if (c === PAGE && !last.__page && (n > 0 || !$(c.empty, root))) redraw(); return; } // the page was printed empty, or od-bag / bag-out put something else there
    const bag = $(c.bag, root);
    if (c.shut === undefined) c.shut = !!(bag && bag.hidden);
    const veiled = bag && bag.style.visibility === 'hidden'; // bag-sync-cart.liquid: not shown until now
    if (veiled) bag.style.visibility = '';
    if (!n) { // the last piece: everything goes together
      const soft = move && !veiled && !c.shut;
      rowsOf(c, root).forEach((r) => { r.__gone = true; r.inert = true; if (!soft) r.remove(); });
      state(c, root, true, soft);
      return;
    }
    if (c === DRAWER) $$(c.row, root).forEach((r) => { if (!$('[data-line-info]', r)) r.remove(); }); // printed by an older copy of the section: written again below
    const all = $$(c.row, root), m = match(cart, all);
    let ok = true;
    m.got.forEach((r, item) => { ok = updateRow(c, r, item) && ok; if (r.__gone) back(r, move && !c.shut); });
    m.left.forEach((r) => leave(c, root, r, move && !c.shut));
    if (!move) { // nobody is looking: the order of the bag
      let at = null;
      cart.items.forEach((item) => { const r = m.got.get(item); if (!r) return; if (at ? at.nextElementSibling !== r : host.firstElementChild !== r) { if (at) at.after(r); else host.prepend(r); } at = r; });
    }
    line(c, root);
    const miss = cart.items.filter((item) => !m.got.has(item) && !coming[c.name].has(item.key));
    if (!ok || c === PAGE && miss.length) { if (!last.__page) borrow(miss); if (m.got.size) state(c, root, false, move); return; }
    if (miss.length) enter(c, miss.map((item) => ({ item, html: itemHTML(item) })), move);
    if (m.got.size) state(c, root, false, move);
  }
  /* new rows */
  async function enter(c, list, move) {
    const wait = coming[c.name], keys = list.map((x) => x.item.key);
    if (move) {
      keys.forEach((k) => wait.add(k));
      await Promise.all(list.map((x) => photo(sized(x.item.image, 300))));
      keys.forEach((k) => wait.delete(k));
    }
    const root = c.root(), host = root && $(c.host, root);
    if (!host || !last) return;
    const cart = view(last), bag = $(c.bag, root), opening = bag && !c.shut && bag.__folding, soft = move && c.moving() && !c.shut && !opening;
    list.forEach((x) => {
      const item = cart.items.find((i) => i.key === x.item.key);
      if (!item || rowsOf(c, root).some((r) => keyOf(r) === String(item.key))) return;
      let row = x.row;
      if (!row) { const d = document.createElement('div'); d.innerHTML = x.html; row = d.firstElementChild; }
      row.hidden = true;
      place(c, root, cart, row, item);
      updateRow(c, row, item);
      fold(row, true, soft);
    });
    line(c, root);
    if (opening) fold(bag, true, move); // the bag is still unfolding: on to its new height
    if (cart.item_count > 0) state(c, root, false, move && c.moving());
    convert();
  }
  /* bag <-> empty: the list folds and fades, the footer slides away and the empty message unfolds in the same half second */
  function state(c, root, empty, move) {
    const bag = $(c.bag, root), msg = $(c.empty, root), foot = $(c.foot, root);
    if (!empty && foot && foot.style.display) foot.style.removeProperty('display');
    if (c.shut === empty) { if (msg && !msg.__folding && msg.hidden === empty) msg.hidden = !empty; return; }
    c.shut = empty;
    if (bag) bag.inert = empty;
    if (foot) foot.inert = empty;
    fold(bag, !empty, move, () => { if (c.shut) $$(c.row, root).forEach((r) => { if (r.__gone) r.remove(); }); });
    fold(foot, !empty, move);
    fold(msg, empty, move);
  }
  function paintTotals(c, root, cart, move) {
    const n = cart.item_count || 0;
    setText($(c.count, root), '(' + n + ')');
    if (n) roll($(c.sub, root), cart.total_price || 0, move); // an empty bag slides away with its last amount
    const threshold = parseInt((c === PAGE ? root : drawer()).getAttribute('data-threshold'), 10) || 0;
    const text = $('[data-cartd-shipping-text]', root), bar = $('[data-cartd-shipping-bar]', root);
    if (n && threshold && text && bar) {
      const sub = cart.items_subtotal_price || 0, w = Math.min(100, Math.floor(sub * 100 / threshold)) + '%';
      setHTML(text, sub >= threshold ? OD.t.shippingUnlocked || '' : String(OD.t.shippingRemaining || '').replace('{{ amount }}', inSar(threshold - sub)));
      if (bar.style.width !== w) bar.style.width = w;
    }
    // mixed bag note: shown when the bag holds pre-order AND in-stock pieces
    const mixed = $('[data-cartd-po-mixed]', root), po = cart.items.filter(poOf).length;
    if (mixed && n) mixed.hidden = !(po > 0 && po < cart.items.length);
    if (root.hasAttribute('data-cart-item-count')) root.setAttribute('data-cart-item-count', n);
    const badge = $('[data-cart-count]');
    if (OD.cartCount !== n || badge && badge.textContent !== String(n)) OD.setCartCount(n);
  }
  /* prices written just now are shown in the shopper's currency in the same frame */
  function convert() { if (foreign() && OD.currencyPass) OD.currencyPass(); }
  function drawAll() { draw(PAGE); draw(DRAWER); convert(); }
  function render(cart) {
    if (!cart || !Array.isArray(cart.items) || !(inner() || pageEl())) return false;
    last = cart;
    drawAll();
    return true;
  }

  /* ---------- reading the bag ---------- */
  async function fetchCart() {
    const r = await fetch(OD.cartUrl + '.js', { cache: 'no-store', headers: { Accept: 'application/json' } });
    const c = await r.json();
    if (!c || !Array.isArray(c.items)) throw new Error('cart');
    return c;
  }
  let asked = 0;
  async function sync(showSkeleton, again) {
    const box = inner(), skel = box && $('[data-cartd-skeleton]', box);
    if (showSkeleton && skel && (OD.cartCount || 0) > 0 && !$(DRAWER.row, box)) { skel.hidden = false; const e = $('[data-cartd-empty]', box); if (e) e.hidden = true; }
    const id = ++asked, w = writes;
    try {
      const cart = await fetchCart();
      if (isOpen() && OD.settled) await OD.settled(); // the drawer is sliding in: rows are drawn when it stands still
      if (id !== asked) return;
      if (w !== writes || running) { if (!running) return sync(); resync = true; return; } // a request of this file is on its way: read again after it
      render(cart);
    } catch (err) {
      if (skel) skel.hidden = true;
      if (last) drawAll();
      if (!again && id === asked) setTimeout(() => { if (id === asked) sync(false, true); }, 1500); // a piece that was just added must not stay unseen: read once more
    }
    scheduleRefresh();
  }

  /* ---------- the section as Liquid prints it: read in the background, only differences are taken over ---------- */
  const freshDoc = async () => {
    const page = pageEl(), pid = page && page.getAttribute('data-section-id'), ids = [SECTION].concat(pid || []);
    const url = window.location.pathname + '?sections=' + ids.join(',') + '&_=' + Date.now();
    const j = await fetch(url, { cache: 'no-store', credentials: 'same-origin', headers: { Accept: '*/*' } }).then((r) => r.json()); // not application/json: /pages/... would answer with the page itself
    const parse = (h) => (typeof h === 'string' ? new DOMParser().parseFromString(h, 'text/html') : null);
    const d = parse(j[SECTION]), p = pid && parse(j[pid]);
    return { drawer: d && $('[data-cart-drawer-content]', d), page: p && $('[data-cart-page]', p) };
  };
  let refreshTimer = null, refreshing = null;
  function scheduleRefresh(ms) { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, ms || 2500); }
  function refresh() {
    if (refreshing) return refreshing;
    if (!inner() && !pageEl()) return Promise.resolve();
    if (running) { scheduleRefresh(); return Promise.resolve(); }
    const w = writes, id = asked;
    refreshing = (async () => {
      let other = false, late = false;
      try {
        const f = await freshDoc();
        if (w !== writes || id !== asked || running) late = true; // the bag changed meanwhile: this copy is old
        else [PAGE, DRAWER].forEach((c) => { const root = c.root(), fresh = f[c.name]; if (root && fresh) other = adopt(c, root, fresh) || other; });
        convert();
      } catch (err) { /* keep the current content */ }
      refreshing = null;
      if (late) scheduleRefresh();
      else if (other) { try { const cart = await fetchCart(); if (w === writes && !running) render(cart); } catch (e) { /* next change */ } }
      document.dispatchEvent(new CustomEvent('od:cart:drawer:refresh'));
    })();
    return refreshing;
  }
  /* true = other pieces than shown here */
  function adopt(c, root, fresh) {
    const rows = rowsOf(c, root), now = $$(c.row, fresh);
    if (coming[c.name].size) return false;
    if (rows.length !== now.length || now.some((f) => !rows.some((r) => keyOf(r) === keyOf(f)))) return !!$(c.host, root) || now.length > 0;
    now.forEach((f) => {
      const r = rows.find((x) => keyOf(x) === keyOf(f));
      ['[data-line-info]', '[data-line-prices]', '[data-line-qty]'].forEach((s) => { const a = $(s, r), b = $(s, f); if (a && b && plain(a) !== plain(b)) a.innerHTML = b.innerHTML; });
    });
    if (!now.length) return false;
    ['[data-cartd-shipping-text]', '[data-cartp-extra]'].forEach((s) => { const a = $(s, root), b = $(s, fresh); if (a && b && plain(a) !== plain(b)) a.innerHTML = b.innerHTML; });
    roll($(c.sub, root), centsOf($(c.sub, fresh)), false);
    return false;
  }
  /* bag page: a piece whose row only Liquid can write */
  let borrowing = null;
  function borrow() {
    if (borrowing) return borrowing;
    const w = writes;
    borrowing = freshDoc().then((f) => {
      borrowing = null;
      const root = pageEl();
      if (!root || !f.page || w !== writes || running) { if (root && !running) scheduleRefresh(300); return; }
      if (!$(PAGE.host, f.page)) return;
      adopt(PAGE, root, f.page);
      const have = rowsOf(PAGE, root).map(keyOf);
      const list = $$(PAGE.row, f.page).filter((r) => have.indexOf(keyOf(r)) < 0 && !coming.page.has(keyOf(r))).map((r) => ({ row: document.importNode(r, true), item: (last && last.items.find((i) => String(i.key) === keyOf(r))) || null })).filter((x) => x.item);
      if (list.length) return enter(PAGE, list, PAGE.moving());
    }).catch(() => { borrowing = null; });
    return borrowing;
  }
  /* bag page printed without a bag (empty, or put there by od-bag.js / bag-out.liquid): take the whole section once */
  let drawing = null;
  function redraw() {
    if (drawing) return drawing;
    drawing = freshDoc().then((f) => {
      drawing = null;
      const page = pageEl();
      if (!page || !f.page) return;
      page.innerHTML = f.page.innerHTML;
      PAGE.shut = undefined;
      if (PAGE.moving() && !still()) $$('[data-cartp-bag], [data-cartp-empty], [data-cartp-sum]', page).forEach((el) => { el.classList.add('od-cartp-in'); setTimeout(() => el.classList.remove('od-cartp-in'), 600); });
      OD.initSwipers && OD.initSwipers(page);
      OD.wlPaint && OD.wlPaint(page);
      line(PAGE, page); convert();
      if (last && $(PAGE.host, page)) draw(PAGE);
    }).catch(() => { drawing = null; });
    return drawing;
  }

  /* ---------- changes ---------- */
  function ask(row, qty) {
    if (!last) last = printed();
    const key = keyOf(row), w = want.get(key) || { key, sig: rowSig(row) };
    w.qty = Math.max(0, qty); want.set(key, w);
    drawAll();
    run();
  }
  const wordsOf = (err) => (err && err.name !== 'TypeError' && err.message) || OD.t.cartError; // the shop's own words; never the browser's "Failed to fetch"
  function maxText() { const d = drawer(), t = (d && d.getAttribute('data-t-max')) || ''; return t && !/translation missing/i.test(t) ? t : OD.t.cartError; }
  function run() {
    if (running) return running;
    clearTimeout(refreshTimer);
    const go = async () => {
      while (want.size) {
        const w = want.values().next().value, qty = w.qty, was = last && last.items.find((i) => wantOf(last, i) === w), now = last && !last.__page && was;
        writes++;
        try {
          const cart = await OD.cartRequest(OD.cartChangeUrl + '.js', { id: now ? now.key : w.key, quantity: qty });
          writes++;
          cart.items = cart.items.filter((i) => i.quantity > 0); // the shop can take the piece from another line of the same size and send that line back with 0
          const at = cart.items.find((i) => wantOf(cart, i) === w);
          if (was && qty > was.quantity && (at && at.quantity < qty || cart.item_count < last.item_count + qty - was.quantity)) OD.toast(maxText(), 'error'); // refused without an error
          last = cart;
          if (w.qty === qty) want.delete(w.key);
          else if (!cart.items.some((i) => wantOf(cart, i) === w)) want.delete(w.key); // the line is gone, nothing left to change
        } catch (err) {
          writes++;
          let cart = null;
          try { cart = await fetchCart(); } catch (e) { /* offline */ }
          if (cart) last = cart;
          const at = cart && cart.items.find((i) => wantOf(cart, i) === w);
          if (at && at.key !== w.key && !w.twice) { want.delete(w.key); w.key = at.key; w.twice = true; want.set(w.key, w); continue; } // its key changed while the request was on its way
          want.delete(w.key);
          if (cart && !at && !qty) { /* it was gone already: that is what was asked for */ }
          else OD.toast(wordsOf(err), 'error');
        }
        drawAll();
      }
    };
    running = go().then(() => { running = null; if (resync || last && last.__page) { resync = false; sync(); } else scheduleRefresh(); }, () => { running = null; want.clear(); sync(); });
    return running;
  }

  /* the photos are asked for as soon as the finger or the mouse is on the bag icon, not when the drawer already moves */
  const early = () => $$(DRAWER.host + ' img[loading="lazy"]').forEach((i) => { i.loading = 'eager'; });
  ['pointerover', 'touchstart'].forEach((ev) => on(document, ev, (e) => { if (OD.cartUrl && e.target.closest && e.target.closest('[data-header] a[href^="' + OD.cartUrl + '"]')) early(); }, { passive: true }));
  function open() {
    if (!drawer()) return;
    early();
    OD.openModal('cart');
    const close = $('[data-cart-drawer] [data-close-modal]');
    close && OD.settled().then(() => { if (isOpen()) try { close.focus({ preventScroll: true }); } catch (e) {} });
  }

  /* ---------- header bag icon → drawer (not on the cart page itself) ---------- */
  on(document, 'click', (e) => {
    if (!OD.cartUrl || isCartPage() || !drawer()) return;
    const a = e.target.closest('[data-header] a[href="' + OD.cartUrl + '"], [data-header] a[href="' + OD.cartUrl + '/"]');
    if (!a) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // let "open in new tab" through
    e.preventDefault();
    open();
    sync(true);
  });

  /* after an add the bag is brought up to date silently; when it is open the new row unfolds */
  on(document, 'od:cart:add', () => { sync(); });
  /* lines changed by another script (bagHeal, gift, shared bag) */
  on(document, 'od:cart:healed', () => { sync(); });

  /* ---------- taps in the drawer and on the bag page ---------- */
  function focusNext(row) { // keyboard: to the next piece, else the piece before, else the close / shop button
    if (!row.contains(document.activeElement)) return;
    const c = row.matches(PAGE.row) ? PAGE : DRAWER, root = c.root(), rows = rowsOf(c, root), i = rows.indexOf(row), to = rows[i + 1] || rows[i - 1];
    const el = to ? $('[data-qty="0"]:not([data-step])', to) : c === DRAWER ? $('[data-close-modal]', root) : null;
    setTimeout(() => { const b = el || $('button', $(c.empty, root) || root); try { b && b.focus({ preventScroll: true }); } catch (e) {} }, to || c === DRAWER ? 0 : DUR + 60);
  }
  on(document, 'click', async (e) => {
    const root = e.target.closest('[data-cart-drawer], [data-cart-page]');
    if (!root) return;
    const ch = e.target.closest('[data-cartd-change], [data-line-change]'), wl = e.target.closest('[data-cartd-wishlist], [data-move-to-wishlist]'), el = ch || wl;
    if (el) {
      const row = el.closest(DRAWER.row + ', ' + PAGE.row);
      e.preventDefault();
      if (!row || row.__gone) return;
      const qty = wl ? 0 : parseInt(el.getAttribute('data-qty'), 10) || 0;
      if (wl) OD.wlFromBag && OD.wlFromBag(wl);
      if (qty <= 0) focusNext(row);
      ask(row, qty);
      return;
    }
    const quick = root.hasAttribute('data-cart-page') && e.target.closest('[data-quick-add]');
    if (quick) {
      e.preventDefault();
      try { await OD.addToCart(quick.getAttribute('data-quick-add'), 1); } catch (err) { OD.toast(wordsOf(err), 'error'); }
      return;
    }
    const vb = e.target.closest('.od-cartd__viewbag a');
    if (vb) {
      if (running && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); await running; window.location.href = vb.href; }
      OD.closeModal('cart');
    }
  });
  /* checkout waits for a change that is still on its way */
  on(document, 'submit', (e) => {
    const b = e.submitter, f = e.target;
    if (!running || !b || b.name !== 'checkout' || e.defaultPrevented) return;
    e.preventDefault(); e.stopPropagation();
    OD.setLoading && OD.setLoading(b, true);
    running.then(() => { OD.setLoading && OD.setLoading(b, false); if (f.isConnected && last && last.item_count > 0 && f.requestSubmit) f.requestSubmit(b); });
  });

  /* ---------- boot ---------- */
  function boot() {
    const page = pageEl(), box = inner();
    if (page) {
      const head = $('[data-header]');
      if (head) page.style.setProperty('--od-cartp-top', Math.round(head.getBoundingClientRect().height) + 'px');
      line(PAGE, page);
    }
    if (!box) return;
    // the drawer is closed: its slider and hearts wait until the page is there (OD.later, layout/theme.liquid)
    (OD.later || ((f) => f()))(() => { const b = inner(); if (!b) return; initSwiper(b); line(DRAWER, b); OD.wlPaint && OD.wlPaint(b); });
    // deep link: /...#cart opens the bag (used by the "bag" links in emails / notifications)
    if (window.location.hash === '#cart' && !isCartPage()) { open(); sync(); }
  }
  if (document.readyState === 'loading') on(document, 'DOMContentLoaded', boot); else boot();

  OD.cartDrawer = { open, refresh, sync, render, close: () => OD.closeModal('cart') };
})();
