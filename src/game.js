// Cliente de la partida: entrada, predicción del jugador local, interpolación de los demás y la vista V.
import { MOVE, NET_HZ, CHARS, WEAPONS, MELEE, MOBS, PERKS } from './core/config.js';
import { makeMaze } from './core/supermaze.js';
import { World, wrapAngle, yawTo } from './core/world.js';
import { makeBody, stepBody, startDash, speedMul } from './core/body.js';
import { Gun, resolveShot } from './core/gun.js';
import { shotTargets } from './core/view.js';
import { inMiasma } from './core/match.js';

const DELAY = 0.1; // s de colchón de interpolación
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const lerp = (a, b, t) => a + (b - a) * t;

export class Game {
  constructor({ session, input, render, ui, audio, settings }) {
    Object.assign(this, { session, input, render, ui, audio, settings });
    this.id = session.id;
    this.snaps = []; this.queue = []; this.time = 0; this.offset = null;
    this.body = makeBody(); this.gun = new Gun(); this.seq = -1;
    this.ads = 0; this.recoil = 0; this.shake = 0; this.sendIn = 0; this.meleeCd = 0; this.qLock = 0; this.spawnAt = 0;
    this.eye = MOVE.eye; this.tap = false; this.fovAdd = 0; this.roll = 0;
    this.steps = new Map(); this.killer = null; this.paused = false; this.over = false;
  }

  // ---------- red ----------
  onSnap(S) {
    const now = performance.now() / 1000;
    const off = S.now - now;
    // Reloj del host: seguimos la muestra que llegó con menos retraso, cediendo despacio
    this.offset = this.offset === null || off > this.offset || off < this.offset - 1 ? off : lerp(this.offset, off, 0.01);
    if (this.snaps.length && S.now < this.snaps.at(-1).now) this.snaps = [];
    this.snaps.push(S);
    if (this.snaps.length > 40) this.snaps.shift();
    const me = S.players.find((p) => p.id === this.id);
    if (!this.world || S.seed !== this.world.maze.seed) {
      this.world = new World(makeMaze(S.seed, S.game));
      this.world.locked = S.phase === 'buy'; this.world.setShift(S.shift);
      this.render.setWorld(this.world);
    }
    this.world.setShift(S.shift); this.world.locked = S.phase === 'buy';
    if (S.vigil) { this.world.setDoors(S.vigil.doors); if (!this.gun.res) this.gun = new Gun('pulse', true); }
    this.world.walls = S.ents.filter((e) => e.kind === 'wall');
    if (me && this.seq < 0) this.place(me.x, me.z, me.yaw, me.seq); // primera vez o reconexión
  }
  onEvents(list) { this.queue.push(...list); }
  place(x, z, yaw, seq) { Object.assign(this.body, makeBody(x, z, yaw)); this.seq = seq; this.recoil = 0; this.spawnAt = this.time; this.killer = null; }

