// Instrumentos de la banda sonora (mismo formato que sfx.js). root: nota MIDI a la que suena el búfer.
import { buf, add, modal, pluck, drive, reverse, sweep, mtof, BELL } from './dsp.js';

const LYRE = [45, 50, 55, 60, 65, 70, 75, 81];
const skin = (o, r, f, len, g, slapF) => { add(o, { w: 'sin', d: len, f: [f * 2.1, f, 0.03], g, r: len, a: 0.001 }); modal(o, { f: f * 1.59, parts: [[1, 0.35, len * 0.5], [1.36, 0.22, len * 0.4], [1.9, 0.12, len * 0.25]], g }); add(o, { d: 0.05, bp: slapF, bq: 0.9, g: g * 0.8, r: 0.045, rng: r }); return o; };

export const INSTR = {
  m_taiko: { n: 3, lv: -14, pv: 0.015, make(r) { return drive(skin(buf(1.3), r, 56, 1.15, 1, 420), 1.3); } },
  m_dum: { n: 3, lv: -17, pv: 0.01, make(r) { return skin(buf(0.7), r, 88, 0.6, 1, 700); } },
  m_tek: { n: 4, lv: -22, pv: 0.03, make(r) { const o = buf(0.16); add(o, { d: 0.1, bp: 2100, bq: 1.3, g: 1, r: 0.07, rng: r }); modal(o, { f: 540, parts: [[1, 0.6, 0.09], [1.6, 0.5, 0.07], [2.3, 0.3, 0.05]] }); return o; } },
  m_ka: { n: 2, lv: -22, pv: 0.02, make(r) { const o = buf(0.14); modal(o, { f: 980, parts: [[1, 1, 0.06], [1.83, 0.6, 0.04], [2.9, 0.3, 0.02]] }); add(o, { d: 0.012, hp: 2000, g: 0.6, rng: r }); return o; } },
  m_shaker: { n: 4, lv: -28, pv: 0.04, make(r) { const o = buf(0.12); add(o, { d: 0.11, a: 0.018, hp: 5200, g: 1, r: 0.09, gr: { rate: 500, d: 0.7 }, rng: r }); return o; } },
  m_gong: { n: 1, lv: -17, make(r) { const o = buf(6); for (const [ra, g, d] of [[1, 1, 6], [1.47, 0.7, 5], [2.09, 0.6, 4.6], [2.56, 0.5, 4], [3.39, 0.4, 3], [4.77, 0.3, 2.4], [6.2, 0.2, 1.6]]) modal(o, { f: 73.4, parts: [[ra, g, d], [ra * 1.006, g * 0.7, d]], g: 0.5, a: 0.004 * ra }); add(o, { d: 0.1, lp: 900, g: 0.8, rng: r }); return o; } },
  m_rise: { n: 1, lv: -22, make(r) { const o = buf(3.4); modal(o, { f: 455, parts: [[1, 1, 3], [1.34, 0.9, 2.6], [1.87, 0.8, 2.4], [2.61, 0.7, 2], [3.7, 0.6, 2]], g: 0.3 }); add(o, { d: 3.4, hp: 1800, g: 0.4, r: 3, rng: r }); return reverse(o); } },
  // Lira: cuerdas pulsadas cada quinta aprox., afinadas al instante con playbackRate
  ...Object.fromEntries(LYRE.map((m) => ['m_lyre' + m, { n: 1, lv: -18, root: m, make(r) { const o = buf(m > 65 ? 2 : 2.8); pluck(o, { f: mtof(m), bright: 0.42, sus: m > 65 ? 0.993 : 0.9965, rng: r }); return o; } }])),
  m_bell: { n: 1, lv: -22, root: 74, make() { const o = buf(3); modal(o, { f: mtof(74), parts: BELL, g: 0.5 }); return o; } },
  // Bordón de arco: sierras con roce y batido lento
  m_drone: { lv: -20, loop: 6, root: 38, stereo: true, make(r) { return [0, 1].map((c) => { const o = buf(6.8), f = mtof(38); for (const [k, g] of [[1, 1], [1.003 + c * 0.0014, 0.8], [0.9965 - c * 0.001, 0.8], [2.002, 0.35]]) add(o, { w: 'saw', d: 6.8, a: 0.001, h: 9, f: f * k, g: g * 0.3, rng: r }); sweep(o, (t) => 520 + 230 * Math.sin(Math.PI * 2 * t / 6 + c * 1.3), 1.1); add(o, { d: 6.8, a: 0.001, h: 9, bp: 1300, bq: 2, g: 0.05, gr: { rate: 14, d: 0.8 }, rng: r }); return o; }); } },
  // Coro «ah» en Re3
  m_choir: { lv: -20, loop: 5, root: 50, stereo: true, make(r) { return [0, 1].map((c) => { const s = buf(5.8), o = buf(5.8), f = mtof(50); for (let i = 0; i < 4; i++) add(s, { w: 'saw', d: 5.8, a: 0.001, h: 9, f: f * (1 + (i - 1.5) * 0.0045 + c * 0.001), vib: { f: 4.4 + i * 0.35, d: 0.0045 }, g: 0.3, rng: r }); for (const [fr, q, g] of [[640, 5, 1], [1080, 6, 0.6], [2500, 8, 0.16]]) { const x = s.slice(); band(x, fr, q); for (let i = 0; i < o.length; i++) o[i] += x[i] * g; } return o; }); } },
  m_sub: { lv: -20, loop: 3, root: 26, make() { const o = buf(3.4), f = 110 / 3; add(o, { w: 'sin', d: 3.4, a: 0.001, h: 9, f, g: 1 }); add(o, { w: 'sin', d: 3.4, a: 0.001, h: 9, f: f * 2, g: 0.45 }); return drive(o, 1.4); } },
  m_bass: { n: 2, lv: -18, root: 38, make(r) { const o = buf(0.5), f = mtof(38); add(o, { w: 'saw', d: 0.48, f, lp: [1500, 190, 0.07], q: 1.6, g: 0.8, r: 0.42, rng: r }); add(o, { w: 'sq', d: 0.48, f: f / 2, lp: 260, g: 0.6, r: 0.42, rng: r }); return drive(o, 1.5); } },
};
function band(o, f, q) { const y = o.slice(); o.fill(0); let s1 = 0, s2 = 0; const g = Math.tan(Math.PI * f / 44100), k = 1 / q, a1 = 1 / (1 + g * (g + k)); for (let i = 0; i < y.length; i++) { const v3 = y[i] - s2, v1 = a1 * s1 + g * a1 * v3, v2 = s2 + g * v1; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; o[i] = k * v1; } }
export const lyreFor = (m) => LYRE.reduce((b, x) => (Math.abs(x - m) < Math.abs(b - m) ? x : b));
