// Duendes y minotauros del Super Maze. SOLO corre en el host. Ranuras fijas: así el snapshot por diferencias viaja barato.
import { MOBS, CELL } from './config.js';
import { DIRS, isClosed } from './maze.js';
import { dist2d, yawTo } from './world.js';

const r2 = (v) => Math.round(v * 100) / 100;
export const ST = { idle: 0, run: 1, windup: 2, hit: 3, aim: 4, charge: 5, stun: 6 };
const EYES = (p) => ({ x: p.x, y: (p.y || 0) + 1, z: p.z });

export class Mobs {
  constructor(match) {
    this.m = match; this.w = match.world; this.g = this.w.g; this.rng = match.rng; this.turn = 0;
    this.list = this.w.maze.lairs.map((l, i) => this.slot('b' + i, 'boss', { x: l.x, z: l.z, home: l, on: true }));
    for (let i = 0; i < MOBS.goblin.max; i++) this.list.push(this.slot('g' + i, 'goblin', { wait: 4 + i * 0.6 }));
    this.list.forEach((m, i) => { m.next = i * 0.03; });
  }
  slot(id, type, o) { const K = MOBS[type]; return { id, kind: 'mob', type, K, x: 0, y: 0, z: 0, yaw: 0, hp: K.hp, r: K.r, h: K.h, on: false, n: 0, st: ST.idle, t: 0, cd: 0, ccd: 3, wait: 0, tgt: null, los: false, ...o, get dead() { return !this.on; } }; }
  byId(id) { const m = this.list.find((q) => q.id === id); return m?.on ? m : null; }
  alive() { return this.list.filter((m) => m.on); }
  safe(q) { return this.w.isSafe(q.x, q.z); }

  update(dt) {
    const want = Math.min(MOBS.goblin.max, MOBS.goblin.min + Math.floor(this.m.t / MOBS.goblin.growEvery));
    let n = 0;
    for (const m of this.list) {
      if (m.on) { if (m.type === 'goblin') n++; const { x, z } = m; this.step(m, dt); if (this.safe(m)) { m.x = x; m.z = z; } continue; } // el Claro no se pisa ni a empujones
      m.wait -= dt;
      if (m.wait > 0) continue;
      if (m.type === 'boss') this.appear(m, m.home); else if (n < want) { const c = this.hole(); if (c) { this.appear(m, c); n++; } else m.wait = 0.7; }
    }
  }
  appear(m, q) {
    Object.assign(m, { x: q.x, z: q.z, hp: m.K.hp, on: true, st: ST.idle, t: 0, cd: 0.6, ccd: 3, tgt: null, los: false }); m.n++;
    this.m.emit('mobSpawn', { id: m.id, k: m.type, x: r2(m.x), z: r2(m.z) });
  }
  /** Celda cercana a un jugador (por turnos) pero fuera de la vista de todos. */
  hole() {
    const P = this.m.players.filter((p) => p.alive && !this.safe(p)); if (!P.length) return null;
    const p = P[this.turn++ % P.length], f = this.w.field(p.x, p.z), { N, cellToWorld } = this.g;
    for (let k = 0; k < 24; k++) {
      const x = this.rng.int(N), y = this.rng.int(N), d = f[y * N + x], room = this.w.maze.room[y * N + x];
      if (d < 4 || d > 9 || room) continue;
      const c = cellToWorld(x, y);
      if (!P.some((o) => dist2d(o, c) < 9 || this.w.los({ x: o.x, y: 1.6, z: o.z }, { x: c.x, y: 1, z: c.z }))) return c;
    }
    return null;
  }

