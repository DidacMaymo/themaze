// Mundo físico: colisiones, rayos, línea de visión y rutas. Lo usan jugador local, bots, host y simulaciones.
import { CELL, WALL_T, WALL_H, MOVE } from './config.js';
import { isClosed, distField, DIRS } from './maze.js';

export const dirFrom = (yaw, pitch = 0) => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
export const wrapAngle = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export const dist2d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class World {
  constructor(maze) {
    this.maze = maze;
    const { N, EDGE_COUNT, edgeWorld, idx, worldToCell } = this.g = maze.g; // rejilla de este laberinto
    this.half = this.g.HALF;
    this.shift = 0;
    this.locked = false;           // fase de compra: bóvedas cerradas
    this.walls = [];               // muros de Brann: {id, x, z, w, d, h}
    this.doorSet = new Set(maze.vaultDoors);
    this.boxes = new Array(EDGE_COUNT);
    for (let e = 0; e < EDGE_COUNT; e++) {
      const p = edgeWorld(e);
      this.boxes[e] = { x: p.x, z: p.z, w: p.axis === 'x' ? CELL + WALL_T : WALL_T, d: p.axis === 'x' ? WALL_T : CELL + WALL_T, h: WALL_H, edge: e };
    }
    this.propGrid = Array.from({ length: N * N }, () => []);
    for (const p of maze.props) {
      const seen = new Set();
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) seen.add(idx(...worldToCell(p.x + sx * p.w / 2, p.z + sz * p.d / 2)));
      for (const c of seen) this.propGrid[c].push(p);
    }
    this.fields = new Map();
    if (maze.game === 'vigil') this.initVigil(maze);
  }

  // --- La Vigilia: sellos de pago y grietas ---
  initVigil(maze) {
    this.cracks = new Set(maze.cracks.map((c) => c.e)); this.frames = new Map();
    for (const c of maze.cracks) { // se dispara a través: jambas y antepecho, no un muro entero
      const b = this.boxes[c.e], ax = b.w > b.d, side = (CELL + WALL_T - 2.4) / 2, o = (2.4 + side) / 2;
      this.frames.set(c.e, [-o, o].map((u) => ({ ...b, x: b.x + (ax ? u : 0), z: b.z + (ax ? 0 : u), w: ax ? side : WALL_T, d: ax ? WALL_T : side })).concat({ ...b, h: 0.85 }));
    }
    this.setDoors(maze.doors.map(() => 0));
  }
  /** `open`: lista de 0/1 por sello. Recalcula rutas y zonas abiertas solo si algo cambia. */
  setDoors(open) {
    const key = open.join(''); if (key === this.doorKey) return; this.doorKey = key;
    this.shut = new Set(this.cracks); this.zones = new Set(['A']); this.fields.clear();
    const D = this.maze.doors; D.forEach((d, i) => { if (!open[i]) this.shut.add(d.e); });
    for (let n = 0; n < D.length; n++) D.forEach((d, i) => { if (open[i] && d.zones.some((z) => this.zones.has(z))) d.zones.forEach((z) => this.zones.add(z)); });
  }
  /** ¿Se puede estar aquí? En La Vigilia, solo en zonas abiertas. */
  allowed(x, z) { return !this.zones || this.zones.has(this.roomAt(x, z)); }

  setShift(n) { this.shift = n; }
  edgeClosed(e) { return isClosed(this.maze.edges[e], this.shift) || (this.locked && this.doorSet.has(e)) || !!this.shut?.has(e); }

  /** Cajas sólidas alrededor de una celda. */
  boxesNear(cx, cy, out = []) {
    const { N, edgeId, inGrid, idx } = this.g;
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
      if (x < 0 || y < 0 || x > N || y > N) continue;
      if (x < N) { const e = edgeId(0, x, y); if (this.edgeClosed(e)) out.push(this.boxes[e]); }
      if (y < N) { const e = edgeId(1, x, y); if (this.edgeClosed(e)) out.push(this.boxes[e]); }
      if (inGrid(x, y)) for (const p of this.propGrid[idx(x, y)]) if (!out.includes(p)) out.push(p);
    }
    for (const w of this.walls) out.push(w);
    return out;
  }

  /** Empuja un círculo fuera de las cajas. Devuelve true si tocó algo. `ghost`: ignora todo menos el borde. */
  resolve(p, r = MOVE.radius, ghost = false) {
    let touched = false;
    if (ghost && this.zones) { if (this.allowed(p.x, p.z)) { p.okx = p.x; p.okz = p.z; } else if (p.okx !== undefined) { p.x = p.okx; p.z = p.okz; } } // sin salir de lo abierto
    if (!ghost) {
      for (let it = 0; it < 3; it++) {
        let any = false;
        const [cx, cy] = this.g.worldToCell(p.x, p.z);
        for (const b of this.boxesNear(cx, cy)) {
          if ((p.y || 0) >= b.h - MOVE.step) continue; // por encima
          const dx = p.x - b.x, dz = p.z - b.z, hx = b.w / 2, hz = b.d / 2;
          const nx = Math.max(-hx, Math.min(hx, dx)), nz = Math.max(-hz, Math.min(hz, dz));
          let ox = dx - nx, oz = dz - nz;
          const d = Math.hypot(ox, oz);
          if (d >= r) continue;
          if (d > 1e-6) { p.x += (ox / d) * (r - d); p.z += (oz / d) * (r - d); }
          else { // centro dentro: salir por el lado más cercano
            const px = hx - Math.abs(dx), pz = hz - Math.abs(dz);
            if (px < pz) p.x += (dx < 0 ? -1 : 1) * (px + r); else p.z += (dz < 0 ? -1 : 1) * (pz + r);
          }
          any = touched = true;
        }
        if (!any) break;
      }
    }
    const lim = this.half - WALL_T / 2 - r;
    p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim, Math.min(lim, p.z));
    return touched;
  }

  floorAt(p, r = MOVE.radius) {
    let f = 0;
    const [cx, cy] = this.g.worldToCell(p.x, p.z);
    for (const b of this.boxesNear(cx, cy)) {
      if (b.h > WALL_H - 1 || p.y < b.h - MOVE.step) continue;
      if (Math.abs(p.x - b.x) < b.w / 2 + r * 0.6 && Math.abs(p.z - b.z) < b.d / 2 + r * 0.6) f = Math.max(f, b.h);
    }
    return f;
  }

  /** Rayo contra muros, props y suelo. d normalizado. Devuelve {t, box, nx, ny, nz}. */
  raycast(o, d, max = 120) {
    const { N, worldToCell, cellToWorld, inGrid, edgeId, idx } = this.g;
    let best = { t: max, box: null, nx: 0, ny: 0, nz: 0 };
    if (d.y < -1e-5) { const t = -o.y / d.y; if (t >= 0 && t < best.t) best = { t, box: 'floor', nx: 0, ny: 1, nz: 0 }; }
    const test = (b) => {
      let t0 = 0, t1 = best.t, ax = -1;
      for (let i = 0; i < 3; i++) {
        const oo = i === 0 ? o.x - b.x : i === 1 ? o.y - b.h / 2 : o.z - b.z;
        const dd = i === 0 ? d.x : i === 1 ? d.y : d.z;
        const h = (i === 0 ? b.w : i === 1 ? b.h : b.d) / 2;
        if (Math.abs(dd) < 1e-9) { if (Math.abs(oo) > h) return; continue; }
        let a = (-h - oo) / dd, c = (h - oo) / dd;
        if (a > c) [a, c] = [c, a];
        if (a > t0) { t0 = a; ax = i; }
        if (c < t1) t1 = c;
        if (t0 > t1) return;
      }
      if (ax < 0 || t0 >= best.t) return;
      best = { t: t0, box: b, nx: ax === 0 ? -Math.sign(d.x) : 0, ny: ax === 1 ? -Math.sign(d.y) : 0, nz: ax === 2 ? -Math.sign(d.z) : 0 };
    };
    for (const w of this.walls) test(w);
    // Recorrido por celdas (DDA)
    let [cx, cy] = worldToCell(o.x, o.z);
    const sx = d.x > 0 ? 1 : -1, sy = d.z > 0 ? 1 : -1;
    const tdx = Math.abs(d.x) < 1e-9 ? Infinity : CELL / Math.abs(d.x), tdy = Math.abs(d.z) < 1e-9 ? Infinity : CELL / Math.abs(d.z);
    const c0 = cellToWorld(cx, cy);
    let tx = Math.abs(d.x) < 1e-9 ? Infinity : (c0.x + sx * CELL / 2 - o.x) / d.x, ty = Math.abs(d.z) < 1e-9 ? Infinity : (c0.z + sy * CELL / 2 - o.z) / d.z;
    for (let i = 0, t = 0; i < N * 3 && t <= best.t + CELL; i++) {
      if (!inGrid(cx, cy)) break;
      for (const e of [edgeId(0, cx, cy), edgeId(0, cx, cy + 1), edgeId(1, cx, cy), edgeId(1, cx + 1, cy)]) if (this.edgeClosed(e)) { const f = this.frames?.get(e); if (f) f.forEach(test); else test(this.boxes[e]); }
      for (const p of this.propGrid[idx(cx, cy)]) test(p);
      if (tx < ty) { t = tx; tx += tdx; cx += sx; } else { t = ty; ty += tdy; cy += sy; }
    }
    return best;
  }

  los(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz);
    if (L < 0.01) return true;
    return this.raycast(a, { x: dx / L, y: dy / L, z: dz / L }, L).t >= L - 0.02;
  }

  // --- Rutas ---
  field(x, z) {
    const c = this.g.idx(...this.g.worldToCell(x, z)), key = c * 2 + (this.shift % 2);
    if (!this.fields.has(key)) {
      if (this.fields.size > 400) this.fields.clear();
      this.fields.set(key, distField(this.maze, c, this.shift, this.shut));
    }
    return this.fields.get(key);
  }
  /** Distancia por pasillos, en metros aproximados. */
  pathDist(a, b) { return this.field(b.x, b.z)[this.g.idx(...this.g.worldToCell(a.x, a.z))] * CELL; }
  /** Puntos (centros de celda) desde a hasta b. */
  path(a, b, maxSteps = 200) {
    const { worldToCell, cellToWorld, inGrid, idx, edgeBetween } = this.g, f = this.field(b.x, b.z), out = [];
    let [x, y] = worldToCell(a.x, a.z), d = f[idx(x, y)];
    while (d > 0 && out.length < maxSteps) {
      let go = null;
      for (let i = 0, k = x * 7 + y * 3; i < 4; i++) { // a igual distancia, sin preferir siempre el norte
        const [dx, dy] = DIRS[(i + k) % 4], nx = x + dx, ny = y + dy;
        if (inGrid(nx, ny) && f[idx(nx, ny)] === d - 1 && !this.edgeClosed(edgeBetween(x, y, nx, ny))) { go = [nx, ny]; break; }
      }
      if (!go) break;
      [x, y] = go; d--; out.push(cellToWorld(x, y));
    }
    out.push({ x: b.x, z: b.z });
    return out;
  }
  roomAt(x, z) { return this.maze.room[this.g.idx(...this.g.worldToCell(x, z))]; }
  /** Donde se compra: las bóvedas o, en Super Maze, el Claro. */
  isShop(x, z) { const r = this.roomAt(x, z); return !!r && this.maze.game !== 'vigil' && (this.maze.game === 'maze' ? r === 'heart' : r.startsWith('vault')); }
  /** Zona sin daño: solo el Claro de Super Maze. */
  isSafe(x, z) { return this.maze.game === 'maze' && this.roomAt(x, z) === 'heart'; }

  /** Umbral (Vesper): punto al otro lado del muro que miras, o null. */
  phaseTarget(p, yaw, reach, depth) {
    const d = dirFrom(yaw), hit = this.raycast({ x: p.x, y: 1, z: p.z }, d, reach);
    if (!hit.box) return null;
    for (let t = hit.t + 0.5; t < hit.t + depth; t += 0.2) {
      const q = { x: p.x + d.x * t, y: 0, z: p.z + d.z * t }, r = { ...q };
      if (Math.abs(q.x) > this.half - 0.7 || Math.abs(q.z) > this.half - 0.7) return null;
      this.resolve(r);
      if (!this.allowed(r.x, r.z)) return null;
      if (Math.hypot(r.x - q.x, r.z - q.z) < 0.05) return r;
    }
    return null;
  }

  /** Bastión (Brann): caja que corta el pasillo delante del jugador. */
  bastionBox(p, yaw, dist) {
    const d = dirFrom(yaw), alongX = Math.abs(d.x) > Math.abs(d.z);
    const hit = this.raycast({ x: p.x, y: 1, z: p.z }, alongX ? { x: Math.sign(d.x), y: 0, z: 0 } : { x: 0, y: 0, z: Math.sign(d.z) }, dist);
    const t = Math.max(1.1, Math.min(dist, hit.t - 0.3));
    const x = p.x + (alongX ? Math.sign(d.x) * t : 0), z = p.z + (alongX ? 0 : Math.sign(d.z) * t);
    const c = this.g.cellToWorld(...this.g.worldToCell(x, z));
    return alongX ? { x, z: c.z, w: 0.6, d: CELL, h: 3.6 } : { x: c.x, z, w: CELL, d: 0.6, h: 3.6 };
  }
}
