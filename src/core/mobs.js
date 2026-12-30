// Monstruos del Super Maze y sus oleadas. SOLO corre en el host. Ranuras fijas: así el snapshot por diferencias viaja barato.
import { MOBS, WAVES, CELL } from './config.js';
import { DIRS } from './maze.js';
import { dist2d, yawTo, dirFrom } from './world.js';

const r2 = (v) => Math.round(v * 100) / 100;
export const ST = { idle: 0, run: 1, windup: 2, hit: 3, aim: 4, charge: 5, stun: 6, out: 7, pry: 8, climb: 9, rise: 10 }; // los cuatro últimos, de La Vigilia: fuera, arrancando tablas, entrando, saliendo del suelo
const EYES = (p) => ({ x: p.x, y: (p.y || 0) + 1, z: p.z });

export class Mobs {
  constructor(match) {
    this.m = match; this.w = match.world; this.g = this.w.g; this.rng = match.rng; this.turn = 0;
    this.list = this.w.maze.lairs.map((l, i) => this.slot('b' + i, 'boss', { x: l.x, z: l.z, home: l, on: true }));
    this.list.push(this.slot('h0', 'boss', { hunt: true, wait: 0 })); // el Minotauro cazador de algunas oleadas
    for (let i = 0; i < WAVES.slots; i++) this.list.push(this.slot('g' + i, 'goblin', {}));
    this.wave = 0; this.next = WAVES.first; this.queue = []; this.gap = 0; this.hunting = false;
    this.order = ['hound', 'amphora', 'shade', 'gorgon', 'cyclops']; for (let i = this.order.length - 1; i > 0; i--) { const j = this.rng.int(i + 1); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }
    this.list.forEach((m, i) => { m.next = i * 0.03; });
  }
  slot(id, type, o) { const K = MOBS[type]; return { id, kind: 'mob', type, K, x: 0, y: 0, z: 0, yaw: 0, hp: K.hp, r: K.r, h: K.h, on: false, n: 0, st: ST.idle, t: 0, cd: 0, ccd: 3, wait: 0, tgt: null, los: false, ...o, get dead() { return !this.on; } }; }
  byId(id) { const m = this.list.find((q) => q.id === id); return m?.on ? m : null; }
  alive() { return this.list.filter((m) => m.on); }
  safe(q) { return this.w.isSafe(q.x, q.z); }

