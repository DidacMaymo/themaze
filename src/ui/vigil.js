// HUD de La Vigilia: aviso de uso (F), oleada, ofrendas, dones, caídas y marcadores. Lo monta y lo llama hud.js.
import { VIGIL, PERKS, BOONS, WEAPONS, FORGED, MOBS, ITEMS } from '../core/config.js';
import { offerAt, roman, ZONES } from '../core/vigil.js';
import { h, setText, setHtml, setClass, setVar, setAttr, show, money, key } from './dom.js';
import { icon } from './icons.js';

/** Texto del aviso: [icono, frase, detalle]. */
function wording(o, me) {
  switch (o.kind) {
    case 'raise': return ['medkit', `Levanta a ${o.name}`, 'Mantén pulsado'];
    case 'crack': return ['wall', 'Repara la grieta', 'Mantén pulsado'];
    case 'door': return ['lock', `Rompe el sello: ${o.zones.filter((z) => z !== me.zone).map((z) => ZONES[z]).join(' y ')}`, ''];
    case 'urn': return ['urn', 'Mete la mano en la urna', 'Un arma al azar'];
    case 'take': return [o.item, `Coge ${WEAPONS[o.item].name}`, 'Date prisa: la urna se cierra'];
    case 'weapon': return [o.item, o.name, WEAPONS[o.item].type + (me.primary ? `. Cambias ${WEAPONS[me.primary].name}` : '')];
    case 'ammo': return ['ammo', `Munición de ${o.name}`, ''];
    case 'flame': return ['flame', 'Prende la Llama', 'Despierta los altares y la forja'];
    case 'altar': return [PERKS[o.item].icon, PERKS[o.item].name, PERKS[o.item].desc];
    case 'forge': return ['melee', `Forja ${WEAPONS[o.item].name}`, `Se convierte en ${o.name}`];
  }
}

