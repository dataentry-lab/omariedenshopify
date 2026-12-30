/* Size guide (18 Nov 2026).
   Data lives in Shopify: metaobject "Size chart" (type size_chart: title, brand, kind, table, note, note_ar)
   and the product metafield custom.size_chart that points to one entry. The table is plain text, one line per
   size, columns separated by "|", first line = column titles, first two columns = EU and Label:
       EU | Label | UK | US | Bust (cm) | Waist (cm) | Hips (cm)
       38 | UK 10 | 10 | 6  | 88        | 70         | 96
   The variant's Size value is the brand label ("UK 10"); this file finds its row and
     - writes the EU size on the size boxes (product page + quick view),
     - shows "On the label: UK 10" for the picked size,
     - opens the Size guide drawer with that brand's chart, the picked row highlighted and its details in the
       "Your size" card at the top (tapping another row shows that row in the card, the product is not changed).
   Loaded BEFORE theme.js (OD.sizePaint must exist at the first paint). Strings: OD.sizeT (layout/theme.liquid).
   Quick view: the chart travels in the card's JSON ("size_chart", snippets/product-json.liquid), so the boxes are
   right at the first paint. Cards built in the browser (search popup, wishlist) have no chart: it is read from
   /products/<handle>?section_id=od-size-chart and the size text stays hidden meanwhile (.is-sz-wait, 1.5 s at most).
   Product size guide (30 Dec 2026, UGG first): when the JSON carries "product" (snippets/size-chart-data.liquid, brands
   listed in Theme settings > Size guide) the drawer gets the class od-szg--prod: name, description and two photos of the
   picked colour on top, and the chart as label size + one column chosen in a drop-down ("All sizes" = the full table).
   Charts without "product" are drawn exactly as before. */
