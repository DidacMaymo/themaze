// La Vigilia: plano del santuario y consultas que comparten host, bots, HUD y render.
// El plano es fijo (aprenderlo es parte del juego); con la semilla cambian los muros móviles, el pedestal de la urna y poco más.
import { VIGIL, PERKS, WEAPONS, FORGED } from './config.js';
import { makeRng } from './rng.js';
import { OPEN, WALL, SHIFT_A, SHIFT_B, DIRS, makeGrid } from './maze.js';

const G = makeGrid(VIGIL.n), { N, EDGE_COUNT, idx, inGrid, cellToWorld, edgeId, edgeBetween } = G;
export const ZONES = { A: 'El Umbral', B: 'Galería de las Máscaras', C: 'El Telar', D: 'Los Baños', E: 'El Oráculo', F: 'La Fragua', H: 'El Corazón' };
// El borde es «el Afuera»: de ahí vienen los Perdidos
const PLAN = [
  '.............',
  '.DDDDEEEEFFF.',
  '.DDDDEEEEFFF.',
  '.DDDDEEEEFFF.',
  '.BBBHHHHHCCC.',
  '.BBBHHHHHCCC.',
  '.BBBHHHHHCCC.',
  '.BBBHHHHHCCC.',
  '.BBBAAAAACCC.',
  '.BBBAAAAACCC.',
  '.BBBAAAAACCC.',
  '.BBBAAAAACCC.',
  '.............',
];
const N_ = 0, E_ = 1, S_ = 2, W_ = 3; // índices de DIRS
const DOORS = [[3, 9, E_, 550], [8, 10, E_, 550], [6, 8, N_, 1300], [2, 4, N_, 850], [10, 4, N_, 850], [4, 2, E_, 1050], [8, 2, E_, 1050], [6, 4, N_, 1200]];
const CRACKS = [[4, 11, S_], [6, 11, S_], [8, 11, S_], [1, 5, W_], [1, 9, W_], [2, 11, S_], [11, 5, E_], [11, 9, E_], [10, 11, S_], [1, 2, W_], [3, 1, N_], [5, 1, N_], [8, 1, N_], [10, 1, N_], [11, 3, E_]];
const GRAVES = [[6, 9], [2, 7], [10, 7], [3, 3], [7, 2], [10, 2], [4, 7], [6, 5], [8, 6]];
/** Muros sueltos: [x, y, dirección, tipo]. Cada par A/B deja siempre un paso abierto. */
const INNER = [
  [1, 7, N_, 'W'], [2, 7, N_, 'a'], [3, 7, N_, 'b'], [11, 7, N_, 'W'], [10, 7, N_, 'b'], [9, 7, N_, 'a'],
  [3, 5, W_, 'W'], [10, 5, W_, 'W'], [2, 10, N_, 'W'], [10, 10, E_, 'W'], [6, 10, W_, 'a'], [7, 10, E_, 'b'],
  [5, 6, N_, 'a'], [7, 6, N_, 'b'], [3, 2, W_, 'W'], [7, 1, W_, 'a'], [6, 3, W_, 'b'], [11, 2, N_, 'W'],
];
const STATIONS = [
  ['wall', 8, 8, E_, 'thunder'], ['wall', 1, 6, W_, 'wasp'], ['wall', 11, 6, E_, 'wasp'], ['wall', 2, 1, N_, 'needle'], ['wall', 8, 3, S_, 'reaper'],
  ['altar', 4, 8, W_, 'seed'], ['altar', 11, 11, E_, 'hermes'], ['altar', 1, 11, W_, 'bronze'], ['altar', 8, 5, E_, 'lion'], ['altar', 5, 3, S_, 'aegis'],
  ['forge', 4, 6, W_], ['flame', 6, 1, N_],
];
const PLINTHS = [[1, 3, W_], [9, 1, N_], [9, 4, N_], [8, 7, S_]];

