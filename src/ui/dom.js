// Utilidades DOM. Los `set*` solo escriben si el valor cambia: el HUD puede llamarlos cada fotograma.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}
const cache = new WeakMap();
const changed = (el, k, v) => {
  let c = cache.get(el);
  if (!c) cache.set(el, c = new Map());
  if (c.get(k) === v) return false;
  c.set(k, v); return true;
};
export const setText = (el, v) => { if (changed(el, 'text', v)) el.textContent = v; };
/** Solo para HTML propio (iconos); nunca con nombres de jugador. */
export const setHtml = (el, v) => { if (changed(el, 'html', v)) el.innerHTML = v; };
export const setClass = (el, c, on) => { on = !!on; if (changed(el, '.' + c, on)) el.classList.toggle(c, on); };
export const setVar = (el, k, v) => { if (changed(el, k, v)) el.style.setProperty(k, v); };
export const setAttr = (el, k, v) => { if (changed(el, '@' + k, v)) { if (v === false || v == null) el.removeAttribute(k); else el.setAttribute(k, v === true ? '' : v); } };
export const show = (el, on) => { on = !!on; if (changed(el, 'show', on)) el.hidden = !on; };

export const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const nf1 = new Intl.NumberFormat('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), nf2 = new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const dec1 = (n) => nf1.format(n);
export const dec2 = (n) => nf2.format(n);
/** 1250 -> "1 250" (espacio fino, sin salto). */
export const money = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u202f');
export const key = (k) => h('kbd', { class: 'key' }, k);
