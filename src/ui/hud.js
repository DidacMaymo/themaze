// HUD de combate. update(V) corre cada fotograma: nada de crear nodos ni leer layout aquí.
import { RULES, MOBS, WEAPONS, CHARS, ITEMS, CORNER_NAMES, PERKS } from '../core/config.js';
import { playerColor, playerById, poolOf, ultReady, rulesOf, hasThread, DUO_NAMES } from '../core/view.js';
import { h, setText, setHtml, setClass, setVar, setAttr, show, mmss, money, key } from './dom.js';
import { icon } from './icons.js';
import { createMinimap } from './minimap.js';
import { createVigilHud } from './vigil.js';
import { gunName as nameOf } from '../core/vigil.js';

const GATES = ['Norte', 'Este', 'Sur', 'Oeste'];
const ROOMS = { vault: 'Bóveda', shrine: 'Santuario', gate: 'Puerta', heart: 'Corazón', lair: 'Guarida' };
const CAUSE = { melee: 'cuerpo a cuerpo', nade: 'un orbe volátil', trap: 'un cepo', miasma: 'miasma' };
const BEAST = { goblin: 'Te ha cazado un duende', hound: 'Te ha devorado un Cerbero', amphora: 'Te ha reventado un ánfora maldita', shade: 'Un Espectro se ha llevado tu alma', gorgon: 'La Gorgona te ha convertido en piedra', cyclops: 'Te ha fulminado un Cíclope', boss: 'Te ha aplastado un minotauro', lost: 'Un Perdido te ha arrastrado con los suyos', bleed: 'Nadie llegó a tiempo', spikes: 'Has caído en los pinchos', saw: 'Te ha alcanzado una sierra' };
const FX = { root: ['trap', 'Atrapado', 'bad'], blind: ['eyeoff', 'Minimapa apagado', 'bad'], protect: ['shield', 'Protegido', ''], invis: ['ghost', 'Invisible', ''], ghost: ['vesper_x', 'Sin paredes', ''], over: ['bolt', 'Sobrecarga', ''], omni: ['eye', 'Omnisciencia', ''], thread: ['compass', 'Hilo a la salida', ''] };
export const canBuy = (V) => !V.S.vigil && (V.S.phase === 'buy' || (V.S.phase === 'live' && (!V.me.alive || V.world.isShop(V.me.x, V.me.z))));
/** Tangente de medio campo VERTICAL. `cam.fov` es horizontal en 4:3, igual que en render/index.js. */
const tanV = (fov) => Math.tan(fov * Math.PI / 360) * 0.75;
const anim = (el, frames, ms, extra) => el.animate(frames, { duration: ms, easing: 'ease-out', ...extra });

/** Qué hacer ahora: {icon, text, sub, tone} */
export function objectiveLine(V) {
  const { S, me, world } = V, left = S.need - poolOf(S, me), plural = (n) => `${n} sigilo${n === 1 ? '' : 's'}`;
  if (S.game === 'vigil') return null; // lo cuenta src/ui/vigil.js
  if (S.game === 'maze') {
    if (S.phase === 'buy') return { icon: 'coin', text: 'Equípate. Fuera del Claro nadie está a salvo', tone: '' };
    if (S.phase !== 'live') return null;
    if (S.gate >= 0) return { icon: 'gate', text: 'La salida está a la vista de todos: corre', tone: 'bad' };
    if (hasThread(S, me)) return { icon: 'gate', text: 'Sigue el hilo dorado hasta la salida', tone: 'gold' };
    return { icon: 'gate', text: 'Encuentra la única salida', tone: '' };
  }
  if (S.phase === 'buy') return { icon: 'coin', text: 'Equípate. La caza empieza al abrirse la bóveda', tone: '' };
  if (S.phase !== 'live') return null;
  const foe = S.players.filter((p) => p.marked && p.team !== me.team).sort((a, b) => b.extract - a.extract)[0];
  if (me.marked) {
    const inGate = world.roomAt(me.x, me.z) === world.maze.gates[S.gate]?.id;
    if (me.contested) return { icon: 'gate', text: 'Hay un rival en la sala: échalo para escapar', tone: 'bad' };
    if (inGate) return { icon: 'gate', text: 'Aguanta dentro de la sala', tone: 'gold' };
    return { icon: 'gate', text: `Estás marcado: corre a la puerta ${GATES[S.gate] ?? ''}`, tone: 'gold' };
  }
  if (foe) return foe.extract > 0
    ? { icon: 'gate', text: `${foe.name} está escapando: entra en la sala`, tone: 'bad' }
    : { icon: 'skull', text: `${foe.name} tiene ${plural(foe.sigils)}: impide que llegue a la puerta`, tone: 'bad' };
  const mate = S.players.find((p) => p.marked && p.team === me.team && p.id !== me.id);
  if (mate) return { icon: 'gate', text: `Escolta a ${mate.name} hasta la puerta ${GATES[S.gate] ?? ''}`, tone: 'gold' };
  if (!S.sigils.some((s) => !s.by)) return { icon: 'sigil', text: 'No quedan sigilos libres: róbaselos a un rival', tone: '' };
  return { icon: 'sigil', text: left < S.need ? `Te ${left === 1 ? 'falta' : 'faltan'} ${plural(left)}` : `Encuentra ${plural(left)}`, tone: '' };
}

