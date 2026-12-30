// Catálogo de efectos. Cada receta devuelve un canal (o [izq, der]) y se hornea una vez al arrancar.
// lv: sonoridad objetivo (dB, a la distancia `ref`) = LA MEZCLA. ref/max: metros. pr: prioridad de voz.
// floor: nivel mínimo a cualquier distancia (avisos globales). rev: envío a reverberación. n: variantes. pv: variación de tono.
import { SR, buf, add, modal, pluck, slap, drive, reverse, sweep, mtof, STONE, METAL, BELL, GLASS } from './dsp.js';

const clack = (o, r, t, f, g = 1, w = 0.6) => { modal(o, { t, f, parts: METAL.map(([a, b, c]) => [a, b, c * 0.22]), g: g * w }); add(o, { t, d: 0.03, bp: f * 1.6, bq: 1.2, g: g * 0.9, rng: r }); };
const thud = (o, r, t, f, g = 1, len = 0.25) => { add(o, { t, w: 'sin', d: len, f: [f * 2.4, f, 0.025], g, a: 0.001, rng: r }); add(o, { t, d: len * 0.5, lp: [f * 14, f * 4], g: g * 0.6, rng: r }); };
const stones = (o, r, t0, t1, n, g = 1, f = 300) => { for (let i = 0; i < n; i++) modal(o, { t: t0 + (t1 - t0) * r() ** 1.5, f: f * (0.6 + r() * 1.8), parts: STONE, g: g * (0.25 + r() * 0.75) }); };
const horn = (o, r, t, f, d, g = 1, cut = 6) => { // tres sierras desafinadas y un solo filtro
  const x = buf(d); for (const dt of [-0.005, 0, 0.006]) add(x, { w: 'saw', d, f: f * (1 + dt), a: d * 0.12, h: d * 0.5, r: d * 0.9, vib: { f: 5, d: 0.004 }, g: g * 0.4, rng: r });
  sweep(x, (y) => f * (1.5 + cut * Math.sin(Math.PI * Math.min(1, y / d * 1.1)) ** 0.7)); const i0 = Math.round(t * SR); for (let i = 0; i < x.length && i0 + i < o.length; i++) o[i0 + i] += x[i]; };
const whoosh = (o, r, t, d, f0, f1, g = 1, q = 1.4) => add(o, { t, d, a: d * 0.35, r: d * 1.3, bp: [f0, f1], bq: q, g, rng: r });
const st = (secs, fn) => { const l = buf(secs), r = buf(secs); fn(l, r); return [l, r]; };