(function () {
  'use strict';
  var OD = window.OD = window.OD || {};
  var T = OD.sizeT;
  if (!T) return;
  var doc = document;
  var UNIT = /\(\s*(cm|in|inch|inches)\s*\)\s*$/i;

  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fill(tpl, map) { return String(tpl || '').replace(/\{\{\s*(\w+)\s*\}\}/g, function (m, k) { return map[k] != null ? map[k] : ''; }); }
  function cells(line) { return line.split('|').map(function (c) { return c.replace(/\s+/g, ' ').trim(); }); }

  function parse(c) {
    if (!c || !c.table) return null;
    var lines = String(c.table).split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (lines.length < 2) return null;
    var cols = cells(lines[0]);
    if (cols.length < 2) return null;
    var rows = [], by = {};
    for (var i = 1; i < lines.length; i++) {
      var cs = cells(lines[i]);
      if (!cs[0] && !cs[1]) continue;
      var row = { eu: cs[0] || cs[1], label: cs[1] || cs[0], cells: cs };
      rows.push(row);
      if (!by[norm(row.label)]) by[norm(row.label)] = row;
    }
    if (!rows.length) return null;
    var units = cols.map(function (h) { var m = UNIT.exec(h); return m ? (m[1].toLowerCase() === 'cm' ? 'cm' : 'in') : null; });
    return { title: c.title || '', brand: c.brand || '', kind: c.kind || '', note: c.note || '', cols: cols, rows: rows, by: by, units: units, product: c.product || null };
  }
  OD.sizeParse = parse;

  function readJSON(scope) {
    var s = scope.querySelector('script[data-size-chart]');
    if (!s) return null;
    try { return parse(JSON.parse(s.textContent || 'null')); } catch (e) { return null; }
  }
  function chartOf(scope) {
    if (!scope) return null;
    if (scope.__szChart === undefined) scope.__szChart = readJSON(scope);
    return scope.__szChart;
  }
  function setLine(el, row, shown) {
    if (!el) return;
    if (!row || norm(row.eu) === norm(row.label)) { el.hidden = true; return; }
    var b = el.querySelector('[data-sz-lab]');
    if (b) b.textContent = String(shown || row.label).replace(/\s+/g, ' ').trim();
    el.hidden = false;
  }

  /* EU text for a label (used by the Notify me note so it names the size the shopper sees) */
  OD.sizeEU = function (scope, label) {
    var ch = scope && (scope.__szChart || chartOf(scope));
    var row = ch && ch.by[norm(label)];
    return row ? row.eu : label;
  };

  /* ---------- product page: called at the end of theme.js initProduct paint() ---------- */
  OD.sizePaint = function (root, label) {
    var ch = chartOf(root);
    if (!ch) return;
    var wrap = root.querySelector('[data-sz-option]');
    if (!wrap) return;
    var boxes = wrap.querySelectorAll('[data-option-value]');
    for (var i = 0; i < boxes.length; i++) {
      var r = ch.by[norm(boxes[i].getAttribute('data-option-value'))];
      var sq = boxes[i].querySelector('._square_j1gah_39');
      if (r && sq && sq.textContent !== r.eu) sq.textContent = r.eu;
    }
    var row = label != null ? ch.by[norm(label)] : null;
    var lab = wrap.querySelector('[data-option-value-label]');
    if (lab && row) lab.textContent = row.eu;
    setLine(root.querySelector('[data-sz-line]'), row, label);
    var open = root.querySelector('[data-sz-open]');
    if (open) open.hidden = false;
    root.__szSel = row ? norm(row.label) : null;
  };

  /* ---------- quick view: called from od-card.js after the size buttons are built / picked ---------- */
  var ready = {}, waiting = {};
  function lookup(handle) {
    if (!waiting[handle]) {
      var root = OD.rootUrl || '/';
      if (root.slice(-1) !== '/') root += '/';
      waiting[handle] = fetch(root + 'products/' + encodeURIComponent(handle) + '?section_id=od-size-chart', { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.text() : ''; })
        .then(function (html) {
          var m = /<script[^>]*data-size-chart[^>]*>([\s\S]*?)<\/script>/i.exec(html);
          var ch = null;
          try { ch = m ? parse(JSON.parse(m[1])) : null; } catch (e) { ch = null; }
          ready[handle] = ch;
          return ch;
        })
        .catch(function () { ready[handle] = null; return null; });
    }
    return waiting[handle];
  }
  OD.sizeQA = function (qa, handle, chart) {
    if (!qa || !handle) return;
    if (chart !== undefined && !(handle in ready)) ready[handle] = parse(chart); // null = product without a chart
    var grid = qa.querySelector('[data-qa-sizes]');
    function hold(on) {
      clearTimeout(qa.__szWait);
      if (grid) grid.classList.toggle('is-sz-wait', on);
      if (on) qa.__szWait = setTimeout(function () { hold(false); }, 1500);
    }
    qa.__szHandle = handle;
    var line = qa.querySelector('[data-qa-sz-line]'), open = qa.querySelector('[data-qa-sz-open]');
    function apply(ch) {
      if (qa.__szHandle !== handle) return;
      hold(false);
      qa.__szChart = ch;
      if (open) open.hidden = !ch;
      if (!ch) { if (line) line.hidden = true; qa.__szSel = null; return; }
      var sel = null, selRaw = null, btns = qa.querySelectorAll('[data-qa-size]');
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i], raw = b.getAttribute('data-sz-raw');
        if (raw == null) { raw = b.textContent; b.setAttribute('data-sz-raw', raw); }
        var row = ch.by[norm(raw)];
        if (row) { if (b.textContent !== row.eu) b.textContent = row.eu; b.classList.toggle('is-wide', row.eu.length > 4); }
        if (b.classList.contains('is-selected')) { sel = row || null; selRaw = raw; }
      }
      setLine(line, sel, selRaw);
      qa.__szSel = sel ? norm(sel.label) : null;
    }
    if (handle in ready) { apply(ready[handle]); return; }
    qa.__szChart = null;
    if (open) open.hidden = true;
    if (line) line.hidden = true;
    hold(true);
    lookup(handle).then(apply);
  };

  /* ---------- the drawer ---------- */
  var cur = { chart: null, sel: null, own: null, unit: null };
  function conv(txt, from, to) {
    if (from === to) return txt;
    return String(txt).replace(/\d+(?:\.\d+)?/g, function (n) {
      var v = parseFloat(n);
      v = to === 'in' ? v / 2.54 : v * 2.54;
      var s = v.toFixed(1);
      return s.slice(-2) === '.0' ? s.slice(0, -2) : s;
    });
  }
  function unitLabel() { return cur.unit === 'in' ? (T.unit_in || 'in') : (T.unit_cm || 'cm'); }
  /* product size guide: sizes and ranges ("0-12 months") keep their order on the Arabic page */
  function val(v) { return cur.chart && cur.chart.product ? '<bdi dir="ltr">' + esc(v) + '</bdi>' : esc(v); }
  function fact(title, value, main, plainText) {
    return '<div class="od-szg__fact"><span class="od-szg__eyebrow">' + esc(title) + '</span><span class="' + (main ? 'od-szg__big' : 'od-szg__fv') + '">' + (plainText ? esc(value) : val(value)) + '</span></div>';
  }
  /* Big size in the card: prefix the first column title ("EU 42") only when the value is a bare number.
     A value that already names its system ("US 10", "UK 14", "S") is shown as it is, never "EU US 10". */
  function bigSize(col, v) {
    v = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    return col && /^\d/.test(v) ? col + ' ' + v : v;
  }
  /* product size guide: the first column only repeats the label (Cozmo "3M | 3M", "18 | EU 18"), so it is not shown twice */
  var NUM = /^[\d.,\/\-\s]+$/;
  function sameRow(ch, r) { return norm(r.eu) === norm(r.label) || (!!ch.product && norm(ch.cols[0] + ' ' + r.eu) === norm(r.label)); }
  function repeats(ch) { return !!ch.product && ch.rows.every(function (r) { return sameRow(ch, r); }); }
  /* "EU 36" for number sizes; ages and letters stand alone ("3M", never "EU 3M") */
  function bigOf(ch, r) { return ch.product && !(NUM.test(r.eu) && /^(EU|UK|US)$/i.test(ch.cols[0])) ? r.eu : bigSize(ch.cols[0], r.eu); }
  /* "Your size" card: the picked row in large type, with every other column of that row as a small fact */
  function card(ch, r) {
    var same = sameRow(ch, r);
    var h = '<div class="od-szg__facts">' + fact(cur.sel === cur.own ? (T.your_size || '') : (T.size_one || ''), bigOf(ch, r), true);
    for (var i = 1; i < ch.cols.length; i++) {
      var v = r.cells[i];
      if (v == null || v === '' || (i === 1 && same)) continue;
      if (ch.units[i]) h += fact(colName(ch, ch.cols[i]), conv(v, ch.units[i], cur.unit) + ' ' + unitLabel(), false, true);
      else h += fact(i === 1 ? (T.label_col || ch.cols[i]) : ch.product ? colName(ch, ch.cols[i]) : ch.cols[i], v);
    }
    h += '</div>';
    if (!same && T.card_hint) h += '<p class="od-szg__card-hint">' + esc(T.card_hint) + '</p>';
    return h;
  }
  /* ---------- product size guide (charts with "product") ---------- */
  var XT = null;
  function xt(box) {
    if (!XT) {
      var s = box.querySelector('[data-szg-t]');
      try { XT = JSON.parse(s.textContent) || {}; } catch (e) { XT = {}; }
      if (!XT.cols) XT.cols = {};
    }
    return XT;
  }
  function plain(title) { return String(title).replace(UNIT, '').trim(); }
  /* known column names in the shopper's language; other brands keep the title as written in the chart */
  function colName(ch, title) {
    var p = plain(title);
    return ch.product && XT && XT.cols[p.toLowerCase()] || p;
  }
  function lines(html) {
    var t = doc.createElement('textarea'), out = { p: [], li: [] };
    t.innerHTML = String(html || '').replace(/</g, '&lt;');
    t.value.split(/\r?\n/).forEach(function (l) {
      l = l.replace(/[\s\u00a0]+/g, ' ').trim();
      if (!l) return;
      if (/^[\u2022\u00b7*\-\u2013]\s*\S/.test(l)) { l = l.replace(/^(?:[\u2022\u00b7*\-\u2013]\s*)+/, ''); if (l) out.li.push(l); return; }
      if (/^[\u2022\u00b7*\-\u2013]$/.test(l) || (l.length < 40 && /[:\uff1a]$/.test(l))) return; // empty bullet, "Key Features:"
      out.p.push(l);
    });
    return out;
  }
  function photosOf(p, colour) {
    var c = norm(colour), all = p.photos || [];
    var own = all.filter(function (x) { return x.colour && norm(x.colour) === c; });
    var rest = all.filter(function (x) { return !x.colour; });
    if (!c && !own.length && !rest.length) rest = all;
    return own.concat(rest).slice(0, 2);
  }
  function productPart(ch) {
    var p = ch.product, d = lines(p.desc), ph = photosOf(p, cur.colour);
    var h = '<div class="od-szg__txt"><p class="od-szg__brand">' + esc(ch.brand) + '</p><h3>' + esc(p.title) + '</h3>';
    h += '<div class="od-szg__desc" id="od-szg-desc" data-szg-desc>';
    d.p.forEach(function (x) { h += '<p>' + esc(x) + '</p>'; });
    if (d.li.length) h += '<ul>' + d.li.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    h += '</div><button type="button" class="od-szg__more" data-szg-more aria-controls="od-szg-desc" aria-expanded="false" hidden>' + esc(XT.more || '') + '</button></div>';
    if (ph.length) h += '<div class="od-szg__pics' + (ph.length === 1 ? ' od-szg__pics--one' : '') + '">' + ph.map(function (x) { return '<img src="' + esc(x.src) + '" alt="' + esc(p.title) + '" width="112" height="160">'; }).join('') + '</div>';
    return h;
  }
  /* drop-down from the chart's own columns; the label column is on the left already, US is left out when it only repeats it */
  function options(ch, allText) {
    var h = '', rep = repeats(ch);
    ch.cols.forEach(function (c, i) {
      if (i === 1 || (i === 0 && rep) || (norm(c) === 'us' && ch.rows.every(function (r) { return norm(r.label) === norm('US ' + (r.cells[i] || '')); }))) return;
      var sys = /^(EU|UK|US)$/i.test(c);
      h += '<option value="' + i + '">' + esc(sys ? String(XT.size || '__S__').replace('__S__', c) : colName(ch, c)) + '</option>';
    });
    return h + '<option value="all">' + esc(allText) + '</option>';
  }
  /* opens on the first column; an Age column that only spells out the label ("3Y", "3 years") gives way to the first measurement */
  function startAt(ch, sl) {
    if (repeats(ch) && norm(ch.cols[+sl.options[0].value]) === 'age') for (var i = 1; i < sl.options.length; i++) if (ch.units[+sl.options[i].value]) return i;
    return 0;
  }
  function twoCols(ch) {
    var i = +cur.conv, c = ch.cols[i], sys = /^(EU|UK|US)$/i.test(c);
    return ch.rows.map(function (r) {
      var key = norm(r.label), v = r.cells[i] == null ? '' : r.cells[i], unit = '';
      if (ch.units[i] && v) { v = conv(v, ch.units[i], cur.unit); if (/\d/.test(v)) unit = ' ' + esc(unitLabel()); }
      if (sys && (i ? /^\d/ : NUM).test(v)) v = c + ' ' + v;
      return '<div class="od-szg__two od-szg__r' + (cur.sel && key === cur.sel ? ' is-on' : '') + '" data-szg-row="' + esc(key) + '"><div><bdi dir="ltr">' + esc(r.label) + '</bdi></div><div><bdi dir="ltr">' + esc(v) + '</bdi>' + unit + '</div></div>';
    }).join('');
  }
  /* long descriptions end level with the photos (phone and products without a photo: five lines), then "Show more" */
  function clampDesc(box) {
    var de = box.querySelector('[data-szg-desc]'), bt = box.querySelector('[data-szg-more]'), pics = box.querySelector('.od-szg__pics');
    if (!de || !bt || bt.getAttribute('aria-expanded') === 'true') return;
    de.style.maxHeight = bt.style.marginTop = ''; de.classList.remove('is-cut'); bt.hidden = true;
    var line = parseFloat(getComputedStyle(de).lineHeight) || 19, full = de.offsetHeight, top = de.getBoundingClientRect().top;
    if (!full) return;
    var pr = pics && pics.getBoundingClientRect(), beside = pr && pr.top < top;
    var room = beside ? pr.bottom - top : line * 5;
    if (full <= room + line * 1.5) return; // a line more than the photo is fine, no button for that
    var n = Math.max(2, Math.floor((room - (beside ? line : 0) + 2) / line));
    de.style.maxHeight = n * line + 'px';
    if (beside) bt.style.marginTop = Math.max(0, room - (n + 1) * line) + 'px'; // ends on the photo's edge
    de.classList.add('is-cut');
    bt.hidden = false;
  }
  function toggleDesc(bt) {
    var de = bt.parentNode.querySelector('[data-szg-desc]'), open = bt.getAttribute('aria-expanded') === 'true';
    if (!de) return;
    if (!open) {
      de.__szCut = de.style.maxHeight;
      de.style.maxHeight = de.scrollHeight + 'px';
      de.classList.remove('is-cut');
      setTimeout(function () { if (bt.getAttribute('aria-expanded') === 'true') de.style.maxHeight = 'none'; }, 560);
    } else {
      de.style.maxHeight = de.offsetHeight + 'px';
      de.offsetHeight; // start point of the movement
      de.style.maxHeight = de.__szCut || '';
      de.classList.add('is-cut');
    }
    bt.setAttribute('aria-expanded', open ? 'false' : 'true');
    bt.textContent = (open ? XT.more : XT.less) || '';
  }
  var rsz;
  window.addEventListener('resize', function () {
    clearTimeout(rsz);
    rsz = setTimeout(function () { var b = doc.querySelector('.od-szg--prod'); if (b) clampDesc(b); }, 150);
  });
  /* switches the drawer between the two layouts; "fresh" = just opened */
  function productMode(box, ch) {
    var on = !!ch.product, all = !on || cur.conv === 'all';
    var q = function (s) { return box.querySelector(s); };
    box.classList.toggle('od-szg--prod', on);
    var bt = q('[data-szg-bar-t]');
    if (bt) {
      if (box.__szBar == null) box.__szBar = bt.textContent;
      bt.textContent = on ? XT.chart || box.__szBar : box.__szBar;
    }
    var pr = q('[data-szg-prod]'), pk = q('[data-szg-pick]'), tw = q('[data-szg-two]'), sc = q('[data-szg-scroll]'), sl = q('[data-szg-conv]');
    if (cur.fresh) {
      cur.fresh = false;
      if (pr) { pr.innerHTML = on ? productPart(ch) : ''; pr.hidden = !on; if (on) clampDesc(box); }
      if (sl) { sl.innerHTML = on ? options(ch, box.__szBar || '') : ''; if (on) { sl.selectedIndex = startAt(ch, sl); cur.conv = sl.value; all = cur.conv === 'all'; } }
      var br = q('[data-szg-brand]');
      if (br) br.textContent = on ? ch.brand : '';
      if (pk) pk.hidden = !on;
    }
    if (tw) { tw.innerHTML = all ? '' : twoCols(ch); tw.hidden = all; }
    if (sc) sc.hidden = !all;
    return all || !!ch.units[+cur.conv];
  }
  function render() {
    var box = doc.querySelector('[data-modal="size-guide"]');
    var ch = cur.chart;
    if (!box || !ch) return;
    var hasUnits = ch.units.some(Boolean);
    if (ch.product) xt(box);
    var unitsUsed = productMode(box, ch);
    var sub = box.querySelector('[data-szg-sub]');
    if (sub) sub.textContent = [ch.product ? '' : ch.brand, ch.kind].filter(Boolean).join(' · ') || ch.title;
    var ub = box.querySelector('[data-szg-units]');
    if (ub) {
      ub.hidden = !hasUnits || !unitsUsed;
      var bs = ub.querySelectorAll('[data-szg-unit]');
      for (var u = 0; u < bs.length; u++) bs[u].classList.toggle('is-on', bs[u].getAttribute('data-szg-unit') === cur.unit);
    }
    var rep = repeats(ch);
    var h = '<thead><tr>' + ch.cols.map(function (c, i) {
      if (rep && !i) return '';
      var t = i === 1 ? (T.label_col || c) : ch.product ? colName(ch, c) : c;
      if (ch.units[i]) t = colName(ch, c) + ' (' + unitLabel() + ')';
      return '<th scope="col">' + esc(t) + '</th>';
    }).join('') + '</tr></thead><tbody>';
    var picked = null;
    ch.rows.forEach(function (r) {
      var key = norm(r.label), on = cur.sel && key === cur.sel;
      if (on) picked = r;
      h += '<tr data-szg-row="' + esc(key) + '"' + (on ? ' class="is-on"' : '') + '>' + ch.cols.map(function (c, i) {
        if (rep && !i) return '';
        var v = r.cells[i] == null ? '' : r.cells[i];
        if (ch.units[i] && v) v = conv(v, ch.units[i], cur.unit);
        return '<td>' + val(v) + '</td>';
      }).join('') + '</tr>';
    });
    var tb = box.querySelector('[data-szg-table]');
    if (tb) tb.innerHTML = h + '</tbody>';
    var cd = box.querySelector('[data-szg-card]');
    if (cd) {
      if (picked) { cd.innerHTML = card(ch, picked); cd.hidden = false; }
      else { cd.innerHTML = ''; cd.hidden = true; }
    }
    var notes = box.querySelector('[data-szg-notes]'), note = box.querySelector('[data-szg-note]'), nh = box.querySelector('[data-szg-note-h]');
    if (note) { note.textContent = ch.note || ''; if (ch.product) note.setAttribute('dir', 'auto'); else note.removeAttribute('dir'); }
    if (nh) nh.textContent = (hasUnits ? T.how_to_measure : T.good_to_know) || '';
    if (notes) notes.hidden = !ch.note;
    var scope = box.querySelector('[data-szg-scope]');
    if (scope) { scope.textContent = fill(T.scope, { brand: ch.brand, kind: ch.kind }); scope.hidden = !(ch.brand || ch.kind); }
  }
  /* colour (optional): the colour picked on the product page / quick view, for the photos of the product part */
  OD.sizeGuide = function (chart, sel, colour) {
    if (!chart) return;
    var first = null;
    for (var i = 0; i < chart.units.length; i++) if (chart.units[i]) { first = chart.units[i]; break; }
    cur = { chart: chart, sel: sel || null, own: sel || null, unit: first, colour: colour || '', conv: null, fresh: true };
    render();
    var bd = doc.querySelector('[data-modal="size-guide"] .od-szg__body');
    if (bd && chart.product) bd.scrollTop = 0;
    if (OD.openModal) OD.openModal('size-guide');
  };

  function pickedColour(scope) {
    var a = scope.querySelector('[data-qa-swatch].is-selected');
    if (a) return a.getAttribute('data-qa-swatch');
    a = scope.querySelector('[data-option-value] ._selected_a8uha_45');
    a = a && a.closest('[data-option-value]');
    return a ? a.getAttribute('data-option-value') : '';
  }
  doc.addEventListener('change', function (e) {
    if (!e.target.matches || !e.target.matches('[data-szg-conv]')) return;
    cur.conv = e.target.value;
    render();
  });
  doc.addEventListener('click', function (e) {
    var mo = e.target.closest && e.target.closest('[data-szg-more]');
    if (mo) { toggleDesc(mo); return; }
    var u = e.target.closest && e.target.closest('[data-szg-unit]');
    if (u) { cur.unit = u.getAttribute('data-szg-unit'); render(); return; }
    var rw = e.target.closest && e.target.closest('[data-szg-row]');
    if (rw) { cur.sel = rw.getAttribute('data-szg-row'); render(); return; }
    var o = e.target.closest && e.target.closest('[data-sz-open]');
    if (!o) return;
    e.preventDefault();
    var n = o.parentElement, ch = null, sel = null;
    while (n && n !== doc.body) {
      if (n.__szChart) { ch = n.__szChart; sel = n.__szSel; break; }
      if (n.hasAttribute && n.hasAttribute('data-product-root')) { ch = chartOf(n); sel = n.__szSel; break; }
      n = n.parentElement;
    }
    OD.sizeGuide(ch, sel, ch && ch.product && n && n !== doc.body ? pickedColour(n) : '');
  });
})();