export function createHud(ctx) {
  
  const ring = (cls, r) => `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><circle class="bg" cx="50" cy="50" r="${r}" pathLength="100"/><circle class="fg" cx="50" cy="50" r="${r}" pathLength="100"/></svg>`;

  // --- arriba: jugadores y reloj del laberinto ---
  const chips = Array.from({ length: 4 }, () => {
    const c = { ico: h('span', { class: 'chip-ico' }), name: h('span', { class: 'chip-name' }), pips: h('span', { class: 'pips' }), sig: h('span', { class: 'chip-sig' }) };
    c.el = h('div', { class: 'chip', hidden: true }, c.ico, h('div', { class: 'chip-txt' }, c.name, c.pips), c.sig);
    return c;
  });
  const clockNum = h('span', { class: 'clock-num' }), clockLbl = h('span', { class: 'clock-lbl' });
  const clock = h('div', { class: 'clock', html: ring('clock-ring', 45) }); clock.append(clockNum, clockLbl);
  const clockFg = clock.querySelector('.fg');
  const top = h('div', { class: 'topbar' }, h('div', { class: 'side l' }, chips[0].el, chips[1].el), clock, h('div', { class: 'side r' }, chips[2].el, chips[3].el));
  const objTxt = h('span', { class: 'obj-txt' }), objSub = h('span', { class: 'obj-sub' });
  const relicBox = h('div', { class: 'relics', role: 'img', 'aria-label': 'Tus sigilos' }), relics = Array.from({ length: 4 }, () => h('span', { class: 'relic', html: icon('sigil') }));
  const obj = h('div', { class: 'objective' }, h('div', { class: 'obj-row' }, relicBox, objTxt), objSub);
  relicBox.append(...relics);
  const shiftWarn = h('div', { class: 'shiftwarn', hidden: true }, h('span', { html: icon('move') }), h('span', {}, 'El laberinto se mueve'), h('b'));

  const beastFill = h('i'), beast = h('div', { class: 'beast', hidden: true }, h('span', { html: icon('boss') }), h('b', {}, 'Minotauro'), h('div', { class: 'beast-bar' }, beastFill));

  // --- mapa, bajas ---
  const mapCv = h('canvas', { class: 'minimap' }), bigCv = h('canvas', { class: 'bigmap' }), place = h('span', { class: 'place' });
  const mapBox = h('div', { class: 'mapbox' }, mapCv, h('div', { class: 'map-foot' }, place));
  const bigBox = h('div', { class: 'bigbox', hidden: true }, bigCv);
  const map = createMinimap(mapCv, bigCv);
  const feed = h('div', { class: 'feed' });

  // --- centro ---
  const lines = ['t', 'b', 'l', 'r'].map((k) => h('i', { class: k }));
  const cross = h('div', { class: 'cross' }, lines, h('i', { class: 'dot' }));
  const hit = h('div', { class: 'hitmark', html: '<svg viewBox="0 0 40 40"><path d="M4 4l9 9M36 4l-9 9M4 36l9-9M36 36l-9-9"/></svg>' });
  const killTxt = h('div', { class: 'killconf' });
  const dirs = Array.from({ length: 4 }, () => ({ el: h('div', { class: 'dmgdir', html: '<svg viewBox="0 0 200 200"><path d="M66 26A82 82 0 0 1 134 26L131 33A74 74 0 0 0 69 33z"/></svg>' }), x: 0, z: 0, life: 0 }));
  const hurt = h('div', { class: 'hurt' }), low = h('div', { class: 'lowvig' });
  const scope = h('div', { class: 'scope', hidden: true, html: '<svg viewBox="0 0 400 400"><circle cx="200" cy="200" r="196"/><path d="M4 200h160M236 200h160M200 236v160M200 4v120"/><path class="fine" d="M164 200h72M200 164v72M190 260h20M190 290h20M190 320h20"/></svg>' });

  // --- marcadores en el mundo ---
  const markers = h('div', { class: 'markers' }), pool = new Map();
  const marker = (id, ic, cls) => {
    let m = pool.get(id);
    if (!m) {
      m = { ico: h('span', { class: 'mk-ico' }), lbl: h('span', { class: 'mk-lbl' }), arr: h('span', { class: 'mk-arr', html: icon('arrow') }), used: 0 };
      m.el = h('div', { class: 'mk' }, m.arr, m.ico, m.lbl); markers.append(m.el); pool.set(id, m);
    }
    setHtml(m.ico, icon(ic)); setAttr(m.el, 'data-k', cls); return m;
  };

  // --- abajo ---
  const hpNum = h('span', { class: 'hp-num' }), hpBar = h('i', { class: 'hp-fill' }), hpLag = h('i', { class: 'hp-lag' }), arNum = h('span', { class: 'ar-num' }), arBar = h('i', { class: 'ar-fill' });
  const plus = h('span', { class: 'plus' });
  const hp = h('div', { class: 'hp' }, h('div', { class: 'hp-top' }, hpNum, arNum, plus), h('div', { class: 'bars' }, h('div', { class: 'ar-bar' }, arBar), h('div', { class: 'hp-bar' }, hpLag, hpBar)));
  const slot = (k, cls, ic) => { const s = { ico: h('span', { class: 'sl-ico', html: ic ? icon(ic) : '' }), n: h('span', { class: 'sl-n' }) }; s.el = h('div', { class: 'slot ' + cls }, h('i', { class: 'sl-fill' }), s.ico, s.n, key(k)); return s; };
  const sq = slot('Q', 'abil'), sx = slot('X', 'abil ult'), s4 = slot('4', 'item', 'medkit'), sg = slot('G', 'item', 'nade');
  const ammo = h('span', { class: 'ammo-num' }), mag = h('span', { class: 'ammo-mag' }), gunName = h('span', { class: 'gun-name' }), gunIco = h('span', { class: 'gun-ico' }), rel = h('i', { class: 'reload' });
  const gun = h('div', { class: 'gun' }, h('div', { class: 'gun-top' }, gunIco, gunName), h('div', { class: 'ammo' }, ammo, mag), h('div', { class: 'relbar' }, rel));
  const dock = h('div', { class: 'dock' }, hp, h('div', { class: 'slots' }, sq.el, sx.el, s4.el, sg.el), gun);
  const fxEls = {};
  const fxBox = h('div', { class: 'fx' });
  const addFx = (k, ic, label, tone) => { const b = h('i'); const e = h('div', { class: 'fx-chip ' + tone, hidden: true }, h('span', { html: icon(ic) }), h('span', {}, label), b); fxBox.append(e); fxEls[k] = { e, b, max: 1 }; };
  addFx('seen', 'eye', 'Te están viendo', 'bad'); addFx('heal', 'medkit', 'Curándote', '');
  for (const [k, [i, l, t]] of Object.entries(FX)) addFx(k, i, l, t);
  const cash = h('span', { class: 'cash-n' }), cashTip = h('span', { class: 'cash-tip' }, key('B'), 'Tienda');
  const purse = h('div', { class: 'purse' }, h('span', { html: icon('coin') }), cash, cashTip);
  const got = h('div', { class: 'got' });
  const shopCta = h('div', { class: 'shopcta', hidden: true }, key('B'), h('span', {}, 'Abrir la tienda'));

  // --- extracción, avisos, muerte ---
  const exTxt = h('span', { class: 'ex-txt' }), exBar = h('i'), exPct = h('span', { class: 'ex-n' });
  const extract = h('div', { class: 'extract', hidden: true }, h('div', { class: 'ex-top' }, exTxt, exPct), h('div', { class: 'ex-bar' }, exBar));
  const banTitle = h('div', { class: 'ban-t' }), banSub = h('div', { class: 'ban-s' }), banner = h('div', { class: 'banner', role: 'status' }, banTitle, banSub);
  const deadBy = h('p', { class: 'dead-by' }), deadN = h('span', { class: 'dead-n' }), spec = h('p', { class: 'dead-spec' });
  const dead = h('div', { class: 'dead', hidden: true }, deadBy, h('div', { class: 'dead-row' }, h('span', {}, 'Vuelves en'), deadN), h('p', { class: 'dead-tip' }, key('B'), 'Compra mientras esperas'), spec);

  const el = h('div', { class: 'hud', hidden: true }, hurt, low, scope, markers, cross, hit, killTxt, dirs.map((d) => d.el), top, obj, beast, shiftWarn, mapBox, feed, extract, banner, dead, fxBox, shopCta, dock, purse, got, bigBox);

  const vigil = createVigilHud(); el.append(...vigil.els);
  let W = innerWidth, H = innerHeight, frame = 0, queue = [], banUntil = 0, banPrio = 0, lastKill = null, bigOpen = false, lastHp = 100, distT = 0, now = 0, killT = null;
  addEventListener('resize', () => { W = innerWidth; H = innerHeight; });

  /** Aviso de ataque: sale ya, por delante de todo. Tarde no sirve de nada. */
  function warn(title, sub) { queue = queue.filter((q) => q.prio < 4); queue.unshift({ title, sub, tone: 'bad', ms: 1000, prio: 4 }); banUntil = 0; }
  function announce(title, sub = '', tone = '', ms = 2600, prio = 1) { queue.push({ title, sub, tone, ms, prio }); if (queue.length > 4) queue.shift(); }
  function runBanner() {
    if (!queue.length || (now < banUntil && queue[0].prio <= banPrio)) return;
    const b = queue.shift(); banUntil = now + b.ms / 1000 + 0.15; banPrio = b.prio;
    setText(banTitle, b.title); setText(banSub, b.sub); banner.dataset.tone = b.tone;
    banner.getAnimations().forEach((a) => a.cancel());
    anim(banner, [{ opacity: 0, transform: 'translateX(-50%) scaleX(1.12)' }, { opacity: 1, transform: 'translateX(-50%) scaleX(1)', offset: 0.09 }, { opacity: 1, transform: 'translateX(-50%) scaleX(1)', offset: 0.88 }, { opacity: 0, transform: 'translateX(-50%) scaleX(1)' }], b.ms);
  }
  function feedRow(parts, mine) {
    const row = h('div', { class: 'feed-row' + (mine ? ' mine' : '') }, parts);
    feed.append(row); while (feed.children.length > 5) feed.firstChild.remove();
    setTimeout(() => row.remove(), 6000);
  }
  const who = (S, p) => h('b', { style: { color: playerColor(S, p) } }, p.name);
  const float = (txt) => { setText(plus, txt); anim(plus, [{ opacity: 0, transform: 'translateY(.5rem)' }, { opacity: 1, transform: 'none', offset: 0.15 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], 1500); };
  const pop = (nodes, cls = '') => { const n = h('div', { class: 'got-row ' + cls }, nodes); got.append(n); while (got.children.length > 3) got.firstChild.remove(); setTimeout(() => n.remove(), 2600); };

  function placeMarkers(V) {
    const { S, me, cam, world } = V, items = [];
    frame++;
    if (S.vigil && S.phase === 'live') vigil.markers(V, items);
    if (S.phase === 'live') {
      const free = S.sigils.filter((s) => !s.by);
      if (!me.marked) { let best = null, bd = 1e9; for (const s of free) { const d = (s.x - cam.x) ** 2 + (s.z - cam.z) ** 2; if (d < bd) { bd = d; best = s; } } for (const s of free) items.push(['s' + s.id, 'sigil', s === best ? 'near' : 'sigil', s.x, 1.7, s.z, '']); }
      const g = world.maze.gates[S.gate];
      if (g && world.roomAt(me.x, me.z) !== g.id) { items.push(['gate', 'gate', me.marked ? 'gate go' : 'gate', g.x, 3, g.z, S.game === 'maze' ? 'Salida' : me.marked ? 'Puerta' : '']); }
      for (const p of S.players) if (p.id !== me.id && p.alive) {
        if (p.marked) items.push(['p' + p.id, p.team === me.team ? 'crown' : 'skull', p.team === me.team ? 'mate' : 'foe', p.x, p.y + 2.5, p.z, p.name]);
        else if (p.team === me.team && !(p.down > 0)) items.push(['p' + p.id, 'arrow', 'mate dim', p.x, p.y + 2.5, p.z, p.name]);
      }
    }
    const k = (H / 2) / tanV(cam.fov), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
    const refreshDist = (distT -= V.dt) <= 0; if (refreshDist) distT = 0.2;
    const mx = W * 0.44, up = H * 0.27, dn = H * 0.225;
    for (const [id, ic, cls, x, y, z, name] of items) {
      const m = marker(id, ic, cls), dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
      const f = -dx * sy - dz * cy, r = dx * cy - dz * sy, zc = f * cp + dy * sp, yc = -f * sp + dy * cp;
      let px = r / Math.max(zc, 0.01) * k, py = -yc / Math.max(zc, 0.01) * k, off = zc < 0.1 || Math.abs(px) > mx || py < -up || py > dn;
      if (S.vigil && ic === 'arrow' && !off) continue; // en La Vigilia el aliado a la vista ya lleva su nombre encima
      if (off) {
        if (zc < 0.1) { px = r; py = -yc + Math.max(0, -f) * 0.7; }
        const s = Math.min(mx / Math.max(1e-3, Math.abs(px)), (py < 0 ? up : dn) / Math.max(1e-3, Math.abs(py))); px *= s; py *= s;
        setVar(m.el, '--a', Math.round(Math.atan2(px, -py) * 57.3) + 'deg');
      }
      if (!m.used || refreshDist) setText(m.lbl, (name ? name + ' ' : '') + Math.round(Math.hypot(dx, dz)) + ' m');
      m.used = frame;
      m.el.style.transform = `translate3d(${(W / 2 + px).toFixed(1)}px,${(H / 2 + py).toFixed(1)}px,0)`;
      setClass(m.el, 'off', off); setClass(m.el, 'up', off && py > dn * 0.9); setClass(m.el, 'soft', !off && Math.hypot(px, py) < H * 0.11);
      show(m.el, true);
    }
    for (const m of pool.values()) if (m.used !== frame) { m.used = 0; show(m.el, false); }
  }

  function drawTop(V) {
    const { S, me } = V, teams = S.mode === 'teams';
    const order = teams ? [...S.players].sort((a, b) => a.team - b.team) : S.players;
    chips.forEach((c, i) => {
      const p = order[i]; show(c.el, p); if (!p) return;
      setVar(c.el, '--c', playerColor(S, p)); setHtml(c.ico, icon(p.alive ? p.char : 'skull')); setText(c.name, p.name);
      setClass(c.el, 'fallen', p.down > 0); if (S.vigil) { setHtml(c.pips, `<em>${money(p.money)}</em>` + p.perks.map((q) => `<b style="background:${PERKS[q].color}"></b>`).join('')); setHtml(c.sig, ''); setClass(c.el, 'me', p.id === me.id); setClass(c.el, 'out', !p.alive); return; }
      setHtml(c.pips, Array.from({ length: S.wins }, (_, n) => `<i class="${n < p.wins ? 'on' : ''}"></i>`).join('')); setAttr(c.pips, 'aria-label', `${p.wins} rondas`);
      setHtml(c.sig, p.sigils ? icon('sigil') + p.sigils : '');
      setClass(c.el, 'me', p.id === me.id); setClass(c.el, 'out', !p.alive); setClass(c.el, 'marked', p.marked);
    });
    if (S.vigil) { vigil.clock(V, { num: clockNum, lbl: clockLbl, fg: clockFg, clock }); show(shiftWarn, false); show(obj, false); show(beast, false); return; }
    const R = rulesOf(S), live = S.phase === 'live', left = live ? S.shiftIn : S.left, total = live ? R.shiftEvery : S.phase === 'buy' ? (S.round === 1 ? R.firstBuyTime : R.buyTime) : R.roundEndTime;
    setText(clockNum, String(Math.max(0, Math.ceil(left)))); setText(clockLbl, live ? 'se mueve' : S.phase === 'buy' ? 'compra' : 'ronda');
    setVar(clockFg, 'stroke-dashoffset', (100 - Math.min(100, left / total * 100)).toFixed(1));
    const warn = live && S.shiftIn <= RULES.shiftWarn;
    setClass(clock, 'warn', warn || (S.phase === 'buy' && S.left <= 5)); show(shiftWarn, warn);
    if (warn) setText(shiftWarn.lastElementChild, String(Math.max(0, Math.ceil(S.shiftIn))));

    // Minotauro despierto o herido cerca: su vida, a la vista
    let bo = null, bd = 28; for (const b of S.mobs) if (b.on && b.k === 'boss' && (b.st > 0 || b.hp < MOBS.boss.hp)) { const d = Math.hypot(b.x - me.x, b.z - me.z); if (d < bd) { bd = d; bo = b; } }
    show(beast, bo && live); if (bo) { setVar(beastFill, '--v', (bo.hp / MOBS.boss.hp).toFixed(3)); setClass(beast, 'stun', bo.st === 6); }
    const o = objectiveLine(V); show(obj, o);
    if (o) {
      const mine = poolOf(S, me); show(relicBox, S.need > 0);
      relics.forEach((r, i) => { show(r, i < S.need); setClass(r, 'on', i < mine); setClass(r, 'mate', i >= me.sigils && i < mine); });
      setText(objTxt, o.text); setAttr(obj, 'data-tone', o.tone);
      let sub = '';
      if (live && S.game === 'maze') sub = (S.wave?.n ? `Oleada ${S.wave.n} · quedan ${S.wave.left} · ` : S.wave ? `Primera oleada en ${S.wave.in} s · ` : '') + (S.gate >= 0 ? `fin de la ronda en ${mmss(R.hardCap - S.t)}` : `salida revelada en ${mmss(S.collapseIn)}`);
      else if (live) {
        const next = S.collapse ? RULES.collapseEvery - (S.t - RULES.collapseAt) % RULES.collapseEvery : S.collapseIn;
        sub = S.collapse ? (S.need > 1 ? `Colapso: bastan ${S.need} sigilos · uno menos en ${mmss(next)}` : 'Colapso: basta 1 sigilo') : `Colapso en ${mmss(next)}`;
      }
      setText(objSub, sub); setClass(objSub, 'hot', !!S.collapse || (S.game === 'maze' && S.gate >= 0) || (live && S.collapseIn < 30));
    }
  }

  function drawDock(V) {
    const { S, me, local } = V, C = CHARS[me.char], g = local.gun, w = WEAPONS[g.id];
    show(dock, me.alive);
    if (me.hp !== lastHp) { if (me.hp < lastHp) anim(hpNum, [{ color: '#ff5a45', transform: 'scale(1.18)' }, { transform: 'scale(1)' }], 350); lastHp = me.hp; }
    setText(hpNum, String(me.hp)); setVar(hpBar, '--v', me.hp / 100); setVar(hpLag, '--v', me.hp / 100); setClass(hp, 'low', me.hp <= 35); setClass(low, 'on', me.alive && me.hp <= 35);
    show(arNum, me.armor > 0); setHtml(arNum, icon('shield') + me.armor); setVar(arBar, '--v', me.armor / 50);
    // Q
    setHtml(sq.ico, icon(me.char + '_q')); setVar(sq.el, '--c', C.color); setVar(sx.el, '--c', C.color);
    const cd = me.cd; setVar(sq.el, '--p', (cd > 0 ? 1 - cd / C.q.cd : 1).toFixed(3)); setText(sq.n, cd > 0 ? String(Math.ceil(cd)) : '');
    setClass(sq.el, 'cool', cd > 0); setClass(sq.el, 'ready', cd <= 0 && local.canQ && S.phase === 'live'); setClass(sq.el, 'blocked', cd <= 0 && !local.canQ);
    // X
    const up = ultReady(me); setHtml(sx.ico, icon(me.char + '_x')); setVar(sx.el, '--p', (me.ult / C.ult.cost).toFixed(2));
    setText(sx.n, up ? '' : Math.floor(me.ult / C.ult.cost * 100) + '%'); setClass(sx.el, 'cool', !up); setClass(sx.el, 'ready', up);
    for (const [s, n] of [[s4, me.items.medkit], [sg, me.items.nade]]) { setText(s.n, n ? String(n) : ''); setClass(s.el, 'none', !n); }
    // arma
    setHtml(gunIco, icon(g.id)); setText(gunName, nameOf(me, g.id)); setClass(gun, 'forged', nameOf(me, g.id) !== w.name); setText(ammo, String(g.ammo)); setText(mag, '/ ' + (S.vigil ? g.reserve : g.mag));
    setClass(gun, 'few', g.ammo <= g.mag * 0.25); setClass(gun, 'reloading', g.reloading > 0); setVar(rel, '--v', g.reloading > 0 ? (1 - g.reloading / g.reload).toFixed(2) : 0);
    // estados
    const seen = Math.max(0, ...me.rev.filter((_, t) => t !== me.team));
    for (const [k, f] of Object.entries(fxEls)) {
      const v = me.alive ? (k === 'seen' ? seen : k === 'heal' ? me.heal : me.fx[k]) : 0;
      if (v <= 0) f.max = 0; else if (v > f.max) f.max = v;
      show(f.e, v > 0); if (v > 0) setVar(f.b, '--v', (v / f.max).toFixed(2));
    }
    const buyable = canBuy(V);
    setText(cash, money(me.money)); show(cashTip, buyable); setClass(purse, 'can', buyable);
  }

  function drawCenter(V, shopOpen) {
    const { me, local, cam } = V, scoped = local.ads > 0.8 && !!WEAPONS[local.gun.id].scope && me.alive;
    show(scope, scoped); show(cross, me.alive && !scoped && !shopOpen && !bigOpen); setClass(cross, 'mute', me.fx.ghost > 0 || local.gun.reloading > 0);
    const px = Math.round(Math.min(H * 0.2, Math.max(3, Math.tan(local.spread) / tanV(cam.fov) * H / 2))) + 'px';
    setVar(cross, '--s', px);
    for (const d of dirs) {
      if (d.life <= 0) continue;
      d.life -= V.dt;
      const dx = d.x - cam.x, dz = d.z - cam.z, sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
      const a = Math.atan2(dx * cy - dz * sy, -dx * sy - dz * cy);
      setVar(d.el, 'transform', `translate(-50%,-50%) rotate(${(a * 57.3).toFixed(0)}deg)`);
      setVar(d.el, 'opacity', Math.max(0, Math.min(1, d.life * 1.6)).toFixed(2));
    }
  }

  function drawExtract(V) {
    const { S, me } = V, p = S.phase === 'live' ? S.players.filter((o) => o.extract > 0 || (o.marked && o.contested)).sort((a, b) => b.extract - a.extract)[0] : null;
    show(extract, p); if (!p) return;
    const mine = p.id === me.id;
    setVar(extract, '--c', mine ? '#e2b04a' : playerColor(S, p)); setClass(extract, 'cont', p.contested);
    setText(exTxt, p.contested ? (mine ? 'Bloqueada: hay un rival dentro' : `${p.name}: huida bloqueada`) : mine ? 'Escapando' : `${p.name} está escapando`);
    setText(exPct, Math.floor(p.extract * 100) + ' %'); setVar(exBar, '--v', p.extract.toFixed(3));
  }

  function drawDead(V) {
    const { S, me, local } = V, on = !me.alive && S.phase === 'live'; show(dead, on);
    if (!on) return;
    setText(dead.children[1].firstChild, S.vigil ? 'Vuelves cuando acabe la oleada' : 'Vuelves en'); show(deadN, !S.vigil); show(dead.children[2], !S.vigil);
    setText(deadN, String(Math.max(0, Math.ceil(me.respawnIn))));
    const k = lastKill?.by && playerById(S, lastKill.by);
    const w = lastKill && (CAUSE[lastKill.w] || WEAPONS[lastKill.w]?.name || '');
    setText(deadBy, !lastKill ? 'Has caído' : BEAST[lastKill.w] ? BEAST[lastKill.w] : !k || k.id === me.id ? 'Has caído por tu propia mano' : `${k.name} te ha eliminado con ${w}` + (lastKill.head ? ', a la cabeza' : ''));
    setVar(dead, '--c', k ? playerColor(S, k) : '#ece3d0');
    const s = local.spectating && playerById(S, local.spectating); setText(spec, s ? `Viendo a ${s.name}` : '');
  }

  return {
    el,
    reset() { queue = []; banUntil = 0; lastKill = null; feed.replaceChildren(); got.replaceChildren(); },
    bigMap(on) { bigOpen = !!on; show(bigBox, bigOpen); show(mapBox, !bigOpen); },
    update(V, shopOpen) {
      now = V.time;
      drawTop(V); drawDock(V); drawCenter(V, shopOpen); drawExtract(V); drawDead(V); vigil.update(V); show(markers, V.me.alive); if (V.me.alive) placeMarkers(V); runBanner();
      const [cx, cz] = [V.me.x, V.me.z], room = V.world.roomAt(cx, cz);
      const q = CORNER_NAMES[cz < 0 ? (cx < 0 ? 0 : 1) : cx < 0 ? 3 : 2];
      const mz = V.S.game === 'maze';
      if (V.S.vigil) setText(place, vigil.place(V)); else setText(place, room ? (room === 'heart' ? (mz ? 'El Claro' : 'Corazón') : mz && room.startsWith('gate') ? '¡La salida!' : `${ROOMS[room.slice(0, -1)]} ${room.startsWith('gate') ? GATES[+room.slice(-1)] : CORNER_NAMES[+room.slice(-1)]}`) : `Pasillos de ${q}`);
      show(shopCta, V.S.phase === 'buy' && !V.S.vigil && !shopOpen);
      map.update(V, { rotate: ctx.settings.minimapRotate, bigOpen });
    },
    event(e, V) {
      const { S, me } = V, p = e.id && playerById(S, e.id), mine = e.id === me.id;
      const mz = S.game === 'maze', far = (o) => Math.hypot(o.x - me.x, o.z - me.z);
      const mark = (head) => {
        setClass(hit, 'head', head); hit.getAnimations().forEach((a) => a.cancel());
        anim(hit, [{ opacity: 1, transform: `translate(-50%,-50%) scale(${head ? 1.5 : 1.15})` }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.5 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' }], head ? 320 : 220);
      };
      if (S.vigil && vigil.event(e, V, { announce, feedRow, who, pop, mark, warn })) return;
      switch (e.t) {
        case 'mobHit': if (e.by === me.id) mark(false); break;
        case 'mobDie': {
          const by = e.by && playerById(S, e.by), own = e.by === me.id, K = MOBS[e.k];
          if (own && K.money) { mark(true); pop([h('span', { html: icon(e.k) }), `+${K.money} óbolos`], e.k === 'boss' ? 'gold' : ''); }
          if (e.k === 'boss' && by) { feedRow([who(S, by), h('span', { class: 'feed-w', html: icon('skull') }), h('b', {}, 'Minotauro')], own); if (own) announce('Minotauro abatido', `Vida al máximo y el hilo a la salida durante ${K.thread} s`, 'gold', 3400, 3); }
          break;
        }
        case 'wave': { const K = MOBS[e.fresh]; announce(`Oleada ${e.n}`, (K ? `Nuevo: ${K.name}. ${K.tip}` : 'Más rápidos y más duros') + (e.hunter ? '. Un Minotauro va de caza' : ''), 'bad', 3600, 2); break; }
        case 'aim': if (me.alive && far(e) < 18 && (e.k === 'gorgon' || e.k === 'cyclops') && V.world.los({ x: me.x, y: 1.6, z: me.z }, { x: e.x, y: 1.6, z: e.z })) warn(e.k === 'gorgon' ? '¡No la mires!' : '¡Agáchate!', e.k === 'gorgon' ? 'Gírate o te petrifica' : 'C o deslízate bajo el rayo'); break;
        case 'roar': if (me.alive && far(e) < 24) { if (e.hot) warn('Va a embestir', 'Apártate en el último momento'); else announce('Un minotauro te ha olido', 'Mátalo y verás la salida', 'bad', 2000, 1); } break;
        case 'gate': if (mz) announce('La salida se ha revelado', 'Todos la ven. Corre', 'gold', 3400, 3); break;
        case 'spawn': if (mine) for (const d of dirs) { d.life = 0; setVar(d.el, 'opacity', '0'); } break;
        case 'round': lastKill = null; queue = []; announce(`Ronda ${e.round}`, mz ? 'Compra en el Claro' : 'Compra en tu bóveda', '', 2400, 2); break;
        case 'live': if (mz) announce('El Claro se abre', 'Solo hay una salida. El primero gana', 'gold', 2600, 2); else announce('Las bóvedas se abren', `Reúne ${S.need} sigilos y escapa`, 'gold', 2400, 2); break;
        case 'hit':
          if (e.by === me.id && !mine) {
            mark(e.head);
          }
          if (mine) {
            anim(hurt, [{ opacity: Math.min(1, 0.35 + e.dmg / 60) }, { opacity: 0 }], 520);
            const by = e.sx !== undefined ? { id: e.w, x: e.sx, z: e.sz } : e.by && e.by !== me.id && playerById(S, e.by);
            if (by) { const d = dirs.find((q) => q.life > 0 && q.by === by.id) || dirs.reduce((a, b) => (a.life < b.life ? a : b)); Object.assign(d, { x: by.x, z: by.z, by: by.id, life: 1.3 }); }
          }
          break;
        case 'kill': {
          const by = e.by && playerById(S, e.by), involved = mine || e.by === me.id;
          if (p) {
            feedRow([by && by.id !== p.id ? who(S, by) : null, h('span', { class: 'feed-w', html: icon(e.w || 'skull') + (e.head ? icon('head') : '') }), who(S, p)], involved);
            map.death(e, playerColor(S, p), V.time);
          }
          if (mine) lastKill = e;
          if (e.by === me.id && !mine && p) {
            setClass(hit, 'head', true);
            const cash = e.w === 'melee' ? RULES.meleeMoney : RULES.killMoney;
            killTxt.replaceChildren(h('span', { class: 'kc-ico', html: icon(e.head ? 'head' : 'skull') }), h('span', {}, 'Eliminado ', who(S, p)), h('span', { class: 'kc-cash' }, `+${cash}`));
            if (e.drop) killTxt.append(h('span', { class: 'kc-drop' }, h('span', { html: icon('sigil') }), `Soltó ${e.drop}`));
            killT?.cancel(); killT = anim(killTxt, [{ opacity: 0, transform: 'translateX(-50%) scale(1.25)' }, { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: 0.08 }, { opacity: 1, transform: 'translateX(-50%)', offset: 0.8 }, { opacity: 0, transform: 'translateX(-50%)' }], 2200);
          }
          break;
        }
        case 'sigil':
          if (!p) break;
          if (mine) { pop([h('span', { html: icon('sigil') }), `Sigilo ${Math.min(e.n, S.need)} de ${S.need}`], 'gold'); anim(obj, [{ transform: 'translateX(-50%) scale(1.14)' }, { transform: 'translateX(-50%) scale(1)' }], 400); }
          feedRow([who(S, p), h('span', { class: 'feed-w gold', html: icon('sigil') }), h('span', {}, `${e.n} de ${S.need}`)], mine);
          break;
        case 'marked': {
          if (!p) break;
          const g = `La puerta ${GATES[S.gate] ?? ''} está abierta`.replace('  ', ' ');
          if (mine) announce('Estás marcado', g + ' y todos te ven. Corre', 'gold', 3400, 3);
          else if (p.team === me.team) announce(`${p.name} puede escapar`, g + '. Protégele', 'gold', 3000, 3);
          else announce(`${p.name} puede escapar`, g + '. Detén su huida', 'bad', 3400, 3);
          break;
        }
        case 'shift': announce('El laberinto ha cambiado', e.by ? `Obra de ${playerById(S, e.by)?.name ?? 'Brann'}` : '', '', 1500, 0); break;
        case 'collapse': if (!mz) announce('Colapso', e.need === 1 ? 'Ahora basta 1 sigilo para escapar' : `Ahora bastan ${e.need} sigilos para escapar`, 'bad', 3000, 2); break;
        case 'heal': if (mine) float(`+${ITEMS.medkit.heal}`); break;
        case 'pickup': if (mine) float(`+${RULES.pickupHeal}`); break;
        case 'buy': if (mine) { const it = WEAPONS[e.item] || ITEMS[e.item]; if (it) pop([h('span', { html: icon(e.item) }), `Comprado: ${it.name}`]); } break;
        case 'trap': if (mine) announce('Atrapado', '', 'bad', 1000, 1); break;
        case 'roundEnd': {
          queue = [];
          const w = e.winner && playerById(S, e.winner), won = w && w.team === me.team, teams = S.mode === 'teams';
          if (!w) announce('Nadie escapa', 'El laberinto gana esta ronda', 'bad', 5200, 4);
          else announce(w.id === me.id ? 'Has escapado' : teams ? `Escapa ${DUO_NAMES[w.team]}` : `${w.name} escapa`, e.reason === 'time' ? mz ? 'Se acabó el tiempo: gana quien más cerca estaba de la salida' : 'Se acabó el tiempo: gana quien más sigilos llevaba' : `${w.wins} de ${S.wins} rondas`, won ? 'gold' : 'bad', 5200, 4);
        }
      }
    },
  };
}