  // ---------- percepción ----------
  sense(m) {
    let best = null, bd = m.K.sight + (m.tgt ? 8 : 0);
    const f = this.w.field(m.x, m.z), { N, worldToCell } = this.g;
    const look = (q) => { const [x, y] = worldToCell(q.x, q.z), c = f[y * N + x], d = c <= 1 ? dist2d(q, m) : c * CELL; if (c >= 0 && d < bd) { bd = d; best = q; } };
    for (const p of this.m.players) if (p.alive && p.fx.invis <= 0 && p.fx.ghost <= 0 && p.fx.protect <= 0 && !this.safe(p) && (m.type === 'goblin' || dist2d(p, m.home) < m.K.leash)) look(p);
    for (const e of this.m.ents) if (e.kind === 'decoy' && !e.dead && !this.safe(e)) look(e); // el señuelo de Nox también engaña a los monstruos
    m.los = !!best && this.w.los(EYES(m), EYES(best));
    if (m.type === 'boss' && best && !m.tgt && !m.los && m.hp >= m.K.hp) best = null; // dormido hasta que ve a alguien o le hieren
    if (best && !m.tgt && m.type === 'boss') this.m.emit('roar', { id: m.id, x: r2(m.x), z: r2(m.z) });
    m.tgt = best;
    // Un duende lejos de todos no pinta nada: vuelve a salir cerca de alguien
    if (m.type === 'goblin' && !best) { m.lost = (m.lost || 0) + 0.2; if (m.lost > 4) { m.on = false; m.wait = 0.5; m.lost = 0; } } else m.lost = 0;
  }

  // ---------- movimiento ----------
  /** Un paso hacia `q`: recto si lo ve, si no por los pasillos. */
  go(m, q, speed, dt, straight) {
    const { N, worldToCell, cellToWorld, inGrid, edgeBetween } = this.g; let to = q;
    if (!straight) {
      const f = this.w.field(q.x, q.z), [x, y] = worldToCell(m.x, m.z), d = f[y * N + x];
      if (d > 0) for (const [dx, dy] of DIRS) { const a = x + dx, b = y + dy; if (inGrid(a, b) && f[b * N + a] === d - 1 && !isClosed(this.w.maze.edges[edgeBetween(x, y, a, b)], this.w.shift)) { to = cellToWorld(a, b); break; } }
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
    for (const o of this.list) if (o !== m && o.on && o.type === m.type) { const dx = m.x - o.x, dz = m.z - o.z, L = Math.hypot(dx, dz); if (L < 1 && L > 1e-3) { m.x += dx / L * (1 - L) * 4 * dt; m.z += dz / L * (1 - L) * 4 * dt; } }
  }

  // ---------- comportamiento ----------
  step(m, dt) {
    const K = m.K, was = m.st; m.cd -= dt; m.ccd -= dt; m.t += dt; m.next -= dt;
    this.w.resolve(m, m.r); // los muros móviles y el Bastión empujan
    if (m.next <= 0) { m.next = 0.2; this.sense(m); }
    const q = m.tgt, d = q ? dist2d(q, m) : 99, C = K.charge;
    const enter = (st) => { m.st = st; m.t = 0; };
    switch (m.st) {
      case ST.stun: if (m.t > C.stun) enter(ST.idle); return;
      case ST.windup:
        if (q) m.yaw = yawTo(q.x - m.x, q.z - m.z);
        if (m.t >= K.windup) { this.strike(m, K.range + 0.5, K.dmg); enter(ST.hit); m.cd = K.cd; } return;
      case ST.hit: if (m.t > 0.3) enter(ST.idle); return;
      case ST.aim: // gira hacia su presa, pero el último cuarto de segundo ya no corrige: se puede esquivar
        if (q && m.t < C.windup - 0.25) m.yaw = yawTo(q.x - m.x, q.z - m.z);
        if (m.t >= C.windup) { enter(ST.charge); m.run = 0; m.struck = new Set(); this.m.emit('charge', { id: m.id, x: r2(m.x), z: r2(m.z) }); } return;
      case ST.charge: return this.charge(m, dt, enter);
    }
    if (!q) {
      if (m.type === 'boss') { if (dist2d(m, m.home) > 1) this.go(m, m.home, K.speed, dt, false); else m.st = ST.idle; m.hp = Math.min(K.hp, m.hp + 40 * dt); } else m.st = ST.idle;
      return;
    }
    if (m.los && d < K.range && m.cd <= 0) return enter(ST.windup);
    if (C && m.los && m.ccd <= 0 && d > C.min && d < C.max) { m.ccd = C.cd; enter(ST.aim); this.m.emit('roar', { id: m.id, x: r2(m.x), z: r2(m.z), hot: true }); return; }
    if (m.los && d < K.range * 0.93) { m.yaw = yawTo(q.x - m.x, q.z - m.z); m.st = ST.idle; return; }
    this.go(m, q, K.speed, dt, m.los && d < 9); this.apart(m, dt);
    if (was !== m.st) m.t = 0;
  }
  strike(m, range, dmg) {
    const fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw);
    const reach = (o) => { const dx = o.x - m.x, dz = o.z - m.z, L = Math.hypot(dx, dz); return L < range && (L < 0.7 || (dx * fx + dz * fz) / L > 0.35) && (o.y || 0) < 1.8 && this.w.los(EYES(m), EYES(o)); };
    for (const p of this.m.players) if (p.alive && p.fx.ghost <= 0 && reach(p)) { this.m.damage(p, dmg, null, m.type, false, m); if (m.type === 'goblin') break; }
    for (const e of this.m.ents) if (e.kind === 'decoy' && !e.dead && reach(e)) this.m.hitEnt(e, dmg, null);
    this.m.emit('mobHit', { id: m.id, k: m.type, act: 'swing' });
  }
  charge(m, dt, enter) {
    const C = m.K.charge, n = Math.ceil(C.speed * dt / 0.35), s = C.speed * dt / n, dx = -Math.sin(m.yaw), dz = -Math.cos(m.yaw);
    for (let i = 0; i < n; i++) {
      const ox = m.x, oz = m.z; m.x += dx * s; m.z += dz * s; m.run += s; this.w.resolve(m, m.r);
      const moved = (m.x - ox) * dx + (m.z - oz) * dz;
      for (const p of this.m.players) if (p.alive && !m.struck.has(p.id) && p.fx.ghost <= 0 && (p.y || 0) < 1.7 && dist2d(p, m) < m.r + 0.65) { m.struck.add(p.id); this.m.damage(p, C.dmg, null, 'boss', false, m); }
      const wall = this.m.ents.find((e) => e.kind === 'wall' && !e.dead && dist2d(e, m) < 3);
      if (moved < s * 0.5 || this.safe(m)) {
        if (this.safe(m)) { m.x = ox; m.z = oz; }
        if (wall) this.m.hitEnt(wall, 9999, null); // revienta un Bastión
        this.m.emit('slam', { id: m.id, x: r2(m.x + dx), z: r2(m.z + dz) }); return enter(ST.stun);
      }
      if (m.run >= C.dist) return enter(ST.idle);
    }
  }

