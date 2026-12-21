/* Omarieden: remember the ad source and write it onto the order.
   Shopify can lose the source when a shopper clicks an ad, leaves and
   comes back later by typing the address. On a visit with ad tags in the
   address we keep a small "touch" in localStorage (first + last, 30 days)
   and copy it into hidden cart attributes (_ad_first, _ad_last, _ad_click),
   so every order from this browser carries it (order page "Additional
   details" and order.customAttributes in the Admin API).
   No names, emails, phones, full referrer URLs or cookies. */
(function () {
  'use strict';
  var KEEP_DAYS = 30;
  var MS = KEEP_DAYS * 864e5;
  var CLICK_IDS = ['fbclid', 'gclid', 'ttclid', 'sccid', 'msclkid'];
  var UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

  function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function load(k) {
    try {
      var v = JSON.parse(localStorage.getItem(k) || 'null');
      if (!v || !v.at || (Date.now() - Date.parse(v.at)) > MS) return null;
      return v;
    } catch (e) { return null; }
  }
  function clip(s, n) { return String(s == null ? '' : s).replace(/[|\n\r]/g, ' ').trim().slice(0, n || 100); }

  function readTouch() {
    var p;
    try { p = new URLSearchParams(location.search); } catch (e) { return null; }
    var t = { s: clip(p.get('utm_source')), m: clip(p.get('utm_medium')), c: clip(p.get('utm_campaign')), ct: clip(p.get('utm_content')), t: clip(p.get('utm_term')) };
    var hasUtm = UTM.some(function (k) { return p.get(k); });
    var click = null;
    for (var i = 0; i < CLICK_IDS.length; i++) {
      var v = p.get(CLICK_IDS[i]);
      if (v) { click = { name: CLICK_IDS[i], value: clip(v, 100) }; break; }
    }
    if (!hasUtm && !click) return null;
    if (click) t.click = click;
    t.lp = clip(location.pathname, 120);
    var ref = '';
    try { ref = document.referrer ? new URL(document.referrer).host : ''; } catch (e) {}
    if (ref && ref !== location.host) t.ref = ref;
    t.at = new Date().toISOString();
    return t;
  }

  function fmt(t) {
    if (!t) return '';
    var src = [t.s, t.m, t.c, t.ct, t.t].map(function (x) { return x || '-'; });
    while (src.length > 1 && src[src.length - 1] === '-') src.pop();
    var parts = [src.join(' / ')];
    if (!t.s && !t.m && !t.c && t.click) parts[0] = ({ fbclid: 'meta', gclid: 'google', ttclid: 'tiktok', sccid: 'snapchat', msclkid: 'microsoft' })[t.click.name] + ' / click id only';
    if (t.lp) parts.push('landed ' + t.lp);
    if (t.ref) parts.push('from ' + t.ref);
    parts.push(String(t.at).slice(0, 10));
    return parts.join(' | ').slice(0, 250);
  }

  /* 1. capture */
  var touch = readTouch();
  if (touch) {
    store('od_ad_last', touch);
    if (!load('od_ad_first')) store('od_ad_first', touch);
  }
  var first = load('od_ad_first'), last = load('od_ad_last');
  if (!first) store('od_ad_first', null);
  if (!last) store('od_ad_last', null);

  window.OD = window.OD || {};
  window.OD.adSource = { first: first, last: last };
  if (!first && !last) return;

  function wanted() {
    var f = load('od_ad_first'), l = load('od_ad_last');
    var a = {};
    if (f) a._ad_first = fmt(f);
    if (l) a._ad_last = fmt(l);
    var c = (l && l.click) || (f && f.click);
    if (c) a._ad_click = c.name + '=' + c.value;
    return a;
  }

  function root() {
    var r = (window.Shopify && Shopify.routes && Shopify.routes.root) || '/';
    return r.replace(/\/?$/, '/');
  }

  /* 2. copy into the cart attributes when a bag exists and differs */
  var busy = false, again = false, timer = null;
  function sync() {
    if (busy) { again = true; return; }
    busy = true;
    var want = wanted();
    fetch(root() + 'cart.js', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cart) {
        if (!cart || !cart.item_count) return;
        var have = cart.attributes || {}, diff = {}, n = 0;
        Object.keys(want).forEach(function (k) { if (have[k] !== want[k]) { diff[k] = want[k]; n++; } });
        if (!n) return;
        return fetch(root() + 'cart/update.js', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ attributes: diff })
        });
      })
      .catch(function () {})
      .then(function () {
        busy = false;
        if (again) { again = false; schedule(1500); }
      });
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(sync, ms == null ? 800 : ms); }

  document.addEventListener('od:cart:add', function () { schedule(900); });
  if (document.readyState === 'complete') schedule(1200);
  else window.addEventListener('load', function () { schedule(1200); });
})();