  update(dt) {
    this.waves(dt);
    for (const m of this.list) {
      if (m.on) { const { x, z } = m; this.step(m, dt); if (this.safe(m)) { m.x = x; m.z = z; } continue; } // el Claro no se pisa ni a empujones
      m.wait -= dt;
      if (m.home && !m.hunt && m.wait <= 0) this.appear(m, m.home);
    }
  }
  // ---------- oleadas ----------
  minions() { return this.list.filter((m) => m.on && m.type !== 'boss'); }
  waves(dt) {
    const W = WAVES, out = this.minions(); this.next -= dt;
    if (this.next <= 0) this.start(); else if (this.wave && !this.queue.length && !out.length) this.next = Math.min(this.next, W.rest);
    if ((this.gap -= dt) > 0) return; this.gap = W.gap;
    if (this.hunting) { const h = this.list.find((m) => m.hunt), c = !h.on && h.wait <= 0 && this.hole(); if (c) { this.appear(h, c); h.home = { ...c }; this.hunting = false; } else if (h.on) this.hunting = false; }
    if (!this.queue.length) return;
    const i = this.queue.findIndex((k) => !MOBS[k].cap || out.filter((m) => m.type === k).length < MOBS[k].cap), m = i >= 0 && this.list.find((q) => !q.on && q.type !== 'boss' && q.wait <= 0), c = m && this.hole();
    if (c) this.appear(m, c, this.queue.splice(i, 1)[0]);
  }
  start() {
    const W = WAVES, n = ++this.wave, size = Math.min(W.max, W.size + W.grow * (n - 1)), fresh = this.order[n - 1], kinds = ['goblin', ...this.order.slice(0, n)], sum = kinds.reduce((a, k) => a + W.weights[k], 0);
    this.next = W.every; this.queue = fresh ? [fresh, fresh] : []; this.hunting = n % W.hunter === 0;
    while (this.queue.length < size) { let r = this.rng.next() * sum; this.queue.push(kinds.find((k) => (r -= W.weights[k]) <= 0) || 'goblin'); }
    this.m.emit('wave', { n, size, fresh, hunter: this.hunting });
  }
  /** Lo que se cuenta a los jugadores. */
  info() { return { n: this.wave, left: this.queue.length + this.minions().length, in: Math.ceil(Math.max(0, this.next)) }; }
  /** Números de un tipo en la oleada actual. */
  tough(type) { const W = WAVES, K = MOBS[type], s = Math.min(W.steps, Math.max(0, this.wave - 1)); return type === 'boss' ? K : { ...K, hp: Math.round(K.hp * (1 + W.hp * s)), dmg: Math.round(K.dmg * (1 + W.dmg * s)), speed: K.speed * (1 + W.speed * s) }; }
  appear(m, q, type = m.type) {
    m.type = type; m.K = this.tough(type); m.r = m.K.r; m.h = m.K.h; m.side = 0; m.lost = 0;
    Object.assign(m, { x: q.x, z: q.z, hp: m.K.hp, on: true, st: ST.idle, t: 0, cd: 0.6, ccd: 3, tgt: null, los: false }); m.n++;
    this.m.emit('mobSpawn', { id: m.id, k: m.type, x: r2(m.x), z: r2(m.z) });
  }
  /** Celda cercana a un jugador (por turnos) pero fuera de la vista de todos. */
  hole() {
    const P = this.m.players.filter((p) => p.alive && !this.safe(p)); if (!P.length) return null;
    const p = P[this.turn++ % P.length], f = this.w.field(p.x, p.z), { N, cellToWorld } = this.g;
    for (let k = 0; k < 24; k++) {
      const x = this.rng.int(N), y = this.rng.int(N), d = f[y * N + x], room = this.w.maze.room[y * N + x];
      if (d < 4 || d > 8 || room) continue;
      const c = cellToWorld(x, y);
      if (!P.some((o) => dist2d(o, c) < 9 || this.w.los({ x: o.x, y: 1.6, z: o.z }, { x: c.x, y: 1, z: c.z }))) return c;
    }
    return null;
  }

  // ---------- percepción ----------
  sense(m) {
    let best = null, bd = (m.hunt ? WAVES.hunterSight : m.K.sight) + (m.tgt ? 8 : 0); const beast = m.type === 'boss' && !m.hunt;
    const f = this.w.field(m.x, m.z), { N, worldToCell } = this.g;
    const look = (q) => { const [x, y] = worldToCell(q.x, q.z), c = f[y * N + x], d = c <= 1 || m.K.ghost ? dist2d(q, m) : c * CELL; if (c >= 0 && d < bd) { bd = d; best = q; } };
    for (const p of this.m.players) if (p.alive && !(p.down > 0) && p.fx.invis <= 0 && p.fx.ghost <= 0 && p.fx.protect <= 0 && !this.safe(p) && (!beast || dist2d(p, m.home) < m.K.leash)) look(p);
    for (const e of this.m.ents) if (e.kind === 'decoy' && !e.dead && !this.safe(e)) look(e); // el señuelo de Nox también engaña a los monstruos
    m.los = !!best && this.w.los(EYES(m), EYES(best));
    if (beast && best && !m.tgt && !m.los && m.hp >= m.K.hp) best = null; // dormido hasta que ve a alguien o le hieren
    if (best && !m.tgt && m.type === 'boss') this.m.emit('roar', { id: m.id, x: r2(m.x), z: r2(m.z) });
    m.tgt = best;
    // Un monstruo lejos de todos no pinta nada: vuelve a la cola y saldrá cerca de alguien
    if (!beast && !best) { m.lost = (m.lost || 0) + 0.2; if (m.lost > 4) { m.on = false; m.wait = 0.5; m.lost = 0; if (m.hunt) this.hunting = true; else this.queue.push(m.type); } } else m.lost = 0;
  }

