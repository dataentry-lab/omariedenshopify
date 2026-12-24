/* od-giftwrap.js — free gift wrapping and card in the bag (snippets/gift-option.liquid).
   Saved as cart attributes through /cart/update.js while the shopper types; checkout waits for a pending save.
   The drawer and the bag page can both be on screen, and both re-render, so one state paints every copy. */
(function () {
  'use strict';
  const OD = window.OD;
  if (!OD || !OD.cartUrl) return;
  const KEYS = { to: 'Gift to', msg: 'Gift message', from: 'Gift from' };
  const all = () => Array.prototype.slice.call(document.querySelectorAll('[data-gift]'));
  let state = null;
  let timer = null;
  let saving = Promise.resolve(true);
  let dirty = false;
  let status = '';

  function read(el) {
    const v = (k) => { const f = el.querySelector('[data-gift-input="' + k + '"]'); return f ? f.value : ''; };
    return { on: el.classList.contains('is-on'), to: v('to'), msg: v('msg'), from: v('from') };
  }
  function paint(el) {
    el.setAttribute('data-gift-ready', '');
    el.classList.toggle('is-on', state.on);
    el.querySelector('[data-gift-toggle]').setAttribute('aria-checked', state.on);
    el.querySelector('[data-gift-panel]').hidden = !state.on;
    Object.keys(KEYS).forEach((k) => {
      const f = el.querySelector('[data-gift-input="' + k + '"]');
      if (f && f !== document.activeElement && f.value !== state[k]) f.value = state[k];
      const p = el.querySelector('[data-gift-show="' + k + '"]');
      if (!p) return;
      const empty = k === 'msg' && !state[k];
      p.textContent = empty ? el.getAttribute('data-t-preview') : state[k];
      p.classList.toggle('is-empty', empty);
    });
    el.querySelector('[data-gift-count]').textContent = state.msg.length;
    el.querySelector('[data-gift-save]').textContent = el.getAttribute('data-t-' + (status || 'save'));
  }
  const paintAll = () => all().forEach(paint);

  function save() {
    clearTimeout(timer);
    if (!dirty) return saving;
    dirty = false;
    const s = Object.assign({}, state);
    const attributes = { Gift: s.on ? 'Yes' : '' };
    Object.keys(KEYS).forEach((k) => { attributes[KEYS[k]] = s.on ? s[k].trim() : ''; });
    // the packing slip can only print the order note, so the card is written there too (the order page shows it under Notes)
    const note = s.on ? ['GIFT: wrapping and card', 'To: ' + attributes['Gift to'], 'Message: ' + attributes['Gift message'], 'From: ' + attributes['Gift from']].join('\n') : '';
    status = 'saving'; paintAll();
    saving = saving.then(() => OD.cartRequest(OD.cartUrl.replace(/\/$/, '') + '/update.js', { attributes: attributes, note: note }))
      .then(() => { status = dirty ? '' : 'saved'; paintAll(); return true; })
      .catch(() => {
        dirty = true; status = ''; paintAll();
        const el = all()[0];
        if (el && OD.toast) OD.toast(el.getAttribute('data-t-error'), 'error');
        return false;
      });
    return saving;
  }
  function changed(wait) {
    dirty = true; status = '';
    paintAll();
    clearTimeout(timer);
    timer = setTimeout(save, wait);
  }

  document.addEventListener('click', (e) => {
    const toggle = e.target.closest('[data-gift-toggle]');
    if (toggle) { e.preventDefault(); state = state || read(toggle.closest('[data-gift]')); state.on = !state.on; changed(0); return; }
    if (e.target.closest('[data-gift-save]')) { e.preventDefault(); dirty = true; save(); return; }
    // checkout: finish saving the card first
    const go = e.target.closest('button[name="checkout"]');
    if (go && go.form && (dirty || status === 'saving')) {
      e.preventDefault();
      save().then((ok) => { if (ok) go.form.requestSubmit ? go.form.requestSubmit(go) : go.click(); });
    }
  }, true);
  document.addEventListener('input', (e) => {
    const f = e.target.closest('[data-gift-input]');
    if (!f) return;
    state = state || read(f.closest('[data-gift]'));
    state[f.getAttribute('data-gift-input')] = f.value;
    changed(700);
  });
  document.addEventListener('change', (e) => { if (e.target.closest('[data-gift-input]')) save(); });

  function boot() {
    const first = all()[0];
    // the card of the customer who logged out (snippets/bag-out.liquid, bag-sync.liquid) is not for the next person
    if (OD.giftForget) { state = { on: false, to: '', msg: '', from: '' }; paintAll(); }
    if (first && !state) state = read(first);
    all().forEach((el) => el.setAttribute('data-gift-ready', ''));
    new MutationObserver(() => {
      const fresh = all().filter((el) => !el.hasAttribute('data-gift-ready'));
      if (!fresh.length) return;
      if (!state) state = read(fresh[0]);
      fresh.forEach(paint);
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
