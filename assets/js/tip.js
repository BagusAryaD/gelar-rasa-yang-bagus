import { $ } from './state.js';

export function initTip() {
  const tip = $('#tip');
  let current = null;
  const show = (el) => {
    const html = el.dataset.tipHtml;
    const text = el.dataset.tip;
    if (!html && !text) return;
    current = el;
    if (html) tip.innerHTML = html; else tip.textContent = text;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    const pad = 8;
    const x = Math.min(window.innerWidth - tw - pad, Math.max(pad, r.left + r.width / 2 - tw / 2));
    // taruh di bawah pemicu; kalau ruang bawah kurang (mis. filterbar mobile menempel di bawah
    // layar) balik ke atas supaya tooltip tidak terpotong
    const below = window.innerHeight - r.bottom - pad;
    let y;
    if (below >= th) y = r.bottom + 6;
    else if (r.top - th - 6 >= pad) y = r.top - th - 6;
    else y = Math.max(pad, Math.min(window.innerHeight - th - pad, r.bottom + 6));
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  };
  const hide = () => { current = null; tip.hidden = true; };
  document.addEventListener('mouseover', (e) => {
    // di layar sentuh, Chromium tetap memancarkan mouseover tiruan setelah tap — kalau tidak
    // dibatasi, tooltip muncul menutupi sheet filter setiap kali opsi rentang dipilih
    if (!window.matchMedia('(hover: hover)').matches) return;
    const el = e.target.closest('[data-tip],[data-tip-html]');
    if (el) show(el);
  });
  document.addEventListener('mouseout', (e) => {
    const el = e.target.closest('[data-tip],[data-tip-html]');
    if (el && !el.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest('[data-tip],[data-tip-html]');
    // hanya muncul untuk fokus keyboard: tap di layar sentuh juga memicu focusin dan
    // tooltip akan menutupi sheet filter
    if (el && el.matches(':focus-visible')) show(el);
  });
  document.addEventListener('focusout', hide);
  window.addEventListener('scroll', hide, true);
}