  handle(e, V) {
    const mine = e.id === this.id;
    // Lo que ya mostramos al pulsar no se repite cuando el host lo confirma
    if (mine && ['fire', 'melee', 'throw'].includes(e.t) && !e.local) return;
    switch (e.t) {
      case 'round': this.gun = new Gun('pulse', V.S.game === 'vigil'); this.killer = null; this.ui.toggleShop?.(false); break;
      case 'spawn': if (mine) { this.place(e.x, e.z, e.yaw, e.seq); if (this.gun.res) this.gun = new Gun('pulse', true); this.gun.refill(); } break;
      case 'live': if (this.ui.shopOpen) this.ui.toggleShop(false); break;
      case 'buy': if (mine && WEAPONS[e.item]) { this.gun.mags = {}; this.gun.id = null; this.gun.set(e.item); this.gun.ammo = this.gun.w.mag; this.gun.restock(e.item); this.emit({ t: 'weapon', id: this.id, w: e.item }); } break;
      case 'ammo': if (e.all || mine) { this.gun.restock(e.w); if (!e.w) { this.gun.mags = {}; this.gun.ammo = this.gun.w.mag; } } break;
      case 'down': if (mine) { this.ads = 0; this.body.dash = null; this.switchTo('pulse'); if (this.gun.ammo < 6) this.gun.ammo = 6; } break; // desde el suelo, con la pistola
      case 'raise': if (mine) this.switchTo(V.me.primary); break;
      case 'kill': if (mine) { this.killer = e.by; this.ads = 0; } break;
      case 'hit': if (mine) this.shake = Math.min(1, this.shake + e.dmg / 90); if (mine && e.w === 'boss') this.fling(e); break;
      case 'slam': case 'charge': this.shake = Math.min(1, this.shake + 0.6 * Math.max(0, 1 - Math.hypot(e.x - this.body.x, e.z - this.body.z) / 18)); break;
      case 'boom': this.shake = Math.min(1, this.shake + Math.max(0, 1 - Math.hypot(e.x - this.body.x, e.z - this.body.z) / 16)); break;
      case 'ability': if (mine && e.char === 'vesper' && !this.predPhase) { this.body.x = e.tx; this.body.z = e.tz; } if (mine) this.predPhase = false; break;
      case 'matchEnd': this.over = true; this.input.unlock(); break;
    }
    this.show(e, V);
  }
  /** El minotauro te lanza por los aires: te quita de su camino y puedes seguir la huida desde ahí. */
  fling(e) {
    const b = this.body, K = MOBS.boss.charge, back = Math.atan2(b.x - e.sx, b.z - e.sz), eye = { x: b.x, y: 1, z: b.z };
    // Si detrás hay pared, sale hacia el lado más abierto en vez de quedar atrapado bajo la bestia
    const a = [0, 0.8, -0.8, 1.5, -1.5, 2.2, -2.2, Math.PI].map((o) => back + o).find((o) => this.world.los(eye, { x: b.x + Math.sin(o) * 3.5, y: 1, z: b.z + Math.cos(o) * 3.5 })) ?? back;
    b.vx = Math.sin(a) * K.push; b.vz = Math.cos(a) * K.push; b.vy = K.lift; b.onGround = false; b.slide = 0;
  }
  show(e, V) { this.render.event(e, V); this.ui.event(e, V); this.audio.event(e, V); }
  emit(e) { this.queue.push({ ...e, local: true }); }

  // ---------- interpolación ----------
  view(dt) {
    const T = performance.now() / 1000 + this.offset - DELAY, B = this.snaps, last = B.at(-1);
    let i = B.length - 1;
    while (i > 0 && B[i].now > T) i--;
    const a = B[i], b = B[i + 1] || a, k = b === a ? 0 : Math.min(1, Math.max(0, (T - a.now) / (b.now - a.now)));
    const S = { ...last };
    S.players = last.players.map((p) => {
      if (p.id === this.id) return { ...p };
      const x = a.players.find((o) => o.id === p.id), y = b.players.find((o) => o.id === p.id);
      if (!x || !y || x.seq !== y.seq || Math.hypot(x.x - y.x, x.z - y.z) > 4) return { ...p, ...(y && { x: y.x, y: y.y, z: y.z }) };
      return { ...p, x: lerp(x.x, y.x, k), y: lerp(x.y, y.y, k), z: lerp(x.z, y.z, k), yaw: x.yaw + wrapAngle(y.yaw - x.yaw) * k, pitch: lerp(x.pitch, y.pitch, k) };
    });
    S.ents = last.ents.map((e) => {
      if (e.kind !== 'decoy' && e.kind !== 'nade') return e;
      const x = a.ents.find((o) => o.id === e.id), y = b.ents.find((o) => o.id === e.id);
      return x && y ? { ...e, x: lerp(x.x, y.x, k), y: lerp(x.y, y.y, k), z: lerp(x.z, y.z, k) } : e;
    });
    S.mobs = last.mobs.map((m, i) => { // ranuras fijas: `n` cambia cuando es otra criatura
      const x = a.mobs[i], y = b.mobs[i];
      return m.on && x?.on && y?.on && x.n === y.n ? { ...m, x: lerp(x.x, y.x, k), z: lerp(x.z, y.z, k), yaw: x.yaw + wrapAngle(y.yaw - x.yaw) * k, st: y.st } : m;
    });
    S.clock = performance.now() / 1000 + this.offset; // reloj del host sin colchón: las trampas se ven donde de verdad hieren
    return S;
  }

