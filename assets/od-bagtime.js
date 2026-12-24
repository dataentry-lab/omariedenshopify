/* od-bagtime.js (24 Dec 2026): moves the pieces that snippets/bag-time.liquid found to be too long in the bag back to the wishlist.
   Order: the wishlist row is stored first, only then the bag line is removed, so a piece is never lost; done twice (two tabs) it
   changes nothing. Any error leaves the bag as it is and it is tried again on the next page. Signed-in customers with the shared
   bag: assets/od-bag.js. */
(function () {
  'use strict';
  const OD = window.OD, C = OD && OD.bagClock;
  if (!C || !C.go || !OD.wlBack) return;
  const JH = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const read = async () => { const c = await fetch(OD.cartUrl + '.js', { cache: 'no-store', headers: { Accept: 'application/json' } }).then((r) => r.json()); if (!Array.isArray(c.items)) throw new Error('cart'); return c; };
  const isColour = (n) => { n = String(n || '').trim().toLowerCase(); return n === String(OD.colorOptionName || '').trim().toLowerCase() || /colou?r|اللون|لون/.test(n); };
  function row(x) {
    const opts = x.product_has_only_default_variant ? [] : x.options_with_values || [], c = opts.find((o) => isColour(o.name));
    return { handle: x.handle, id: x.product_id, colour: c ? c.value : '', v: String(x.variant_id), size: opts.filter((o) => o !== c).map((o) => o.value).join(' / '), from: 'bag' };
  }
  function draw(cart) {
    document.querySelectorAll('style[data-bag-time]').forEach((s) => s.remove());
    if (OD.setCartCount) OD.setCartCount(cart.item_count);
    if (OD.cartDrawer) OD.cartDrawer.render(cart);
    if (OD.gwpSync) OD.gwpSync();
  }
  async function move() {
    let cart = await read();
    const due = localStorage.getItem('od_bag_owner') != null ? [] : C.due(C.lines(cart));
    if (due.length && !C.paying() && OD.wlBack(due.map((l) => row(l.x)))) {
      const updates = {}; due.forEach((l) => { updates[l.k] = 0; });
      if (!C.paying()) {
        const r = await fetch(OD.cartUpdateUrl + '.js', { method: 'POST', headers: JH, body: JSON.stringify({ updates }) });
        const c = await r.json(); cart = r.ok && Array.isArray(c.items) ? c : await read();
      }
      C.due(C.lines(cart)); // the clock forgets what is gone
    }
    return cart;
  }
  const run = () => (navigator.locks ? navigator.locks.request('od_bag', move) : move()).catch(() => read()).then(draw).catch(() => { document.querySelectorAll('style[data-bag-time]').forEach((s) => s.remove()); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true }); else setTimeout(run, 0);
})();
