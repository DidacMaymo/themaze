// Reglas de la partida. SOLO corre en el host (o en simulaciones). Entra: estados + comandos. Sale: snapshot + eventos.
import { RULES, WEAPONS, ITEMS, CHARS, MELEE, NADE, MOVE, CELL, MAZE, VIGIL, PERKS, MOBS } from './config.js';
import { DIRS } from './maze.js';
import { makeMaze, hazardAt, hazardHits } from './supermaze.js';
import { Mobs } from './mobs.js';
import { Horde } from './horde.js';
import { Watch } from './watch.js';
import { World, dirFrom, dist2d, yawTo } from './world.js';
import { falloff } from './gun.js';
import { makeRng } from './rng.js';

const r2 = (v) => Math.round(v * 100) / 100;
const FX = ['invis', 'ghost', 'over', 'root', 'protect', 'omni', 'blind', 'thread'];
export const inMiasma = (world, e, p) => dist2d(e, p) < e.r && world.pathDist(p, e) <= e.r + CELL;

export class Match {
  /** game: 'classic' (sigilos) 'maze' (Super Maze) o 'vigil' (La Vigilia, siempre cooperativo). mode: 'ffa' o 'teams'. */
  constructor({ seed = 1, mode = 'ffa', game = 'classic', players, rules = {}, wins }) {
    this.game = game; this.maze = game === 'maze'; this.vigil = game === 'vigil'; if (this.vigil) mode = 'ffa';
    this.R = { ...RULES, ...(this.maze ? MAZE.rules : this.vigil ? VIGIL.rules : {}), ...rules };
    if (wins) this.R.winsToMatch = wins;
    this.seed = seed; this.mode = mode;
    this.rng = makeRng(seed ^ 0x5bd1e995);
    this.events = []; this.now = 0; this.eid = 1; this.round = 0;
    this.players = players.map((p, i) => ({
      id: p.id, name: p.name, char: p.char, bot: !!p.bot, skill: p.skill ?? 1, corner: i,
      team: this.vigil ? 0 : mode === 'teams' ? (p.team ?? (i < 2 ? 0 : 1)) : i,
      x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, ads: false, walk: false, low: false, slide: false, reloading: false,
      hp: 100, armor: 0, alive: true, respawnIn: 0, primary: null, weapon: 'pulse',
      money: this.R.startMoney, items: { medkit: 0, nade: 0, map: false, compass: false },
      ult: 0, cd: 0, fx: Object.fromEntries(FX.map((k) => [k, 0])), rev: [0, 0, 0, 0],
      wins: 0, loss: 0, extract: 0, contested: false, heal: 0, lastShot: -9, lastMelee: -9, spawnSeq: 0,
      stats: { k: 0, d: 0, dmg: 0, sig: 0, esc: 0, mob: 0 }, hazT: 0,
    }));
    this.byId = new Map(this.players.map((p) => [p.id, p]));
    // En equipos, los compañeros ocupan esquinas contiguas (simétrico para ambos equipos)
    if (mode === 'teams') [...this.players].sort((a, b) => a.team - b.team).forEach((p, i) => { p.corner = i; });
    this.startRound();
  }

