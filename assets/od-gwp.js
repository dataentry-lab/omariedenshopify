/* Gift with Purchase (6 Dec 2026). Loaded only when Theme settings > Gift with Purchase is switched on.
   The rules live in snippets/gwp-state.liquid; this file reads them through <root>?section_id=od-gwp and
   - adds the gift to the bag when an offer is reached (line item properties _gwp = offer number, _Gift = text),
   - removes it when the bag no longer qualifies, when it is not free (the automatic discount is missing), or doubled,
   - shows the progress line and the gift picker in the bag drawer, the bag page and the offer page,
   - holds the checkout button ("Choose your gift") while a gift still has to be picked.
   The gift is free because of an automatic "Buy X get Y" discount in Shopify admin, never because of this file. */
(function () {
  'use strict';
  var OD = window.OD || {};
  var C = OD.gwp;
  if (!C) return;
  var T = C.t || {};
  var R = OD;
  var ROOT = R.rootUrl || '/';
  var ADD = R.cartAddUrl || '/cart/add';
  var CHANGE = R.cartChangeUrl || '/cart/change';
  var LS = 'od_gwp_choice', SS = 'od_gwp_blocked', ST = 'od_gwp_tier';
  var state = null, timer = null, running = false, again = false;

  function js(u) { return /\.js(\?|$)/.test(u) ? u : u.replace(/\/?(\?|$)/, '.js$1'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fill(s, map) { return String(s || '').replace(/\[(\w+)\]/g, function (m, k) { return map[k] != null ? map[k] : m; }); }
  function money(c) { return (OD.SAR || '') + (OD.formatMoney ? OD.formatMoney(c) : (c / 100).toFixed(2)); }
  function sar(c) { var v = c / 100; return v % 1 ? v.toFixed(2) : String(v); }
  /* spend texts carry "[sar][n]": the riyal symbol and the number, always in riyals (never converted) */
  function sum(html) { return html.replace(/\[sar\]\s*([\d.,]+)/g, function (m, n) { return '<span class="od-sum" data-cur-skip>' + (OD.SAR || 'SAR ') + n + '</span>'; }); }
  function read(store, key) { try { return JSON.parse(store.getItem(key) || '{}') || {}; } catch (e) { return {}; } }
  function write(store, key, v) { try { store.setItem(key, JSON.stringify(v)); } catch (e) {} }

  /* ---- data ---- */
  function loadState() {
    return ofetch(ROOT + (ROOT.indexOf('?') > -1 ? '&' : '?') + 'section_id=od-gwp', { headers: { Accept: 'text/html' }, credentials: 'same-origin' })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var m = html.match(/<script[^>]*data-gwp-state[^>]*>([\s\S]*?)<\/script>/);
        return m ? JSON.parse(m[1]) : null;
      });
  }
  function post(url, body) {
    return ofetch(js(url), { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.description || d.message || 'cart'); return d; }); });
  }
  /* gifts on offer for the tier reached, and the one that should be in the bag (null = none, or still to choose) */
  function plan(o) {
    var list = o.tier === 2 ? o.g2 : o.tier === 1 ? o.g1 : [];
    var avail = list.filter(function (g) { return g.ok; });
    var want = null, choose = avail.length > 1;
    if (avail.length === 1) want = avail[0];
    else if (choose) {
      var c = read(localStorage, LS)[o.n];
      want = avail.filter(function (g) { return String(g.id) === String(c); })[0] || null;
    }
    return { list: list, avail: avail, want: want, choose: choose, pending: choose && !want };
  }

  /* ---- keep the bag in line with the offers ---- */
  function reconcile() {
    if (running) { again = true; return Promise.resolve(); }
    running = true;
    var changed = false, added = [];
    function pass(left) {
      return loadState().then(function (s) {
        if (!s || !s.on) { state = s; return; }
        state = s;
        var blocked = read(sessionStorage, SS);
        var jobs = [];
        var known = {};
        s.offers.forEach(function (o) {
          known[o.n] = true;
          var p = plan(o), kept = false;
          s.lines.filter(function (l) { return l.n === o.n; }).forEach(function (l) {
            var right = p.want && l.vid === p.want.id && !kept;
            if (right && l.qty > 1) { kept = true; jobs.push({ change: l.key, qty: 1 }); return; }
            if (right && l.final > 0 && C.guard) { blocked[l.vid] = 1; jobs.push({ change: l.key, qty: 0 }); kept = true; return; }
            if (right) { kept = true; return; }
            jobs.push({ change: l.key, qty: 0 });
          });
          if (p.want && !kept && !blocked[p.want.id]) jobs.push({ add: p.want, o: o });
        });
        /* gift lines of an offer that is switched off */
        s.lines.forEach(function (l) { if (!known[l.n]) jobs.push({ change: l.key, qty: 0 }); });
        write(sessionStorage, SS, blocked);
        if (!jobs.length || left <= 0) return;
        changed = true;
        /* one request at a time: removals first (line keys stay valid), then additions */
        jobs.sort(function (a, b) { return (a.add ? 1 : 0) - (b.add ? 1 : 0); });
        return jobs.reduce(function (chain, j) {
          return chain.then(function () {
            if (j.add) {
              added.push(j.add.title);
              return post(ADD, { items: [{ id: j.add.id, quantity: 1, properties: { _gwp: String(j.o.n), _Gift: (T.tag || 'Gift with Purchase') + ': ' + (j.o.name || '') } }] });
            }
            return post(CHANGE, { id: j.change, quantity: j.qty });
          }).catch(function () {});
        }, Promise.resolve()).then(function () { return pass(left - 1); });
      });
    }
    return pass(3).catch(function () {}).then(function () {
      running = false;
      if (changed) {
        document.dispatchEvent(new CustomEvent('od:cart:healed'));
        ofetch(js(R.cartUrl || '/cart'), { headers: { Accept: 'application/json' }, credentials: 'same-origin' }).then(function (r) { return r.json(); })
          .then(function (c) { if (OD.setCartCount) OD.setCartCount(c.item_count); }).catch(function () {});
        if (added.length && OD.toast && state && state.lines.length) OD.toast(fill(T.added, { title: added[added.length - 1] }));
      }
      tierToast();
      paint();
      if (again) { again = false; return reconcile(); }
    });
  }
  function tierToast() {
    if (!state || !state.on) return;
    var seen = read(sessionStorage, ST), say = false;
    state.offers.forEach(function (o) { if (o.tier > (seen[o.n] || 0) && plan(o).pending) say = true; seen[o.n] = o.tier; });
    write(sessionStorage, ST, seen);
    if (say && OD.toast) OD.toast(T.unlocked_toast);
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(reconcile, 250); }

  /* every bag change made by the theme goes through fetch: listen there (this file's own requests use ofetch, so they are not seen) */
  var ofetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var p = ofetch(input, init);
    if (/\/cart\/(add|change|update|clear)(\.js)?(\?|$)/.test(url)) p.then(schedule, function () {});
    return p;
  };

  /* ---- what the shopper sees ---- */
  function left(o) {
    var need = o.tier === 0 ? o.need : o.need2;
    var d = Math.max(0, need - o.metric);
    return o.rule === 'spend' ? sar(d) : d;
  }
  function message(o) {
    var p = plan(o), k = o.rule === 'spend' ? 'spend' : 'count';
    if (o.tier === 0) return fill(T['more_' + k], { n: left(o) });
    if (p.pending) return T.unlocked_choose;
    if (o.tier === 1 && o.need2 > 0) return fill(T['more_next_' + k], { n: left(o) });
    return T.unlocked_msg;
  }
  function giftHTML(o, g, p, picker) {
    var on = p.want && p.want.id === g.id;
    var tag = picker ? (on ? T.chosen : T.tap_choose) : '';
    return '<' + (picker ? 'button type="button"' : 'div') + ' class="od-gwp__gift' + (on ? ' is-on' : '') + (g.ok ? '' : ' is-out') + '"' + (picker && g.ok ? ' data-gwp-pick="' + o.n + ':' + g.id + '"' : '') + (picker && !g.ok ? ' disabled' : '') + '>' +
      (g.img ? '<img alt="" src="' + esc(g.img) + '" width="64" height="64">' : '<span class="od-gwp__ph"></span>') +
      '<span class="od-gwp__gt"><b>' + esc(g.title) + '</b><small>' + esc(T.worth) + ' ' + money(g.price) + '</small></span>' +
      (tag ? '<em>' + esc(tag) + '</em>' : '') + '</' + (picker ? 'button' : 'div') + '>';
  }
  function bagHTML() {
    if (!state || !state.on) return '';
    return state.offers.filter(function (o) { return o.count > 0; }).map(function (o) {
      var p = plan(o);
      var pct = Math.min(100, Math.round(100 * o.metric / Math.max(1, o.tier === 0 ? o.need : (o.need2 || o.need))));
      /* pictures: the gift(s) still to unlock, or the one in the bag; the picker shows its own */
      var show = p.choose ? [] : o.tier === 0 ? o.g1 : (p.want ? [p.want] : (o.tier === 1 && o.need2 > 0 ? o.g2 : []));
      var pics = show.filter(function (g) { return g.img; }).slice(0, 3).map(function (g) {
        return '<img alt="' + esc(g.title) + '" title="' + esc(g.title) + '" src="' + esc(g.img) + '" width="56" height="56">';
      }).join('');
      var head = '<div class="od-gwp__head">' + (pics ? '<div class="od-gwp__pics">' + pics + '</div>' : '') + '<div class="od-gwp__txt">' +
        '<p class="od-gwp__msg"><b>' + esc(T.tag) + '</b><span>' + esc(o.name || '') + ': ' + sum(esc(message(o))) + '</span>' +
        (o.url && o.tier === 0 ? '<a href="' + esc(o.url) + '">' + esc(T.see_offer) + '</a>' : '') + '</p>' +
        (o.tier === 0 || (o.tier === 1 && o.need2 > 0) ? '<div class="od-gwp__bar"><i style="width:' + pct + '%"></i></div>' : '') + '</div></div>';
      var pick = p.choose ? '<p class="od-gwp__pt">' + esc(fill(T.choose_title, { name: o.name || '' })) + '</p><div class="od-gwp__list">' +
        p.list.map(function (g) { return giftHTML(o, g, p, true); }).join('') + '</div>' : '';
      return '<div class="od-gwp__box' + (p.pending ? ' is-pending' : '') + '" data-gwp-box="' + o.n + '">' + head + pick + '</div>';
    }).join('');
  }
  /* write only when it changes: the page is watched for new nodes, a blind rewrite would loop */
  function setText(el, t) { if (el.textContent !== t) el.textContent = t; }
  function setMsg(el, t) { if (el.__msg !== t) { el.__msg = t; el.innerHTML = sum(esc(t)); } }
  function paintOffer(root) {
    var n = +root.getAttribute('data-gwp-offer');
    var o = state && state.on && state.offers.filter(function (x) { return x.n === n; })[0];
    if (!o) return;
    var p = plan(o);
    root.querySelectorAll('[data-gwp-tier]').forEach(function (el) {
      var t = +el.getAttribute('data-gwp-tier'), open = o.tier === t, tag = el.querySelector('[data-gwp-lock]');
      el.classList.toggle('is-open', open);
      if (tag) setText(tag, open ? T.unlocked : T.locked);
      el.querySelectorAll('[data-gwp-gift]').forEach(function (g) {
        var id = g.getAttribute('data-gwp-gift'), can = open && p.choose;
        g.classList.toggle('is-on', !!(open && p.want && String(p.want.id) === id));
        g.classList.toggle('is-pick', !!can);
        if (can) g.setAttribute('data-gwp-pick', n + ':' + id); else g.removeAttribute('data-gwp-pick');
      });
    });
    var msg = root.querySelector('[data-gwp-msg]'), bar = root.querySelector('[data-gwp-bar]');
    if (msg) setMsg(msg, message(o));
    if (bar) bar.style.width = Math.min(100, Math.round(100 * o.metric / Math.max(1, o.need2 || o.need))) + '%';
  }
  function pending() { return !!(state && state.on && state.offers.some(function (o) { return plan(o).pending; })); }
  var painting = false;
  function paint() {
    painting = true;
    var html = bagHTML();
    document.querySelectorAll('[data-gwp-bag]').forEach(function (el) {
      if (el.__gwp !== html) { el.innerHTML = html; el.__gwp = html; }
      el.hidden = !html;
    });
    document.querySelectorAll('[data-gwp-offer]').forEach(paintOffer);
    var hold = pending();
    document.querySelectorAll('button[name="checkout"]').forEach(function (b) {
      if (hold && !b.hasAttribute('data-gwp-hold')) { b.__gwpLabel = b.innerHTML; b.setAttribute('data-gwp-hold', ''); b.textContent = T.choose_btn; }
      else if (!hold && b.hasAttribute('data-gwp-hold')) { b.removeAttribute('data-gwp-hold'); if (b.__gwpLabel != null) b.innerHTML = b.__gwpLabel; }
    });
    painting = false;
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-gwp-pick]');
    if (t) {
      e.preventDefault();
      var parts = t.getAttribute('data-gwp-pick').split(':');
      var c = read(localStorage, LS); c[parts[0]] = parts[1]; write(localStorage, LS, c);
      paint();
      reconcile();
      return;
    }
    var co = e.target.closest && e.target.closest('button[name="checkout"], a[href$="/checkout"]');
    if (co && pending()) {
      e.preventDefault(); e.stopPropagation();
      if (OD.toast) OD.toast(T.choose_first, 'error');
      var box = document.querySelector('.od-gwp__box.is-pending');
      if (box && box.scrollIntoView) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, true);
  document.addEventListener('submit', function (e) {
    if (pending() && e.submitter && e.submitter.name === 'checkout') { e.preventDefault(); e.stopPropagation(); }
  }, true);

  /* the bag page redraws itself after every change: paint its new nodes */
  if (window.MutationObserver) {
    var mo = null;
    new MutationObserver(function () {
      if (painting || mo) return;
      mo = setTimeout(function () { mo = null; if (state) paint(); }, 60);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  OD.gwpSync = reconcile;
  function boot() {
    if (C.items > 0 || document.querySelector('[data-gwp-offer]')) reconcile();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
