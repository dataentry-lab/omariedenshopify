/* od-address.js - My Account, Address tab (snippets/account-address.liquid)
   Cards of one size on fixed places: lay() sets the place and size of every card at once, CSS moves them with one timing.
   One form for all cards, it unfolds inside the card it belongs to. Every save, delete and "use as default" waits for the
   program (POST /apps/returns/address | /address-delete | /address-default) and draws what it answers; when it fails
   nothing on the page has changed. City suggestions: own list per country, searched here in the browser. */
(function () {
  'use strict';
  var box = document.querySelector('[data-addr-box]');
  if (!box) return;
  var D; try { D = JSON.parse(box.querySelector('[data-addr-json]').textContent); } catch (e) { return; }
  var T = D.t, AR = /^ar/.test(D.locale || ''), SIDE = getComputedStyle(box).direction === 'rtl' ? 'right' : 'left', GAP = 14, FOOT = 28, PAD = 18;
  var STILL = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var grid = box.querySelector('[data-addr-grid]'), form = box.querySelector('[data-addr-form]'), status = box.querySelector('[data-addr-status]'), F = form.elements;
  var errEl = box.querySelector('[data-addr-err]'), hint = box.querySelector('[data-addr-hint]'), titleEl = box.querySelector('[data-addr-title]');
  var list = [], els = {}, html = {}, open = '', busy = false, zip = '', settle = 0, lastW = 0, lastF = 0, H = 150;
  var RING = '<span class="od-ring" aria-hidden="true"></span>';
  function svg(d) { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var PEN = svg('<path d="M4 20l1-4.2L16.4 4.4a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L8.2 19 4 20z"/><path d="M14.5 6.3l3.2 3.2"/>'), BIN = svg('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 10.5v5.5M14 10.5v5.5"/>');

  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function bdi(x) { return '<bdi>' + esc(x) + '</bdi>'; }
  function each(q, el, fn) { Array.prototype.forEach.call(el.querySelectorAll(q), fn); }
  function byId(id) { return list.filter(function (a) { return String(a.id) === String(id); })[0]; }
  function api(path, body) {
    return fetch('/apps/returns' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).catch(function () { return { error: 'server' }; });
  }

  /* ---------- cards ---------- */
  function foot(a) { return a.is_default ? '<span class="od-addr__tag">' + esc(T.def) + '</span>' : '<button type="button" class="od-addr__use" data-addr-use>' + esc(T.use) + '</button>'; }
  function body(a) {
    var place = [a.address2, a.city, a.country_name].filter(Boolean).map(bdi).join(AR ? '، ' : ', '), of = (AR ? '، ' : ', ') + esc(a.address1);
    return '<div class="od-addr__in"><div data-addr-front><div class="od-addr__txt"><h4>' + bdi((a.first + ' ' + a.last).trim()) + '</h4><p>' + (a.phone ? '<bdi dir="ltr">' + esc(a.phone) + '</bdi><br>' : '') + bdi(a.address1) + '<br>' + place + '</p></div>' +
      '<div class="od-addr__icons"><button type="button" class="od-addr__i" data-addr-edit aria-expanded="false" aria-label="' + esc(T.edit_a) + of + '" title="' + esc(T.edit) + '">' + PEN + '</button>' +
      '<button type="button" class="od-addr__i" data-addr-del aria-label="' + esc(T.del_a) + of + '" title="' + esc(T.del) + '">' + BIN + '</button></div>' +
      '<div class="od-addr__foot">' + foot(a) + '</div></div>' +
      '<div class="od-addr__q" role="group" aria-label="' + esc(T.del_q) + '" inert><h4>' + esc(T.del_q) + '</h4><p data-addr-q dir="auto" role="status">' + esc(a.address1) + '</p><div>' +
      '<button type="button" class="od-addr__btn" data-addr-keep>' + esc(T.keep) + '</button><button type="button" class="od-addr__btn od-addr__btn--del" data-addr-yes>' + esc(T.del) + '</button></div></div></div>';
  }
  function paint() {
    list.forEach(function (a) {
      var c = els[a.id], h = body(a), was = html[a.id];
      if (!c) { c = els[a.id] = document.createElement('div'); c.setAttribute('data-addr', a.id); grid.insertBefore(c, add); }
      c.classList.add('od-addr__card'); c.classList.toggle('is-default', !!a.is_default);
      if (was !== h) {
        var had = c.contains(document.activeElement) && !form.contains(document.activeElement), old = c.querySelector('.od-addr__in');
        if (old) old.remove();
        c.insertAdjacentHTML('afterbegin', h); html[a.id] = h;
        if (was) c.querySelector('.od-addr__foot').classList.add('is-in');
        if (had) focus(c.querySelector('[data-addr-edit]'));
      }
      c.querySelector('[data-addr-edit]').setAttribute('aria-expanded', String(open === String(a.id)));
    });
    add.querySelector('small').hidden = !!list.length;
    add.classList.toggle('is-gone', full()); add.inert = full();
  }
  function full() { return list.length >= (D.max || 10); }
  function focus(el) { if (el) try { el.focus({ preventScroll: true }); } catch (e) {} }

  /* every card gets its place and size in one go */
  function lay(jump) {
    var W = grid.clientWidth; if (!W) return;
    if (jump) grid.classList.add('is-still');
    var two = W >= 480, cw = two ? (W - GAP) / 2 : W, y = 0, col = 0;
    box.classList.toggle('is-narrow', !two);
    grid.style.setProperty('--cw', cw + 'px');
    H = 150; each('.od-addr__card:not(.is-gone) .od-addr__txt', grid, function (t) { H = Math.max(H, Math.ceil(t.offsetHeight) + PAD * 2 + FOOT + 14); });
    grid.style.setProperty('--h', (H - 2) + 'px');
    form.style.width = (W - 2) + 'px'; lastF = form.offsetHeight;
    list.map(function (a) { return String(a.id); }).concat(full() ? [] : 'new').forEach(function (id) {
      var c = els[id], on = open === id, top = id === 'new' ? 0 : H - 2, h = H, w = cw;
      if (on) { if (col) { y += H + GAP; col = 0; } w = W; h = top + lastF + 2; }
      if (form.parentNode === c) form.style.top = top + 'px';
      c.style[SIDE] = (col ? cw + GAP : 0) + 'px'; c.style.top = y + 'px'; c.style.width = w + 'px'; c.style.height = h + 'px';
      if (on || !two) { y += h + GAP; col = 0; } else if (col) { y += H + GAP; col = 0; } else col = 1;
    });
    if (col) y += H + GAP;
    grid.style.height = (y - GAP) + 'px';
    if (jump) { void grid.offsetHeight; grid.classList.remove('is-still'); }
  }
  /* the open card may show the suggestion list over its edge, but only when nothing moves */
  function rest() {
    clearTimeout(settle); each('.is-settled', grid, function (c) { c.classList.remove('is-settled'); });
    if (open) settle = setTimeout(function () { if (els[open]) els[open].classList.add('is-settled'); }, 640);
  }
  function say(t) { status.textContent = t || ''; }

  /* ---------- the form ---------- */
  function show(id) {
    say('');
    if (open === id) return hide(true);
    closeQ(); drop();
    var a = byId(id), c = els[id];
    each('[data-addr-edit][aria-expanded="true"]', grid, function (b) { b.setAttribute('aria-expanded', 'false'); });
    each('.is-open', grid, function (x) { x.classList.remove('is-open'); });
    form.classList.remove('is-on'); c.appendChild(form); c.classList.add('is-open'); open = id;
    addBtn.classList.toggle('is-off', id === 'new'); addBtn.inert = id === 'new';
    var pf = document.querySelector('[data-me-profile]'), me = pf ? pf.elements : {};
    var v = a || { first: me.first ? me.first.value : D.first, last: me.last ? me.last.value : D.last, phone: me.phone ? me.phone.value : D.phone, country: 'SA' };
    F.first.value = v.first || ''; F.last.value = v.last || ''; F.phone.value = v.phone || '';
    F.country.value = v.country || 'SA'; if (!F.country.value) F.country.value = 'SA'; if (!F.country.value) F.country.selectedIndex = 0;
    kept = {}; now = F.country.value;
    country({ city: v.city, address2: v.address2, province: now === 'KW' && v.province && !/^KW-/.test(v.province) ? 'KW-' + v.province : v.province, zip: now === v.country ? v.zip : '' });
    F.address1.value = v.address1 || ''; F.is_default.checked = a ? !!a.is_default : !list.length;
    clear(); titleEl.textContent = a ? T.t_edit : T.t_add;
    if (a) c.querySelector('[data-addr-edit]').setAttribute('aria-expanded', 'true');
    form.inert = false; void form.offsetHeight; form.classList.add('is-on'); lay(); rest();
    focus(window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? titleEl : F.first);
    setTimeout(function () { if (open === id && titleEl.getBoundingClientRect().top > window.innerHeight - 200) form.scrollIntoView({ behavior: STILL ? 'auto' : 'smooth', block: 'start' }); }, 640);
  }
  function hide(back, to) {   /* to: the card that must be in view afterwards (a new address), else the one that was open */
    var c = els[open]; if (!c) return;
    var b = c.querySelector('[data-addr-edit]'); if (b) b.setAttribute('aria-expanded', 'false');
    drop(); open = ''; c.classList.remove('is-open'); form.classList.remove('is-on'); form.inert = true;
    addBtn.classList.remove('is-off'); addBtn.inert = false;
    /* the save button sits far below the card on a phone: bring the card back into view instead of leaving the customer at the footer */
    rest(); lay();
    var by = grid.getBoundingClientRect().top + parseFloat((to || c).style.top) - covered() - 16;   /* where the card will be when everything has moved */
    if (grid.clientWidth && !box.closest('.is-sliding') && by < 0) window.scrollBy({ top: by, behavior: STILL ? 'auto' : 'smooth' });
    if (back) focus(b || addBtn);
  }

  /* fields that depend on the country; what was typed for another country comes back when it is chosen again */
  var kept = {}, now = 'SA', provBox = box.querySelector('[data-addr-province]'), street = box.querySelector('[data-addr-street]');
  function country(v) {
    var c = F.country.value, sa = c === 'SA', p = (D.provinces || {})[c];
    now = c; drop();
    F.city.value = v.city || ''; F.address2.value = v.address2 || ''; zip = v.zip || '';
    box.querySelector('[data-addr-a2-label]').textContent = sa ? T.national : T.area;
    F.address2.placeholder = sa ? 'ABCD1234' : ''; F.address2.setAttribute('autocomplete', sa ? 'off' : 'address-line2');
    F.address2.setAttribute('autocapitalize', sa ? 'characters' : 'sentences'); F.address2.dir = sa ? 'ltr' : 'auto';
    F.province.innerHTML = '<option value="">' + esc(T.choose) + '</option>' + Object.keys(p || {}).map(function (k) { return '<option value="' + esc(k) + '">' + esc(p[k]) + '</option>'; }).join('');
    F.province.value = p && p[v.province] ? v.province : ''; provBox.hidden = !p; street.classList.toggle('od-addr__f--wide', !p);
    box.querySelector('[data-addr-province-label]').textContent = c === 'KW' ? T.governorate : T.emirate;
    say2('');
  }
  F.country.addEventListener('change', function () {
    kept[now] = { city: F.city.value, address2: F.address2.value, province: F.province.value, zip: zip };
    clear(); country(kept[F.country.value] || {});
  });

  /* national address: 4 letters + 4 numbers; spaces, hyphens, small letters and Arabic digits are put right */
  function code(x) {
    return String(x || '').replace(/[\u0660-\u0669]/g, function (d) { return d.charCodeAt(0) - 0x660; }).replace(/[\u06f0-\u06f9]/g, function (d) { return d.charCodeAt(0) - 0x6f0; }).replace(/[\s\-\u2010-\u2015_.\u200e\u200f]/g, '').toUpperCase();
  }
  function good(x) { return /^[A-Z]{4}[0-9]{4}$/.test(x); }
  F.address2.addEventListener('blur', function () { if (now === 'SA' && good(code(F.address2.value))) F.address2.value = code(F.address2.value); });
  function say2(t) { hint.textContent = t || (now === 'SA' ? T.nat_hint : ''); hint.classList.toggle('is-bad', !!t); }
  function clear() { errEl.textContent = ''; each('._input_1vioh_49.is-bad', form, function (x) { x.classList.remove('is-bad'); x.removeAttribute('aria-invalid'); }); say2(''); }
  function mark(n) { var f = F[n]; if (f) { f.classList.add('is-bad'); f.setAttribute('aria-invalid', 'true'); } }
  function label(n) { var l = F[n] && form.querySelector('label[for="' + F[n].id + '"]'); return l ? l.textContent : ''; }
  function why(d) {
    if (d.field === 'address2' && now === 'SA' && open && (d.error === 'required' || d.error === 'invalid')) return d.error === 'required' ? T.nat_req : T.nat_bad;
    if ((d.error === 'required' || d.error === 'invalid') && label(d.field)) return T[d.error].replace('%field%', label(d.field));
    return d.error === 'too_many' ? T.too_many : d.error === 'rate' ? T.rate : T.err;
  }
  function fault(d) {   /* one field, from the program or from the check below */
    if (d.field === 'zip') zip = '';   /* no field for it any more: do not let an old code block the next try */
    if (d.field) mark(d.field);
    if (d.field === 'address2' && now === 'SA') say2(why(d)); else errEl.textContent = why(d);
    if (d.field && F[d.field]) F[d.field].focus();
  }
  function check() {
    clear();
    var need = ['first', 'last', 'phone', 'city', 'address2'].concat(provBox.hidden ? [] : 'province', 'address1'), miss = need.filter(function (n) { return !F[n].value.trim(); });
    var ph = F.phone.value.replace(/[^\d\u0660-\u0669\u06f0-\u06f9+]/g, '').replace(/^[0\u0660\u06f0]{2}/, '+'), wrong = now === 'SA' && F.address2.value.trim() && !good(code(F.address2.value));
    if (miss.length) {
      miss.forEach(mark);
      if (now === 'SA' && miss.indexOf('address2') > -1) say2(T.nat_req);
      if (wrong) { mark('address2'); say2(T.nat_bad); }
      if (miss.length > 1 || miss[0] !== 'address2' || now !== 'SA') errEl.textContent = T.marked;
      F[miss[0]].focus(); return false;
    }
    if (!/^\+?[^+]{7,15}$/.test(ph)) { fault({ error: 'invalid', field: 'phone' }); return false; }
    if (wrong) { fault({ error: 'invalid', field: 'address2' }); return false; }
    return true;
  }
  form.addEventListener('input', function (e) {
    var f = e.target; if (!f.classList.contains('is-bad')) return;
    f.classList.remove('is-bad'); f.removeAttribute('aria-invalid'); if (f === F.address2) say2('');
    if (!form.querySelector('._input_1vioh_49.is-bad')) errEl.textContent = '';
  });

  /* ring in the pressed button, the button keeps its size; the answer always gives the button back */
  function wait(b, path, data, done) {
    busy = true;
    var h = b.innerHTML, name = b.getAttribute('aria-label');
    b.style.width = b.offsetWidth + 'px'; b.innerHTML = RING; b.setAttribute('data-busy', ''); b.setAttribute('aria-label', T.saving); b.setAttribute('aria-disabled', 'true');
    api(path, data).then(function (d) {
      busy = false; b.innerHTML = h; b.style.width = ''; b.removeAttribute('data-busy'); b.removeAttribute('aria-disabled');
      if (name) b.setAttribute('aria-label', name); else b.removeAttribute('aria-label');
      done(d && d.ok && Array.isArray(d.addresses) ? d : null, d || {});
    });
  }
  /* the program's list, kept in the order the customer already sees; new ones at the end. Answers the new ids */
  function take(d) {
    var fresh = {}; d.addresses.forEach(function (a) { fresh[a.id] = a; });
    var had = list; list = had.filter(function (a) { return fresh[a.id]; }).map(function (a) { var n = fresh[a.id]; delete fresh[a.id]; return n; });
    var news = d.addresses.filter(function (a) { return fresh[a.id]; }); list = list.concat(news);
    had.forEach(function (a) {
      if (byId(a.id)) return;
      var c = els[a.id]; if (open === String(a.id)) hide(); delete els[a.id]; delete html[a.id];
      c.classList.add('is-gone'); c.inert = true;
      setTimeout(function () { if (form.parentNode === c) add.appendChild(form); c.remove(); }, 600);
    });
    return news.map(function (a) { return a.id; });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!dropEl.hidden && document.activeElement === F.city) return drop();   /* "Go" of a phone keyboard: the same as Enter */
    if (busy || !open || !check()) return; drop();
    var a = byId(open);
    if (now === 'SA') F.address2.value = code(F.address2.value);
    wait(form.querySelector('[data-addr-save]'), '/address', { id: a ? a.id : undefined, first: F.first.value, last: F.last.value, phone: F.phone.value, country: now, province: F.province.value, city: F.city.value,
      address1: F.address1.value, address2: F.address2.value, zip: zip, is_default: F.is_default.checked }, function (d, bad) {
      if (!d) return fault(bad);
      var news = take(d); paint();
      if (news.length) grid.classList.add('is-still');
      news.forEach(function (id) {   /* a new card appears on the place of "Add a new address", which moves on */
        var n = els[id], k = add.style; n.style[SIDE] = k[SIDE]; n.style.top = k.top; n.style.width = k.width; n.style.height = H + 'px'; n.style.opacity = 0;
      });
      if (news.length) { void grid.offsetHeight; grid.classList.remove('is-still'); news.forEach(function (id) { els[id].style.opacity = ''; }); }
      var c = els[a ? a.id : news[0]]; hide(false, c); say(T.saved); focus(c ? c.querySelector('[data-addr-edit]') : addBtn);
    });
  });

  /* ---------- delete, default ---------- */
  function closeQ(back) {
    each('.od-addr__q.is-on', grid, function (q) {
      var c = q.closest('.od-addr__card'), a = byId(c.getAttribute('data-addr')), p = q.querySelector('[data-addr-q]');
      q.classList.remove('is-on'); q.inert = true; c.querySelector('[data-addr-front]').inert = false;
      setTimeout(function () { if (a && !q.classList.contains('is-on')) { p.classList.remove('is-bad'); p.textContent = a.address1; } }, 350);
      if (back) focus(c.querySelector('[data-addr-del]'));
    });
  }
  grid.addEventListener('click', function (e) {
    var b = e.target.closest('button'), c = b && b.closest('.od-addr__card'); if (!c || busy) return;
    var id = c.getAttribute('data-addr'), q = c.querySelector('.od-addr__q');
    if (b.hasAttribute('data-addr-edit') || b.hasAttribute('data-addr-add')) return show(id);
    if (b.hasAttribute('data-addr-cancel')) return hide(true);
    if (b.hasAttribute('data-addr-del')) {
      if (open) hide(); closeQ(); say('');
      q.classList.add('is-on'); q.inert = false; focus(q.querySelector('[data-addr-keep]')); c.querySelector('[data-addr-front]').inert = true; return;
    }
    if (b.hasAttribute('data-addr-keep')) return closeQ(true);
    if (b.hasAttribute('data-addr-yes')) return wait(b, '/address-delete', { id: id }, function (d, bad) {
      if (!d) { var p = q.querySelector('[data-addr-q]'); p.classList.add('is-bad'); p.textContent = why(bad); return; }
      var i = list.indexOf(byId(id)); take(d); paint(); lay(); say(T.deleted);
      focus(list.length ? els[(list[i] || list[i - 1] || list[0]).id].querySelector('[data-addr-edit]') : addBtn);
    });
    if (b.hasAttribute('data-addr-use')) { say(''); return wait(b, '/address-default', { id: id }, function (d, bad) {
      if (d) { take(d); paint(); lay(); if (open && byId(open)) F.is_default.checked = !!byId(open).is_default; return say(T.changed); }
      var ft = c.querySelector('.od-addr__foot'); ft.innerHTML = '<span class="od-addr__oops" role="alert">' + esc(why(bad)) + '</span>'; ft.classList.add('is-in'); focus(c.querySelector('[data-addr-edit]'));
      setTimeout(function () { var a = byId(id); if (a && ft.isConnected && ft.querySelector('.od-addr__oops')) ft.innerHTML = foot(a); }, 6000);
    }); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || busy || e.defaultPrevented || !grid.clientWidth) return;
    var inside = box.contains(e.target); if (!inside && e.target !== document.body && e.target !== document.documentElement) return;
    if (grid.querySelector('.od-addr__q.is-on')) closeQ(true); else if (open && inside) hide(true);
  });

  /* ---------- city suggestions (own list; a city that is not in it is taken as typed) ---------- */
  var DATA = {}, dropEl = box.querySelector('[data-addr-drop]'), ul = dropEl.querySelector('ul'), found = box.querySelector('[data-addr-found]'), hits = [], at = -1;
  var MAIN = { SA: 33, AE: 9, BH: 11, KW: 15, OM: 12, QA: 9 }, STEP = 1e6;   /* the first rows of each list are the main cities */
  function fold(s) {
    return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u0640]/g, '').replace(/[\u0671\u0672]/g, '\u0627').replace(/\u0649/g, '\u064a').replace(/\u0629/g, '\u0647')
      .replace(/[-_/,.()]/g, ' ').replace(/[^a-z0-9\u0621-\u064a ]/g, '').replace(/ +/g, ' ').trim();
  }
  function tight(s) { return s.replace(/ /g, ''); }
  /* the same key the list was made with: no "al" or its Arabic form in front, no spaces */
  function key(f) { return tight(/[\u0621-\u064a]/.test(f) ? f.replace(/^\u0627\u0644(?=.)/, '') : f.replace(/^(al|ad|ar|as|ash|at|az|an|adh|ath) (?=[a-z0-9]{2})/, '')); }
  function load(c) {
    if (DATA[c] || !D.cities[c]) return DATA[c] || Promise.resolve([]);
    return (DATA[c] = fetch(D.cities[c]).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (rows) {
      var twice = {}; rows.forEach(function (r) { twice[r[0]] = (twice[r[0]] || 0) + 1; if (r[1] && r[1] !== r[0]) twice[r[1]] = (twice[r[1]] || 0) + 1; });
      return rows.map(function (r) {
        var e = fold(r[0]), a = fold(r[1]), n = AR && r[1] ? r[1] : r[0];
        return { en: r[0], ar: r[1], name: n, twin: twice[n] > 1, reg: r[3] || '', flat: [tight(e), tight(a)].filter(Boolean), keys: [key(e), key(a)].filter(Boolean), words: (e + ' ' + a).split(' ').map(key), alt: r[2] ? r[2].split(' ') : [] };
      });
    }).catch(function () { delete DATA[c]; return []; }));
  }
  function near(a, b, max) {   /* spelling distance, two swapped letters count once */
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var p0, p = [], i, j; for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      var r = [i], low = i;
      for (j = 1; j <= b.length; j++) {
        r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p0 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p0[j - 2] + 1);
        low = Math.min(low, r[j]);
      }
      if (low > max) return max + 1; p0 = p; p = r;
    }
    return p[b.length];
  }
  function starts(l, q) { return l.some(function (x) { return x.indexOf(q) === 0; }); }
  function search(rows, text, c) {
    var f = fold(text), q = key(f), flat = tight(f), main = MAIN[c] || 0, out = [];
    if (!q) return rows.slice(0, 6);
    rows.forEach(function (r, i) {
      var s = r.keys.indexOf(q) > -1 || r.flat.indexOf(flat) > -1 ? 0 : r.alt.indexOf(q) > -1 ? 1 : starts(r.keys, q) || starts(r.flat, flat) ? 2 : q.length > 1 && starts(r.words, q) ? 3 : q.length > 2 && starts(r.alt, q) ? 3 : q.length > 2 && r.keys.some(function (x) { return x.indexOf(q) > -1; }) ? 5 : -1;
      if (s >= 0) out.push([(i < main && s ? s - 1.5 : s) * STEP + i, r]);
    });
    if (!out.length && q.length > 3) {
      var max = q.length > 6 ? 2 : 1;
      rows.forEach(function (r, i) {
        var d = 9; r.keys.concat(r.alt).forEach(function (x) { d = Math.min(d, near(q, x, max), x.length > q.length ? near(q, x.slice(0, q.length), max) + .5 : 9); });
        if (d <= max) out.push([(d - (i < main ? .6 : 0)) * STEP + i, r]);
      });
    }
    return out.sort(function (a, b) { return a[0] - b[0]; }).slice(0, 6).map(function (x) { return x[1]; });
  }
  function drop(rows) {
    hits = rows || []; at = -1; dropEl.hidden = !hits.length;
    F.city.setAttribute('aria-expanded', String(!!hits.length)); F.city.removeAttribute('aria-activedescendant');
    var p = (D.provinces || {})[now] || {};
    ul.innerHTML = hits.map(function (r, i) {
      var side = r.twin && p[r.reg] ? p[r.reg] : AR ? r.en : r.ar;   /* a name that exists twice shows its emirate */
      return '<li id="od-ad-c' + i + '" role="option" aria-selected="false">' + bdi(r.name) + (side && side !== r.name ? '<small>' + bdi(side) + '</small>' : '') + '</li>';
    }).join('');
    found.textContent = rows ? T.found.replace('%n%', hits.length) : '';
    clearTimeout(again); reveal(); if (hits.length) again = setTimeout(reveal, 450);   /* once more when the first movement is over */
  }
  var again = 0;
  /* the list opens under the field: bring both into the part of the screen that is free (under the header, above the phone's
     keyboard); on a very low screen the list gets shorter and scrolls by itself */
  function covered() {   /* height of what stays on top of the screen: header, back button of the phone */
    var top = 0;
    each('[data-header], [data-acct-back]', document, function (x) {
      var s = getComputedStyle(x); if (x.offsetHeight && (s.position === 'sticky' || s.position === 'fixed')) top = Math.max(top, (parseFloat(s.top) || 0) + x.offsetHeight);
    });
    return top;
  }
  function reveal() {
    if (dropEl.hidden || !dropEl.offsetHeight) return;
    var v = window.visualViewport, top = v ? v.offsetTop : 0, end = v ? v.offsetTop + v.height : window.innerHeight;
    top = Math.max(top, covered());
    var f = F.city.parentNode.getBoundingClientRect(), room = end - top - 16;
    ul.style.maxHeight = ''; ul.style.maxHeight = Math.max(100, room - (dropEl.getBoundingClientRect().bottom - f.top - ul.offsetHeight)) + 'px';
    var by = Math.min(dropEl.getBoundingClientRect().bottom + 8 - end, f.top - top - 8);
    if (by > 1) window.scrollBy({ top: by, behavior: STILL ? 'auto' : 'smooth' });
  }
  if (window.visualViewport) { var seen = window.visualViewport.height; window.visualViewport.addEventListener('resize', function () {   /* the keyboard came up; not the small change of the address bar */
    var n = window.visualViewport.height; if (n < seen - 80) reveal(); if (Math.abs(n - seen) > 80) seen = n;
  }); }
  function move(n) {
    at = (n + hits.length) % hits.length;
    Array.prototype.forEach.call(ul.children, function (li, i) { li.setAttribute('aria-selected', String(i === at)); });
    F.city.setAttribute('aria-activedescendant', 'od-ad-c' + at);
    var li = ul.children[at]; if (li.offsetTop < ul.scrollTop) ul.scrollTop = li.offsetTop; else if (li.offsetTop + li.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = li.offsetTop + li.offsetHeight - ul.clientHeight;
  }
  /* the emirate / governorate of the city is only a suggestion, the customer can change it */
  function region(r) { if (r && r.reg && !provBox.hidden && (D.provinces[now] || {})[r.reg]) { F.province.value = r.reg; F.province.dispatchEvent(new Event('input', { bubbles: true })); } }
  function pick(i) { var r = hits[i]; if (!r) return; F.city.value = r.name; drop(); F.city.dispatchEvent(new CustomEvent('input', { bubbles: true, detail: 'picked' })); region(r); }
  function suggest() {
    var c = now, v = F.city.value;
    load(c).then(function (rows) { if (c === now && v === F.city.value && open && !busy && document.activeElement === F.city) drop(search(rows, v, c)); });
  }
  F.city.addEventListener('focus', function () { load(now); if (!F.city.value.trim()) suggest(); });
  F.city.addEventListener('input', function (e) { if (e.detail !== 'picked') suggest(); });
  F.city.addEventListener('click', function () { if (dropEl.hidden && !F.city.value.trim()) suggest(); });
  F.city.addEventListener('blur', function () {
    drop();
    /* typed in full without choosing: the emirate / governorate follows when the name fits one only */
    if (provBox.hidden || F.province.value || !F.city.value.trim()) return;
    var c = now, q = key(fold(F.city.value));
    load(c).then(function (rows) {
      var m = rows.filter(function (r) { return r.reg && r.keys.indexOf(q) > -1; });
      if (c === now && !F.province.value && m.length && m.every(function (r) { return r.reg === m[0].reg; })) region(m[0]);
    });
  });
  F.city.addEventListener('keydown', function (e) {
    if (e.isComposing) return;
    if (dropEl.hidden) { if (e.key === 'ArrowDown') { e.preventDefault(); suggest(); } return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); move(at + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(at < 0 ? hits.length - 1 : at - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (at > -1) pick(at); else drop(); }   /* nothing chosen: keep what was typed, the next Enter saves */
    else if (e.key === 'Escape') { e.preventDefault(); drop(); }
  });
  dropEl.addEventListener('mousedown', function (e) { e.preventDefault(); });
  ul.addEventListener('click', function (e) { var li = e.target.closest('li'); if (li) pick(Array.prototype.indexOf.call(ul.children, li)); });

  /* ---------- start ---------- */
  var add = els['new'] = document.createElement('div');
  add.className = 'od-addr__card is-new'; add.setAttribute('data-addr', 'new');
  add.innerHTML = '<button type="button" class="od-addr__add" data-addr-add><small hidden>' + esc(T.none) + '</small><span><span aria-hidden="true">+</span> ' + esc(T.add) + '</span></button>';
  var addBtn = add.firstChild;
  list = (D.list || []).slice().sort(function (a, b) { return (b.is_default ? 1 : 0) - (a.is_default ? 1 : 0); });
  grid.textContent = ''; grid.appendChild(add); grid.classList.add('is-on', 'is-still'); paint(); add.appendChild(form); lay(true);
  /* the tab is hidden at first; width, fonts and the height of the form can change later */
  if (window.ResizeObserver) {
    new ResizeObserver(function () { var W = grid.clientWidth, was = lastW; lastW = W; if (W && W !== was) lay(true);   /* 0 while the tab or the phone page is hidden: on coming back everything is measured again */ }).observe(grid);
    new ResizeObserver(function () { if (open && grid.clientWidth && form.offsetHeight !== lastF) { rest(); lay(); } }).observe(form);
  } else window.addEventListener('resize', function () { lay(true); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lay(true); });
})();
