// Generador del Super Maze: 29×29, sin simetría, una sola salida y muros que cambian de sitio.
// Todos nacen en el Claro (centro), así que es justo aunque el laberinto no sea simétrico.
import { CELL, MAZE } from './config.js';
import { makeRng } from './rng.js';
import { generateVigil } from './vigil.js';
import { OPEN, WALL, SHIFT_A, SHIFT_B, DIRS, makeGrid, distField, generateMaze, isClosed } from './maze.js';

const G = makeGrid(MAZE.n);
const { N, C, EDGE_COUNT, idx, cellOf, inGrid, cellToWorld, edgeId, edgeBetween } = G;

/** Laberinto de una ronda según el modo de juego. */
export const makeMaze = (seed, game) => (game === 'vigil' ? generateVigil(seed) : game === 'maze' ? generateSuperMaze(seed) : generateMaze(seed));

export function generateSuperMaze(seed) {
  for (let a = 0; a < 400; a++) {
    const m = tryGenerate((seed + a * 7919) >>> 0);
    if (m) { m.seed = seed; return m; }
  }
  throw new Error('No se pudo generar el Super Maze ' + seed);
}

function tryGenerate(seed) {
  const rng = makeRng(seed ^ 0x3a7e), room = new Array(N * N).fill(null), rooms = [];
  const addRoom = (id, kind, i, x0, y0, x1, y1) => {
    const c = cellToWorld((x0 + x1) / 2, (y0 + y1) / 2), r = { id, kind, i, x0, y0, x1, y1, x: c.x, z: c.z, w: (x1 - x0 + 1) * CELL, d: (y1 - y0 + 1) * CELL };
    rooms.push(r); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) room[idx(x, y)] = id;
    return r;
  };
  const at = (x, y) => room[idx(x, y)];
  const heart = addRoom('heart', 'heart', 0, C - 2, C - 2, C + 2, C + 2);
  // Una guarida de jefe por cuadrante (NO, NE, SE, SO)
  const far = N - 9, lairs = [[2, 2], [far, 2], [far, far], [2, far]].map(([x, y], i) => { const x0 = x + rng.int(5), y0 = y + rng.int(5); return addRoom('lair' + i, 'lair', i, x0, y0, x0 + 2, y0 + 2); });
  // La única salida, en un punto cualquiera del borde
  const side = rng.int(4), o = 1 + rng.int(N - 4), [nx, nz] = [[0, 1], [-1, 0], [0, -1], [1, 0]][side];
  const gate = side === 0 ? addRoom('gate0', 'gate', 0, o, 0, o + 2, 1) : side === 1 ? addRoom('gate0', 'gate', 0, N - 2, o, N - 1, o + 2)
    : side === 2 ? addRoom('gate0', 'gate', 0, o, N - 2, o + 2, N - 1) : addRoom('gate0', 'gate', 0, 0, o, 1, o + 2);
  Object.assign(gate, { nx, nz, px: gate.x - nx * 3.6, pz: gate.z - nz * 3.6 });

  const edges = new Uint8Array(EDGE_COUNT).fill(WALL), cells = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!at(x, y)) cells.push([x, y]);
    for (const [dx, dy] of [[1, 0], [0, 1]]) if (inGrid(x + dx, y + dy) && at(x, y) && at(x, y) === at(x + dx, y + dy)) edges[edgeBetween(x, y, x + dx, y + dy)] = OPEN;
  }
  const maze = { seed, n: N, g: G, game: 'maze', room, rooms, edges };
  const free = (x, y) => inGrid(x, y) && !at(x, y);

  // Árbol de pasillos
  const seen = new Uint8Array(N * N), stack = [rng.pick(cells)]; seen[idx(...stack[0])] = 1; let n = 1;
  while (stack.length) {
    const k = rng.chance(0.78) ? stack.length - 1 : rng.int(stack.length), [x, y] = stack[k];
    const opts = DIRS.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => free(a, b) && !seen[idx(a, b)]);
    if (!opts.length) { stack.splice(k, 1); continue; }
    const q = rng.pick(opts); seen[idx(...q)] = 1; n++; edges[edgeBetween(x, y, ...q)] = OPEN; stack.push(q);
  }
  if (n < cells.length) return null;

  // Puertas de las salas
  const doors = (r, want, perSide) => {
    const cand = [], out = [];
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) DIRS.forEach(([dx, dy], s) => { if (free(x + dx, y + dy)) cand.push({ e: edgeBetween(x, y, x + dx, y + dy), x: x + dx, y: y + dy, s }); });
    for (const c of rng.shuffle(cand)) {
      if (out.length >= want) break;
      if (out.filter((q) => q.s === c.s).length >= perSide || out.some((q) => Math.abs(q.x - c.x) + Math.abs(q.y - c.y) < 2)) continue;
      out.push(c); edges[c.e] = OPEN;
    }
    return out.length === want ? out : null;
  };
  const hd = doors(heart, 8, 2);
  if (!hd || lairs.some((l) => !doors(l, 2, 1)) || !doors(gate, 2, 1)) return null;

  const degree = (x, y) => DIRS.reduce((s, [dx, dy]) => s + (inGrid(x + dx, y + dy) && edges[edgeBetween(x, y, x + dx, y + dy)] === OPEN ? 1 : 0), 0);
  const wallsOf = ([x, y]) => DIRS.map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => free(a, b) && edges[edgeBetween(x, y, a, b)] === WALL);
  // Trenzado: quedan callejones (aquí perderse es el juego), pero no todos
  for (const c of rng.shuffle([...cells])) if (degree(...c) === 1 && rng.chance(MAZE.braid)) { const w = wallsOf(c); if (w.length) edges[edgeBetween(...c, ...rng.pick(w))] = OPEN; }

  // Muros móviles: por cada muro que se abre, se cierra otro del mismo bucle. Así nunca queda nada aislado
  let swaps = 0;
  for (let t = 0; t < MAZE.swaps * 4 && swaps < MAZE.swaps; t++) {
    const a = rng.pick(cells), w = wallsOf(a); if (!w.length) continue;
    const b = rng.pick(w), e = edgeBetween(...a, ...b), d = distField(maze, idx(...b), 1);
    let [x, y] = a, left = d[idx(x, y)]; if (left < 8) continue; // bucles cortos no cambian nada
    const loop = [];
    while (left > 0) { const q = DIRS.map(([dx, dy]) => [x + dx, y + dy]).find(([p, r]) => inGrid(p, r) && d[idx(p, r)] === left - 1 && !isClosed(edges[edgeBetween(x, y, p, r)], 1)); const f = edgeBetween(x, y, ...q); if (edges[f] === OPEN && !at(x, y) && !at(...q)) loop.push(f); [x, y] = q; left--; }
    if (!loop.length) continue;
    edges[e] = SHIFT_B; edges[rng.pick(loop)] = SHIFT_A; swaps++;
  }
  if (swaps < MAZE.swaps * 0.8) return null;
  // La salida tiene que estar lejos en los dos estados
  const from = idx(C, C), out = idx(...G.worldToCell(gate.px, gate.pz));
  for (const s of [0, 1]) { const d = distField(maze, from, s); if (d.some((v) => v < 0) || d[out] < MAZE.minPath) return null; }

  maze.shifters = []; for (let e = 0; e < EDGE_COUNT; e++) if (edges[e] >= SHIFT_A) maze.shifters.push(e);
  for (let i = 0; i <= N; i++) { edges[edgeId(0, N, i)] = OPEN; edges[edgeId(1, i, N)] = OPEN; }
  Object.assign(maze, { vaultDoors: hd.map((d) => d.e), vaults: [], shrines: [], lairs, gates: [gate], heart, sigilHomes: [] });
  maze.spawns = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ({ x: x * 9.2, z: z * 9.2, yaw: Math.atan2(x, z) + 0.42 })); // hacia el interior del Claro, sin el pilar delante
  maze.props = props(maze);

  // Viales en callejones; trampas en pasillos, nunca pegadas a una sala ni entre sí
  const near = distField(maze, cells.length ? room.flatMap((r, i) => (r ? [i] : [])) : [], 0);
  const ends = rng.shuffle(cells.filter((c) => degree(...c) === 1)); maze.pickups = [];
  const spread = (list, c, d) => list.every((q) => Math.abs(q[0] - c[0]) + Math.abs(q[1] - c[1]) >= d);
  const picks = []; for (const c of [...ends, ...rng.shuffle([...cells])]) if (picks.length < 14 && spread(picks, c, 4) && near[idx(...c)] > 1) picks.push(c);
  maze.pickups = picks.map((c) => ({ kind: 'health', ...cellToWorld(...c) }));
  maze.hazards = []; const used = [];
  for (const c of rng.shuffle([...cells])) {
    if (used.length >= MAZE.spikes + MAZE.saws) break;
    if (near[idx(...c)] < 2 || !spread(picks, c, 1) || !spread(used, c, 3)) continue;
    const saw = used.length < MAZE.saws, ns = edges[edgeBetween(...c, c[0], c[1] - 1)] === OPEN || edges[edgeBetween(...c, c[0], c[1] + 1)] === OPEN;
    used.push(c); maze.hazards.push({ id: maze.hazards.length, kind: saw ? 'saw' : 'spikes', ...cellToWorld(...c), axis: ns ? 'x' : 'z', phase: rng.next() * 9 }); // la sierra cruza el pasillo de lado a lado
  }
  return maze;
}

