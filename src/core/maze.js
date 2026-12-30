// Generador del laberinto.
// Base común SIEMPRE igual: Corazón central, 4 bóvedas (esquinas), 4 santuarios, 4 puertas de salida y 4 galerías.
// Cambia con la semilla: todos los pasillos, las entradas a las salas, los muros que se mueven y los objetos.
// Simetría de 90°: los cuatro jugadores tienen exactamente el mismo laberinto, girado. Justo por construcción.
import { N, CELL } from './config.js';
import { makeRng } from './rng.js';

export const OPEN = 0, WALL = 1, SHIFT_A = 2, SHIFT_B = 3; // A: cerrado en turnos impares · B: cerrado en pares
const C = (N - 1) / 2;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N E S O

/** Cuentas de una rejilla de N×N celdas. Cada laberinto lleva la suya en `maze.g`: los modos no miden lo mismo. */
export function makeGrid(N) {
  const C = (N - 1) / 2, S = (N + 1) * (N + 1);
  // Aristas: dir 0 = borde norte de (x,y), dir 1 = borde oeste de (x,y). x,y en 0..N
  const edgeId = (dir, x, y) => dir * S + y * (N + 1) + x;
  const edgeInfo = (e) => { const dir = e >= S ? 1 : 0, r = e - dir * S; return { dir, x: r % (N + 1), y: Math.floor(r / (N + 1)) }; };
  return {
    N, C, HALF: (N * CELL) / 2, EDGE_COUNT: 2 * S, edgeId, edgeInfo,
    idx: (x, y) => y * N + x,
    cellOf: (i) => [i % N, Math.floor(i / N)],
    inGrid: (x, y) => x >= 0 && y >= 0 && x < N && y < N,
    cellToWorld: (x, y) => ({ x: (x - C) * CELL, z: (y - C) * CELL }),
    worldToCell: (x, z) => [
      Math.max(0, Math.min(N - 1, Math.round(x / CELL) + C)),
      Math.max(0, Math.min(N - 1, Math.round(z / CELL) + C)),
    ],
    edgeBetween: (ax, ay, bx, by) => (ax === bx ? edgeId(0, ax, Math.max(ay, by)) : edgeId(1, Math.max(ax, bx), ay)),
    /** Centro de la arista en el mundo. axis 'x': el muro se extiende en x; 'z': en z. */
    edgeWorld(e) {
      const { dir, x, y } = edgeInfo(e);
      return dir === 0
        ? { x: (x - C) * CELL, z: (y - C - 0.5) * CELL, axis: 'x' }
        : { x: (x - C - 0.5) * CELL, z: (y - C) * CELL, axis: 'z' };
    },
  };
}
export const GRID = makeGrid(N); // la del modo clásico
export const { EDGE_COUNT, idx, cellOf, inGrid, cellToWorld, worldToCell, edgeId, edgeInfo, edgeBetween, edgeWorld } = GRID;
const rot = ([x, y]) => [N - 1 - y, x];
const rotN = (c, n) => { for (let i = 0; i < n; i++) c = rot(c); return c; };

export const isClosed = (state, shift) =>
  state === WALL || (state === SHIFT_A && shift % 2 === 1) || (state === SHIFT_B && shift % 2 === 0);

const ROOM_DEFS = [
  { kind: 'heart', cells: [C - 2, C - 2, C + 2, C + 2], once: true, doors: 2 },
  { kind: 'vault', cells: [0, 0, 1, 1], doors: 2 },
  { kind: 'shrine', cells: [2, 4, 4, 6], doors: 3 },
  { kind: 'gate', cells: [C - 1, 0, C + 1, 1], doors: 2 },
];

function layoutRooms() {
  const room = new Array(N * N).fill(null), rooms = [];
  for (const def of ROOM_DEFS) {
    for (let r = 0; r < (def.once ? 1 : 4); r++) {
      const a = rotN([def.cells[0], def.cells[1]], r), b = rotN([def.cells[2], def.cells[3]], r);
      const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
      const c = cellToWorld((x0 + x1) / 2, (y0 + y1) / 2);
      const ro = { id: def.once ? def.kind : def.kind + r, kind: def.kind, i: r, x0, y0, x1, y1, x: c.x, z: c.z, w: (x1 - x0 + 1) * CELL, d: (y1 - y0 + 1) * CELL };
      rooms.push(ro);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) room[idx(x, y)] = ro.id;
    }
  }
  return { room, rooms };
}