  // ---------- movimiento ----------
  /** Un paso hacia `q`: recto si lo ve, si no por los pasillos. */
  go(m, q, speed, dt, straight) {
    const { N, worldToCell, cellToWorld, inGrid, edgeBetween } = this.g; let to = q;
    if (m.K.ghost) { // el Espectro va recto, haya lo que haya en medio
      const dx = q.x - m.x, dz = q.z - m.z, L = Math.hypot(dx, dz); if (L < 0.05) return;
      const s = Math.min(L, speed * dt), H = this.w.half - 1, x = Math.max(-H, Math.min(H, m.x + dx / L * s)), z = Math.max(-H, Math.min(H, m.z + dz / L * s));
      if (this.safe({ x, z })) { m.tgt = null; return; }
      m.x = x; m.z = z; m.yaw = yawTo(dx, dz); m.st = ST.run; return;
    }
    if (!straight) {
      const f = this.w.field(q.x, q.z), [x, y] = worldToCell(m.x, m.z), d = f[y * N + x];
      if (d > 0) for (const [dx, dy] of DIRS) { const a = x + dx, b = y + dy; if (inGrid(a, b) && f[b * N + a] === d - 1 && !this.w.edgeClosed(edgeBetween(x, y, a, b))) { to = cellToWorld(a, b); break; } }
    }
    const dx = to.x - m.x, dz = to.z - m.z, L = Math.hypot(dx, dz); if (L < 0.05) return;
    const s = Math.min(L, speed * dt), ox = m.x, oz = m.z;
    let ux = dx / L, uz = dz / L;
    if (m.side > 0) { m.side -= dt; [ux, uz] = [ux * 0.4 - uz * m.dir, uz * 0.4 + ux * m.dir]; } // rodear un pilar
    m.x += ux * s; m.z += uz * s; this.w.resolve(m, m.r);
    if (this.safe(m)) { m.x = ox; m.z = oz; m.tgt = null; return; } // en el Claro no entran
    if (Math.hypot(m.x - ox, m.z - oz) < s * 0.25 && !(m.side > 0)) { m.side = 0.6; m.dir = this.rng.chance(0.5) ? 1 : -1; }
    m.yaw = yawTo(dx, dz); m.st = ST.run;
  }
  apart(m, dt) {
    for (const o of this.list) if (o !== m && o.on && (o.type === 'boss') === (m.type === 'boss')) { const dx = m.x - o.x, dz = m.z - o.z, L = Math.hypot(dx, dz); if (L < 1 && L > 1e-3) { m.x += dx / L * (1 - L) * 4 * dt; m.z += dz / L * (1 - L) * 4 * dt; } }
  }

