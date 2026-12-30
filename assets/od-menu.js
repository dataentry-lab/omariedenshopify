/* od-menu: side menu drawer (mobile + desktop).
   Loaded after theme.js, so window.OD (openModal/closeModal/setAccordion/$/$$/on) is available.
   - Header hamburger [data-open-mobile-nav] now opens the "menu" modal (drawer) instead of the old mobile nav.
   - Level-2 panels slide in over level 1 inside the same drawer; back slides them out; close closes everything.
   - Inside a level-2 panel only one accordion is open at a time. */
(function () {
  'use strict';
  var OD = window.OD || {};
  var $ = OD.$ || function (s, c) { return (c || document).querySelector(s); };
  var $$ = OD.$$ || function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var OPEN = 'is-open';

  function drawer() { return $('[data-side-menu]'); }
  function openModal(name) { if (OD.openModal) OD.openModal(name); }

  // 1. Hamburger: capture-phase so theme.js's old mobile-nav handler (and the generic data-open-modal handler) never run.
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-open-mobile-nav]') : null;
    if (!t) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    openModal('menu');
  }, true);

  function showPanel(root, idx) {
    var panel = $('[data-sm-panel="' + idx + '"]', root);
    if (!panel) return;
    $$('.od-sm__panel--l2.' + OPEN, root).forEach(function (p) { if (p !== panel) hidePanel(p); });
    var body = $('.od-sm__body', panel);
    if (body) body.scrollTop = 0;
    panel.classList.add(OPEN);
    root.classList.add('is-l2'); // level 1 steps back
    panel.setAttribute('aria-hidden', 'false');
    $$('[data-sm-open]', root).forEach(function (b) { b.setAttribute('aria-expanded', b.getAttribute('data-sm-open') === String(idx) ? 'true' : 'false'); });
  }
  function hidePanel(panel) {
    panel.classList.remove(OPEN);
    panel.setAttribute('aria-hidden', 'true');
  }
  function resetPanels(root) {
    $$('.od-sm__panel--l2', root).forEach(hidePanel);
    root.classList.remove('is-l2');
    $$('[data-sm-acc].' + OPEN, root).forEach(function (a) { setGroup(a, false); });
    $$('[data-sm-open]', root).forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    var l1 = $('[data-sm-level1] .od-sm__body', root);
    if (l1) l1.scrollTop = 0;
  }

  // 2. Level 1 -> level 2, back, keyboard support for the div "buttons"
  document.addEventListener('click', function (e) {
    var root = drawer();
    if (!root || !e.target.closest || !root.contains(e.target)) return;
    var open = e.target.closest('[data-sm-open]');
    if (open) { e.preventDefault(); showPanel(root, open.getAttribute('data-sm-open')); return; }
    var back = e.target.closest('[data-sm-back]');
    if (back) { e.preventDefault(); var p = back.closest('.od-sm__panel--l2'); if (p) hidePanel(p); root.classList.remove('is-l2'); $$('[data-sm-open]', root).forEach(function (b) { b.setAttribute('aria-expanded', 'false'); }); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target;
    if (!t || !t.closest || !t.matches('[data-sm-back], [data-close-modal="menu"]')) return;
    e.preventDefault();
    t.click();
  });

  // 3. Groups of level 2: they unfold with grid rows (od-menu.css), only one is open at a time (30 Dec 2026, before: theme.js data-accordion).
  function setGroup(acc, open) {
    var btn = $('[data-sm-acc-btn]', acc), img = btn && $('img[data-icon-plus]', btn);
    acc.classList.toggle(OPEN, open);
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (img) img.src = img.getAttribute(open ? 'data-icon-minus' : 'data-icon-plus');
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-sm-acc-btn]');
    if (!btn) return;
    var acc = btn.closest('[data-sm-acc]'), open = !acc.classList.contains(OPEN);
    $$('[data-sm-acc].' + OPEN, acc.parentNode).forEach(function (o) { if (o !== acc) setGroup(o, false); });
    setGroup(acc, open);
  });
  // My account row of a signed-in customer
  document.addEventListener('click', function (e) {
    var go = e.target.closest && e.target.closest('[data-sm-go]');
    if (!go) return;
    if (OD.pages) OD.pages.go(go.getAttribute('data-sm-go'), go); else window.location.href = go.getAttribute('data-sm-go');
  });

  // 4. Reset to level 1 after the drawer has closed (modal system removes the show class; watch for it).
  function init() {
    var root = drawer();
    if (!root) return;
    var showCls = root.getAttribute('data-show-class') || 'od-sm--show';
    var timer = null;
    if (window.MutationObserver) {
      new MutationObserver(function () {
        var shown = root.classList.contains(showCls);
        clearTimeout(timer);
        if (!shown) timer = setTimeout(function () { resetPanels(root); }, 540); // after the drawer is out (.48s)
      }).observe(root, { attributes: true, attributeFilter: ['class'] });
    }
    document.addEventListener('od:modal:open', function (e) {
      if (!e.detail || e.detail.name !== 'menu') return;
      clearTimeout(timer);
      var close = $('[data-sm-level1] [data-close-modal="menu"]', root);
      if (close && close.focus) setTimeout(function () { try { close.focus({ preventScroll: true }); } catch (err) { /* noop */ } }, 540);
    });
  }

  // 5. Desktop menu (30 Dec 2026): it unrolls, between two tabs only its content changes. The pointer rests 90 ms on a tab before it opens and
  //    160 ms outside before it closes. Until this file is there the :hover rule of omarieden.css shows the menu as before.
  var nav = $('[data-nav]'), cur = null, timer5 = 0, touch = false;
  function panelOf(li) { return $('._megaMenu_5jgb7_39', li); }
  function held() { return !!(OD.pages && OD.pages.waiting()); } // a tapped link is loading: the menu stays
  function mega(li) {
    clearTimeout(timer5);
    if (li === cur || held()) return;
    var was = cur, p = li && panelOf(li), q = was && panelOf(was);
    cur = li;
    if (p && !nav.style.getPropertyValue('--od-mg-h')) sizeMega();
    if (p && q) { p.classList.add('is-cut'); q.classList.add('is-cut'); p.classList.add('is-sw'); }
    else if (p) p.classList.remove('is-sw');
    if (was) was.classList.remove(OPEN);
    if (li) li.classList.add(OPEN);
    if (p && q) requestAnimationFrame(function () { requestAnimationFrame(function () { p.classList.remove('is-cut'); q.classList.remove('is-cut'); }); });
  }
  function sizeMega() { // one height for every tab, so nothing jumps when the content changes
    nav.style.removeProperty('--od-mg-h');
    var h = $$('._megaMenu_5jgb7_39', nav).reduce(function (m, p) { return Math.max(m, p.offsetHeight); }, 0);
    if (h) nav.style.setProperty('--od-mg-h', h + 'px');
  }
  function megaInit() {
    if (!nav) return;
    nav.classList.add('od-nav--js');
    document.addEventListener('pointerdown', function (e) {
      touch = e.pointerType === 'touch';
      if (cur && !nav.contains(e.target)) { if (held()) OD.pages.stop(); mega(null); }
    }, true);
    $$('[data-nav-item]', nav).forEach(function (li) {
      li.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch') return;
        clearTimeout(timer5);
        timer5 = setTimeout(function () { mega(panelOf(li) ? li : null); }, 90);
      });
      // touch: the first tap on a tab opens its menu, the second one follows the link
      var a = $('a', li);
      if (a && a.parentNode === li && panelOf(li)) a.addEventListener('click', function (e) { if (touch && cur !== li) { e.preventDefault(); mega(li); } });
    });
    nav.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'touch') return;
      clearTimeout(timer5);
      timer5 = setTimeout(function () { mega(null); }, 160);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') mega(null); });
    document.addEventListener('od:page:hide', function () { mega(null); });
    document.addEventListener('od:mega:close', function () { mega(null); }); // the next page starts under it (od-pages.js, shell)
    var rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { nav.style.removeProperty('--od-mg-h'); if (cur) sizeMega(); }, 200); }, { passive: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); megaInit(); }); else { init(); megaInit(); }
})();
