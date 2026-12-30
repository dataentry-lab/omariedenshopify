/* od-card: product card behaviour (image carousel with round arrows + dots, colour dots)
   and the shared quick-add drawer (desktop side drawer / mobile bottom sheet,
   snippets/quick-add-drawer.liquid). Also a JS card renderer (OD.cardHTML / OD.cardsHTML) for
   search / wishlist / cart-trending cards. Loaded after theme.js (window.OD available).
   Round 9: one card per colour (OD.cardPerColour), photos per colour on cards and in the quick view
   (same rule as the product page: variant image, else alt text = colour or "colour - ...", no match = shared photo). */
(function () {
  'use strict';
  const OD = window.OD || (window.OD = {});
  const $ = OD.$ || ((s, c) => (c || document).querySelector(s));
  const $$ = OD.$$ || ((s, c) => Array.from((c || document).querySelectorAll(s)));
  const on = OD.on || ((el, ev, fn, opt) => el && el.addEventListener(ev, fn, opt));
  const SWATCH_SEL = '_swatchSelected_13l1w_301';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (cents) => (OD.SAR || '') + (OD.formatMoney ? OD.formatMoney(cents) : String(cents / 100));
  const isMobile = () => window.matchMedia('(max-width: 767px)').matches;
  const root = String(OD.rootUrl || '/').replace(/\/?$/, '/'); // "/ar" comes without a slash at the end
  const MAX_IMAGES = 6;
  const MAX_SWIPE = 12; // phones: a card can be swiped through this many photos, the dots stay at six
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* photo file name without folder and version: the page change (od-pages.js) compares it with the product page's first photo */
  const fileOf = (src) => String(src || '').split('?')[0].split('/').pop();
  const isColourName = (name) => { const n = String(name || '').trim().toLowerCase(); return n === String(OD.colorOptionName || 'Color').trim().toLowerCase() || /^(colou?r|اللون|لون)$/.test(n); };
  const optVal = (v, i) => v['option' + i];
  /* alt text -> colour (product page rule): equals the colour, or starts with the colour + separator (space - | : ,) */
  const altColour = (alt, values) => {
    const a = String(alt || '').trim().toLowerCase();
    if (!a) return null;
    return values.find((c) => { const cl = String(c).trim().toLowerCase(); return cl && (a === cl || (a.indexOf(cl) === 0 && /^[\s\-|:,]/.test(a.slice(cl.length)))); }) || null;
  };

  /* 8 Dec 2026: colours switched off for the website. data.hidden / p.hidden = lowercase colour values.
     Must stay above state(): init() runs at once on a loaded page (17 Dec 2026). */
  const hcKey = (v) => String(v == null ? '' : v).toLowerCase().trim().replace(/\|/g, '');
  const hcVisible = (values, hidden) => { if (!hidden || !hidden.length) return values; const out = values.filter((v) => hidden.indexOf(hcKey(v)) < 0); return out.length ? out : values; };
  OD.hcVisible = hcVisible;
  /* ---------- per-card state ---------- */
  function state(card) {
    if (card._od) return card._od;
    let data = { options: [], color: '', single: true, images: [], variants: [] };
    const json = $('[data-card-json]', card);
    if (json) { try { data = Object.assign(data, JSON.parse(json.textContent)); } catch (e) { /* keep defaults */ } }
    if (OD.bcLearn) OD.bcLearn(data); // variant barcodes for the hidden order line (theme.js)
    data.images = (data.images || []).map((i) => (typeof i === 'string' ? { src: i, alt: '' } : i));
    const img = $('[data-card-image]', card);
    if (!data.images.length && img) data.images = [{ src: img.getAttribute('src'), alt: img.getAttribute('alt') || '' }];
    let colorIndex = parseInt(card.getAttribute('data-color-index') || '-1', 10); // 1-based, 0 = no colour option
    let color = card.getAttribute('data-color-value') || '';
    if (colorIndex < 0) { // element without the card attributes (e.g. cart "Trending now"): derive from the JSON
      colorIndex = 0;
      (data.options || []).forEach((o, i) => { if (o && (o.name === data.color || isColourName(o.name)) && colorIndex === 0) { colorIndex = i + 1; color = (hcVisible(o.values || [], data.hidden)[0]) || ''; } });
    }
    const s = { data, index: 0, colorIndex, color, perColour: !!data.colour };
    card._od = s;
    // a per-colour card (or one with the media list) shows that colour's photos
    if (data.colour && data.media && data.media.length) s.data.images = imagesFor(s, data.colour);
    return s;
  }
  /* variants of a colour, the colour's variant image (media id), the photos of a colour */
  const variantsOf = (s, colour) => (s.colorIndex && colour ? s.data.variants.filter((v) => optVal(v, s.colorIndex) === colour) : s.data.variants);
  const linkVariant = (s, colour) => { const list = variantsOf(s, colour); return list.find((v) => v.available) || list[0] || null; };
  const variantMediaId = (s, colour) => { const v = variantsOf(s, colour).find((x) => x.media_id != null); return v ? v.media_id : null; };
  function imagesFor(s, colour, max) {
    const M = s.data.media;
    if (!M || !M.length || !s.colorIndex || !colour) return s.data.images;
    const vm = variantMediaId(s, colour);
    let list = [];
    if (vm != null) { const m = M.find((x) => String(x.id) === String(vm)); if (m) list.push(m); else { const v = variantsOf(s, colour).find((x) => x.image); if (v) list.push({ id: vm, src: v.image, alt: '', colour }); } }
    list = list.concat(M.filter((m) => m.colour === colour && String(m.id) !== String(vm)), M.filter((m) => !m.colour));
    if (!list.length) list = M.slice();
    return list.slice(0, max || MAX_IMAGES).map((m) => ({ id: m.id, src: m.src, alt: m.alt || s.data.title || '', colour: m.colour || null }));
  }

  /* ---------- card images ---------- */
  /* the photo the eye sees, for the page change (data-glide on the photo wrapper) */
  function setGlide(card, src) {
    const m = $('.od-card__media', card), f = fileOf(src);
    if (m && f && m.getAttribute('data-glide') !== f) m.setAttribute('data-glide', f);
  }
  function showImage(card, i) {
    const s = state(card);
    if (s.strip) { const l = s.strip.link; l.scrollTo({ left: (OD.rtl ? -1 : 1) * i * l.clientWidth, behavior: 'smooth' }); return; }
    const n = s.data.images.length;
    if (!n) return;
    s.index = ((i % n) + n) % n;
    const img = $('[data-card-image]', card);
    const src = s.data.images[s.index].src;
    if (img && img.getAttribute('src') !== src) { img.removeAttribute('srcset'); img.src = src; }
    setGlide(card, src);
    paintDots(card);
  }
  function paintDots(card, forced) {
    const s = state(card);
    let idx = typeof forced === 'number' ? forced : s.index;
    const dots = $$('[data-card-dots] > span', card), n = s.strip ? s.strip.photos.length : 0;
    if (n > dots.length && idx > 2) idx = idx >= n - 2 ? dots.length - (n - idx) : 3; // more photos than dots: the fourth dot stands for the middle ones
    dots.forEach((d, i) => d.classList.toggle('is-active', i === idx));
  }
  function rebuildDots(card) {
    const s = state(card);
    const n = s.data.images.length;
    const dots = $('[data-card-dots]', card);
    if (dots) { dots.innerHTML = Array.from({ length: n }, (_, i) => '<span' + (i === s.index ? ' class="is-active"' : '') + '></span>').join(''); dots.hidden = n < 2; }
    $$('[data-card-prev], [data-card-next]', card).forEach((b) => { b.hidden = n < 2; });
  }
  /* colour dot clicked (round 9): swap the photos inside the card to that colour, its link / quick view preselect the
     colour's variant, sold-out state and price follow the colour */
  function setColor(card, value) {
    const s = state(card);
    if (value) s.color = value;
    card.setAttribute('data-color-value', s.color);
    if (!s.colorIndex || !s.color) return;
    const swiped = !!s.strip; unstrip(card); s.recoloured = true;
    const hasMedia = !!(s.data.media && s.data.media.length);
    if (hasMedia) {
      s.data.images = imagesFor(s, s.color);
      s.index = 0;
      const img = $('[data-card-image]', card);
      const first = s.data.images[0];
      if (img && first && img.getAttribute('src') !== first.src) { img.removeAttribute('srcset'); img.src = first.src; }
      if (first) setGlide(card, first.src);
      const h = $('[data-card-image-hover]', card);
      if (h) { h.classList.remove('is-on'); if (s.data.images[1]) h.src = s.data.images[1].src; else h.remove(); }
      rebuildDots(card);
    } else {
      // no media list: fall back to the colour's variant image
      const v = variantsOf(s, s.color).find((x) => x.image);
      const img = $('[data-card-image]', card);
      if (img && v) { img.removeAttribute('srcset'); img.src = v.image; setGlide(card, v.image); }
    }
    if (swiped) strip(card);
    const lv = linkVariant(s, s.color);
    $$('[data-card-image-link], [data-card-name-link]', card).forEach((a) => {
      const base = a.getAttribute('data-card-url') || (s.data.url || a.getAttribute('href') || '').split('?')[0];
      if (lv && base) a.setAttribute('href', base + '?variant=' + lv.id);
    });
    const available = variantsOf(s, s.color).some((v) => v.available);
    card.classList.toggle('is-sold-out', !available);
    const plus = $('[data-card-quickadd]', card), so = $('[data-card-soldout]', card);
    if (plus && so) { plus.hidden = !available; so.hidden = available; }
    const price = $('[data-card-price]', card), cmp = $('[data-card-compare]', card);
    if (price && lv && lv.price != null) { price.innerHTML = money(lv.price); price.classList.toggle('od-card__price--sale', !!(lv.compare_at_price && lv.compare_at_price > lv.price)); }
    if (cmp && lv) { const onSale = lv.compare_at_price && lv.compare_at_price > lv.price; cmp.hidden = !onSale; if (onSale) cmp.innerHTML = money(lv.compare_at_price); }
    if (lv && available) OD.saleBadgePaint && OD.saleBadgePaint(card, lv.price, lv.compare_at_price); // the Sale badge follows the colour (18 Nov 2026)
    OD.wlPaint && OD.wlPaint(card); // the heart is per colour (9 Nov 2026)
  }

  /* =====================================================================
     Phones: swipe between the photos of a card (30 Dec 2026)
     The photo link itself becomes a sideways scroller with scroll snap, so the browser moves the photos (no script per frame),
     knows a tap from a swipe, leaves up and down to the page and mirrors in Arabic. A card is prepared when it rests on screen
     (photo 2 only); the other photos come when a finger touches it or the shopper gets near them.
     Not inside sliders (Swiper rows, Just Arrived), where a sideways swipe moves the row, and not on wishlist rows (one photo).
     ===================================================================== */
  const PHONE = window.matchMedia('(max-width: 767px) and (pointer: coarse)');
  const ROWS = '.swiper, .od-live, .od-wlc';
  const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  function photosOf(s) {
    const M = s.data.media || [];
    if (M.length && s.colorIndex && s.color && (s.perColour || s.recoloured)) return imagesFor(s, s.color, MAX_SWIPE);
    return s.data.images.length === MAX_IMAGES && M.length > MAX_IMAGES ? M.slice(0, MAX_SWIPE) : s.data.images;
  }
  /* photo i of a prepared card: its element exists, and with load its picture is asked for */
  function slide(st, i, load) {
    if (i >= st.photos.length) return null;
    while (st.slides.length <= i) {
      const el = document.createElement('img');
      el.className = 'od-card__img'; el.alt = ''; el.setAttribute('aria-hidden', 'true'); el.decoding = 'async'; el.draggable = false;
      el.src = EMPTY; st.link.appendChild(el); st.slides.push(el);
    }
    const el = st.slides[i];
    if (load && i && !el._od) { el._od = true; el.setAttribute('fetchpriority', 'low'); el.loading = 'eager'; if (el.getAttribute('src') !== st.photos[i].src) el.src = st.photos[i].src; }
    return el;
  }
  function strip(card) {
    const s = state(card);
    if (s.strip) return s.strip;
    const link = $('.od-card__media > [data-card-image-link]', card), first = link && $('[data-card-image]', link);
    if (!first || !PHONE.matches || !$('[data-card-dots]', card) || card.closest(ROWS)) return null;
    const photos = photosOf(s);
    if (photos.length < 2) return null;
    const h = $('[data-card-image-hover]', link);
    s.strip = { link, photos, slides: h ? [first, h] : [first] };
    slide(s.strip, 1, true);
    link.classList.add('od-strip');
    return s.strip;
  }
  function unstrip(card) {
    const s = state(card), st = s.strip;
    if (!st) return;
    s.strip = null; s.index = 0;
    st.link.scrollLeft = 0; st.link.classList.remove('od-strip');
    const h = $('[data-card-image-hover]', st.link);
    st.slides.forEach((el, i) => { if (i && el !== h) el.remove(); });
    if (st.photos[0]) setGlide(card, st.photos[0].src);
    paintDots(card);
  }
  const rest = new WeakMap();
  const watch = 'IntersectionObserver' in window ? new IntersectionObserver((list) => list.forEach((en) => {
    const m = en.target;
    clearTimeout(rest.get(m));
    // cards that fly past while scrolling fast load nothing
    if (en.isIntersecting && PHONE.matches) rest.set(m, setTimeout(() => { const c = m.closest('[data-od-card]'); if (c && c.isConnected) { strip(c); watch.unobserve(m); } }, 200));
  }), { threshold: 0.3 }) : null;
  const watchCard = (card) => { const m = $('.od-card__media', card); if (watch && m && !m._odWatch && !card.closest(ROWS)) { m._odWatch = true; watch.observe(m); } };
  on(document, 'scroll', (e) => {
    const l = e.target;
    if (!l.classList || !l.classList.contains('od-strip') || l._odFrame) return;
    l._odFrame = requestAnimationFrame(() => {
      l._odFrame = 0;
      const card = l.closest('[data-od-card]'), s = card && state(card), w = l.clientWidth;
      if (!s || !s.strip || !w) return;
      const i = Math.min(s.strip.photos.length - 1, Math.round(Math.abs(l.scrollLeft) / w));
      if (i === s.index) return;
      s.index = i; paintDots(card); setGlide(card, s.strip.photos[i].src); slide(s.strip, i + 1, true);
    });
  }, { capture: true, passive: true });
  /* a finger that moved 8 px or more never opens the product */
  let finger = null, swiped = false;
  on(document, 'touchstart', (e) => {
    swiped = false; finger = null;
    const l = e.target.closest && e.target.closest('.od-card__media > [data-card-image-link]');
    if (!l || !PHONE.matches) return;
    finger = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    const card = l.closest('[data-od-card]'), st = card && strip(card);
    if (st) { slide(st, st.photos.length - 1); slide(st, state(card).index + 1, true); }
  }, { passive: true });
  const far = (t) => { if (finger && t && !swiped) swiped = Math.hypot(t.clientX - finger.x, t.clientY - finger.y) >= 8; };
  on(document, 'touchmove', (e) => far(e.touches[0]), { passive: true });
  on(document, 'touchend', (e) => far(e.changedTouches[0]), { passive: true }); // Chrome keeps short moves to itself until the finger leaves
  on(document, 'click', (e) => {
    if (!swiped) return;
    swiped = false;
    if (e.target.closest('.od-card__media > [data-card-image-link]')) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  /* turned to a wide screen: back to the card with arrows */
  on(PHONE, 'change', () => $$('.od-strip').forEach((l) => { const c = l.closest('[data-od-card]'), m = $('.od-card__media', c); unstrip(c); m._odWatch = false; watchCard(c); }));

  /* Swipe hint: once per page and visit one card shows its second photo and comes back. The photos move with transforms,
     so the scroller under them is untouched and a real swipe can start at any time. */
  (function hint() {
    const M = OD.motion || {}, key = 'od_hint:' + window.location.pathname;
    let timer = 0, moves = [], dots = [], over = false, card = null;
    const seen = () => { try { return sessionStorage.getItem(key); } catch (e) { return '1'; } };
    if (M.hint === false || !PHONE.matches || calm() || !Element.prototype.animate || seen()) return;
    const STOP = ['touchstart', 'pointerdown', 'wheel', 'scroll', 'click', 'keydown', 'od:modal:open'];
    function stop(e) {
      if (over || (e && e.type === 'scroll' && e.target !== document)) return;
      over = true; clearTimeout(timer); dots.forEach(clearTimeout);
      STOP.forEach((n) => document.removeEventListener(n, stop, true));
      if (!moves.length) return;
      moves.forEach((a) => { const el = a.effect.target, at = getComputedStyle(el).transform; a.cancel(); if (e && at !== 'none') el.animate([{ transform: at }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' }); });
      moves = []; paintDots(card);
    }
    const loaded = (img) => (img.complete && img.naturalWidth > 1 ? Promise.resolve(true) : new Promise((ok) => { on(img, 'load', () => ok(true), { once: true }); on(img, 'error', () => ok(false), { once: true }); }));
    const inView = (c) => { const m = $('.od-card__media', c), b = m.getBoundingClientRect(); if (!b.width || b.top < 0 || b.bottom > window.innerHeight) return false; const t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!t && m.contains(t); }; // covered by a header, panel or popup = no
    async function start() {
      if (over || document.hidden || (OD.openModals && OD.openModals.size)) return stop();
      card = $$('[data-od-card]').find((c) => !c.closest(ROWS) && state(c).data.images.length > 1 && inView(c));
      const st = card && strip(card);
      if (!st) return stop();
      const ready = await Promise.race([Promise.all([loaded(st.slides[0]), loaded(slide(st, 1, true))]).then((r) => r.every(Boolean)), new Promise((r) => setTimeout(() => r(false), 2000))]);
      if (over) return;
      if (!ready || !inView(card)) return stop();
      try { sessionStorage.setItem(key, '1'); } catch (e) { /* private mode */ }
      const away = 'translateX(' + (OD.rtl ? '' : '-') + '100%)', ease = 'cubic-bezier(.65,0,.35,1)', all = 2350;
      moves = st.slides.slice(0, 2).map((el) => el.animate([{ transform: 'none', easing: ease }, { transform: away, offset: 850 / all }, { transform: away, offset: 1500 / all, easing: ease }, { transform: 'none' }], { duration: all }));
      dots = [setTimeout(() => paintDots(card, 1), 425), setTimeout(() => paintDots(card, 0), 1925)];
      moves[0].onfinish = () => stop();
    }
    const arm = () => { STOP.forEach((n) => document.addEventListener(n, stop, { capture: true, passive: true })); timer = setTimeout(start, 900); };
    if (document.readyState === 'loading') on(document, 'DOMContentLoaded', arm); else arm();
  })();

  /* =====================================================================
     Quick-add drawer (shared)
     ===================================================================== */
  const qa = $('[data-quick-add]');
  const Q = {
    card: null, s: null, row: null, variantId: null, // row = the wishlist row it was opened from
    fromWl: false, tapped: false, keep: '', // tapped = the shopper picked the size (a preselected one is not saved with the heart)
    color: '', swiper: null,
    t(name) { return qa ? (qa.getAttribute('data-t-' + name) || '') : ''; }
  };

  function variantsForColor() {
    const s = Q.s;
    if (!s.colorIndex || !Q.color) return s.data.variants;
    return s.data.variants.filter((v) => optVal(v, s.colorIndex) === Q.color);
  }
  function sizeLabel(v) {
    const parts = [];
    for (let i = 1; i <= 3; i++) { const val = optVal(v, i); if (val != null && val !== '' && i !== Q.s.colorIndex) parts.push(val); }
    return parts.join(' / ') || v.title;
  }
  function currentVariant() {
    return Q.s.data.variants.find((v) => String(v.id) === String(Q.variantId)) || null;
  }

  /* quick view gallery (round 9): photos per colour like the product page, honouring OD.galleryColorMode
     filter = only that colour's photos (+ shared), sync = all photos, jump to the colour's first photo and the swatch follows
     the gallery, off = all photos, jump to the variant image only */
  function buildGallery() {
    const wrap = $('[data-qa-slides]', qa);
    if (!wrap) return;
    const s = Q.s;
    const M = s.data.media;
    const mode = OD.galleryColorMode || 'filter';
    let images, start = 0;
    if (M && M.length && s.colorIndex && Q.color) {
      if (mode === 'filter') images = imagesFor(s, Q.color);
      else {
        images = M.slice(0, 12);
        const vm = variantMediaId(s, Q.color);
        let i = vm != null ? images.findIndex((m) => String(m.id) === String(vm)) : -1;
        if (i < 0 && mode === 'sync') i = images.findIndex((m) => m.colour === Q.color);
        start = Math.max(0, i);
      }
    } else {
      images = s.data.images.slice();
      // selected colour's image first
      if (s.colorIndex && Q.color) {
        const v = s.data.variants.find((x) => optVal(x, s.colorIndex) === Q.color && x.image);
        if (v) { const i = images.findIndex((im) => im.src === v.image); if (i > 0) images.unshift(images.splice(i, 1)[0]); else if (i < 0) images.unshift({ src: v.image, alt: s.data.title }); }
      }
    }
    wrap.innerHTML = images.map((im, i) => '<div class="swiper-slide od-qa__slide" data-media-id="' + esc(im.id != null ? im.id : '') + '" data-colour="' + esc(im.colour || '') + '"><a href="' + esc(s.data.url) + '"><img src="' + esc(im.src) + '" alt="' + esc(im.alt || s.data.title) + '" draggable="false"' + (Math.abs(i - start) < 2 ? '' : ' loading="lazy"') + '></a></div>').join('');
    const gallery = $('[data-qa-gallery]', qa);
    gallery.classList.toggle('is-single', images.length < 2);
    // tablet and desktop: the photos fill the free height. In a very tall panel two side by side would be narrow strips, then one is shown
    const one = !isMobile() && images.length > 1 && gallery.clientHeight > gallery.clientWidth * 1.35;
    gallery.classList.toggle('is-one', one);
    if (Q.swiper) { try { Q.swiper.destroy(true, false); } catch (e) { /* noop */ } Q.swiper = null; }
    const el = $('[data-qa-swiper]', qa);
    const pag = $('[data-qa-pagination]', qa); if (pag) pag.innerHTML = ''; // no dots of the piece before on a piece with one photo
    if (window.Swiper && el && images.length > 1) {
      Q.swiper = new window.Swiper(el, {
        slidesPerView: one ? 1 : 2, spaceBetween: 2, watchOverflow: true, initialSlide: start,
        navigation: { nextEl: $('[data-qa-next]', qa), prevEl: $('[data-qa-prev]', qa) },
        pagination: { el: $('[data-qa-pagination]', qa), clickable: true, bulletClass: 'od-qa__bullet', bulletActiveClass: 'is-active' }
      });
      if (mode === 'sync' && M && M.length && s.colorIndex) {
        Q.swiper.on('slideChange', () => {
          const slide = $$('.swiper-slide', wrap)[Q.swiper.activeIndex];
          const c = slide && slide.getAttribute('data-colour');
          if (c && c !== Q.color) selectColour(c, true);
        });
      }
    }
  }
  function selectColour(value, fromGallery) {
    Q.keep = Q.tapped && currentVariant() ? sizeLabel(currentVariant()) : ''; // a picked size stays picked when the new colour has it
    Q.color = value; Q.tapped = false;
    $$('[data-qa-swatch]', qa).forEach((b) => { const sel = b.getAttribute('data-qa-swatch') === value; b.classList.toggle('is-selected', sel); b.setAttribute('aria-pressed', String(sel)); });
    const lbl = $('[data-qa-colour-label]', qa);
    if (lbl) lbl.textContent = Q.t('colour').replace('__NAME__', Q.color);
    buildSizes();
    if (!fromGallery) buildGallery();
    // mirror on the card (its photos, link and dot follow the colour)
    if (Q.card) { const main = $$('[data-card-swatch]', Q.card).find((b) => (b.getAttribute('data-value') || b.title) === Q.color); if (main && !main.classList.contains(SWATCH_SEL)) main.click(); }
  }

  function buildColours() {
    const box = $('[data-qa-colours]', qa);
    const s = Q.s;
    const opt = s.colorIndex ? s.data.options[s.colorIndex - 1] : null;
    if (!box) return;
    if (!opt || !opt.values || !opt.values.length) { box.hidden = true; return; }
    box.hidden = false;
    $('[data-qa-colour-label]', qa).textContent = Q.t('colour').replace('__NAME__', Q.color);
    $('[data-qa-swatches]', qa).innerHTML = hcVisible(opt.values, s.data.hidden).map((v) => '<button type="button" class="od-qa__swatch' + (v === Q.color ? ' is-selected' : '') + '" data-qa-swatch="' + esc(v) + '" title="' + esc(v) + '" aria-label="' + esc(v) + '" aria-pressed="' + (v === Q.color) + '" style="background: ' + esc(OD.swatchColor ? OD.swatchColor(v, Q.s && Q.s.data && Q.s.data.swatches) : String(v).toLowerCase()) + ';"></button>').join('');
  }

  function buildSizes() {
    const wrap = $('[data-qa-sizes-wrap]', qa);
    const grid = $('[data-qa-sizes]', qa);
    const note = $('[data-qa-note]', qa);
    const s = Q.s;
    Q.variantId = null;
    if (note) { note.textContent = ''; note.classList.remove('is-error'); }
    if (s.data.single || !grid) {
      if (wrap) wrap.hidden = true;
      const v = s.data.variants.find((x) => x.available) || s.data.variants[0];
      Q.variantId = v ? v.id : null;
      paintPrice();
      return;
    }
    wrap.hidden = false;
    const list = variantsForColor();
    const nm = nmOn(); // Notify me: sold-out sizes can be picked
    grid.innerHTML = list.map((v) => {
      const label = sizeLabel(v);
      return '<button type="button" class="od-qa__size' + (v.available ? '' : ' is-soldout' + (nm ? ' is-notify' : '')) + (label.length > 4 ? ' is-wide' : '') + '" data-qa-size data-variant-id="' + v.id + '" aria-pressed="false"' + (v.available || nm ? '' : ' aria-disabled="true"') + ' title="' + esc(v.title) + (v.available ? '' : ' - ' + esc(Q.t('sold-out'))) + '">' + esc(label) + '</button>';
    }).join('');
    // size guide: EU on the boxes before the first paint (assets/od-size.js); size_chart is undefined on cards built in the browser
    OD.sizeQA && OD.sizeQA(qa, s.data.handle, s.data.size_chart);
    const saved = Q.row && Q.row.size ? list.find((v) => String(v.id) === String(Q.row.v) && (v.available || nm)) : null;
    const kept = !saved && Q.keep ? list.find((v) => sizeLabel(v) === Q.keep && (v.available || nm)) : null;
    Q.keep = ''; Q.tapped = !!(saved || kept);
    const first = saved || kept || list.find((v) => v.available);
    if (first) selectSize($('[data-qa-size][data-variant-id="' + first.id + '"]', grid));
    else paintPrice();
  }
  function selectSize(btn) {
    if (!btn || (btn.classList.contains('is-soldout') && !btn.classList.contains('is-notify'))) return;
    $$('[data-qa-size]', qa).forEach((b) => { b.classList.remove('is-selected'); b.setAttribute('aria-pressed', 'false'); });
    btn.classList.add('is-selected'); btn.setAttribute('aria-pressed', 'true');
    Q.variantId = btn.getAttribute('data-variant-id');
    const note = $('[data-qa-note]', qa);
    const v = currentVariant();
    if (note) {
      note.classList.remove('is-error');
      note.textContent = (v && v.tracked && v.qty > 0 && v.qty < 5) ? Q.t('low') : '';
    }
    paintPrice();
    OD.sizeQA && OD.sizeQA(qa, Q.s.data.handle, Q.s.data.size_chart);
  }
  function paintPrice() {
    const v = currentVariant();
    const price = v ? v.price : Q.s.data.price;
    const p = $('[data-qa-price]', qa);
    const ap = $('[data-qa-atc-price]', qa);
    const compare = v ? v.compare_at_price : Q.s.data.compare_at_price;
    if (p) p.innerHTML = money(price) + (compare && compare > price ? ' <s>' + money(compare) + '</s>' : '');
    if (ap) ap.innerHTML = money(price);
    OD.saleBadgePaint && OD.saleBadgePaint(qa, price, compare); // the Sale badge follows the selected size (18 Nov 2026)
    const atc = $('[data-qa-atc]', qa);
    const label = $('[data-qa-atc-label]', qa);
    const soldOut = v ? !v.available : false;
    if (atc) atc.classList.toggle('is-soldout', soldOut);
    const po = Q.s.data.preorder;
    if (label) label.textContent = soldOut ? Q.t('sold-out') : (po && po.on && OD.preorder ? OD.preorder.button : Q.t('add'));
    paintNotify();
    paintHeart();
  }
  /* Notify me (16 Nov 2026, assets/od-notify.js): a sold-out size of a product that offers it shows the notify box instead of the buy button */
  function nmOn() { const d = Q.s && Q.s.data; return !!(OD.notify && OD.nmPaint && d && d.notify && !(d.preorder && d.preorder.on)); }
  function paintNotify() {
    if (!OD.nmPaint || !qa || !Q.s) return;
    const v = currentVariant();
    const on = nmOn() && !!v && !v.available;
    OD.nmPaint(qa, on, on ? { variantId: v.id, handle: Q.s.data.handle, size: Q.s.data.single ? '' : (OD.sizeEU ? OD.sizeEU(qa, sizeLabel(v)) : sizeLabel(v)), soon: !!Q.s.data.coming } : null);
  }
  /* heart next to the button (24 Dec 2026), the rules of the product page: the shown colour + the size only when it was tapped.
     Opened from a wishlist row it stands for that row; taken off, later taps on a size do not bring it back, a new tap on the heart does. */
  function heartPiece() {
    const v = currentVariant(), many = !Q.s.data.single && new Set(Q.s.data.variants.map(sizeLabel)).size > 1, size = Q.tapped && many && v ? sizeLabel(v) : '';
    return { ids: variantsForColor().map((x) => String(x.id)), v: v ? String(v.id) : '', size, label: size && OD.sizeEU ? OD.sizeEU(qa, size) : size, title: Q.s.data.title || '', from: 'quick' };
  }
  function paintHeart() {
    const b = qa && $('[data-qa-heart]', qa); if (!b || !Q.s || !OD.wlHas) return;
    const on_ = !!Q.row || OD.wlHas(Q.s.data.handle, Q.color || '', heartPiece()), img = $('img', b);
    b.setAttribute('aria-pressed', String(on_)); if (img && OD.assets) img.src = on_ ? OD.assets.wishlistFilled : OD.assets.wishlist;
  }
  function tapHeart() {
    if (!Q.s || !OD.wlToggle) return;
    const d = Q.s.data;
    if (Q.row) { const r = Q.row; Q.row = null; OD.wlDrop(r); OD.toast && OD.toast(OD.t.removedFromWishlist); }
    else {
      const o = heartPiece(), saved = OD.wlToggle(d.handle, d.id, Q.color || '', o);
      if (saved && OD.heartPop) OD.heartPop($('[data-qa-heart]', qa));
      if (saved && Q.fromWl) Q.row = OD.wlGet().find((i) => OD.wlSame(i, { handle: d.handle, colour: Q.color || '', v: o.size ? o.v : o.ids[0], size: o.size })) || null; // a row again
    }
    paintHeart();
  }
  /* pre-order note above the button + "You pay today" line under it (10 Nov 2026) */
  function paintPreorder() {
    const d = Q.s.data, po = d.preorder;
    const note = $('[data-qa-po]', qa), sub = $('[data-qa-po-sub]', qa);
    const on = !!(po && po.on && OD.preorder);
    if (note) { note.hidden = !on; const t = $('[data-qa-po-text]', note); if (t && on) t.textContent = po.note || (po.text ? OD.preorder.note.replace('__TEXT__', po.text) : OD.preorder.noteReady); }
    if (sub) { sub.hidden = !on; if (on) sub.textContent = OD.preorder.sub; }
    // JS-rendered cards only know the "pre-order" tag: fetch the dispatch text once
    if (on && !po.text && OD.poLookup) {
      OD.poLookup(d.handle).then((info) => {
        if (!info || Q.s.data !== d) return;
        d.preorder = info;
        paintPreorder(); paintPrice();
      });
    }
  }

  /* More details: the photos keep their height and the panel scrolls to the text. On the phone the sheet grows (grid rows, od-card.css) */
  function setDetails(open) {
    const box = $('[data-qa-details]', qa), btn = $('[data-qa-more]', qa), body = $('[data-qa-body]', qa), g = $('[data-qa-gallery]', qa);
    if (!box || !btn) return;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.textContent = open ? Q.t('less') : Q.t('more');
    clearTimeout(Q.fold);
    const wide = !isMobile(), behavior = calm() ? 'auto' : 'smooth';
    if (open) {
      if (wide && !g.style.flex) g.style.flex = '0 0 ' + g.offsetHeight + 'px';
      box.setAttribute('data-open', '');
      Q.fold = setTimeout(() => body.scrollTo({ top: btn.offsetTop - body.offsetTop - 12, behavior }), wide || calm() ? 0 : 420);
    } else {
      if (wide) body.scrollTo({ top: 0, behavior });
      box.removeAttribute('data-open');
      Q.fold = setTimeout(() => { g.style.flex = ''; }, 420);
    }
  }

  function fill(card) {
    const s = state(card);
    Q.card = card; Q.s = s; Q.color = s.color;
    const d = s.data;
    const title = $('[data-qa-title]', qa);
    if (title) { title.textContent = d.title || ''; title.href = d.url || '#'; }
    const brand = $('[data-qa-brand]', qa);
    if (brand) { brand.textContent = d.vendor || ''; brand.href = d.vendor && OD.vendorUrl ? OD.vendorUrl(d.vendor) : '#'; brand.hidden = !d.vendor; }
    const desc = $('[data-qa-description]', qa);
    if (desc) desc.textContent = d.description || '';
    const rm = $('[data-qa-read-more]', qa);
    if (rm) rm.href = d.url || '#';
    const si = $('[data-qa-signin]', qa); // Notify me sign-in comes back to this product (path only)
    if (si && d.url) { try { si.setAttribute('href', '/customer_authentication/login?return_to=' + encodeURIComponent(new URL(d.url, window.location.origin).pathname)); } catch (e) { /* the page's own address stays */ } }
    const bb = $('[data-qa-badges]', qa);
    if (bb) bb.innerHTML = OD.badgeHTML ? OD.badgeHTML(d.badges || []) : '';
    const matAcc = $('[data-qa-material-acc]', qa);
    const mat = $('[data-qa-material]', qa);
    if (matAcc) { matAcc.hidden = !d.material; if (mat) mat.textContent = d.material || ''; }
    // reset details + accordions
    const box = $('[data-qa-details]', qa);
    const more = $('[data-qa-more]', qa);
    clearTimeout(Q.fold); const g = $('[data-qa-gallery]', qa); if (g) g.style.flex = '';
    if (box) box.removeAttribute('data-open');
    if (more) { more.setAttribute('aria-expanded', 'false'); more.textContent = Q.t('more'); }
    const body = $('[data-qa-body]', qa);
    if (body) body.scrollTop = 0;
    buildColours();
    buildSizes();
    paintPreorder();
    buildGallery(); // last: its height is what the rest leaves free
  }

  function openQuickAdd(card, row) {
    if (!qa) return;
    Q.row = row || null; Q.fromWl = !!row; Q.tapped = false; Q.keep = '';
    clearTimeout(Q.bye); Q.opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : $('[data-card-quickadd], [data-quick-add-open]', card);
    Q.turn = (Q.turn || 0) + 1; // an add of the piece before may still be running: it no longer touches this button (addFromDrawer)
    const last = $('[data-qa-atc]', qa); if (last && OD.setLoading) OD.setLoading(last, false);
    clearTimeout(Q.drop); qa.style.transition = qa.style.transform = '';
    qa.classList.toggle('od-qa--sheet', isMobile());
    fill(card); // everything has its place before the panel moves
    if (OD.openModal) OD.openModal('quick-add');
  }
  OD.quickOpener = () => Q.opener;
  function closeQuickAdd() { clearTimeout(Q.bye); if (OD.closeModal) OD.closeModal('quick-add'); }
  /* after the tick: the quick view leaves by itself and the focus goes back to where it was opened. A tap on something else in it
     (size, colour, heart ...) keeps it open. */
  function leaveQuickAdd() {
    if (!OD.openModals || !OD.openModals.has('quick-add')) return;
    const to = Q.opener; closeQuickAdd();
    const f = to && to.isConnected && !to.closest('.is-leaving') ? to : (OD.openModals.has('wishlist') && wl ? $('[data-close-modal]', wl) : null);
    if (f && f.focus) f.focus({ preventScroll: true });
  }

  async function addFromDrawer(btn) {
    let id = Q.variantId;
    const row = Q.row;
    if (!id) {
      const note = $('[data-qa-note]', qa);
      if (note) { note.textContent = Q.t('select-size'); note.classList.add('is-error'); }
      return;
    }
    const v = currentVariant();
    if (v && !v.available) return;
    if (btn.classList.contains('od-busy')) return;
    OD.setLoading(btn, true);
    const turn = Q.turn, eu = {}; // sizes as shown now: when the answer comes another piece (and its size chart) may be open
    if (v && OD.sizeEU) [1, 2, 3].map((i) => optVal(v, i)).forEach((s) => { if (s) eu[s] = OD.sizeEU(qa, s); });
    try {
      // pre-order: known text goes with the add; null = not a pre-order; anything else is looked up after the add
      const po = Q.s.data.preorder;
      const poArg = po && po.on ? (po.text ? po : undefined) : (po === null ? false : undefined);
      await OD.addToCart(id, 1, poArg, { eu: (s) => eu[s] || s });
      if (row && OD.wlDrop) OD.wlDrop(row); // it is in the bag now
      if (turn !== Q.turn) return;
      OD.setDone(btn);
      clearTimeout(Q.bye); Q.bye = setTimeout(leaveQuickAdd, 1200);
    } catch (err) {
      if (turn === Q.turn) OD.setLoading(btn, false);
      OD.toast && OD.toast(err.message || (OD.t && OD.t.cartError) || 'Error', 'error');
    }
  }

  /* ---------- drawer events ---------- */
  if (qa) {
    on(document, 'od:wishlist', paintHeart);
    on(qa, 'click', (e) => {
      const t = e.target;
      if (t.closest('button, a') && !t.closest('[data-qa-atc]')) clearTimeout(Q.bye);
      const size = t.closest('[data-qa-size]');
      if (size) { e.preventDefault(); selectSize(size); if (size.classList.contains('is-selected')) { Q.tapped = true; paintHeart(); } if (Q.row && size.classList.contains('is-selected')) wlTap({ variant: size.getAttribute('data-variant-id') }); return; }
      const sw = t.closest('[data-qa-swatch]');
      if (sw) { e.preventDefault(); const c = sw.getAttribute('data-qa-swatch'); if (Q.row) wlTap({ colour: c }); selectColour(c, false); return; }
      if (t.closest('[data-qa-heart]')) { e.preventDefault(); tapHeart(); return; }
      const atc = t.closest('[data-qa-atc]');
      if (atc) { e.preventDefault(); addFromDrawer(atc); return; }
      const more = t.closest('[data-qa-more]');
      if (more) { e.preventDefault(); setDetails(more.getAttribute('aria-expanded') !== 'true'); return; }
    });
    // bottom sheet: the header follows the finger (also while the sheet still moves); let go low or with a flick = it goes on down
    let drag = null;
    const letGo = (cancelled) => {
      if (!drag) return;
      const d = drag; drag = null;
      const shut = !cancelled && (d.dy > 80 || (d.dy > 16 && d.v > 0.35));
      if (!shut) { qa.style.transition = qa.style.transform = ''; return; }
      const ms = calm() ? 0 : Math.round(Math.min(380, Math.max(180, (d.h - d.dy) / Math.max(d.v, 1.6))));
      qa.style.transition = 'transform ' + ms + 'ms cubic-bezier(.22,.7,.4,1), visibility 0s linear ' + ms + 'ms';
      qa.style.transform = '';
      closeQuickAdd();
      Q.drop = setTimeout(() => { qa.style.transition = ''; }, ms + 60);
    };
    [$('[data-qa-head]', qa), $('[data-qa-handle]', qa)].forEach((el) => {
      if (!el) return;
      on(el, 'touchstart', (e) => {
        if (!qa.classList.contains('od-qa--sheet') || !qa.classList.contains('od-show')) return;
        const at = new DOMMatrixReadOnly(getComputedStyle(qa).transform).m42 || 0, y = e.touches[0].clientY;
        drag = { from: y - at, dy: at, y, t: e.timeStamp, v: 0, h: qa.offsetHeight };
        qa.style.transition = 'none'; qa.style.transform = 'translateY(' + at + 'px)';
      }, { passive: true });
      on(el, 'touchmove', (e) => {
        if (!drag) return;
        const y = e.touches[0].clientY, dt = e.timeStamp - drag.t;
        if (dt > 0) { drag.v = (y - drag.y) / dt; drag.y = y; drag.t = e.timeStamp; }
        drag.dy = Math.max(0, y - drag.from);
        qa.style.transform = 'translateY(' + drag.dy + 'px)';
      }, { passive: true });
      on(el, 'touchend', () => letGo(false));
      on(el, 'touchcancel', () => letGo(true));
    });
    on(document, 'od:modal:open', (e) => { if (e.detail && e.detail.name !== 'quick-add' && OD.openModals && OD.openModals.has('quick-add')) closeQuickAdd(); });
    on(window, 'resize', () => { if (OD.openModals && OD.openModals.has('quick-add')) qa.classList.toggle('od-qa--sheet', isMobile()); });
  }

  /* ---------- desktop hover image swap (Net-a-Porter): crossfade to image 2, back on leave ---------- */
  const canHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  function hoverImg(card) {
    let h = $('[data-card-image-hover]', card);
    const s = state(card);
    if (!h && s.data.images.length > 1) {
      h = document.createElement('img');
      h.className = 'od-card__img od-card__img--hover';
      h.alt = ''; h.setAttribute('aria-hidden', 'true'); h.setAttribute('data-card-image-hover', '');
      h.src = s.data.images[1].src;
      const link = $('[data-card-image-link]', card);
      (link || $('.od-card__media', card) || card).appendChild(h);
    }
    return h;
  }
  on(document, 'mouseover', (e) => {
    if (!canHover()) return;
    // 26 Oct 2026: the swap starts anywhere on the card (name, price, colours too), not only over the photo (NAP behaviour)
    const card = e.target.closest && e.target.closest('[data-od-card]');
    const media = card && $('.od-card__media', card);
    if (!media || media._odHover) return;
    media._odHover = true;
    const s = state(card);
    s.pinned = false;
    if (s.index === 0 && s.data.images.length > 1) {
      const h = hoverImg(card);
      if (h) { const show = () => { if (media._odHover && !s.pinned) { h.classList.add('is-on'); s.hovering = true; paintDots(card, 1); setGlide(card, s.data.images[1].src); } }; if (h.complete) show(); else h.addEventListener('load', show, { once: true }); }
    }
  });
  on(document, 'mouseout', (e) => {
    const card = e.target.closest && e.target.closest('[data-od-card]');
    const media = card && $('.od-card__media', card);
    if (!media || !media._odHover) return;
    if (e.relatedTarget && card.contains(e.relatedTarget)) return;
    media._odHover = false;
    const s = state(card);
    const h = $('[data-card-image-hover]', card);
    if (h) h.classList.remove('is-on');
    s.hovering = false;
    if (s.pinned) { s.pinned = false; showImage(card, 0); } else unhover(card);
  });
  /* photo 1 again: the mouse left, or the product is opened (its page starts with photo 1, so the photo can glide there) */
  function unhover(card) { const s = state(card), h = $('[data-card-image-hover]', card); if (h) h.classList.remove('is-on'); s.hovering = false; if (!s.strip && s.data.images[s.index]) setGlide(card, s.data.images[s.index].src); paintDots(card); }
  function pin(card) { const s = state(card); s.pinned = true; s.hovering = false; const h = $('[data-card-image-hover]', card); if (h) h.classList.remove('is-on'); }

  /* ---------- card events ---------- */
  on(document, 'click', (e) => {
    const opener = e.target.closest('[data-quick-add-open]');
    if (opener) {
      const src = opener.closest('[data-qa-source]') || opener.closest('[data-od-card]');
      if (src && $('[data-card-json]', src)) { e.preventDefault(); e.stopPropagation(); openQuickAdd(src); return; }
    }
    const card = e.target.closest('[data-od-card]');
    if (!card) return;
    const t = e.target;
    /* arrows count from the image the eye sees: while the hover swap shows image 2, "next" goes to image 3 */
    const seen = (c) => { const s = state(c); return s.hovering && s.index === 0 ? 1 : s.index; };
    if (t.closest('[data-card-prev]')) { e.preventDefault(); e.stopPropagation(); const i = seen(card) - 1; pin(card); showImage(card, i); return; }
    if (t.closest('[data-card-next]')) { e.preventDefault(); e.stopPropagation(); const i = seen(card) + 1; pin(card); showImage(card, i); return; }
    if (t.closest('[data-card-quickadd]')) { e.preventDefault(); e.stopPropagation(); openQuickAdd(card); return; }
    if (t.closest('[data-card-image-link], [data-card-name-link]') && !e.metaKey && !e.ctrlKey && !e.shiftKey && state(card).hovering) unhover(card);
    const sw = t.closest('[data-card-swatch]');
    if (sw) { pin(card); setColor(card, sw.getAttribute('data-value') || sw.title); } // theme.js toggles the selected dot, od-card swaps the photos
  });

  function init(root) {
    $$('[data-od-card]', root || document).forEach(ready);
  }
  function ready(card) {
    const s = state(card), m = $('.od-card__media', card);
    paintDots(card);
    if (m && !m.hasAttribute('data-glide') && s.data.images[0]) { const i = $('[data-card-image]', card); setGlide(card, i ? i.getAttribute('src') : s.data.images[0].src); }
    watchCard(card);
  }
  if (document.readyState === 'loading') on(document, 'DOMContentLoaded', first); else first();
  /* first start: the cards are printed complete, so this waits until the page is there, six at a time (OD.later, layout/theme.liquid) */
  function first() { if (!OD.later) return init(); const all = $$('[data-od-card]'); for (let i = 0; i < all.length; i += 6) OD.later(() => all.slice(i, i + 6).forEach(ready)); }
  OD.initCards = init;
  OD.openQuickAdd = openQuickAdd;

  /* ---------- JSON blob for JS-rendered cards (from /products/{handle}.js or the predictive search JSON) so the quick-add works there too ---------- */
  /* option value i (0-based) of a raw variant: option1..3, else options[], else the title "Red / M" (predictive search variants) */
  const variantOpt = (v, i) => { if (!v) return undefined; const d = v['option' + (i + 1)]; if (d != null) return d; if (v.options && v.options[i] != null) return v.options[i]; const t = String(v.title || ''); return t ? t.split(' / ')[i] : undefined; };
  const colourIndexOf = (p) => { const opts = p.options || []; let i = opts.findIndex((o) => isColourName(typeof o === 'string' ? o : (o && o.name))); if (i < 0) i = opts.findIndex((o) => (typeof o === 'string' ? o : (o && o.name)) === (OD.colorOptionName || 'Color')); return i; };
  function normOptions(p) {
    const opts = (p.options || []).map((o) => (typeof o === 'string' ? { name: o, values: [] } : { name: o.name, values: (o.values || []).slice() }));
    opts.forEach((o, i) => { if (!o.values.length && Array.isArray(p.variants)) o.values = Array.from(new Set(p.variants.map((v) => variantOpt(v, i)).filter(Boolean))); });
    return opts;
  }
  const mediaSrc = (m) => (m ? (m.src || (m.preview_image && m.preview_image.src) || (typeof m === 'string' ? m : '')) : '');
  /* media list with a colour per photo (variant image, else alt text rule); without a media list the variant images stand in */
  function normMedia(p, opts, ci) {
    const values = ci > -1 ? opts[ci].values : [];
    const variants = Array.isArray(p.variants) ? p.variants : [];
    const vColour = (v) => (ci > -1 ? variantOpt(v, ci) : null);
    const list = [];
    // alt group (same rule as snippets/product-json.liquid and the product page): photos that share the alt text of a colour's variant
    // photo belong to that colour, for brands whose alt text is their own colour name (Soft Goat: CHALK = White)
    const group = {};
    variants.forEach((v) => { const a = v.featured_media && String(v.featured_media.alt || '').trim().toLowerCase(); if (a && ci > -1 && !(a in group)) group[a] = vColour(v); });
    if (Array.isArray(p.media) && p.media.length) {
      p.media.forEach((m) => {
        if (m.media_type && m.media_type !== 'image') return;
        const src = mediaSrc(m); if (!src) return;
        const byVariant = variants.find((v) => v.featured_media && String(v.featured_media.id) === String(m.id));
        list.push({ id: m.id, src, alt: m.alt || '', colour: byVariant ? vColour(byVariant) : (group[String(m.alt || '').trim().toLowerCase()] || altColour(m.alt, values)) });
      });
    } else {
      const seen = {};
      variants.forEach((v) => {
        const fi = v.featured_image || v.featured_media || null;
        const src = fi ? (fi.src || (fi.preview_image && fi.preview_image.src) || (typeof fi === 'string' ? fi : '')) : '';
        if (!src || seen[src]) return;
        seen[src] = true;
        list.push({ id: (fi && fi.id) || 'v' + v.id, src, alt: (fi && fi.alt) || '', colour: vColour(v) });
      });
      const main = p.featured_image ? (p.featured_image.src || p.featured_image.url || (typeof p.featured_image === 'string' ? p.featured_image : '')) : '';
      if (main && !seen[main]) list.unshift({ id: 'main', src: main, alt: '', colour: null });
      (p.images || []).forEach((src, i) => { const u = typeof src === 'string' ? src : (src && src.src); if (u && !seen[u]) { seen[u] = true; list.push({ id: 'i' + i, src: u, alt: '', colour: null }); } });
    }
    return list.slice(0, 40); // same limit as the Liquid cards: a later colour keeps its photos
  }
  /* prices: cents (products/{handle}.js) or "120.00" strings (predictive search) -> cents */
  const cents = (x) => (x == null || x === '' ? null : (typeof x === 'number' ? x : Math.round(parseFloat(String(x).replace(/[^\d.]/g, '')) * 100) || 0));
  function jsonFromProduct(p, colour, colourVariant) {
    if (!p || !Array.isArray(p.variants)) return '';
    const opts = normOptions(p);
    const ci = colourIndexOf(p);
    const colorName = ci > -1 ? opts[ci].name : (OD.colorOptionName || 'Color');
    const single = p.variants.length === 1 && /default title/i.test(p.variants[0].title || '');
    const media = normMedia(p, opts, ci);
    const data = {
      id: p.id, handle: p.handle, title: p.title, url: p.url || (root + 'products/' + p.handle), vendor: p.vendor || '', price: cents(p.price), compare_at_price: cents(p.compare_at_price),
      options: opts, color: colorName, colour: colour || null, colour_variant: colourVariant || null, hidden: p.hidden || [], single,
      images: (p.images && p.images.length ? p.images : media.map((m) => m.src)).slice(0, 6).map((src) => ({ src: typeof src === 'string' ? src : (src.src || ''), alt: p.title })),
      media,
      variants: p.variants.map((v) => ({ id: v.id, title: v.title, option1: variantOpt(v, 0), option2: variantOpt(v, 1), option3: variantOpt(v, 2), available: !!v.available, price: cents(v.price), compare_at_price: cents(v.compare_at_price), image: v.featured_image ? (v.featured_image.src || v.featured_image) : null, media_id: v.featured_media ? v.featured_media.id : (v.featured_image && v.featured_image.id ? v.featured_image.id : null), qty: 0, tracked: false, barcode: v.barcode || '' })),
      description: String(p.description || p.body || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300),
      material: null,
      badges: OD.badgesFor ? OD.badgesFor(p, 2) : [],
      available: p.variants.some((v) => v.available),
      size_chart: p.size_chart,
      preorder: p.preorder !== undefined ? p.preorder : (poTagged(p) ? { on: true, text: '' } : undefined),
      notify: nmTagged(p),
      coming: csTagged(p)
    };
    return '<script type="application/json" data-card-json>' + JSON.stringify(data).replace(/<\//g, '<\\/') + '</script>';
  }

  /* ---------- badges for JS-rendered cards (same rules as snippets/product-badges.liquid, from /products/{handle}.js) ---------- */
  const BAG_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  /* JS cards (search popup, wishlist) come from /products/{handle}.js, which has no metafields: pre-order is read from the tag */
  /* Notify me (16 Nov 2026): JS cards only see tags, so "selected products" = the tag notify-me (or the All products setting) */
  function nmTagged(p) {
    if (!OD.notify || !p) return false;
    return !!OD.notify.all || (Array.isArray(p.tags) && p.tags.some((t) => /^notify-me$/i.test(String(t).trim())));
  }
  /* Coming Soon (16 Nov 2026): JS cards read the tag coming-soon; the out-of-stock label then reads "Coming soon" */
  function csTagged(p) {
    return !!(p && Array.isArray(p.tags) && p.tags.some((t) => /^coming-soon$/i.test(String(t).trim())));
  }
  function poTagged(p) {
    if (!OD.preorder || !p || !Array.isArray(p.tags)) return false;
    return p.tags.some((t) => /^pre-?order$/i.test(String(t).trim())) && (p.available !== false);
  }
  /* 19 Nov 2026: sale prices are rounded to whole riyals (18 / 59 = 69.5% for a 70% discount). The percentage snaps
     to the nearest step of 10, else of 5, when the gap is no more than that rounding can cause. price / compare in cents. */
  function salePct(price, compare) {
    price = +price || 0; compare = +compare || 0; if (!(compare > 0)) return 0;
    const f = (compare - price) * 100 / compare, tol = 5000 / compare + 0.5;
    if (price % 100 !== 0 && Math.abs(f - Math.round(f)) <= 0.1) return Math.round(f);
    for (const step of [10, 5]) { const m = Math.round(f / step) * step; if (Math.abs(f - m) <= tol && m > 0 && m < 100) return m; }
    return Math.round(f);
  }
  OD.salePct = salePct;
  OD.badgesFor = function (p, limit) {
    const cfg = OD.badges; limit = limit || 2;
    if (!cfg || !p) return [];
    if (Array.isArray(p.badges)) return p.badges.slice(0, limit);
    const out = [];
    if (poTagged(p)) out.push({ label: OD.preorder.badge, bg: '#551c25', text: '#fcf8f2' });
    const tags = (p.tags || []).map((t) => String(t).toLowerCase().trim());
    const hay = '|' + tags.join('|') + '|';
    const price = typeof p.price === 'number' ? p.price : parseFloat(p.price) || 0;
    const cmp = typeof p.compare_at_price === 'number' ? p.compare_at_price : parseFloat(p.compare_at_price) || 0;
    (cfg.rules || []).forEach((r) => {
      if (out.length >= limit || !r || r.type === 'none') return;
      let hit = false, label = r.label;
      if (r.type === 'tags') hit = String(r.match || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).some((x) => hay.indexOf('|' + x + '|') > -1);
      else if (r.type === 'new' && p.published_at) hit = (Date.now() - new Date(p.published_at).getTime()) / 864e5 <= (cfg.newDays || 30);
      else if (r.type === 'sale' && cmp > price) { hit = true; if (cfg.saleStyle === 'percent') label = '-' + salePct(cents(p.price), cents(p.compare_at_price)) + '%'; }
      if (hit && label) out.push(r.type === 'sale' ? { label, bg: r.bg, text: r.text, sale: true } : { label, bg: r.bg, text: r.text });
    });
    return out;
  };
  OD.badgeHTML = function (list) {
    return (list || []).map((b) => '<span class="od-card__badge"' + (b.sale ? ' data-badge-sale' : '') + (b.extra ? ' data-badge-extra' : '') + (b.hidden ? ' hidden' : '') + ' style="background-color:' + esc(b.bg || '#551c25') + ';color:' + esc(b.text || '#fff') + ';">' + esc(b.label) + '</span>').join('');
  };
  /* 18 Nov 2026: the Sale badge follows the price pair on screen (card colour / selected size), not the product.
     One product can hold sizes at -50%, -60% and full price, so a product-level badge was wrong on some cards. */
  function saleRule() { const cfg = OD.badges; return cfg && (cfg.rules || []).find((r) => r && r.type === 'sale') || null; }
  function saleLabel(r, price, compare) { return OD.badges.saleStyle === 'percent' ? '-' + salePct(price, compare) + '%' : r.label; }
  const num = (x) => (typeof x === 'number' ? x : parseFloat(x) || 0);
  OD.saleBadgeList = function (list, price, compare) {
    list = (list || []).slice(); price = num(price); compare = num(compare);
    const r = saleRule(); if (!r) return list;
    const on = compare > price && price > 0;
    const at = list.findIndex((b) => b.sale);
    if (at > -1) { if (on) list[at] = Object.assign({}, list[at], { label: saleLabel(r, price, compare) }); else list.splice(at, 1); }
    else if (on && list.length < 2) { const l = saleLabel(r, price, compare); if (l) list.push({ label: l, bg: r.bg, text: r.text, sale: true }); }
    return list;
  };
  OD.saleBadgePaint = function (scope, price, compare) {
    const r = saleRule(); if (!r || !scope) return;
    const box = scope.matches && scope.matches('[data-card-badges], [data-qa-badges], .od-pdp__badges') ? scope : $('[data-card-badges], [data-qa-badges], .od-pdp__badges', scope);
    if (!box || box.querySelector('.od-card__badge--sand, .od-card__badge--soon')) return;
    price = num(price); compare = num(compare);
    const on = compare > price && price > 0;
    let el = box.querySelector('[data-badge-sale]');
    if (!on) { if (el) el.hidden = true; return; }
    if (!el) {
      if (box.querySelectorAll('.od-card__badge:not([hidden])').length >= 2) return;
      el = document.createElement('span'); el.className = 'od-card__badge'; el.setAttribute('data-badge-sale', '');
      el.style.backgroundColor = r.bg || '#551c25'; el.style.color = r.text || '#fff'; box.appendChild(el);
    }
    el.textContent = saleLabel(r, price, compare) || el.textContent; el.hidden = false;
  };

  /* ---------- JS-rendered cards (search overlay, wishlist page + drawer, cart trending) ----------
     cardHTML(p, colour): one card; with a colour it is that colour's card (its photos, link ?variant=, sold-out state).
     cardsHTML(p): one card per colour when OD.cardPerColour is on (wishlist drawer keeps calling cardHTML: one per product). */
  const ARROW_PREV = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ARROW_NEXT = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  OD.cardHTML = function (p, colour) {
    const opts = normOptions(p);
    const ci = colourIndexOf(p);
    const allValues = ci > -1 ? opts[ci].values : [];
    const values = hcVisible(allValues, p.hidden);
    const variants = Array.isArray(p.variants) ? p.variants : [];
    const vColour = (v) => (ci > -1 ? variantOpt(v, ci) : null);
    if (colour && values.indexOf(colour) < 0) colour = null;
    // a product with a hidden colour is always a colour card, so it never opens on the hidden colour
    if (!colour && values.length < allValues.length) { const fv = variants.find((v) => v.available && values.indexOf(vColour(v)) > -1); colour = fv ? vColour(fv) : values[0]; }
    const selected = colour || values[0] || '';
    const url = (p.url || (root + 'products/' + p.handle)).split('?')[0];
    let cardUrl = url, img = p.featured_image || (p.image && p.image.src) || p.image || (OD.assets && OD.assets.fallback) || '';
    if (img && typeof img === 'object') img = img.src || img.url || '';
    let available = variants.length ? variants.some((v) => v.available) : !!p.available;
    let price = cents(p.price), compare = cents(p.compare_at_price), images = [], lv = null;
    // 19 Nov 2026: price and before price come from ONE size (the first that can be bought), never the lowest of each
    if (!colour && variants.length) { const fv = variants.find((v) => v.available) || variants[0]; if (fv && fv.price != null && fv.compare_at_price !== undefined) { price = cents(fv.price); compare = cents(fv.compare_at_price); } }
    if (colour) {
      const mine = variants.filter((v) => vColour(v) === colour);
      lv = mine.find((v) => v.available) || mine[0] || null;
      if (lv) { cardUrl = url + '?variant=' + lv.id; if (lv.price != null) price = cents(lv.price); compare = cents(lv.compare_at_price); }
      available = mine.some((v) => v.available);
      const fake = { data: { media: normMedia(p, opts, ci), variants: variants.map((v) => ({ ['option' + (ci + 1)]: vColour(v), available: !!v.available, image: v.featured_image ? (v.featured_image.src || v.featured_image) : null, media_id: v.featured_media ? v.featured_media.id : (v.featured_image && v.featured_image.id ? v.featured_image.id : null) })), images: [] }, colorIndex: ci + 1 };
      images = imagesFor(fake, colour);
      if (images.length) img = images[0].src;
    } else {
      // one card per product: all photos (same list as the JSON "images"), so dots / arrows / hover swap work here too
      const all = p.images && p.images.length ? p.images : normMedia(p, opts, ci).map((m) => m.src);
      images = all.slice(0, MAX_IMAGES).map((src) => ({ src: typeof src === 'string' ? src : (src && src.src) || '' })).filter((x) => x.src);
      if (images.length && !img) img = images[0].src;
    }
    const priceTxt = price != null ? (OD.formatMoney ? OD.formatMoney(price) : String(price / 100)) : '';
    const onSale = typeof compare === 'number' && typeof price === 'number' && compare > price;
    const swatches = values.map((v) => '<button type="button" title="' + esc(v) + '" aria-label="' + esc(v) + '" aria-pressed="' + (v === selected) + '" class="_swatch_13l1w_280 od-card__dot ' + (v === selected ? SWATCH_SEL : '') + ' " style="background: ' + esc(OD.swatchColor ? OD.swatchColor(v, p.swatches) : String(v).toLowerCase()) + ';" data-card-swatch data-value="' + esc(v) + '"></button>').join('');
    const json = jsonFromProduct(p, colour, lv ? lv.id : null);
    const badges = available ? OD.badgeHTML(OD.saleBadgeList(OD.badgesFor(p, 2), price, compare)) : '';
    const soldOut = OD.badges && OD.badges.soldOut !== false ? '<span class="od-card__soldout' + (csTagged(p) ? ' od-card__soldout--soon' : '') + '" data-card-soldout' + (available ? ' hidden' : '') + '>' + esc((csTagged(p) && OD.badges && OD.badges.comingSoonLabel) || (OD.badges && OD.badges.soldOutLabel) || 'Sold out') + '</span>' : '';
    const many = images.length > 1;
    return '<div class="_new_in_trend_card_13l1w_130 od-card' + (OD.rtl ? ' od-card--rtl' : '') + (available ? '' : ' is-sold-out') + '" data-product-card' + (json ? ' data-od-card' : '') + ' data-handle="' + esc(p.handle) + '" data-product-id="' + esc(p.id) + '" data-color-index="' + (ci + 1) + '" data-color-value="' + esc(selected) + '"' + (colour ? ' data-card-colour="' + esc(colour) + '"' : '') + '>' +
      '<div class="od-card__media" data-glide="' + esc(fileOf(img)) + '">' +
      '<a href="' + esc(cardUrl) + '" class="od-card__link" data-card-image-link data-card-url="' + esc(url) + '" aria-label="' + esc(p.title) + '"><img class="od-card__img" alt="' + esc(p.title) + '" src="' + esc(img) + '" loading="lazy" data-card-image></a>' +
      '<div class="od-card__top"><div class="od-card__top-start" data-card-badges>' + badges + '</div><div class="od-card__top-end"><div class="_globalImg_1tf1q_38 _wishlistIcon_13l1w_356 od-card__wish" data-wishlist-toggle data-wishlist-handle="' + esc(p.handle) + '" data-wishlist-id="' + esc(p.id) + '" role="button" tabindex="0"><img alt="" src="' + ((OD.assets && OD.assets.wishlist) || '') + '"></div></div></div>' +
      (json ? '<button type="button" class="od-card__arrow od-card__arrow--prev" data-card-prev' + (many ? '' : ' hidden') + ' aria-label="prev">' + ARROW_PREV + '</button><button type="button" class="od-card__arrow od-card__arrow--next" data-card-next' + (many ? '' : ' hidden') + ' aria-label="next">' + ARROW_NEXT + '</button><div class="od-card__dots" data-card-dots aria-hidden="true"' + (many ? '' : ' hidden') + '>' + images.map((_, i) => '<span' + (i === 0 ? ' class="is-active"' : '') + '></span>').join('') + '</div>' : '') +
      (json ? '<button type="button" class="od-card__plus" data-card-quickadd aria-haspopup="dialog"' + (available ? '' : ' hidden') + ' aria-label="' + esc((qa && qa.getAttribute('aria-label')) || 'Quick add') + '">' + BAG_ICON + '</button>' + soldOut : (available ? '' : soldOut)) +
      '</div>' +
      '<div class="od-card__body">' +
      (p.vendor ? '<p class="od-card__brand"><a class="od-brand-link" href="' + OD.vendorUrl(p.vendor) + '">' + esc(p.vendor) + '</a></p>' : '') +
      '<div class="od-card__row"><p class="od-card__name"><a href="' + esc(cardUrl) + '" data-card-name-link>' + esc(p.title) + '</a></p>' +
      '<div class="od-card__prices"><p class="od-card__price' + (onSale ? ' od-card__price--sale' : '') + '" data-card-price>' + (OD.SAR || '') + priceTxt + '</p><p class="od-card__price od-card__price--compare" data-card-compare' + (onSale ? '' : ' hidden') + '>' + (onSale ? money(compare) : '') + '</p></div></div>' +
      (swatches ? '<div class="od-card__colours"><div class="' + (OD.rtl ? '_new_in_trend_card__colorsRtl_13l1w_139' : '_new_in_trend_card__colorsLtr_13l1w_139') + ' od-card__swatches">' + swatches + '</div></div>' : '') +
      '</div>' + json + '</div>';
  };
  OD.cardsHTML = function (p) {
    if (OD.cardPerColour === false || !p) return [OD.cardHTML(p)];
    const opts = normOptions(p);
    const ci = colourIndexOf(p);
    const values = hcVisible(ci > -1 ? opts[ci].values : [], p.hidden);
    if (values.length < 2) return [OD.cardHTML(p)];
    return values.map((v) => OD.cardHTML(p, v));
  };

  /* =====================================================================
     Wishlist drawer (header heart / side menu "My Wishlist") + wishlist page (/pages/wishlist, My Account)
     24 Dec 2026: one card per saved piece (product + colour + size, assets/theme.js). The colour dots change the
     saved row; the size is a line of text that opens the quick view on that piece, a size or colour tapped there changes the row at
     once. The plus adds exactly the saved size and takes the row off the wishlist; without a size that can be bought it opens the
     quick view too.
     ===================================================================== */
  const wl = $('[data-wishlist-drawer]');
  const lc = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase();
  const wlCache = {}, wlReady = {};
  /* product + what /products/{handle}.js does not know: hidden colours, size chart (EU sizes), pre-order. Two requests per product */
  function wlProduct(handle) {
    if (!wlCache[handle]) {
      const base = root + 'products/' + encodeURIComponent(handle);
      const pick = (html, attr) => { const m = String(html || '').match(new RegExp('<script[^>]*' + attr + '[^>]*>([\\s\\S]*?)<\\/script>')); try { return m ? JSON.parse(m[1]) : null; } catch (e) { return null; } };
      wlCache[handle] = Promise.all([
        fetch(base + '.js', { headers: { Accept: 'application/json' } }).then((r) => (r.ok ? r.json() : (r.status === 404 ? null : Promise.reject(new Error('product'))))),
        fetch(base + '?sections=od-hidden-colours,od-size-chart,od-preorder') /* no Accept header: with application/json Shopify answers the plain product instead of the sections */.then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
      ]).then(([p, x]) => {
        if (p) {
          p.hidden = OD.colourHide ? pick(x['od-hidden-colours'], 'data-hc-json') || [] : [];
          p.url = root + 'products/' + p.handle;
          p.size_chart = pick(x['od-size-chart'], 'data-size-chart'); // both also travel in the card JSON, so the quick view knows them
          p.__chart = OD.sizeParse ? OD.sizeParse(p.size_chart) : null;
          p.preorder = OD.preorder ? pick(x['od-preorder'], 'data-po-json') : null;
          OD.bcLearn && OD.bcLearn(p); // barcode for the hidden order line
        }
        return (wlReady[handle] = p);
      }).catch(() => { delete wlCache[handle]; return null; });
    }
    return wlCache[handle];
  }
  /* what a saved row means on this product */
  function wlModel(e, p) {
    const opts = normOptions(p), ci = colourIndexOf(p), all = p.variants || [];
    const colourOf = (v) => (ci > -1 ? variantOpt(v, ci) : null);
    const sizeOf = (v) => (/^default title$/i.test(v.title || '') ? '' : opts.map((o, i) => (i === ci ? null : variantOpt(v, i))).filter(Boolean).join(' / '));
    const values = hcVisible(ci > -1 ? opts[ci].values : [], p.hidden);
    const ok = (v) => !!v.available && !(p.preorder && p.preorder.closed);
    const byId = e.v ? all.find((v) => String(v.id) === String(e.v)) : null;
    let colour = byId ? colourOf(byId) : (values.find((c) => lc(c) === lc(e.colour)) || null);
    const known = !!byId || ci < 0 || !!colour;
    if (ci > -1 && values.indexOf(colour) < 0) { const f = all.find((v) => ok(v) && values.indexOf(colourOf(v)) > -1); colour = f ? colourOf(f) : values[0] || null; }
    const of = (c) => all.filter((v) => ci < 0 || colourOf(v) === c);
    const mine = of(colour), one = new Set(all.map(sizeOf)).size < 2;
    const cur = one ? mine[0] || null : (e.size && byId && colourOf(byId) === colour ? byId : null);
    const eu = (s) => { const r = p.__chart && p.__chart.by[lc(s)]; return r ? r.eu : s; };
    return { colour, known, mine, one, cur, ok, of, sizeOf, eu, sold: cur ? !ok(cur) : !mine.some(ok), raw: ci > -1 ? opts[ci].values : [] };
  }
  const wlFill = (t, s) => String(t || '').replace('__S__', () => s);
  function wlCard(e, p) {
    const m = wlModel(e, p), T = OD.t || {}, box = document.createElement('div');
    box.innerHTML = OD.cardHTML(p, m.colour || null);
    const c = box.firstElementChild; if (!c) return null;
    const v = m.cur || m.mine.find(m.ok) || m.mine[0] || null;
    c.classList.add('od-wlc'); c.classList.toggle('is-sold-out', m.sold); c._wl = { e, p, m };
    $$('[data-card-prev], [data-card-next], [data-card-dots], [data-card-soldout]', c).forEach((x) => x.remove());
    if (v) {
      $$('[data-card-image-link], [data-card-name-link]', c).forEach((a) => a.setAttribute('href', p.url + '?variant=' + v.id));
      const sale = v.compare_at_price > v.price, price = $('[data-card-price]', c), cmp = $('[data-card-compare]', c);
      if (price) { price.innerHTML = money(v.price); price.classList.toggle('od-card__price--sale', sale); }
      if (cmp) { cmp.hidden = !sale; cmp.innerHTML = sale ? money(v.compare_at_price) : ''; }
      const b = $('[data-card-badges]', c); if (b) b.innerHTML = m.sold ? '' : OD.badgeHTML(OD.saleBadgeList(OD.badgesFor(p, 2), v.price, v.compare_at_price));
    }
    const heart = $('[data-wishlist-toggle]', c);
    if (heart) { heart.removeAttribute('data-wishlist-toggle'); heart.setAttribute('data-wl-remove', ''); heart.setAttribute('aria-label', T.wlRemove || ''); heart.classList.add('is-active'); const i = $('img', heart); if (i) i.src = OD.assets.wishlistFilled; }
    const plus = $('[data-card-quickadd]', c);
    if (plus) { plus.removeAttribute('data-card-quickadd'); plus.removeAttribute('aria-haspopup'); plus.setAttribute('data-wl-plus', ''); plus.hidden = false; }
    $$('[data-card-swatch]', c).forEach((b) => { b.removeAttribute('data-card-swatch'); b.setAttribute('data-wl-dot', ''); });
    const body = $('.od-card__body', c);
    if (m.one) { if (m.sold) body.insertAdjacentHTML('beforeend', '<p class="od-wlc__size">' + esc((OD.badges && OD.badges.soldOutLabel) || 'Sold out') + '</p>'); return c; }
    const text = m.cur ? wlFill(m.ok(m.cur) ? T.wlBox : T.wlBoxSold, '\u2068' + m.eu(m.sizeOf(m.cur)) + '\u2069') : T.wlPick; // isolated: "12-18 Months" would turn around in Arabic
    body.insertAdjacentHTML('beforeend', '<p class="od-wlc__size"><button type="button" data-wl-size aria-haspopup="dialog">' + esc(text) + '</button></p>');
    return c;
  }
  /* rows saved before 24 Dec (no variant), or saved on the other language: written once with the variant of their colour */
  async function wlMigrate(list) {
    for (const e of list) {
      const p = wlReady[e.handle]; if (!p || e.v) continue;
      const m = wlModel(e, p); let first = null;
      if (m.known && (e.colour || m.raw.length === 0)) first = m.mine[0];
      else if (e.colour && !m.known) { // the colour name of the other language: same variant ids there
        const other = root === '/' ? '/ar/' : '/';
        const q = await fetch(other + 'products/' + encodeURIComponent(e.handle) + '.js').then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (q) { const k = colourIndexOf(q); first = (q.variants || []).find((v) => k > -1 && lc(variantOpt(v, k)) === lc(e.colour)); }
      }
      if (first) OD.wlEdit(e, { v: String(first.id) }, { silent: true });
    }
  }
  /* the row in another colour: the same size when that colour has it, else any size */
  function wlColour(e, p, colour) {
    const m = wlModel(e, p), list = m.of(colour), same = m.cur && !m.one ? list.find((v) => m.sizeOf(v) === m.sizeOf(m.cur)) : null, v = same || list[0];
    return v ? { colour, v: String(v.id), size: same ? m.sizeOf(same) : '' } : null;
  }
  /* quick view opened from a row: what the shopper taps there is saved in the row (a preselected size is not) */
  function wlTap(o) {
    const e = Q.row, p = e && wlReady[e.handle]; if (!p) return;
    const m = wlModel(e, p);
    let now = null;
    if (o.colour != null) now = wlColour(e, p, o.colour);
    else { const v = (p.variants || []).find((x) => String(x.id) === String(o.variant)); if (v && !m.one) now = { colour: Q.color || '', v: String(v.id), size: m.sizeOf(v) }; }
    if (now) { OD.wlEdit(e, now); Q.row = Object.assign({}, e, now); }
  }
  const wlKey = (e) => [e.handle, e.size ? 's' : 'a', e.v || lc(e.colour)].join('|');
  /* a row that goes away while the shopper looks at it: after its tick (1.2 s) it fades, then the others slide to their new places */
  async function wlLeave(cards, grid, done) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    cards.forEach((c) => { c.classList.add('is-leaving'); });
    for (let i = 0; i < 80 && cards.some((c) => $('.od-busy:not(.od-done)', c)); i++) await wait(100);
    if (cards.some((c) => $('.od-done', c))) await wait(1200);
    if (!calm()) { cards.forEach((c) => c.classList.add('is-gone')); await wait(320); }
    const rest = $$('.od-wlc', grid).filter((c) => cards.indexOf(c) < 0), was = rest.map((c) => c.getBoundingClientRect());
    cards.forEach((c) => c.remove());
    if (!calm()) rest.forEach((c, i) => {
      const now = c.getBoundingClientRect(), x = was[i].left - now.left, y = was[i].top - now.top;
      if ((x || y) && c.animate) c.animate([{ transform: 'translate(' + x + 'px,' + y + 'px)' }, { transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.4,0,.2,1)' });
    });
    done && done();
  }
  async function wlRender(o) {
    const grid = o.grid; if (!grid || !OD.wlGet) return;
    const list = OD.wlGet().slice().sort((a, b) => (b.at || 0) - (a.at || 0));
    const token = grid._wlRun = {};
    if (o.count) o.count.textContent = '(' + list.length + ')';
    const seen = !calm() && (grid.closest('[data-wishlist-drawer]') ? OD.openModals && OD.openModals.has('wishlist') : !!grid.offsetParent) && !!$('.od-wlc', grid);
    if (!list.length) {
      const none = () => { if (OD.wlGet().length || token !== grid._wlRun) return; grid.innerHTML = ''; o.empty.hidden = false; o.empty.classList.add('od-fade-soft'); };
      if (!seen) none(); else { const all = $$('.od-wlc:not(.is-leaving)', grid); if (all.length) wlLeave(all, grid, none); else setTimeout(none, 1700); }
      return;
    }
    o.empty.hidden = true;
    const have = {}, want = new Set(list.map(wlKey)), old = [];
    $$('.od-wlc:not(.is-leaving)', grid).forEach((c) => { const k = c.getAttribute('data-wl-key'); if (want.has(k) && !have[k]) have[k] = c; else old.push(c); });
    $$('[data-wl-skel]', grid).forEach((s) => s.remove());
    const need = list.filter((e) => !have[wlKey(e)]), wait = need.filter((e) => !(e.handle in wlReady));
    if (wait.length) {
      old.splice(0).forEach((c) => c.remove());
      wait.forEach(() => { const sk = document.createElement('div'); sk.className = 'od-skel od-skel--card'; sk.setAttribute('data-wl-skel', ''); grid.appendChild(sk); });
      await Promise.all(wait.map((e) => wlProduct(e.handle)));
      if (OD.settled && grid.closest('[data-wishlist-drawer]')) await OD.settled(); // cards that arrive late are drawn when the panel stands still
      if (token !== grid._wlRun) return;
      $$('[data-wl-skel]', grid).forEach((s) => s.remove());
    }
    need.forEach((e) => { const p = wlReady[e.handle], c = p && wlCard(e, p); if (c) { c.setAttribute('data-wl-key', wlKey(e)); have[wlKey(e)] = c; } });
    const focus = old.some((c) => c.contains(document.activeElement)) && grid._wlFocus;
    if (seen && old.length && !need.length) wlLeave(old, grid); else old.forEach((c) => c.remove()); // another size or colour of a row is exchanged at once
    const skip = (n) => { while (n && n.classList && n.classList.contains('is-leaving')) n = n.nextSibling; return n; };
    let at = skip(grid.firstChild);
    list.forEach((e) => { const c = have[wlKey(e)]; if (!c) return; if (c === at) at = skip(at.nextSibling); else grid.insertBefore(c, at); });
    init(grid);
    if (focus && have[focus.key]) { const f = $(focus.sel, have[focus.key]); f && f.focus({ preventScroll: true }); }
    grid._wlFocus = null;
    wlMigrate(list);
  }
  function wlChange(card, now, sel) {
    const e = card._wl.e; card.parentNode._wlFocus = { key: wlKey(Object.assign({}, e, now)), sel };
    OD.wlEdit(e, now);
  }
  async function wlBuy(card, btn) {
    const { e, p, m } = card._wl;
    if (!m.cur || !m.ok(m.cur)) { openQuickAdd(card, e); return; }
    if (btn.classList.contains('od-busy')) return;
    OD.setLoading(btn, true);
    try { await OD.addToCart(m.cur.id, 1, p.preorder && p.preorder.on ? p.preorder : (OD.preorder ? false : undefined), { eu: m.eu }); OD.setDone(btn); OD.wlDrop(e); } // in the bag: off the wishlist, the drawer stays open
    catch (err) { OD.setLoading(btn, false); OD.toast && OD.toast(err.message || (OD.t && OD.t.cartError) || 'Error', 'error'); }
  }
  on(document, 'click', (e) => {
    const t = e.target, card = t.closest('.od-wlc');
    if (!card || !card._wl) return;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    const dot = t.closest('[data-wl-dot]'), plus = t.closest('[data-wl-plus]');
    if (t.closest('[data-wl-remove]')) { stop(); OD.wlDrop(card._wl.e); OD.toast && OD.toast(OD.t.removedFromWishlist); }
    else if (t.closest('[data-wl-size]')) { stop(); openQuickAdd(card, card._wl.e); }
    else if (plus) { stop(); wlBuy(card, plus); }
    else if (dot) {
      stop(); const { p, m } = card._wl, now = wlColour(card._wl.e, p, dot.getAttribute('data-value'));
      if (now && now.colour !== m.colour) wlChange(card, now, '[data-wl-dot][aria-pressed=true]');
    }
  });
  on(document, 'keydown', (e) => {
    const heart = e.target.closest && e.target.closest('[data-wl-remove]');
    if (heart && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); heart.click(); return; }
    // Escape in a quick view that was opened from the wishlist goes back to the wishlist
    if (e.key === 'Escape' && Q.fromWl && OD.openModals && OD.openModals.has('quick-add')) { e.preventDefault(); e.stopPropagation(); closeQuickAdd(); }
  }, true);

  function renderWishlist() { if (wl) wlRender({ grid: $('[data-wl-grid]', wl), empty: $('[data-wl-empty]', wl), count: $('[data-wl-count]', wl) }); }
  const wlPage = () => { const r = $('[data-wishlist-page]'); if (r) wlRender({ grid: $('[data-wishlist-grid]', r), empty: $('[data-wishlist-empty]', r), count: $('[data-wishlist-count]', r) }); };
  on(document, 'od:wishlist', wlPage);
  if (document.readyState === 'loading') on(document, 'DOMContentLoaded', wlPage); else wlPage();
  let wlDrawn = false;
  function openWishlist(fromMenu) {
    if (!wl) return;
    wl.classList.toggle('od-wl--from-menu', !!fromMenu);
    if (OD.openModals && OD.openModals.has('menu') && OD.closeModal) OD.closeModal('menu');
    renderWishlist(); // once, before the panel moves
    wlDrawn = true;
    OD.openModal && OD.openModal('wishlist');
    wlDrawn = false;
  }
  if (wl) {
    on(document, 'click', (e) => {
      const o = e.target.closest('[data-open-wishlist]');
      if (o) { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); e.stopPropagation(); openWishlist(o.hasAttribute('data-wl-from-menu')); return; }
      const back = e.target.closest('[data-wl-back]');
      if (back) { e.preventDefault(); OD.closeModal('wishlist'); if (wl.classList.contains('od-wl--from-menu') && OD.openModal) setTimeout(() => OD.openModal('menu'), 50); }
    }, true);
    on(document, 'od:wishlist', () => { if (OD.openModals && OD.openModals.has('wishlist')) renderWishlist(); });
    on(document, 'od:modal:open', (e) => { if (e.detail && e.detail.name === 'wishlist' && !wlDrawn) renderWishlist(); });
  }
  OD.openWishlist = openWishlist;
})();