  // ---------- fotograma ----------
  frame(dt) {
    if (!this.snaps.length) return;
    this.time += dt;
    const S = this.view(dt), me = S.players.find((p) => p.id === this.id), b = this.body, g = this.gun, inp = this.input;
    const fx = me.fx, live = S.phase === 'live', alive = me.alive && this.seq === me.seq;
    const control = inp.locked && !this.ui.shopOpen && !this.paused && !this.over;

    // Cámara
    const zoom = lerp(1, g.w.zoom, this.ads);
    const [mx, my] = inp.mouse();
    if (control) {
      const s = 0.0022 * this.settings.sens / zoom;
      b.yaw = wrapAngle(b.yaw - mx * s);
      b.pitch = Math.max(-1.53, Math.min(1.53, b.pitch - my * s * (this.settings.invertY ? -1 : 1)));
    }
    // Movimiento
    const wantAds = control && inp.ads && alive && g.reloading <= 0 && !(fx.ghost > 0);
    this.ads = Math.max(0, Math.min(1, this.ads + (wantAds ? dt : -dt) / (g.w.scope ? 0.26 : 0.16)));
    const move = control && alive ? {
      mx: (inp.down('KeyD', 'ArrowRight') ? 1 : 0) - (inp.down('KeyA', 'ArrowLeft') ? 1 : 0),
      mz: (inp.down('KeyW', 'ArrowUp') ? 1 : 0) - (inp.down('KeyS', 'ArrowDown') ? 1 : 0),
      jump: inp.down('Space'), tap: this.tap, crouch: inp.down('KeyC'), ads: wantAds,
      sprint: !this.settings.autoSprint === inp.down('ShiftLeft', 'ShiftRight') && !(inp.fire && g.w.auto), // con la opción activada, Mayús sirve para no correr
    } : {};
    this.tap = false;
    if (me.down > 0 && alive) Object.assign(move, { jump: false, tap: false, sprint: false, crouch: true });
    this.move = move; this.using = control && inp.down('KeyF');
    if (alive) {
      const mias = S.ents.some((e) => e.kind === 'miasma' && S.players.find((p) => p.id === e.owner)?.team !== me.team && inMiasma(this.world, e, b));
      const mul = speedMul({ ...me, weapon: g.id }, mias);
      for (let left = dt; left > 1e-5;) { const h = Math.min(left, 1 / 60); left -= h; stepBody(this.world, b, move, h, mul, fx.ghost > 0); if (b.justJumped) this.emit({ t: 'jump', id: this.id }); if (b.justHop) this.emit({ t: 'hop', id: this.id, v: Math.hypot(b.vx, b.vz) }); if (b.justLanded) this.emit({ t: 'land', id: this.id }); if (b.justSlid) this.emit({ t: 'slide', id: this.id }); if (b.justWall) this.emit({ t: 'walljump', id: this.id, nx: b.wnx, nz: b.wnz }); move.jump = move.tap = false; }
    }
    // Arma
    const rate = fx.over > 0 ? CHARS.kite.ult.rate : 1, sp = Math.hypot(b.vx, b.vz);
    g.update(dt, rate, me.perks?.includes('bronze') ? PERKS.bronze.reload : 1); this.meleeCd -= dt; this.qLock -= dt;
    const spread = g.spread(this.ads > 0.7, sp, b.onGround, b.low), clicked = inp.click();
    if (control && alive && live && !(fx.ghost > 0) && (g.w.auto ? inp.fire : clicked)) {
      if (g.canFire()) this.shoot(S, me, spread);
      else if (g.ammo <= 0 && g.reloading <= 0) { if (clicked) this.emit({ t: 'empty' }); this.reload(); }
    }
    if (g.ammo === 0 && g.cd <= 0 && g.reloading <= 0) this.reload();
    // Retroceso: sube la mira y recupera la mayor parte
    const rec = this.recoil * Math.min(1, dt * 9); this.recoil -= rec; b.pitch -= rec * 0.72;
    this.shake = Math.max(0, this.shake - dt * 2.6);

    Object.assign(me, { x: b.x, y: b.y, z: b.z, yaw: b.yaw, pitch: b.pitch, vx: b.vx, vz: b.vz, weapon: g.id, ads: this.ads > 0.5, reloading: g.reloading > 0, low: b.low, slide: b.slide, walk: b.low && !b.slide });

    // Red
    this.sendIn -= dt;
    if (this.sendIn <= 0 && alive) {
      this.sendIn = Math.max(0, this.sendIn + 1 / NET_HZ);
      this.sendState();
    }

    // Vista
    const ease = (from, to, v) => from + (to - from) * Math.min(1, dt * v);
    this.eye = ease(this.eye, me.down > 0 ? 0.6 : b.low ? MOVE.eyeLow : MOVE.eye, me.down > 0 ? 6 : 14);
    this.fovAdd = ease(this.fovAdd, Math.max(b.slide ? 9 : b.sprint && sp > MOVE.speed + 0.5 ? 5 : 0, Math.min(16, (sp - MOVE.sprint) * 2.4)), 8);
    this.roll = ease(this.roll, b.slide ? 0.045 : !b.onGround && b.walls ? 0.07 * Math.sign(b.wnx * Math.cos(b.yaw) - b.wnz * Math.sin(b.yaw)) : 0, 9);
    const sh = this.settings.shake ? this.shake ** 2 * 0.03 : 0;
    const cam = { x: b.x, y: b.y + this.eye, z: b.z, roll: this.settings.shake ? this.roll : 0, yaw: b.yaw + (Math.random() - 0.5) * sh, pitch: b.pitch + (Math.random() - 0.5) * sh, fov: 0 };
    if (!me.alive) { // en el suelo, mirando a quien te mató
      this.deadT = (this.deadT || 0) + dt;
      cam.y = lerp(b.y + MOVE.eye, b.y + 0.45, Math.min(1, this.deadT * 2.5));
      const k = this.killer && this.killer !== this.id && S.players.find((p) => p.id === this.killer);
      const ally = S.vigil && this.deadT > 2.5 && S.players.filter((p) => p.alive).sort((p, q) => (p.down > 0) - (q.down > 0))[0]; // caído del todo: por encima del hombro de un aliado
      if (ally) {
        const o = { x: ally.x, y: ally.y + 1.9, z: ally.z }, d = { x: Math.sin(ally.yaw), y: 0, z: Math.cos(ally.yaw) }, L = Math.min(2.6, this.world.raycast(o, d, 3).t - 0.25);
        Object.assign(cam, { x: o.x + d.x * L, y: o.y, z: o.z + d.z * L, yaw: ally.yaw, pitch: ally.pitch * 0.5 - 0.08, roll: 0 }); this.watching = ally.id;
      } else if (k && k.alive) b.yaw = wrapAngle(b.yaw + wrapAngle(yawTo(k.x - b.x, k.z - b.z) - b.yaw) * Math.min(1, dt * 4));
    } else { this.deadT = 0; this.watching = null; }
    const base = this.settings.fov;
    cam.fov = 2 * Math.atan(Math.tan(base * Math.PI / 360) / zoom) * 180 / Math.PI + (fx.over > 0 ? 6 : 0) + (b.dash ? 10 : 0) + this.fovAdd * (1 - this.ads);
    const V = {
      S, me, world: this.world, dt, time: this.time, cam,
      local: { ads: this.ads, gun: { id: g.id, ammo: g.ammo, mag: g.w.mag, reserve: g.reserve, reloading: g.reloading, reload: g.w.reload }, spread, speed: sp, onGround: b.onGround, walk: b.low && !b.slide, low: b.low, slide: b.slide, sprint: b.sprint && sp > MOVE.speed, spectating: this.watching ?? null, paused: this.paused, canQ: this.canQ(S, me), spawnAge: this.time - this.spawnAt },
    };
    this.V = V;
    this.footsteps(S);
    const q = this.queue; this.queue = [];
    for (const e of q) this.handle(e, V);
    this.render.frame(V); this.ui.update(V); this.audio.update(V);
    if (this.over && !this.ended && S.phase === 'matchEnd') { this.ended = true; this.ui.end(V); }
  }