/** Distancias (en celdas) desde `from` (índice o lista) por las aristas abiertas. */
export function distField(maze, from, shift, extraClosed) {
  const { N, idx, inGrid, edgeBetween } = maze.g;
  const d = new Int16Array(N * N).fill(-1), q = Array.isArray(from) ? [...from] : [from];
  for (const c of q) d[c] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], x = c % N, y = (c / N) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inGrid(nx, ny)) continue;
      const n = idx(nx, ny);
      if (d[n] >= 0) continue;
      const e = edgeBetween(x, y, nx, ny);
      if (isClosed(maze.edges[e], shift) || extraClosed?.has(e)) continue;
      d[n] = d[c] + 1;
      q.push(n);
    }
  }
  return d;
}

export function generateMaze(seed) {
  for (let attempt = 0; attempt < 400; attempt++) {
    const m = tryGenerate((seed + attempt * 7919) >>> 0);
    if (m) { m.seed = seed; return m; }
  }
  throw new Error('No se pudo generar el laberinto ' + seed);
}

function tryGenerate(seed) {
  const rng = makeRng(seed);
  const { room, rooms } = layoutRooms();
  const edges = new Uint8Array(EDGE_COUNT).fill(WALL);
  const at = (x, y) => room[idx(x, y)];
  const rotEdge = (a, b, r) => { const p = rotN(a, r), q = rotN(b, r); return edgeBetween(p[0], p[1], q[0], q[1]); };
  const setOrbit = (a, b, s) => { for (let r = 0; r < 4; r++) edges[rotEdge(a, b, r)] = s; };
  const rep = (x, y) => { let c = [x, y], m = idx(x, y); for (let i = 0; i < 3; i++) { c = rot(c); m = Math.min(m, idx(c[0], c[1])); } return m; };

  // Interior de las salas, abierto
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const nx = x + dx, ny = y + dy;
    if (inGrid(nx, ny) && at(x, y) && at(x, y) === at(nx, ny)) edges[edgeBetween(x, y, nx, ny)] = OPEN;
  }

  // Galería fija: del Corazón a cada puerta. Línea de tiro larga y punto de referencia.
  const visited = new Set(), stack = [];
  const gallery = [];
  for (let y = 2; y < C - 2; y++) gallery.push([C, y]);
  for (let i = 0; i < gallery.length; i++) {
    visited.add(rep(...gallery[i])); stack.push(gallery[i]);
    if (i) setOrbit(gallery[i - 1], gallery[i], OPEN);
  }
  setOrbit([C, C - 3], [C, C - 2], OPEN);
  setOrbit([C, 2], [C, 1], OPEN);

  // Árbol de pasillos: mezcla de profundidad (pasillos largos) y ramas al azar (cruces)
  while (stack.length) {
    const k = rng.chance(0.72) ? stack.length - 1 : rng.int(stack.length);
    const [x, y] = stack[k];
    const opts = [];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (inGrid(nx, ny) && !at(nx, ny) && !visited.has(rep(nx, ny))) opts.push([nx, ny]);
    }
    if (!opts.length) { stack.splice(k, 1); continue; }
    const n = rng.pick(opts);
    visited.add(rep(...n)); setOrbit([x, y], n, OPEN); stack.push(n);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!at(x, y) && !visited.has(rep(x, y))) return null;

  // Puertas de las salas (las del Corazón y la salida ya tienen la galería)
  const doors = {};
  for (const def of ROOM_DEFS) {
    const ro = rooms.find((r) => r.kind === def.kind);
    const cand = [], seen = new Set();
    for (let y = ro.y0; y <= ro.y1; y++) for (let x = ro.x0; x <= ro.x1; x++) for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inGrid(nx, ny) || at(nx, ny)) continue;
      const key = Math.min(...[0, 1, 2, 3].map((r) => rotEdge([x, y], [nx, ny], r)));
      if (seen.has(key)) continue;
      seen.add(key); cand.push({ a: [x, y], b: [nx, ny], side: dx + ',' + dy });
    }
    rng.shuffle(cand);
    const chosen = cand.filter((c) => edges[edgeBetween(...c.a, ...c.b)] === OPEN);
    for (const c of cand) {
      if (chosen.length >= def.doors) break;
      if (chosen.some((o) => o === c || (def.kind !== 'heart' && o.side === c.side) || Math.abs(o.b[0] - c.b[0]) + Math.abs(o.b[1] - c.b[1]) < 2)) continue;
      chosen.push(c); setOrbit(c.a, c.b, OPEN);
    }
    if (chosen.length < def.doors) return null;
    doors[def.kind] = chosen;
  }

  const maze = { seed, n: N, g: GRID, room, rooms, edges };
  const degree = (x, y) => DIRS.reduce((n, [dx, dy]) => {
    const nx = x + dx, ny = y + dy;
    return n + (inGrid(nx, ny) && edges[edgeBetween(x, y, nx, ny)] === OPEN ? 1 : 0);
  }, 0);

  // Trenzado: casi ningún callejón sin salida (en un FPS son trampas injustas), abriendo el bucle más largo
  const corridor = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!at(x, y) && rep(x, y) === idx(x, y)) corridor.push([x, y]);
  rng.shuffle(corridor);
  let deadEnds = 0;
  for (const [x, y] of corridor) {
    if (degree(x, y) !== 1) continue;
    if (deadEnds < 1 && rng.chance(0.4)) { deadEnds++; continue; }
    const d = distField(maze, idx(x, y), 0);
    const opts = DIRS.map(([dx, dy]) => [x + dx, y + dy])
      .filter(([nx, ny]) => inGrid(nx, ny) && !at(nx, ny) && rep(nx, ny) !== rep(x, y) && edges[edgeBetween(x, y, nx, ny)] === WALL)
      .sort((p, q) => d[idx(...q)] - d[idx(...p)]);
    if (opts.length) setOrbit([x, y], opts[0], OPEN); else deadEnds++;
  }

  // Muros móviles: 6 órbitas que se cierran y 6 que se abren en cada turno
  const openO = [], wallO = [], seenE = new Set();
  for (const [x, y] of corridor) for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy;
    if (!inGrid(nx, ny) || at(nx, ny) || rep(nx, ny) === rep(x, y)) continue;
    const key = Math.min(...[0, 1, 2, 3].map((r) => rotEdge([x, y], [nx, ny], r)));
    if (seenE.has(key)) continue;
    seenE.add(key);
    (edges[key] === OPEN ? openO : wallO).push([[x, y], [nx, ny]]);
  }
  rng.shuffle(openO); rng.shuffle(wallO);
  // Los que más acortan (bucle más largo) son los que más cambian la partida: se prefieren
  const gain = new Map(wallO.map((p) => [p, distField(maze, idx(...p[0]), 0)[idx(...p[1])]]));
  wallO.sort((p, q) => gain.get(q) - gain.get(p));
  const B = wallO.slice(0, 14); rng.shuffle(B);
  let nB = 0;
  for (const p of B) { if (nB >= 6) break; setOrbit(p[0], p[1], SHIFT_B); nB++; }
  let nA = 0;
  for (const p of openO) {
    if (nA >= 6) break;
    setOrbit(p[0], p[1], SHIFT_A);
    if (validate(maze)) nA++; else setOrbit(p[0], p[1], OPEN);
  }
  if (nA < 4 || nB < 6 || !validate(maze)) return null;

  maze.shifters = [];
  for (let e = 0; e < EDGE_COUNT; e++) if (edges[e] >= SHIFT_A) maze.shifters.push(e);
  // Aristas fuera de rejilla (x=N o y=N no usadas) no existen
  for (let i = 0; i <= N; i++) { edges[edgeId(0, N, i)] = OPEN; edges[edgeId(1, i, N)] = OPEN; }

  maze.vaultDoors = [];
  for (const d of doors.vault) for (let r = 0; r < 4; r++) maze.vaultDoors.push(rotEdge(d.a, d.b, r));

  const of = (kind) => rooms.filter((r) => r.kind === kind);
  maze.vaults = of('vault'); maze.shrines = of('shrine'); maze.gates = of('gate'); maze.heart = of('heart')[0];
  // Portal al fondo de la sala de salida (mirando hacia dentro)
  for (const g of maze.gates) {
    const len = Math.hypot(g.x, g.z); g.nx = -g.x / len; g.nz = -g.z / len;
    g.px = g.x - g.nx * 3.6; g.pz = g.z - g.nz * 3.6;
  }
  // Santuario i ("propio" de la bóveda más cercana)
  maze.sigilHomes = [...maze.shrines.map((s) => ({ x: s.x, z: s.z })), { x: 0, z: 0 }];
  // El centro de la bóveda cae justo entre celdas: 4 cm hacia dentro para que las cuatro redondeen igual
  maze.spawns = maze.vaults.map((v) => ({ x: v.x * 0.999, z: v.z * 0.999, yaw: Math.atan2(v.x, v.z) })); // mirando al centro
  maze.props = buildProps(maze);

  // Viales en callejones y pasillos lejanos a las salas, siempre simétricos
  const near = distField(maze, rooms.flatMap((r) => { const o = []; for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) o.push(idx(x, y)); return o; }), 0);
  const spots = corridor.map((c) => ({ c, s: (degree(...c) === 1 ? 20 : 0) + near[idx(...c)] + rng.next() })).sort((a, b) => b.s - a.s);
  maze.pickups = [];
  for (const s of [spots[0], spots.find((o) => Math.abs(o.c[0] - spots[0].c[0]) + Math.abs(o.c[1] - spots[0].c[1]) > 4) || spots[1]])
    for (let r = 0; r < 4; r++) { const c = rotN(s.c, r); maze.pickups.push({ kind: 'health', ...cellToWorld(...c) }); }
  return maze;
}

