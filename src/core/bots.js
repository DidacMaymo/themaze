// Rivales controlados por la máquina. Usan el mismo cuerpo, la misma arma y las mismas órdenes que un humano,
// y solo la información que un humano tendría: lo que ven, lo que oyen, revelados, marcado y haces de luz.
import { WEAPONS, ITEMS, CHARS, MOVE, MELEE, NADE, VIGIL, PERKS } from './config.js';
import { DIRS } from './maze.js';
import { hazardAt } from './supermaze.js';
import { makeBody, stepBody, startDash, speedMul } from './body.js';
import { Gun, resolveShot } from './gun.js';
import { yawTo, wrapAngle, dist2d } from './world.js';
import { makeRng } from './rng.js';
import { inMiasma } from './match.js';

// Nivel:                    0 novato  1 decente  2 fuerte
const SKILL = {
  react:                    [0.62, 0.36, 0.23],    // s hasta empezar a disparar
  turn:                     [4.5, 8, 12],          // rad/s de giro máximo
  gain:                     [6, 11, 16],           // rapidez al corregir la mira
  err:                      [0.075, 0.036, 0.021], // error de puntería (rad)
  lag:                      [0.16, 0.09, 0.05],    // retraso al seguir a un blanco
  recoil:                   [0.8, 0.45, 0.25],     // parte del retroceso que no compensa
  head:                     [0.05, 0.25, 0.5],     // probabilidad de buscar la cabeza
  click:                    [1.7, 1.2, 1.0],       // lentitud al pulsar con armas semiautomáticas
  wit:                      [0.35, 0.75, 1],       // probabilidad de aprovechar una ocasión de habilidad
  doubt:                    [2.6, 1.5, 0.9],       // s que tarda en descubrir un señuelo
  lost:                     [0.3, 0.08, 0],        // probabilidad de tomar un rodeo
};
const RANGE = { pulse: 11, wasp: 7, thunder: 3.5, reaper: 15, needle: 24, keraunos: 12 }; // distancia preferida
const EYE = MOVE.eye;
const r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class BotBrain {
  constructor(match, playerId, skill = 1, rng = null) {
    this.match = match; this.id = playerId;
    const k = clamp(Math.round(skill), 0, 2);
    this.k = Object.fromEntries(Object.entries(SKILL).map(([n, v]) => [n, v[k]]));
    this.skill = k;
    this.rng = typeof rng === 'function' ? makeRng(rng() * 2 ** 32) : rng || makeRng(match.seed * 31 + match.players.findIndex((p) => p.id === playerId) * 977 + 5);
    this.gun = new Gun('pulse');
    this.phase0 = this.rng.next() * 0.1; // reparte el trabajo de los bots entre fotogramas
    this.seq = -1; this.round = -1;
    this.reset(match.byId.get(playerId));
  }

  reset(p) {
    this.b = makeBody(p.x, p.z, p.yaw);
    this.seq = p.spawnSeq; this.lx = p.x; this.lz = p.z;
    this.mem = new Map();
    this.tgt = null; this.goal = null; this.dest = null; this.wp = null; this.block = null; this.via = null;
    this.ads = 0; this.errY = this.errP = 0; this.aimX = this.aimZ = 0;
    this.nextSee = this.phase0; this.nextGoal = 0; this.nextPath = 0; this.nextAbility = 0; this.nextStrafe = 0;
    this.strafe = 1; this.fleeUntil = 0; this.flee = null; this.nextCover = 0; this.look = null;
    this.stuckAt = { x: p.x, z: p.z, t: this.match.now }; this.farAt = { ...this.stuckAt }; this.stuckN = 0; this.unstick = 0;
    this.hpSeen = p.hp + p.armor; this.hurtAt = -9; this.quietUntil = 0; this.nextShot = 0; this.nextNade = 0;
    this.pending = null; this.wander = null; this.wanderUntil = 0; this.tookAt = -9; this.carry = 0;
    this.slideTo = 0; this.nextSlide = this.match.now + 1.5;
    this.gun.refill();
  }

  get T() { return this.match.now; }
  get eye() { return this.b.low ? MOVE.eyeLow : EYE; }
  get world() { return this.match.world; }
  get g() { return this.match.world.g; }

  // ================= bucle =================
  update(dt) {
    const m = this.match, p = m.byId.get(this.id);
    if (!p || m.phase === 'matchEnd') return;
    if (m.round !== this.round) this.newRound(p);
    if (p.spawnSeq !== this.seq) { this.reset(p); this.gun.set(p.primary || 'pulse', 0.5); this.shopAt = this.T + 0.2; }
    if (!p.alive) return;
    this.shop(p);
    if (p.primary && this.owned !== p.primary) { this.owned = p.primary; this.gun.set(p.primary); }
    if (m.phase !== 'live') { p.vx = p.vz = 0; p.ads = p.walk = p.low = p.slide = p.reloading = false; this.b.vx = this.b.vz = 0; return; }
    this.sync(p);
    const over = p.fx.over > 0;
    this.gun.update(dt, over ? CHARS.kite.ult.rate : 1, p.perks?.includes('bronze') ? PERKS.bronze.reload : 1);
    if (p.down > 0 && this.gun.id !== 'pulse') this.gun.set('pulse');

    if (this.T >= this.nextSee) { this.nextSee = this.T + 0.1; this.see(p); }
    this.feelPain(p);
    if (this.T >= this.nextGoal) { this.nextGoal = this.T + 0.35 + this.rng.next() * 0.15; this.decide(p); }
    if (this.T >= this.nextAbility) { this.nextAbility = this.T + 0.15; this.abilities(p); this.sync(p); }

    const t = this.tgt;
    this.aim(p, t, dt);
    const move = this.steer(p, t, dt);
    if (m.maze && p.fx.ghost <= 0) this.hazard(move);
    this.handleGun(p, t, dt);

    // La orden de movimiento está en ejes del mundo: se pasa a los ejes de la mirada, como un teclado
    const s = Math.sin(this.b.yaw), c = Math.cos(this.b.yaw);
    this.input = { mx: move.x * c - move.z * s, mz: -move.x * s - move.z * c, jump: move.jump, tap: move.jump, crouch: move.walk || this.sliding(p, t, move), sprint: !t && !move.walk, ads: this.ads > 0 };
    if (this.wantDash && p.char === 'kite' && p.cd <= 0 && p.fx.root <= 0 && Math.hypot(move.x, move.z) > 0.3) {
      startDash(this.b, this.input);
      m.cmd(this.id, { c: 'q', yaw: r2(this.b.yaw) });
    }
    this.wantDash = false;
    const inGas = m.ents.some((e) => e.kind === 'miasma' && !e.dead && m.byId.get(e.owner)?.team !== p.team && inMiasma(this.world, e, p));
    const pub = this.pub || (this.pub = {}); // lo mismo que speedMul lee del snapshot
    pub.weapon = p.weapon; pub.sigils = m.carried(p); pub.fx = p.fx; pub.perks = p.perks; pub.down = p.down;
    stepBody(this.world, this.b, this.input, dt, speedMul(pub, inGas), p.fx.ghost > 0);
    this.gas = inGas;
    this.publish(p);
    this.checkStuck(p, move);
  }

  /** De vez en cuando se tira al suelo: bajo fuego para esquivar, o en un tramo recto para ganar tiempo. */
  sliding(p, t, move) {
    const T = this.T, b = this.b;
    if (T < this.slideTo) return true;
    if (this.skill === 0 || T < this.nextSlide || !b.onGround || Math.hypot(b.vx, b.vz) < MOVE.slideStart + 0.4 || Math.hypot(move.x, move.z) < 0.5) return false;
    this.nextSlide = T + 2.2 + this.rng.next() * 3;
    const far = this.wp && dist2d(this.wp, b) > 9, dodge = t && !t.e && T - this.hurtAt < 0.7;
    if (!(dodge || (!t && far)) || !this.rng.chance(this.k.wit * 0.7)) return false;
    this.slideTo = T + (dodge ? 0.5 : 0.8);
    return true;
  }

  newRound(p) {
    this.round = this.match.round; this.owned = null; this.spots = null;
    this.gun = new Gun('pulse');
    this.reset(p); this.plan = null;
    this.shopAt = this.T + this.match.phaseLeft() * (0.1 + this.rng.next() * 0.5);
    this.brave = 0.3 + this.rng.next() * 0.7;
    this.visited = new Map();
    this.seenCells = new Set(); this.exitSeen = false; this.home = this.rng.next() * Math.PI * 2; // rumbo por el que le da por explorar
    this.taste = Array.from({ length: 5 }, () => this.rng.next() * 6); // cada ronda, sus manías: no todos eligen la misma ruta
  }

  /** Cambios de posición que decide el host (Umbral, empujones de Bastión). */
  sync(p) {
    if (p.x !== this.lx || p.z !== this.lz) { this.b.x = p.x; this.b.z = p.z; this.lx = p.x; this.lz = p.z; this.nextPath = 0; this.b.dash = null; }
  }
  publish(p) {
    const b = this.b;
    this.lx = p.x = b.x; this.lz = p.z = b.z;
    p.y = b.y; p.yaw = b.yaw; p.pitch = b.pitch; p.vx = b.vx; p.vz = b.vz;
    p.ads = this.ads > 0.1; p.low = b.low; p.slide = b.slide; p.walk = b.low && !b.slide; p.reloading = this.gun.reloading > 0; p.weapon = this.gun.id;
  }

  // ================= tienda =================
  shop(p) {
    const m = this.match;
    if (this.T < this.shopAt || !m.canBuy(p)) return;
    this.shopAt = Infinity;
    const buy = (item) => m.cmd(this.id, { c: 'buy', item }), R = this.rng;
    const cash = () => p.money;
    if (!p.primary) {
      // Con poco dinero a veces se ahorra; con mucho, casi siempre se compra algo bueno
      const save = m.phase === 'buy' && cash() < 2700 && R.chance(cash() < 1700 ? 0.45 : 0.3);
      if (!save) {
        const w = { pulse: cash() > 2500 ? 0.06 : 0.3, wasp: 1, thunder: 0.8, reaper: 1.7, needle: 0.9 };
        const opts = Object.keys(w).filter((k) => WEAPONS[k].price <= cash());
        let x = R.next() * opts.reduce((n, k) => n + w[k], 0);
        const pick = opts.find((k) => (x -= w[k]) <= 0) || 'pulse';
        if (pick !== 'pulse') buy(pick);
      }
    }
    if (p.armor < 20) { if (cash() >= ITEMS.plate.price + 200 && R.chance(0.8)) buy('plate'); else if (cash() >= ITEMS.vest.price && R.chance(0.75)) buy('vest'); }
    if (R.chance(0.65) && p.items.medkit < 1) buy('medkit');
    if (R.chance(0.45) && p.items.nade < 1) buy('nade');
    if (cash() > 1500) { if (R.chance(0.5)) buy('medkit'); if (R.chance(0.4)) buy('nade'); }
    if (!m.maze && cash() > 1200 && this.skill < 2 && R.chance(0.4)) buy(R.chance(0.5) ? 'map' : 'compass');
  }

  // ================= sentidos =================
  see(p) {
    const m = this.match, T = this.T, b = this.b, eye = { x: b.x, y: b.y + this.eye, z: b.z };
    const blind = p.fx.blind > 0;
    const look = (o, e) => {
      const d = dist2d(o, b), old = this.mem.get(o.id);
      const known = !e && !blind && (o.rev[p.team] > 0 || o.marked);
      const hidden = !e && ((o.fx.invis > 0 && !(o.rev[p.team] > 0 || o.marked)) || o.fx.ghost > 0);
      const off = Math.abs(wrapAngle(yawTo(o.x - b.x, o.z - b.z) - b.yaw));
      let vis = false;
      if (!hidden && (off < (old?.vis ? 1.25 : 0.95) || d < 2.5) && d < 60) {
        const y = e ? 0 : o.y, h = o.low && !e ? 0.62 : 1; // agachado tras una caja no se le ve
        vis = this.world.los(eye, { x: o.x, y: y + 1.3 * h, z: o.z }) || (this.skill > 0 && this.world.los(eye, { x: o.x, y: y + 1.7 * h, z: o.z }));
      }
      let r = old;
      if (vis || known) {
        if (!r) this.mem.set(o.id, r = { id: o.id, o, e, vis: false, lastVis: -99, first: T });
        if (vis && !r.vis && T - r.lastVis > 0.45) {
          // Si ya sabía que venía y apuntaba hacia allí, reacciona antes
          const ready = r.live && off < 0.35 ? 0.4 : r.t > T - 1.5 && off < 0.35 ? 0.55 : r.t > T - 3 ? 0.8 : 1;
          r.reactAt = T + this.k.react * (0.75 + this.rng.next() * 0.6) * ready + d * 0.003;
          this.errY += (this.rng.next() - 0.5) * 0.12; this.errP += (this.rng.next() - 0.5) * 0.06;
        }
        if (vis) r.lastVis = T;
        r.vis = vis; r.x = o.x; r.z = o.z; r.vx = e ? 0 : o.vx; r.vz = e ? 0 : o.vz; r.t = T; r.live = true; r.sure = true;
      } else {
        if (r) { r.vis = false; r.live = false; }
        // Oído: pasos a la carrera, disparos y el estruendo de Umbral dan una posición aproximada
        const loud = !e && ((T - o.lastShot < 0.15 && d < 38) || (o.fx.invis <= 0 && !o.walk && Math.hypot(o.vx, o.vz) > 4.2 && d < 13) || (o.char === 'vesper' && o.cd > CHARS.vesper.q.cd - 0.2 && d < 26));
        if (loud && (!r || T - r.t > 0.5)) {
          const n = 0.6 + d * 0.12;
          if (!r) this.mem.set(o.id, r = { id: o.id, o, e, vis: false, lastVis: -99, first: T });
          r.x = o.x + (this.rng.next() - 0.5) * n; r.z = o.z + (this.rng.next() - 0.5) * n; r.vx = r.vz = 0; r.t = T; r.sure = false;
        }
      }
    };
    for (const o of m.players) {
      if (o.team === p.team) continue;
      if (!o.alive) { this.mem.delete(o.id); continue; }
      look(o, null);
    }
    for (const e of m.ents) if (e.kind === 'decoy' && m.byId.get(e.owner).team !== p.team) look(e, e);
    if (m.mobs) for (const o of m.mobs.list) { // los monstruos solo cuentan de cerca
      if (!o.on) { if (this.mem.get(o.id)) this.mem.delete(o.id); continue; }
      if (dist2d(o, b) < (m.vigil ? 26 : o.type === 'boss' ? 20 : 15)) look(o, o); else { const r = this.mem.get(o.id); if (r) r.vis = r.live = false; }
    }
    this.trapSeen = null;
    for (const e of m.ents) if (e.kind === 'trap' && !e.dead && m.byId.get(e.owner).team !== p.team && dist2d(e, b) < 5.5) {
      e.seenBy ??= {};
      e.seenBy[this.id] ??= this.rng.next() < 0.25 + this.skill * 0.25; // se ve mal: a veces no se ve
      if (e.seenBy[this.id] && this.world.los(eye, { x: e.x, y: 0.3, z: e.z })) this.trapSeen = e;
    }
    // Elección de blanco
    let best = null, bs = 1e9;
    for (const [id, r] of this.mem) {
      if (r.e && r.e.kind !== 'mob' && (r.e.dead || !m.ents.includes(r.e) || T - r.first > this.k.doubt + (r.rnd ??= this.rng.next()))) { if (r.e.dead || !m.ents.includes(r.e)) this.mem.delete(id); r.vis = false; continue; }
      if (T - r.t > 9) { this.mem.delete(id); continue; }
      if (!r.vis) continue;
      const s = dist2d(r, b) - (this.tgt === r ? 5 : 0) - (!r.e && r.o.marked ? 12 : 0) - (!r.e ? m.carried(r.o) * 2 : 0) + (r.e?.kind === 'mob' && r.e.type === 'boss' ? 8 : 0);
      if (s < bs) { bs = s; best = r; }
    }
    if (best && best !== this.tgt) {
      if (!this.tgt) { this.aimX = best.x; this.aimZ = best.z; }
      this.aimHead = this.rng.chance(this.k.head);
    }
    this.tgt = best;
  }

  feelPain(p) {
    const h = p.hp + p.armor;
    if (h < this.hpSeen - 0.5) {
      this.hurtAt = this.T;
      // El indicador de daño da la dirección del tirador
      for (const o of this.match.players) if (o.team !== p.team && o.alive && this.T - o.lastShot < 0.12 && !(this.mem.get(o.id)?.vis) && this.world.los({ x: o.x, y: o.y + EYE, z: o.z }, { x: p.x, y: 1.2, z: p.z })) {
        const r = this.mem.get(o.id) || { id: o.id, o, e: null, vis: false, lastVis: -99, first: this.T };
        r.x = o.x + (this.rng.next() - 0.5) * 2; r.z = o.z + (this.rng.next() - 0.5) * 2; r.vx = r.vz = 0; r.t = this.T; r.sure = true;
        this.mem.set(o.id, r); this.look = { x: r.x, z: r.z, until: this.T + 0.9 };
      }
    }
    this.hpSeen = h;
  }

  /** Rival recordado más cercano (visto u oído hace menos de `age` s). */
  threat(age = 4) { // solo rivales: r.e son señuelos y monstruos
    let best = null, bd = 1e9;
    for (const r of this.mem.values()) if (!r.e && this.T - r.t < age) { const d = dist2d(r, this.b); if (d < bd) { bd = d; best = r; } }
    return best;
  }

  // ================= objetivos =================
  setGoal(kind, x, z, extra) {
    const g = this.goal;
    if (!g || g.kind !== kind || Math.hypot(g.x - x, g.z - z) > 0.6) {
      this.nextPath = 0; this.via = null;
      if (this.rng.chance(this.k.lost * (this.match.byId.get(this.id).items.map ? 0.3 : 1)) && kind !== 'extract' && kind !== 'chase') this.via = this.randomCell(3);
    }
    this.goal = { kind, x, z, ...extra };
  }
  randomCell(r) {
    const [cx, cy] = this.g.worldToCell(this.b.x, this.b.z), f = this.world.field(this.b.x, this.b.z), o = [];
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (this.g.inGrid(x, y) && f[this.g.idx(x, y)] >= 2 && f[this.g.idx(x, y)] <= r + 1) o.push([x, y]);
    return o.length ? this.g.cellToWorld(...this.rng.pick(o)) : { x: this.b.x, z: this.b.z };
  }
  /** Sitios de una sala de salida: el más resguardado y los que vigilan las entradas. */
  gateSpots(i) {
    this.spots ??= {};
    if (this.spots[i]) return this.spots[i];
    const w = this.world, g = w.maze.gates[i], doors = [], c = [];
    for (let y = g.y0; y <= g.y1; y++) for (let x = g.x0; x <= g.x1; x++) for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (this.g.inGrid(nx, ny) && w.maze.room[this.g.idx(nx, ny)] !== g.id && !w.edgeClosed(this.g.edgeBetween(x, y, nx, ny))) doors.push(this.g.cellToWorld(nx, ny));
    }
    for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) {
      const u = a * 3.1, v = b * 3.7, q = { x: g.x + g.nx * v - g.nz * u, y: 0, z: g.z + g.nz * v + g.nx * u }; // a lo ancho y a lo hondo, igual en las cuatro
      w.resolve(q, 0.6);
      if (w.roomAt(q.x, q.z) !== g.id) continue;
      const seen = doors.filter((d) => w.los({ x: d.x, y: 1.5, z: d.z }, { x: q.x, y: 1.3, z: q.z })).length;
      c.push({ x: q.x, z: q.z, s: seen * 10 - Math.min(...doors.map((d) => dist2d(d, q))) });
    }
    c.sort((a, b) => a.s - b.s);
    const safe = []; // resguardados y separados entre sí: esperando no se queda clavado en un punto
    for (const q of c) if (safe.length < 3 && safe.every((o) => dist2d(o, q) > 1.8)) safe.push(q);
    return this.spots[i] = { safe, all: c, doors };
  }

  decide(p) {
    const m = this.match, w = this.world, b = this.b, T = this.T, R = this.rng;
    const mine = m.carried(p), pool = m.pool(p), gate = m.gate >= 0 ? w.maze.gates[m.gate] : null;
    const door = gate && { x: gate.px, z: gate.pz }; // el centro de la sala cae entre dos celdas: se mide hasta el portal
    if (mine > this.carry) this.tookAt = T;
    this.carry = mine;
    const here = w.roomAt(b.x, b.z), atGate = gate && here === gate.id;
    const D = (q) => w.pathDist(b, q);
    if (m.vigil) p.use = false;
    if (T < this.wanderUntil && this.wander) return this.setGoal('roam', this.wander.x, this.wander.z);
    if (m.vigil) return this.defend(p, D);
    if (m.maze) return this.explore(p, D);

    // 1. Puedo escapar
    if (gate && mine > 0 && pool >= m.need) {
      if (p.hp < 45 && !atGate && !p.items.medkit) { const v = this.vial(D, 22); if (v) return this.setGoal('heal', v.x, v.z); }
      const s = this.gateSpots(m.gate).safe;
      if (!this.holdAt || T > this.holdAt) { this.holdAt = T + 1.5 + R.next() * 1.5; this.holdI = (this.holdI ?? 0) + 1; }
      // Si hay un rival dentro bloqueando, hay que echarlo
      const foe = p.contested && this.threat(3);
      if (foe) return this.setGoal('chase', foe.x, foe.z);
      return this.setGoal('extract', s[this.holdI % s.length].x, s[this.holdI % s.length].z);
    }

    const hurt = p.hp < 55 && !p.items.medkit;
    const free = m.sigils.filter((s) => !s.by);
    // 2. Un rival marcado está a punto de ganar
    let M = null;
    for (const o of m.players) if (o.team !== p.team && o.alive && o.marked && (!M || m.carried(o) > m.carried(M))) M = o;
    if (hurt && !(M && dist2d(M, gate) < 25)) { const v = this.vial(D, 28); if (v) return this.setGoal('heal', v.x, v.z); }
    if (M && gate) {
      const quick = free.length && m.need - pool <= 1 ? free.map((s) => ({ s, d: D(s) })).sort((a, c) => a.d - c.d)[0] : null;
      if (quick && quick.d < 18) return this.setGoal('sigil', quick.s.x, quick.s.z);
      const inRoom = w.roomAt(M.x, M.z) === gate.id;
      const dM = D(M), dG = D(door), mG = w.pathDist(M, door);
      if (p.fx.blind <= 0 && (inRoom || dM < 14 || (dM < dG && mG > 15))) return this.setGoal('chase', M.x, M.z, { hunt: true });
      return this.guard(p, atGate, D);
    }
    // 3. En equipo: acompañar a quien puede escapar
    const mate = m.players.find((o) => o.team === p.team && o !== p && o.alive && o.marked);
    if (mate && gate) return D(door) > w.pathDist(mate, door) + 8 ? this.setGoal('chase', mate.x, mate.z) : this.guard(p, atGate, D);

    // 4. Pelear: perseguir a quien acabo de ver
    const th = this.threat(3.5);
    let foe = null;
    if (th && !th.vis && p.hp > 45 && dist2d(th, b) < 24 && T - th.t > 0.15) {
      const loot = th.sure ? m.carried(th.o) : 0;
      if (loot > 0 || this.brave > 0.55 || mine + free.length < m.need) foe = { r: th, c: D(th) - loot * 10 + (T - th.t) * 4 };
    }
    // 5. Sigilos libres: coste = camino + peligro conocido
    let best = null, bc = 1e9;
    for (const s of free) {
      let c = D(s) + (s.home && s.id === 4 ? 6 : 0) + this.taste[s.id];
      for (const o of m.players) if (o.team === p.team && o !== p && o.alive && w.pathDist(o, s) < c) c += 25;
      for (const r of this.mem.values()) if (!r.e && T - r.t < 4 && dist2d(r, s) < 9) c += p.hp < 60 ? 25 : 6;
      if (this.goal?.kind === 'sigil' && Math.hypot(this.goal.x - s.x, this.goal.z - s.z) < 1) c *= 0.75;
      if (c < bc) { bc = c; best = s; }
    }
    if (foe && foe.c < bc) return this.setGoal('chase', foe.r.x, foe.r.z);
    if (best) return this.setGoal('sigil', best.x, best.z);
    // 6. Nada libre: hay que robar. Va a donde cree que habrá gente
    if (this.goal?.kind === 'roam' && dist2d(this.goal, b) > 3 && !this.goalFail) return;
    this.goalFail = false;
    const spots = [w.maze.heart, ...w.maze.shrines, ...(gate ? [gate] : [])];
    spots.forEach((s) => { if (dist2d(s, b) < 6) this.visited.set(s.id, T); });
    const s = spots.map((q) => ({ q, c: D(q) + (T - (this.visited.get(q.id) ?? -60) < 35 ? 90 : 0) + R.next() * 30 })).sort((a, c) => a.c - c.c)[0].q;
    this.setGoal('roam', s.x, s.z);
  }
  /** Super Maze: busca la salida como un humano, recordando por dónde ha pasado y qué pasillos ha visto. */
  explore(p, D) {
    const m = this.match, w = this.world, b = this.b, T = this.T, { N } = this.g, seen = this.seenCells, [cx, cy] = this.g.worldToCell(b.x, b.z), exit = m.exit();
    const mark = (x, y) => { seen.add(y * N + x); if (w.maze.room[y * N + x] === 'gate0') this.exitSeen = true; };
    mark(cx, cy);
    for (const [dx, dy] of DIRS) for (let k = 1, x = cx, y = cy; k <= 4; k++) { if (!this.g.inGrid(x + dx, y + dy) || w.edgeClosed(this.g.edgeBetween(x, y, x + dx, y + dy))) break; x += dx; y += dy; mark(x, y); }
    if (this.exitSeen || m.gate >= 0 || p.fx.thread > 0) return this.setGoal('exit', exit.x, exit.z);
    if (p.hp < 55 && !p.items.medkit) { const v = this.vial(D, 25); if (v) return this.setGoal('heal', v.x, v.z); }
    const th = this.threat(3);
    if (th && !th.vis && p.hp > 55 && this.brave > 0.6 && dist2d(th, b) < 16 && T - th.t > 0.15) return this.setGoal('chase', th.x, th.z);
    if (this.goal?.kind === 'roam' && dist2d(this.goal, b) > 2.5 && !this.goalFail && !seen.has(this.g.idx(...this.g.worldToCell(this.goal.x, this.goal.z)))) return;
    this.goalFail = false;
    const f = w.field(b.x, b.z), hx = Math.cos(this.home), hy = Math.sin(this.home); let best = -1, bs = 1e9;
    for (let c = 0; c < N * N; c++) {
      if (seen.has(c) || f[c] < 0) continue;
      const x = c % N, y = (c / N) | 0, out = Math.max(Math.abs(x - this.g.C), Math.abs(y - this.g.C)); // la salida está en el borde
      const s = f[c] * 1.0 - out * (this.skill > 1 ? 0.3 : 0.1) - ((x - cx) * hx + (y - cy) * hy) * 0.15 + (w.maze.room[c]?.startsWith('lair') ? 5 : 0);
      if (s < bs) { bs = s; best = c; }
    }
    if (best < 0) { seen.clear(); return; } // los muros han cambiado y no queda nada nuevo: vuelta a empezar
    const q = this.g.cellToWorld(best % N, (best / N) | 0); this.setGoal('roam', q.x, q.z);
  }
  // ---------- La Vigilia ----------
  /** Levantar a los caídos, no dejarse rodear, comprar, sellar grietas y no separarse del grupo. */
  defend(p, D) {
    const m = this.match, w = this.world, b = this.b, W = m.watch, foes = m.mobs.alive().filter((o) => !o.crack);
    if (p.down > 0) return this.setGoal('hold', b.x, b.z);
    const near = foes.filter((o) => dist2d(o, b) < 7), close = Math.min(99, ...foes.map((o) => dist2d(o, b)));
    const go = (kind, q, r) => { if (dist2d(q, b) < r) p.use = true; this.setGoal(kind, q.x, q.z); };
    const hurt = m.players.filter((o) => o !== p && o.alive && o.down > 0 && !(o.selfUp > 0)).sort((x, y) => D(x) - D(y))[0];
    if (hurt && (near.length < 4 || dist2d(hurt, b) < 2) && !m.players.some((o) => o !== p && o.bot && o.alive && !(o.down > 0) && D(hurt) > w.pathDist(o, hurt))) return go('raise', hurt, 1.7);
    if (close < 4 || near.length > 2) return this.dodge(foes);
    const wish = this.wish(p); // compras, solo con calma
    if (wish && (m.mobs.resting || foes.length < 3)) {
      const front = { x: wish.x + (wish.nx || 0) * 1.1, z: wish.z + (wish.nz || 0) * 1.1 };
      if (dist2d(wish, b) < 1.9) { m.cmd(this.id, { c: 'use' }); this.nextWish = this.T + 1.5; }
      return this.setGoal('buy', front.x, front.z);
    }
    const gap = w.maze.cracks.filter((c) => w.zones.has(c.zone) && W.cracks[c.i] < VIGIL.planks && !m.mobs.list.some((o) => o.on && o.crack === c)).map((c) => ({ c, d: D(c.in) })).sort((x, y) => x.d - y.d)[0];
    if (gap && gap.d < 16) return go('fix', gap.c.in, 1.2);
    const boss = m.players.find((o) => !o.bot && o.alive), home = boss || w.maze.graves[0]; // acompaña al humano; sin él, guarda el Umbral
    if (this.goal?.kind === 'hold' && dist2d(this.goal, home) < 9 && dist2d(this.goal, b) > 1.5 && this.T < (this.holdAt || 0)) return;
    this.holdAt = this.T + 4; const f = w.field(home.x, home.z), o = [];
    for (let c = 0; c < f.length; c++) if (f[c] >= 0 && f[c] <= 2) o.push(this.g.cellToWorld(...this.g.cellOf(c)));
    const q = this.rng.pick(o); this.setGoal('hold', q.x, q.z);
  }
  /** Hacia la celda más despejada que se alcance antes que ellos. */
  dodge(foes) {
    const w = this.world, b = this.b, f = w.field(b.x, b.z); let best = null, bs = -1e9;
    for (let c = 0; c < f.length; c++) {
      if (f[c] < 1 || f[c] > 6) continue;
      const q = this.g.cellToWorld(...this.g.cellOf(c)), step = w.path(b, q, 1)[0], u = this.unit(step); let s = -f[c] * 0.3;
      for (const o of foes) { const d = dist2d(o, b); if (d < 14) s -= 9 / (1 + dist2d(o, q)); if (d < 7) s -= Math.max(0, (o.x - b.x) * u.x + (o.z - b.z) * u.z) / d * (8 - d) * 0.6; }
      if (this.goal?.kind === 'dodge' && dist2d(this.goal, q) < 1) s += 0.8;
      if (s > bs) { bs = s; best = q; }
    }
    if (best) this.setGoal('dodge', best.x, best.z);
  }
  /** Lo próximo que compraría. Los sellos y la Llama los decide el humano, si lo hay. */
  wish(p) {
    if (this.T < (this.nextWish || 0)) return null;
    const m = this.match, w = this.world, Z = w.maze, W = m.watch, open = (s) => w.zones.has(s.zone), alone = !m.players.some((o) => !o.bot);
    const st = (kind, item) => Z.stations.filter((s) => s.kind === kind && open(s) && (!item || s.item === item)).sort((x, y) => w.pathDist(this.b, x) - w.pathDist(this.b, y))[0];
    for (const k of ['reaper', 'wasp', 'thunder']) { const s = st('wall', k); if (s && p.money >= VIGIL.walls[k] && (!p.primary || (k === 'reaper' && p.primary !== 'keraunos' && p.primary !== 'reaper' && !p.forged.primary))) return s; }
    if (alone && p.primary) {
      if (!W.flame && st('flame')) return st('flame');
      const i = [0, 3, 5, 1, 4, 6, 2, 7].find((k) => !W.doors[k] && Z.doors[k].zones.some((z) => w.zones.has(z)));
      if (i !== undefined && !W.flame && p.money >= Z.doors[i].price) { const d = Z.doors[i], e = Z.g.edgeInfo(d.e), a = Z.g.cellToWorld(e.x, e.y), c = Z.g.cellToWorld(e.dir ? e.x - 1 : e.x, e.dir ? e.y : e.y - 1), q = w.allowed(a.x, a.z) ? a : c; return { x: d.x + (q.x - d.x) * 0.45, z: d.z + (q.z - d.z) * 0.45 }; }
    }
    if (W.flame) for (const k of ['seed', 'lion', 'bronze', 'aegis']) { const s = st('altar', k); if (s && !p.perks.includes(k) && p.money >= PERKS[k].price) return s; }
    if (W.flame && p.primary && !p.forged.primary && p.weapon === p.primary && p.money >= VIGIL.forge.price) return st('forge') || null;
    return null;
  }
  /** ¿Pisar ahí ahora duele? Espera a que bajen los pinchos y salta las sierras. */
  hazard(out) {
    const b = this.b, t = this.T, v = Math.max(3, Math.hypot(b.vx, b.vz));
    for (const h of this.world.maze.hazards) {
      const dx = h.x - b.x, dz = h.z - b.z, d = Math.hypot(dx, dz);
      if (d > 5.5) continue;
      if (h.kind === 'saw') { const s = hazardAt(h, t + 0.2), sx = s.x - b.x, sz = s.z - b.z, L = Math.hypot(sx, sz); if (L < 3 && (sx * out.x + sz * out.z) > 0 && b.onGround && this.sawJump(h)) out.jump = true; continue; }
      if (Math.max(Math.abs(dx), Math.abs(dz)) < 1.8 || (dx * out.x + dz * out.z) / d < 0.5) continue; // ya dentro: salir cuanto antes
      if (this.careless(h)) continue;
      const near = Math.max(Math.abs(dx), Math.abs(dz)) - 1.75, a = hazardAt(h, t + near / v), z = hazardAt(h, t + (near + 3.8) / v);
      if (near < 1.2 && (a.on || z.on || hazardAt(h, t).on)) { out.x = out.z = 0; out.jump = false; out.wait = true; }
    }
  }
  careless(h) { this.fool ??= new Map(); if (!this.fool.has(h.id) || this.T - this.fool.get(h.id).t > 6) this.fool.set(h.id, { t: this.T, v: this.rng.chance(1 - this.k.wit) }); return this.fool.get(h.id).v; }
  sawJump(h) { return !this.careless(h); }

  guard(p, atGate, D) {
    const s = this.gateSpots(this.match.gate).all;
    if (!this.holdAt || this.T > this.holdAt) { this.holdAt = this.T + 1.8 + this.rng.next() * 2; this.holdI = this.rng.int(s.length); }
    const q = s[this.holdI % s.length];
    this.setGoal('guard', q.x, q.z);
  }
  vial(D, max) {
    let best = null, bd = max;
    for (const k of this.match.pickups) if (k.in <= 0) { const d = D(k); if (d < bd) { bd = d; best = k; } }
    return best;
  }

  /** Celda cercana fuera de la vista de `from`. */
  cover(from) {
    const w = this.world, b = this.b, f = w.field(b.x, b.z), [cx, cy] = this.g.worldToCell(b.x, b.z);
    let best = null, bs = 1e9;
    for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) {
      if (!this.g.inGrid(x, y)) continue;
      const d = f[this.g.idx(x, y)];
      if (d < 0 || d > 4) continue;
      const q = this.g.cellToWorld(x, y), s = d * 5 - Math.min(20, dist2d(q, from)) * 0.8 + (dist2d(q, from) < dist2d(b, from) - 2 ? 12 : 0);
      if (s >= bs) continue;
      if (w.los({ x: from.x, y: EYE, z: from.z }, { x: q.x, y: 1.3, z: q.z })) continue;
      bs = s; best = q;
    }
    return best;
  }

  // ================= movimiento =================
  clear(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < 0.05) return true;
    const ux = dx / L, uz = dz / L;
    for (const s of [-0.36, 0.36]) if (this.world.raycast({ x: ax - uz * s, y: 0.5, z: az + ux * s }, { x: ux, y: 0, z: uz }, L).t < L - 0.02) return false;
    return true;
  }
  /** Siguiente punto en línea recta hacia `d` (recorta esquinas y rodea obstáculos). */
  plot(d) {
    const b = this.b, w = this.world;
    this.block = null;
    if (Math.hypot(d.x - b.x, d.z - b.z) < 22 && this.clear(b.x, b.z, d.x, d.z)) return { x: d.x, z: d.z };
    const path = w.path(b, d, 6);
    let best = null;
    for (let i = 0; i < Math.min(5, path.length); i++) { if (this.clear(b.x, b.z, path[i].x, path[i].z)) best = path[i]; else if (best) break; }
    if (best) return best;
    // Un obstáculo corta el paso: rodearlo por la esquina que menos desvía
    const q = path[0], L = Math.hypot(q.x - b.x, q.z - b.z) || 1, u = { x: (q.x - b.x) / L, y: 0, z: (q.z - b.z) / L };
    let hit = null;
    for (const s of [0, -0.36, 0.36]) { const r = w.raycast({ x: b.x - u.z * s, y: 0.5, z: b.z + u.x * s }, u, L + 0.5); if (r.box && (!hit || r.t < hit.t)) hit = r; }
    const box = hit?.box;
    if (!box) return q;
    let bs = 1e9;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const c = { x: box.x + sx * (box.w / 2 + 0.6), z: box.z + sz * (box.d / 2 + 0.6) };
      const s = Math.hypot(c.x - b.x, c.z - b.z) + Math.hypot(c.x - q.x, c.z - q.z);
      if (s < bs && Math.hypot(c.x - b.x, c.z - b.z) > 0.25 && this.clear(b.x, b.z, c.x, c.z)) { bs = s; best = c; }
    }
    if (box.id) { this.block = box; if (!best || !this.clear(best.x, best.z, q.x, q.z)) return q; }
    return best || q;
  }

  steer(p, t, dt) {
    const T = this.T, b = this.b, g = this.goal, out = { x: 0, z: 0, jump: false, walk: false };
    if (T < this.unstick) { out.x = this.ux; out.z = this.uz; out.jump = this.uj; this.uj = false; return out; }
    if (this.pending) return out; // quieto un instante mientras encara el muro
    const fight = t && T >= t.reactAt - this.k.react * 0.5;
    const d = t ? dist2d(t, b) : 99;

    // ¿Retirarse? Poca vida o recargando a la vista del rival
    if (t && T > this.nextCover && g?.kind !== 'extract' && p.fx.ghost <= 0) {
      const need = p.hp < 38 && (this.carry > 0 || this.brave < 0.75) && !(t.o.marked);
      if (need || (this.gun.reloading > 0.7 && d > 5 && this.skill > 0)) {
        this.nextCover = T + 1.6;
        const c = this.cover(t);
        if (c) { this.flee = c; this.fleeUntil = T + (need ? 2.6 : Math.min(1.8, this.gun.reloading)); this.nextPath = 0; }
      }
    }
    let dest = g;
    if (T < this.fleeUntil && this.flee) { dest = this.flee; if (dist2d(dest, b) < 0.6 && !t) return out; }
    else if (this.gas && g?.kind !== 'extract' && g?.kind !== 'chase') {
      const e = this.match.ents.find((e) => e.kind === 'miasma');
      if (e) { if (!this.gasOut || T > this.gasT) { this.gasT = T + 2; this.gasOut = this.randomCell(4); } dest = this.gasOut; }
    } else if (fight && p.fx.ghost <= 0 && !(this.match.vigil && g?.kind !== 'hold') && !(g?.kind === 'extract' || (g?.kind === 'exit' && (this.match.gate >= 0 || p.fx.thread > 0 || g.near)) || (t.e?.type === 'boss' && (p.hp < 60 || !p.primary)) || (g?.kind === 'sigil' && Math.hypot(g.x - b.x, g.z - b.z) < 7) || g?.kind === 'heal' && p.hp < 40)) return this.duel(p, t, d, out);
    if (this.via) { if (Math.hypot(this.via.x - b.x, this.via.z - b.z) < 1.5) { this.via = null; this.nextPath = 0; } else dest = this.via; }
    if (!dest) return out;

    if (T >= this.nextPath || !this.wp || dist2d(this.wp, b) < 0.4 || this.pathShift !== this.world.shift) {
      this.nextPath = T + 0.15; this.pathShift = this.world.shift;
      this.wp = p.fx.ghost > 0 ? dest : this.plot(dest);
    }
    const dx = this.wp.x - b.x, dz = this.wp.z - b.z, L = Math.hypot(dx, dz);
    const left = Math.hypot(dest.x - b.x, dest.z - b.z);
    if (left > 0.35 && L > 0.05) { const s = left < 1 && dest === g && g.kind !== 'sigil' ? 0.5 : 1; out.x = dx / L * s; out.z = dz / L * s; }
    if (g?.kind === 'guard' && this.world.roomAt(b.x, b.z)?.startsWith('gate') && !t) out.walk = true; // vigilar en silencio
    // Mientras escapa bajo fuego, zigzaguea
    if (fight && L > 3) { this.flip(); out.x += -dz / L * 0.45 * this.strafe; out.z += dx / L * 0.45 * this.strafe; }
    else if (fight && left < 1) { this.flip(); const u = this.unit(t); out.x = -u.z * this.strafe * 0.7; out.z = u.x * this.strafe * 0.7; }
    if (this.trapSeen && !t) { // esquivar un cepo visto
      const e = this.trapSeen, ex = e.x - b.x, ez = e.z - b.z, l = Math.hypot(ex, ez);
      if (l < 2.4 && l > 0.01 && (ex * out.x + ez * out.z) / l > 0.3) { const side = Math.sign(ex * out.z - ez * out.x) || 1; out.x = out.x * 0.4 + ez / l * side * -0.9; out.z = out.z * 0.4 - ex / l * side * -0.9; }
    }
    return out;
  }
  unit(t) { const dx = t.x - this.b.x, dz = t.z - this.b.z, L = Math.hypot(dx, dz) || 1; return { x: dx / L, z: dz / L }; }
  flip() { if (this.T > this.nextStrafe) { this.nextStrafe = this.T + 0.28 + this.rng.next() * (this.skill ? 0.6 : 1.3); this.strafe *= this.rng.chance(0.8) ? -1 : 1; } }

  duel(p, t, d, out) {
    this.flip();
    const u = this.unit(t), id = this.gun.id;
    let want = RANGE[id];
    if (!t.e && (t.o.marked || p.contested)) want = Math.min(want, 5);
    if (this.gun.ammo === 0 || this.gun.reloading > 0) want = Math.max(want, 14);
    const fwd = clamp((d - want) / 4, -0.8, 1);
    // Con la Aguja se para para disparar
    const still = id === 'needle' && this.gun.cd < 0.35 && this.gun.ammo > 0 ? 0.15 : 1;
    const side = this.skill === 0 ? 0.55 : 0.95;
    out.x = u.x * fwd * still - u.z * this.strafe * side * still;
    out.z = u.z * fwd * still + u.x * this.strafe * side * still;
    // Avanzar solo si hay suelo: ante una caja, ir por la ruta
    if (fwd > 0.3 && d > 4 && !this.clear(this.b.x, this.b.z, this.b.x + u.x * 1.6, this.b.z + u.z * 1.6)) {
      if (this.T >= this.nextPath || !this.wp) { this.nextPath = this.T + 0.15; this.wp = this.plot(t); }
      const l = dist2d(this.wp, this.b) || 1; out.x = (this.wp.x - this.b.x) / l; out.z = (this.wp.z - this.b.z) / l;
    }
    return out;
  }

  checkStuck(p, move) {
    const T = this.T, b = this.b, s = this.stuckAt;
    if (move.wait) { s.t = this.farAt.t = T; return; }
    const wants = Math.hypot(move.x, move.z) > 0.4 && p.fx.root <= 0 && !this.block;
    if (!wants || Math.hypot(b.x - s.x, b.z - s.z) > 0.7) { s.x = b.x; s.z = b.z; s.t = T; if (wants) this.stuckN = 0; }
    else if (T - s.t > 0.75) {
      s.t = T; this.stuckN++;
      const a = this.rng.next() * Math.PI * 2;
      this.ux = Math.cos(a); this.uz = Math.sin(a); this.uj = true; this.unstick = T + 0.3 + this.rng.next() * 0.3; this.nextPath = 0;
      this.goalFail = true;
      if (this.stuckN > 2) { this.wander = this.randomCell(3); this.wanderUntil = T + 2.5; this.stuckN = 0; this.nextGoal = 0; }
    }
    // Red de seguridad: demasiado tiempo en el mismo sitio sin motivo
    const f = this.farAt;
    if (Math.hypot(b.x - f.x, b.z - f.z) > 2.5) { f.x = b.x; f.z = b.z; f.t = T; }
    else if (T - f.t > 5.5 && this.goal?.kind !== 'extract' && !p.use && !(p.down > 0)) { f.t = T; this.wander = this.randomCell(3); this.wanderUntil = T + 2.5; this.nextGoal = 0; this.fleeUntil = 0; }
  }

  // ================= puntería y disparo =================
  aim(p, t, dt) {
    const b = this.b, k = this.k, T = this.T, R = this.rng;
    let yaw, pitch = 0;
    const settled = t && T > t.reactAt;
    // El error es un paseo aleatorio que se encoge al afinar y crece si el blanco cruza rápido
    const cross = t && !t.e ? Math.hypot(t.o.vx - b.vx, t.o.vz - b.vz) / Math.max(6, dist2d(t, b)) : 0;
    const sig = k.err * (0.55 + cross * 1.1) * (this.ads > 0.2 ? 0.75 : 1) * (settled ? Math.max(0.6, 1.25 - (T - t.reactAt) * 0.5) : 1.4);
    const a = Math.exp(-dt / 0.28), n = Math.sqrt(1 - a * a) * sig;
    const g1 = R.next() + R.next() + R.next() - 1.5, g2 = R.next() + R.next() + R.next() - 1.5; // ~normal, σ 0,5
    this.errY = this.errY * a + g1 * 2 * n; this.errP = this.errP * a + g2 * 1.2 * n;

    if (this.pending) yaw = this.pending.yaw;
    else if (t) {
      const tx = t.e ? t.e.x : t.o.x, tz = t.e ? t.e.z : t.o.z, ty = t.e ? 0 : t.o.y;
      const f = 1 - Math.exp(-dt / k.lag);
      this.aimX += (tx - this.aimX) * f; this.aimZ += (tz - this.aimZ) * f;
      const lead = t.e ? 0 : k.lag * 0.7, ax = this.aimX + (t.o?.vx || 0) * lead - b.x, az = this.aimZ + (t.o?.vz || 0) * lead - b.z;
      yaw = yawTo(ax, az) + this.errY;
      const lowK = t.o?.low && !t.e ? MOVE.lowH / MOVE.height : 1;
      pitch = Math.atan2(ty + (t.e?.kind === 'mob' ? t.e.h * 0.55 : (this.aimHead ? 1.56 : 1.12) * lowK) - b.y - this.eye, Math.hypot(ax, az)) + this.errP;
    } else {
      const th = this.threat(2.5);
      if (this.look && T < this.look.until) yaw = yawTo(this.look.x - b.x, this.look.z - b.z);
      else if (this.shootEnt) { const e = this.shootEnt; yaw = yawTo(e.x - b.x, e.z - b.z) + this.errY * 0.5; pitch = Math.atan2((e.kind === 'trap' ? 0.2 : 1.3) - EYE - b.y, dist2d(e, b)); }
      else if (th && dist2d(th, b) < 20 && (th.sure || dist2d(th, b) < 10)) {
        // Preapuntar: si no lo ve directo, a la esquina por la que aparecerá
        const q = this.world.path(b, th, 3).pop() || th;
        yaw = yawTo((q.x + th.x) / 2 - b.x, (q.z + th.z) / 2 - b.z);
      } else if (this.wp && dist2d(this.wp, b) > 0.6) yaw = yawTo(this.wp.x - b.x, this.wp.z - b.z) + Math.sin(T * 1.3 + this.phase0 * 60) * 0.18;
      else if (this.goal?.kind === 'guard' || this.goal?.kind === 'extract') {
        const ds = this.gateSpots(this.match.gate).doors; if (ds.length) { const q = ds[Math.floor(T / 1.4 + this.phase0 * 30) % ds.length]; yaw = yawTo(q.x - b.x, q.z - b.z); }
      }
      if (yaw === undefined) yaw = b.yaw + dt * 1.5;
    }
    const slow = this.ads > 0.2 && this.gun.w.zoom > 2 ? 0.6 : 1;
    const step = (diff) => clamp(diff * Math.min(1, k.gain * dt), -k.turn * slow * dt, k.turn * slow * dt);
    b.yaw = wrapAngle(b.yaw + step(wrapAngle(yaw - b.yaw)));
    b.pitch = clamp(b.pitch + step(pitch - b.pitch), -1.4, 1.4);
  }

  handleGun(p, t, dt) {
    const g = this.gun, b = this.b, T = this.T, W = g.w;
    const d = t ? dist2d(t, b) : 99;
    this.shootEnt = null;
    if (p.fx.ghost > 0) { this.ads = 0; return; }
    if (this.trapSeen && !t && !this.trapSeen.dead) this.shootEnt = this.trapSeen;
    else if (!t && this.block && !this.block.dead && dist2d(this.block, b) < 14) this.shootEnt = this.block;

    // Mirilla
    const wantAds = t && T > t.reactAt - 0.15 && g.reloading <= 0 && (W.scope ? d > 5 : d > (g.id === 'thunder' ? 99 : g.id === 'wasp' ? 12 : 8)) && this.goal?.kind !== 'extract';
    this.ads = wantAds ? this.ads + dt : 0;

    // Recarga y cambio de arma
    const calm = !t && T - this.hurtAt > 1.2 && !(this.threat(1.2));
    if (g.ammo === 0 && g.reloading <= 0) {
      if (t && g.id !== 'pulse' && d < 16 && (g.mags.pulse ?? 12) > 0) g.set('pulse', 0.35); else g.reload();
    } else if (calm) {
      if (p.primary && g.id !== p.primary && !(p.down > 0)) g.set(p.primary, 0.35);
      else if (g.ammo < W.mag * 0.6 && !this.shootEnt) g.reload();
    } else if (t && g.id === 'needle' && d < 6 && g.ammo > 0 && g.cd > 0.3 && this.skill > 0) g.set('pulse', 0.35);

    // Trueno: de lejos no sirve; se saca la pistola hasta estar cerca
    if (t && p.primary === 'thunder' && this.skill > 0) {
      if (g.id === 'thunder' && d > 11.5 && (g.mags.pulse ?? 12) > 0) g.set('pulse', 0.35);
      else if (g.id === 'pulse' && d < 8 && (g.mags.thunder ?? 1) > 0) g.set('thunder', 0.35);
    }

    // Curarse
    if (p.hp < 58 && p.items.medkit > 0 && p.heal <= 0 && !t && T - this.hurtAt > 0.6) this.match.cmd(this.id, { c: 'medkit' });

    // Cuerpo a cuerpo
    if (t && T > t.reactAt && d < MELEE.range - 0.2 && T - p.lastMelee > MELEE.cd && (g.reloading > 0 || g.ammo === 0 || g.cd > 0.35) && Math.abs(wrapAngle(yawTo(t.x - b.x, t.z - b.z) - b.yaw)) < 0.6) {
      p.yaw = b.yaw; this.match.cmd(this.id, { c: 'melee' });
    }
    if (t && !t.e) this.maybeNade(p, t, d); else if (!t) this.maybeNade(p, this.threat(2.2), 0);

    if (!g.canFire() || T < this.nextShot || T < this.quietUntil) return;
    if (t) {
      if (T < t.reactAt) return;
      const o = t.e || t.o, dd = Math.max(0.5, dist2d(o, b));
      const offY = Math.abs(wrapAngle(yawTo(o.x - b.x, o.z - b.z) - b.yaw)), offP = Math.abs(Math.atan2((t.e ? 0 : t.o.y) + (t.e?.kind === 'mob' ? t.e.h * 0.55 : t.o?.low && !t.e ? 0.75 : 1.1) - b.y - this.eye, dd) - b.pitch);
      const sharp = W.scope ? 0.9 : 1.7;
      if (offY > Math.max(0.42 / dd * sharp, 0.012) || offP > 0.85 / dd * 1.3) return;
      if (g.id === 'thunder' && dd > 13) return;
      if (W.scope && dd > 5 && (this.ads < 0.28 || Math.hypot(b.vx, b.vz) > 3.7)) return;
      if (W.auto && dd > 14 && g.bloom > 1.3 && this.skill > 0) { this.nextShot = T + 0.22 + this.rng.next() * 0.12; return; } // ráfagas
      if (!t.e && t.o.fx.protect > 0 && this.skill > 0) return; // escudo de reaparición: se ve
    } else {
      const e = this.shootEnt;
      if (!e || T - this.hurtAt < 0.5 || Math.abs(wrapAngle(yawTo(e.x - b.x, e.z - b.z) - b.yaw)) > 0.08) return;
      if (e.kind === 'trap' && Math.abs(Math.atan2(0.2 - EYE - b.y, dist2d(e, b)) - b.pitch) > 0.06) return;
    }
    this.shoot(p);
  }

  shoot(p) {
    const m = this.match, g = this.gun, b = this.b, targets = [];
    for (const o of m.players) if (o.alive && o.team !== p.team && o.fx.ghost <= 0) targets.push(o);
    for (const e of m.ents) if (!e.dead && (e.kind === 'decoy' || e.kind === 'trap') && m.byId.get(e.owner).team !== p.team) targets.push(e.kind === 'trap' ? { id: e.id, x: e.x, y: 0, z: e.z, r: 0.55, h: 0.4 } : { id: e.id, x: e.x, y: 0, z: e.z });
    b.lock = MOVE.sprintLock;
    if (m.mobs) for (const o of m.mobs.list) if (o.on) targets.push(o);
    const ads = this.ads > 0.15, o = { x: b.x, y: b.y + this.eye, z: b.z };
    const dirs = g.fire(b.yaw, b.pitch, g.spread(ads, Math.hypot(b.vx, b.vz), b.onGround, b.low), this.rng.next);
    const res = resolveShot(this.world, o, dirs, targets);
    m.cmd(this.id, {
      c: 'fire', w: g.id, o: [r2(o.x), r2(o.y), r2(o.z)],
      ends: res.ends.map((e) => [r2(e.x), r2(e.y), r2(e.z), e.nx, e.ny, e.nz, e.k]), hits: res.hits,
    });
    b.pitch += g.w.recoil * this.k.recoil; b.yaw += (this.rng.next() - 0.5) * g.w.recoil * this.k.recoil;
    this.nextShot = this.T + (g.w.auto ? 0 : 60 / g.w.rpm * (this.k.click * (0.95 + this.rng.next() * 0.25) - 1));
  }

  maybeNade(p, r, d) {
    if (!r || p.items.nade <= 0 || this.T < this.nextNade) return;
    this.nextNade = this.T + 0.4;
    const b = this.b; d = dist2d(r, b);
    if (d < 6.5 || d > 15 || !this.rng.chance(0.3 * this.k.wit)) return;
    if (!r.vis && !this.world.los({ x: b.x, y: 2, z: b.z }, { x: r.x, y: 1.5, z: r.z })) return;
    if (this.match.players.some((o) => o !== p && o.team === p.team && o.alive && dist2d(o, r) < NADE.radius)) return;
    const pitch = Math.asin(Math.min(1, (d - 1.5) / (NADE.speed ** 2 / 20))) / 2 - 0.18;
    this.match.cmd(this.id, { c: 'nade', yaw: r2(yawTo(r.x + (r.vx || 0) * 0.5 - b.x, r.z + (r.vz || 0) * 0.5 - b.z)), pitch: r2(pitch) });
    this.nextNade = this.T + 4;
  }

  // ================= habilidades =================
  abilities(p) {
    const m = this.match, T = this.T;
    if (p.fx.ghost > 0) return;
    if (this.pending) { // Umbral: ha encarado el muro y cruza
      if (Math.abs(wrapAngle(this.pending.yaw - this.b.yaw)) < 0.12 || T > this.pending.until) { const y = this.pending.yaw; this.pending = null; this.b.yaw = y; m.cmd(this.id, { c: 'q', yaw: y }); }
      return;
    }
    const near = this.threat(2), dn = near ? dist2d(near, this.b) : 99, t = this.tgt;
    const c = {
      t, near, dn, dt: t ? dist2d(t, this.b) : 99, hurt: T - this.hurtAt < 0.6, g: this.goal,
      dg: this.goal ? this.world.pathDist(this.b, this.goal) : 0,
      foeMarked: m.players.some((o) => o.team !== p.team && o.alive && o.marked),
      inGate: !m.maze && !m.vigil && m.gate >= 0 && this.world.roomAt(this.b.x, this.b.z) === this.world.maze.gates[m.gate].id,
      real: t && !t.e,
    };
    const q = p.cd <= 0 && p.fx.root <= 0, x = p.ult >= CHARS[p.char].ult.cost;
    if (m.vigil) { // rodeado: la definitiva, si sirve contra ellos
      const n = m.mobs.alive().filter((o) => dist2d(o, this.b) < 8).length;
      if (x && n > 3 && ['kite', 'mora', 'nox'].includes(p.char)) this.x();
      else if (q && p.char === 'mora' && t && dist2d(t, this.b) < 8) this.q(this.yawToT(t)); else if (q && p.char === 'nox' && n > 2) this.q(this.b.yaw); else if (q && p.char === 'kite' && n > 3) this.wantDash = true;
      return;
    }
    if (!q && !x) return;
    // Los menos hábiles dejan pasar ocasiones
    if (!this.rng.chance(this.k.wit * 0.6)) return;
    this[p.char]?.(p, q, x, c);
  }
  q(yaw) { this.match.cmd(this.id, { c: 'q', yaw: r2(yaw) }); }
  x() { this.match.cmd(this.id, { c: 'x' }); }
  yawToT(r) { return yawTo(r.x - this.b.x, r.z - this.b.z); }

  vesper(p, q, x, c) {
    const w = this.world, b = this.b, K = CHARS.vesper.q;
    if (x && c.g && !c.real) {
      const flat = Math.hypot(c.g.x - b.x, c.g.z - b.z);
      if (flat > 12 && flat < 34 && c.dg - flat > (p.marked ? 8 : 22) && (p.marked || c.foeMarked || c.g.kind === 'exit' || (this.carry > 0 && c.g.kind === 'sigil'))) return this.x();
    }
    if (x && p.marked && p.hp < 50 && c.real && !c.inGate) return this.x();
    if (!q) return;
    const [cx, cy] = this.g.worldToCell(b.x, b.z);
    if (c.real && p.hp < 45 && c.hurt && !c.inGate) { // huir por el muro
      for (const [dx, dy] of DIRS) {
        const yaw = yawTo(dx, dy), to = w.phaseTarget(b, yaw, K.reach, K.depth);
        if (to && !w.los({ x: c.t.x, y: EYE, z: c.t.z }, { x: to.x, y: 1.3, z: to.z })) { this.fleeUntil = 0; return this.q(yaw); }
      }
      return;
    }
    if (!c.g || c.t || c.dg < 18) return;
    const f = w.field(c.g.x, c.g.z), here = f[this.g.idx(cx, cy)];
    let best = null, bg = 2;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (!this.g.inGrid(nx, ny) || !w.edgeClosed(this.g.edgeBetween(cx, cy, nx, ny))) continue;
      const gain = here - f[this.g.idx(nx, ny)] - 1;
      if (gain > bg && w.phaseTarget(b, yawTo(dx, dy), K.reach, K.depth)) { bg = gain; best = yawTo(dx, dy); }
    }
    if (best !== null) this.pending = { yaw: best, until: this.T + 0.5 };
  }

  brann(p, q, x, c) {
    if (x && ((c.real && p.armor < 15 && c.dt < 25 && c.hurt) || (c.foeMarked && p.armor < 30) || (p.marked && c.near && c.dn < 25))) { this.x(); return; }
    if (!q) return;
    if (c.inGate && p.marked && c.near && c.dn < 18 && !p.contested) return this.q(this.yawToT(c.near));
    if (!c.real || c.dt < 4.5) return;
    if (p.hp < 50 && c.hurt) { this.q(this.yawToT(c.t)); return; }
    if ((this.gun.reloading > 0.8 || p.marked) && c.dt > 5) this.q(this.yawToT(c.t));
  }

  iria(p, q, x, c) {
    if (x && !c.t && (p.marked || c.foeMarked || c.g?.kind === 'roam' || (this.carry > 0 && c.dn < 25))) return this.x();
    if (!q || c.t) return;
    const path = this.goal ? this.world.path(this.b, this.goal, 4) : [], here = this.world.roomAt(this.b.x, this.b.z);
    const entering = path.some((s) => { const r = this.world.roomAt(s.x, s.z); return r && r !== here && !r.startsWith('vault'); });
    if ((entering && c.dg < 22 && this.T - this.farAt.t < 3) || c.inGate || (c.near && !c.near.live) || c.g?.kind === 'roam') this.q(this.b.yaw);
  }

  kite(p, q, x, c) {
    if (x && ((p.marked && c.dg > 15) || (c.real && c.dt < 18 && p.hp > 45) || (c.foeMarked && c.dg > 20))) this.x();
    if (!q || !this.wp || !this.input) return;
    if (c.real && c.hurt && (p.hp < 60 || this.gun.id === 'thunder')) { this.wantDash = true; return; }
    if (c.t) { if (this.gun.id === 'thunder' && c.dt > 7 && c.dt < 14) this.wantDash = true; return; }
    const d = CHARS.kite.q.dist, L = dist2d(this.wp, this.b);
    if (L > d * 0.9 && c.dg > 14) this.wantDash = true; // tramo recto: ganar tiempo
  }

  mora(p, q, x, c) {
    if (x) {
      const M = this.match.players.find((o) => o.alive && o.team !== p.team && o.marked);
      if ((c.real && c.dt < 7) || (c.inGate && p.marked && c.dn < 14) || (M && this.world.pathDist(this.b, M) < 9 && dist2d(M, this.b) < 7.5)) { this.x(); return; }
    }
    if (!q) return;
    const traps = this.match.ents.filter((e) => e.kind === 'trap' && e.owner === p.id && !e.dead);
    if (traps.some((e) => dist2d(e, this.b) < 4)) return;
    if (c.inGate) { // cerrar la entrada más cercana de la salida
      const ds = this.gateSpots(this.match.gate).doors; if (!ds.length) return;
      const D = [...ds].sort((a, b) => dist2d(a, this.b) - dist2d(b, this.b))[0];
      if (dist2d(D, this.b) < 8) this.q(this.yawToT(D));
      return;
    }
    if (c.real && c.dt < 11 && (this.T < this.fleeUntil || c.dt < 6 || p.hp < 55)) return this.q(this.yawToT(c.t));
    if (this.T - this.tookAt < 0.8) return this.q(this.b.yaw);
    // En cuellos de botella: la entrada de una sala, cuando sobra un cepo
    const [cx, cy] = this.g.worldToCell(this.b.x, this.b.z), r = this.world.maze.room;
    if (!c.t && traps.length < CHARS.mora.q.max && !r[this.g.idx(cx, cy)] && DIRS.some(([dx, dy]) => this.g.inGrid(cx + dx, cy + dy) && /^(shrine|heart|gate)/.test(r[this.g.idx(cx + dx, cy + dy)] || '') && !this.world.edgeClosed(this.g.edgeBetween(cx, cy, cx + dx, cy + dy)))) this.q(this.b.yaw + Math.PI);
  }

  nox(p, q, x, c) {
    if (x && ((c.real && (c.hurt || c.dt > 9) && c.dt < 24) || (c.foeMarked && c.dn < 20) || (this.carry >= 2 && c.dn < 20))) { this.x(); this.quietUntil = this.T + 1.3; return; }
    if (!q || p.fx.invis > 0) return;
    if (c.real && c.hurt) { this.q(this.yawToT(c.t)); this.quietUntil = this.T + (p.hp < 45 ? 1.5 : 0.55); this.strafe *= -1; this.nextStrafe = this.T + 0.7; return; }
    if (!c.t && c.near && c.dn < 16 && c.dn > 6 && c.near.sure) { this.q(this.yawToT(c.near)); this.quietUntil = this.T + 0.4; return; }
    if (c.inGate && p.marked && c.near) this.q(this.yawToT(c.near));
  }
}