function props(m) {
  const out = [], heart = [{ x: 6.2, z: 6.2, w: 1.7, d: 1.7, h: 4.6, kind: 'pillar' }, { x: 0, z: 6.6, w: 3.2, d: 0.9, h: 1.15, kind: 'crate' }];
  for (const p of heart) { let { x, z, w, d } = p; for (let r = 0; r < 4; r++) { out.push({ ...p, x, z, w, d }); [x, z] = [-z, x]; [w, d] = [d, w]; } }
  // En las guaridas, dos pilares: que el jefe se estampe contra ellos
  for (const l of m.lairs) for (const s of [-1, 1]) out.push({ x: l.x + s * 3.4, z: l.z + (l.i % 2 ? -s : s) * 3.4, w: 1.4, d: 1.4, h: 4.6, kind: 'pillar' });
  const g = m.gates[0];
  for (const s of [-1, 1]) out.push({ x: g.x + g.nx * 1.6 + g.nz * s * 4.4, z: g.z + g.nz * 1.6 + g.nx * s * 4.4, w: 1.4, d: 1.4, h: 1.15, kind: 'crate' });
  return out;
}

/** Estado de una trampa en el instante `t` del reloj del host: el cliente la dibuja igual sin que viaje nada por la red. */
export function hazardAt(h, t) {
  if (h.kind === 'saw') { const u = Math.sin((t + h.phase) * MAZE.sawSpeed) * 1.55; return { on: true, k: 1, x: h.x + (h.axis === 'x' ? u : 0), z: h.z + (h.axis === 'z' ? u : 0) }; }
  const c = (((t + h.phase) % MAZE.spikeEvery) + MAZE.spikeEvery) % MAZE.spikeEvery, up = MAZE.spikeEvery - MAZE.spikeUp, w = up - MAZE.spikeWarn;
  return { on: c >= up, warn: c >= w && c < up, in: Math.max(0, up - c), k: c < w ? 0 : c < up ? 0.16 : Math.min(1, (c - up) / 0.07), x: h.x, z: h.z };
}
/** ¿La trampa hiere a un cuerpo ahora? */
export const hazardHits = (h, s, p) => s.on && (h.kind === 'saw' ? p.y < 0.75 && Math.hypot(p.x - s.x, p.z - s.z) < 1.15 : p.y < 0.5 && Math.abs(p.x - s.x) < 1.75 && Math.abs(p.z - s.z) < 1.75);