export const SFX = {
  // ───── Armas: transitorio · cuerpo · cola. Cinco siluetas distintas ─────
  fire_pulse: { n: 3, lv: -13, ref: 9, max: 105, pr: 6, rev: 0.35, pv: 0.02, make(r) { // chasquido eléctrico, seco y agudo
    const o = buf(0.42);
    add(o, { d: 0.012, hp: 2600, g: 1.1, a: 0.0004, rng: r }); add(o, { w: 'sin', d: 0.13, f: [520, 105, 0.022], g: 1.1, a: 0.0006, r: 0.12 });
    add(o, { w: 'saw', d: 0.09, f: [1900, 260, 0.018], lp: [5200, 700], g: 0.55, r: 0.09, rng: r }); add(o, { d: 0.32, bp: [1500, 600], bq: 0.7, g: 0.5, r: 0.28, rng: r });
    return slap(drive(o, 1.7), [[0.031, 0.25], [0.067, 0.16]]); } },
  fire_wasp: { n: 4, lv: -14.5, ref: 9, max: 105, pr: 6, rev: 0.25, pv: 0.03, make(r) { // zumbido metálico cortísimo
    const o = buf(0.2);
    add(o, { d: 0.008, hp: 3800, g: 1, a: 0.0003, rng: r }); add(o, { w: 'sq', d: 0.075, f: [980, 330, 0.02], am: { f: 210, d: 0.8 }, lp: [4800, 1400], g: 0.7, r: 0.08, rng: r });
    add(o, { w: 'sin', d: 0.07, f: [300, 130, 0.015], g: 0.8, r: 0.07 }); add(o, { d: 0.14, bp: 2300, bq: 1, g: 0.45, r: 0.12, rng: r });
    return drive(o, 1.9); } },
  fire_thunder: { n: 3, lv: -10.5, ref: 10, max: 120, pr: 7, rev: 0.55, pv: 0.02, make(r) { // cañonazo grave + corredera
    const o = buf(0.95);
    add(o, { d: 0.02, hp: 1500, g: 1.2, a: 0.0004, rng: r }); add(o, { w: 'sin', d: 0.5, f: [190, 40, 0.05], g: 1.5, a: 0.0008, r: 0.5 });
    add(o, { d: 0.5, lp: [5200, 260], g: 1.5, r: 0.42, rng: r }); drive(o, 2.6); slap(o, [[0.045, 0.3], [0.098, 0.2]]);
    clack(o, r, 0.43, 520, 0.2); clack(o, r, 0.56, 690, 0.24); return o; } },
  fire_keraunos: { n: 3, lv: -10.5, ref: 11, max: 120, pr: 7, rev: 0.6, pv: 0.03, make(r) { // rayo: chasquido, desgarro y trueno corto
    const o = buf(1.1);
    add(o, { d: 0.01, hp: 3000, g: 1.5, a: 0.0003, rng: r }); add(o, { w: 'saw', d: 0.3, f: [2400, 140, 0.05], am: { f: 95, d: 0.9 }, lp: [7000, 900], g: 0.9, r: 0.25, rng: r }); add(o, { w: 'sin', d: 0.55, f: [150, 36, 0.06], g: 1.4, a: 0.0008, r: 0.5 });
    for (let i = 0; i < 9; i++) add(o, { t: 0.03 + r() * 0.4, d: 0.012, hp: 2600, g: 0.5 * r() + 0.2, a: 0.0004, rng: r }); add(o, { d: 0.8, lp: [2600, 180], g: 0.8, r: 0.6, rng: r }); return drive(o, 2); } },
  fire_reaper: { n: 4, lv: -12, ref: 10, max: 115, pr: 6, rev: 0.4, pv: 0.02, make(r) { // fusil: golpe medio con anillo metálico
    const o = buf(0.5);
    add(o, { d: 0.014, hp: 1900, g: 1.3, a: 0.0003, rng: r }); add(o, { w: 'sin', d: 0.18, f: [310, 66, 0.024], g: 1.3, a: 0.0006, r: 0.17 });
    add(o, { d: 0.12, lp: [7000, 900], g: 0.9, r: 0.11, rng: r }); modal(o, { f: 870 * (0.98 + r() * 0.04), parts: METAL.map(([a, b, c]) => [a, b, c * 0.3]), g: 0.3 });
    add(o, { t: 0.02, d: 0.42, bp: [900, 380], bq: 0.7, g: 0.55, r: 0.38, rng: r }); return slap(drive(o, 2.2), [[0.038, 0.22], [0.081, 0.15]]); } },
  fire_needle: { n: 2, lv: -11, ref: 13, max: 140, pr: 7, rev: 0.7, pv: 0.01, make(r) { // aguja: latigazo, silbido de cristal que cae y cerrojo
    const o = buf(1.5);
    add(o, { d: 0.01, hp: 4000, g: 1.8, a: 0.0002, rng: r }); add(o, { w: 'sin', d: 0.55, f: [7200, 700, 0.07], g: 0.65, r: 0.42, fm: { r: 1.51, i: 1.6, k: 0.1 } });
    add(o, { w: 'sin', d: 0.35, f: [150, 38, 0.05], g: 1.2, r: 0.34 }); add(o, { d: 1.1, bp: [2600, 340], bq: 0.6, g: 0.75, r: 0.9, rng: r }); drive(o, 1.9);
    slap(o, [[0.06, 0.24], [0.13, 0.18], [0.21, 0.1]]); clack(o, r, 0.78, 1150, 0.16); clack(o, r, 0.98, 840, 0.18); return o; } },
  empty: { n: 2, lv: -27, ref: 3, max: 15, pr: 4, make(r) { const o = buf(0.09); clack(o, r, 0, 1900, 0.6); clack(o, r, 0.035, 1300, 0.35); return o; } },
  weapon: { n: 2, lv: -29, ref: 3, max: 14, pr: 3, make(r) { const o = buf(0.3); whoosh(o, r, 0, 0.16, 700, 1900, 0.35); clack(o, r, 0.12, 820, 0.5); clack(o, r, 0.19, 1240, 0.35); return o; } },
  ...Object.fromEntries([['pulse', 1.3, 1500], ['wasp', 1.8, 1750], ['thunder', 2.3, 620], ['reaper', 2.2, 980], ['needle', 2.8, 1250], ['keraunos', 2.4, 760]].map(([id, T, f]) => ['reload_' + id, {
    n: 1, lv: -25, ref: 3.5, max: 18, pr: 4, make(r) {
      const o = buf(T); whoosh(o, r, 0.02, 0.18, 500, 1200, 0.2);
      if (id === 'thunder') { for (let i = 0; i < 5; i++) { clack(o, r, T * (0.14 + i * 0.13), f * (0.96 + i * 0.03), 0.65); thud(o, r, T * (0.14 + i * 0.13) + 0.02, 170, 0.35, 0.06); } clack(o, r, T * 0.84, 480, 0.9); clack(o, r, T * 0.92, 700, 1); return o; }
      clack(o, r, T * 0.13, f, 0.7); whoosh(o, r, T * 0.16, 0.14, 1500, 600, 0.25); clack(o, r, T * 0.56, f * 0.72, 0.85); thud(o, r, T * 0.57, 190, 0.5, 0.08);
      if (id === 'needle') add(o, { t: T * 0.62, w: 'sin', d: T * 0.3, a: T * 0.22, f: [400, 2400], g: 0.14 });
      clack(o, r, T * 0.82, f * 0.9, 0.8); clack(o, r, T * 0.9, f * 1.18, 1); return o; } }])),

  // ───── Cuerpo ─────
  step: { n: 8, lv: -18, ref: 8, max: 36, pr: 5, rev: 0.22, pv: 0.05, make(r) { // talón de piedra, con cuerpo en 200–800 Hz: sobrevive al filtro de los muros
    const o = buf(0.2), f = 0.9 + r() * 0.2;
    add(o, { w: 'sin', d: 0.09, f: [290 * f, 115 * f, 0.016], g: 0.9, r: 0.085, a: 0.001 }); add(o, { d: 0.07, bp: 620 * f, bq: 1.1, g: 1.5, r: 0.06, rng: r });
    modal(o, { f: 410 * f, parts: STONE.map(([a, b, c]) => [a, b, c * 0.5]), g: 0.3 }); add(o, { t: 0.035 + r() * 0.02, d: 0.09, bp: 2500 * f, bq: 0.9, g: 0.4, r: 0.07, gr: { rate: 260, d: 0.9 }, rng: r }); return o; } },
  jump: { n: 2, lv: -26, ref: 5, max: 22, pr: 4, make(r) { const o = buf(0.24); add(o, { d: 0.05, bp: 700, g: 0.8, r: 0.05, rng: r }); whoosh(o, r, 0.01, 0.2, 400, 1100, 0.5); return o; } },
  land: { n: 3, lv: -21, ref: 6, max: 28, pr: 5, rev: 0.25, make(r) { const o = buf(0.3); thud(o, r, 0, 82, 1, 0.16); add(o, { d: 0.1, bp: 560, g: 1.2, r: 0.09, rng: r }); add(o, { t: 0.04, d: 0.18, bp: 2200, g: 0.35, r: 0.14, gr: { rate: 200, d: 1 }, rng: r }); return o; } },
  melee: { n: 3, lv: -22, ref: 5, max: 24, pr: 5, make(r) { const o = buf(0.32); whoosh(o, r, 0, 0.22, 700, 3400, 1, 1.8); add(o, { t: 0.08, w: 'sin', d: 0.2, f: [2900, 2300], g: 0.07, r: 0.18, fm: { r: 1.4, i: 1 } }); return o; } },
  slash: { n: 2, lv: -17, ref: 6, max: 30, pr: 6, make(r) { const o = buf(0.3); add(o, { d: 0.05, hp: 1800, g: 0.9, r: 0.05, rng: r }); thud(o, r, 0.005, 95, 1, 0.16); add(o, { d: 0.14, bp: [1500, 420], g: 1.2, r: 0.12, gr: { rate: 400, d: 0.8 }, rng: r }); return drive(o, 1.6); } },
  throw: { n: 2, lv: -25, ref: 5, max: 20, pr: 4, make(r) { const o = buf(0.35); clack(o, r, 0, 2300, 0.25); whoosh(o, r, 0.03, 0.28, 350, 1300, 0.9); return o; } },
  body: { n: 3, lv: -24, ref: 5, max: 26, pr: 4, make(r) { const o = buf(0.14); thud(o, r, 0, 120, 0.8, 0.09); add(o, { d: 0.05, bp: 1300, g: 0.8, r: 0.05, rng: r }); return o; } },
  impact: { n: 4, lv: -26, ref: 4, max: 24, pr: 2, rev: 0.15, pv: 0.12, make(r) { const o = buf(0.2); modal(o, { f: 900 * (0.8 + r() * 0.5), parts: STONE, g: 0.5 }); add(o, { d: 0.05, bp: 3200, g: 1, r: 0.04, rng: r }); add(o, { t: 0.03, d: 0.15, bp: 2600, g: 0.3, r: 0.12, gr: { rate: 150, d: 1 }, rng: r }); return o; } },
  whiz: { n: 3, lv: -25, ref: 3, max: 9, pr: 3, pv: 0.1, make(r) { const o = buf(0.18); add(o, { d: 0.16, a: 0.04, bp: [4200, 1300], bq: 4, g: 1, r: 0.14, rng: r }); return o; } },

  slide: { n: 2, lv: -21, ref: 7, max: 34, pr: 5, rev: 0.2, make(r) { const o = buf(0.75); add(o, { d: 0.7, a: 0.03, h: 0.2, r: 0.5, bp: [1500, 480], bq: 0.8, g: 1.2, gr: { rate: 150, d: 0.8 }, rng: r }); thud(o, r, 0, 95, 0.6, 0.12); stones(o, r, 0.05, 0.6, 6, 0.12, 900); return o; } },
  walljump: { n: 2, lv: -20, ref: 6, max: 30, pr: 5, rev: 0.25, make(r) { const o = buf(0.4); thud(o, r, 0, 120, 1, 0.12); add(o, { d: 0.06, bp: 950, g: 1.2, r: 0.05, rng: r }); whoosh(o, r, 0.03, 0.3, 380, 1500, 0.8); return o; } },

  // ───── Super Maze: criaturas y trampas ─────
  goblin: { n: 4, lv: -20, ref: 7, max: 38, pr: 6, rev: 0.4, pv: 0.08, make(r) { // risilla nasal a trompicones
    const o = buf(0.8), n = 3 + Math.floor(r() * 3), f = 330 + r() * 120; for (let i = 0; i < n; i++) { const t = i * 0.11 * (1 + r() * 0.2); for (const [q, g] of [[1300, 1], [2500, 0.5]]) add(o, { t, w: 'saw', d: 0.09, f: [f * (1.5 - i * 0.08), f * (1 - i * 0.06)], bp: q, bq: 4, a: 0.008, r: 0.08, g, rng: r }); } return drive(o, 1.5); } },
  goblinSwing: { n: 2, lv: -20, ref: 6, max: 26, pr: 6, make(r) { const o = buf(0.35); whoosh(o, r, 0, 0.18, 900, 3800, 1, 2); add(o, { w: 'saw', d: 0.14, f: [520, 300], bp: 1500, bq: 3, g: 0.8, r: 0.12, rng: r }); return o; } },
  goblinDie: { n: 3, lv: -19, ref: 7, max: 40, pr: 6, rev: 0.4, pv: 0.06, make(r) { const o = buf(0.7); for (const q of [1100, 2300]) add(o, { w: 'saw', d: 0.4, f: [720, 170], bp: [q * 1.3, q * 0.6], bq: 3, vib: { f: 19, d: 0.06 }, g: 0.9, r: 0.34, rng: r }); thud(o, r, 0.3, 110, 0.7, 0.14); return drive(o, 1.6); } },
  roar: { n: 2, lv: -12, ref: 14, max: 110, pr: 9, rev: 0.8, pv: 0.03, make(r) { // bramido: tres gargantas desafinadas y aire
    const o = buf(2); for (const f of [62, 65.5, 93]) for (const [q, g] of [[330, 1], [720, 0.7], [1500, 0.25]]) add(o, { w: 'saw', d: 1.7, a: 0.12, h: 0.5, r: 1.2, f: [f * 1.45, f * 0.8], vib: { f: 23, d: 0.05 }, bp: q, bq: 2.5, g: g * 0.6, rng: r }); add(o, { d: 1.6, a: 0.15, h: 0.4, r: 1.1, bp: [900, 260], bq: 0.8, g: 0.9, gr: { rate: 48, d: 0.8 }, rng: r }); return drive(o, 2.4); } },
  charge: { n: 1, lv: -14, ref: 10, max: 80, pr: 9, rev: 0.4, make(r) { const o = buf(1.7); let t = 0; for (let i = 0; i < 9; i++) { thud(o, r, t, 58, 1 + i * 0.06, 0.16); add(o, { t, d: 0.05, bp: 420, g: 0.9, r: 0.05, rng: r }); t += 0.2 - i * 0.008; } add(o, { d: 1.6, a: 0.2, h: 0.9, r: 0.5, bp: 300, bq: 1, g: 0.6, gr: { rate: 34, d: 0.9 }, rng: r }); return drive(o, 1.5); } },
  slam: { n: 2, lv: -11, ref: 11, max: 95, pr: 9, rev: 0.7, make(r) { const o = buf(1.6); thud(o, r, 0, 44, 2, 0.6); add(o, { d: 0.5, lp: [3200, 240], g: 1.5, r: 0.4, rng: r }); stones(o, r, 0.04, 1.3, 22, 0.45, 420); return drive(o, 1.8); } },
  bossSwing: { n: 2, lv: -15, ref: 8, max: 50, pr: 8, rev: 0.3, make(r) { const o = buf(0.6); whoosh(o, r, 0, 0.38, 160, 1300, 1.6, 1); thud(o, r, 0.3, 62, 1, 0.25); return o; } },
  bossDie: { n: 1, lv: -12, ref: 16, max: 160, floor: 0.25, pr: 9, rev: 0.9, make(r) { const o = buf(3); for (const f of [70, 74]) for (const q of [300, 700]) add(o, { w: 'saw', d: 1.9, a: 0.05, h: 0.3, r: 1.5, f: [f * 1.7, f * 0.45], vib: { f: 17, d: 0.07 }, bp: q, bq: 2, g: 0.8, rng: r }); thud(o, r, 1.35, 38, 2.2, 0.9); stones(o, r, 1.4, 2.5, 14, 0.3, 300); [62, 69, 74, 81].forEach((m, i) => modal(o, { t: 1.5 + i * 0.09, f: mtof(m), parts: BELL, g: 0.35 })); return drive(o, 1.5); } },
  bark: { n: 3, lv: -17, ref: 8, max: 46, pr: 6, rev: 0.4, pv: 0.06, make(r) { const o = buf(0.7); for (let i = 0; i < 3; i++) { const t = i * 0.13, f = 120 + r() * 50; for (const [q, g] of [[520, 1], [1250, 0.6]]) add(o, { t, w: 'saw', d: 0.13, f: [f * 1.7, f], bp: [q * 1.4, q], bq: 2.5, g, a: 0.005, r: 0.1, rng: r }); add(o, { t, d: 0.08, bp: 900, g: 0.5, r: 0.07, rng: r }); } return drive(o, 2.4); } },
  wail: { n: 3, lv: -20, ref: 9, max: 44, pr: 6, rev: 0.9, pv: 0.05, make(r) { const o = buf(1.6), f = 420 + r() * 120; for (const k of [1, 1.06, 1.5]) add(o, { w: 'sin', d: 1.3, a: 0.35, h: 0.3, r: 0.8, f: [f * k, f * k * 0.62], vib: { f: 5.5, d: 0.035 }, g: 0.5, rng: r }); add(o, { d: 1.3, a: 0.4, h: 0.2, r: 0.8, bp: [1700, 700], bq: 5, g: 0.8, rng: r }); return o; } },
  hiss: { n: 2, lv: -16, ref: 9, max: 46, pr: 8, rev: 0.4, make(r) { const o = buf(1.3); add(o, { d: 1.2, a: 0.7, h: 0.35, r: 0.15, bp: [3200, 6800], bq: 1.1, g: 1.2, gr: { rate: 40, d: 0.6 }, rng: r }); add(o, { w: 'sin', d: 1.15, a: 0.8, h: 0.25, r: 0.1, f: [700, 1900], vib: { f: 14, d: 0.03 }, g: 0.35, rng: r }); return o; } },
  petrify: { n: 2, lv: -12, ref: 9, max: 60, pr: 8, rev: 0.6, make(r) { const o = buf(1.2); [74, 81, 86, 93].forEach((m, i) => modal(o, { t: i * 0.03, f: mtof(m), parts: GLASS, g: 0.4 })); stones(o, r, 0.05, 0.8, 18, 0.4, 700); thud(o, r, 0, 70, 1, 0.3); return o; } },
  beamUp: { n: 1, lv: -17, ref: 10, max: 60, pr: 8, rev: 0.3, make(r) { const o = buf(1.3); for (const k of [1, 1.01, 2.02]) add(o, { w: 'saw', d: 1.2, a: 0.9, h: 0.25, r: 0.05, f: [90 * k, 620 * k], lp: [500, 3800], am: { f: 24, d: 0.4 }, g: 0.4, rng: r }); return drive(o, 1.5); } },
  beam: { n: 2, lv: -10, ref: 11, max: 95, pr: 9, rev: 0.6, make(r) { const o = buf(1.1); thud(o, r, 0, 55, 1.5, 0.45); for (const k of [1, 1.5, 2.01]) add(o, { w: 'saw', d: 0.5, a: 0.002, r: 0.35, f: [900 * k, 120 * k], lp: [7000, 700], g: 0.6, rng: r }); add(o, { d: 0.5, bp: [4200, 700], g: 1, r: 0.4, rng: r }); return drive(o, 2.4); } },
  // ───── La Vigilia ─────
  moan: { n: 5, lv: -23, ref: 5, max: 34, pr: 3, rev: 0.45, pv: 0.12, make(r) { // garganta seca tras una máscara de bronce
    const d = 0.9 + r() * 0.7, o = buf(d + 0.3), f = 78 + r() * 40; add(o, { w: 'saw', d, f: [f, f * (0.62 + r() * 0.3), d * 0.6], a: d * 0.3, r: d * 0.5, vib: { f: 5 + r() * 4, d: 0.03 }, bp: [420 + r() * 200, 260], bq: 1.6, g: 1, rng: r }); add(o, { d, a: d * 0.3, r: d * 0.5, bp: [900, 500], bq: 1.3, g: 0.45, gr: { rate: 34, d: 0.8 }, rng: r }); return drive(o, 1.5); } },
  plankBreak: { n: 3, lv: -17, ref: 7, max: 45, pr: 5, rev: 0.35, pv: 0.06, make(r) { const o = buf(0.6); for (const t of [0, 0.05, 0.11]) add(o, { t, d: 0.05, bp: 900 + r() * 900, bq: 1.1, g: 1.1, a: 0.0006, rng: r }); thud(o, r, 0.02, 120, 1, 0.16); stones(o, r, 0.12, 0.45, 5, 0.35, 520); return drive(o, 1.6); } },
  plankFix: { n: 3, lv: -18, ref: 6, max: 32, pr: 5, rev: 0.25, pv: 0.05, make(r) { const o = buf(0.45); thud(o, r, 0, 190, 1, 0.1); clack(o, r, 0.01, 480, 0.5); thud(o, r, 0.16, 230, 0.9, 0.08); clack(o, r, 0.17, 560, 0.45); return o; } },
  seal: { n: 1, lv: -12.5, ref: 14, max: 90, pr: 8, rev: 0.7, make(r) { const o = buf(2.4); clack(o, r, 0, 310, 1.2); clack(o, r, 0.09, 230, 1); add(o, { t: 0.1, d: 1.2, a: 0.1, r: 0.4, lp: [700, 200], g: 1, gr: { rate: 26, d: 0.8 }, rng: r }); stones(o, r, 0.15, 1.3, 14, 0.5, 260); thud(o, r, 1.25, 44, 1.8, 0.6); return o; } },
  urnSpin: { n: 1, lv: -18, ref: 9, max: 55, pr: 7, rev: 0.6, make(r) { const o = buf(3.3); let t = 0; for (let i = 0; t < 2.9; i++) { pluck(o, { t, f: mtof([62, 63, 66, 69, 70, 74, 75, 78][(i * 5) % 8]), g: 0.55, rng: r }); t += 0.085 + 0.26 * (t / 2.9) ** 2; } return o; } },
  urnGive: { n: 1, lv: -17, ref: 9, max: 55, pr: 7, rev: 0.6, make(r) { const o = buf(1.8); thud(o, r, 0, 90, 0.7, 0.2); [62, 66, 69, 74].forEach((m) => modal(o, { t: 0.02, f: mtof(m + 12), parts: BELL, g: 0.4 })); return o; } },
  kindle: { n: 1, lv: -11.5, pr: 9, rev: 0.8, make(r) { const o = buf(3.6); whoosh(o, r, 0, 0.9, 200, 1500, 1.2, 0.8); thud(o, r, 0.7, 42, 1.8, 0.8); add(o, { t: 0.65, d: 2.4, a: 0.05, r: 1.4, lp: [1800, 260], g: 0.8, gr: { rate: 18, d: 0.5 }, rng: r }); horn(o, r, 0.75, mtof(50), 2.2, 0.8, 5); horn(o, r, 0.77, mtof(57), 2.2, 0.6, 5); horn(o, r, 1.1, mtof(62), 1.9, 0.5, 5); return o; } },
  offering: { n: 1, lv: -17, ref: 8, max: 45, pr: 8, rev: 0.6, make(r) { const o = buf(2); whoosh(o, r, 0, 0.5, 500, 2200, 0.5); [57, 62, 66, 69, 73].forEach((m, i) => pluck(o, { t: 0.1 + i * 0.075, f: mtof(m + 12), g: 0.6, rng: r })); modal(o, { t: 0.5, f: mtof(86), parts: BELL, g: 0.35 }); return o; } },
  forge: { n: 1, lv: -14, ref: 10, max: 60, pr: 8, rev: 0.6, make(r) { const o = buf(2.2); for (const [t, g] of [[0, 0.8], [0.32, 0.9], [0.64, 1.3]]) { modal(o, { t, f: 610, parts: METAL, g }); thud(o, r, t, 130, g, 0.14); } add(o, { t: 0.7, d: 1.1, a: 0.01, r: 0.8, hp: 2600, g: 0.5, rng: r }); return o; } },
  fallen: { n: 1, lv: -14, pr: 9, rev: 0.6, make(r) { const o = buf(1.9); thud(o, r, 0, 52, 1.6, 0.5); horn(o, r, 0.05, mtof(51), 1.3, 0.8, 3); horn(o, r, 0.05, mtof(50), 1.5, 0.8, 3); return o; } },
  raised: { n: 1, lv: -17, pr: 8, rev: 0.6, make(r) { const o = buf(1.5); [50, 57, 62, 66].forEach((m, i) => pluck(o, { t: i * 0.08, f: mtof(m + 12), g: 0.7, rng: r })); thud(o, r, 0.24, 80, 0.7, 0.2); return o; } },
  boon: { n: 1, lv: -15, pr: 8, rev: 0.7, make(r) { const o = buf(2.2); horn(o, r, 0, mtof(62), 0.9, 0.8, 6); horn(o, r, 0.18, mtof(69), 1.3, 0.9, 6); [74, 78, 81].forEach((m, i) => modal(o, { t: 0.18 + i * 0.06, f: mtof(m), parts: BELL, g: 0.35 })); return o; } },
  hush: { n: 1, lv: -17, pr: 8, rev: 0.8, make(r) { const o = buf(3); [[0, 57], [0.35, 54], [0.8, 50]].forEach(([t, m]) => { pluck(o, { t, f: mtof(m), g: 0.9, rng: r }); pluck(o, { t: t + 0.02, f: mtof(m - 12), g: 0.6, rng: r }); }); return o; } },
  waveHorn: { n: 1, lv: -14, pr: 9, rev: 0.7, make(r) { const o = buf(2.6); horn(o, r, 0, 73.4, 1, 1.1); horn(o, r, 0.02, 110, 1, 0.7); horn(o, r, 0.75, 98, 1.5, 1.2); horn(o, r, 0.77, 146.8, 1.5, 0.8); for (const t of [0, 0.75]) thud(o, r, t, 48, 1.5, 0.5); return o; } },
  hop: { n: 3, lv: -22, ref: 6, max: 30, pr: 5, rev: 0.2, pv: 0.03, make(r) { const o = buf(0.35); whoosh(o, r, 0, 0.2, 500, 2100, 1); thud(o, r, 0, 130, 0.6, 0.08); return o; } },
  spikeWarn: { n: 2, lv: -24, ref: 5, max: 18, pr: 5, make(r) { const o = buf(0.45); for (let i = 0; i < 4; i++) clack(o, r, i * 0.1, 900 + i * 120, 0.5); return o; } },
  spikeUp: { n: 3, lv: -18, ref: 6, max: 30, pr: 6, rev: 0.3, pv: 0.05, make(r) { const o = buf(0.5); whoosh(o, r, 0, 0.09, 1200, 5200, 0.9); clack(o, r, 0.05, 1500, 1, 1); clack(o, r, 0.06, 2150, 0.7, 1); thud(o, r, 0.05, 105, 0.8, 0.1); return o; } },

  // ───── Confirmaciones (2D, solo para ti) ─────
  hit: { n: 2, lv: -21.5, pr: 7, pv: 0.02, make(r) { const o = buf(0.08); modal(o, { f: 1750, parts: [[1, 1, 0.05], [1.52, 0.7, 0.04]], g: 0.8 }); add(o, { d: 0.008, hp: 3000, g: 0.7, rng: r }); return o; } },
  head: { n: 1, lv: -18.5, pr: 8, make(r) { const o = buf(0.42); add(o, { d: 0.03, bp: 2600, g: 1.3, r: 0.03, rng: r }); modal(o, { f: 2350, parts: [[1, 1, 0.32], [1.5, 0.8, 0.26], [2.02, 0.4, 0.16]], g: 0.5 }); add(o, { w: 'sin', d: 0.06, f: [480, 170, 0.015], g: 0.7, r: 0.06 }); return o; } },
  kill: { n: 1, lv: -16.5, pr: 9, rev: 0.15, make(r) { const o = buf(1); thud(o, r, 0, 62, 1.1, 0.3); modal(o, { f: mtof(81), parts: GLASS, g: 0.45 }); modal(o, { t: 0.085, f: mtof(86), parts: GLASS, g: 0.6 }); modal(o, { t: 0.085, f: mtof(74), parts: GLASS, g: 0.3 }); return o; } },
  hurt: { n: 3, lv: -17.5, pr: 8, pv: 0.04, make(r) { const o = buf(0.3); thud(o, r, 0, 68, 1.3, 0.2); add(o, { d: 0.1, bp: [1100, 380], g: 1.3, r: 0.09, rng: r }); add(o, { w: 'saw', d: 0.16, f: [210, 95], lp: 900, g: 0.35, r: 0.14 }); return drive(o, 1.8); } },
  toxic: { n: 2, lv: -24, pr: 5, make(r) { const o = buf(0.4); add(o, { d: 0.36, a: 0.03, bp: [3200, 1400], g: 0.7, r: 0.3, gr: { rate: 90, d: 1 }, rng: r }); add(o, { w: 'sin', d: 0.2, f: [160, 90], g: 0.5 }); return o; } },
  heart: { n: 1, lv: -21, pr: 6, make(r) { const o = buf(0.5); for (const [t, g] of [[0, 1], [0.19, 0.7]]) { add(o, { t, w: 'sin', d: 0.17, f: [105, 52, 0.03], a: 0.006, r: 0.16, g }); add(o, { t, d: 0.05, lp: 420, g: g * 0.8, r: 0.05, rng: r }); } return o; } },
  death: { n: 2, lv: -18, ref: 7, max: 55, pr: 7, rev: 0.4, make(r) { const o = buf(1.1); thud(o, r, 0, 70, 1, 0.3); add(o, { d: 0.8, bp: [1700, 260], bq: 1.6, g: 0.9, r: 0.6, rng: r }); modal(o, { t: 0.02, f: 520, parts: GLASS, g: 0.3 }); thud(o, r, 0.34, 85, 0.6, 0.18); return o; } },
  selfDeath: { n: 1, lv: -16.5, pr: 9, rev: 0.4, make(r) { const o = buf(1.9); thud(o, r, 0, 48, 1.4, 0.6); for (const f of [38, 39]) add(o, { w: 'saw', d: 1.7, f: [mtof(f + 12), mtof(f)], lp: [2600, 110], g: 0.35, r: 1.6 }); add(o, { d: 1.2, bp: [2400, 180], g: 0.8, r: 0.9, rng: r }); return o; } },
  healStart: { n: 1, lv: -27, ref: 4, max: 16, pr: 5, make(r) { const o = buf(1.45); modal(o, { f: 2100, parts: GLASS.map(([a, b, c]) => [a, b, c * 0.3]), g: 0.35 }); for (let i = 0; i < 6; i++) add(o, { t: 0.2 + i * 0.19, w: 'sin', d: 0.1, f: [230 + i * 45, 480 + i * 70], a: 0.01, r: 0.09, g: 0.7 }); return o; } },
  heal: { n: 1, lv: -22, ref: 4, max: 16, pr: 5, rev: 0.2, make() { const o = buf(1.1); [62, 69, 74, 78].forEach((m, i) => add(o, { t: i * 0.06, w: 'sin', d: 0.9, f: mtof(m), a: 0.03, r: 0.7, g: 0.45, fm: { r: 2, i: 0.5, k: 0.2 } })); return o; } },
  pickup: { n: 1, lv: -22, ref: 4, max: 18, pr: 5, rev: 0.2, make(r) { const o = buf(0.7); [74, 78, 81].forEach((m, i) => modal(o, { t: i * 0.05, f: mtof(m), parts: GLASS, g: 0.35 })); add(o, { t: 0.02, w: 'sin', d: 0.12, f: [260, 620], g: 0.6, a: 0.01 }); return o; } },
  spawn: { n: 1, lv: -21, pr: 7, rev: 0.4, make(r) { const o = buf(1.2); whoosh(o, r, 0, 0.5, 220, 2600, 0.7); add(o, { w: 'saw', d: 0.45, f: [73, 147], lp: [200, 1800], a: 0.3, g: 0.4 }); thud(o, r, 0.45, 73, 0.9, 0.3); [62, 69, 74].forEach((m) => modal(o, { t: 0.45, f: mtof(m), parts: GLASS, g: 0.25 })); return o; } },
  power: { n: 1, lv: -21, pr: 6, rev: 0.3, make() { const o = buf(1.3); [62, 63, 69, 74].forEach((m, i) => pluck(o, { t: i * 0.055, f: mtof(m), g: 0.6, sus: 0.994, rng: Math.random })); add(o, { w: 'saw', d: 0.5, a: 0.3, f: [73.4, 146.8], lp: [300, 1500], g: 0.2 }); return o; } }, // definitiva lista
  ready: { n: 1, lv: -29, pr: 4, make() { const o = buf(0.35); modal(o, { f: mtof(81), parts: [[1, 1, 0.25], [2, 0.3, 0.12]], g: 0.5 }); return o; } }, // habilidad lista
  fxEnd: { n: 1, lv: -24, pr: 6, rev: 0.2, make(r) { const o = buf(0.6); whoosh(o, r, 0, 0.45, 2400, 260, 0.8); add(o, { w: 'sin', d: 0.4, f: [440, 147], g: 0.4 }); return o; } },

  // ───── Objetivo ─────
  sigil: { n: 1, lv: -18, ref: 14, max: 200, floor: 0.2, pr: 8, rev: 0.6, make() { const o = buf(2.8); [62, 69, 75, 78].forEach((m, i) => modal(o, { t: i * 0.07, f: mtof(m), parts: BELL, g: 0.4 - i * 0.05 })); add(o, { w: 'sin', d: 0.7, f: [98, 73.4, 0.1], g: 0.9, r: 0.6 }); return o; } },
  sigilMine: { n: 1, lv: -17, pr: 9, rev: 0.4, make(r) { const o = buf(1.8); whoosh(o, r, 0, 0.3, 300, 3000, 0.4); [74, 78, 81, 86].forEach((m, i) => pluck(o, { t: 0.05 + i * 0.075, f: mtof(m), g: 0.7, bright: 0.8, rng: r })); add(o, { t: 0.05, w: 'sin', d: 0.6, f: [147, 73.4, 0.08], g: 0.9 }); return o; } },
  sigilDrop: { n: 1, lv: -18, ref: 10, max: 90, floor: 0.08, pr: 7, rev: 0.5, make(r) { const o = buf(1.6); [86, 81, 75, 74, 69].forEach((m, i) => modal(o, { t: 0.05 + i * 0.09, f: mtof(m) * (1 + r() * 0.004), parts: GLASS, g: 0.5 })); return o; } },
  markedMe: { n: 1, lv: -14.5, pr: 10, rev: 0.4, make(r) { const o = buf(2.2); for (let i = 0; i < 3; i++) { horn(o, r, i * 0.42, mtof(50), 0.36, 0.8, 9); horn(o, r, i * 0.42, mtof(51 + (i === 2 ? 6 : 0)), 0.36, 0.6, 9); thud(o, r, i * 0.42, 55, 0.9, 0.3); } return drive(o, 1.4); } },
  marked: { n: 1, lv: -18, ref: 16, max: 200, floor: 0.45, pr: 9, rev: 0.5, make(r) { const o = buf(1.9); for (let i = 0; i < 2; i++) { horn(o, r, i * 0.5, mtof(57), 0.42, 0.7, 5); horn(o, r, i * 0.5, mtof(58), 0.42, 0.6, 5); } thud(o, r, 0, 60, 0.8, 0.4); return o; } },
  gate: { n: 1, lv: -13, ref: 22, max: 240, floor: 0.4, pr: 10, rev: 0.9, make(r) { // la puerta despierta: tierra, trompas y campana
    const o = buf(5.6); add(o, { d: 3.4, a: 1.1, h: 0.6, r: 2.4, lp: [180, 520], g: 1.6, gr: { rate: 24, d: 0.7 }, rng: r }); stones(o, r, 0.2, 2, 16, 0.35, 200);
    thud(o, r, 1.35, 38, 1.8, 1.1); horn(o, r, 1.35, mtof(38), 3, 0.9, 7); horn(o, r, 1.42, mtof(45), 2.9, 0.7, 6); horn(o, r, 2.05, mtof(50), 2.4, 0.6, 5); horn(o, r, 2.65, mtof(54), 2, 0.6, 5);
    modal(o, { t: 1.35, f: mtof(62), parts: BELL, g: 0.7 }); modal(o, { t: 2.65, f: mtof(66), parts: BELL, g: 0.5 }); return drive(o, 1.1); } },
  extractStart: { n: 1, lv: -18, ref: 18, max: 200, floor: 0.35, pr: 9, rev: 0.6, make(r) { const o = buf(1.6); whoosh(o, r, 0, 0.6, 200, 2400, 0.8); [50, 57, 62, 66].forEach((m, i) => add(o, { t: i * 0.09, w: 'saw', d: 1.1, f: mtof(m), a: 0.05, lp: [400, 2600], r: 0.9, g: 0.25 })); thud(o, r, 0, 50, 1, 0.5); return o; } },
  escape: { n: 1, lv: -15, ref: 25, max: 240, floor: 0.6, pr: 10, rev: 0.9, make(r) { const o = buf(3); whoosh(o, r, 0, 0.9, 200, 6000, 1.3, 0.9); add(o, { w: 'sin', d: 0.8, f: [110, 1760], a: 0.3, g: 0.3 }); thud(o, r, 0.75, 45, 1.6, 0.9); [62, 69, 74, 78, 86].forEach((m) => modal(o, { t: 0.75, f: mtof(m), parts: BELL, g: 0.35 })); return o; } },
  shiftWarn: { n: 1, lv: -21, pr: 9, stereo: true, make(r) { return st(5.1, (L, R) => { // temblor creciente que se acelera
    for (const o of [L, R]) { add(o, { d: 5.05, a: 4.6, h: 0.1, r: 1.5, lp: [150, 460], g: 1.7, gr: { rate: 18, d: 0.8 }, rng: r }); stones(o, r, 0.4, 4.9, 22, 0.14, 320); }
    let t = 0, k = 0; while (t < 4.8) { thud(k++ % 2 ? L : R, r, t, 58, 0.25 + t * 0.11, 0.3); t += 0.62 - t * 0.085; } }); } },
  shift: { n: 2, lv: -16, ref: 7, max: 60, pr: 8, rev: 0.5, make(r) { // piedra contra piedra y golpe de cierre
    const o = buf(2.7); add(o, { d: 2, a: 0.12, h: 1.6, r: 2, bp: (t) => 330 + 130 * Math.sin(t * 5), bq: 0.9, g: 1.4, gr: { rate: 55, d: 1 }, rng: r }); add(o, { d: 2, a: 0.1, h: 1.6, r: 2, lp: 170, g: 1.8, gr: { rate: 20, d: 0.7 }, rng: r });
    add(o, { d: 1.9, a: 0.2, h: 1.4, r: 2, bp: 1500, bq: 1.6, g: 0.3, gr: { rate: 90, d: 1 }, rng: r }); stones(o, r, 0.1, 1.9, 12, 0.3, 380); thud(o, r, 1.95, 52, 2.2, 0.45); add(o, { t: 1.95, d: 0.5, bp: 480, g: 1.4, r: 0.35, rng: r }); stones(o, r, 2, 2.5, 7, 0.3, 700); return o; } },
  shiftFar: { n: 1, lv: -19, pr: 8, stereo: true, make(r) { return st(3, (L, R) => { for (const o of [L, R]) { add(o, { d: 2.4, a: 0.1, h: 1.7, r: 1.6, lp: 260, g: 1.6, gr: { rate: 16, d: 0.8 }, rng: r }); thud(o, r, 1.95, 44, 1.3, 0.8); } }); } },
  collapse: { n: 1, lv: -13.5, pr: 10, rev: 0.7, stereo: true, make(r) { return st(5, (L, R) => { [L, R].forEach((o, i) => { // cuerno de guerra: Re y Mi♭ rozándose
    horn(o, r, 0, mtof(38) * (1 + i * 0.003), 2.4, 1.1, 10); horn(o, r, 0.05, mtof(45), 2.3, 0.6, 8); horn(o, r, 2.3, mtof(39), 2.5, 1.1, 10); horn(o, r, 2.35, mtof(46), 2.4, 0.6, 8);
    thud(o, r, 0, 40, 1.4, 1); thud(o, r, 2.3, 38, 1.6, 1.2); modal(o, { t: 2.3, f: 98 * (1 + i * 0.01), parts: BELL, g: 0.6 }); drive(o, 1.3); }); }); } },

  // ───── Habilidades (Q) ─────
  q_vesper: { n: 1, lv: -14, ref: 10, max: 80, pr: 8, rev: 0.7, make(r) { // sale del muro: aspiración, cristal y lamento
    const o = buf(1.5); add(o, { d: 0.26, a: 0.24, h: 0.02, bp: [400, 5200], g: 1.1, rng: r }); thud(o, r, 0.26, 72, 1.3, 0.35); modal(o, { t: 0.26, f: 620, parts: GLASS, g: 0.7 }); modal(o, { t: 0.27, f: 657, parts: GLASS, g: 0.6 });
    for (const f of [880, 932]) add(o, { t: 0.26, w: 'sin', d: 1, f: [f, f * 0.5], vib: { f: 7, d: 0.03 }, a: 0.02, r: 0.9, g: 0.28 }); return o; } },
  q_vesperIn: { n: 1, lv: -21, ref: 6, max: 40, pr: 6, rev: 0.4, make(r) { const o = buf(0.6); whoosh(o, r, 0, 0.45, 3200, 300, 1, 2); add(o, { w: 'sin', d: 0.4, f: [932, 311], g: 0.35 }); return o; } },
  q_brann: { n: 1, lv: -14.5, ref: 9, max: 75, pr: 8, rev: 0.5, make(r) { // bloque que sube y encaja
    const o = buf(1.3); add(o, { d: 0.32, a: 0.02, h: 0.26, r: 1, bp: [260, 620], bq: 0.8, g: 1.7, gr: { rate: 70, d: 1 }, rng: r }); thud(o, r, 0.3, 50, 2, 0.5); clack(o, r, 0.3, 360, 0.5); add(o, { t: 0.3, d: 0.3, lp: [2600, 300], g: 1.2, r: 0.25, rng: r }); stones(o, r, 0.36, 1.1, 12, 0.35, 650); return o; } },
  q_iria: { n: 1, lv: -16.5, ref: 12, max: 80, pr: 8, rev: 0.9, make() { // sonar limpio con ecos
    const o = buf(1.9); for (let i = 0; i < 4; i++) { add(o, { t: i * 0.27, w: 'sin', d: 0.6, f: [1244, 1175, 0.05], a: 0.002, r: 0.45, g: 0.8 * 0.42 ** i }); add(o, { t: i * 0.27, w: 'sin', d: 0.3, f: 2350, r: 0.2, g: 0.2 * 0.42 ** i }); } add(o, { w: 'sin', d: 0.7, f: [90, 420], a: 0.05, g: 0.35 }); return o; } },
  q_kite: { n: 1, lv: -16, ref: 8, max: 60, pr: 7, rev: 0.3, make(r) { // latigazo eléctrico ascendente
    const o = buf(0.55); add(o, { d: 0.24, a: 0.01, bp: [450, 6500], bq: 1.3, g: 1.6, r: 0.4, gr: { rate: 420, d: 0.9 }, rng: r }); add(o, { w: 'saw', d: 0.2, f: [160, 1500], lp: 4200, am: { f: 95, d: 0.9 }, g: 0.5, r: 0.26 }); add(o, { t: 0.18, d: 0.3, hp: 2500, g: 0.5, r: 0.22, gr: { rate: 60, d: 1 }, rng: r }); return drive(o, 1.4); } },
  q_mora: { n: 1, lv: -22, ref: 5, max: 26, pr: 6, make(r) { // madera que cruje y dientes que se arman
    const o = buf(0.95); for (let i = 0; i < 9; i++) modal(o, { t: 0.05 + i * 0.045 * (1 + r() * 0.3), f: 330 + i * 38, parts: [[1, 1, 0.05], [2.4, 0.6, 0.03]], g: 0.45 }); add(o, { d: 0.3, bp: 900, g: 0.6, a: 0.05, gr: { rate: 110, d: 1 }, rng: r }); clack(o, r, 0.6, 760, 0.7); clack(o, r, 0.66, 980, 0.5); return o; } },
  q_nox: { n: 1, lv: -19, ref: 7, max: 45, pr: 7, rev: 0.4, make(r) { // doble aleteo: uno a cada lado, y una risa rota
    const o = buf(0.95); for (const [t, k] of [[0, 1], [0.12, 1.5]]) { whoosh(o, r, t, 0.13, 900 * k, 3600 * k, 1, 2); add(o, { t: t + 0.03, w: 'sin', d: 0.12, f: [700 * k, 350 * k], g: 0.4 }); }
    for (let i = 0; i < 4; i++) add(o, { t: 0.3 + i * 0.1, w: 'tri', d: 0.08, f: [mtof(75 - i * 1), mtof(70 - i)], g: 0.35 * 0.8 ** i, r: 0.1, bp: 1100, bq: 1.5 }); return o; } },
  // ───── Definitivas (X): se oyen en todo el mapa ─────
  x_vesper: { n: 1, lv: -14, ref: 20, max: 200, floor: 0.32, pr: 9, rev: 1, make(r) { // coro espectral que se hunde medio tono
    const o = buf(3); add(o, { d: 0.5, a: 0.48, bp: [300, 4200], g: 1.2, rng: r }); for (const m of [62, 63, 69, 74.3]) for (const [fr, g] of [[700, 1], [1150, 0.6], [2700, 0.25]]) add(o, { t: 0.4, w: 'saw', d: 2.4, f: [mtof(m), mtof(m - 1)], vib: { f: 5.5, d: 0.008 }, a: 0.1, h: 0.6, r: 1.9, bp: fr, bq: 5, g: g * 0.5, rng: r }); thud(o, r, 0.45, 42, 1.2, 0.8); return o; } },
  x_brann: { n: 1, lv: -12.5, ref: 20, max: 220, floor: 0.4, pr: 10, rev: 1, make(r) { // martillo sobre yunque y terremoto
    const o = buf(3.2); for (const [t, g] of [[0, 0.7], [0.38, 1]]) { modal(o, { t, f: 415, parts: METAL.map(([a, b, c]) => [a, b, c * 2]), g: g * 0.7 }); thud(o, r, t, 46, g * 1.8, 0.6); add(o, { t, d: 0.02, hp: 2000, g, rng: r }); } add(o, { t: 0.4, d: 2.5, a: 0.1, h: 0.8, r: 2.2, lp: [420, 110], g: 2, gr: { rate: 26, d: 0.9 }, rng: r }); stones(o, r, 0.5, 2.4, 18, 0.35, 300); return drive(o, 1.2); } },
  x_iria: { n: 1, lv: -15.5, ref: 20, max: 200, floor: 0.35, pr: 9, rev: 1, make() { // cristales que ascienden por tritonos
    const o = buf(3); [62, 68, 74, 80, 86, 92].forEach((m, i) => { modal(o, { t: i * 0.11, f: mtof(m), parts: BELL, g: 0.4 }); add(o, { t: i * 0.11, w: 'sin', d: 2.2, f: mtof(m), a: 0.15, r: 1.7, g: 0.16, vib: { f: 4 + i * 0.3, d: 0.004 } }); }); return o; } },
  x_kite: { n: 1, lv: -14.5, ref: 18, max: 180, floor: 0.3, pr: 9, rev: 0.6, make(r) { // turbina que arranca y descarga
    const o = buf(2.1); add(o, { w: 'saw', d: 1, a: 0.3, h: 0.6, r: 1.2, f: [70, 740], lp: [500, 6000], g: 0.6 }); add(o, { w: 'saw', d: 1, a: 0.3, h: 0.6, r: 1.2, f: [105, 1118], lp: [500, 6000], g: 0.4 }); add(o, { d: 1, a: 0.9, hp: 2200, g: 0.5, gr: { rate: 50, d: 1 }, rng: r }); add(o, { t: 0.98, d: 0.6, bp: [6000, 700], g: 1.7, r: 0.45, gr: { rate: 240, d: 0.9 }, rng: r }); thud(o, r, 0.98, 60, 1.5, 0.5); return drive(o, 1.5); } },
  x_mora: { n: 1, lv: -15, ref: 18, max: 180, floor: 0.3, pr: 9, rev: 0.7, make(r) { // raíces que revientan y gas
    const o = buf(2.8); thud(o, r, 0, 44, 1.3, 0.6); for (let i = 0; i < 16; i++) modal(o, { t: r() * 1.1, f: 170 + r() * 300, parts: [[1, 1, 0.07], [2.3, 0.6, 0.05]], g: 0.45 }); add(o, { t: 0.1, d: 2.6, a: 0.4, h: 0.5, r: 2.2, bp: [600, 3400], bq: 0.8, g: 0.9, gr: { rate: 40, d: 0.7 }, rng: r }); for (const m of [38, 39, 44]) add(o, { w: 'saw', d: 2.4, a: 0.3, f: mtof(m), lp: [900, 200], r: 2, g: 0.35, am: { f: 6, d: 0.6 } }); return o; } },
  x_nox: { n: 1, lv: -14, ref: 22, max: 220, floor: 0.45, pr: 9, rev: 0.8, make(r) { // platillo invertido, silencio y caída al vacío
    const o = buf(3.2), c = buf(0.8); modal(c, { f: 610, parts: [[1, 1, 0.8], [1.34, 0.9, 0.7], [1.87, 0.8, 0.6], [2.61, 0.7, 0.6], [3.7, 0.6, 0.5]], g: 0.4 }); add(c, { d: 0.8, hp: 2500, g: 0.5, r: 0.8, rng: r }); reverse(c); for (let i = 0; i < c.length; i++) o[i] += c[i];
    add(o, { t: 0.92, w: 'sin', d: 2.1, f: [130, 31, 0.35], g: 1.6, r: 1.9 }); add(o, { t: 0.92, w: 'saw', d: 1.8, f: [311, 78, 0.3], lp: [2400, 120], g: 0.6, r: 1.5 }); add(o, { t: 0.92, w: 'saw', d: 1.8, f: [294, 73, 0.3], lp: [2400, 120], g: 0.6, r: 1.5 }); return drive(o, 1.4); } },

  // ───── Entidades ─────
  trap: { n: 1, lv: -14.5, ref: 9, max: 65, pr: 8, rev: 0.4, make(r) { const o = buf(0.9); clack(o, r, 0, 940, 1.6, 1); modal(o, { f: 1310, parts: METAL.map(([a, b, c]) => [a, b, c * 0.7]), g: 0.6 }); thud(o, r, 0.01, 90, 1.3, 0.2); for (let i = 0; i < 6; i++) modal(o, { t: 0.05 + r() * 0.25, f: 300 + r() * 400, parts: [[1, 1, 0.05], [2.4, 0.6, 0.03]], g: 0.4 }); return drive(o, 1.6); } },
  boom: { n: 2, lv: -9.5, ref: 11, max: 130, pr: 9, rev: 0.8, make(r) { const o = buf(1.7); add(o, { d: 0.02, hp: 1200, g: 1.4, a: 0.0004, rng: r }); add(o, { w: 'sin', d: 0.9, f: [150, 32, 0.07], g: 1.8, r: 0.8 }); add(o, { d: 1.3, lp: [6500, 160], g: 1.8, r: 0.95, rng: r }); drive(o, 2.8); stones(o, r, 0.25, 1.4, 12, 0.16, 800); return slap(o, [[0.07, 0.2], [0.15, 0.14]]); } },
  fuse: { n: 1, lv: -23, ref: 5, max: 26, pr: 6, make() { const o = buf(1.62); let t = 0; while (t < 1.56) { add(o, { t, w: 'sin', d: 0.05, f: 1500 + t * 700, r: 0.045, g: 0.6 + t * 0.3 }); t += 0.24 - t * 0.12; } return o; } },
  wallBreak: { n: 1, lv: -15, ref: 9, max: 70, pr: 7, rev: 0.4, make(r) { const o = buf(1.5); thud(o, r, 0, 58, 1.4, 0.4); add(o, { d: 0.8, lp: [3800, 350], g: 1.3, r: 0.6, gr: { rate: 70, d: 0.9 }, rng: r }); stones(o, r, 0, 1.2, 26, 0.5, 520); return o; } },
  trapBreak: { n: 1, lv: -22, ref: 6, max: 30, pr: 5, make(r) { const o = buf(0.4); clack(o, r, 0, 1050, 0.6); for (let i = 0; i < 5; i++) modal(o, { t: r() * 0.15, f: 380 + r() * 500, parts: [[1, 1, 0.05], [2.4, 0.6, 0.03]], g: 0.5 }); return o; } },
  decoyPop: { n: 1, lv: -17, ref: 8, max: 55, pr: 7, rev: 0.4, make(r) { const o = buf(1); add(o, { d: 0.12, bp: [900, 2600], g: 1.4, r: 0.1, rng: r }); add(o, { w: 'sin', d: 0.1, f: [240, 760], g: 0.9 }); for (let i = 0; i < 4; i++) add(o, { t: 0.14 + i * 0.1, w: 'tri', d: 0.08, f: [mtof(70 + i * 2), mtof(75 + i * 2)], bp: 1300, bq: 1.5, g: 0.4 }); modal(o, { t: 0.02, f: 1480, parts: GLASS, g: 0.3 }); return o; } },

  // ───── Ronda y partida ─────
  round: { n: 1, lv: -20, pr: 8, rev: 0.5, stereo: true, make(r) { return st(2.6, (L, R) => { [50, 57, 62, 63, 66, 69, 74].forEach((m, i) => pluck(i % 2 ? L : R, { t: i * 0.07, f: mtof(m), g: 0.7, rng: r })); for (const o of [L, R]) thud(o, r, 0.45, 62, 0.9, 0.7); }); } },
  live: { n: 1, lv: -13.5, pr: 10, rev: 0.7, stereo: true, make(r) { return st(4, (L, R) => { [L, R].forEach((o, i) => { for (const [t, g] of [[0, 0.5], [0.11, 0.6], [0.22, 0.8], [0.36, 1.7]]) { thud(o, r, t, 56, g, 0.55); add(o, { t, d: 0.03, bp: 900, g: g * 0.7, rng: r }); } modal(o, { t: 0.36, f: 110 * (1 + i * 0.006), parts: BELL, g: 0.8 }); horn(o, r, 0.36, mtof(50), 1.7, 0.8, 7); horn(o, r, 0.36, mtof(57) * (1 + i * 0.002), 1.7, 0.7, 7); horn(o, r, 0.7, mtof(62), 1.4, 0.5, 6); }); }); } },
  win: { n: 1, lv: -14.5, pr: 10, rev: 0.6, stereo: true, make(r) { return st(4, (L, R) => { [L, R].forEach((o, i) => { [[0, 50], [0, 57], [0.2, 62], [0.4, 66], [0.6, 69], [0.6, 74]].forEach(([t, m]) => horn(o, r, t, mtof(m) * (1 + i * 0.002), 2.8 - t, 0.55, 7)); thud(o, r, 0, 55, 1, 0.5); thud(o, r, 0.6, 49, 1.5, 0.8); [74, 78, 81, 86].forEach((m, j) => modal(o, { t: 0.6 + j * 0.08 + i * 0.02, f: mtof(m), parts: BELL, g: 0.22 })); }); }); } },
  lose: { n: 1, lv: -16.5, pr: 10, rev: 0.6, stereo: true, make(r) { return st(3.6, (L, R) => { [L, R].forEach((o, i) => { [[0, 57], [0.4, 54], [0.8, 51], [1.2, 50]].forEach(([t, m]) => horn(o, r, t, mtof(m) * (1 + i * 0.003), t === 1.2 ? 2.2 : 0.5, 0.6, 3)); horn(o, r, 1.2, mtof(38), 2.2, 0.8, 3); thud(o, r, 1.2, 42, 1.4, 1); }); }); } },
  matchWin: { n: 1, lv: -13, pr: 10, rev: 0.8, stereo: true, make(r) { return st(6, (L, R) => { [L, R].forEach((o, i) => { [[0, 50], [0, 57], [0.3, 62], [0.6, 63], [0.9, 66], [1.2, 69], [1.5, 74], [1.5, 78], [1.5, 38]].forEach(([t, m]) => horn(o, r, t, mtof(m) * (1 + i * 0.002), t < 1.5 && t > 0 ? 0.6 : 4 - t, 0.5, 7)); for (const t of [0, 0.3, 0.6, 0.9, 1.05, 1.2, 1.35, 1.5]) thud(o, r, t, 52, t === 1.5 ? 1.8 : 0.7, 0.5); [74, 78, 81, 86, 90].forEach((m, j) => modal(o, { t: 1.5 + j * 0.09, f: mtof(m), parts: BELL, g: 0.25 })); }); }); } },
  matchLose: { n: 1, lv: -16, pr: 10, rev: 0.8, stereo: true, make(r) { return st(5, (L, R) => { [L, R].forEach((o, i) => { horn(o, r, 0, mtof(38), 4.5, 0.9, 3); horn(o, r, 0, mtof(45), 2, 0.6, 3); horn(o, r, 1.8, mtof(44), 2.8, 0.6, 3); [69, 66, 63, 62].forEach((m, j) => pluck(j % 2 ? L : R, { t: 0.4 + j * 0.45, f: mtof(m), g: 0.4, rng: r })); thud(o, r, 0, 40, 1.3, 1); }); }); } },
  tick: { n: 1, lv: -22, pr: 7, make(r) { const o = buf(0.16); modal(o, { f: 740, parts: [[1, 1, 0.09], [2.7, 0.5, 0.04]], g: 0.8 }); add(o, { d: 0.01, bp: 2600, g: 0.7, rng: r }); return o; } },
  tickSoft: { n: 1, lv: -28, pr: 5, make() { const o = buf(0.16); modal(o, { f: 587, parts: [[1, 1, 0.1], [2, 0.3, 0.05]], g: 0.8 }); return o; } },

  // ───── Interfaz ─────
  ui_hover: { n: 2, lv: -35, pr: 2, pv: 0.03, make() { const o = buf(0.05); modal(o, { f: 1480, parts: [[1, 1, 0.035]], g: 0.8, a: 0.002 }); return o; } },
  ui_click: { n: 1, lv: -27, pr: 4, make(r) { const o = buf(0.12); modal(o, { f: 590, parts: STONE.map(([a, b, c]) => [a, b, c * 0.6]), g: 0.8 }); add(o, { d: 0.01, bp: 2200, g: 0.7, rng: r }); return o; } },
  ui_buy: { n: 1, lv: -23, pr: 5, make() { const o = buf(0.5); [[0, 86], [0.06, 93]].forEach(([t, m]) => modal(o, { t, f: mtof(m), parts: METAL.map(([a, b, c]) => [a, b * 0.8, c * 0.7]), g: 0.5 })); return o; } },
  ui_error: { n: 1, lv: -25, pr: 5, make() { const o = buf(0.26); for (const t of [0, 0.1]) add(o, { t, w: 'saw', d: 0.09, f: [156, 147], lp: 900, g: 0.8, r: 0.12 }); return o; } },
  ui_ready: { n: 1, lv: -21, pr: 6, rev: 0.25, make(r) { const o = buf(1.1); thud(o, r, 0, 73, 0.8, 0.25); [62, 69, 74].forEach((m, i) => pluck(o, { t: i * 0.05, f: mtof(m), g: 0.7, sus: 0.993, rng: r })); return o; } },
  equip: { n: 2, lv: -25, pr: 5, make(r) { const o = buf(0.5); whoosh(o, r, 0, 0.2, 400, 1300, 0.4); clack(o, r, 0.12, 620, 0.7); clack(o, r, 0.24, 930, 0.9); thud(o, r, 0.24, 150, 0.6, 0.1); return o; } },

  // ───── Bucles ─────
  l_wind: { lv: -41, loop: 7, pr: 9, stereo: true, make(r) { return st(8.5, (L, R) => { for (const o of [L, R]) { const p = r() * 6; add(o, { d: 8.5, a: 0.01, h: 9, bp: (t) => 330 + 150 * Math.sin(p + t * TAU7) + 70 * Math.sin(p + t * TAU7 * 3), bq: 1.3, g: 0.8, rng: r }); add(o, { d: 8.5, a: 0.01, h: 9, lp: 120, g: 0.8, rng: r }); } }); } },
  l_saw: { lv: -25, loop: 2, ref: 4.5, max: 17, pr: 4, rev: 0.2, make(r) { const o = buf(2.5); add(o, { d: 2.5, a: 0.01, h: 9, bp: 2900, bq: 2.5, g: 1, gr: { rate: 96, d: 0.9 }, rng: r }); for (const [f, g] of [[196, 0.35], [392.5, 0.25], [1177, 0.12]]) add(o, { w: 'saw', d: 2.5, h: 9, f, lp: 3000, am: { f: 16, d: 0.5 }, g, rng: r }); return o; } },
  l_gate: { lv: -24, loop: 4, ref: 9, max: 60, pr: 6, rev: 0.5, make(r) { const o = buf(4.5); for (const [f, g] of [[73.5, 1], [110.25, 0.6], [147.25, 0.5], [220.5, 0.25]]) add(o, { w: 'saw', d: 4.5, h: 9, f, lp: (t) => 500 + 260 * Math.sin(t * Math.PI / 2), g: g * 0.4, rng: r }); return o; } },
  l_sigil: { lv: -31, loop: 4, ref: 3, max: 14, pr: 3, rev: 0.4, make(r) { const o = buf(4.5); for (const [f, g, m] of [[587.5, 1, 0.5], [622.25, 0.5, 0.75], [880.25, 0.6, 0.25]]) add(o, { w: 'sin', d: 4.5, h: 9, f, am: { f: m, d: 0.8 }, g: g * 0.5 }); return o; } },
  l_miasma: { lv: -21, loop: 3, ref: 7, max: 38, pr: 6, rev: 0.3, make(r) { const o = buf(3.5); add(o, { d: 3.5, h: 9, bp: (t) => 1500 + 500 * Math.sin(t * TAU / 3), bq: 0.7, g: 0.6, gr: { rate: 30, d: 0.6 }, rng: r }); for (let i = 0; i < 16; i++) add(o, { t: r() * 3.2, w: 'sin', d: 0.14, f: [130 + r() * 150, 320 + r() * 260], a: 0.02, g: 0.5, r: 0.12 }); for (const f of [77.67, 73.33]) add(o, { w: 'saw', d: 3.5, h: 9, f, lp: 260, g: 0.4 }); return o; } },
  l_extract: { lv: -17.5, loop: 1, ref: 12, max: 150, floor: 0.25, pr: 9, rev: 0.5, make(r) { // un segundo de pulso; se acelera y sube al avanzar
    const o = buf(1.2); for (const [f, g] of [[147, 1], [220, 0.7], [294, 0.6], [370, 0.35]]) add(o, { w: 'saw', d: 1.2, h: 9, f, lp: 1700, am: { f: 8, d: 0.65 }, g: g * 0.35, rng: r }); add(o, { d: 1.2, h: 9, bp: 1100, bq: 3, am: { f: 4, d: 0.8 }, g: 0.4, rng: r }); return o; } },
};
const TAU = Math.PI * 2, TAU7 = TAU / 7;
