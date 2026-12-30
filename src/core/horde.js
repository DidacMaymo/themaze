// La horda de La Vigilia: los Perdidos entran por las grietas o salen del suelo. SOLO corre en el host.
// Aprovecha los cuerpos, ataques y rutas de los monstruos del Super Maze; aquí van las oleadas, la entrada y la recompensa.
import { MOBS, VIGIL } from './config.js';
import { Mobs, ST } from './mobs.js';
import { dist2d, yawTo } from './world.js';
import { inside } from './vigil.js';

const r2 = (v) => Math.round(v * 100) / 100;

export class Horde extends Mobs {
  constructor(match) {
    super(match);
    this.wave = 0; this.next = 2; this.queue = []; this.gap = 0; this.resting = true; this.boss = 0; this.dropped = 0;
    this.seats = Math.max(0, match.players.length - 1);
  }
  safe() { return false; }
  left() { return this.queue.length + this.boss + this.alive().length; }
  info() { return { n: this.wave, left: this.resting ? 0 : this.left(), in: this.resting ? Math.ceil(Math.max(0, this.next)) : 0 }; }

  // ---------- oleadas ----------
  growth(n = this.wave) { const H = VIGIL.hp; return (1 + H.lin * (Math.min(n, H.until) - 1)) * H.exp ** Math.max(0, n - H.until); }
  count(n = this.wave) { const Z = VIGIL.size; return Math.min(Z.max, Math.round((Z.base + Z.lin * n + Z.quad * n * n) * Z.players[this.seats])); }
  start() {
    const V = VIGIL, n = ++this.wave, big = n % V.boss === 0, kinds = Object.keys(V.weights).filter((k) => n >= V.from[k]), sum = kinds.reduce((a, k) => a + V.weights[k], 0);
    const size = Math.max(4, Math.round(this.count(n) * (big ? V.bossSize : 1))), fresh = kinds.find((k) => V.from[k] === n && n > 1);
    this.resting = false; this.gap = 0.5; this.dropped = 0; this.boss = big ? 1 : 0;
    this.queue = Array.from({ length: size }, (_, i) => { if (fresh && i < 3) return fresh; let r = this.rng.next() * sum; return kinds.find((k) => (r -= V.weights[k]) <= 0) || 'lost'; });
    if (fresh) this.queue = this.rng.shuffle(this.queue);
    this.m.emit('wave', { n, size, fresh, hunter: big });
    this.m.watch.waveStart(n);
  }
  waves(dt) {
    if (this.resting) { this.next -= dt; if (this.next <= 0) this.start(); return; }
    if (!this.left()) { this.resting = true; this.next = VIGIL.rest; this.m.emit('waveEnd', { n: this.wave }); this.m.watch.waveEnd(); return; }
    if (this.hunting) { this.hunting = false; this.boss = 1; } // el Minotauro se perdió por el camino: volverá a salir
    if ((this.gap -= dt) > 0) return;
    this.gap = Math.max(VIGIL.gap[1], VIGIL.gap[0] * 0.92 ** (this.wave - 1)) * (0.7 + this.rng.next() * 0.6);
    if (this.boss) { const h = this.list.find((m) => m.hunt); if (!h.on && h.wait <= 0) { const g = this.grave(); if (g) { this.appear(h, g, 'boss'); h.home = { ...g }; this.enter(h, ST.rise); this.boss = 0; } } }
    if (!this.queue.length) return;
    const out = this.alive(), i = this.queue.findIndex((k) => !MOBS[k].cap || out.filter((m) => m.type === k).length < MOBS[k].cap), m = i >= 0 && this.list.find((q) => !q.on && !q.hunt && q.wait <= 0);
    if (!m) return;
    const type = this.queue[i], fromFloor = type === 'shade' || this.rng.chance(VIGIL.graves), c = !fromFloor && this.crack(), g = c ? null : this.grave() || null;
    if (!c && !g) return;
    this.queue.splice(i, 1);
    if (g) { this.appear(m, g, type); m.crack = null; return this.enter(m, ST.rise); }
    const u = (this.rng.next() - 0.5) * 7, ax = c.axis === 'x', q = { x: c.out.x - c.nx * 1.6 + (ax ? u : 0), z: c.out.z - c.nz * 1.6 + (ax ? 0 : u) };
    this.appear(m, q, type); m.crack = c; m.off = (this.rng.next() - 0.5) * 1.1; this.enter(m, ST.out);
  }
  enter(m, st) { m.st = st; m.t = 0; }
  standing() { return this.m.players.filter((p) => p.alive && !(p.down > 0)); }
  /** Grieta de una zona abierta, casi siempre de las cercanas a alguien (por turnos). */
  crack() {
    const P = this.standing(); if (!P.length) return null;
    const p = P[this.turn++ % P.length], C = this.w.maze.cracks.filter((c) => this.w.zones.has(c.zone)).sort((a, b) => this.w.pathDist(a.in, p) - this.w.pathDist(b.in, p));
    return this.rng.pick(C.slice(0, 5));
  }
  grave() {
    const P = this.standing(); if (!P.length) return null;
    const near = (g) => Math.min(...P.map((p) => dist2d(p, g))), open = this.w.maze.graves.filter((g) => this.w.zones.has(g.zone)).sort((a, b) => near(a) - near(b));
    const g = this.rng.pick((open.filter((q) => near(q) > 4.5).length ? open.filter((q) => near(q) > 4.5) : open.slice(-1)).slice(0, 3)), q = { x: g.x + (this.rng.next() - 0.5) * 2, z: g.z + (this.rng.next() - 0.5) * 2 };
    this.w.resolve(q, 0.95); return q;
  }
  tough(type) {
    const K = MOBS[type], V = VIGIL, n = this.wave;
    if (type === 'boss') return { ...K, hp: Math.round(K.hp * (0.8 + 0.35 * n / V.boss) * V.size.players[this.seats]), money: 400 };
    const hp = Math.round(K.hp * this.growth()); if (type !== 'lost') return { ...K, hp };
    const S = V.speed, top = Math.min(S.max, S.base + S.grow * (n - 1)); // no todos corren igual: la horda se estira
    return { ...K, hp, speed: S.base + (top - S.base) * (0.45 + 0.55 * this.rng.next()) + this.rng.next() * 0.3 };
  }

