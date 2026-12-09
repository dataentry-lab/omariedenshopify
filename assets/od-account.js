/* od-account.js - My Account page (sections/main-account.liquid)
   Tabs: [data-acct-tab="orders|wishlists|profile|address"] (desktop column + mobile bar) show the matching
   [data-acct-panel], update the title and the URL hash (pushState, back/forward + hashchange handled).
   Order drawers open through theme.js (data-open-modal="order-<id>").
   Returns tab: GET /apps/returns/account (Cloudflare program omarieden-returns through the Shopify App Proxy),
   cancel a request: POST /apps/returns/cancel-request. Cancel an order: form inside the drawer, POST /apps/returns/cancel.
   Profile + addresses: edited in place, POST /apps/returns/profile | /address | /address-delete | /address-default.
   Load More: fetches the paginate next page, appends its order cards + drawers, moves the link on. */
(function () {
  'use strict';
  var root = document.querySelector('[data-account]');
  if (!root) return;

  var TABS = ['orders', 'returns', 'wishlists', 'profile', 'address'];
  var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-acct-tab]'));
  var panels = Array.prototype.slice.call(root.querySelectorAll('[data-acct-panel]'));
  var title = root.querySelector('[data-acct-title]');
  var current = '';

  function fromHash() {
    var h = (window.location.hash || '').replace(/^#/, '').toLowerCase();
    return TABS.indexOf(h) > -1 ? h : 'orders';
  }

  function show(name, push) {
    if (TABS.indexOf(name) === -1) name = 'orders';
    panels.forEach(function (p) { p.hidden = p.getAttribute('data-acct-panel') !== name; });
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-acct-tab') === name;
      var desktop = t.classList.contains('_tab__link_dllx9_30');
      t.classList.toggle('_active_dllx9_71', on && desktop);
      t.classList.toggle('_active_16lzy_77', on && !desktop);
      if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
      if (on && title) title.textContent = t.getAttribute('data-acct-label') || t.textContent.trim();
    });
    root.setAttribute('data-acct-current', name);
    if (push && name !== current) {
      try { window.history.pushState({ acct: name }, '', '#' + name); } catch (e) { window.location.hash = name; }
    }
    current = name;
    if (name === 'returns') loadRx(false);
  }

  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-acct-tab]');
    if (!t || !root.contains(t)) return;
    e.preventDefault();
    show(t.getAttribute('data-acct-tab'), true);
    // mobile: bring the panel title into view when switching from the bottom bar
    if (window.innerWidth <= 768 && title && !t.classList.contains('_tab__link_dllx9_30')) {
      var top = title.getBoundingClientRect().top + window.pageYOffset - 140;
      if (window.pageYOffset > top) window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  });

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
  function rxCard(r) {
    var steps = (T.steps || []).map(function (s, i) { return '<div class="' + (!r.stopped && i < r.step ? 'is-done' : '') + '">' + esc(s) + '</div>'; }).join('');
    var st = r.status === 'OPEN' && r.step === 3 ? T.st.PICKUP : (T.st[r.status] || r.status);
    var pieces = (r.pieces || []).map(function (p) {
      return '<div class="od-acct-rx__piece">' + (p.image ? '<img alt="" loading="lazy" src="' + esc(p.image) + (p.image.indexOf('?') > -1 ? '&' : '?') + 'width=120">' : '<span class="od-acct-rx__noimg"></span>') +
        '<p>' + esc(p.name) + (p.qty > 1 ? ' &times;' + p.qty : '') + (p.get ? '<br><small>' + esc(T.rx_for) + ' ' + esc(p.get) + '</small>' : '') + '</p></div>';
    }).join('');
    return '<div class="od-acct-rx__card' + (r.stopped ? ' is-stopped' : '') + '" data-rx="' + esc(r.id) + '" data-order="' + esc(r.order_id) + '">' +
      '<div class="od-acct-rx__top"><h4>' + esc(r.exchange ? T.rx_exchange : T.rx_return) + ' <span dir="ltr">' + esc(r.name) + '</span></h4><span class="od-acct-rx__pill' + (r.status === 'CLOSED' ? ' is-ok' : '') + '">' + esc(st) + '</span></div>' +
      pieces + (r.refunded > 0 ? '<p class="od-acct-rx__money">' + esc(T.rx_refunded) + ': <span dir="ltr">SAR ' + Number(r.refunded).toFixed(2) + '</span></p>' : '') +
      (r.stopped ? '' : '<div class="od-acct-rx__steps">' + steps + '</div>') +
      (r.cancelable ? '<button type="button" class="_btn_lnddl_30 od-acct-rx__cancel" data-rx-cancel>' + esc(T.rx_cancel) + '</button><p class="od-acct-cancel__err" data-rx-err hidden></p>' : '') + '</div>';
  }
  function loadRx(force) {
    var list = root.querySelector('[data-acct-rx-list]');
    if (!list || (rxState && !force)) return;
    rxState = 'loading';
    api('/account').then(function (d) {
      if (!d || !d.ok) { list.innerHTML = '<p class="od-acct-rx__msg">' + esc(T.rx_error) + '</p>'; rxState = ''; return; }
      rxState = 'done';
      list.innerHTML = d.requests.length ? d.requests.map(rxCard).join('') : '<p class="od-acct-rx__msg">' + esc(T.rx_empty) + '</p>';
    }).catch(function () { list.innerHTML = '<p class="od-acct-rx__msg">' + esc(T.rx_error) + '</p>'; rxState = ''; });
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-rx-cancel]');
    if (!b || !root.contains(b)) return;
    var card = b.closest('[data-rx]'), err = card.querySelector('[data-rx-err]');
    if (b.disabled) return;
    if (!b.hasAttribute('data-armed')) { b.setAttribute('data-armed', ''); b.textContent = T.rx_cancel_sure; return; }
    b.disabled = true; b.textContent = T.busy;
    api('/cancel-request', { order: card.getAttribute('data-order'), ret: card.getAttribute('data-rx'), locale: T.locale }).then(function (d) {
      if (d && d.ok) { loadRx(true); return; }
      b.disabled = false; b.removeAttribute('data-armed'); b.textContent = T.rx_cancel;
      err.textContent = d && d.error === 'too_late' ? T.rx_too_late : (d && d.error === 'rate' ? T.err_rate : T.err); err.hidden = false;
    }).catch(function () { b.disabled = false; b.removeAttribute('data-armed'); b.textContent = T.rx_cancel; err.textContent = T.err; err.hidden = false; });
  });

  /* ---------- Cancel order (form inside the order drawer) ---------- */
  function cancelBox(id) { return root.querySelector('[data-acct-cancel="' + id + '"]'); }
  function showCancel(box, on) {
    if (!box) return;
    var wrap = box.closest('.od-acct-drawer__container');
    box.hidden = !on;
    var rest = wrap.querySelector('[data-acct-drawer-rest]'); if (rest) rest.hidden = on;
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
      var label = t.textContent; t.disabled = true; t.textContent = T.busy;
      api('/cancel', { order: id, reason: reason, locale: T.locale }).then(function (d) {
        if (d && d.ok) {
          bx2.setAttribute('data-done', '');
          bx2.querySelector('[data-acct-cancel-form]').hidden = true;
          bx2.querySelector('[data-acct-cancel-done]').hidden = false;
          var card = root.querySelector('[data-acct-order="' + id + '"]');
          if (card) {
            var c = card.querySelector('[data-acct-cancel-open]'); if (c) c.remove();
            var s1 = card.querySelector('[data-acct-status]'); if (s1) s1.textContent = T.cancelled;
          }
          var s2 = bx2.closest('.od-acct-drawer__container').querySelector('[data-acct-drawer-rest] [data-acct-status]'); if (s2) s2.textContent = T.cancelled;
          return;
        }
        t.disabled = false; t.textContent = label;
        eS.textContent = d && (d.error === 'packed' || d.error === 'already_cancelled') ? T.err_packed : (d && d.error === 'rate' ? T.err_rate : T.err); eS.hidden = false;
      }).catch(function () { t.disabled = false; t.textContent = label; eS.textContent = T.err; eS.hidden = false; });
    }
  });
  document.addEventListener('change', function (e) { if (e.target.matches && e.target.matches('[data-acct-cancel-tick]')) { var b = e.target.closest('[data-acct-cancel]'); b.querySelector('[data-acct-err="tick"]').hidden = true; } });

  /* ---------- Profile and addresses: edit in place ----------
     POST /apps/returns/profile | /address | /address-delete | /address-default. The program takes the customer
     from Shopify's signed request, checks every address id against that customer's own list and answers with
     the fresh profile + addresses, which is what gets drawn. */
  function meErr(d) {
    if (!d || !d.error) return T.me_err;
    var f = (T.me_fields || {})[d.field] || '';
    if (d.error === 'required' && f) return T.me_err_required.replace('%field%', f);
    if (d.error === 'invalid' && f) return T.me_err_invalid.replace('%field%', f);
    if (d.error === 'phone_taken') return T.me_err_phone_taken;
    if (d.error === 'too_many') return T.me_err_too_many;
    if (d.error === 'rate') return T.me_err_rate;
    return T.me_err;
  }
  function meMsg(el, text, bad) {
    if (!el) return;
    el.textContent = text || ''; el.hidden = !text; el.classList.toggle('is-bad', !!bad);
  }
  function meMark(form, field) {
    Array.prototype.forEach.call(form.querySelectorAll('.is-bad-field'), function (x) { x.classList.remove('is-bad-field'); });
    var f = field && form.querySelector('[name="' + field + '"]');
    if (f) { f.classList.add('is-bad-field'); try { f.focus(); } catch (e) {} }
  }
  function meBusy(form, on) {
    var b = form.querySelector('[data-me-save]');
    if (b) { b.disabled = on; b.textContent = on ? T.me_saving : T.me_save; }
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

  var adBox = root.querySelector('[data-me-addresses]');
  if (adBox) (function () {
    var list = adBox.querySelector('[data-addr-list]'), form = adBox.querySelector('[data-addr-form]'), addBtn = adBox.querySelector('[data-addr-add]');
    var note = adBox.querySelector('[data-addr-msg]'), emirate = form.querySelector('[data-addr-emirate]');
    var addrs = [];
    try { addrs = JSON.parse(adBox.querySelector('[data-me-json]').textContent).addresses || []; } catch (e) { addrs = []; }
    addrs.sort(function (a, b) { return (b.is_default ? 1 : 0) - (a.is_default ? 1 : 0); });

    function card(a) {
      var line2 = [a.city, a.country_name].filter(Boolean).join(', ');
      return '<div class="_addressCard_mwe20_72' + (a.is_default ? ' od-acct__addr--default' : '') + '" data-addr="' + esc(a.id) + '">' +
        '<div class="_addressCard__left_mwe20_155"><h4>' + esc((a.first + ' ' + a.last).trim()) + '</h4>' +
        (a.phone ? '<p style="margin-bottom: 0px;" dir="ltr">' + esc(a.phone) + '</p>' : '') +
        '<p style="margin-bottom: 0px;">' + esc(a.address1) + (a.address2 ? ', ' + esc(a.address2) : '') + '</p><p>' + esc(line2) + '</p></div>' +
        '<div class="_addressCard__right_mwe20_187"><button type="button" class="_bbtn_lnddl_75 _addressBtn_mwe20_193" data-addr-edit>' + esc(T.edit) + '</button>' +
        '<button type="button" class="_bbtn_lnddl_75 _addressBtn_mwe20_193" data-addr-del>' + esc(T['delete']) + '</button></div>' +
        '<div class="_radioBtn_mwe20_61"><button type="button" class="_colorButton_a8uha_30 _selectedAddress_mwe20_131 od-acct__radio od-acct__radio--btn' + (a.is_default ? ' is-default' : '') + '" data-addr-default' +
        ' aria-pressed="' + (a.is_default ? 'true' : 'false') + '" title="' + esc(a.is_default ? T.default_address : T.me_set_default) + '" aria-label="' + esc(a.is_default ? T.default_address : T.me_set_default) + '">' +
        '<div class="_selected_a8uha_45"><span class="_circle_a8uha_38"></span></div></button></div></div>';
    }
    function draw() {
      list.innerHTML = addrs.length ? addrs.map(card).join('') : '<div class="od-acct__addr-empty"><p>' + esc(T.no_address) + '</p></div>';
    }
    function take(d) { if (d && Array.isArray(d.addresses)) { addrs = d.addresses; draw(); } }
    function byId(id) { for (var i = 0; i < addrs.length; i++) if (String(addrs[i].id) === String(id)) return addrs[i]; return null; }
    function syncEmirate() { var ae = form.elements.country.value === 'AE'; emirate.hidden = !ae; if (!ae) form.elements.province.value = ''; }
    function openForm(a) {
      var f = form.elements, names = ['first', 'last', 'phone', 'city', 'address1', 'address2', 'zip'];
      names.forEach(function (n) { f[n].value = a ? (a[n] || '') : ''; });
      f.id.value = a ? a.id : '';
      if (!a && pf) { f.first.value = pf.elements.first.value; f.last.value = pf.elements.last.value; f.phone.value = pf.elements.phone.value; }
      var c = a && a.country ? a.country : 'SA';
      f.country.value = c; if (f.country.value !== c) f.country.selectedIndex = 0;
      syncEmirate(); f.province.value = a ? (a.province || '') : '';
      f.is_default.checked = a ? !!a.is_default : addrs.length === 0;
      form.querySelector('[data-addr-form-title]').textContent = a ? T.me_edit_title : T.me_add_title;
      meMsg(form.querySelector('[data-me-msg]'), ''); meMark(form, ''); meMsg(note, '');
      form.hidden = false; addBtn.hidden = true; list.hidden = true;
      try { f.first.focus(); } catch (e) {}
    }
    function closeForm() { form.hidden = true; addBtn.hidden = false; list.hidden = false; }

    draw();
    addBtn.addEventListener('click', function () { openForm(null); });
    form.elements.country.addEventListener('change', syncEmirate);
    form.querySelector('[data-addr-cancel]').addEventListener('click', closeForm);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = form.elements;
      meSend(form, '/address', { id: f.id.value || undefined, first: f.first.value, last: f.last.value, phone: f.phone.value, country: f.country.value, province: f.province.value,
        city: f.city.value, address1: f.address1.value, address2: f.address2.value, zip: f.zip.value, is_default: f.is_default.checked }, function (d) {
        take(d); closeForm(); meMsg(note, T.me_saved, false);
      });
    });
    list.addEventListener('click', function (e) {
      var c = e.target.closest('[data-addr]'); if (!c) return;
      var id = c.getAttribute('data-addr'), b;
      if (e.target.closest('[data-addr-edit]')) { var a = byId(id); if (a) openForm(a); return; }
      if ((b = e.target.closest('[data-addr-del]'))) {
        if (!b.classList.contains('is-sure')) { b.classList.add('is-sure'); b.textContent = T.me_delete_sure; setTimeout(function () { if (b.isConnected) { b.classList.remove('is-sure'); b.textContent = T['delete']; } }, 4000); return; }
        b.disabled = true; meMsg(note, '');
        api('/address-delete', { id: id }).then(function (d) {
          if (d && d.ok) { take(d); meMsg(note, T.me_deleted, false); } else { b.disabled = false; meMsg(note, meErr(d), true); }
        }).catch(function () { b.disabled = false; meMsg(note, T.me_err, true); });
        return;
      }
      if ((b = e.target.closest('[data-addr-default]'))) {
        if (b.classList.contains('is-default') || b.disabled) return;
        b.disabled = true; meMsg(note, '');
        api('/address-default', { id: id }).then(function (d) {
          if (d && d.ok) { take(d); meMsg(note, T.me_saved, false); } else { b.disabled = false; meMsg(note, meErr(d), true); }
        }).catch(function () { b.disabled = false; meMsg(note, T.me_err, true); });
      }
    });
  })();

  window.addEventListener('popstate', function () { show(fromHash(), false); });
  window.addEventListener('hashchange', function () { var h = fromHash(); if (h !== current) show(h, false); });
  show(fromHash(), false);

  /* ---------- Load More (paginate next page) ---------- */
  root.addEventListener('click', function (e) {
    var a = e.target.closest('[data-acct-more]');
    if (!a || !root.contains(a)) return;
    e.preventDefault();
    if (a.classList.contains('is-loading')) return;
    var href = a.getAttribute('href') || '';
    var url = href.split('#')[0];
    if (!url) return;
    a.classList.add('is-loading');
    a.setAttribute('aria-busy', 'true');
    fetch(url, { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var list = root.querySelector('[data-acct-orders]');
        var drawers = root.querySelector('[data-acct-drawers]');
        var cards = doc.querySelectorAll('[data-acct-orders] > [data-acct-order]');
        var newDrawers = doc.querySelectorAll('[data-acct-drawers] > *');
        Array.prototype.forEach.call(cards, function (c) {
          if (root.querySelector('[data-acct-order="' + c.getAttribute('data-acct-order') + '"]')) return;
          list.insertBefore(document.adoptNode(c), a);
        });
        Array.prototype.forEach.call(newDrawers, function (d) {
          var name = d.getAttribute('data-modal') || d.getAttribute('data-modal-backdrop');
          if (name && root.querySelector('[data-modal="' + name + '"]') && d.hasAttribute('data-modal')) return;
          if (name && root.querySelector('[data-modal-backdrop="' + name + '"]') && d.hasAttribute('data-modal-backdrop')) return;
          drawers.appendChild(document.adoptNode(d));
        });
        var next = doc.querySelector('[data-acct-more]');
        if (next && next.getAttribute('href') && next.getAttribute('href').split('#')[0] !== url) {
          a.setAttribute('href', next.getAttribute('href'));
        } else {
          a.remove();
        }
      })
      .catch(function () { window.location.href = href; })
      .then(function () { a.classList.remove('is-loading'); a.removeAttribute('aria-busy'); });
  });
})();
