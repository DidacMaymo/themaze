import { describe, it, expect } from 'vitest';
import { generateMaze } from '../../src/core/maze.js';
import { World, dirFrom, dist2d } from '../../src/core/world.js';
import { makeBody, stepBody, startDash, speedMul } from '../../src/core/body.js';
import { makeRng } from '../../src/core/rng.js';
import { HALF, MOVE, CHARS, WALL_T, RULES } from '../../src/core/config.js';

const world = (seed, shift = 0) => { const w = new World(generateMaze(seed)); w.setShift(shift); return w; };
const solids = (w) => { const out = []; for (let e = 0; e < w.boxes.length; e++) if (w.edgeClosed(e)) out.push(w.boxes[e]); return [...out, ...w.maze.props, ...w.walls]; };
const lim = HALF - WALL_T / 2 - MOVE.radius;
const spot = (w, r) => { const p = { x: r.range(-lim, lim), y: 0, z: r.range(-lim, lim) }; w.resolve(p); w.resolve(p); return p; };
/** Cuánto se mete un círculo en el sólido más cercano. */
const inside = (w, p) => Math.max(0, ...solids(w).filter((b) => (p.y || 0) < b.h - MOVE.step).map((b) => {
  const dx = Math.max(0, Math.abs(p.x - b.x) - b.w / 2), dz = Math.max(0, Math.abs(p.z - b.z) - b.d / 2);
  return MOVE.radius - Math.hypot(dx, dz);
}));

describe('mundo', () => {
  it('raycast coincide con la fuerza bruta', () => {
    const r = makeRng(5);
    for (let s = 1; s <= 6; s++) {
      const w = world(s * 91, s % 2), all = solids(w);
      for (let i = 0; i < 150; i++) {
        const p = spot(w, r), o = { x: p.x, y: r.range(0.2, 3), z: p.z }, d = dirFrom(r.range(-3.14, 3.14), r.range(-0.3, 0.3));
        let t = d.y < 0 ? -o.y / d.y : 120;
        for (const b of all) {
          let a = 0, c = 1e9;
          for (const [oo, dd, h] of [[o.x - b.x, d.x, b.w / 2], [o.y - b.h / 2, d.y, b.h / 2], [o.z - b.z, d.z, b.d / 2]]) { const u = (-h - oo) / dd, v = (h - oo) / dd; a = Math.max(a, Math.min(u, v)); c = Math.min(c, Math.max(u, v)); }
          if (a <= c && a > 0) t = Math.min(t, a);
        }
        const g = w.raycast(o, d);
        expect(Math.abs(g.t - Math.min(t, 120))).toBeLessThan(1e-4);
      }
    }
  });
  it('nunca deja un cuerpo dentro de un muro', () => {
    const r = makeRng(9); let bad = 0;
    for (let s = 1; s <= 5; s++) { const w = world(s, s % 2); for (let i = 0; i < 200; i++) if (inside(w, spot(w, r)) > 0.02) bad++; }
    expect(bad).toBe(0);
  });
  it('un muro que se alza sobre un cuerpo lo expulsa', () => {
    const w = world(33);
    for (const e of w.maze.shifters) { const b = w.boxes[e], body = makeBody(b.x, b.z); for (const n of [0, 1]) { w.setShift(n); stepBody(w, body, {}, 1 / 60); stepBody(w, body, {}, 1 / 60); expect(inside(w, body)).toBeLessThan(0.02); } }
  });
  it('Umbral cae siempre en suelo libre, al otro lado y dentro del mapa', () => {
    const r = makeRng(3), w = world(77), K = CHARS.vesper.q; let n = 0;
    for (let i = 0; i < 400; i++) {
      const p = spot(w, r), yaw = r.range(-3.14, 3.14), t = w.phaseTarget(p, yaw, K.reach, K.depth);
      if (!t) continue;
      n++; expect(inside(w, t)).toBeLessThan(0.06); expect(Math.abs(t.x)).toBeLessThan(HALF); expect(Math.abs(t.z)).toBeLessThan(HALF);
      expect(dist2d(p, t)).toBeLessThan(K.reach + K.depth + 0.1);
    }
    expect(n).toBeGreaterThan(80);
  });
  it('el Bastión corta el pasillo: ni se ve ni se pasa', () => {
    const w = world(12), p = { x: 0, y: 0, z: -20 }, yaw = 0; // galería fija
    const b = w.bastionBox(p, yaw, CHARS.brann.q.dist);
    expect(w.los({ x: 0, y: 1.6, z: -18 }, { x: 0, y: 1.6, z: -27 })).toBe(true);
    w.walls = [{ id: 'e1', ...b }];
    expect(w.los({ x: 0, y: 1.6, z: -18 }, { x: 0, y: 1.6, z: -27 })).toBe(false);
    const body = makeBody(0, -20);
    for (let i = 0; i < 120; i++) stepBody(w, body, { mz: 1, mx: Math.sin(i / 9) }, 1 / 60);
    expect(body.z).toBeGreaterThan(b.z);
  });
  it('la ruta lleva de verdad de un punto a otro', () => {
    const r = makeRng(1), w = world(8);
    for (let i = 0; i < 40; i++) { const a = spot(w, r), b = spot(w, r), path = w.path(a, b); expect(dist2d(path.at(-1), b)).toBeLessThan(1e-9); expect(path.length).toBe(w.pathDist(a, b) / 5 + 1); }
  });
});