  // ---------- daño ----------
  hurt(m, amt, by, w) {
    if (!m.on) return;
    if (m.st === ST.stun) amt *= m.K.charge.stunMul;
    m.hp -= amt; if (by && !m.tgt && by.alive) m.tgt = by;
    if (w !== 'miasma') this.m.emit('mobHit', { id: m.id, k: m.type, by: by?.id, dmg: Math.round(amt), x: r2(m.x), z: r2(m.z) });
    if (m.hp > 0) return;
    m.on = false; m.wait = m.K.respawn; m.tgt = null;
    if (by) {
      this.m.addMoney(by, m.K.money); this.m.addUlt(by, m.K.ult); by.stats.mob++;
      if (m.type === 'boss') { by.hp = 100; by.fx.thread = Math.max(by.fx.thread, m.K.thread); } // el premio: curación y el hilo hasta la salida
    }
    this.m.emit('mobDie', { id: m.id, k: m.type, by: by?.id, x: r2(m.x), z: r2(m.z) });
  }
  /** Daño en área: granadas. */
  blast(at, radius, dmg, by) { for (const m of this.alive()) { const L = dist2d(m, at); if (L < radius && this.w.los({ x: at.x, y: at.y + 0.3, z: at.z }, EYES(m))) this.hurt(m, dmg * (1 - 0.75 * L / radius), by, 'nade'); } }
  snap() { return this.list.map((m) => ({ id: m.id, k: m.type, on: m.on, n: m.n, x: r2(m.x), z: r2(m.z), yaw: r2(m.yaw), hp: Math.ceil(Math.max(0, m.hp)), st: m.st })); }
}