export function generateVigil(seed) {
  const rng = makeRng(seed ^ 0x71c9), room = new Array(N * N), edges = new Uint8Array(EDGE_COUNT).fill(WALL), zone = (x, y) => PLAN[y][x];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    room[idx(x, y)] = zone(x, y);
    for (const [dx, dy] of [[1, 0], [0, 1]]) if (inGrid(x + dx, y + dy) && zone(x, y) === zone(x + dx, y + dy)) edges[edgeBetween(x, y, x + dx, y + dy)] = OPEN;
  }
  const edgeOf = (x, y, d) => edgeBetween(x, y, x + DIRS[d][0], y + DIRS[d][1]);
  const flip = rng.chance(0.5); // qué mitad de los muros móviles empieza en pie
  for (const [x, y, d, k] of INNER) edges[edgeOf(x, y, d)] = k === 'W' ? WALL : (k === 'a') === flip ? SHIFT_A : SHIFT_B;
  /** Punto pegado al muro `d` de la celda, mirando hacia dentro. */
  const spot = (x, y, d, off) => { const c = cellToWorld(x, y), [dx, dz] = DIRS[d]; return { x: c.x + dx * off, z: c.z + dz * off, yaw: Math.atan2(dx, dz), nx: -dx, nz: -dz }; };
  const doors = DOORS.map(([x, y, d, price], i) => { const e = edgeOf(x, y, d); edges[e] = OPEN; return { id: 'd' + i, i, e, price, ...G.edgeWorld(e), zones: [zone(x, y), zone(x + DIRS[d][0], y + DIRS[d][1])] }; });
  const cracks = CRACKS.map(([x, y, d], i) => {
    const e = edgeOf(x, y, d), [dx, dz] = DIRS[d], w = G.edgeWorld(e); edges[e] = OPEN;
    return { id: 'c' + i, i, e, x: w.x, z: w.z, axis: w.axis, nx: -dx, nz: -dz, zone: zone(x, y), out: { x: w.x + dx * 0.95, z: w.z + dz * 0.95 }, in: { x: w.x - dx * 1.1, z: w.z - dz * 1.1 } };
  });
  const stations = STATIONS.map(([kind, x, y, d, item], i) => ({ id: 's' + i, kind, item, zone: zone(x, y), ...spot(x, y, d, 2.02) }));
  const plinths = PLINTHS.map(([x, y, d], i) => ({ id: 'u' + i, kind: 'urn', i, zone: zone(x, y), ...spot(x, y, d, 1.75) }));
  const shifters = []; for (let e = 0; e < EDGE_COUNT; e++) if (edges[e] >= SHIFT_A) shifters.push(e);
  for (let i = 0; i <= N; i++) { edges[edgeId(0, N, i)] = OPEN; edges[edgeId(1, i, N)] = OPEN; }
  const pillar = (x, z, s = 1.4) => ({ x, z, w: s, d: s, h: 4.6, kind: 'pillar' }), crate = (x, z, w, d) => ({ x, z, w, d, h: 1.15, kind: 'crate' });
  return {
    seed, n: N, g: G, game: 'vigil', room, rooms: [], edges, vaultDoors: [], vaults: [], shrines: [], lairs: [], gates: [], heart: { x: 0, z: -2.5 }, sigilHomes: [], pickups: [], hazards: [], shifters,
    doors, cracks, stations, plinths, urnAt: rng.int(plinths.length - 1), graves: GRAVES.map(([x, y]) => ({ ...cellToWorld(x, y), zone: zone(x, y) })),
    spawns: [[-2, 12], [2, 12], [-2, 15], [2, 15]].map(([x, z]) => ({ x, z, yaw: 0 })),
    props: [pillar(-6.5, 17.5), pillar(6.5, 17.5), crate(0, 20, 2.6, 0.9), pillar(-6, -7), pillar(6, 2), pillar(-20, 10.4), pillar(20, 10.4), crate(-20, -2.5, 0.9, 2.4), crate(20, -2.5, 0.9, 2.4), pillar(-17.4, -20), pillar(3, -20.4), pillar(20, -17.6, 1.2)],
  };
}

/** Lo que `p` puede hacer donde está: {kind, id, price, name, can, why, hold} o null. `S`: snapshot (o lo mismo en el host). */
export function offerAt(S, maze, p) {
  const V = S.vigil; if (!V || !p?.alive || p.down > 0) return null;
  const R = VIGIL.reach, d = (o) => Math.hypot(o.x - p.x, o.z - p.z), pay = (o) => ({ ...o, can: !o.why && p.money >= o.price, why: o.why || (p.money < o.price ? 'Te faltan óbolos' : '') });
  // Primero, lo que salva la partida
  const ally = S.players.filter((o) => o.id !== p.id && o.alive && o.down > 0 && d(o) < 1.9).sort((a, b) => d(a) - d(b))[0];
  if (ally) return { kind: 'raise', id: ally.id, name: ally.name, price: 0, can: true, hold: true };
  for (const c of maze.cracks) if (V.cracks[c.i] < VIGIL.planks && d(c) < 2 && (p.x - c.x) * c.nx + (p.z - c.z) * c.nz > 0) return { kind: 'crack', id: c.id, i: c.i, price: 0, can: true, hold: true };
  for (const s of maze.doors) if (!V.doors[s.i] && d(s) < 2.6) return pay({ kind: 'door', id: s.id, i: s.i, price: s.price, zones: s.zones });
  const u = maze.plinths[V.urn.at];
  if (d(u) < R) {
    if (V.urn.st === 0) return pay({ kind: 'urn', id: u.id, price: VIGIL.urn.price });
    if (V.urn.st === 2 && V.urn.by === p.id) return { kind: 'take', id: u.id, item: V.urn.item, price: 0, can: true };
    return null;
  }
  const s = maze.stations.filter((o) => d(o) < R).sort((a, b) => d(a) - d(b))[0];
  if (!s) return null;
  const dark = V.flame ? '' : 'Falta prender la Llama';
  if (s.kind === 'wall') {
    const w = WEAPONS[s.item], full = VIGIL.walls[s.item];
    return p.primary === s.item ? pay({ kind: 'ammo', id: s.id, item: s.item, price: Math.round(full * (p.forged.primary ? VIGIL.forgedAmmo : VIGIL.ammo) / 10) * 10, name: w.name }) : pay({ kind: 'weapon', id: s.id, item: s.item, price: full, name: w.name });
  }
  if (s.kind === 'flame') return V.flame ? null : { kind: 'flame', id: s.id, price: 0, can: true };
  if (s.kind === 'altar') return p.perks.includes(s.item) ? null : pay({ kind: 'altar', id: s.id, item: s.item, price: PERKS[s.item].price, why: dark });
  const slot = p.weapon === 'pulse' ? 'pulse' : 'primary';
  return p.forged[slot] ? null : pay({ kind: 'forge', id: s.id, slot, item: p.weapon, name: FORGED[p.weapon], price: VIGIL.forge.price, why: dark });
}
/** Nombre del arma, forjada o no. */
export const gunName = (p, id) => (p.forged?.[id === 'pulse' ? 'pulse' : 'primary'] ? FORGED[id] : WEAPONS[id].name);
/** Número de oleada en romanos. */
export const roman = (n) => { let s = ''; for (const [v, k] of [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += k; n -= v; } return s; };
export const inside = (maze, x, z) => maze.room[idx(...G.worldToCell(x, z))] !== '.';