describe('cuerpo', () => {
  const open = () => world(4); // galería norte: recta y despejada de z = −13 a −32
  it('velocidades: correr, andar, apuntar y multiplicadores', () => {
    const w = open();
    for (const [inp, v] of [[{ mz: 1 }, MOVE.speed], [{ mz: 1, mx: 1 }, MOVE.speed], [{ mz: 1, walk: true }, MOVE.walk], [{ mz: 1, ads: true }, MOVE.ads]]) {
      const b = makeBody(0, -14); for (let i = 0; i < 25; i++) stepBody(w, b, inp, 1 / 60);
      expect(Math.hypot(b.vx, b.vz)).toBeGreaterThan(v * 0.93); expect(Math.hypot(b.vx, b.vz)).toBeLessThan(v * 1.001);
    }
    expect(speedMul({ weapon: 'pulse', sigils: 3, fx: {} })).toBeCloseTo(1 - 3 * RULES.carrierSlow);
    expect(speedMul({ weapon: 'pulse', sigils: 0, fx: { root: 1, over: 2 } })).toBe(0);
  });
  it('la velocidad no depende de los fotogramas por segundo', () => {
    const w = open(), run = (dt) => { const b = makeBody(0, -13); for (let t = 0; t < 2 - 1e-9; t += dt) stepBody(w, b, { mz: 1 }, dt); return b.z; };
    expect(Math.abs(run(1 / 144) - run(1 / 30))).toBeLessThan(0.5);
  });
  it('no atraviesa muros ni embistiendo ni a 5 fps', () => {
    const r = makeRng(21);
    for (let s = 1; s <= 4; s++) {
      const w = world(s * 7);
      for (let i = 0; i < 60; i++) {
        const p = spot(w, r), b = makeBody(p.x, p.z, r.range(-3.14, 3.14)), dt = r.pick([1 / 144, 1 / 60, 1 / 20, 1 / 5]);
        if (i % 2) startDash(b, { mz: 1 });
        for (let k = 0; k < 8; k++) {
          const a = { x: b.x, z: b.z }; stepBody(w, b, { mz: 1 }, dt);
          const L = dist2d(a, b); if (L < 0.01) continue;
          // sin saltos de un lado a otro de un muro: hay camino corto entre antes y después
          expect(w.pathDist(a, b)).toBeLessThanOrEqual(L + 15);
          expect(inside(w, b)).toBeLessThan(0.06);
        }
      }
    }
  });
  it('la embestida recorre su distancia', () => {
    const b = makeBody(0, -14); startDash(b, {}); while (b.dash) stepBody(open(), b, {}, 1 / 60);
    expect(-14 - b.z).toBeCloseTo(CHARS.kite.q.dist, 1);
  });
  it('se sube a una caja saltando, no andando', () => {
    const w = open(), c = w.maze.props.find((p) => p.kind === 'crate' && p.x === 0 && p.z > 0);
    const go = (jump) => { const b = makeBody(0, c.z - 2.2, Math.PI); let top = 0; for (let i = 0; i < 70; i++) { stepBody(w, b, { mz: 1, jump: jump && i > 6 }, 1 / 60); if (b.onGround) top = Math.max(top, b.y); } return top; };
    expect(go(false)).toBe(0); expect(go(true)).toBeCloseTo(c.h, 2);
  });
});
