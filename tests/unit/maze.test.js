import { describe, it, expect } from 'vitest';
import { generateMaze, distField, edgeInfo, edgeBetween, isClosed, inGrid, idx, worldToCell, OPEN, WALL, DIRS } from '../../src/core/maze.js';
import { World } from '../../src/core/world.js';
import { N, CELL, HALF, MOVE } from '../../src/core/config.js';

const SEEDS = Array.from({ length: 60 }, (_, i) => (i * 2654435761 + 17) >>> 0);
const mazes = SEEDS.map(generateMaze);
const rot = (x, y) => [N - 1 - y, x];

describe('laberinto', () => {
  it('misma semilla, mismo laberinto; distinta semilla, distinto', () => {
    expect([...generateMaze(SEEDS[3]).edges]).toEqual([...mazes[3].edges]);
    expect([...mazes[4].edges]).not.toEqual([...mazes[3].edges]);
  });
  it('tiene simetría de 90° en todas las aristas y objetos', () => {
    for (const m of mazes) {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [dx, dy] of DIRS) {
        if (!inGrid(x + dx, y + dy)) continue;
        const a = rot(x, y), b = rot(x + dx, y + dy);
        if (m.edges[edgeBetween(x, y, x + dx, y + dy)] !== m.edges[edgeBetween(...a, ...b)]) throw new Error(`semilla ${m.seed}: arista ${x},${y}`);
      }
      for (const list of [m.props, m.pickups, m.sigilHomes, m.spawns]) for (const o of list)
        expect(list.some((q) => Math.hypot(q.x + o.z, q.z - o.x) < 1e-6)).toBe(true);
    }
  });
  it('todo es alcanzable en los dos estados del laberinto y las distancias son justas', () => {
    for (const m of mazes) for (const s of [0, 1]) {
      expect(distField(m, 0, s).every((v) => v >= 0)).toBe(true);
      const w = new World(m); w.setShift(s);
      const toHeart = m.vaults.map((v, i) => distField(m, idx(...worldToCell(Math.sign(v.x) * (HALF - 1), Math.sign(v.z) * (HALF - 1))), s)[idx(8, 8)]);
      expect(new Set(toHeart).size).toBe(1);
    }
  });
  it('salas del tamaño y número previstos, con sus puertas', () => {
    for (const m of mazes) {
      expect(m.vaults.length).toBe(4); expect(m.shrines.length).toBe(4); expect(m.gates.length).toBe(4);
      expect([m.heart.w, m.heart.d]).toEqual([5 * CELL, 5 * CELL]);
      for (const r of m.rooms) {
        let doors = 0;
        for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) for (const [dx, dy] of DIRS) {
          const nx = x + dx, ny = y + dy;
          if (!inGrid(nx, ny)) continue;
          const e = m.edges[edgeBetween(x, y, nx, ny)];
          if (m.room[idx(nx, ny)] === r.id) expect(e).toBe(OPEN); else if (e !== WALL) doors++;
        }
        expect(doors).toBe(r.kind === 'heart' ? 8 : r.kind === 'shrine' ? 3 : 2);
      }
      expect(m.vaultDoors.length).toBe(8);
    }
  });
  it('los turnos mueven muros y el borde exterior siempre está cerrado', () => {
    for (const m of mazes) {
      expect(m.shifters.length).toBeGreaterThanOrEqual(40);
      const diff = m.shifters.filter((e) => isClosed(m.edges[e], 0) !== isClosed(m.edges[e], 1)).length;
      expect(diff).toBe(m.shifters.length);
      for (const e of m.shifters) { const i = edgeInfo(e); expect(i.x < N && i.y < N).toBe(true); }
      for (let i = 0; i < N; i++) { expect(m.edges[edgeBetween(i, 0, i, -1)]).toBe(WALL); expect(m.edges[edgeBetween(i, N - 1, i, N)]).toBe(WALL); }
    }
  });
  it('apariciones, sigilos, viales y portales quedan fuera de los muros', () => {
    for (const m of mazes) for (const s of [0, 1]) {
      const w = new World(m); w.setShift(s);
      for (const o of [...m.spawns, ...m.sigilHomes, ...m.pickups, ...m.gates.map((g) => ({ x: g.px, z: g.pz }))]) {
        const q = { x: o.x, y: 0, z: o.z }; w.resolve(q, MOVE.radius);
        expect(Math.hypot(q.x - o.x, q.z - o.z)).toBeLessThan(1e-6);
      }
    }
  });
});