  // ---------- comportamiento ----------
  step(m, dt) {
    const K = m.K, was = m.st; m.cd -= dt; m.ccd -= dt; m.t += dt; m.next -= dt;
    if (!K.ghost) this.w.resolve(m, m.r); // los muros móviles y el Bastión empujan
    if (m.next <= 0) { m.next = 0.2; this.sense(m); }
    const q = m.tgt, d = q ? dist2d(q, m) : 99, C = K.charge || K.gaze || K.beam; // el ataque especial, si lo tiene
    const enter = (st) => { m.st = st; m.t = 0; };
    switch (m.st) {
      case ST.stun: if (m.t > C.stun) enter(ST.idle); return;
      case ST.windup:
        if (q) m.yaw = yawTo(q.x - m.x, q.z - m.z);
        if (m.t >= K.windup) { if (K.burst) return this.explode(m, null); this.strike(m, K.range + 0.5, K.dmg); enter(ST.hit); m.cd = K.cd; } return;
      case ST.hit: if (m.t > 0.3) enter(ST.idle); return;
      case ST.aim: // gira hacia su presa, pero el último cuarto de segundo ya no corrige: se puede esquivar
        if (q && m.t < C.windup - C.lock) m.yaw = yawTo(q.x - m.x, q.z - m.z);
        if (m.t >= C.windup && K.gaze) { this.gaze(m); return enter(ST.hit); }
        if (m.t >= C.windup && K.beam) { this.beam(m); return enter(ST.hit); }
        if (m.t >= C.windup) { enter(ST.charge); m.run = 0; m.struck = new Set(); this.m.emit('charge', { id: m.id, x: r2(m.x), z: r2(m.z) }); } return;
      case ST.charge: return this.charge(m, dt, enter);
    }
    if (!q) {
      if (m.type === 'boss') { if (dist2d(m, m.home) > 1) this.go(m, m.home, K.speed, dt, false); else m.st = ST.idle; m.hp = Math.min(K.hp, m.hp + 40 * dt); } else m.st = ST.idle;
      return;
    }
    if (m.los && d < K.range && m.cd <= 0) return enter(ST.windup);
    if (C && m.los && m.ccd <= 0 && d > C.min && d < C.max) { m.ccd = C.cd; enter(ST.aim); if (m.type === 'boss') this.m.emit('roar', { id: m.id, x: r2(m.x), z: r2(m.z), hot: true }); else this.m.emit('aim', { id: m.id, k: m.type, x: r2(m.x), z: r2(m.z) }); return; }
    if (m.los && d < K.range * 0.93) { m.yaw = yawTo(q.x - m.x, q.z - m.z); m.st = ST.idle; return; }
    this.go(m, q, K.speed, dt, m.los && d < 9); this.apart(m, dt);
    if (was !== m.st) m.t = 0;
  }
  strike(m, range, dmg) {
    const fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw);
    const reach = (o) => { const dx = o.x - m.x, dz = o.z - m.z, L = Math.hypot(dx, dz); return L < range && (L < 0.7 || (dx * fx + dz * fz) / L > 0.35) && (o.y || 0) < 1.8 && this.w.los(EYES(m), EYES(o)); };
    for (const p of this.m.players) if (p.alive && p.fx.ghost <= 0 && reach(p)) { this.m.damage(p, dmg, null, m.type, false, m); if (m.type !== 'boss' && m.type !== 'cyclops') break; }
    for (const e of this.m.ents) if (e.kind === 'decoy' && !e.dead && reach(e)) this.m.hitEnt(e, dmg, null);
    this.m.emit('mobHit', { id: m.id, k: m.type, act: 'swing' });
  }
  /** Gorgona: petrifica a quien la esté mirando. */
  gaze(m) {
    const G = m.K.gaze, got = [];
    for (const p of this.m.players) {
      const d = dist2d(p, m); if (!p.alive || p.fx.ghost > 0 || p.fx.protect > 0 || d > G.max + 3 || this.safe(p)) continue;
      const dx = (m.x - p.x) / d, dz = (m.z - p.z) / d; if (-Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz < G.cos || !this.w.los({ x: m.x, y: 1.7, z: m.z }, { x: p.x, y: (p.y || 0) + 1, z: p.z })) continue;
      p.fx.root = Math.max(p.fx.root, G.root); got.push(p.id); this.m.damage(p, G.dmg, null, m.type, false, m);
    }
    this.m.emit('gaze', { id: m.id, x: r2(m.x), z: r2(m.z), got });
  }
  /** Cíclope: rayo recto a la altura del pecho; quien va agachado se libra. */
  beam(m) {
    const B = m.K.beam, d = dirFrom(m.yaw), o = { x: m.x, y: B.height, z: m.z }, L = Math.min(40, this.w.raycast(o, d, 40).t);
    const hit = (q) => { const dx = q.x - m.x, dz = q.z - m.z, t = dx * d.x + dz * d.z; return t > 0 && t < L + 0.4 && Math.abs(dx * d.z - dz * d.x) < B.width; };
    for (const p of this.m.players) if (p.alive && p.fx.ghost <= 0 && !((p.low || p.slide) && (p.y || 0) < 0.3) && hit(p)) this.m.damage(p, B.dmg, null, m.type, false, m);
    for (const e of this.m.ents) if ((e.kind === 'decoy' || e.kind === 'wall') && !e.dead && hit(e)) this.m.hitEnt(e, B.dmg * 2, null);
    this.m.emit('beam', { id: m.id, x: r2(m.x), z: r2(m.z), ex: r2(m.x + d.x * L), ez: r2(m.z + d.z * L) });
  }
  /** Ánfora: revienta y hiere a TODOS, monstruos incluidos. Si la rompe alguien, la explosión es suya. */
  explode(m, by) {
    const B = m.K.burst, at = { x: m.x, y: 0.6, z: m.z }; m.on = false; m.wait = 0.6; m.tgt = null;
    this.m.emit('mobDie', { id: m.id, k: m.type, by: by?.id, x: r2(m.x), z: r2(m.z) }); this.m.emit('boom', { x: at.x, y: at.y, z: at.z });
    for (const p of this.m.players) { const L = dist2d(p, at); if (p.alive && p.fx.ghost <= 0 && L < B.radius && this.w.los(at, EYES(p))) this.m.damage(p, B.dmg * (1 - 0.6 * L / B.radius), by, m.type, false, m); }
    this.blast(at, B.radius, B.dmg * 1.5, by);
  }
  charge(m, dt, enter) {
    const C = m.K.charge, n = Math.ceil(C.speed * dt / 0.35), s = C.speed * dt / n, dx = -Math.sin(m.yaw), dz = -Math.cos(m.yaw);
    for (let i = 0; i < n; i++) {
      const ox = m.x, oz = m.z; m.x += dx * s; m.z += dz * s; m.run += s; this.w.resolve(m, m.r);
      const moved = (m.x - ox) * dx + (m.z - oz) * dz;
      for (const p of this.m.players) if (p.alive && !m.struck.has(p.id) && p.fx.ghost <= 0 && (p.y || 0) < 1.7 && dist2d(p, m) < m.r + 0.65) { m.struck.add(p.id); this.m.damage(p, C.dmg, null, m.type, false, m); }
      const wall = this.m.ents.find((e) => e.kind === 'wall' && !e.dead && dist2d(e, m) < 3);
      if (moved < s * 0.5 || this.safe(m)) {
        if (this.safe(m)) { m.x = ox; m.z = oz; }
        if (wall) this.m.hitEnt(wall, m.type === 'boss' ? 9999 : C.dmg, null); // revienta un Bastión
        if (m.type === 'boss') this.m.emit('slam', { id: m.id, x: r2(m.x + dx), z: r2(m.z + dz) }); return enter(ST.stun);
      }
      if (m.run >= C.dist) return enter(ST.idle);
    }
  }

  // ---------- daño ----------
  hurt(m, amt, by, w) {
    if (!m.on) return;
    if (m.st === ST.stun) amt *= m.K.charge?.stunMul ?? 1;
    m.hp -= amt; if (by && !m.tgt && by.alive) m.tgt = by;
    if (w !== 'miasma') this.m.emit('mobHit', { id: m.id, k: m.type, by: by?.id, dmg: Math.round(amt), x: r2(m.x), z: r2(m.z) });
    if (m.hp > 0) return;
    m.on = false; m.wait = m.hunt ? 1 : m.K.respawn ?? 0.6; m.tgt = null;
    if (by) {
      this.m.addMoney(by, m.K.money); this.m.addUlt(by, m.K.ult); by.stats.mob++;
      if (m.type === 'boss') { by.hp = 100; by.fx.thread = Math.max(by.fx.thread, m.K.thread); } // el premio: curación y el hilo hasta la salida
    }
    if (m.K.burst) return this.explode(m, by);
    this.m.emit('mobDie', { id: m.id, k: m.type, by: by?.id, x: r2(m.x), z: r2(m.z) });
  }
  /** Daño en área: granadas. */
  blast(at, radius, dmg, by) { for (const m of this.alive()) { if (!m.on) continue; const L = dist2d(m, at); if (L < radius && this.w.los({ x: at.x, y: at.y + 0.3, z: at.z }, EYES(m))) this.hurt(m, dmg * (1 - 0.75 * L / radius), by, 'nade'); } }
  snap() { return this.list.map((m) => ({ id: m.id, k: m.type, on: m.on, n: m.n, x: r2(m.x), z: r2(m.z), yaw: r2(m.yaw), hp: Math.ceil(Math.max(0, m.hp)), st: m.st })); }
}
