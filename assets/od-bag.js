/* od-bag.js: the same bag on every device for signed-in customers (22 Dec 2026).
   snippets/bag-sync.liquid already decided what the page shows (OD.bag.show = the bag saved on the account). This file
   - brings the real Shopify cart of this browser in line with it (one add request, one update request), checkout waits for it,
   - sends every bag change of this device to /apps/returns/bag as a difference ("+1", "-2"), so nothing another device did is lost,
   - looks again when the tab comes back into view,
   - has the program move pieces that stayed too long back to the wishlist (B.exp, 24 Dec 2026).
   Kept in this browser: od_bag_<customer> = { v: saved version, o: newest order taken off, base: the cart when both agreed, tok: cart token, pend: a change that
   was sent but not confirmed, miss: pieces that were sold out } and od_bag_owner = whose bag this browser holds.
   After a log out snippets/bag-out.liquid empties the cart and leaves { gone: 1, hold: [changes never sent] } instead; hold is sent here first.
   Any error leaves the cart exactly as it is. Loaded before theme.js: it wraps window.fetch once, so changes made by every other
   script are seen, and bag requests of other scripts wait while this file writes the cart. */
(function () {
  'use strict';
  const OD = window.OD, B = OD && OD.bag;
  if (!B || B.off) return;
  const URL_ = '/apps/returns/bag', KEY = 'od_bag_' + B.cid;
  const F = window.fetch.bind(window);
  const root = String(OD.cartUrl || '/cart').replace(/\/$/, '');
  const JH = { 'Content-Type': 'application/json', Accept: 'application/json' };
  let off = false, writes = 0, busyWrites = 0, timer = 0, last = null, asked = 0, runs = [], failAt = 0;

  /* od_bag_now = the customer of the latest page of this browser. A guest page or another customer's page takes it over: this tab goes quiet. */
  const stored = B.get('od_bag_now') === B.cid, alive = () => !stored || B.get('od_bag_now') === B.cid;
  let active = 0;

  /* ---------- cart requests ---------- */
  const lines = (cart) => (cart.items || []).map((x) => ({ i: x.variant_id, h: x.handle, q: x.quantity, k: x.key, p: x.properties || {}, g: x.gift_card }));
  const tokenOf = (cart) => String(cart.token || '').split('?')[0];
  const isCart = (c) => !!(c && Array.isArray(c.items) && typeof c.item_count === 'number' && c.token);
  async function readCart() {
    const r = await F(root + '.js', { cache: 'no-store', credentials: 'same-origin', headers: { Accept: 'application/json' } });
    const c = await r.json(); if (!r.ok || !isCart(c)) throw new Error('cart');
    return c;
  }
  async function post(path, body) {
    const r = await F(path, { method: 'POST', credentials: 'same-origin', headers: JH, body: JSON.stringify(body) });
    const d = await r.json(); if (!r.ok) throw new Error('cart');
    return d;
  }

  /* ---------- the program ---------- */
  const uid = () => (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
  async function ask(body, chk) {
    const lo = (B.order && B.order.id) || 0;
    const ctl = window.AbortController ? new AbortController() : null, t = ctl && setTimeout(() => ctl.abort(), 7000);
    try {
      const r = await F(URL_ + (body ? '' : '?lo=' + lo + (chk ? '&chk=1' : '')), body
        ? { method: 'POST', credentials: 'same-origin', keepalive: true, headers: JH, signal: ctl && ctl.signal, body: JSON.stringify(Object.assign({ lo, chk: !!chk }, body)) }
        : { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' }, signal: ctl && ctl.signal });
      const j = await r.json();
      if (j && j.off) { off = true; B.set('od_bag_off_' + B.cid, Date.now() + 72e5); throw new Error('off'); }
      if (!r.ok || !j || !j.ok || !Number.isInteger(j.v) || !Array.isArray(j.lines)) throw Object.assign(new Error('bag'), { status: r.status });
      asked = Date.now(); failAt = 0;
      return j;
    } catch (e) { failAt = Date.now(); throw e; } finally { clearTimeout(t); }
  }
  const wire = (m) => Object.keys(m).map((s) => ({ i: m[s].i, h: m[s].h, q: m[s].q, p: m[s].p }));
  const slim = (m) => { const r = {}; Object.keys(m).forEach((s) => { r[s] = { i: m[s].i, h: m[s].h, q: m[s].q, p: m[s].p }; }); return r; };
  const tooBig = (m) => { const k = Object.keys(m); return k.length > 100 || k.some((s) => m[s].q > 99); };

  /* ---------- bring the cart in line ----------
     S = saved bag (map), L0 = the cart it was compared with. A change made in between (L1 - L0) is kept and sent afterwards. */
  async function apply(S, v, order, L0, seq, cart) {
    let open = null, mine = null;
    if (!B.wait) { mine = new Promise((ok) => { open = ok; }); B.wait = mine; }
    try {
      for (let n = 0; busyWrites && n < 60; n++) await new Promise((ok) => setTimeout(ok, 50));
      let L1 = L0;
      if (seq !== writes) { cart = await readCart(); L1 = B.map(lines(cart)); }
      const late = B.diff(L1, L0), T = B.plus(S, late), adds = [], ups = {};
      for (const s in T) {
        const x = T[s], have = L1[s], a = B.avail && B.avail[x.i];
        if (have && have.q === x.q) continue;
        if (have) { ups[have.k[0][0]] = Math.max(0, x.q - have.k.slice(1).reduce((t, k) => t + k[1], 0)); continue; }
        if (a && v === (B.saved && B.saved.v) && !a.a) continue; // the page already knows it is sold out
        const line = { id: x.i, quantity: a && v === (B.saved && B.saved.v) ? Math.max(1, Math.min(x.q, a.mx || 1)) : x.q };
        if (Object.keys(x.p || {}).length) line.properties = x.p;
        adds.push(line);
      }
      for (const s in L1) if (!T[s]) L1[s].k.forEach((k) => { ups[k[0]] = 0; });
      const nUps = Object.keys(ups).length, changed = adds.length || nUps;
      let F1 = cart;
      if (adds.length) {
        try { await post(OD.cartAddUrl + '.js', { items: adds }); F1 = null; }
        catch (e) { /* one piece sold out stops the whole request: look what is in the cart, then the rest one by one */
          const now = B.map(lines(await readCart()));
          for (const l of adds) {
            const s = B.sig(l.id, l.properties); if (now[s]) continue;
            try { await post(OD.cartAddUrl + '.js', { items: [l] }); }
            catch (e2) { if (l.quantity > 1) { try { await post(OD.cartAddUrl + '.js', { items: [Object.assign({}, l, { quantity: 1 })] }); } catch (e3) { /* sold out: left out */ } } }
          }
          F1 = null;
        }
      }
      if (nUps) { try { const c = await post(OD.cartUpdateUrl + '.js', { updates: ups }); F1 = isCart(c) ? c : null; } catch (e) { F1 = null; } }
      if (!F1 || !isCart(F1)) F1 = await readCart();
      const FL = B.map(lines(F1)), miss = B.diff(T, FL), m = {};
      Object.keys(miss).forEach((s) => { if (miss[s].q > 0) m[s] = miss[s].q; });
      writes++; last = F1; last.__seq = writes; last.__t = Date.now();
      B.set('od_bag_owner', B.cid);
      B.set(KEY, { v, o: order, tok: tokenOf(F1), base: slim(B.none(late) ? FL : B.plus(FL, neg(late))), miss: B.none(m) ? null : m, missAt: B.none(m) ? 0 : Date.now(), at: last.__t });
      return { cart: F1, changed, late: !B.none(late) };
    } finally { if (mine) { if (B.wait === mine) B.wait = null; open(); } }
  }
  const neg = (d) => { const r = {}; Object.keys(d).forEach((s) => { r[s] = Object.assign({}, d[s], { q: -d[s].q }); }); return r; };

  /* ---------- draw the real cart ---------- */
  function paint(cart) {
    B.show = null;
    const go = () => {
      if (OD.setCartCount) OD.setCartCount(cart.item_count);
      if (OD.cartDrawer) OD.cartDrawer.render(cart);
      if (OD.$ && OD.$('[data-cart-page]')) document.dispatchEvent(new CustomEvent('od:cart:healed', { detail: { bag: true } }));
      if (OD.gwpSync) OD.gwpSync();
    };
    if (OD.cartDrawer || document.readyState !== 'loading') go(); else document.addEventListener('DOMContentLoaded', go, { once: true });
  }

  /* ---------- one round: send what changed here, take what changed elsewhere ---------- */
  let chain = Promise.resolve();
  function sync(o) {
    const run = () => { active++; return (navigator.locks ? navigator.locks.request('od_bag', () => round(o || {})) : round(o || {})).catch(() => fail()).then(() => { active--; }); };
    chain = chain.then(run, run);
    return chain;
  }
  async function fail() { /* the page showed the saved bag but it could not be put in the cart: show the real one */
    if (B.show) { try { paint(await readCart()); } catch (e) { /* nothing to show */ } }
    if (B.done) B.done();
  }
  async function round(o) {
    if (off || !alive()) return;
    runs = runs.filter((t) => Date.now() - t < 20000); if (runs.length > 12) return; runs.push(Date.now()); // never a loop
    let rec = B.rec(), seq = writes, cart = null, L;
    if (o.boot && !(rec && rec.at > (performance.timeOrigin || 0))) L = B.map(B.cart); // printed with this page, nobody changed it since
    else { cart = last && last.__seq === writes && !o.fresh && !(rec && rec.at > last.__t) ? last : await readCart(); // rec newer than what this tab saw: another tab changed the bag
      L = B.map(lines(cart)); }
    if (tooBig(L)) return;
    const tok = cart ? tokenOf(cart) : B.token(), foreign = B.other(L);
    let S = null, v = 0, order = 0, base, d, mode;
    let saved = o.boot && B.S && B.saved ? B.saved : null;
    const due = o.boot && B.exp && !(B.get('od_checkout_at') > Date.now() - 864e5);
    const take = (j) => { S = B.map(j.lines); v = j.v; order = j.o || 0; };

    const raw = rec ? null : B.raw(); // unsent changes from before the last log out: each has its own id, counted once
    if (raw && raw.hold && raw.hold.length) {
      while (raw.hold.length) {
        const h = raw.hold[0];
        try { take(await ask({ op: h.op, mode: h.mode, items: h.items })); saved = null; }
        catch (e) { if (e.status !== 400) throw e; } // refused for good
        raw.hold.shift(); B.set(KEY, raw);
      }
    }

    const same = rec && !foreign && rec.tok === tok;
    if (rec && rec.pend) { // sent before, answer unknown: the same id counts only once
      take(await ask({ op: rec.pend.op, mode: 'delta', items: wire(rec.pend.d) }));
      rec.base = B.plus(rec.base, rec.pend.d); rec.pend = null; rec.at = Date.now(); B.set(KEY, rec);
    }
    if (same) { base = rec.base; d = B.diff(L, base); mode = 'delta'; }
    else {
      base = {}; d = foreign || L; mode = 'join';
      if (rec && B.none(d) && B.none(rec.base) && !foreign && !saved && !o.get) return;
    }
    const ordered = !same && rec && !foreign && !B.none(rec.base) && !(saved && B.settled); // a new cart: the old one was ordered (or it expired)
    if (!B.none(d)) {
      if (o.boot && !cart) { cart = await readCart(); const L2 = B.map(lines(cart)); if (!B.none(B.diff(L2, L))) { L = L2; return round({ fresh: true }); } } // another tab changed the cart meanwhile
      const op = uid();
      if (mode === 'delta') { rec.pend = { op, d: slim(d) }; B.set(KEY, rec); }
      try { take(await ask({ op, mode, items: wire(d) }, ordered)); }
      catch (e) { if (mode === 'delta' && off) { rec.pend = null; B.set(KEY, rec); } throw e; }
      if (mode === 'delta') { rec.base = slim(L); rec.pend = null; rec.at = Date.now(); B.set(KEY, rec); }
    } else if (foreign && !saved) take(await ask({ op: uid(), mode: 'join', items: [] })); // another customer's pieces: this customer starts empty
    else if (ordered || o.get) take(await ask(null, true));
    else if (saved && (!same || saved.v > rec.v || B.bought || B.back(rec))) { S = B.S; v = saved.v; order = Math.max(saved.o || 0, B.bought ? B.order.id : 0); }
    else if (!S && !due) return;
    if (due) { // too long in the bag: the program puts it in the account's wishlist and takes it off the bag in one step
      const j = await ask({ op: uid(), mode: 'expire', days: B.days }, true); take(j); B.exp = false;
      if (j.back) { const tell = () => OD.wlBack && OD.wlBack([], true); if (OD.wlBack) tell(); else document.addEventListener('DOMContentLoaded', tell, { once: true }); }
    }

    if (!v) return;                                                // the account has no bag yet
    if (same && v < rec.v) { B.set(KEY, null); if (!o.again) return round({ fresh: true, again: true }); return; } // older than what this device saw: join again, never remove
    if (same && v === rec.v && S !== B.S) { if (!B.show) return; }
    if (!alive()) return; // logged out meanwhile
    if (foreign) { // the customer before: gift lines, tickets and the gift card go too
      const c = await readCart(), ups = {};
      c.items.forEach((x) => { if (!B.own({ g: x.gift_card, p: x.properties })) ups[x.key] = 0; });
      cart = await post(OD.cartUpdateUrl + '.js', { updates: ups, attributes: { Gift: '', 'Gift to': '', 'Gift message': '', 'Gift from': '' }, note: '' });
      if (!isCart(cart)) cart = await readCart();
      B.set('od_gwp_choice', null);
    }
    const r = await apply(S, v, order, L, seq, cart || { items: [], item_count: -1 });
    if (r.changed || B.show) paint(r.cart);
    if (B.bought && o.boot) setTimeout(() => sync({ get: true, fresh: true }), 300); // tell the program about the order
    else if (r.late) push();
  }

  /* ---------- watch every bag request of the page ---------- */
  function push() { clearTimeout(timer); timer = setTimeout(() => { timer = 0; if (Date.now() - failAt > 15000) sync({}); }, 150); }
  function seen(cart) {
    cart.__seq = writes; cart.__t = Date.now(); last = cart;
    if (!alive()) return;
    const rec = B.rec(), L = B.map(lines(cart));
    if (rec && B.owner() === B.cid && rec.tok === tokenOf(cart) ? !B.none(B.diff(L, rec.pend ? B.plus(rec.base, rec.pend.d) : rec.base)) : !B.none(L)) push();
  }
  window.fetch = function (input, init) {
    let url = ''; try { url = String(typeof input === 'string' ? input : (input && (input.url || input.href)) || ''); } catch (e) { /* not ours */ }
    const write = /\/cart\/(add|change|update|clear)(\.js|\.json)?(\?|$)/.test(url), json = write || /\/cart(\.js|\.json)(\?|$)/.test(url);
    const section = !json && (/\/cart\?/.test(url) || /[?&](sections|section_id)=[^&]*(cart|gwp)/.test(url));
    if (!json && !section) return F(input, init);
    const go = () => {
      if (write) { writes++; busyWrites++; init = realKey(init); }
      const p = F(input, init);
      if (json) p.then((r) => {
        if (write) { busyWrites--; writes++; }
        if (!r.ok) return;
        const at = writes;
        return r.clone().json().then((c) => {
          if (isCart(c)) { if (at === writes) seen(c); }
          else if (write) setTimeout(() => { if (at === writes && !(last && last.__seq === at)) F(root + '.js', { cache: 'no-store', headers: { Accept: 'application/json' } }).then((x) => x.json()).then((c2) => { if (isCart(c2) && at === writes) seen(c2); }).catch(() => {}); }, 700);
        });
      }, () => { if (write) busyWrites--; }).catch(() => {});
      return p;
    };
    return B.wait ? B.wait.then(go) : go();
  };
  /* a button of a piece that was shown before it was in the cart: use the real line */
  function realKey(init) {
    if (!init || typeof init.body !== 'string' || init.body.indexOf('"bag:') < 0 || !last) return init;
    try {
      const b = JSON.parse(init.body), m = B.map(lines(last))[String(b.id).slice(4)];
      if (m && m.k[0]) { b.id = m.k[0][0]; return Object.assign({}, init, { body: JSON.stringify(b) }); }
    } catch (e) { /* send it as it is */ }
    return init;
  }

  /* ---------- the drawer shows the saved bag at once ---------- */
  function preview() {
    if (!B.show || !OD.cartDrawer) return;
    const items = [], list = {}; let total = 0;
    Object.keys(B.avail).forEach((i) => { list[i] = B.avail[i]; });
    for (const s in B.show) {
      const x = B.show[s], a = list[x.i]; if (!a) continue;
      total += a.pr * x.q;
      items.push({ key: 'bag:' + s, url: a.u, product_title: a.t, vendor: a.vd, image: a.im, quantity: x.q, handle: a.h, product_id: a.pid, variant_id: x.i, properties: x.p || {},
        product_has_only_default_variant: a.d, options_with_values: a.o, final_line_price: a.pr * x.q, original_line_price: a.pr * x.q });
    }
    OD.cartDrawer.render({ items, item_count: B.count, total_price: total, items_subtotal_price: total });
  }

  /* the shopper goes to pay: no device moves a piece to the wishlist for a day (snippets/bag-time.liquid) */
  OD.bagHold = () => { if (!off && alive()) F(URL_, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: JH, body: JSON.stringify({ op: uid(), mode: 'hold' }) }).catch(() => {}); };

  /* ---------- start ---------- */
  sync({ boot: true }).then(() => {
    if (B.show) fail(); else if (B.done) B.done();
    // the page can be a moment behind the account: ask once a minute at most
    const rec = B.rec();
    if (!off && rec && Date.now() - asked > 60000 && Date.now() - (B.get('od_bag_asked') || 0) > 60000) { B.set('od_bag_asked', Date.now()); setTimeout(() => sync({ get: true }), 1500); }
  });
  document.addEventListener('DOMContentLoaded', preview, { once: true });
  const back = () => {
    if (!alive()) { if (document.visibilityState === 'visible') readCart().then(paint).catch(() => {}); return; } // logged out in another tab: show the cart as it is now
    if (document.visibilityState === 'visible' && !off && Date.now() - asked > 3000 && Date.now() - failAt > 15000) sync({ get: true, fresh: true });
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') back();
    else if (timer) { clearTimeout(timer); timer = 0; sync({}); } // phone put away right after a change: send it now
  });
  window.addEventListener('pageshow', (e) => { if (e.persisted) { leaving = 0; back(); } });

  /* ---------- Sign Out: a change that is still on its way is sent first (2 seconds at most) ---------- */
  let leaving = 0;
  const now = () => B.map(last && last.__seq === writes ? lines(last) : B.cart);
  function unsent() {
    if (off || !alive()) return false;
    if (timer || busyWrites || active || (B.raw() || {}).hold || (writes && !(last && last.__seq === writes))) return true;
    const rec = B.rec(), L = now();
    return rec ? !!rec.pend || (rec.tok === B.token() && !B.none(B.diff(L, rec.base))) : !B.none(L);
  }
  async function flush() {
    for (let n = 0; busyWrites && n < 40; n++) await new Promise((ok) => setTimeout(ok, 50));
    clearTimeout(timer); timer = 0;
    await sync({ fresh: true });
  }
  function keep() { /* never saved at all (no answer yet): kept in this browser for the next sign-in, and marked so the next page empties the cart */
    const L = now(), f = B.other(L), mine = f || L; if (off || !alive() || B.rec() || B.none(mine)) return;
    B.set(KEY, { gone: 1, tok: B.token(), base: slim(L), hold: ((B.raw() || {}).hold || []).concat({ op: uid(), mode: 'join', items: wire(mine) }) });
    B.set('od_bag_owner', B.cid);
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[data-acct-logout]');
    if (!a || leaving === 2 || e.button || e.metaKey || e.ctrlKey || e.shiftKey || (!leaving && !unsent())) return;
    e.preventDefault(); if (leaving) return;
    leaving = 1; a.setAttribute('aria-busy', 'true');
    Promise.race([flush(), new Promise((ok) => setTimeout(ok, 2000))]).catch(() => {}).then(() => { keep(); leaving = 2; a.removeAttribute('aria-busy'); a.click(); });
  }, true);
  B.sync = sync;
})();
