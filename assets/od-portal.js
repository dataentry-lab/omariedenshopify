/* Omarieden returns and exchanges portal (2 Dec 2026). Page: sections/od-returns-portal.liquid.
   Talks to the Cloudflare program omarieden-returns through the Shopify App Proxy (/apps/returns/...).
   Steps: orders -> pieces (keep / return / exchange) -> exchange picker (product page look) -> review -> done. */
(function () {
  var root = document.querySelector('[data-rx-root]');
  if (!root) return;
  var RTL = root.getAttribute('data-rx-rtl') === 'true';
  var PROXY = root.getAttribute('data-rx-proxy') || '/apps/returns';
  var view = root.querySelector('[data-rx-view]');
  var subEl = root.querySelector('[data-rx-sub]');
  var stepsEl = root.querySelector('[data-rx-steps]');
  var ctxEl = root.querySelector('[data-rx-ctx]');

  var EN = {
    steps: ['Order', 'Pieces', 'Exchange', 'Review'],
    pickOrder: 'Choose an order', pickOrderSub: 'Orders you can still return or exchange are shown first.',
    until: 'Returnable until {d}', closed: 'Return window closed', notShipped: 'Not shipped yet', nothingLeft: 'Already returned',
    noOrders: 'You have no orders to return yet.', select: 'Select',
    pieces: 'What would you like to do?', piecesSub: 'Choose for each piece. Pieces you keep stay with you.',
    keep: 'Keep', ret: 'Return', exch: 'Exchange', paid: 'Paid {p}', qty: 'Qty',
    reason: 'Reason', note: 'Anything to add? (optional)',
    reasons: { too_small: 'Too small', too_big: 'Too big', not_as_described: 'Not as described', damaged: 'Damaged or faulty', wrong_item: 'Wrong item received', changed_mind: 'Changed my mind', colour: 'Colour', style: 'Style', other: 'Other' },
    choose: 'Choose a new size, colour or piece', change: 'Change', youGet: 'You receive',
    cont: 'Continue', needOne: 'Choose Return or Exchange for at least one piece.', needPick: 'Choose what you would like instead for each exchange.', needReason: 'Choose a reason for each return.',
    exchanging: 'Exchanging {n}', exchangingSub: 'Paid {p} · choose a new size, colour or piece',
    color: 'Color', size: 'Size', onlyStock: 'Only sizes in stock are shown.', noStock: 'No other size or colour of this piece is in stock. You can choose a similar piece below.',
    selectSize: 'Select a size', exchangeThis: 'Exchange for this',
    toPay: '+ {p} to pay', back: '{p} back to you', same: 'Same price',
    payNote: 'You pay the difference of {p} by payment link after you send the request. Our driver collects your piece and brings the new one once it is paid.',
    backNote: 'The difference of {p} is refunded to your original payment once we receive your piece.',
    sameNote: 'No charge. Our driver collects your piece and brings the new one.',
    similar: 'Or exchange for a similar piece', similarSub: 'Same category, in stock',
    review: 'Review your request', sendBack: 'You send back', receive: 'You receive', refund: 'Refund to your original payment', toPayTotal: 'Difference to pay', pickup: 'Our driver collects the pieces from your address in the Al Khobar area. Outside the area we will email you the return instructions.',
    send: 'Send request', sending: 'Sending', done: 'Request sent', doneSub: 'Request {r}. We have emailed you a copy and will let you know once it is reviewed.', doneEx: 'Your exchange is booked. We will be in touch to arrange the pickup.', payLink: 'A payment link for the difference has been emailed to you.', payLater: 'We will email you a payment link for the difference.',
    testNote: 'Test mode: nothing was created in Shopify.', home: 'Back to the store', another: 'Start another request',
    err: { login: 'Please sign in again.', closed: 'This order can no longer be returned.', not_yours: 'This order is not on your account.', unavailable: 'That size has just sold out. Choose another.', rate: 'Too many requests. Please try again in an hour.', server: 'Something went wrong. Please try again.', not_returnable: 'This piece can no longer be returned.', off: 'Returns online are paused. Please contact us.', signature: 'Please reload the page.' }
  };
  var AR = {
    steps: ['الطلب', 'القطع', 'الاستبدال', 'المراجعة'],
    pickOrder: 'اختر الطلب', pickOrderSub: 'تظهر أولًا الطلبات التي يمكنك إرجاعها أو استبدالها.',
    until: 'يمكن الإرجاع حتى {d}', closed: 'انتهت مدة الإرجاع', notShipped: 'لم يُشحن بعد', nothingLeft: 'تم إرجاعه',
    noOrders: 'لا توجد لديك طلبات للإرجاع حاليًا.', select: 'اختيار',
    pieces: 'ماذا تريد أن تفعل؟', piecesSub: 'اختر لكل قطعة. القطع التي تحتفظ بها تبقى معك.',
    keep: 'احتفاظ', ret: 'إرجاع', exch: 'استبدال', paid: 'المدفوع {p}', qty: 'الكمية',
    reason: 'السبب', note: 'هل تريد إضافة شيء؟ (اختياري)',
    reasons: { too_small: 'صغير', too_big: 'كبير', not_as_described: 'غير مطابق للوصف', damaged: 'تالف أو معيب', wrong_item: 'وصلتني قطعة خاطئة', changed_mind: 'غيرت رأيي', colour: 'اللون', style: 'التصميم', other: 'سبب آخر' },
    choose: 'اختر مقاسًا أو لونًا أو قطعة جديدة', change: 'تغيير', youGet: 'ستستلم',
    cont: 'متابعة', needOne: 'اختر إرجاعًا أو استبدالًا لقطعة واحدة على الأقل.', needPick: 'اختر البديل لكل استبدال.', needReason: 'اختر سببًا لكل إرجاع.',
    exchanging: 'استبدال {n}', exchangingSub: 'المدفوع {p} · اختر مقاسًا أو لونًا أو قطعة جديدة',
    color: 'اللون', size: 'المقاس', onlyStock: 'نعرض المقاسات المتوفرة فقط.', noStock: 'لا يتوفر مقاس أو لون آخر من هذه القطعة. يمكنك اختيار قطعة مشابهة بالأسفل.',
    selectSize: 'اختر المقاس', exchangeThis: 'استبدال بهذه القطعة',
    toPay: '+ {p} للدفع', back: '{p} تُعاد لك', same: 'السعر نفسه',
    payNote: 'تدفع الفرق {p} عبر رابط دفع بعد إرسال الطلب. يستلم مندوبنا قطعتك ويسلّمك الجديدة بعد الدفع.',
    backNote: 'يُعاد الفرق {p} إلى وسيلة الدفع الأصلية بعد استلام قطعتك.',
    sameNote: 'بدون رسوم. يستلم مندوبنا قطعتك ويسلّمك الجديدة.',
    similar: 'أو استبدلها بقطعة مشابهة', similarSub: 'من الفئة نفسها، متوفرة',
    review: 'راجع طلبك', sendBack: 'ستُرجع', receive: 'ستستلم', refund: 'المبلغ المسترد إلى وسيلة الدفع الأصلية', toPayTotal: 'الفرق المطلوب دفعه', pickup: 'يستلم مندوبنا القطع من عنوانك داخل منطقة الخبر. خارج المنطقة نرسل لك تعليمات الإرجاع بالبريد.',
    send: 'إرسال الطلب', sending: 'جارٍ الإرسال', done: 'تم إرسال الطلب', doneSub: 'رقم الطلب {r}. أرسلنا لك نسخة بالبريد وسنبلغك بعد مراجعته.', doneEx: 'تم حجز الاستبدال. سنتواصل معك لترتيب الاستلام.', payLink: 'أرسلنا لك رابط دفع الفرق بالبريد.', payLater: 'سنرسل لك رابط دفع الفرق بالبريد.',
    testNote: 'وضع التجربة: لم يُنشأ أي شيء في Shopify.', home: 'العودة إلى المتجر', another: 'طلب جديد',
    err: { login: 'سجّل الدخول مرة أخرى.', closed: 'لم يعد بالإمكان إرجاع هذا الطلب.', not_yours: 'هذا الطلب ليس في حسابك.', unavailable: 'نفد هذا المقاس للتو. اختر مقاسًا آخر.', rate: 'طلبات كثيرة. حاول بعد ساعة.', server: 'حدث خطأ. حاول مرة أخرى.', not_returnable: 'لم يعد بالإمكان إرجاع هذه القطعة.', off: 'الإرجاع عبر الموقع متوقف مؤقتًا. تواصل معنا.', signature: 'أعد تحميل الصفحة.' }
  };
  var T = RTL ? AR : EN;

  var S = { step: 'orders', orders: null, order: null, ch: {}, cur: null, pdp: null, pdpSel: {}, busy: false };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(s, o) { return String(s).replace(/\{(\w)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); }
  function sar(n) { return 'SAR ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function sar0(n) { return 'SAR ' + Math.round(Math.abs(n)).toLocaleString('en-US'); }
  function date(iso) { try { return new Date(iso).toLocaleDateString(RTL ? 'ar-SA' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return iso; } }
  function img(u, w) { if (!u) return ''; return u + (u.indexOf('?') > -1 ? '&' : '?') + 'width=' + (w || 400); }
  function isColour(n) { return /colou?r|اللون|لون/i.test(n || ''); }
  function optText(opts) { return (opts || []).map(function (o) { return o.value; }).join(' / '); }
  function swatch(v) { return (window.OD && OD.swatchColor) ? OD.swatchColor(v) : String(v).toLowerCase(); }

  function api(path, opts) {
    return fetch(PROXY + path, Object.assign({ credentials: 'same-origin', headers: { 'accept': 'application/json', 'content-type': 'application/json' } }, opts || {}))
      .then(function (r) { return r.json().catch(function () { return { error: 'server' }; }).then(function (j) { if (r.status === 401 && j.error === 'login') j.error = 'login'; return j; }); })
      .catch(function () { return { error: 'server' }; });
  }

  function errBox(code) { return '<p class="od-rx__err" role="alert">' + esc(T.err[code] || T.err.server) + '</p>'; }

  function bar() {
    var idx = { orders: 0, pieces: 1, exchange: 2, review: 3, done: 4 }[S.step];
    subEl.textContent = S.order ? (S.order.name + (idx < 4 ? ' · ' + (RTL ? 'الخطوة ' : 'Step ') + (idx + 1) + (RTL ? ' من 4' : ' of 4') : '')) : '';
    if (S.step === 'done') { stepsEl.hidden = true; } else {
      stepsEl.hidden = false;
      stepsEl.innerHTML = '<div class="od-rx__rail">' + T.steps.map(function (s, i) { return '<span class="' + (i <= idx ? 'is-on' : '') + '"></span>'; }).join('') + '</div><div class="od-rx__labels">' + T.steps.map(function (s, i) { return '<span class="' + (i === idx ? 'is-cur' : '') + '">' + esc(s) + '</span>'; }).join('') + '</div>';
    }
    if (S.step === 'exchange' && S.cur) {
      var it = item(S.cur);
      ctxEl.hidden = false;
      ctxEl.innerHTML = '<div class="od-rx__ctxin">' + (it.image ? '<img src="' + esc(img(it.image, 120)) + '" alt="">' : '<span class="od-rx__ph"></span>') + '<div><b>' + esc(fmt(T.exchanging, { n: it.name })) + '</b><span>' + esc(fmt(T.exchangingSub, { p: sar(it.paid) })) + '</span></div></div>';
    } else { ctxEl.hidden = true; ctxEl.innerHTML = ''; }
  }

  function item(fli) { return (S.order.items || []).filter(function (i) { return i.fli === fli; })[0]; }

  function go(step) { S.step = step; render(); window.scrollTo(0, 0); }

  function render() {
    bar();
    view.className = S.step === 'exchange' ? '' : 'od-rx__narrow';
    if (S.step === 'orders') return renderOrders();
    if (S.step === 'pieces') return renderPieces();
    if (S.step === 'exchange') return renderExchange();
    if (S.step === 'review') return renderReview();
    if (S.step === 'done') return renderDone();
  }

  // ----- step 1: orders -----
  function loadOrders() {
    api('/orders').then(function (j) {
      if (j.error) { view.innerHTML = errBox(j.error); return; }
      S.orders = j.orders || [];
      var want = new URLSearchParams(location.search).get('order');
      if (want) { var o = S.orders.filter(function (x) { return x.name.replace('#', '') === want.replace('#', '') && x.open; })[0]; if (o) { S.order = o; return go('pieces'); } }
      render();
    });
  }
  function renderOrders() {
    var list = S.orders || [];
    var h = '<h2 class="od-rx__h2">' + esc(T.pickOrder) + '</h2><p class="od-rx__p">' + esc(T.pickOrderSub) + '</p>';
    if (!list.length) h += '<p class="od-rx__p">' + esc(T.noOrders) + '</p>';
    list.slice().sort(function (a, b) { return (b.open ? 1 : 0) - (a.open ? 1 : 0); }).forEach(function (o) {
      var first = (o.items || [])[0];
      var st = o.open ? fmt(T.until, { d: date(o.until) }) : (o.why === 'not_shipped' ? T.notShipped : o.why === 'nothing_left' ? T.nothingLeft : T.closed);
      h += '<div class="od-rx__card' + (o.open ? '' : ' is-off') + '">' + (first && first.image ? '<img class="od-rx__thumb" src="' + esc(img(first.image, 160)) + '" alt="">' : '<span class="od-rx__thumb od-rx__ph"></span>') +
        '<div class="od-rx__cardtx"><b>' + esc(o.name) + '</b> · ' + esc(date(o.date)) + '<span>' + (o.items && o.items.length ? o.items.length + (RTL ? ' قطع · ' : (o.items.length === 1 ? ' piece · ' : ' pieces · ')) : '') + esc(st) + '</span></div>' +
        (o.open ? '<button type="button" class="od-rx__btn od-rx__btn--sm" data-rx-order="' + esc(o.id) + '">' + esc(T.select) + '</button>' : '') + '</div>';
    });
    view.innerHTML = h;
    view.querySelectorAll('[data-rx-order]').forEach(function (b) { b.onclick = function () { S.order = S.orders.filter(function (o) { return o.id === b.getAttribute('data-rx-order'); })[0]; S.ch = {}; go('pieces'); }; });
  }

  // ----- step 2: pieces -----
  function renderPieces(msg) {
    var h = '<h2 class="od-rx__h2">' + esc(T.pieces) + '</h2><p class="od-rx__p">' + esc(T.piecesSub) + '</p>';
    S.order.items.forEach(function (it) {
      var c = S.ch[it.fli] || { action: 'keep' };
      h += '<div class="od-rx__piece"><div class="od-rx__card od-rx__card--flat">' + (it.image ? '<img class="od-rx__thumb" src="' + esc(img(it.image, 160)) + '" alt="">' : '<span class="od-rx__thumb od-rx__ph"></span>') +
        '<div class="od-rx__cardtx"><small>' + esc(it.vendor) + '</small><b>' + esc(it.title) + '</b><span>' + esc(optText(it.options)) + ' · ' + esc(fmt(T.paid, { p: sar(it.paid) })) + '</span></div></div>' +
        '<div class="od-rx__seg" role="group">' + ['keep', 'return'].concat(it.exchangeable ? ['exchange'] : []).map(function (a) { return '<button type="button" data-rx-act="' + a + '" data-rx-fli="' + esc(it.fli) + '" class="' + (c.action === a ? 'is-on' : '') + '" aria-pressed="' + (c.action === a) + '">' + esc(a === 'keep' ? T.keep : a === 'return' ? T.ret : T.exch) + '</button>'; }).join('') + '</div>';
      if (c.action === 'return') {
        h += '<div class="od-rx__more"><label class="od-rx__lbl">' + esc(T.reason) + '<select data-rx-reason="' + esc(it.fli) + '"><option value="">-</option>' + Object.keys(T.reasons).map(function (k) { return '<option value="' + k + '"' + (c.reason === k ? ' selected' : '') + '>' + esc(T.reasons[k]) + '</option>'; }).join('') + '</select></label>' +
          '<label class="od-rx__lbl">' + esc(T.note) + '<textarea rows="2" maxlength="300" data-rx-note="' + esc(it.fli) + '">' + esc(c.note || '') + '</textarea></label></div>';
      }
      if (c.action === 'exchange') {
        h += '<div class="od-rx__more">' + (c.pick ? '<div class="od-rx__picked">' + (c.pick.image ? '<img src="' + esc(img(c.pick.image, 120)) + '" alt="">' : '') + '<div><small>' + esc(T.youGet) + '</small><b>' + esc(c.pick.vendor + ' · ' + c.pick.title) + '</b><span>' + esc(c.pick.variantTitle) + ' · ' + esc(diffLabel(c.pick.price - it.paid)) + '</span></div><button type="button" class="od-rx__link" data-rx-pick="' + esc(it.fli) + '">' + esc(T.change) + '</button></div>' :
          '<button type="button" class="od-rx__btn od-rx__btn--line" data-rx-pick="' + esc(it.fli) + '">' + esc(T.choose) + '</button>') +
          '<label class="od-rx__lbl">' + esc(T.reason) + '<select data-rx-reason="' + esc(it.fli) + '"><option value="">-</option>' + Object.keys(T.reasons).map(function (k) { return '<option value="' + k + '"' + (c.reason === k ? ' selected' : '') + '>' + esc(T.reasons[k]) + '</option>'; }).join('') + '</select></label></div>';
      }
      h += '</div>';
    });
    h += (msg ? '<p class="od-rx__err" role="alert">' + esc(msg) + '</p>' : '') + '<div class="od-rx__actions"><button type="button" class="od-rx__btn" data-rx-next>' + esc(T.cont) + '</button></div>';
    view.innerHTML = h;
    view.querySelectorAll('[data-rx-act]').forEach(function (b) { b.onclick = function () { var f = b.getAttribute('data-rx-fli'); var c = S.ch[f] || {}; c.action = b.getAttribute('data-rx-act'); S.ch[f] = c; renderPieces(); }; });
    view.querySelectorAll('[data-rx-reason]').forEach(function (s) { s.onchange = function () { S.ch[s.getAttribute('data-rx-reason')].reason = s.value; }; });
    view.querySelectorAll('[data-rx-note]').forEach(function (s) { s.oninput = function () { S.ch[s.getAttribute('data-rx-note')].note = s.value; }; });
    view.querySelectorAll('[data-rx-pick]').forEach(function (b) { b.onclick = function () { S.cur = b.getAttribute('data-rx-pick'); S.pdp = null; go('exchange'); loadPdp(); }; });
    view.querySelector('[data-rx-next]').onclick = function () {
      var acts = Object.keys(S.ch).filter(function (f) { return S.ch[f].action !== 'keep'; });
      if (!acts.length) return renderPieces(T.needOne);
      if (acts.some(function (f) { return !S.ch[f].reason; })) return renderPieces(T.needReason);
      if (acts.some(function (f) { return S.ch[f].action === 'exchange' && !S.ch[f].pick; })) return renderPieces(T.needPick);
      go('review');
    };
  }
  function diffLabel(d) { d = Math.round(d * 100) / 100; return d > 0 ? fmt(T.toPay, { p: sar0(d) }) : d < 0 ? fmt(T.back, { p: sar0(d) }) : T.same; }

  // ----- step 3: exchange picker (product page look) -----
  function loadPdp(pid) {
    var it = item(S.cur);
    view.innerHTML = '<div class="od-rx-pdp"><div class="od-skel" style="aspect-ratio:3/4"></div><div><span class="od-skel" style="display:block;height:24px;margin-bottom:12px"></span><span class="od-skel" style="display:block;height:120px"></span></div></div>';
    api('/product?order=' + encodeURIComponent(S.order.id) + '&line=' + encodeURIComponent(S.cur) + (pid ? '&pid=' + encodeURIComponent(pid) : '')).then(function (j) {
      if (j.error) { view.innerHTML = errBox(j.error); return; }
      if (j.same) S.similar = j.similar || [];
      S.pdp = j.product; S.pdpSame = j.same;
      var p = S.pdp, colOpt = (p.options || []).filter(function (o) { return isColour(o.name); })[0];
      var av = p.variants.filter(function (v) { return v.available && v.id !== it.variantId; });
      S.pdpSel = {};
      var cur = (it.options || []).filter(function (o) { return colOpt && o.name === colOpt.name; })[0];
      if (colOpt) {
        var colsAv = colOpt.values.filter(function (c) { return av.some(function (v) { return val(v, colOpt.name) === c; }); });
        S.pdpSel.color = j.same && cur && colsAv.indexOf(cur.value) > -1 ? cur.value : colsAv[0];
      }
      renderExchange();
    });
  }
  function val(v, name) { var o = (v.options || []).filter(function (x) { return x.name === name; })[0]; return o ? o.value : null; }

  function renderExchange() {
    var it = item(S.cur), p = S.pdp;
    if (!p) return;
    var colOpt = (p.options || []).filter(function (o) { return isColour(o.name); })[0];
    var sizeOpt = (p.options || []).filter(function (o) { return !isColour(o.name) && !(o.values.length === 1 && o.values[0] === 'Default Title'); })[0];
    var currentVariant = S.pdpSame ? (it.options || []) : [];
    var av = p.variants.filter(function (v) {
      if (!v.available) return false;
      if (S.pdpSame && currentVariant.length && currentVariant.every(function (o) { return val(v, o.name) === o.value; })) return false;
      return true;
    });
    var cols = colOpt ? colOpt.values.filter(function (c) { return av.some(function (v) { return val(v, colOpt.name) === c; }); }) : [];
    if (colOpt && cols.indexOf(S.pdpSel.color) < 0) S.pdpSel.color = cols[0];
    var inCol = av.filter(function (v) { return !colOpt || val(v, colOpt.name) === S.pdpSel.color; });
    var sizes = sizeOpt ? sizeOpt.values.filter(function (s) { return inCol.some(function (v) { return val(v, sizeOpt.name) === s; }); }) : [];
    if (sizeOpt && sizes.indexOf(S.pdpSel.size) < 0) S.pdpSel.size = null;
    var chosen = inCol.filter(function (v) { return !sizeOpt || val(v, sizeOpt.name) === S.pdpSel.size; })[0];
    if (sizeOpt && !S.pdpSel.size) chosen = null;
    var show = chosen || inCol[0] || av[0] || p.variants[0];
    var price = show ? show.price : 0, d = Math.round((price - it.paid) * 100) / 100;

    // gallery: photos of the chosen colour first
    var colourAlt = null;
    if (show && show.media) { var m0 = p.media.filter(function (m) { return m.id === show.media; })[0]; colourAlt = m0 ? m0.alt : null; }
    var gal = p.media.filter(function (m) { return colourAlt && m.alt === colourAlt; });
    if (!gal.length) gal = p.media.slice();
    var mainIdx = S.galIdx && S.galIdx < gal.length ? S.galIdx : 0;

    var h = '<div class="od-rx-pdp">';
    h += '<div class="od-rx-gal"><div class="od-rx-gal__thumbs">' + gal.map(function (m, i) { return '<button type="button" class="' + (i === mainIdx ? 'is-on' : '') + '" data-rx-gal="' + i + '"><img src="' + esc(img(m.url, 160)) + '" alt=""></button>'; }).join('') + '</div>' +
      '<div class="od-rx-gal__main">' + (gal[mainIdx] ? '<img src="' + esc(img(gal[mainIdx].url, 1000)) + '" alt="' + esc(gal[mainIdx].alt) + '">' : '<span class="od-rx__ph"></span>') + '</div></div>';
    h += '<div class="_ProductDetails_1fx6h_36 od-rx-det"><div class="undefined _Grid_1fx6h_59"><div>' +
      '<div class="_ProductBrand_1fx6h_141"><h2>' + esc(p.vendor) + '</h2></div>' +
      '<div class="_ProductTitle_1fx6h_156"><h1>' + esc(p.title) + '</h1></div>' +
      '<div class="_ProductPrice_1fx6h_203"><p><span>' + esc(sar(price)) + '</span>' + (show && show.compare && show.compare > price ? '<span class="_strikeThrough_1tn6c_30" style="text-decoration:line-through;opacity:.6;margin-inline-start:8px">' + esc(sar(show.compare)) + '</span>' : '') + '</p>' +
      '<span class="od-rx__diff">' + esc(diffLabel(d)) + '</span></div></div>';
    if (!av.length) {
      h += '<p class="od-rx__note">' + esc(T.noStock) + '</p>';
    } else {
      if (colOpt) {
        h += '<div class="_ColorSection_1fx6h_79"><div class="_Title_1fx6h_88"><h3>' + esc(T.color) + ':<span>' + esc(S.pdpSel.color || '') + '</span></h3></div><div class="_ColorList_1fx6h_79">' +
          cols.map(function (c) { return '<label title="' + esc(c) + '" class="_colorButton_a8uha_30 _colorsCircle_1fx6h_542" data-rx-col="' + esc(c) + '" role="button" tabindex="0"><div class="' + (c === S.pdpSel.color ? '_selected_a8uha_45' : 'undefined') + '"><span class="_circle_a8uha_38" style="background:' + esc(swatch(c)) + '"></span></div></label>'; }).join('') + '</div></div>';
      }
      if (sizeOpt) {
        h += '<div class="_SizeSection_1fx6h_113"><div class="_Title_1fx6h_88"><h3>' + esc(T.size) + ':<span>' + esc(S.pdpSel.size || '') + '</span></h3></div><div class="_SizeList_1fx6h_113">' +
          sizes.map(function (s) { return '<label class="_SizeButton_j1gah_30" data-rx-size="' + esc(s) + '" role="button" tabindex="0"><div class="_wrapper_j1gah_59 ' + (s === S.pdpSel.size ? '_selected_j1gah_66' : '') + '"><span class="_square_j1gah_39">' + esc(s) + '</span></div></label>'; }).join('') + '</div></div>';
      }
      h += '<div class="_ProductWeight_1fx6h_172"><p>' + esc(T.onlyStock) + '</p></div>';
      h += '<div class="_CartSection_1fx6h_74"><div class="_WishlsitAndCart_1fx6h_74"><button type="button" class="_btn_1f12h_30 od-rx-go" data-rx-take' + (chosen ? '' : ' disabled') + '>' + esc(chosen ? T.exchangeThis : T.selectSize) + '</button></div></div>';
      h += '<p class="od-rx__note">' + esc(d > 0 ? fmt(T.payNote, { p: sar0(d) }) : d < 0 ? fmt(T.backNote, { p: sar0(d) }) : T.sameNote) + '</p>';
    }
    h += '</div></div></div>';
    var sims = (S.similar || []);
    if (sims.length || !S.pdpSame) {
      h += '<section class="od-rx-sim"><div class="od-rx-sim__head"><h2>' + esc(T.similar) + '</h2><span>' + esc(T.similarSub) + '</span></div><div class="od-rx-sim__row">';
      if (!S.pdpSame) h += simCard({ id: '', title: it.title, vendor: it.vendor, image: it.image, price: it.paid, diff: 0, self: true });
      sims.forEach(function (s) { h += simCard(s); });
      h += '</div></section>';
    }
    view.innerHTML = h;
    view.querySelectorAll('[data-rx-gal]').forEach(function (b) { b.onclick = function () { S.galIdx = +b.getAttribute('data-rx-gal'); renderExchange(); }; });
    view.querySelectorAll('[data-rx-col]').forEach(function (b) { b.onclick = function () { S.pdpSel.color = b.getAttribute('data-rx-col'); S.pdpSel.size = null; S.galIdx = 0; renderExchange(); }; });
    view.querySelectorAll('[data-rx-size]').forEach(function (b) { b.onclick = function () { S.pdpSel.size = b.getAttribute('data-rx-size'); renderExchange(); }; });
    view.querySelectorAll('[data-rx-sim]').forEach(function (b) { b.onclick = function () { S.galIdx = 0; loadPdp(b.getAttribute('data-rx-sim') || null); }; });
    var take = view.querySelector('[data-rx-take]');
    if (take) take.onclick = function () {
      if (!chosen) return;
      var c = S.ch[S.cur] || { action: 'exchange' };
      c.action = 'exchange';
      c.pick = { product: p.id, variant: chosen.id, title: p.title, vendor: p.vendor, variantTitle: optText(chosen.options), price: chosen.price, image: (gal[0] || {}).url || null };
      S.ch[S.cur] = c;
      go('pieces');
    };
  }
  function simCard(s) {
    return '<button type="button" class="od-rx-sim__card' + (s.self ? ' is-self' : '') + '" data-rx-sim="' + esc(s.id) + '">' + (s.image ? '<img src="' + esc(img(s.image, 500)) + '" alt="">' : '<span class="od-rx__ph"></span>') +
      '<small>' + esc(s.vendor) + '</small><b>' + esc(s.title) + '</b><span class="od-rx-sim__price">' + esc(sar(s.price)) + '</span><span class="od-rx-sim__diff">' + esc(s.self ? (RTL ? 'القطعة نفسها' : 'Same piece') : diffLabel(s.diff)) + '</span></button>';
  }

  // ----- step 4: review -----
  function renderReview(msg) {
    var acts = S.order.items.filter(function (i) { return S.ch[i.fli] && S.ch[i.fli].action !== 'keep'; });
    var net = 0, anyEx = false;
    var h = '<h2 class="od-rx__h2">' + esc(T.review) + '</h2>';
    acts.forEach(function (it) {
      var c = S.ch[it.fli];
      h += '<div class="od-rx__rev"><div class="od-rx__card od-rx__card--flat">' + (it.image ? '<img class="od-rx__thumb" src="' + esc(img(it.image, 160)) + '" alt="">' : '') + '<div class="od-rx__cardtx"><small>' + esc(T.sendBack) + ' · ' + esc(T.reasons[c.reason] || '') + '</small><b>' + esc(it.title) + '</b><span>' + esc(optText(it.options)) + ' · ' + esc(sar(it.paid)) + '</span></div></div>';
      if (c.action === 'exchange') {
        var d = c.pick.price - it.paid; net += d; anyEx = true;
        h += '<div class="od-rx__card od-rx__card--flat od-rx__card--in">' + (c.pick.image ? '<img class="od-rx__thumb" src="' + esc(img(c.pick.image, 160)) + '" alt="">' : '') + '<div class="od-rx__cardtx"><small>' + esc(T.receive) + '</small><b>' + esc(c.pick.vendor + ' · ' + c.pick.title) + '</b><span>' + esc(c.pick.variantTitle) + ' · ' + esc(diffLabel(d)) + '</span></div></div>';
      } else net -= it.paid;
      h += '</div>';
    });
    var pay = net > 0 ? net : 0, refund = net < 0 ? -net : 0;
    h += '<div class="od-rx__sum">' + (refund > 0 ? '<p><span>' + esc(T.refund) + '</span><b>' + esc(sar(refund)) + '</b></p>' : '') + (pay > 0 ? '<p><span>' + esc(T.toPayTotal) + '</span><b>' + esc(sar(pay)) + '</b></p>' : '') + '<small>' + esc(T.pickup) + '</small></div>';
    h += (msg ? errBox(msg) : '') + '<div class="od-rx__actions"><button type="button" class="od-rx__btn" data-rx-send>' + esc(T.send) + '</button></div>';
    view.innerHTML = h;
    view.querySelector('[data-rx-send]').onclick = function (e) {
      if (S.busy) return; S.busy = true; e.target.textContent = T.sending; e.target.disabled = true;
      var items = acts.map(function (it) { var c = S.ch[it.fli]; return { fli: it.fli, qty: 1, action: c.action, reason: c.reason, note: c.note || '', variant: c.pick ? c.pick.variant : null, product: c.pick ? c.pick.product : null }; });
      api('/submit', { method: 'POST', body: JSON.stringify({ order: S.order.id, items: items, locale: RTL ? 'ar' : 'en' }) }).then(function (j) {
        S.busy = false;
        if (!j.ok) return renderReview(j.error || 'server');
        S.result = j; go('done');
      });
    };
  }

  // ----- step 5: done -----
  function renderDone() {
    var j = S.result || {}, ex = j.plan && j.plan.exchanges > 0;
    var h = '<div class="od-rx__done"><h2 class="od-rx__h2">' + esc(T.done) + '</h2><p class="od-rx__p">' + esc(fmt(T.doneSub, { r: j.ref || '' })) + '</p>' +
      (ex ? '<p class="od-rx__p">' + esc(T.doneEx) + '</p>' : '') +
      (j.plan && j.plan.difference > 0 ? '<p class="od-rx__p">' + esc(j.invoice === 'sent' ? T.payLink : T.payLater) + '</p>' : '') +
      (j.test ? '<p class="od-rx__fine">' + esc(T.testNote) + '</p>' : '') +
      '<div class="od-rx__actions od-rx__actions--c"><a class="od-rx__btn" href="' + esc(root.getAttribute('data-rx-close') || '/') + '">' + esc(T.home) + '</a><button type="button" class="od-rx__link" data-rx-again>' + esc(T.another) + '</button></div></div>';
    view.innerHTML = h;
    view.querySelector('[data-rx-again]').onclick = function () { S.order = null; S.ch = {}; S.result = null; go('orders'); loadOrders(); };
  }

  root.querySelector('[data-rx-back]').onclick = function () {
    if (S.step === 'exchange') return go('pieces');
    if (S.step === 'review') return go('pieces');
    if (S.step === 'pieces') { S.order = null; return go('orders'); }
    location.href = root.getAttribute('data-rx-close') || '/';
  };

  if (view) loadOrders();
})();
