/* Omarieden returns and exchanges portal. Page: sections/od-returns-portal.liquid.
   Talks to the Cloudflare program omarieden-returns through the Shopify App Proxy (/apps/returns/...).
   v2 (3 Dec 2026): three steps (your order -> your pieces -> review) + done. The new size / colour is
   picked in a side drawer (same look as the quick view). Panels open in place, no full redraws. */
(function () {
  var root = document.querySelector('[data-rx-root]');
  if (!root) return;
  var RTL = root.getAttribute('data-rx-rtl') === 'true';
  var PROXY = root.getAttribute('data-rx-proxy') || '/apps/returns';
  var HOME = root.getAttribute('data-rx-close') || '/';
  var view = root.querySelector('[data-rx-view]');
  var subEl = root.querySelector('[data-rx-sub]');
  var stepsEl = root.querySelector('[data-rx-steps]');
  var SYM = root.querySelector('[data-rx-sar]'); SYM = SYM ? SYM.innerHTML.trim() : 'SAR ';   /* riyal symbol (theme.js may load later) */

  var EN = {
    steps: ['Your order', 'Your pieces', 'Review'],
    orderOf: 'Order {n}', stepOf: 'Step {i} of 3',
    pickOrder: 'Which order is this about?', pickOrderSub: 'Pieces can be returned or exchanged within 30 days of delivery.',
    until: 'Eligible until {d}', closed: 'Return period has ended', notShipped: 'Not yet shipped', nothingLeft: 'Already returned',
    piece: '1 piece', pieces_n: '{n} pieces',
    noOrders: 'There are no orders to return on your account yet.',
    pieces: 'What would you like to do?', piecesSub: 'Choose for each piece. Anything you keep stays with you.',
    keep: 'Keep', ret: 'Return', exch: 'Exchange',
    why: 'Tell us why', note: 'Add a note for our team (optional)',
    reasons: { too_small: 'Too small', too_big: 'Too large', not_as_described: 'Not as pictured', damaged: 'Arrived damaged', wrong_item: 'Wrong piece received', changed_mind: 'Changed my mind', other: 'Other' },
    choose: 'Choose your new size or colour', edit: 'Edit', newPiece: 'Your new piece',
    reviewBtn: 'Review request',
    needOne: 'Choose Return or Exchange for at least one piece.', needReason: 'Tell us why, so we can help.', needPick: 'Choose your new size or colour.',
    drwEyebrow: 'Exchange', drwTitle: 'Choose your new piece', drwFor: 'In place of {v} · paid {p}',
    color: 'Colour', size: 'Size', onlyStock: 'Showing what is available now.',
    noStock: 'This piece is not available in another size or colour at the moment. You are welcome to return it instead.',
    selectSize: 'Select a size', confirm: 'Confirm my selection', close: 'Close',
    toPay: 'Difference of {p}', back: '{p} back to you', same: 'No difference to pay',
    payNote: 'A difference of {p}, paid securely by link once you send your request. We collect your piece and deliver the new one together.',
    backNote: '{p} will be refunded to your original payment method once your piece is with us.',
    sameNote: 'No difference to pay. We collect your piece and deliver the new one together.',
    review: 'Review your request', returning: 'Returning', inExchange: 'In exchange for',
    refund: 'Refund to your original payment', toPayTotal: 'Difference to pay', none: 'None',
    pickup: 'Complimentary collection from your address in Al Khobar. Outside Al Khobar, we will email you the return instructions.',
    send: 'Submit request', sending: 'Submitting',
    done: 'Your request is with us', doneRef: 'Reference {r}. A confirmation is on its way to your inbox.',
    doneRet: 'We will let you know as soon as your return has been reviewed.',
    doneEx: 'We will be in touch shortly to arrange the collection and delivery of your new piece.',
    payLink: 'The payment link for the difference is in your inbox.', payLater: 'We will email you a secure payment link for the difference.',
    testNote: 'Test mode: nothing was created in Shopify.', home: 'Continue shopping', another: 'Start another request',
    err: { login: 'Please sign in again.', closed: 'The return period for this order has ended.', not_yours: 'This order is not on your account.', unavailable: 'That size has just sold out. Please choose another.', rate: 'Too many requests. Please try again in an hour.', server: 'Something went wrong. Please try again.', not_returnable: 'This piece can no longer be returned.', off: 'Online returns are paused for now. Please contact us.', signature: 'Please reload the page.', not_allowed: 'Exchanges are for another size or colour of the same piece.' }
  };
  var AR = {
    steps: ['طلبك', 'قطعك', 'المراجعة'],
    orderOf: 'الطلب {n}', stepOf: 'الخطوة {i} من 3',
    pickOrder: 'أي طلب تودّ إرجاع قطعه أو استبدالها؟', pickOrderSub: 'يمكن إرجاع القطع أو استبدالها خلال 30 يومًا من الاستلام.',
    until: 'متاح حتى {d}', closed: 'انتهت مدة الإرجاع', notShipped: 'لم يُشحن بعد', nothingLeft: 'تم إرجاعه',
    piece: 'قطعة واحدة', pieces_n: '{n} قطع',
    noOrders: 'لا توجد في حسابك طلبات قابلة للإرجاع حاليًا.',
    pieces: 'ماذا تودّ أن تفعل؟', piecesSub: 'اختر لكل قطعة على حدة. ما تحتفظ به يبقى معك.',
    keep: 'احتفاظ', ret: 'إرجاع', exch: 'استبدال',
    why: 'أخبرنا بالسبب', note: 'أضف ملاحظة لفريقنا (اختياري)',
    reasons: { too_small: 'المقاس صغير', too_big: 'المقاس كبير', not_as_described: 'مختلفة عن الصور', damaged: 'وصلت تالفة', wrong_item: 'وصلتني قطعة أخرى', changed_mind: 'غيّرت رأيي', other: 'سبب آخر' },
    choose: 'اختر مقاسك أو لونك الجديد', edit: 'تعديل', newPiece: 'قطعتك الجديدة',
    reviewBtn: 'مراجعة الطلب',
    needOne: 'اختر الإرجاع أو الاستبدال لقطعة واحدة على الأقل.', needReason: 'أخبرنا بالسبب لنتمكّن من خدمتك.', needPick: 'اختر مقاسك أو لونك الجديد.',
    drwEyebrow: 'استبدال', drwTitle: 'اختر قطعتك الجديدة', drwFor: 'بدلًا من {v} · المدفوع {p}',
    color: 'اللون', size: 'المقاس', onlyStock: 'نعرض المتوفّر حاليًا فقط.',
    noStock: 'هذه القطعة غير متوفرة حاليًا بمقاس أو لون آخر. يسعدنا أن تُرجعها بدلًا من ذلك.',
    selectSize: 'اختر المقاس', confirm: 'تأكيد اختياري', close: 'إغلاق',
    toPay: 'فرق {p}', back: '{p} تُعاد إليك', same: 'لا يوجد فرق للدفع',
    payNote: 'فرق {p} يُدفع عبر رابط آمن بعد إرسال طلبك. نستلم قطعتك ونسلّمك الجديدة في الزيارة نفسها.',
    backNote: 'يُعاد {p} إلى وسيلة الدفع الأصلية فور وصول قطعتك إلينا.',
    sameNote: 'لا يوجد فرق للدفع. نستلم قطعتك ونسلّمك الجديدة في الزيارة نفسها.',
    review: 'راجع طلبك', returning: 'ستُرجع', inExchange: 'بدلًا منها',
    refund: 'المبلغ المُعاد إلى وسيلة الدفع الأصلية', toPayTotal: 'الفرق المطلوب', none: 'لا يوجد',
    pickup: 'نستلم القطع من عنوانك في الخبر مجانًا. خارج الخبر، نرسل لك تعليمات الإرجاع عبر البريد الإلكتروني.',
    send: 'إرسال الطلب', sending: 'جارٍ الإرسال',
    done: 'وصلنا طلبك', doneRef: 'رقم الطلب {r}. أرسلنا تأكيدًا إلى بريدك الإلكتروني.',
    doneRet: 'سنبلغك فور مراجعة طلب الإرجاع.',
    doneEx: 'سنتواصل معك قريبًا لترتيب استلام قطعتك وتسليم الجديدة.',
    payLink: 'رابط دفع الفرق في بريدك الإلكتروني.', payLater: 'سنرسل لك رابط دفع آمنًا للفرق عبر البريد الإلكتروني.',
    testNote: 'وضع التجربة: لم يُنشأ أي شيء في Shopify.', home: 'متابعة التسوق', another: 'طلب جديد',
    err: { login: 'سجّل الدخول مرة أخرى.', closed: 'انتهت مدة الإرجاع لهذا الطلب.', not_yours: 'هذا الطلب ليس في حسابك.', unavailable: 'نفد هذا المقاس للتو. اختر مقاسًا آخر.', rate: 'طلبات كثيرة. حاول مرة أخرى بعد ساعة.', server: 'حدث خطأ. حاول مرة أخرى.', not_returnable: 'لم يعد بالإمكان إرجاع هذه القطعة.', off: 'الإرجاع عبر الموقع متوقف مؤقتًا. تواصل معنا.', signature: 'أعد تحميل الصفحة.', not_allowed: 'الاستبدال متاح بمقاس أو لون آخر من القطعة نفسها.' }
  };
  var T = RTL ? AR : EN;
  var REASON_ORDER = ['too_small', 'too_big', 'not_as_described', 'damaged', 'wrong_item', 'changed_mind', 'other'];

  var S = { step: 'orders', orders: null, order: null, ch: {}, cur: null, pdp: null, sel: {}, busy: false };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(s, o) { return String(s).replace(/\{(\w)\}/g, function (m, k) { return o[k] == null ? m : RTL && /^#/.test(o[k]) ? '\u2066' + o[k] + '\u2069' : o[k]; }); }
  function num(n) { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function rial(n) { return '<span class="od-rx__amt" data-cur-skip>' + SYM + num(n) + '</span>'; }   /* HTML: symbol and number stay together, always the riyals that were charged */
  function fmtH(s, o) { var h = {}, k; for (k in o) h[k] = k === 'p' ? o[k] : esc(o[k]); return fmt(esc(s), h); }   /* HTML: {p} is an amount from rial() */
  /* thin ring in the place of the text (.od-ring: theme-shopify.css); the text stays for screen readers */
  function ring(b) { if (b.querySelector('.od-ring')) return; var r = document.createElement('span'); r.className = 'od-ring'; r.setAttribute('aria-hidden', 'true'); r.style.color = getComputedStyle(b).color; b.classList.add('od-rx-ringing'); b.setAttribute('aria-busy', 'true'); b.appendChild(r); }
  function date(iso, y) { try { var o = { day: 'numeric', month: 'short' }; if (y) o.year = 'numeric'; return new Date(iso).toLocaleDateString(RTL ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', o); } catch (e) { return iso; } }
  function img(u, w) { if (!u) return ''; return u + (u.indexOf('?') > -1 ? '&' : '?') + 'width=' + (w || 400); }
  function isColour(n) { return /colou?r|اللون|لون/i.test(n || ''); }
  function optText(opts) { return (opts || []).map(function (o) { return o.value; }).join(' · '); }
  function swatch(v) { return (window.OD && OD.swatchColor) ? OD.swatchColor(v) : String(v).toLowerCase(); }
  function thumb(u, cls, w) { return u ? '<img class="' + cls + '" src="' + esc(img(u, w || 160)) + '" alt="" loading="lazy">' : '<span class="' + cls + ' od-rx__ph"></span>'; }
  function item(fli) { return (S.order.items || []).filter(function (i) { return i.fli === fli; })[0]; }
  function diff(d) { d = Math.round(d * 100) / 100; return d; }

  function api(path, opts) {
    return fetch(PROXY + path, Object.assign({ credentials: 'same-origin', headers: { 'accept': 'application/json', 'content-type': 'application/json' } }, opts || {}))
      .then(function (r) { return r.json().catch(function () { return { error: 'server' }; }); })
      .catch(function () { return { error: 'server' }; });
  }
  function errText(code) { return T.err[code] || T.err.server; }

  /* ---------- header ---------- */
  function bar() {
    var idx = { orders: 0, pieces: 1, review: 2, done: 3 }[S.step];
    var bits = [];
    if (S.order) bits.push(fmt(T.orderOf, { n: S.order.name }));
    if (idx < 3) bits.push(fmt(T.stepOf, { i: idx + 1 }));
    subEl.textContent = bits.join(' · ');
    if (S.step === 'done') { stepsEl.hidden = true; return; }
    stepsEl.hidden = false;
    if (!stepsEl.firstChild) {
      stepsEl.innerHTML = '<div class="od-rx__rail">' + T.steps.map(function (s) { return '<div class="od-rx__railstep"><span></span><i aria-hidden="true"></i><em>' + esc(s) + '</em></div>'; }).join('') + '</div>';
    }
    stepsEl.querySelectorAll('.od-rx__railstep').forEach(function (el, i) { el.classList.toggle('is-on', i <= idx); el.classList.toggle('is-cur', i === idx); if (i === idx) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current'); });
  }

  /* ---------- view switch with a soft fade ---------- */
  function show(html, after) {
    var box = document.createElement('div');
    box.className = 'od-rx-v';
    box.innerHTML = html;
    view.innerHTML = '';
    view.appendChild(box);
    if (after) after(box);
    var top = root.getBoundingClientRect().top + window.pageYOffset;
    if (window.pageYOffset > top + 4) window.scrollTo({ top: top, behavior: 'smooth' });
  }
  function go(step) { S.step = step; bar(); ({ orders: renderOrders, pieces: renderPieces, review: renderReview, done: renderDone })[step](); }

  /* ---------- step 1: orders ---------- */
  function loadOrders() {
    api('/orders').then(function (j) {
      if (j.error) { show('<p class="od-rx__err" role="alert">' + esc(errText(j.error)) + '</p>'); return; }
      S.orders = j.orders || [];
      var want = new URLSearchParams(location.search).get('order');
      if (want) { var o = S.orders.filter(function (x) { return x.name.replace('#', '') === want.replace('#', '') && x.open; })[0]; if (o) { S.order = o; return go('pieces'); } }
      go('orders');
    });
  }
  function renderOrders() {
    var list = (S.orders || []).slice().sort(function (a, b) { return (b.open ? 1 : 0) - (a.open ? 1 : 0); });
    var h = '<h2 class="od-rx__h2">' + esc(T.pickOrder) + '</h2><p class="od-rx__p od-rx__p--mut">' + esc(T.pickOrderSub) + '</p>';
    if (!list.length) h += '<p class="od-rx__p">' + esc(T.noOrders) + '</p>';
    list.forEach(function (o) {
      var items = o.items || [], n = items.length;
      var st = o.open ? fmt(T.until, { d: date(o.until) }) : (o.why === 'not_shipped' ? T.notShipped : o.why === 'nothing_left' ? T.nothingLeft : T.closed);
      var pics = items.slice(0, 3).map(function (it) { return thumb(it.image, 'od-rx__ostack-i', 120); }).join('');
      h += '<button type="button" class="od-rx__order' + (o.open ? '' : ' is-off') + '"' + (o.open ? ' data-rx-order="' + esc(o.id) + '"' : ' disabled') + '>' +
        '<span class="od-rx__ostack">' + (pics || '<span class="od-rx__ostack-i od-rx__ph"></span>') + '</span>' +
        '<span class="od-rx__otx"><b>' + esc(fmt(T.orderOf, { n: o.name })) + '</b><span>' + esc(date(o.date, true)) + (n ? ' · ' + esc(n === 1 ? T.piece : many(n, 'قطعتان', T.pieces_n, '{n} قطعة')) : '') + '</span><em class="' + (o.open ? 'is-ok' : '') + '">' + esc(st) + '</em></span>' +
        (o.open ? '<svg class="od-rx__chev" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '') + '</button>';
    });
    show(h, function (box) {
      box.querySelectorAll('[data-rx-order]').forEach(function (b) { b.onclick = function () { S.order = S.orders.filter(function (o) { return o.id === b.getAttribute('data-rx-order'); })[0]; S.ch = {}; go('pieces'); }; });
    });
  }

  /* ---------- step 2: pieces (easier version: tick first, then return / exchange, reason in a drop-down) ---------- */
  var X = { title: 'Select your pieces', sub: 'Choose the pieces you wish to return or exchange. The rest remain with you.', what: 'What would you like?', retSub: 'For a refund', exSub: 'For a new size or colour',
    reason: 'Reason', pickReason: 'Select a reason', addNote: 'Add a note for our team', none: 'No pieces selected', one: '1 piece selected', many: '{n} pieces selected', refund: 'Your refund {p}', diff: 'Difference {p}', same: 'No difference to pay',
    needOne: 'Please select at least one piece.', needAct: 'Please choose a return or an exchange for this piece.' };
  if (RTL) {
    X = { title: 'اختر قطعك', sub: 'حدّد القطع التي ترغب في إرجاعها أو استبدالها، وتبقى بقية القطع معك.', what: 'نوع الطلب', retSub: 'لاسترداد المبلغ', exSub: 'بمقاس أو لون آخر',
      reason: 'السبب', pickReason: 'اختر السبب', addNote: 'أضف ملاحظة لفريقنا', none: 'لم تُحدَّد أي قطعة', one: 'قطعة واحدة محددة', two: 'قطعتان محددتان', many: '{n} قطع محددة', lots: '{n} قطعة محددة', refund: 'المبلغ المسترد {p}', diff: 'الفرق {p}', same: 'لا يوجد فرق للدفع',
      needOne: 'يُرجى اختيار قطعة واحدة على الأقل.', needAct: 'يُرجى اختيار الإرجاع أو الاستبدال لهذه القطعة.' };
    T.pickOrder = 'اختر طلبك'; T.returning = 'القطعة المُعادة'; T.inExchange = 'القطعة الجديدة'; T.refund = 'المبلغ المسترد إلى وسيلة الدفع الأصلية'; T.back = 'يُعاد إليك {p}';
  }
  function many(n, two, few, lots) { return RTL ? (n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? fmt(few, { n: n }) : fmt(lots, { n: n })) : fmt(few, { n: n }); }
  var TICK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.4"/></svg>';
  var CHEV = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="1.5"/></svg>';
  function renderPieces() {
    var h = '<h2 class="od-rx__h2">' + esc(X.title) + '</h2><p class="od-rx__p od-rx__p--mut">' + esc(X.sub) + '</p>';
    S.order.items.forEach(function (it, i) {
      var c = S.ch[it.fli] || (S.ch[it.fli] = { action: 'keep', on: S.order.items.length === 1 });
      h += '<div class="od-rx__piece od-rx__piece--sel' + (c.on ? ' is-on' : '') + '" data-rx-piece="' + esc(it.fli) + '">' +
        '<button type="button" class="od-rx__pick" role="checkbox" aria-checked="' + !!c.on + '" data-rx-sel><span class="od-rx__box">' + TICK + '</span>' + thumb(it.image, 'od-rx__thumb') +
        '<span class="od-rx__pctx"><small>' + esc(it.vendor) + '</small><b>' + esc(it.title) + '</b><span>' + esc(optText(it.options)) + '</span><span>' + rial(it.paid) + '</span></span></button>' +
        '<div class="od-rx__more' + (c.on ? ' is-open' : '') + '"' + (c.on ? '' : ' inert') + '><div class="od-rx__morein" data-rx-more></div></div></div>';
    });
    h += '<div class="od-rx__actions od-rx__actions--sum"><p class="od-rx__tot" aria-live="polite"><b data-rx-n></b><span data-rx-t></span></p><div><p class="od-rx__err" role="alert" data-rx-msg></p><button type="button" class="od-rx__btn" data-rx-next>' + esc(T.reviewBtn) + '</button></div></div>';
    show(h, function (box) {
      box.querySelectorAll('[data-rx-piece]').forEach(function (p) { fillMore(p); bindPiece(p); });
      box.querySelector('[data-rx-next]').onclick = next; total();
    });
  }
  function fold(open, html) { return '<div class="od-rx__more' + (open ? ' is-open' : '') + '"' + (open ? '' : ' inert') + '><div class="od-rx__morein">' + html + '</div></div>'; }
  function fillMore(p) {
    var fli = p.getAttribute('data-rx-piece'), it = item(fli), c = S.ch[fli], act = c.action !== 'keep' ? c.action : '';
    var acts = [['return', T.ret, X.retSub]].concat(it.exchangeable ? [['exchange', T.exch, X.exSub]] : []);
    var h = '<div class="od-rx__seg" role="radiogroup" aria-label="' + esc(X.what) + '">' + acts.map(function (a) { return '<button type="button" role="radio" data-rx-act="' + a[0] + '" aria-checked="' + (act === a[0]) + '" class="' + (act === a[0] ? 'is-on' : '') + '"><b>' + esc(a[1]) + '</b><small>' + esc(a[2]) + '</small></button>'; }).join('') + '</div>';
    var r = '<p class="od-rx__lbl" id="l' + esc(fli) + '">' + esc(X.reason) + '</p><div class="od-rx__dd" data-rx-dd><button type="button" class="od-rx__ddb' + (c.reason ? '' : ' is-empty') + '" aria-expanded="false" data-rx-ddb><span>' + esc(c.reason ? T.reasons[c.reason] : X.pickReason) + '</span>' + CHEV + '</button>' +
      fold(false, '<div class="od-rx__ddl" role="listbox" aria-labelledby="l' + esc(fli) + '">' + REASON_ORDER.map(function (k) { return '<button type="button" role="option" aria-selected="' + (c.reason === k) + '" data-rx-reason="' + k + '"><span>' + esc(T.reasons[k]) + '</span>' + TICK + '</button>'; }).join('') + '</div>') + '</div><div data-rx-last></div>';
    p.querySelector('[data-rx-more]').innerHTML = h + '<div data-rx-r>' + fold(!!act, r) + '</div>';
    fillLast(p);
  }
  function fillLast(p) {
    var fli = p.getAttribute('data-rx-piece'), it = item(fli), c = S.ch[fli], h = '';
    if (!c.reason && !c.pick) h = '';
    else if (c.action === 'exchange') {
      if (c.pick) {
        var d = diff(c.pick.price - it.paid);
        h = '<div class="od-rx__picked">' + thumb(c.pick.image, 'od-rx__picked-i', 120) + '<div><small>' + esc(T.newPiece) + '</small><b>' + esc(c.pick.variantTitle) + '</b><span>' + (d > 0 ? fmtH(T.toPay, { p: rial(d) }) : d < 0 ? fmtH(T.back, { p: rial(-d) }) : esc(T.same)) + '</span></div><button type="button" class="od-rx__link" data-rx-pick>' + esc(T.edit) + '</button></div>';
      } else h = '<button type="button" class="od-rx__btn od-rx__btn--line" data-rx-pick>' + esc(T.choose) + '</button>';
    } else if (c.action === 'return') h = c.note || c.noteOpen || c.reason === 'other' ? '<textarea class="od-rx__ta" rows="2" maxlength="300" placeholder="' + esc(T.note) + '" data-rx-note>' + esc(c.note || '') + '</textarea>' : '<button type="button" class="od-rx__link" data-rx-addnote>' + esc(X.addNote) + '</button>';
    p.querySelector('[data-rx-last]').innerHTML = h;
    total();
  }
  function flip(el, on) { el.classList.toggle('is-open', on); el.inert = !on; }
  function dd(p, on) { var d = p.querySelector('[data-rx-dd]'); if (!d) return; d.classList.toggle('is-open', on); d.querySelector('[data-rx-ddb]').setAttribute('aria-expanded', on); flip(d.querySelector('.od-rx__more'), on); }
  function total() {
    var n = 0, net = 0, t = '', ready = true;
    S.order.items.forEach(function (it) { var c = S.ch[it.fli]; if (!c || !c.on) return; n++; if (c.action === 'return') net -= it.paid; else if (c.action === 'exchange' && c.pick) net += diff(c.pick.price - it.paid); else ready = false; });
    if (n && ready) t = net < 0 ? fmtH(X.refund, { p: rial(-net) }) : net > 0 ? fmtH(X.diff, { p: rial(net) }) : esc(X.same);
    var a = view.querySelector('[data-rx-n]'); if (!a) return;
    a.textContent = !n ? X.none : n === 1 ? X.one : many(n, X.two, X.many, X.lots); view.querySelector('[data-rx-t]').innerHTML = t;
  }
  function bindPiece(p) {
    var fli = p.getAttribute('data-rx-piece');
    p.addEventListener('click', function (e) {
      var c = S.ch[fli], b;
      if ((b = e.target.closest('[data-rx-sel]'))) {
        c.on = !c.on; if (!c.on) { c.last = c.action; c.action = 'keep'; } else if (c.last && c.last !== 'keep') c.action = c.last;
        if (c.on) fillMore(p); else dd(p, false);
        p.classList.toggle('is-on', c.on); b.setAttribute('aria-checked', c.on);
        requestAnimationFrame(function () { flip(p.querySelector('.od-rx__more'), c.on); }); msg(''); total(); return;
      }
      if ((b = e.target.closest('[data-rx-act]'))) {
        c.action = b.getAttribute('data-rx-act');
        p.querySelectorAll('[data-rx-act]').forEach(function (x) { var on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', on); });
        fillLast(p); flip(p.querySelector('[data-rx-r] > .od-rx__more'), true); if (!c.reason) setTimeout(function () { dd(p, true); }, 250); msg(''); return;
      }
      if (e.target.closest('[data-rx-ddb]')) { dd(p, !p.querySelector('[data-rx-dd]').classList.contains('is-open')); return; }
      if ((b = e.target.closest('[data-rx-reason]'))) {
        c.reason = b.getAttribute('data-rx-reason'); var t = p.querySelector('[data-rx-ddb]');
        t.classList.remove('is-empty'); t.firstChild.textContent = T.reasons[c.reason];
        p.querySelectorAll('[data-rx-reason]').forEach(function (x) { x.setAttribute('aria-selected', x === b); });
        t.focus({ preventScroll: true }); dd(p, false); fillLast(p); msg(''); return;
      }
      if (e.target.closest('[data-rx-addnote]')) { c.noteOpen = true; fillLast(p); p.querySelector('[data-rx-note]').focus({ preventScroll: true }); return; }
      if (e.target.closest('[data-rx-pick]')) openDrawer(fli);
    });
    p.addEventListener('keydown', function (e) { if (e.key === 'Escape') dd(p, false); });
    p.addEventListener('input', function (e) { if (e.target.hasAttribute('data-rx-note')) S.ch[fli].note = e.target.value; });
  }
  function msg(t) { var m = view.querySelector('[data-rx-msg]'); if (m) m.textContent = t; }
  function next() {
    var on = Object.keys(S.ch).filter(function (f) { return S.ch[f].on; });
    var bad = function (f, t) { msg(t); var el = view.querySelector('[data-rx-piece="' + f + '"]'); el.classList.remove('is-shake'); void el.offsetWidth; el.classList.add('is-shake'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    if (!on.length) return msg(X.needOne);
    for (var i = 0; i < on.length; i++) { var c = S.ch[on[i]];
      if (c.action === 'keep') return bad(on[i], X.needAct);
      if (!c.reason) { dd(view.querySelector('[data-rx-piece="' + on[i] + '"]'), true); return bad(on[i], T.needReason); }
      if (c.action === 'exchange' && !c.pick) return bad(on[i], T.needPick); }
    go('review');
  }
  function refreshPiece(fli) { var p = view.querySelector('[data-rx-piece="' + fli + '"]'); if (p) fillLast(p); msg(''); }

  /* ---------- exchange drawer ---------- */
  var drw, shade, lastFocus;
  function buildDrawer() {
    if (drw) return;
    shade = document.createElement('div'); shade.className = 'od-rx-shade';
    drw = document.createElement('aside'); drw.className = 'od-rx-drw'; drw.setAttribute('role', 'dialog'); drw.setAttribute('aria-modal', 'true'); drw.setAttribute('aria-labelledby', 'od-rx-drw-t');
    drw.innerHTML = '<div class="od-rx-drw__head"><div><small>' + esc(T.drwEyebrow) + '</small><h2 id="od-rx-drw-t">' + esc(T.drwTitle) + '</h2></div><button type="button" class="od-rx__icon" data-rx-x aria-label="' + esc(T.close) + '"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></div><div class="od-rx-drw__body" data-rx-db></div><div class="od-rx-drw__foot" data-rx-df></div>';
    root.appendChild(shade); root.appendChild(drw);
    shade.onclick = closeDrawer;
    drw.querySelector('[data-rx-x]').onclick = closeDrawer;
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drw.classList.contains('is-open')) closeDrawer(); });
    drw.addEventListener('click', onDrawerClick);
  }
  function openDrawer(fli) {
    buildDrawer();
    lastFocus = document.activeElement;
    S.cur = fli; S.pdp = null; S.sel = {}; S.gal = 0;
    var it = item(fli);
    var body = drw.querySelector('[data-rx-db]');
    body.innerHTML = '<p class="od-rx-drw__for">' + fmtH(T.drwFor, { v: optText(it.options), p: rial(it.paid) }) + '</p><span class="od-skel od-rx-drw__sk1"></span><span class="od-skel od-rx-drw__sk2"></span><span class="od-skel od-rx-drw__sk3"></span>';
    drw.querySelector('[data-rx-df]').innerHTML = '';
    document.documentElement.classList.add('od-rx-lock');
    requestAnimationFrame(function () { shade.classList.add('is-open'); drw.classList.add('is-open'); drw.querySelector('[data-rx-x]').focus({ preventScroll: true }); });
    var prev = S.ch[fli] && S.ch[fli].pick;
    api('/product?order=' + encodeURIComponent(S.order.id) + '&line=' + encodeURIComponent(fli)).then(function (j) {
      if (S.cur !== fli) return;
      if (j.error) { body.innerHTML = '<p class="od-rx__err" role="alert">' + esc(errText(j.error)) + '</p>'; return; }
      S.pdp = j.product;
      var colOpt = colourOpt();
      if (prev) { (prev.options || []).forEach(function (o) { if (colOpt && o.name === colOpt.name) S.sel.color = o.value; else S.sel.size = o.value; }); }
      else if (colOpt) { var cur = (it.options || []).filter(function (o) { return o.name === colOpt.name; })[0]; if (cur) S.sel.color = cur.value; }
      paintDrawer(true);
    });
  }
  function closeDrawer() {
    if (!drw) return;
    drw.classList.remove('is-open'); shade.classList.remove('is-open');
    document.documentElement.classList.remove('od-rx-lock');
    S.cur = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  function colourOpt() { return (S.pdp.options || []).filter(function (o) { return isColour(o.name); })[0]; }
  function sizeOpt() { return (S.pdp.options || []).filter(function (o) { return !isColour(o.name) && !(o.values.length === 1 && o.values[0] === 'Default Title'); })[0]; }
  function val(v, name) { var o = (v.options || []).filter(function (x) { return x.name === name; })[0]; return o ? o.value : null; }
  function state() {
    var it = item(S.cur), p = S.pdp, colOpt = colourOpt(), szOpt = sizeOpt(), mine = it.options || [];
    var av = p.variants.filter(function (v) { return v.available && !(mine.length && mine.every(function (o) { return val(v, o.name) === o.value; })); });
    var cols = colOpt ? colOpt.values.filter(function (c) { return av.some(function (v) { return val(v, colOpt.name) === c; }); }) : [];
    if (colOpt && cols.indexOf(S.sel.color) < 0) S.sel.color = cols[0];
    var inCol = av.filter(function (v) { return !colOpt || val(v, colOpt.name) === S.sel.color; });
    var sizes = szOpt ? szOpt.values.filter(function (s) { return inCol.some(function (v) { return val(v, szOpt.name) === s; }); }) : [];
    if (szOpt && sizes.indexOf(S.sel.size) < 0) S.sel.size = null;
    if (szOpt && sizes.length === 1) S.sel.size = sizes[0];
    var chosen = szOpt ? (S.sel.size ? inCol.filter(function (v) { return val(v, szOpt.name) === S.sel.size; })[0] : null) : inCol[0];
    var showV = chosen || inCol[0] || av[0] || p.variants[0];
    var alt = null;
    if (showV && showV.media) { var m0 = p.media.filter(function (m) { return m.id === showV.media; })[0]; alt = m0 ? m0.alt : null; }
    var gal = p.media.filter(function (m) { return alt && m.alt === alt; });
    if (!gal.length) gal = p.media.slice();
    return { it: it, p: p, colOpt: colOpt, szOpt: szOpt, av: av, cols: cols, sizes: sizes, chosen: chosen, showV: showV, gal: gal };
  }
  function paintDrawer(first) {
    var z = state(), it = z.it, p = z.p, body = drw.querySelector('[data-rx-db]'), foot = drw.querySelector('[data-rx-df]');
    var price = z.showV ? z.showV.price : 0, d = diff(price - it.paid);
    var keepScroll = body.scrollTop;
    var h = '<p class="od-rx-drw__for">' + fmtH(T.drwFor, { v: optText(it.options), p: rial(it.paid) }) + '</p>';
    h += '<div class="od-rx-drw__gal">' + (z.gal.length ? z.gal.map(function (m) { return '<img src="' + esc(img(m.url, 700)) + '" alt="' + esc(m.alt || '') + '">'; }).join('') : '<span class="od-rx__ph"></span>') + '</div>';
    h += '<div class="_ProductDetails_1fx6h_36 od-rx-det"><div class="_ProductBrand_1fx6h_141"><h2>' + esc(p.vendor) + '</h2></div><div class="_ProductTitle_1fx6h_156"><h1>' + esc(p.title) + '</h1></div>' +
      '<div class="_ProductPrice_1fx6h_203"><p><span>' + rial(price) + '</span>' + (z.showV && z.showV.compare && z.showV.compare > price ? ' <span class="od-rx-det__was">' + rial(z.showV.compare) + '</span>' : '') + '</p></div>';
    if (!z.av.length) {
      h += '<p class="od-rx__note">' + esc(T.noStock) + '</p></div>';
      body.innerHTML = h; foot.innerHTML = ''; return;
    }
    if (z.colOpt) {
      h += '<div class="_ColorSection_1fx6h_79"><div class="_Title_1fx6h_88"><h3>' + esc(T.color) + ': <span>' + esc(S.sel.color || '') + '</span></h3></div><div class="_ColorList_1fx6h_79">' +
        z.cols.map(function (c) { return '<button type="button" title="' + esc(c) + '" aria-label="' + esc(c) + '" aria-pressed="' + (c === S.sel.color) + '" class="_colorButton_a8uha_30 _colorsCircle_1fx6h_542 od-rx-sw" data-rx-col="' + esc(c) + '"><div class="' + (c === S.sel.color ? '_selected_a8uha_45' : '') + '"><span class="_circle_a8uha_38" style="background:' + esc(swatch(c)) + '"></span></div></button>'; }).join('') + '</div></div>';
    }
    if (z.szOpt) {
      h += '<div class="_SizeSection_1fx6h_113"><div class="_Title_1fx6h_88"><h3>' + esc(T.size) + ': <span>' + esc(S.sel.size || '') + '</span></h3></div><div class="_SizeList_1fx6h_113">' +
        z.sizes.map(function (s) { return '<button type="button" class="_SizeButton_j1gah_30 od-rx-sz" aria-pressed="' + (s === S.sel.size) + '" data-rx-size="' + esc(s) + '"><div class="_wrapper_j1gah_59 ' + (s === S.sel.size ? '_selected_j1gah_66' : '') + '"><span class="_square_j1gah_39">' + esc(s) + '</span></div></button>'; }).join('') + '</div></div>';
    }
    h += '<p class="od-rx-drw__hint">' + esc(T.onlyStock) + '</p></div>';
    body.innerHTML = h;
    if (!first) body.scrollTop = keepScroll;
    foot.innerHTML = '<button type="button" class="od-rx__btn od-rx__btn--full" data-rx-take' + (z.chosen ? '' : ' disabled') + '>' + esc(z.chosen ? T.confirm : T.selectSize) + '</button>' +
      '<p class="od-rx-drw__note">' + (d > 0 ? fmtH(T.payNote, { p: rial(d) }) : d < 0 ? fmtH(T.backNote, { p: rial(-d) }) : esc(T.sameNote)) + '</p>';
    S._z = z;
  }
  function onDrawerClick(e) {
    var b;
    if (!S.pdp) return;
    if ((b = e.target.closest('[data-rx-col]'))) { var c = b.getAttribute('data-rx-col'); if (c !== S.sel.color) { S.sel.color = c; S.sel.size = null; paintDrawer(); drw.querySelector('.od-rx-drw__gal').scrollLeft = 0; } return; }
    if ((b = e.target.closest('[data-rx-size]'))) { S.sel.size = b.getAttribute('data-rx-size'); paintDrawer(); return; }
    if (e.target.closest('[data-rx-take]')) {
      var z = S._z; if (!z || !z.chosen) return;
      var fli = S.cur, ch = S.ch[fli];
      ch.action = 'exchange';
      ch.pick = { product: z.p.id, variant: z.chosen.id, title: z.p.title, vendor: z.p.vendor, options: z.chosen.options, variantTitle: optText(z.chosen.options), price: z.chosen.price, image: (z.gal[0] || {}).url || null };
      closeDrawer();
      setTimeout(function () { refreshPiece(fli); }, 120);
    }
  }

  /* ---------- step 3: review ---------- */
  function renderReview(err) {
    var acts = S.order.items.filter(function (i) { return S.ch[i.fli] && S.ch[i.fli].action !== 'keep'; });
    var net = 0;
    var h = '<h2 class="od-rx__h2">' + esc(T.review) + '</h2>';
    acts.forEach(function (it) {
      var c = S.ch[it.fli];
      h += '<div class="od-rx__rev"><div class="od-rx__pc">' + thumb(it.image, 'od-rx__thumb od-rx__thumb--s') + '<div class="od-rx__pctx"><small>' + esc(T.returning) + ' · ' + esc(T.reasons[c.reason] || '') + '</small><b>' + esc(it.title) + '</b><span>' + esc(optText(it.options)) + '</span></div></div>';
      if (c.action === 'exchange') {
        var d = diff(c.pick.price - it.paid); net += d;
        h += '<div class="od-rx__pc od-rx__pc--in">' + thumb(c.pick.image, 'od-rx__thumb od-rx__thumb--s') + '<div class="od-rx__pctx"><small>' + esc(T.inExchange) + '</small><b>' + esc(c.pick.title) + '</b><span>' + esc(c.pick.variantTitle) + '</span></div></div>';
      } else net -= it.paid;
      h += '</div>';
    });
    var pay = net > 0 ? net : 0, refund = net < 0 ? -net : 0;
    h += '<div class="od-rx__sum">' +
      (refund > 0 ? '<p><span>' + esc(T.refund) + '</span><b>' + rial(refund) + '</b></p>' : '<p><span>' + esc(T.toPayTotal) + '</span><b>' + (pay > 0 ? rial(pay) : esc(T.none)) + '</b></p>') +
      '<small>' + esc(T.pickup) + '</small></div>';
    h += '<div class="od-rx__actions"><p class="od-rx__err" role="alert" data-rx-msg>' + (err ? esc(errText(err)) : '') + '</p><button type="button" class="od-rx__btn" data-rx-send>' + esc(T.send) + '</button></div>';
    show(h, function (box) {
      box.querySelector('[data-rx-send]').onclick = function (e) {
        var btn = e.currentTarget;
        if (S.busy) return; S.busy = true; btn.disabled = true; ring(btn);
        var items = acts.map(function (it) { var c = S.ch[it.fli]; return { fli: it.fli, qty: 1, action: c.action, reason: c.reason, note: c.note || '', variant: c.pick ? c.pick.variant : null, product: c.pick ? c.pick.product : null }; });
        api('/submit', { method: 'POST', body: JSON.stringify({ order: S.order.id, items: items, locale: RTL ? 'ar' : 'en' }) }).then(function (j) {
          S.busy = false;
          if (!j.ok) return renderReview(j.error || 'server');
          S.result = j; go('done');
        });
      };
    });
  }

  /* ---------- done ---------- */
  function renderDone() {
    var j = S.result || {}, ex = j.plan && j.plan.exchanges > 0;
    var h = '<div class="od-rx__done"><span class="od-rx__tick"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
      '<h2 class="od-rx__h2">' + esc(T.done) + '</h2><p class="od-rx__p od-rx__p--mut">' + esc(fmt(T.doneRef, { r: j.ref || '' })) + ' ' + esc(ex ? T.doneEx : T.doneRet) + '</p>' +
      (j.plan && j.plan.difference > 0 ? '<p class="od-rx__p od-rx__p--mut">' + esc(j.invoice === 'sent' ? T.payLink : T.payLater) + '</p>' : '') +
      (j.test ? '<p class="od-rx__fine">' + esc(T.testNote) + '</p>' : '') +
      '<div class="od-rx__rail od-rx__rail--4">' + (RTL ? ['تم الطلب', 'تمت الموافقة', 'الاستلام', 'مكتمل'] : ['Requested', 'Approved', 'Pickup', 'Complete']).map(function (s, i) { return '<div class="od-rx__railstep' + (i ? '' : ' is-on is-cur') + '"><span></span><i aria-hidden="true"></i><em>' + s + '</em></div>'; }).join('') + '</div><p class="od-rx__fine">' + (RTL ? 'تابع طلبك في أي وقت من صفحة «حسابي».' : 'Follow it any time in My Account.') + '</p>' +
      '<div class="od-rx__donebtns"><a class="od-rx__btn" href="' + esc(HOME) + '">' + esc(T.home) + '</a><button type="button" class="od-rx__link" data-rx-again>' + esc(T.another) + '</button></div></div>';
    show(h, function (box) { box.querySelector('[data-rx-again]').onclick = function () { S.order = null; S.ch = {}; S.result = null; go('orders'); }; });
  }

  root.querySelector('[data-rx-back]').onclick = function () {
    if (drw && drw.classList.contains('is-open')) return closeDrawer();
    if (S.step === 'review') return go('pieces');
    if (S.step === 'pieces') { S.order = null; return go('orders'); }
    location.href = HOME;
  };

  /* links that open another page (home, sign in): ring until it changes, a second tap does nothing */
  root.addEventListener('click', function (e) {
    var a = e.target.closest('a.od-rx__btn'); if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (a.querySelector('.od-ring')) { e.preventDefault(); return; } ring(a);
  });
  window.addEventListener('pageshow', function (e) { if (e.persisted) root.querySelectorAll('a.od-rx-ringing').forEach(function (a) { a.querySelector('.od-ring').remove(); a.classList.remove('od-rx-ringing'); a.removeAttribute('aria-busy'); }); });

  if (view) loadOrders();
})();
