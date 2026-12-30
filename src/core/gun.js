// Estado del arma en mano: cadencia, cargador, dispersión y cálculo de impactos.
import { WEAPONS, MOVE, VIGIL } from './config.js';
import { dirFrom } from './world.js';

export class Gun {
  /** `limited`: con munición de reserva (La Vigilia). En los demás modos es infinita. */
  constructor(id = 'pulse', limited = false) { this.mags = {}; this.res = limited ? { ...VIGIL.reserve } : null; this.set(id); }
  /** Reserva al máximo: de un arma o de todas. */
  restock(id) { if (this.res) Object.assign(this.res, id ? { [id]: VIGIL.reserve[id] } : VIGIL.reserve); }
  get reserve() { return this.res ? this.res[this.id] : Infinity; }
  set(id, equipTime = 0.35) {
    if (this.id) this.mags[this.id] = this.ammo;
    this.id = id; this.w = WEAPONS[id];
    this.ammo = this.mags[id] ?? this.w.mag; this.cd = equipTime; this.reloading = 0; this.bloom = 0;
  }
  refill() { this.mags = {}; this.ammo = this.w.mag; this.reloading = 0; this.bloom = 0; }
  update(dt, rate = 1, quick = 1) {
    this.cd = Math.max(0, this.cd - dt * rate);
    this.bloom = Math.max(0, this.bloom - dt * 3.5);
    if (this.reloading > 0) { this.reloading -= dt * rate * quick; if (this.reloading <= 0) { this.reloading = 0; const n = Math.min(this.w.mag - this.ammo, this.reserve); this.ammo += n; if (this.res) this.res[this.id] -= n; } }
  }
  reload() { if (this.reloading > 0 || this.ammo >= this.w.mag || this.reserve <= 0) return false; this.reloading = this.w.reload; return true; }
  canFire() { return this.cd <= 0 && this.reloading <= 0 && this.ammo > 0; }
  /** Dispersión actual en radianes. */
  spread(ads, speed, onGround = true, low = false) {
    const base = ads ? this.w.ads : this.w.spread;
    return base * (low && speed < 3.6 ? 0.85 : 1) * (1 + this.bloom * (ads ? 0.6 : 1)) + (speed > 3.6 && !this.w.scope ? 0.012 : 0) + (onGround ? 0 : 0.04);
  }
  /** Dispara. Devuelve direcciones de los perdigones. */
  fire(yaw, pitch, spread, rand = Math.random) {
    this.ammo--; this.cd = 60 / this.w.rpm; this.bloom = Math.min(2.2, this.bloom + (this.w.auto ? 0.28 : 0.6));
    const dirs = [];
    for (let i = 0; i < this.w.pellets; i++) {
      const a = rand() * Math.PI * 2, r = spread * Math.sqrt(rand());
      dirs.push(dirFrom(yaw + Math.cos(a) * r / Math.max(0.3, Math.cos(pitch)), pitch + Math.sin(a) * r));
    }
    return dirs;
  }
}

/** Rayo contra un cilindro vertical (cuerpo). Devuelve {t, head} o null. */
export function rayBody(o, d, p, r = 0.42, h = 0) {
  const ox = o.x - p.x, oz = o.z - p.z, a = d.x * d.x + d.z * d.z;
  if (a < 1e-9) return null;
  const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r, q = b * b - a * c;
  if (q < 0) return null;
  const t = (-b - Math.sqrt(q)) / a;
  if (t < 0) return null;
  const y = (o.y + d.y * t - (p.y || 0)) * (p.low ? MOVE.height / MOVE.lowH : 1); // agachado, el cuerpo entero cabe en lowH
  if (y < 0 || y > (h || MOVE.height)) return null;
  if (h && p.headAt && y > p.headAt) return { t, head: true };
  if (!h && y > MOVE.head) { // cabeza: más estrecha que el cuerpo
    const near = -b / a, px = ox + d.x * near, pz = oz + d.z * near;
    return Math.hypot(px, pz) <= 0.24 ? { t, head: true } : null;
  }
  return { t, head: false };
}

/**
 * Resuelve un disparo contra el mundo y los objetivos.
 * targets: [{id, x, y, z, r?, h?}] (jugadores, señuelos, cepos). Muros de Brann: por world.walls.
 * Devuelve {hits:[{id, head, n, dist}], ends:[{x,y,z,nx,ny,nz,k}]}  k: 'wall' | 'body' | 'air'
 */
export function resolveShot(world, o, dirs, targets, range = 120) {
  const hits = new Map(), ends = [];
  for (const d of dirs) {
    const w = world.raycast(o, d, range);
    let t = w.t, best = null;
    for (const p of targets) {
      const h = rayBody(o, d, p, p.r, p.h);
      if (h && h.t < t) { t = h.t; best = { id: p.id, head: h.head }; }
    }
    if (!best && w.box?.id) best = { id: w.box.id, head: false };
    if (best) {
      const k = best.id + (best.head ? 'H' : ''), v = hits.get(k) || { ...best, n: 0, dist: t };
      v.n++; hits.set(k, v);
    }
    ends.push({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t, nx: w.nx, ny: w.ny, nz: w.nz, k: best && !w.box?.id ? 'body' : w.box ? 'wall' : 'air' });
  }
  return { hits: [...hits.values()], ends };
}

export function falloff(w, dist) {
  if (dist <= w.near) return 1;
  if (dist >= w.far) return w.minMul;
  return 1 - (1 - w.minMul) * (dist - w.near) / (w.far - w.near);
}