export function createVigilHud() {
  // --- aviso de uso ---
  const uIco = h('span', { class: 'use-ico' }), uTxt = h('b'), uSub = h('small'), uPrice = h('span', { class: 'use-price' }), uBar = h('i');
  const use = h('div', { class: 'use', hidden: true }, key('F'), uIco, h('div', { class: 'use-txt' }, uTxt, uSub), uPrice, h('div', { class: 'use-bar' }, uBar));
  // --- ofrendas, dones y óbolos que entran ---
  const perks = h('div', { class: 'offerings', role: 'img', 'aria-label': 'Tus ofrendas' }), gains = h('div', { class: 'gains', 'aria-hidden': 'true' });
  const boonEls = Object.fromEntries(['fury', 'gold'].map((k) => { const b = h('i'); return [k, { b, e: h('div', { class: 'boon', hidden: true, style: { '--c': BOONS[k].color } }, h('span', { html: icon(BOONS[k].icon) }), BOONS[k].name, b) }]; }));
  const boons = h('div', { class: 'boons' }, Object.values(boonEls).map((q) => q.e));
  // --- consejo y Minotauro ---
  const hint = h('div', { class: 'objective vhint', hidden: true }, h('span', { class: 'obj-txt' }));
  const bFill = h('i'), beast = h('div', { class: 'beast vbeast', hidden: true }, h('span', { html: icon('boss') }), h('b', {}, 'Minotauro'), h('div', { class: 'beast-bar' }, bFill));
  // --- en el suelo ---
  const dTxt = h('b'), dSub = h('span'), dBar = h('i'), down = h('div', { class: 'downed', hidden: true }, dTxt, h('div', { class: 'down-bar' }, dBar), dSub), veil = h('div', { class: 'downveil' });
  let purse = null, gainT = 0, boss = { n: -1, max: 1 };

  function drawUse(V) {
    const { S, me, local, world } = V;
    const o = S.phase === 'live' || S.phase === 'buy' ? offerAt(S, world.maze, { ...me, weapon: local.gun.id }) : null; show(use, o); if (!o) return;
    const [ic, txt, sub] = wording(o, { ...me, zone: world.roomAt(me.x, me.z) });
    setHtml(uIco, icon(ic)); setText(uTxt, txt); setText(uSub, o.can ? sub : o.why); setText(uPrice, o.price ? money(o.price) : ''); setClass(use, 'no', !o.can);
    const k = o.kind === 'raise' ? S.players.find((p) => p.id === o.id)?.raise || 0 : o.kind === 'crack' ? S.vigil.cracks[o.i] / VIGIL.planks : 0;
    show(uBar.parentNode, o.hold); setVar(uBar, '--v', k.toFixed(2));
  }
  function drawMoney(V) {
    const n = V.me.money; gainT -= V.dt; if (purse === null) purse = n;
    if (n === purse || gainT > 0) return;
    const d = n - purse; purse = n; gainT = 0.09;
    const e = h('span', { class: d > 0 ? '' : 'out', style: { '--x': (Math.random() * 3).toFixed(1) + 'rem' } }, (d > 0 ? '+' : '−') + money(Math.abs(d)));
    gains.append(e); while (gains.children.length > 8) gains.firstChild.remove(); setTimeout(() => e.remove(), 1000);
  }
  function hintFor(S) {
    if (S.phase === 'buy' || (S.phase === 'live' && !S.wave.n)) return 'Aguanta junto a las grietas y gana óbolos';
    if (S.phase !== 'live' || S.vigil.flame) return '';
    if (!S.vigil.doors.some(Boolean)) return S.wave.n > 1 ? 'Rompe un sello para abrir camino' : '';
    return 'Busca El Oráculo y prende la Llama';
  }

  return {
    els: [veil, use, perks, gains, boons, hint, beast, down],
    place(V) { const r = V.world.roomAt(V.me.x, V.me.z); return ZONES[r] || 'El Afuera'; },
    /** Reloj central: la oleada en romanos o la cuenta atrás del respiro. */
    clock({ S }, { num, lbl, fg, clock }) {
      const W = S.wave || { n: 0, left: 0, in: 0 }, buy = S.phase === 'buy', rest = !buy && S.phase === 'live' && W.in > 0;
      const t = buy ? String(Math.max(0, Math.ceil(S.left))) : rest ? String(W.in) : roman(W.n) || '—';
      setText(num, t); setText(lbl, buy ? 'empieza' : rest ? 'respiro' : W.left ? `quedan ${W.left}` : 'oleada'); setClass(clock, 'long', t.length > 3); setClass(clock, 'wave', !buy && !rest); setClass(clock, 'warn', false);
      if (!buy && !rest && W.left > (this.size || 0)) this.size = W.left; if (rest || buy) this.size = 0;
      setVar(fg, 'stroke-dashoffset', (100 - 100 * (buy ? S.left / VIGIL.rules.buyTime : rest ? W.in / VIGIL.rest : W.left / Math.max(1, this.size))).toFixed(1));
    },
    update(V) {
      const { S, me } = V, on = !!S.vigil; for (const e of [perks, gains, boons]) show(e, on);
      if (!on) { for (const e of [use, hint, beast, down, veil]) show(e, false); purse = null; return; }
      drawUse(V); drawMoney(V);
      setHtml(perks, me.perks.map((k) => `<span style="--c:${PERKS[k].color}" title="${PERKS[k].name}">${icon(PERKS[k].icon)}</span>`).join(''));
      for (const [k, q] of Object.entries(boonEls)) { const t = S.vigil.boons[k]; show(q.e, t > 0); if (t > 0) { setVar(q.b, '--v', (t / VIGIL.drop.boon).toFixed(2)); setClass(q.e, 'last', t < 5); } }
      const tip = hintFor(S); show(hint, tip && me.alive); if (tip) setText(hint.firstChild, tip);
      const b = S.mobs.find((m) => m.on && m.k === 'boss'); show(beast, b);
      if (b) { if (boss.n !== b.n) boss = { n: b.n, max: 1 }; boss.max = Math.max(boss.max, b.hp); setVar(bFill, '--v', (b.hp / boss.max).toFixed(3)); setClass(beast, 'stun', b.st === 6); }
      const d = me.alive && me.down > 0; show(down, d); show(veil, d);
      if (d) {
        const up = me.raise > 0.01, by = up && !me.selfUp && S.players.find((p) => p.id !== me.id && p.alive && !(p.down > 0) && Math.hypot(p.x - me.x, p.z - me.z) < 2.2);
        setText(dTxt, me.selfUp ? 'La semilla te devuelve' : by ? `${by.name} te levanta` : 'Has caído'); setText(dSub, me.selfUp ? 'Aguanta' : by ? '' : S.players.length > 1 ? 'Dispara y arrástrate hacia los tuyos' : '');
        setClass(down, 'up', me.selfUp || by); setVar(dBar, '--v', (me.selfUp || by ? me.raise : me.down / VIGIL.bleed).toFixed(3)); setVar(veil, 'opacity', me.selfUp || by ? 0.45 : (1 - 0.5 * me.down / VIGIL.bleed).toFixed(2));
      }
    },
    /** [id, icono, estilo, x, y, z, texto] */
    markers({ S, me }, items) {
      for (const p of S.players) if (p.id !== me.id && p.alive && p.down > 0) items.push(['v' + p.id, 'medkit', 'foe', p.x, p.y + 1.1, p.z, p.name]);
      for (const d of S.vigil.drops) if (d.t > 5 || Math.floor(d.t * 2) % 2 === 0) items.push(['b' + d.id, BOONS[d.k].icon, 'near', d.x, 1.6, d.z, '']);
    },
    /** Devuelve true si el suceso queda atendido aquí. */
    event(e, { S, me }, { announce, feedRow, who, pop, mark }) {
      const p = e.id !== undefined && S.players.find((o) => o.id === e.id), mine = e.id === me.id, line = (ic, ...t) => p && feedRow([who(S, p), h('span', { class: 'feed-w gold', html: icon(ic) }), ...t.map((s) => h('span', {}, s))], mine);
      switch (e.t) {
        case 'mobHit': if (e.by === me.id) mark(e.head); return true;
        case 'mobDie':
          if (e.by === me.id) mark(true);
          if (e.k === 'boss') announce('Minotauro abatido', 'Pero la noche sigue', 'gold', 2800, 3);
          return true;
        case 'round': purse = null; announce('La Vigilia', S.players.length > 1 ? 'Aguantad la noche' : 'Aguanta la noche', 'gold', 3000, 2); return true;
        case 'live': return true;
        case 'wave': {
          const K = MOBS[e.fresh];
          announce(`Oleada ${roman(e.n)}`, e.hunter ? 'El Minotauro baja a cazar' : K ? `Llega: ${K.name}. ${K.tip}` : e.n === 1 ? 'Ya arañan las tablas' : '', 'bad', 3200, 2); return true;
        }
        case 'waveEnd': announce('Silencio', 'Repara, compra y respira. Los muros van a moverse', 'gold', 2800, 2); return true;
        case 'shift': case 'gate': case 'collapse': return true;
        case 'roar': if (e.hot) return false; announce('El Minotauro te ha olido', 'Esquívalo junto a un muro y quedará aturdido', 'bad', 2200, 1); return true;
        case 'open': { const d = e.i !== undefined && e.zone; line('lock', d ? ZONES[d] : 'Sello roto'); return true; }
        case 'down': if (!mine && p) announce(`${p.name} ha caído`, e.self ? 'Su semilla lo levantará' : 'Llega hasta su lado y mantén F', 'bad', 2600, 3); return true;
        case 'raise': if (e.by) { const b = S.players.find((o) => o.id === e.by); if (b && p) feedRow([who(S, b), h('span', { class: 'feed-w gold', html: icon('medkit') }), who(S, p)], mine || e.by === me.id); } return true;
        case 'buy': if (mine) pop([h('span', { html: icon(e.item) }), WEAPONS[e.item]?.name ?? ITEMS[e.item]?.name ?? '']); return true;
        case 'ammo': if (mine) pop([h('span', { html: icon('ammo') }), 'Munición al completo']); return true;
        case 'urn': if (e.act === 'move') announce('La urna se ha cansado', 'Búscala en otro pedestal', '', 2400, 1); else if (e.act === 'offer' && e.item === 'keraunos') announce('Keraunos', 'El rayo cautivo', 'gold', 2400, 2); return true;
        case 'flame': announce('La Llama arde', 'Altares y forja despiertan', 'gold', 3000, 3); return true;
        case 'perk': { const K = PERKS[e.k]; if (mine) announce(K.name, `${K.god}: ${K.desc.toLowerCase()}`, 'gold', 2600, 2); else line(K.icon, K.name); return true; }
        case 'forge': if (mine) announce(FORGED[e.w], 'Forjada: más del doble de daño', 'gold', 2800, 2); else line('melee', FORGED[e.w]); return true;
        case 'boon': announce(BOONS[e.k].name, BOONS[e.k].desc, 'gold', 2400, 3); return true;
        case 'deny': if (mine) use.animate([0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(calc(-50% + ${x}px))` })), 260); return true;
        case 'roundEnd': announce(`Oleada ${roman(Math.max(1, S.wave.n))}`, S.players.length > 1 ? 'La noche os ha vencido' : 'La noche te ha vencido', 'bad', 6500, 4); return true;
        case 'plank': case 'drop': case 'chain': return true;
      }
      return false;
    },
  };
}