function validate(maze) {
  for (const shift of [0, 1]) {
    const d = distField(maze, 0, shift);
    if (d.some((v) => v < 0)) return false;
    const { rooms } = maze, c = (r) => idx(Math.round((r.x0 + r.x1) / 2), Math.round((r.y0 + r.y1) / 2));
    const heart = d[c(rooms.find((r) => r.kind === 'heart'))];
    if (heart < 12 || heart > 26) return false;
    const sh = rooms.filter((r) => r.kind === 'shrine').map((r) => d[c(r)]).sort((a, b) => a - b);
    if (sh[0] < 5 || sh[0] > 13 || sh[1] < sh[0] + 5) return false; // un santuario claramente "tuyo", y ninguno regalado
  }
  return true;
}

// Coberturas. kind: 'pillar' (altura completa) o 'crate' (se puede saltar)
function buildProps() {
  const base = [
    { x: 6.2, z: 6.2, w: 1.7, d: 1.7, h: 4.6, kind: 'pillar' },
    { x: 0, z: 6.6, w: 3.2, d: 0.9, h: 1.15, kind: 'crate' },
    { x: 10.2, z: 3.4, w: 1.2, d: 1.2, h: 1.15, kind: 'crate' },
  ];
  const sh = cellToWorld(3, 5);
  base.push({ x: sh.x + 4, z: sh.z + 4, w: 1.2, d: 1.2, h: 4.6, kind: 'pillar' }, { x: sh.x - 4, z: sh.z - 4, w: 1.2, d: 1.2, h: 4.6, kind: 'pillar' },
    { x: sh.x + 3.6, z: sh.z - 3.6, w: 1.4, d: 1.4, h: 1.15, kind: 'crate' });
  const g = cellToWorld(C, 0.5);
  base.push({ x: g.x - 4.4, z: g.z + 1.6, w: 1.4, d: 1.4, h: 1.15, kind: 'crate' }, { x: g.x + 4.4, z: g.z + 1.6, w: 1.4, d: 1.4, h: 1.15, kind: 'crate' });
  const out = [];
  for (const p of base) {
    let { x, z, w, d } = p;
    for (let r = 0; r < 4; r++) { out.push({ ...p, x, z, w, d }); [x, z] = [-z, x]; [w, d] = [d, w]; }
  }
  return out;
}

/** Dibujo en texto, para depurar. */
export function mazeToText(m, shift = 0) {
  const { N, idx, edgeId } = m.g;
  let s = '';
  for (let y = 0; y <= N; y++) {
    let a = '', b = '';
    for (let x = 0; x <= N; x++) {
      const h = m.edges[edgeId(0, x, y)], v = m.edges[edgeId(1, x, y)];
      const ch = (st, w) => (st === WALL ? w : st >= SHIFT_A ? (isClosed(st, shift) ? '#' : '·') : ' ');
      a += '+' + (x < N ? ch(h, '-').repeat(3) : '');
      if (y < N) b += ch(v, '|') + (x < N ? ' ' + ({ h: 'H', v: 'V', s: 'S', g: 'G', l: 'L' }[m.room[idx(x, y)]?.[0]] || ' ') + ' ' : '');
    }
    s += a + '\n' + b + '\n';
  }
  return s;
}
