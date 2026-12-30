// Reglas de La Vigilia: sellos, grietas, compras, urna, ofrendas, dones, caídas y rescates. SOLO corre en el host.
import { VIGIL, PERKS, BOONS, WEAPONS, NADE } from './config.js';
import { dist2d } from './world.js';
import { offerAt } from './vigil.js';

const r1 = (v) => Math.round(v * 10) / 10;

export class Watch {
  constructor(match) {
    this.m = match; const Z = this.maze = match.world.maze;
    this.doors = Z.doors.map(() => 0); this.cracks = Z.cracks.map(() => VIGIL.planks);
    this.flame = false; this.drops = []; this.boons = { fury: 0, gold: 0 }; this.did = 1; this.dropped = 0; this.dry = 0;
    this.urn = { at: Z.urnAt, st: 0, item: null, by: null, t: 0, left: this.uses() };
    for (const p of match.players) Object.assign(p, { perks: [], forged: { pulse: false, primary: false }, down: 0, raise: 0, use: false, fix: 0, fixed: 0, hurtAt: -9, selfUp: 0 });
    if (match.players.length === 1) match.players[0].perks.push('seed'); // en solitario, una segunda oportunidad de regalo
  }
  uses() { const [a, b] = VIGIL.urn.uses; return a + this.m.rng.int(b - a + 1); }
  state() { return { doors: [...this.doors], cracks: [...this.cracks], flame: this.flame, urn: { at: this.urn.at, st: this.urn.st, item: this.urn.st === 2 ? this.urn.item : null, by: this.urn.by, t: r1(this.urn.t) }, drops: this.drops.map((d) => ({ ...d, t: Math.ceil(d.t) })), boons: { fury: r1(this.boons.fury), gold: r1(this.boons.gold) } }; }
  view() { return { vigil: { doors: this.doors, cracks: this.cracks, flame: this.flame, urn: this.urn }, players: this.m.players }; }
  pay(p, n) { this.m.addMoney(p, n * (this.boons.gold > 0 ? 2 : 1)); }
  offer(p) { return offerAt(this.view(), this.maze, p); }

  update(dt) {
    const m = this.m, U = this.urn;
    for (const k of Object.keys(this.boons)) this.boons[k] = Math.max(0, this.boons[k] - dt);
    if (U.st) { U.t -= dt; if (U.t <= 0) { if (U.st === 1) { U.st = 2; U.t = VIGIL.urn.keep; m.emit('urn', { act: 'offer', id: U.by, item: U.item }); } else this.closeUrn(); } }
    for (const d of this.drops) {
      d.t -= dt; const p = m.players.find((o) => o.alive && !(o.down > 0) && dist2d(o, d) < 1.4);
      if (p) { d.t = 0; this.boon(d.k, p); }
    }
    this.drops = this.drops.filter((d) => d.t > 0);
    for (const p of m.players) if (p.alive) this.player(p, dt);
    if (!m.players.some((p) => p.alive && (!(p.down > 0) || p.selfUp > 0))) { m.matchWon = true; m.endRound(null, 'overrun'); }
  }
  player(p, dt) {
    const m = this.m;
    if (p.down > 0) {
      if (p.selfUp > 0) { p.selfUp -= dt; p.raise = 1 - p.selfUp / VIGIL.selfRise; if (p.selfUp <= 0) this.rise(p, null); return; }
      const by = m.players.find((o) => o !== p && o.use && this.offer(o)?.id === p.id);
      if (by) { p.raise += dt / VIGIL.raise * (by.perks.includes('seed') ? 2 : 1); if (p.raise >= 1) this.rise(p, by); return; } // mientras te levantan no te desangras
      p.raise = Math.max(0, p.raise - dt); p.down -= dt;
      if (p.down <= 0) { p.down = 0; m.kill(p, null, 'bleed', false); }
      return;
    }
    if (m.now - p.hurtAt > VIGIL.regenAfter && p.hp < 100) p.hp = Math.min(100, p.hp + VIGIL.regen * dt);
    if (!p.use) { p.fix = 0; return; }
    const o = this.offer(p); if (o?.kind !== 'crack') return;
    p.fix += dt; if (p.fix < VIGIL.plankFix) return;
    p.fix = 0; this.plank(o.i, 1, p);
    if (p.fixed < VIGIL.plankCap) { p.fixed += VIGIL.plankMoney; this.pay(p, VIGIL.plankMoney); }
  }
  plank(i, d, by) { this.cracks[i] = Math.max(0, Math.min(VIGIL.planks, this.cracks[i] + d)); const c = this.maze.cracks[i]; this.m.emit('plank', { i, n: this.cracks[i], fix: d > 0, id: by?.id, x: c.x, z: c.z }); }