  // ---------- entrar ----------
  step(m, dt) {
    if (m.st < ST.out) return super.step(m, dt);
    m.t += dt; const c = m.crack, planks = this.m.watch.cracks;
    if (m.st === ST.rise) { if (m.t >= VIGIL.rise) this.enter(m, ST.idle); return; }
    const ax = c.axis === 'x', at = { x: c.out.x + (ax ? m.off : 0), z: c.out.z + (ax ? 0 : m.off) };
    if (m.st === ST.out) {
      const dx = at.x - m.x, dz = at.z - m.z, L = Math.hypot(dx, dz), s = Math.min(L, Math.max(2.4, m.K.speed) * dt);
      if (L > 0.12) { m.x += dx / L * s; m.z += dz / L * s; m.yaw = yawTo(dx, dz); return; }
      m.yaw = yawTo(c.nx, c.nz); this.enter(m, planks[c.i] > 0 ? ST.pry : ST.climb);
    } else if (m.st === ST.pry) {
      if (planks[c.i] <= 0) return this.enter(m, ST.climb);
      if (m.t < VIGIL.plankBreak) return;
      m.t = 0;
      const p = this.standing().find((o) => dist2d(o, c) < 1.5); // quien se pega a la grieta se lleva el zarpazo
      if (p && this.rng.chance(0.45)) { this.m.damage(p, m.K.dmg * 0.6, null, m.type, false, m); return; }
      this.m.watch.plank(c.i, -1);
    } else { // trepa por el antepecho
      const k = Math.min(1, m.t / VIGIL.climb); m.x = at.x + (c.in.x - c.out.x) * k; m.z = at.z + (c.in.z - c.out.z) * k; m.yaw = yawTo(c.nx, c.nz);
      if (k >= 1) { m.crack = null; this.enter(m, ST.idle); }
    }
  }
  apart(m, dt) { super.apart(m, dt); if (!inside(this.w.maze, m.x, m.z) && !m.K.ghost) this.recover(m); }
  /** Nunca debería pasar, pero un monstruo empujado fuera dejaría la oleada sin fin. */
  recover(m) { const g = this.grave(); if (g) { m.x = g.x; m.z = g.z; this.enter(m, ST.rise); } }

  // ---------- daño ----------
  hurt(m, amt, by, w, head = false) {
    if (!m.on) return;
    const W = this.m.watch;
    if (by && W.boons.fury > 0) amt = m.type === 'boss' ? amt * 3 : Math.max(amt, m.hp);
    if (m.st === ST.stun) amt *= m.K.charge?.stunMul ?? 1;
    amt = Math.min(amt, m.hp); m.hp -= amt;
    if (by && by.alive) { by.stats.dmg += amt; if (w !== 'miasma') W.pay(by, VIGIL.hitMoney); }
    if (w !== 'miasma') this.m.emit('mobHit', { id: m.id, k: m.type, by: by?.id, dmg: Math.round(amt), head, x: r2(m.x), z: r2(m.z) });
    if (m.hp > 0) return;
    m.on = false; m.wait = 0.6; m.tgt = null;
    if (by) {
      W.pay(by, m.type === 'lost' ? (w === 'melee' ? VIGIL.meleeMoney : head ? VIGIL.headMoney : m.K.money) : m.K.money);
      this.m.addUlt(by, m.K.ult); by.stats.mob++; if (head) by.stats.head = (by.stats.head || 0) + 1;
    }
    if (inside(this.w.maze, m.x, m.z) && !m.crack) W.maybeDrop(m);
    if (m.K.burst) return this.explode(m, by);
    this.m.emit('mobDie', { id: m.id, k: m.type, by: by?.id, head, x: r2(m.x), z: r2(m.z) });
  }
  /** Ira del laberinto: caen todos menos el Minotauro, que solo se resiente. */
  purge() { for (const m of this.alive()) { if (m.type === 'boss') { m.hp = Math.max(1, m.hp - m.K.hp * 0.3); continue; } m.on = false; m.wait = 0.8; m.tgt = null; this.m.emit('mobDie', { id: m.id, k: m.type, x: r2(m.x), z: r2(m.z) }); } }
}
