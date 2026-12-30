// Tienda (B). Teclas 1-9 y 0 mientras está abierta.
import { WEAPONS, ITEMS } from '../core/config.js';
import { h, setText, setHtml, setClass, setAttr, show, money, mmss, dec2, key } from './dom.js';
import { icon } from './icons.js';
import { canBuy } from './hud.js';

const GUNS = ['wasp', 'thunder', 'reaper', 'needle'], GEAR = ['vest', 'plate', 'medkit', 'nade', 'map', 'compass'];
const KEYS = Object.fromEntries([...GUNS, ...GEAR].map((id, i) => [String((i + 1) % 10), id]));
/** Segundos para eliminar a 100 de vida, al cuerpo y de cerca. */
export const ttk = (w) => (Math.ceil(100 / (w.dmg * w.pellets)) - 1) * 60 / w.rpm;
const STATS = [
  ['Daño', (w) => w.dmg * w.pellets, (w) => (w.pellets > 1 ? `${w.dmg}×${w.pellets}` : String(w.dmg)), 100],
  ['Disparos/min', (w) => w.rpm, (w) => String(w.rpm), 820],
  ['Alcance', (w) => w.near, (w) => w.near + ' m', 60],
  ['Cargador', (w) => w.mag, (w) => String(w.mag), 30],
  ['En matar', (w) => 1.6 - ttk(w), (w) => (ttk(w) > 0 ? dec2(ttk(w)) + ' s' : 'Un tiro'), 1.6],
];

/** Estado de un artículo: {price, owned, full, afford} — misma lógica que Match.buy */
export function offer(S, me, id) {
  const w = WEAPONS[id];
  if (w) { const refund = S.phase === 'buy' && me.primary ? WEAPONS[me.primary].price : 0, owned = me.primary === id; return { price: Math.max(0, w.price - refund), refund: refund > 0 && !owned, owned, afford: me.money + refund >= w.price }; }
  const it = ITEMS[id], armor = { vest: 25, plate: 50 }[id];
  const owned = armor ? me.armor >= armor : it.max ? me.items[id] >= it.max : !!me.items[id];
  return { price: it.price, owned, count: it.max ? me.items[id] : 0, afford: me.money >= it.price };
}

export function createShop(ctx) {
  const { api } = ctx;
  let open = false, V = null, sig = '';
  const cash = h('strong'), timer = h('strong'), timerLbl = h('span', { class: 'lbl' });
  const buy = (id) => {
    if (!V) return;
    const o = offer(V.S, V.me, id), row = cells.get(id);
    if (!canBuy(V) || o.owned || !o.afford) { api.sound?.('error'); row.el.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 160); return; }
    api.sound?.('buy'); api.buy(id);
  };
  const cells = new Map();
  const mk = (id, k, cls, ...body) => {
    const c = { price: h('span', { class: 'sh-price' }), note: h('span', { class: 'sh-note' }) };
    c.el = h('button', { class: cls, type: 'button', onclick: () => buy(id) }, k ? key(k) : h('span', { class: 'key ghost' }), body, h('span', { class: 'sh-buy' }, c.price, c.note));
    cells.set(id, c); return c.el;
  };
  const gunRow = (id, k) => {
    const w = WEAPONS[id];
    return mk(id, k, 'sh-gun', h('span', { class: 'sh-gico', html: icon(id) }), h('span', { class: 'sh-name' }, h('b', {}, w.name), h('small', {}, w.type)),
      STATS.map(([label, v, f, max]) => h('span', { class: 'sh-stat', 'aria-label': `${label}: ${f(w)}` }, h('span', {}, f(w)), h('i', { style: { '--v': Math.min(1, v(w) / max).toFixed(2) } }))));
  };
  const close = h('button', { class: 'btn small', type: 'button', onclick: () => toggle(false) }, 'Cerrar', key('B'));
  const el = h('section', { class: 'screen shop', hidden: true, 'aria-label': 'Tienda' }, h('div', { class: 'shop-box' },
    h('header', {}, h('h2', {}, 'Tienda'), h('div', { class: 'sh-cash' }, h('span', { html: icon('coin') }), cash, h('span', { class: 'lbl' }, 'óbolos')), h('div', { class: 'sh-time' }, timerLbl, timer), close),
    h('div', { class: 'sh-head' }, h('span', { class: 'sh-sec' }, 'Armas'), STATS.map(([l]) => h('span', {}, l)), h('span', {}, 'Precio')),
    h('div', { class: 'sh-guns' }, gunRow('pulse', ''), GUNS.map((id, i) => gunRow(id, String(i + 1)))),
    h('h3', { class: 'sh-sec' }, 'Equipo'),
    h('div', { class: 'sh-gear' }, GEAR.map((id, i) => mk(id, String((i + 5) % 10), 'sh-item', h('span', { class: 'sh-iico', html: icon(id) }), h('span', { class: 'sh-name' }, h('b', {}, ITEMS[id].name), h('small', {}, ITEMS[id].desc))))),
    h('p', { class: 'sh-foot' }, 'Las armas y el equipo duran una ronda. Los óbolos que no gastes se conservan.')));

  function update(v) {
    V = v;
    const { S, me } = V, ok = canBuy(V);
    setText(cash, money(me.money));
    const mz = S.game === 'maze';
    setText(timerLbl, S.phase === 'buy' ? (mz ? 'Se abre el Claro en' : 'Se abre la bóveda en') : !me.alive ? 'Vuelves en' : ok ? (mz ? 'Estás en el Claro' : 'Bóveda abierta') : mz ? 'Solo en el Claro' : 'Solo en una bóveda');
    for (const id of ['map', 'compass']) show(cells.get(id).el, !mz); // en el Super Maze perderse es el juego
    setText(timer, S.phase === 'buy' ? mmss(S.left) : !me.alive ? mmss(me.respawnIn) : '');
    setClass(timer, 'hot', S.phase === 'buy' && S.left <= 5);
    const s = [me.money, me.primary, me.armor, me.items.medkit, me.items.nade, me.items.map, me.items.compass, S.phase, ok].join();
    if (s === sig) return; sig = s;
    setClass(el, 'closed', !ok);
    for (const [id, c] of cells) {
      if (id === 'pulse') { setText(c.price, 'De serie'); setAttr(c.el, 'disabled', true); setClass(c.el, 'base', true); continue; }
      const o = offer(S, me, id);
      setClass(c.el, 'owned', o.owned); setClass(c.el, 'poor', !o.owned && !o.afford); setAttr(c.el, 'aria-disabled', !ok || o.owned || !o.afford ? 'true' : false);
      setHtml(c.price, o.owned ? icon('check') : money(o.price));
      setText(c.note, o.owned ? (o.count ? `Llevas ${o.count}` : 'Equipado') : !o.afford ? `Faltan ${money(o.price - me.money)}` : o.refund ? 'por cambio' : o.count ? `Llevas ${o.count}` : '');
    }
  }
  function toggle(on, v) {
    if (on === open) return open;
    if (on && !v && !V) return open;
    open = on; show(el, on);
    if (on) { sig = ''; update(v || V); } else if (el.contains(document.activeElement)) document.activeElement.blur();
    api.onShop?.(open);
    return open;
  }
  return {
    el, update, toggle,
    get open() { return open; },
    event(e) { if (e.t === 'live' && open) toggle(false); },
    key(e) {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      const id = KEYS[e.code.replace(/^(Digit|Numpad)/, '')];
      if (id) { buy(id); e.preventDefault(); e.stopImmediatePropagation(); }
      else if (e.key === 'Escape') { toggle(false); e.preventDefault(); e.stopImmediatePropagation(); }
    },
  };
}