  // ---------- caer y levantarse ----------
  fall(p, w) {
    const lost = p.perks.at(-1), seed = p.perks.includes('seed');
    Object.assign(p, { hp: 1, down: VIGIL.bleed, raise: 0, armor: 0, heal: 0, selfUp: seed ? VIGIL.selfRise : 0, weapon: 'pulse' });
    p.perks = p.perks.filter((k) => k !== (seed ? 'seed' : lost)); p.stats.d++; // cada caída cuesta una ofrenda
    this.m.emit('down', { id: p.id, w, lost: seed ? 'seed' : lost, self: seed, x: r1(p.x), z: r1(p.z) });
  }
  rise(p, by) {
    Object.assign(p, { down: 0, raise: 0, selfUp: 0, hp: VIGIL.raiseHp, hurtAt: this.m.now }); p.fx.protect = 1.5; if (!by) this.shove(p);
    if (by) { by.stats.raise = (by.stats.raise || 0) + 1; this.pay(by, VIGIL.raiseMoney); this.m.addUlt(by, 15); }
    this.m.emit('raise', { id: p.id, by: by?.id ?? null });
  }
  /** La semilla estalla al levantarte: aparta a los que esperaban encima. */
  shove(p) { for (const o of this.m.mobs.alive()) if (dist2d(o, p) < 4 && !o.crack) this.m.mobs.hurt(o, 60 * this.m.mobs.growth(), p, 'seed'); }

  // ---------- oleadas ----------
  waveStart(n) {
    this.dropped = 0;
    for (const p of this.m.players) {
      p.fixed = 0; if (!p.alive) continue;
      if (p.perks.includes('aegis')) p.armor = Math.max(p.armor, PERKS.aegis.armor);
      if (n > 1) p.items.nade = Math.min(NADE.max, p.items.nade + 1); else p.items.nade = 1;
    }
  }
  waveEnd() {
    const m = this.m; m.shiftIn = VIGIL.rest; m.warned = false; // al empezar la siguiente, el santuario se mueve
    for (const p of m.players) if (!p.alive) { p.primary = null; p.perks = []; p.forged = { pulse: p.forged.pulse, primary: false }; p.weapon = 'pulse'; p.down = 0; p.selfUp = 0; p.raise = 0; m.spawn(p, p.corner); }
    m.emit('ammo', { all: true, w: 'pulse' });
  }

  // ---------- dones ----------
  maybeDrop(o) {
    this.dry++; if (this.dropped >= VIGIL.drop.max || !(this.m.rng.chance(VIGIL.drop.chance) || this.dry > 45)) return;
    this.dropped++; this.dry = 0; const d = { id: 'p' + this.did++, k: this.m.rng.pick(Object.keys(BOONS)), x: r1(o.x), z: r1(o.z), t: VIGIL.drop.ttl };
    this.drops.push(d); this.m.emit('drop', { k: d.k, x: d.x, z: d.z });
  }
  boon(k, by) {
    const m = this.m; m.emit('boon', { k, id: by.id });
    if (k === 'fury' || k === 'gold') this.boons[k] = VIGIL.drop.boon;
    else if (k === 'quiver') { m.emit('ammo', { all: true }); for (const p of m.players) p.items.nade = NADE.max; }
    else if (k === 'mason') { this.cracks.fill(VIGIL.planks); for (const p of m.players) this.pay(p, 150); }
    else { m.mobs.purge(); for (const p of m.players) this.pay(p, 300); }
  }

  // ---------- usar ----------
  use(p) {
    const o = this.offer(p); if (!o || o.hold) return;
    if (!o.can) return this.m.emit('deny', { id: p.id });
    p.money -= o.price; const m = this.m, U = this.urn;
    switch (o.kind) {
      case 'door': { const was = new Set(m.world.zones); this.doors[o.i] = 1; m.world.setDoors(this.doors); m.emit('open', { i: o.i, id: p.id, zone: o.zones.find((z) => !was.has(z)) || o.zones[1], x: this.maze.doors[o.i].x, z: this.maze.doors[o.i].z }); break; }
      case 'weapon': this.arm(p, o.item); break;
      case 'ammo': m.emit('ammo', { id: p.id, w: o.item }); break;
      case 'urn': Object.assign(U, { st: 1, t: VIGIL.urn.spin, by: p.id, item: this.draw(p) }); U.left--; m.emit('urn', { act: 'spin', id: p.id }); break;
      case 'take': this.arm(p, U.item); this.closeUrn(); break;
      case 'flame': this.flame = true; m.emit('flame', { id: p.id }); break;
      case 'altar': p.perks = [...p.perks, o.item]; m.emit('perk', { id: p.id, k: o.item }); if (o.item === 'aegis') p.armor = Math.max(p.armor, PERKS.aegis.armor); break;
      case 'forge': p.forged = { ...p.forged, [o.slot]: true }; m.emit('forge', { id: p.id, w: o.item }); m.emit('ammo', { id: p.id, w: o.item }); break;
    }
  }
  arm(p, item) { p.primary = item; p.weapon = item; p.forged = { ...p.forged, primary: false }; this.m.emit('buy', { id: p.id, item }); }
  draw(p) { const W = VIGIL.urn.weights, K = Object.keys(W).filter((k) => k !== p.primary && WEAPONS[k]); let r = this.m.rng.next() * K.reduce((a, k) => a + W[k], 0); return K.find((k) => (r -= W[k]) <= 0) || K[0]; }
  closeUrn() {
    const U = this.urn; Object.assign(U, { st: 0, item: null, by: null, t: 0 });
    if (U.left > 0) return;
    const n = this.maze.plinths.length; U.at = (U.at + 1 + this.m.rng.int(n - 1)) % n; U.left = this.uses(); this.m.emit('urn', { act: 'move' }); // la urna se cansa y cambia de pedestal
  }
}
