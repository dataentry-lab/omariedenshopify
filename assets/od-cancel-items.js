/* od-cancel-items.js - My Account: cancel single pieces of an order (28 Dec 2026)
   The program (omarieden-returns, /apps/returns/track?all=1) says per order what the customer can do now:
   cancel = not packed, or packed and still with us; requested = the team is on it; none = out for delivery; return = delivered.
   Orders it says nothing about keep the buttons of the page (feature off, or an older order).
   Pieces, quantities and prices come from /cancel-options, the request goes to /cancel-items. The program checks every rule again.
   Loaded before od-account.js, which calls OD.ciPaint with the answer and reloads it on the event od:acct:reload.
   Also the thin ring for the account buttons: OD.ringBtn(button, on), OD.ringLink(link, clickEvent). */
(function () {
  'use strict';
  var OD = window.OD = window.OD || {}, REASONS = ['mistake', 'price', 'size_colour', 'slow', 'changed_mind', 'other'];
  var root = null, T = {}, AR = false, SAR = '';

  /* ---------- thin ring in the place of the text (.od-ring: theme-shopify.css). The button keeps its size, the text stays for screen readers ---------- */
  OD.ringBtn = function (b, on) {
    var r = b.querySelector('.od-ring'); if (!!r === !!on) return;
    if (on) {
      r = document.createElement('span'); r.className = 'od-ring'; r.setAttribute('aria-hidden', 'true'); r.style.color = window.getComputedStyle(b).color;
      b.classList.add('od-ringing'); b.setAttribute('aria-busy', 'true'); b.appendChild(r);
    } else { r.remove(); b.classList.remove('od-ringing'); b.removeAttribute('aria-busy'); }
  };
  /* a link that opens another page: ring until the page changes; a second tap does nothing */
  OD.ringLink = function (a, e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
    if (a.querySelector('.od-ring')) { e.preventDefault(); return; }
    OD.ringBtn(a, true); setTimeout(function () { OD.ringBtn(a, false); }, 15000);
  };
  window.addEventListener('pageshow', function (e) { if (e.persisted) Array.prototype.forEach.call(document.querySelectorAll('a.od-ringing'), function (a) { OD.ringBtn(a, false); }); });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function init(r) {
    if (root) return true;
    var t = r.querySelector('[data-ci-t]'); if (!t) return false;
    try { T = JSON.parse(t.textContent); } catch (e) { return false; }
    root = r; AR = /^ar/.test(T.locale || ''); var s = r.querySelector('[data-ci-sar]'); SAR = s ? s.innerHTML.trim() : OD.SAR || 'SAR '; bind(); return true;
  }
  /* 1 piece, 2 pieces ... Arabic has its own forms; alone = as a word of its own (قطعتان), otherwise after "cancel" (قطعتين) */
  function pcs(n, alone) { return (n === 1 ? T.p1 : n === 2 ? (alone ? T.p2n : T.p2) : AR && n % 100 >= 3 && n % 100 <= 10 ? T.pf : T.pm).replace('%n%', n); }
  function money(n) { return '<span class="od-acct-inl" data-cur-skip>' + SAR + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</span>'; }
  function api(path, body) {
    var o = { credentials: 'same-origin', headers: { 'Accept': 'application/json' } };
    if (body) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch('/apps/returns' + path, o).then(function (r) { return r.json().catch(function () { return { error: 'server' }; }); });
  }
  function each(scope, sel, fn) { if (scope) Array.prototype.forEach.call(scope.querySelectorAll(sel), fn); }
  function box(id) { return root.querySelector('[data-ci-box="' + id + '"]'); }
  function drawer(id) { return root.querySelector('[data-modal="order-' + id + '"]'); }

  /* ---------- buttons and words on the cards and in the panels ---------- */
  OD.ciPaint = function (r, d) {
    if (!d || !d.acts || !init(r)) return;
    Object.keys(d.acts).forEach(function (id) {
      var a = d.acts[id], card = root.querySelector('[data-acct-order="' + id + '"]'), dr = drawer(id);
      if (!card || !dr) return;
      [card, dr].forEach(function (el) {
        each(el, '[data-acct-cancel-open], [data-acct-cancel-show], [data-acct-cancel]', function (b) { b.remove(); });   /* the older "whole order" button and form */
        each(el, '.od-acct__btn--return, .od-acct-return', function (b) { b.hidden = a !== 'return'; });
      });
      each(card, '[data-ci-open]', function (b) { b.hidden = a !== 'cancel'; });
      var bx = box(id), sh = dr.querySelector('[data-ci-show]');
      if (sh) { sh.setAttribute('data-can', a === 'cancel' ? '1' : ''); sh.hidden = a !== 'cancel' || (bx && bx.classList.contains('is-open')); }
      var word = a === 'requested' ? T.requested : d.states && d.states[id] === 'part' ? T.part : '';
      if (word) [card, dr].forEach(function (el) { each(el, '[data-acct-status]', function (s) { s.textContent = word; s.removeAttribute('data-acct-live'); s.setAttribute('data-ci-word', ''); }); });
      var c = d.cut && d.cut[id], n = dr.querySelector('[data-ci-note]');
      if (c && n) { n.innerHTML = esc(T.cut.replace('%p%', pcs(c.n))) + ' · ' + esc(T.refund) + ' ' + money(c.refund); n.hidden = false; }
    });
  };

  /* ---------- the form ---------- */
  function show(id, on) {
    var b = box(id), dr = drawer(id); if (!b || !dr) return;
    b.classList.toggle('is-open', on); b.inert = !on;
    var rest = dr.querySelector('[data-acct-drawer-rest]'); if (rest) rest.hidden = on;
    var sh = dr.querySelector('[data-ci-show]'); if (sh) sh.hidden = on || !sh.getAttribute('data-can');
    if (on) load(id);
  }
  function load(id, msg) {
    var b = box(id), body = b.querySelector('[data-ci-body]'), ticket = b._t = {};
    b._d = null; body.setAttribute('aria-busy', 'true');
    body.innerHTML = '<h3 class="od-acct-cancel__title">' + esc(T.button) + '</h3><span class="od-skel od-ci__sk"></span><span class="od-skel od-ci__sk"></span>';
    var bad = function (d) {
      if (b._t !== ticket) return; body.removeAttribute('aria-busy');
      var known = d && { left: T.err_left, delivered: T.err_left, requested: T.err_requested, nothing: T.err_left }[d.error];
      body.innerHTML = '<h3 class="od-acct-cancel__title">' + esc(T.button) + '</h3><p class="od-acct-cancel__text" role="alert">' + esc(known || T.err) + '</p>' + (known ? '' : '<button type="button" class="_btn_lnddl_30 _returnProduct_3mwtq_54" data-ci-retry>' + esc(T.retry) + '</button>') + '<button type="button" class="_btn_lnddl_30 od-acct-cancel__keep" data-ci-keep>' + esc(T.back) + '</button>';
      if (known) root.dispatchEvent(new CustomEvent('od:acct:reload'));
    };
    api('/cancel-options?order=' + encodeURIComponent(id)).then(function (d) { if (b._t !== ticket) return; if (!d || !d.ok) return bad(d); body.removeAttribute('aria-busy'); draw(b, d, msg); }).catch(function () { bad(); });
  }
  function draw(b, d, msg) {
    b._d = d; var ask = d.mode === 'request', body = b.querySelector('[data-ci-body]');
    body.innerHTML = '<div data-ci-form><h3 class="od-acct-cancel__title">' + esc(T.button) + '</h3><p class="od-acct-cancel__text">' + esc(T.intro) + '</p>' + (ask ? '<div class="od-acct-cancel__note">' + esc(T.packed) + '</div>' : '') +
      (msg ? '<p class="od-acct-cancel__err" role="alert">' + esc(msg) + '</p>' : '') + '<div class="od-ci__list">' +
      (d.pieces.length > 1 ? '<label class="od-ci__all"><input type="checkbox" data-ci-all><i></i><span>' + esc(T.all) + '</span></label>' : '') +
      d.pieces.map(function (p, n) {
        return '<div class="od-ci__row" data-ci-row="' + n + '"><label class="od-ci__piece"><input type="checkbox" data-ci><i></i>' + (p.image ? '<img src="' + esc(p.image + (p.image.indexOf('?') < 0 ? '?' : '&') + 'width=160') + '" alt="" width="56" height="74">' : '') +
          '<span class="od-ci__t"><b dir="auto">' + esc(p.title) + '</b><small dir="auto">' + esc(p.variant) + (p.qty > 1 ? ' · x' + p.qty : '') + '</small></span><span class="od-ci__p">' + money(p.price * p.qty) + '</span></label>' +
          (p.qty > 1 ? '<div class="od-acct-fold" data-ci-fold inert><div><div class="od-ci__q"><span>' + esc(T.qty) + '</span><span class="od-ci__st"><button type="button" data-ci-m aria-label="' + esc(T.less) + '">&minus;</button><b data-ci-n aria-live="polite">' + p.qty + '</b><button type="button" data-ci-p aria-label="' + esc(T.more) + '">+</button></span></div></div></div>' : '') + '</div>';
      }).join('') + '</div><p class="od-acct-cancel__err" role="alert" data-ci-e="1" hidden>' + esc(T.err_pieces) + '</p>' +
      '<div class="od-acct-fold" data-ci-more inert><div><label class="od-ci__why"><span>' + esc(T.why) + '</span><select data-ci-why><option value="">' + esc(T.pick) + '</option>' + REASONS.map(function (r) { return '<option value="' + r + '">' + esc(T['r_' + r]) + '</option>'; }).join('') + '</select></label>' +
      '<p class="od-acct-cancel__err" role="alert" data-ci-e="2" hidden>' + esc(T.err_reason) + '</p><div class="od-ci__sum"><p><span>' + esc(T.left) + '</span><span data-ci-left></span></p><p class="is-b"><span>' + esc(T.refund) + '</span><span data-ci-ref></span></p><small>' + esc(ask ? T.refund_later : T.refund_note) + '</small></div>' +
      '<label class="od-ci__ok"><input type="checkbox" data-ci-ok><i></i><span>' + esc(T.tick) + '</span></label><p class="od-acct-cancel__err" role="alert" data-ci-e="3" hidden>' + esc(T.err_tick) + '</p></div></div>' +
      '<p class="od-acct-cancel__err" role="alert" data-ci-e="4" hidden></p><button type="button" class="_btn_lnddl_30 _returnProduct_3mwtq_54" data-ci-go></button><button type="button" class="_btn_lnddl_30 od-acct-cancel__keep" data-ci-keep>' + esc(T.keep) + '</button></div>';
    upd(b);
  }
  function rows(b) { return Array.prototype.map.call(b.querySelectorAll('[data-ci-row]'), function (r) { var p = b._d.pieces[+r.getAttribute('data-ci-row')], n = r.querySelector('[data-ci-n]'); return { el: r, p: p, on: r.querySelector('[data-ci]').checked, n: n ? +n.textContent : p.qty }; }); }
  function upd(b) {
    var R = rows(b), n = 0, tot = 0, sum = 0, q = function (s) { return b.querySelector(s); };
    R.forEach(function (r) {
      tot += r.p.qty; if (r.on) { n += r.n; sum += Math.round(r.n * r.p.price * 100); }
      var f = r.el.querySelector('[data-ci-fold]'); if (f) { f.classList.toggle('is-open', r.on); f.inert = !r.on; r.el.querySelector('[data-ci-m]').disabled = r.n <= 1; r.el.querySelector('[data-ci-p]').disabled = r.n >= r.p.qty; }
    });
    var whole = n === tot, more = q('[data-ci-more]'); more.classList.toggle('is-open', n > 0); more.inert = !n; if (n) q('[data-ci-e="1"]').hidden = true;
    q('[data-ci-ref]').innerHTML = money(whole ? b._d.all : sum / 100); q('[data-ci-left]').textContent = whole ? T.nothing : pcs(tot - n, true);
    var all = q('[data-ci-all]'); if (all) all.checked = R.every(function (r) { return r.on; });
    q('[data-ci-go]').textContent = !n ? T.go_none : (b._d.mode === 'request' ? T.go_request : whole ? T.go_all : T.go_now).replace('%p%', pcs(n));
    b._n = n;
  }
  function submit(b, btn) {
    var q = function (s) { return b.querySelector(s); }, err = function (i, bad) { q('[data-ci-e="' + i + '"]').hidden = !bad; return bad; }, id = b.getAttribute('data-ci-box');
    if (btn.disabled || err(1, !b._n)) return;
    var why = q('[data-ci-why]').value, e2 = err(2, !why), e3 = err(3, !q('[data-ci-ok]').checked); if (e2 || e3) return; err(4, false);
    var items = rows(b).filter(function (r) { return r.on; }).map(function (r) { return { id: r.p.id, qty: r.n, of: r.p.qty }; });
    var lock = function (on) { btn.disabled = on; OD.ringBtn(btn, on); q('[data-ci-form]').inert = on; };
    lock(true);
    api('/cancel-items', { order: id, items: items, reason: why, mode: b._d.mode, locale: AR ? 'ar' : 'en' }).then(function (d) {
      if (d && d.ok) return done(b, id, d);
      if (d && /^(changed|left|delivered|requested)$/.test(d.error)) { load(id, d.error === 'changed' ? T.err_changed : ''); return; }   /* draws the state of now, or says why it is too late */
      lock(false); upd(b); q('[data-ci-e="4"]').textContent = d && d.error === 'rate' ? T.err_rate : T.err; err(4, true);
    }).catch(function () { load(id, T.err); });   /* no answer: it may have worked, so read the order again */
  }
  function done(b, id, d) {
    var req = d.mode === 'request', all = d.whole && !req, name = '\u2066' + b.getAttribute('data-order-name') + '\u2069';
    b.querySelector('[data-ci-body]').innerHTML = '<div class="od-ci__done" role="status"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#595b33" stroke-width="1.2" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 7"/></svg><h3 class="od-acct-cancel__title">' +
      esc(req ? T.done_request : all ? T.done_all.replace('%o%', name) : T.done_now.replace('%p%', pcs(d.pieces))) + '</h3><p class="od-acct-cancel__text">' + esc(req ? T.done_request_text : all ? T.done_all_text : T.done_now_text) + '</p><button type="button" class="_btn_lnddl_30 od-acct-cancel__keep" data-ci-keep>' + esc(T.back) + '</button></div>';
    var dr = drawer(id), card = root.querySelector('[data-acct-order="' + id + '"]');
    if (all) {
      [card, dr].forEach(function (el) { each(el, '[data-acct-status]', function (s) { s.textContent = T.cancelled; }); });
      each(card, '[data-ci-open]', function (x) { x.hidden = true; }); each(dr, '[data-ci-show]', function (x) { x.setAttribute('data-can', ''); });
    } else root.dispatchEvent(new CustomEvent('od:acct:reload'));
  }
  function bind() {
    root.addEventListener('click', function (e) {
      var t = e.target.closest('[data-ci-open],[data-ci-show],[data-ci-keep],[data-ci-retry],[data-ci-m],[data-ci-p],[data-ci-go],[data-open-modal^="order-"]'); if (!t) return;
      if (t.hasAttribute('data-ci-open')) return show(t.getAttribute('data-ci-open'), true);
      if (t.hasAttribute('data-ci-show')) return show(t.getAttribute('data-ci-show'), true);
      if (t.hasAttribute('data-open-modal')) return show(t.getAttribute('data-open-modal').replace('order-', ''), false);
      var b = t.closest('[data-ci-box]'), id = b.getAttribute('data-ci-box');
      if (t.hasAttribute('data-ci-keep')) return show(id, false);
      if (t.hasAttribute('data-ci-retry')) return load(id);
      if (t.hasAttribute('data-ci-go')) return submit(b, t);
      var n = t.parentNode.querySelector('[data-ci-n]'); n.textContent = +n.textContent + (t.hasAttribute('data-ci-m') ? -1 : 1); upd(b);
    });
    root.addEventListener('change', function (e) {
      var b = e.target.closest('[data-ci-box]'); if (!b || !b._d) return;
      if (e.target.matches('[data-ci-all]')) rows(b).forEach(function (r) { r.el.querySelector('[data-ci]').checked = e.target.checked; var n = r.el.querySelector('[data-ci-n]'); if (n) n.textContent = r.p.qty; });
      if (e.target.matches('[data-ci-why]')) b.querySelector('[data-ci-e="2"]').hidden = true;
      if (e.target.matches('[data-ci-ok]')) b.querySelector('[data-ci-e="3"]').hidden = true;
      upd(b);
    });
  }
})();
