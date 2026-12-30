import { describe, it, expect } from 'vitest';
import { Gun, rayBody, resolveShot, falloff } from '../../src/core/gun.js';
import { World, dirFrom } from '../../src/core/world.js';
import { generateMaze } from '../../src/core/maze.js';
import { WEAPONS } from '../../src/core/config.js';
import { makeRng } from '../../src/core/rng.js';

const world = new World(generateMaze(4)), eye = { x: 0, y: 1.62, z: -14 };
describe('arma', () => {
  it('cadencia, cargador y recarga', () => {
    for (const id in WEAPONS) {
      const g = new Gun(id), w = WEAPONS[id]; g.update(0.35 + 1e-9);
      let n = 0, t = 0;
      while (g.ammo > 0) { if (g.canFire()) { g.fire(0, 0, 0); n++; } g.update(0.001); t += 0.001; }
      expect(n).toBe(w.mag); expect(t).toBeGreaterThan((w.mag - 1) * 60 / w.rpm - 0.01); expect(t).toBeLessThan((w.mag - 1) * 60 / w.rpm + 0.1);
      expect(g.canFire()).toBe(false); g.reload(); g.update(w.reload - 0.05); expect(g.ammo).toBe(0); g.update(0.06); expect(g.ammo).toBe(w.mag);
      expect(g.reload()).toBe(false);
    }
  });
  it('cada arma recuerda sus balas al cambiar', () => { const g = new Gun('pulse'); g.fire(0, 0, 0); g.set('wasp'); g.set('pulse'); expect(g.ammo).toBe(WEAPONS.pulse.mag - 1); });
  it('la dispersión respeta su cono y apuntar ayuda', () => {
    const g = new Gun('thunder'), r = makeRng(1), f = dirFrom(0.5, 0.1);
    for (const d of Array.from({ length: 20 }, () => g.fire(0.5, 0.1, 0.06, r.next)).flat()) expect(Math.acos(Math.min(1, d.x * f.x + d.y * f.y + d.z * f.z))).toBeLessThan(0.0605);
    for (const id in WEAPONS) expect(new Gun(id).spread(true, 0)).toBeLessThan(new Gun(id).spread(false, 0));
  });
  it('cuerpo, cabeza y fallo', () => {
    const at = (y) => { const p = { x: 0, y: 0, z: -24 }; return rayBody(eye, dirFrom(0, Math.atan2(y - eye.y, 10)), p); };
    expect(at(1).head).toBe(false); expect(at(1.6).head).toBe(true); expect(at(2.2)).toBe(null);
    const low = (y) => rayBody(eye, dirFrom(0, Math.atan2(y - eye.y, 10)), { x: 0, y: 0, z: -24, low: true }); // agachado ofrece menos blanco
    expect(low(0.6).head).toBe(false); expect(low(1.08).head).toBe(true); expect(low(1.35)).toBe(null);
    expect(rayBody(eye, dirFrom(Math.PI), { x: 0, y: 0, z: -24 })).toBe(null);
  });
  it('el primero en la línea recibe el tiro y los muros paran', () => {
    const a = { id: 'a', x: 0, y: 0, z: -20 }, b = { id: 'b', x: 0, y: 0, z: -25 }, d = dirFrom(0, -0.04);
    expect(resolveShot(world, eye, [d], [b, a]).hits[0].id).toBe('a');
    const side = resolveShot(world, eye, [dirFrom(Math.PI / 2)], [{ id: 'c', x: -40, y: 0, z: -14 }]);
    expect(side.hits.length).toBe(0); expect(side.ends[0].k).toBe('wall');
    const all = resolveShot(world, eye, Array(8).fill(d), [a]); expect(all.hits[0].n).toBe(8);
    world.walls = [{ id: 'e9', x: 0, z: -17, w: 5, d: 0.6, h: 3.6 }];
    expect(resolveShot(world, eye, [d], [a]).hits[0].id).toBe('e9'); world.walls = [];
  });
  it('caída de daño con la distancia', () => { for (const w of Object.values(WEAPONS)) { expect(falloff(w, 0)).toBe(1); expect(falloff(w, 999)).toBe(w.minMul); expect(falloff(w, (w.near + w.far) / 2)).toBeCloseTo((1 + w.minMul) / 2); } });
});