  footsteps(S) {
    const run = (id, x, z, v, y, slide) => {
      const s = this.steps.get(id) || { x, z, d: 0 };
      const m = Math.hypot(x - s.x, z - s.z);
      if (m < 3 && !slide && v > MOVE.walk + 0.8 && (y || 0) < 1.3) s.d += m; else s.d = Math.min(s.d, 1);
      s.x = x; s.z = z;
      if (s.d > (v > MOVE.speed + 1 ? 2.9 : 2.3)) { s.d = 0; this.emit({ t: 'step', id, x, z, walk: false }); }
      this.steps.set(id, s);
    };
    for (const p of S.players) if (p.alive) run(p.id, p.x, p.z, p.id === this.id && !this.body.onGround ? 0 : Math.hypot(p.vx, p.vz), p.y, p.slide);
    for (const e of S.ents) if (e.kind === 'decoy') run(e.id, e.x, e.z, 6, 0);
    if (this.steps.size > 40) this.steps.clear();
  }

  // ---------- acciones ----------
  shoot(S, me, spread) {
    const g = this.gun, b = this.body, o = { x: b.x, y: b.y + this.eye, z: b.z };
    b.lock = MOVE.sprintLock;
    const { hits, ends } = resolveShot(this.world, o, g.fire(b.yaw, b.pitch, spread), shotTargets(S, me));
    const msg = { w: g.id, o: [r2(o.x), r2(o.y), r2(o.z)], ends: ends.map((e) => [r2(e.x), r2(e.y), r2(e.z), e.nx, e.ny, e.nz, e.k]) };
    this.session.sendCmd({ c: 'fire', ...msg, hits: hits.map((h) => ({ ...h, dist: r2(h.dist) })) });
    const k = g.w.recoil * (1 - this.ads * 0.35);
    b.pitch = Math.min(1.53, b.pitch + k); this.recoil += k; b.yaw += (Math.random() - 0.5) * k * 0.7;
    this.emit({ t: 'fire', id: this.id, ...msg });
  }
  reload() { if (this.gun.reload()) this.emit({ t: 'reload', id: this.id, w: this.gun.id }); }
  switchTo(id) { if (!id || id === this.gun.id) return; this.gun.set(id); this.emit({ t: 'weapon', id: this.id, w: id }); }
  canQ(S, me) {
    if (!me.alive || S.phase !== 'live' || me.cd > 0 || this.qLock > 0 || me.fx.ghost > 0) return false;
    if (me.char === 'vesper') return !!this.world.phaseTarget(this.body, this.body.yaw, CHARS.vesper.q.reach, CHARS.vesper.q.depth);
    return !(me.char === 'kite' && me.fx.root > 0);
  }
  key(code) {
    const V = this.V, me = V?.me, b = this.body;
    if (!V || this.over) return;
    if (code === 'Tab') return this.ui.scoreboard(true);
    if (code === 'KeyM') return this.ui.bigMap?.(true);
    if (code === 'KeyB') return V.S.vigil ? undefined : this.ui.toggleShop();
    if (this.ui.shopOpen || this.paused || !me.alive) return;
    if (code === 'Space') this.tap = true; // pulsación nueva: salto de pared
    const live = V.S.phase === 'live', vigil = !!V.S.vigil;
    if (me.down > 0 && code !== 'KeyR') return; // en el suelo: disparar, recargar y arrastrarse
    if (vigil && code === 'KeyF') { if (live) { this.flush(); this.session.sendCmd({ c: 'use' }); } return; }
    switch (code) {
      case 'KeyR': return this.reload();
      case 'Digit1': return this.switchTo(me.primary);
      case 'Digit2': return this.switchTo('pulse');
      case 'KeyV': case 'KeyF':
        if (live && this.meleeCd <= 0 && !(me.fx.ghost > 0)) { this.meleeCd = MELEE.cd; this.flush(); this.session.sendCmd({ c: 'melee' }); this.emit({ t: 'melee', id: this.id }); } return;
      case 'KeyG': if (live && me.items.nade > 0) { this.flush(); this.session.sendCmd({ c: 'nade', yaw: b.yaw, pitch: b.pitch }); this.emit({ t: 'throw', id: this.id }); } return;
      case 'Digit4': case 'KeyH': if (live) this.session.sendCmd({ c: 'medkit' }); return;
      case 'KeyQ': case 'KeyE':
        if (!this.canQ(V.S, me)) return this.audio.ui('error');
        this.qLock = 0.6; this.flush();
        this.session.sendCmd({ c: 'q', yaw: b.yaw });
        if (me.char === 'kite') startDash(b, this.move);
        if (me.char === 'vesper') { const to = this.world.phaseTarget(b, b.yaw, CHARS.vesper.q.reach, CHARS.vesper.q.depth); b.x = to.x; b.z = to.z; this.predPhase = true; }
        return;
      case 'KeyX': if (live) { this.flush(); this.session.sendCmd({ c: 'x' }); } return;
    }
  }
  keyup(code) { if (code === 'Tab') this.ui.scoreboard(false); if (code === 'KeyM') this.ui.bigMap?.(false); }
  wheel() { const me = this.V?.me; if (me?.primary && !(me.down > 0) && !this.ui.shopOpen) this.switchTo(this.gun.id === 'pulse' ? me.primary : 'pulse'); }
  /** Manda la posición exacta antes de una acción que depende de ella. */
  flush() { this.sendIn = 0; this.sendState(); }
  sendState() {
    const b = this.body, g = this.gun;
    this.session.sendState({ seq: this.seq, x: r2(b.x), y: r2(b.y), z: r2(b.z), yaw: r3(b.yaw), pitch: r3(b.pitch), vx: r2(b.vx), vz: r2(b.vz), ads: this.ads > 0.5, walk: b.low && !b.slide, low: b.low, slide: b.slide, reloading: g.reloading > 0, weapon: g.id, use: !!this.using });
  }
}