  emit(t, o = {}) { this.events.push({ t, ...o }); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  needBase() { return this.mode === 'teams' ? this.R.needTeams : this.R.need; }
  enemies(a, b) { return a.team !== b.team; }
  carried(p) { return this.sigils.filter((s) => s.by === p.id).length; }
  pool(p) { return this.sigils.reduce((n, s) => n + (s.by && this.byId.get(s.by).team === p.team ? 1 : 0), 0); }
  teamWins(team) { return this.players.find((p) => p.team === team)?.wins ?? 0; }

  // ---------- rondas ----------
  startRound() {
    this.round++;
    this.phase = 'buy'; this.t = 0;
    this.mazeSeed = (Math.imul(this.seed + this.round * 101, 2654435761) >>> 0);
    this.world = new World(makeMaze(this.mazeSeed, this.game));
    this.world.locked = true;
    this.shift = 0; this.shiftIn = this.R.shiftEvery; this.warned = false;
    this.need = this.needBase(); this.gate = -1; this.collapse = 0;
    this.ents = []; this.watch = this.vigil ? new Watch(this) : null; this.mobs = this.maze ? new Mobs(this) : this.vigil ? new Horde(this) : null;
    this.sigils = this.world.maze.sigilHomes.map((h, i) => ({ id: i, x: h.x, z: h.z, home: true, by: null, lock: 0 }));
    this.pickups = this.world.maze.pickups.map((p, i) => ({ id: i, x: p.x, z: p.z, in: 0 }));
    for (const p of this.players) {
      p.primary = null; p.weapon = 'pulse'; p.armor = 0; p.extract = 0; p.marked = false;
      p.items = { medkit: 0, nade: 0, map: false, compass: false };
      this.spawn(p, p.corner);
    }
    this.emit('round', { round: this.round, seed: this.mazeSeed });
  }

  spawn(p, corner) {
    const s = this.world.maze.spawns[corner];
    Object.assign(p, { x: s.x, y: 0, z: s.z, yaw: s.yaw, pitch: 0, vx: 0, vz: 0, low: false, slide: false, walk: false, hp: 100, alive: true, respawnIn: 0, heal: 0, cd: 0, extract: 0, extracting: false });
    for (const k of FX) p.fx[k] = 0;
    p.rev = [0, 0, 0, 0];
    p.fx.protect = this.phase === 'live' ? this.R.protect : 0;
    p.spawnSeq++;
    this.emit('spawn', { id: p.id, x: s.x, z: s.z, yaw: s.yaw, seq: p.spawnSeq });
  }
  respawnCorner(p) {
    if (this.maze) return p.corner; // el Claro es zona segura
    const danger = (c) => Math.min(99, ...this.players.filter((o) => o.alive && this.enemies(o, p)).map((o) => dist2d(o, this.world.maze.spawns[c])));
    if (danger(p.corner) > 13) return p.corner;
    return [0, 1, 2, 3].sort((a, b) => danger(b) - danger(a))[0];
  }

  endRound(winner, reason) {
    this.phase = 'roundEnd'; this.t = 0;
    const team = winner ? winner.team : -1;
    for (const p of this.players) {
      if (p.team === team) { p.wins++; p.loss = 0; this.addMoney(p, this.R.roundMoney + this.R.winMoney); }
      else { p.loss = Math.min(this.R.lossBonusMax, p.loss + 1); this.addMoney(p, this.R.roundMoney + this.R.lossBonus * p.loss); }
    }
    if (winner) winner.stats.esc++;
    this.lastWinner = winner?.id ?? null; this.lastReason = reason;
    this.emit('roundEnd', { winner: this.lastWinner, team, reason });
    if (winner && winner.wins >= this.R.winsToMatch) this.matchWon = true;
  }

  // ---------- bucle ----------
  update(dt) {
    this.now += dt; this.t += dt;
    if (this.phase === 'buy') {
      if (this.t >= (this.round === 1 ? this.R.firstBuyTime : this.R.buyTime)) {
        this.phase = 'live'; this.t = 0; this.world.locked = false; this.emit('live');
      }
      return;
    }
    if (this.phase === 'roundEnd') {
      if (this.t >= this.R.roundEndTime) {
        if (this.matchWon) { this.phase = 'matchEnd'; this.t = 0; this.emit('matchEnd', { winner: this.lastWinner }); }
        else this.startRound();
      }
      return;
    }
    if (this.phase === 'matchEnd') return;

    this.updateShift(dt);
    for (const p of this.players) this.updatePlayer(p, dt);
    this.updateEnts(dt);
    if (this.maze) { this.updateHazards(); this.mobs.update(dt); this.updateExit(dt); } else if (this.vigil) { this.watch.update(dt); if (this.phase === 'live') this.mobs.update(dt); } else this.updateObjectives(dt);
  }

  updateShift(dt) {
    this.shiftIn -= dt;
    if (!this.warned && this.shiftIn <= this.R.shiftWarn) { this.warned = true; this.emit('shiftWarn'); }
    if (this.shiftIn <= 0) this.doShift();
    const k = this.t < this.R.collapseAt ? 0 : 1 + Math.floor((this.t - this.R.collapseAt) / this.R.collapseEvery);
    if (k > this.collapse) {
      this.collapse = k;
      if (this.maze) { this.gate = 0; const g = this.world.maze.gates[0]; this.emit('gate', { i: 0, x: g.x, z: g.z }); } // se acabó buscar: a correr
      const need = Math.max(1, this.needBase() - k);
      if (!this.maze && need < this.need) { this.need = need; this.emit('collapse', { need }); }
    }
    if (this.t >= this.R.hardCap && this.maze) { // sin tiempo: gana quien esté más cerca de la salida
      const g = this.exit(), d = (p) => (p.alive ? this.world.pathDist(p, g) + dist2d(p, g) / 1000 : 1e9);
      const p = [...this.players].sort((a, b) => d(a) - d(b))[0];
      this.endRound(p.alive ? p : null, 'time');
    } else if (this.t >= this.R.hardCap) {
      const totals = [...new Set(this.players.map((p) => p.team))].map((team) => {
        const m = this.players.filter((p) => p.team === team).sort((a, b) => this.carried(b) - this.carried(a));
        return { p: m[0], n: this.pool(m[0]) };
      }).sort((a, b) => b.n - a.n);
      this.endRound(totals[0].n > (totals[1]?.n ?? 0) ? totals[0].p : null, 'time');
    }
  }
  doShift(by) {
    this.shift++; this.shiftIn = this.R.shiftEvery; this.warned = false;
    this.world.setShift(this.shift);
    this.emit('shift', { n: this.shift, by });
  }

  updatePlayer(p, dt) {
    for (const k of FX) if (p.fx[k] > 0) p.fx[k] = Math.max(0, p.fx[k] - dt);
    for (let i = 0; i < 4; i++) if (p.rev[i] > 0) p.rev[i] = Math.max(0, p.rev[i] - dt);
    if (!p.alive) {
      if (this.vigil) return; // se vuelve al acabar la oleada
      p.respawnIn -= dt;
      if (p.respawnIn <= 0) this.spawn(p, this.respawnCorner(p));
      return;
    }
    p.cd = Math.max(0, p.cd - dt);
    this.addUlt(p, this.R.ultPassive * dt);
    if (p.heal > 0) {
      p.heal -= dt;
      if (p.heal <= 0) { p.heal = 0; p.hp = Math.min(100, p.hp + ITEMS.medkit.heal); this.emit('heal', { id: p.id }); }
    }
    for (const k of this.pickups) if (k.in <= 0 && p.hp < 100 && dist2d(k, p) < 1.3) {
      k.in = this.R.pickupEvery; p.hp = Math.min(100, p.hp + this.R.pickupHeal);
      this.emit('pickup', { id: p.id, k: k.id });
    }
    for (const s of this.sigils) if (!s.by && s.lock <= 0 && p.fx.ghost <= 0 && p.y < 1.5 && dist2d(s, p) < 1.5) {
      if (s.home) { this.addMoney(p, this.R.sigilMoney); this.addUlt(p, this.R.ultSigil); p.stats.sig++; }
      s.by = p.id; s.home = false;
      this.emit('sigil', { id: p.id, s: s.id, act: 'take', n: this.pool(p) });
    }
  }

  // ---------- Super Maze ----------
  exit() { const g = this.world.maze.gates[0]; return { x: g.px, z: g.pz }; }
  updateHazards() {
    for (const p of this.players) if (p.alive && this.now >= p.hazT && p.fx.ghost <= 0) for (const h of this.world.maze.hazards) {
      if (Math.abs(h.x - p.x) > 4 || Math.abs(h.z - p.z) > 4 || !hazardHits(h, hazardAt(h, this.now), p)) continue;
      p.hazT = this.now + MAZE.hazardCd; this.damage(p, h.kind === 'saw' ? MAZE.sawDmg : MAZE.spikeDmg, null, h.kind, false, h); break;
    }
  }
  updateExit(dt) {
    for (const k of this.pickups) if (k.in > 0) k.in -= dt;
    if (this.phase !== 'live') return;
    const g = this.exit(), p = this.players.filter((o) => o.alive && o.fx.ghost <= 0 && dist2d(o, g) < MAZE.exitRadius).sort((a, b) => dist2d(a, g) - dist2d(b, g))[0];
    if (p) { this.emit('escape', { id: p.id }); this.endRound(p, 'escape'); }
  }

  updateObjectives(dt) {
    for (const k of this.pickups) if (k.in > 0) k.in -= dt;
    for (const s of this.sigils) { if (s.lock > 0) s.lock -= dt; if (s.by) { const p = this.byId.get(s.by); s.x = p.x; s.z = p.z; } }
    for (const p of this.players) {
      const marked = p.alive && this.carried(p) > 0 && this.pool(p) >= this.need;
      if (marked && !p.marked) {
        if (this.gate < 0) {
          // Hasta el portal (el centro de la sala cae entre dos celdas y rompía la simetría); empates, al azar
          const g = this.world.maze.gates, far = g.map((q) => this.world.pathDist(p, { x: q.px, z: q.pz }) + this.rng.next());
          this.gate = far.indexOf(Math.max(...far));
          this.emit('gate', { i: this.gate, x: g[this.gate].x, z: g[this.gate].z });
        }
        this.emit('marked', { id: p.id });
      }
      p.marked = marked;
      if (this.gate < 0 || this.phase !== 'live') continue;
      const id = this.world.maze.gates[this.gate].id;
      const inside = (o) => o.alive && this.world.roomAt(o.x, o.z) === id;
      p.contested = false;
      if (marked && inside(p) && p.fx.ghost <= 0) {
        if (!p.extracting) { p.extracting = true; this.emit('extractStart', { id: p.id }); } // una vez por entrada, no en cada tick
        p.contested = this.players.some((o) => this.enemies(o, p) && inside(o));
        if (!p.contested) p.extract = Math.min(1, p.extract + dt / this.R.extractTime);
        if (p.extract >= 1) { this.emit('escape', { id: p.id }); this.endRound(p, 'escape'); return; }
      } else { p.extracting = false; if (p.extract > 0) p.extract = Math.max(0, p.extract - dt / this.R.extractTime); }
    }
  }

  // ---------- daño ----------
  addMoney(p, n) { p.money = Math.min(this.R.maxMoney, p.money + n); }
  addUlt(p, n) { p.ult = Math.min(CHARS[p.char].ult.cost, p.ult + n); }
  reveal(p, team, secs) { p.rev[team] = Math.max(p.rev[team], secs); }

  /** `src`: criatura o trampa que hiere, para que el HUD señale de dónde viene. */
  damage(p, amt, by, w, head = false, src = null) {
    if (!p.alive || this.phase !== 'live' || p.fx.protect > 0 || p.down > 0) return 0;
    if (this.maze && (this.world.isSafe(p.x, p.z) || (by && this.world.isSafe(by.x, by.z)))) return 0; // ni herir ni ser herido en el Claro
    if (by && by !== p && !this.enemies(by, p)) return 0;
    if (this.vigil) { p.hurtAt = this.now; if (p.perks.includes('lion')) amt *= PERKS.lion.mul; if (by === p) amt *= 0.4; }
    const abs = Math.min(p.armor, amt * 0.6);
    p.armor -= abs; p.hp -= amt - abs; p.heal = 0;
    // La Miasma daña en cada tick: su penalización es proporcional al daño, no la de un disparo completo
    if (p.extract > 0) p.extract = Math.max(0, p.extract - this.R.extractHitPenalty * (w === 'miasma' ? amt / 25 : 1) / this.R.extractTime);
    if (by && by !== p) { by.stats.dmg += amt; this.addUlt(by, amt * this.R.ultDamage); }
    if (w !== 'miasma') this.emit('hit', { id: p.id, by: by?.id, dmg: Math.round(amt), head, w, ...(src && { sx: r2(src.x), sz: r2(src.z) }) });
    if (p.hp <= 0.01) { if (this.vigil) this.watch.fall(p, w); else this.kill(p, by, w, head); }
    return amt;
  }
  kill(p, by, w, head) {
    p.hp = 0; p.alive = false; p.respawnIn = this.R.respawn; p.extract = 0; p.marked = false; p.contested = false;
    if (!this.vigil) p.stats.d++; // allí se cuentan las caídas
    const drop = this.sigils.filter((s) => s.by === p.id);
    drop.forEach((s, i) => {
      const a = (i / drop.length) * Math.PI * 2, q = { x: p.x + (drop.length > 1 ? Math.cos(a) * 1.1 : 0), y: 0, z: p.z + (drop.length > 1 ? Math.sin(a) * 1.1 : 0) };
      this.world.resolve(q, 0.5);
      s.by = null; s.x = q.x; s.z = q.z; s.lock = 0.5;
    });
    if (by && by !== p) { by.stats.k++; this.addMoney(by, w === 'melee' ? this.R.meleeMoney : this.R.killMoney); this.addUlt(by, this.R.ultKill); }
    this.emit('kill', { id: p.id, by: by?.id ?? null, w, head, drop: drop.length, x: r2(p.x), y: r2(p.y), z: r2(p.z) });
  }
  hitEnt(e, amt, by) {
    if (by && this.byId.get(e.owner)?.team === by.team && e.kind !== 'wall') return;
    e.hp -= amt;
    if (e.hp > 0) return;
    e.dead = true;
    this.emit('entDie', { e: e.id, kind: e.kind, x: r2(e.x), z: r2(e.z), by: by?.id });
    if (e.kind === 'decoy' && by) this.reveal(by, this.byId.get(e.owner).team, CHARS.nox.q.reveal);
  }

  // ---------- entradas ----------
  /** Estado de movimiento de un humano (autoridad del cliente: juego entre amigos). */
  setState(id, s) {
    const p = this.byId.get(id);
    if (!p || !p.alive || p.bot || s.seq !== p.spawnSeq) return;
    for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'vx', 'vz']) if (Number.isFinite(s[k])) p[k] = s[k];
    const H = this.world.half; p.x = Math.max(-H, Math.min(H, p.x)); p.z = Math.max(-H, Math.min(H, p.z));
    p.ads = !!s.ads; p.walk = !!s.walk; p.low = !!s.low; p.slide = !!s.slide; p.reloading = !!s.reloading;
    p.use = !!s.use;
    if (s.weapon === 'pulse' || (s.weapon === p.primary && !(p.down > 0))) p.weapon = s.weapon;
  }

  cmd(id, c) {
    const p = this.byId.get(id);
    if (!p || !c) return;
    if (c.c === 'buy') return this.buy(p, c.item);
    if (!p.alive || this.phase !== 'live') return;
    if (p.down > 0 && c.c !== 'fire') return; // desde el suelo solo se dispara
    switch (c.c) {
      case 'use': return this.watch?.use(p);
      case 'fire': return this.fire(p, c);
      case 'melee': return this.melee(p, c);
      case 'q': return this.useQ(p, c);
      case 'x': return this.useUlt(p, c);
      case 'nade': return this.throwNade(p, c);
      case 'medkit':
        if (p.items.medkit > 0 && p.heal <= 0 && p.hp < 100) { p.items.medkit--; p.heal = 1.5; this.emit('healStart', { id: p.id }); }
    }
  }

  canBuy(p) {
    if (this.vigil) return false; // aquí se compra en los muros
    if (this.phase === 'buy') return true;
    return this.phase === 'live' && (!p.alive || this.world.isShop(p.x, p.z));
  }
  buy(p, item) {
    if (!this.canBuy(p)) return;
    const w = WEAPONS[item], it = ITEMS[item];
    if (w) {
      if (item === 'pulse' || item === p.primary) return;
      const refund = this.phase === 'buy' && p.primary ? WEAPONS[p.primary].price : 0;
      if (p.money + refund < w.price) return;
      p.money += refund - w.price; p.primary = item; p.weapon = item;
    } else if (it) {
      if (p.money < it.price) return;
      if (this.maze && (item === 'map' || item === 'compass')) return; // aquí el camino se busca
      if (item === 'vest' || item === 'plate') { const a = item === 'vest' ? 25 : 50; if (p.armor >= a) return; p.armor = a; }
      else if (it.max) { if (p.items[item] >= it.max) return; p.items[item]++; }
      else { if (p.items[item]) return; p.items[item] = true; }
      p.money -= it.price;
    } else return;
    this.emit('buy', { id: p.id, item });
  }

  breakStealth(p) { p.fx.invis = 0; p.fx.protect = 0; }

  fire(p, c) {
    const w = WEAPONS[c.w];
    if (!w || (c.w !== 'pulse' && (c.w !== p.primary || p.down > 0)) || p.fx.ghost > 0) return;
    const rate = p.fx.over > 0 ? CHARS.kite.ult.rate : 1;
    p.shotBank = Math.min(3, (p.shotBank ?? 3) + (this.now - p.lastShot) * (w.rpm / 60) * rate * 1.1); // tolera jitter de red
    p.lastShot = this.now;
    if (p.shotBank < 1) return;
    p.shotBank--;
    this.breakStealth(p);
    p.weapon = c.w;
    this.emit('fire', { id: p.id, w: c.w, o: c.o, ends: c.ends });
    let left = w.pellets; const forged = p.forged?.[c.w === 'pulse' ? 'pulse' : 'primary'] ? VIGIL.forge.mul : 1;
    for (const h of c.hits || []) {
      const n = Math.min(left, h.n | 0); left -= n;
      if (n <= 0) continue;
      const q = this.byId.get(h.id), e = q ? null : this.ents.find((o) => o.id === h.id && !o.dead);
      const mob = q || e ? null : this.mobs?.byId(h.id), tgt = q || e || mob;
      if (!tgt) continue;
      const dist = dist2d(p, tgt);
      if (Math.abs(dist - h.dist) > 7) continue;
      const dmg = w.dmg * n * falloff(w, dist) * (h.head && (q || MOBS[mob?.type]?.head) ? w.head : 1) * forged;
      if (q) this.damage(q, dmg, p, c.w, !!h.head); else if (mob) { this.mobs.hurt(mob, dmg, p, c.w, !!h.head && !!MOBS[mob.type].head); if (w.chain) this.chain(mob, dmg, p, w.chain); } else this.hitEnt(e, dmg, p);
    }
  }

  /** Keraunos: el rayo salta al más cercano que vea, perdiendo fuerza. */
  chain(from, dmg, by, K) {
    const seen = new Set([from.id]), pts = [[r2(from.x), r2(from.z)]]; let at = { x: from.x, z: from.z };
    for (let i = 0; i < K.n; i++) {
      const o = this.mobs.alive().filter((q) => !seen.has(q.id) && dist2d(q, at) < K.range && this.world.los({ x: at.x, y: 1, z: at.z }, { x: q.x, y: 1, z: q.z })).sort((a, b) => dist2d(a, at) - dist2d(b, at))[0];
      if (!o) break;
      seen.add(o.id); pts.push([r2(o.x), r2(o.z)]); at = { x: o.x, z: o.z }; dmg *= K.mul; this.mobs.hurt(o, dmg, by, 'keraunos');
    }
    if (pts.length > 1) this.emit('chain', { pts });
  }

  melee(p) {
    if (this.now - p.lastMelee < MELEE.cd * 0.9 || p.fx.ghost > 0) return;
    p.lastMelee = this.now; this.breakStealth(p);
    this.emit('melee', { id: p.id });
    const d = dirFrom(p.yaw);
    const reach = (o) => { const dx = o.x - p.x, dz = o.z - p.z, L = Math.hypot(dx, dz); return L < MELEE.range && (L < 0.8 || (dx * d.x + dz * d.z) / L > 0.6) && this.world.los({ x: p.x, y: 1, z: p.z }, { x: o.x, y: 1, z: o.z }); };
    const q = this.players.filter((o) => o.alive && this.enemies(o, p) && reach(o)).sort((a, b) => dist2d(a, p) - dist2d(b, p))[0];
    if (q) return this.damage(q, MELEE.dmg, p, 'melee');
    const mob = this.mobs?.alive().filter((o) => reach({ x: o.x - d.x * (o.r - 0.4), z: o.z - d.z * (o.r - 0.4) })).sort((a, b) => dist2d(a, p) - dist2d(b, p))[0];
    if (mob) return this.mobs.hurt(mob, MELEE.dmg * (this.vigil ? 1.2 : 1), p, 'melee');
    const e = this.ents.find((o) => (o.kind === 'decoy' || o.kind === 'trap') && o.owner !== p.id && reach(o))
      || this.ents.find((o) => o.kind === 'wall' && dist2d(o, p) < 3.2);
    if (e) this.hitEnt(e, MELEE.dmg, p);
  }

  throwNade(p, c) {
    if (p.items.nade <= 0 || p.fx.ghost > 0) return;
    p.items.nade--; this.breakStealth(p);
    const d = dirFrom(c.yaw ?? p.yaw, Math.min(1.3, (c.pitch ?? p.pitch) + 0.18));
    this.ents.push({ id: 'e' + this.eid++, kind: 'nade', owner: p.id, x: p.x + d.x * 0.5, y: p.y + 1.5, z: p.z + d.z * 0.5, vx: d.x * NADE.speed + p.vx * 0.5, vy: d.y * NADE.speed, vz: d.z * NADE.speed + p.vz * 0.5, ttl: NADE.fuse });
    this.emit('throw', { id: p.id });
  }

  useQ(p, c) {
    if (p.cd > 0 || p.fx.ghost > 0) return;
    const K = CHARS[p.char].q, yaw = Number.isFinite(c.yaw) ? c.yaw : p.yaw;
    const ev = { id: p.id, char: p.char, x: r2(p.x), z: r2(p.z), yaw: r2(yaw) };
    switch (p.char) {
      case 'vesper': {
        const to = this.world.phaseTarget(p, yaw, K.reach, K.depth);
        if (!to) return;
        p.x = to.x; p.z = to.z; ev.tx = r2(to.x); ev.tz = r2(to.z);
        break;
      }
      case 'brann': {
        const b = this.world.bastionBox(p, yaw, K.dist);
        this.ents.push({ id: 'e' + this.eid++, kind: 'wall', owner: p.id, ...b, hp: K.hp, max: K.hp, ttl: K.dur });
        this.syncWalls();
        for (const o of this.players) if (o.alive && o.bot) { const q = { x: o.x, y: 0, z: o.z }; this.world.resolve(q); o.x = q.x; o.z = q.z; }
        ev.tx = r2(b.x); ev.tz = r2(b.z);
        break;
      }
      case 'iria': {
        const found = [];
        for (const o of this.players) if (o.alive && this.enemies(o, p) && dist2d(o, p) <= K.radius) { this.reveal(o, p.team, K.dur); found.push(o.id); }
        ev.found = found;
        break;
      }
      case 'kite': break; // el movimiento lo hace el propio cuerpo (startDash)
      case 'mora': {
        const mine = this.ents.filter((e) => e.kind === 'trap' && e.owner === p.id);
        if (mine.length >= K.max) mine[0].dead = true;
        const d = dirFrom(yaw), q = { x: p.x + d.x * 1.2, y: 0, z: p.z + d.z * 1.2 };
        this.world.resolve(q, 0.4);
        this.ents.push({ id: 'e' + this.eid++, kind: 'trap', owner: p.id, x: q.x, y: 0, z: q.z, hp: K.hp, ttl: 90, arm: 0.6 });
        break;
      }
      case 'nox': {
        p.fx.invis = Math.max(p.fx.invis, K.invis);
        const d = dirFrom(yaw), a = Math.abs(d.x) > Math.abs(d.z) ? [Math.sign(d.x), 0] : [0, Math.sign(d.z)];
        this.ents.push({ id: 'e' + this.eid++, kind: 'decoy', owner: p.id, x: p.x, y: 0, z: p.z, yaw, dir: a, goal: null, hp: K.hp, ttl: K.dur, w: p.weapon });
        break;
      }
    }
    p.cd = K.cd;
    this.emit('ability', ev);
  }

  useUlt(p) {
    const K = CHARS[p.char].ult;
    if (p.ult < K.cost || p.fx.ghost > 0) return;
    p.ult = 0;
    const foes = this.players.filter((o) => this.enemies(o, p));
    switch (p.char) {
      case 'vesper': p.fx.ghost = K.dur; break;
      case 'brann': p.armor = Math.max(p.armor, K.armor); foes.forEach((o) => this.reveal(o, p.team, K.reveal)); break;
      case 'iria': p.fx.omni = K.dur; if (this.maze) p.fx.thread = Math.max(p.fx.thread, MAZE.iriaThread); foes.forEach((o) => this.reveal(o, p.team, K.dur)); break;
      case 'kite': p.fx.over = K.dur; break;
      case 'mora': this.ents.push({ id: 'e' + this.eid++, kind: 'miasma', owner: p.id, x: p.x, y: 0, z: p.z, r: K.radius, ttl: K.dur }); break;
      case 'nox': p.fx.invis = K.dur; foes.forEach((o) => { o.fx.blind = K.dur; }); break;
    }
    this.emit('ult', { id: p.id, char: p.char, x: r2(p.x), z: r2(p.z) });
    if (p.char === 'brann') this.doShift(p.id);
  }

  // ---------- entidades ----------
  syncWalls() { this.world.walls = this.ents.filter((e) => e.kind === 'wall' && !e.dead); }

  updateEnts(dt) {
    for (const e of this.ents) {
      e.ttl -= dt;
      const owner = this.byId.get(e.owner);
      if (e.kind === 'nade') this.stepNade(e, dt, owner);
      else if (e.kind === 'trap') {
        e.arm = Math.max(0, e.arm - dt);
        const K = CHARS.mora.q;
        if (!e.arm) for (const p of this.players) if (p.alive && this.enemies(p, owner) && p.y < 0.6 && p.fx.ghost <= 0 && p.fx.protect <= 0 && dist2d(p, e) < K.radius) {
          e.dead = true; p.fx.root = K.root; this.reveal(p, owner.team, K.reveal);
          this.emit('trap', { id: p.id, by: owner.id, x: r2(e.x), z: r2(e.z) });
          this.damage(p, K.dmg, owner, 'trap');
          break;
        }
        const g = !e.arm && !e.dead && this.mobs?.alive().find((o) => dist2d(o, e) < K.radius + o.r - 0.4);
        if (g) { e.dead = true; this.emit('trap', { id: g.id, by: owner.id, x: r2(e.x), z: r2(e.z) }); this.mobs.hurt(g, K.dmg * 1.5, owner, 'trap'); }
      } else if (e.kind === 'miasma') {
        if (this.mobs) for (const o of this.mobs.alive()) if (inMiasma(this.world, e, o)) this.mobs.hurt(o, CHARS.mora.ult.dps * dt, owner, 'miasma');
        for (const p of this.players) if (p.alive && this.enemies(p, owner) && inMiasma(this.world, e, p)) this.damage(p, CHARS.mora.ult.dps * dt, owner, 'miasma');
      } else if (e.kind === 'decoy') this.stepDecoy(e, dt);
      if (e.ttl <= 0) e.dead = true;
    }
    this.ents = this.ents.filter((e) => !e.dead);
    this.syncWalls();
  }
  stepNade(e, dt, owner) {
    e.vy -= 20 * dt;
    const v = Math.hypot(e.vx, e.vy, e.vz) || 1e-6, d = { x: e.vx / v, y: e.vy / v, z: e.vz / v };
    const h = this.world.raycast(e, d, v * dt + 0.12);
    if (h.box) {
      const t = Math.max(0, h.t - 0.12); e.x += d.x * t; e.y += d.y * t; e.z += d.z * t;
      if (h.nx) e.vx *= -0.55; if (h.nz) e.vz *= -0.55; if (h.ny) { e.vy *= -0.4; e.vx *= 0.7; e.vz *= 0.7; }
    } else { e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; }
    e.y = Math.max(0.12, e.y);
    if (e.ttl > 0) return;
    this.emit('boom', { x: r2(e.x), y: r2(e.y), z: r2(e.z) });
    const at = { x: e.x, y: e.y + 0.3, z: e.z };
    for (const p of this.players) {
      const L = dist2d(p, e);
      if (p.alive && L < NADE.radius && this.world.los(at, { x: p.x, y: p.y + 1, z: p.z })) this.damage(p, NADE.dmg * (1 - 0.75 * L / NADE.radius) * (p === owner ? 0.5 : 1), owner, 'nade');
    }
    for (const o of this.ents) if (o.hp && !o.dead && dist2d(o, e) < NADE.radius) this.hitEnt(o, NADE.dmg, owner);
    this.mobs?.blast(e, NADE.radius, NADE.dmg, owner);
  }
  stepDecoy(e, dt) {
    const { worldToCell, cellToWorld, inGrid, edgeBetween } = this.world.g, [cx, cy] = worldToCell(e.x, e.z);
    if (!e.goal) {
      const free = ([dx, dy]) => inGrid(cx + dx, cy + dy) && !this.world.edgeClosed(edgeBetween(cx, cy, cx + dx, cy + dy));
      const opts = DIRS.filter((d) => free(d) && !(d[0] === -e.dir[0] && d[1] === -e.dir[1]));
      const fwd = opts.find((d) => d[0] === e.dir[0] && d[1] === e.dir[1]);
      e.dir = fwd && this.rng.chance(0.7) ? fwd : opts.length ? this.rng.pick(opts) : [-e.dir[0], -e.dir[1]];
      e.goal = cellToWorld(cx + e.dir[0], cy + e.dir[1]);
    }
    const dx = e.goal.x - e.x, dz = e.goal.z - e.z, L = Math.hypot(dx, dz), s = MOVE.speed * dt;
    if (L <= s) { e.x = e.goal.x; e.z = e.goal.z; e.goal = null; } else { e.x += dx / L * s; e.z += dz / L * s; e.yaw = yawTo(dx, dz); }
  }

  // ---------- salida ----------
  phaseLeft() {
    const R = this.R;
    return Math.max(0, { buy: (this.round === 1 ? R.firstBuyTime : R.buyTime) - this.t, live: R.hardCap - this.t, roundEnd: R.roundEndTime - this.t, matchEnd: 0 }[this.phase]);
  }
  snapshot() {
    return {
      phase: this.phase, round: this.round, seed: this.mazeSeed, mode: this.mode, game: this.game, t: r2(this.t), left: r2(this.phaseLeft()), now: r2(this.now),
      wins: this.R.winsToMatch, shift: this.shift, shiftIn: r2(this.shiftIn), need: this.need, gate: this.gate, collapse: this.collapse,
      collapseIn: r2(Math.max(0, this.R.collapseAt - this.t)), winner: this.phase === 'roundEnd' || this.phase === 'matchEnd' ? this.lastWinner : null, reason: this.lastReason,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, char: p.char, team: p.team, corner: p.corner, bot: p.bot,
        x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(p.yaw), pitch: r2(p.pitch), vx: r2(p.vx), vz: r2(p.vz), ads: p.ads, walk: p.walk, low: p.low, slide: p.slide, reloading: p.reloading,
        weapon: p.weapon, primary: p.primary, hp: Math.ceil(p.hp), armor: Math.ceil(p.armor), alive: p.alive, respawnIn: r2(p.respawnIn), seq: p.spawnSeq,
        money: p.money, items: { ...p.items }, ult: Math.floor(p.ult), cd: r2(p.cd), fx: Object.fromEntries(FX.map((k) => [k, r2(p.fx[k])])), rev: p.rev.map(r2),
        sigils: this.carried(p), marked: !!p.marked, extract: r2(p.extract), contested: p.contested, heal: r2(p.heal), wins: p.wins,
        stats: { ...p.stats, dmg: Math.round(p.stats.dmg) },
        ...(this.vigil && { perks: [...p.perks], forged: { ...p.forged }, down: r2(p.down), raise: r2(p.raise), selfUp: p.selfUp > 0 }),
      })),
      sigils: this.sigils.map((s) => ({ id: s.id, x: r2(s.x), z: r2(s.z), home: s.home, by: s.by })),
      mobs: this.mobs ? this.mobs.snap() : [], wave: this.mobs ? this.mobs.info() : null,
      ...(this.vigil && { vigil: this.watch.state() }),
      pickups: this.pickups.map((k) => ({ id: k.id, x: k.x, z: k.z, up: k.in <= 0 })),
      ents: this.ents.map(({ goal, dir, vx, vy, vz, arm, dead, ...e }) => ({ ...e, x: r2(e.x), y: r2(e.y || 0), z: r2(e.z), ttl: r2(e.ttl), ...(e.yaw !== undefined ? { yaw: r2(e.yaw) } : {}) })),
    };
  }
}
