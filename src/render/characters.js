// Los seis competidores: modelo (una malla con piel por personaje) y esqueleto con animación procedural.
import * as THREE from 'three';
import { Sculpt, mat, lathe, plate, cloth, wrap, horn, bar, prof, rbox, ball, ring, rock, grid, hash, curve, bodyMaterial, veilMaterial, lookUniforms } from './sculpt.js';
import { buildWeapon } from './weapons.js';
import { WEAPONS } from '../core/config.js';

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const { sin, cos, PI, abs, max, min } = Math;

// ---------- esqueleto en reposo (metros, de pie, brazos caídos, mirando a −z) ----------
const PARENT = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armR: 'chest', foreR: 'armR', handR: 'foreR', armL: 'chest', foreL: 'armL', handL: 'foreL',
  thighR: 'hips', shinR: 'thighR', footR: 'shinR', thighL: 'hips', shinL: 'thighL', footL: 'shinL', back1: 'chest', back2: 'back1', back3: 'back2', float: 'chest' };
const UP = 0.285, FO = 0.255, TH = 0.425, SH = 0.42;
function joints({ sh = 0.185, hip = 0.095, back = [0, 1.36, 0.13], blen = 0.32, flt = [0, 1.3, 0.1] } = {}) {
  const J = { hips: [0, 0.95, 0], spine: [0, 1.06, 0], chest: [0, 1.2, 0], neck: [0, 1.47, 0.01], head: [0, 1.54, 0] };
  for (const [s, k] of [['R', 1], ['L', -1]]) {
    J['arm' + s] = [sh * k, 1.41, 0.01]; J['fore' + s] = [sh * k, 1.41 - UP, 0.01]; J['hand' + s] = [sh * k, 1.41 - UP - FO, 0.01];
    J['thigh' + s] = [hip * k, 0.93, 0]; J['shin' + s] = [hip * k, 0.93 - TH, 0]; J['foot' + s] = [hip * k, 0.93 - TH - SH, 0.01];
  }
  J.back1 = back; J.back2 = [back[0], back[1] - blen, back[2]]; J.back3 = [back[0], back[1] - blen * 2, back[2]]; J.float = flt;
  return Object.fromEntries(Object.keys(PARENT).map((k) => [k, J[k]]));
}

// ---------- piezas comunes ----------
const torsoW = (x, y) => { const a = smooth(0.98, 1.1, y), b = smooth(1.12, 1.26, y); return [['hips', 1 - a], ['spine', a * (1 - b)], ['chest', a * b]]; };
const skirtW = (y0, y1) => (x, y) => { const d = smooth(y0, y1, y) * 0.85, r = smooth(-0.12, 0.12, x); return [['hips', 1 - d], ['thighR', d * r], ['thighL', d * (1 - r)]]; };
/** Peso a lo largo de la cadena trasera (capas y faldones). */
const backW = (S, top = 'chest') => { const y1 = S.J.back1[1], y2 = S.J.back2[1], y3 = S.J.back3[1]; return (x, y) => { const a = smooth(y1 + 0.02, y1 - 0.1, y), b = smooth(y2 + 0.09, y2 - 0.09, y), c = smooth(y3 + 0.09, y3 - 0.09, y); return [[top, 1 - a], ['back1', a * (1 - b)], ['back2', a * b * (1 - c)], ['back3', a * b * c]]; }; };

function torso(S, m, { w = 1, d = 0.7, waist = 0.132 } = {}) {
  S.add(lathe([[0.02, 0.84], [0.13, 0.87], [0.168, 0.95], [waist + 0.012, 1.05], [waist, 1.12], [0.158, 1.22], [0.186, 1.32], [0.17, 1.4], [0.095, 1.455], [0.062, 1.48], [0.058, 1.56]], 26, w, d), m, null, { w: torsoW });
}
/** Mano derecha: dedos hacia −y, palma hacia −x, pulgar hacia −z. curl 0 abierta … 1 puño. */
export function addHand(S, bone, m, { curl = 1, index = curl, plate: pl = null, k = 1, o = {} } = {}) {
  const A = (g, mm, x = {}) => S.add(g, mm, bone, { ...o, ...x, s: k });
  A(rbox(0.032, 0.088, 0.086, 0.014, 3), m, { p: [0.002 * k, -0.05 * k, 0] });
  A(lathe([[0.036, 0.034], [0.0405, 0.03], [0.0385, 0.012], [0.033, -0.012], [0.03, -0.03]], 18, 0.92, 1.08), m); A(lathe([[0.038, 0.036], [0.043, 0.032], [0.043, 0.022], [0.038, 0.018]], 18, 0.92, 1.08), pl || m);
  const Z = [-0.032, -0.011, 0.01, 0.03], L = [1, 1.08, 1, 0.82];
  for (let f = 0; f < 4; f++) {
    const c = f === 0 ? index : curl; let x = 0.002, y = -0.09; const as = [c * 0.95 + 0.1, c * 2.1 + 0.2, c * 2.95 + 0.25], ls = [0.04, 0.027, 0.021], rs = [0.0112, 0.0102, 0.0095, 0.008];
    for (let j = 0; j < 3; j++) {
      const nx = x - sin(as[j]) * ls[j] * L[f], ny = y - cos(as[j]) * ls[j] * L[f];
      A(bar([x, y, Z[f]], [nx, ny, Z[f]], rs[j], rs[j + 1], 8), m);
      if (pl && j < 2) { const n = [cos(as[j]), -sin(as[j])]; A(bar([x + n[0] * 0.006, y + n[1] * 0.006, Z[f]], [x * 0.25 + nx * 0.75 + n[0] * 0.006, y * 0.25 + ny * 0.75 + n[1] * 0.006, Z[f]], 0.0088, 0.008, 6), pl); }
      x = nx; y = ny;
    }
  }
  A(bar([0, -0.028, -0.036], [-0.016 - 0.008 * curl, -0.06, -0.054], 0.0145, 0.0125, 8), m); A(bar([-0.016 - 0.008 * curl, -0.06, -0.054], [-0.018 - 0.03 * curl, -0.09 + 0.004 * curl, -0.05], 0.012, 0.0095, 8), m);
  if (pl) A(plate({ h: 0.07, w: [0.026, 0.036, 0.034], R: 0.06, t: 0.007, b: 0.3, nx: 6, ny: 6 }), pl, { p: [0.017 * k, -0.085 * k, 0], r: [0, -PI / 2, 0] });
}
function arms(S, m, { up = 1, fo = 1, hand = m, pl = null, elbow = m } = {}) {
  S.pair(() => {
    S.add(ball(0.068 * up, 1, 1, 0.95), m, 'armR');
    S.add(lathe([[0.062, 0.02], [0.062, -0.05], [0.055, -0.14], [0.046, -0.24], [0.046, -0.29]].map(([r, y]) => [r * up, y]), 16), m, 'armR');
    S.add(ball(0.047 * max(up, fo), 1, 1, 1, 12), elbow, 'foreR');
    S.add(lathe([[0.045, 0.01], [0.05, -0.06], [0.044, -0.15], [0.033, -0.235], [0.032, -0.26]].map(([r, y]) => [r * fo, y]), 16), m, 'foreR');
    addHand(S, 'handR', hand, { curl: 0.85, plate: pl });
  });
}
/** Bota con horma: secciones elípticas a lo largo de z, planta plana y suela. */
function boot(bw = 1, sole = false) {
  const N = 14, g = grid(18, N, (u, v, o) => {
    const z = 0.066 - v * 0.252, a = u * PI * 2, k = v === 0 ? 0.02 : curve([0.5, 0.92, 0.95, 0.86, 0.96, 1.02, 0.9, 0.35], v), hx = 0.047 * bw * k + (sole ? 0.004 : 0), top = sole ? -0.07 : curve([0.02, 0.07, 0.068, 0.04, -0.012, -0.034, -0.048, -0.068], v);
    const y0 = sole ? -0.0905 : -0.086, hy = (top - y0) / 2, cs = cos(a), sn = sin(a), q = 0.55;
    o[0] = Math.sign(cs) * abs(cs) ** q * hx * (sn > 0 ? 1 - 0.22 * sn * (sole ? 0 : 1) : 1); o[1] = y0 + hy + Math.sign(sn) * abs(sn) ** q * hy; o[2] = z;
  });
  return g;
}
function legs(S, m, bm, { th = 1, sh = 1, sole = G.dark, bw = 1 } = {}) {
  S.pair(() => {
    S.add(lathe([[0.07, 0.05], [0.092, 0.0], [0.09, -0.1], [0.074, -0.27], [0.06, -0.39], [0.058, -0.44]].map(([r, y]) => [r * th, y]), 18), m, 'thighR');
    S.add(ball(0.06 * max(th, sh), 1, 1, 1.05, 12), m, 'shinR');
    S.add(lathe([[0.056, 0.02], [0.062, -0.08], [0.058, -0.17], [0.045, -0.3], [0.042, -0.42]].map(([r, y]) => [r * sh, y]), 16, 1, 1.08), m, 'shinR');
    S.add(boot(bw), bm, 'footR'); S.add(boot(bw, true), sole, 'footR'); S.add(ball(0.04 * bw, 1, 0.5, 0.3, 10), sole, 'footR', { p: [0, -0.066, -0.176] });
    S.add(lathe([[0.043, 0.075], [0.054, 0.065], [0.054, 0.045], [0.046, 0.03]], 16, 1, 1.12), sole, 'footR', { p: [0, 0, 0.012] });
    for (let i = 0; i < 2; i++) S.add(horn([[-0.05 * bw, -0.05, -0.035 - i * 0.045], [-0.032 * bw, 0.012 - i * 0.026, -0.05 - i * 0.045], [0.032 * bw, 0.012 - i * 0.026, -0.05 - i * 0.045], [0.05 * bw, -0.05, -0.035 - i * 0.045]], 0.006, 5, 12), sole, 'footR');
  });
}
const G = { gold: mat('#c79a4b', 0.95, 0.34), bone: mat('#d8cdb4', 0, 0.55), boneD: mat('#a89a7c', 0, 0.7), dark: mat('#2a2830', 0.75, 0.42), glow: mat('#ffffff', 0, 0.4, 1.7, 1), trim: mat('#ffffff', 0.1, 0.5, 0.35, 0.9) };

// Antebrazos: compartidos con las manos en primera persona
const FORE = {
  vesper(S, b) {
    const wrapM = mat('#5a5078', 0, 0.92), sil = mat('#b9b6c6', 0.9, 0.32);
    for (let i = 0; i < 6; i++) S.add(ring(0.046 - i * 0.0018, 0.0095, 18, PI * 2, 6), wrapM, b, { p: [0, -0.07 - i * 0.027, 0], r: [PI / 2 + 0.16 * (i % 2 ? 1 : -1), 0, 0] });
    S.add(plate({ h: 0.2, w: [0.012, 0.034, 0.03, 0.002], R: 0.05, t: 0.01 }), sil, b, { p: [0.05, -0.25, 0], r: [0, -PI / 2, 0] });
    S.add(plate({ h: 0.12, w: [0.002, 0.009, 0.002], R: 0.06, t: 0.006 }), G.glow, b, { p: [0.0615, -0.2, 0], r: [0, -PI / 2, 0] });
  },
  brann(S, b) {
    const st = mat('#8f8069', 0, 0.8), dk = mat('#4b4238', 0.1, 0.75);
    S.add(lathe([[0.052, -0.03], [0.074, -0.06], [0.08, -0.14], [0.07, -0.21], [0.056, -0.24]], 9, 1, 1, 0), st, b, { flat: true });
    for (const y of [-0.07, -0.205]) S.add(lathe([[0.07, y + 0.012], [0.083, y + 0.008], [0.083, y - 0.008], [0.07, y - 0.012]], 9, 1, 1, 0), G.gold, b, { flat: true });
    S.add(rock(0.05, 0.12, 0.1, 5, 0.08, 1), dk, b, { p: [0.07, -0.135, 0], flat: true }); S.add(rbox(0.012, 0.085, 0.014, 0.004), G.glow, b, { p: [0.095, -0.135, 0] });
  },
  iria(S, b) {
    const iv = mat('#ded6c6', 0, 0.9), teal = mat('#1f4350', 0, 0.9);
    S.add(lathe([[0.05, 0.0], [0.056, -0.08], [0.07, -0.17], [0.084, -0.225], [0.08, -0.23], [0.05, -0.19]], 20, 1, 1.12), iv, b);
    S.add(lathe([[0.046, -0.12], [0.066, -0.2], [0.06, -0.205]], 18, 1, 1.12), teal, b);
    S.add(ring(0.082, 0.005, 26), G.gold, b, { p: [0, -0.226, 0], r: [PI / 2, 0, 0], s: [1, 1.12, 1] });
    S.add(plate({ h: 0.13, w: [0.004, 0.02, 0.004], R: 0.06, t: 0.007 }), G.trim, b, { p: [0.061, -0.18, 0], r: [0.12, -PI / 2, 0] });
  },
  kite(S, b) {
    const wh = mat('#e9e4d8', 0.1, 0.32), gr = mat('#33343a', 0.4, 0.5);
    S.add(plate({ h: 0.19, w: [0.03, 0.044, 0.05, 0.03], R: 0.052, t: 0.01, b: 0.14 }), wh, b, { p: [0.05, -0.235, 0], r: [0, -PI / 2, 0] });
    S.add(prof([[-0.012, -0.03], [0.05, -0.02], [0.105, 0.05], [0.04, 0.02], [-0.004, -0.16]], 0.008, 0.003), gr, b, { p: [0.062, -0.05, 0.02] });
    S.add(prof([[0.0, -0.03], [0.05, -0.022], [0.088, 0.03], [0.045, 0.006], [0.01, -0.06]], 0.0095, 0.003), G.glow, b, { p: [0.062, -0.054, 0.022] });
    S.add(ring(0.04, 0.007, 18), gr, b, { p: [0, -0.225, 0], r: [PI / 2, 0, 0] });
  },
  mora(S, b) {
    const bark = mat('#5a4330', 0, 0.88), moss = mat('#6c8a3c', 0, 0.95), th = mat('#cdbf9a', 0, 0.5);
    for (let k = 0; k < 3; k++) { const p = []; for (let i = 0; i <= 8; i++) { const a = i * 0.85 + k * 2.1, r = 0.05 - i * 0.0014; p.push([cos(a) * r, -0.02 - i * 0.026, sin(a) * r]); } S.add(horn(p, [0.012, 0.011, 0.006], 7, 22), k === 1 ? moss : bark, b); }
    for (let i = 0; i < 5; i++) { const a = i * 1.7 - 0.6, y = -0.06 - i * 0.034; S.add(horn([[cos(a) * 0.045, y, sin(a) * 0.045], [cos(a) * 0.07, y + 0.008, sin(a) * 0.07], [cos(a) * 0.088, y + 0.03, sin(a) * 0.088]], [0.009, 0.006, 0.0005], 6, 5), th, b); }
    S.add(ball(0.012, 1, 1.5, 1, 10), G.glow, b, { p: [0.05, -0.12, 0.012] });
  },
  nox(S, b, side = 1) {
    const a = side > 0 ? mat('#e2dacb', 0, 0.88) : mat('#26222b', 0, 0.88), c = side > 0 ? mat('#2b2730', 0.2, 0.6) : mat('#ddd4c4', 0.05, 0.5);
    S.add(lathe([[0.05, 0.0], [0.055, -0.08], [0.052, -0.17], [0.05, -0.18]], 18), a, b);
    S.add(lathe([[0.046, -0.165], [0.066, -0.172], [0.07, -0.225], [0.066, -0.23], [0.046, -0.225]], 18, 1, 1, 0), c, b);
    S.add(ring(0.0685, 0.0035, 24), G.trim, b, { p: [0, -0.182, 0], r: [PI / 2, 0, 0] });
    for (let i = 0; i < 3; i++) S.add(ball(0.006, 1, 1, 0.6, 8), G.gold, b, { p: [0.05, -0.19 + i * 0.03 + 0.05, 0.03] });
  },
};
export const HANDS = { vesper: [mat('#3d3650', 0, 0.75), mat('#b9b6c6', 0.9, 0.35)], brann: [mat('#634631', 0, 0.85), mat('#8f8069', 0, 0.8)], iria: [mat('#2a5a6b', 0, 0.8), mat('#c79a4b', 0.95, 0.34)],
  kite: [mat('#3d3f47', 0.1, 0.7), mat('#e9e4d8', 0.1, 0.35)], mora: [mat('#54432f', 0, 0.88), mat('#5a4330', 0, 0.8)], nox: [mat('#322d3a', 0, 0.55), mat('#ddd4c4', 0.05, 0.5)] };
/** Manga + antebrazo para la vista en primera persona (codo en el origen, muñeca en −y). */
export function addSleeve(S, char, side) {
  const c = { vesper: ['#282433', 0.72, 0.95], brann: ['#3a322b', 0.85, 1.25], iria: ['#1c3a46', 0.8, 0.85], kite: ['#2d2e35', 0.55, 0.86], mora: ['#2c2a1f', 0.86, 0.9], nox: ['#17151b', 0.6, 0.9] }[char];
  S.add(lathe([[0.052, 0.3], [0.05, 0.1], [0.05, -0.06], [0.044, -0.15], [0.033, -0.235], [0.032, -0.262]].map(([r, y]) => [r * c[2], y]), 22), mat(c[0], 0.05, c[1]));
  FORE[char](S, null, side);
}

// ---------- personajes ----------
const CHAR = {
  vesper: {
    j: { back: [0, 1.4, 0.13], blen: 0.34, flt: [0, 1.36, 0.05] },
    make(S) {
      const suit = mat('#282433', 0.05, 0.72), clo = mat('#4d4470', 0, 0.94), lin = mat('#7b6cae', 0, 0.92), sil = mat('#b9b6c6', 0.9, 0.32), lea = mat('#3b2f36', 0, 0.7);
      torso(S, suit, { w: 0.95 }); arms(S, suit, { up: 0.92, fo: 0.95, hand: HANDS.vesper[0], pl: sil }); legs(S, suit, lea, { th: 0.95, sh: 0.95 });
      S.pair((s) => { FORE.vesper(S, 'foreR', s);
        S.add(plate({ h: 0.27, w: [0.018, 0.04, 0.046, 0.012], R: 0.06, t: 0.012, bot: 0.03 }), sil, 'shinR', { p: [0, -0.3, -0.062], r: [-0.06, 0, 0] });
        S.add(plate({ h: 0.11, w: [0.01, 0.045, 0.038, 0.004], R: 0.06, t: 0.02 }), sil, 'shinR', { p: [0, -0.045, -0.062] });
        for (let i = 0; i < 3; i++) S.add(ring(0.052 - i * 0.003, 0.007, 16, PI * 2, 6), clo, 'shinR', { p: [0, -0.31 - i * 0.028, 0], r: [PI / 2, 0, 0] }); });
      // peto en V, correas y broche
      S.pair(() => S.add(plate({ h: 0.2, w: [0.004, 0.05, 0.075, 0.05], R: 0.15, t: 0.014, skew: 0.03 }), lea, 'chest', { p: [0.045, 0.0, -0.112], r: [-0.12, -0.3, 0] }));
      S.add(horn([[-0.15, 1.42, -0.06], [-0.06, 1.3, -0.135], [0.06, 1.14, -0.115], [0.13, 1.03, -0.06]], [0.013, 0.014, 0.013], 6, 14), lea, null, { w: torsoW });
      S.add(new THREE.OctahedronGeometry(0.03), G.glow, 'chest', { p: [0, 0.13, -0.145], s: [0.8, 1.35, 0.5], flat: true }); S.add(ring(0.036, 0.006, 20), sil, 'chest', { p: [0, 0.13, -0.137], s: [0.9, 1.3, 1] });
      // faja con tela colgante del color del jugador
      S.add(lathe([[0.14, 1.09], [0.152, 1.07], [0.156, 1.03], [0.15, 1.0]], 22, 1, 0.74), clo, null, { w: torsoW });
      S.add(cloth({ h: 0.46, w: [0.05, 0.055, 0.06, 0.03], R: 0.2, rag: 0.25, seed: 3, folds: 2 }), mat('#ffffff', 0, 0.92, 0.12, 0.85), null, { p: [0.05, 1.03, -0.118], w: skirtW(1.0, 0.6) });
      S.add(cloth({ h: 0.34, w: [0.045, 0.05, 0.05, 0.02], R: 0.2, rag: 0.3, seed: 8, folds: 2 }), clo, null, { p: [-0.045, 1.03, -0.116], w: skirtW(1.0, 0.6) });
      S.add(wrap({ rx: [0.15, 0.187, 0.205, 0.215], rz: [0.112, 0.142, 0.165, 0.178], y: [1.02, 0.93, 0.8, 0.62], am: [2.7, 2.62, 2.5, 2.4], nx: 34, ny: 9, rip: [0, 0.01, 0.03, 0.05], folds: 9, rag: 0.2, seed: 4 }), clo, null, { w: skirtW(0.98, 0.55) });
      S.pair(() => { for (const y of [-0.17, -0.23]) S.add(ring(0.088 - (y + 0.17) * -0.12, 0.007, 20, PI * 2, 6), lea, 'thighR', { p: [0, y, 0], r: [PI / 2, 0, 0] }); });
      S.add(prof([[0.0, 0.03], [0.018, 0.02], [0.012, -0.14], [0, -0.17], [-0.012, -0.14], [-0.018, 0.02]], 0.014, 0.003), sil, 'thighR', { p: [0.097, -0.15, 0], r: [0.1, 0, 0.05] });
      // capucha honda y picuda
      const hood = (k, m) => S.add(wrap({ rx: [0.004, 0.085, 0.128, 0.137, 0.125, 0.118].map((v) => v * k), rz: [0.004, 0.1, 0.146, 0.155, 0.135, 0.12].map((v) => v * k), y: [0.29, 0.268, 0.2, 0.1, 0.0, -0.06], am: [PI, 3.1, 2.62, 2.34, 2.42, 2.7], cz: [0.045, 0.012, -0.004, -0.008, 0.006, 0.01], front: [0, 0.0, 0.012, 0, -0.02, -0.04], nx: 30, ny: 16, rip: [0, 0.01, 0.02, 0.03, 0.03], folds: 7 }), m, 'head');
      hood(1, clo); hood(0.95, mat('#1a1722', 0, 0.95));
      S.pair(() => S.add(horn([[0.0, 0.258, -0.098], [0.042, 0.236, -0.126], [0.078, 0.178, -0.132], [0.099, 0.09, -0.12], [0.084, 0.0, -0.094]], [0.012, 0.011, 0.01, 0.009, 0.006], 6, 16), lin, 'head'));
      S.add(horn([[0, 0.283, 0.03], [0, 0.27, 0.11], [0, 0.2, 0.175], [0, 0.13, 0.185]], [0.03, 0.045, 0.03, 0.004], 8, 10), clo, 'head');
      S.add(ball(0.098, 0.95, 1.25, 1), mat('#08070b', 0, 0.95), 'head', { p: [0, 0.1, -0.01] });
      S.add(plate({ h: 0.12, w: [0.006, 0.045, 0.062, 0.058], R: 0.09, t: 0.012, top: 0.02 }), sil, 'head', { p: [0, -0.02, -0.105], r: [0.1, 0, 0] });
      S.pair(() => S.add(horn([[0.018, 0.118, -0.111], [0.042, 0.13, -0.108], [0.066, 0.15, -0.092]], [0.003, 0.0085, 0.001], 6, 6), mat('#ffffff', 0, 0.4, 4, 1), 'head'));
      // esclavina rasgada
      for (const [k, dy, m, sd] of [[1, 0, clo, 2], [0.93, -0.055, lin, 6]]) S.add(wrap({ rx: [0.1, 0.16, 0.225, 0.262].map((v) => v * k), rz: [0.1, 0.13, 0.15, 0.17].map((v) => v * k), y: [1.52, 1.475, 1.4, 1.27 + dy], am: [2.75, 2.8, 2.7, 2.5], nx: 34, ny: 10, rip: [0, 0.01, 0.03, 0.05], folds: 9, rag: 0.12, seed: sd }), m, 'chest', { p: [0, -1.2, 0.01] });
      // hombrera de esquirlas (asimétrica)
      for (let i = 0; i < 3; i++) S.add(plate({ h: 0.2 - i * 0.03, w: [0.004, 0.05, 0.062, 0.03], R: 0.07, t: 0.012 }), sil, 'armL', { p: [-0.055 - i * 0.012, -0.12 + i * 0.035, 0.0], r: [0.0, PI / 2, -0.35 - i * 0.18] });
      // capa en jirones
      const W = backW(S);
      [[-0.15, 0.78, 0.05, 1, clo], [-0.075, 0.98, 0.052, 2, lin], [0, 1.04, 0.06, 3, clo], [0.08, 0.92, 0.05, 4, lin], [0.15, 0.7, 0.05, 5, clo]].forEach(([x, h, w, sd, m], i) =>
        S.add(cloth({ h, w: [w * 1.1, w * 1.25, w, w * 0.6, 0.002], R: 0.3, seed: sd, folds: 1.5, rip: 0.012, nx: 8, ny: 16, z: [0, 0.0, 0.03, 0.05] }), m, null, { p: [x, 1.42, 0.135 - abs(x) * 0.25 + (i % 2) * 0.012], r: [0, PI - x * 1.6, x * 0.35], w: W }));
      // esquirlas flotantes
      [[-0.3, 0.12, 0.06, 0.11], [-0.27, -0.02, 0.14, 0.08], [-0.34, 0.0, -0.02, 0.06], [-0.2, 0.2, 0.17, 0.07], [0.27, 0.13, 0.13, 0.06], [-0.25, -0.17, 0.2, 0.05]].forEach(([x, y, z, h], i) => {
        S.add(new THREE.OctahedronGeometry(1), i % 2 ? lin : sil, 'float', { p: [x, y, z], s: [0.018, h, 0.026], r: [0.2, i, 0.25 * (i % 2 ? 1 : -1)], flat: true });
        S.add(new THREE.OctahedronGeometry(1), G.glow, 'float', { p: [x + 0.003, y - h * 0.2, z], s: [0.008, h * 0.92, 0.03], r: [0.2, i, 0.25 * (i % 2 ? 1 : -1)], flat: true }); });
    },
    float: (t, b) => { b.position.y += sin(t * 1.7) * 0.02; b.rotation.set(sin(t * 0.9) * 0.05, sin(t * 0.7) * 0.14, sin(t * 1.3) * 0.06); },
  },

  brann: {
    j: { sh: 0.232, hip: 0.118, back: [0, 1.02, 0.15], blen: 0.24, flt: [0, 1.36, 0.1] }, bulk: 1,
    make(S) {
      const suit = mat('#3a322b', 0, 0.85), st = mat('#97876e', 0, 0.82), st2 = mat('#7a6b57', 0, 0.86), dk = mat('#433a33', 0.1, 0.7), lea = mat('#6e452a', 0, 0.75), iron = mat('#58504a', 0.85, 0.45);
      torso(S, suit, { w: 1.24, d: 0.78, waist: 0.158 }); arms(S, suit, { up: 1.3, fo: 1.25, hand: HANDS.brann[0], pl: st }); legs(S, suit, dk, { th: 1.22, sh: 1.2, bw: 1.35 });
      S.pair((s) => { FORE.brann(S, 'foreR', s);
        // hombreras de sillería
        S.add(rock(0.225, 0.17, 0.25, 11, 0.07, 2, 5), st, 'armR', { p: [0.055, 0.035, 0], r: [0, 0, -0.32], flat: true });
        S.add(rock(0.18, 0.12, 0.215, 23, 0.07, 2, 5), st2, 'armR', { p: [0.085, -0.075, 0], r: [0, 0, -0.18], flat: true });
        S.add(rbox(0.17, 0.02, 0.2, 0.006), G.glow, 'armR', { p: [0.072, -0.02, 0], r: [0, 0, -0.25] });
        S.add(prof([[-0.09, 0], [0.09, 0], [0.09, 0.02], [-0.09, 0.02]], 0.03, 0.004), G.gold, 'armR', { p: [0.03, 0.125, 0], r: [0, 0, -0.32] });
        for (const z of [-0.07, 0, 0.07]) S.add(ball(0.013, 1, 1, 1, 8), G.gold, 'armR', { p: [0.155, 0.02, z] });
        // grebas
        S.add(lathe([[0.06, -0.02], [0.088, -0.05], [0.092, -0.2], [0.075, -0.33], [0.066, -0.35]], 8, 1, 1.05, 0), st, 'shinR', { flat: true });
        S.add(rock(0.13, 0.13, 0.09, 31, 0.06, 1, 4), st2, 'shinR', { p: [0, 0.01, -0.05], flat: true }); S.add(ring(0.09, 0.009, 9, PI * 2, 5), G.gold, 'shinR', { p: [0, -0.08, 0], r: [PI / 2, 0, 0] });
        S.add(rock(0.14, 0.075, 0.14, 41, 0.05, 1, 4), st2, 'footR', { p: [0, -0.042, -0.115], flat: true });
        S.add(rock(0.06, 0.24, 0.17, 61, 0.05, 2, 5), st2, 'hips', { p: [0.185, -0.12, -0.02], r: [0, 0, 0.16], flat: true });
      });
      // peto de piedra con grieta de fragua
      S.pair(() => { S.add(plate({ h: 0.21, w: [0.07, 0.088, 0.09, 0.075], R: 0.2, t: 0.03, b: 0.22 }), st, 'chest', { p: [0.1, 0.01, -0.125], r: [-0.07, -0.34, 0] });
        S.add(plate({ h: 0.2, w: [0.07, 0.1, 0.1, 0.07], R: 0.2, t: 0.024 }), st2, 'chest', { p: [0.1, 0.02, 0.13], r: [0.07, PI + 0.3, 0] }); });
      S.add(prof([[0, -0.11], [-0.018, -0.03], [0, 0.11], [0.02, 0.0]], 0.022, 0.004), G.glow, 'chest', { p: [0, 0.11, -0.142], r: [-0.05, 0, 0] });
      for (let i = 0; i < 2; i++) S.add(plate({ h: 0.075, w: [0.12 - i * 0.012, 0.13 - i * 0.012], R: 0.16, t: 0.018, b: 0.25 }), iron, 'spine', { p: [0, 0.055 - i * 0.075, -0.128] });
      S.add(lathe([[0.1, 1.5], [0.145, 1.475], [0.175, 1.43], [0.15, 1.4]], 10, 1.05, 0.86, 0), iron, 'chest', { p: [0, -1.2, 0], flat: true });
      // cinturón, mandil y faldón
      S.add(lathe([[0.17, 1.045], [0.188, 1.035], [0.188, 0.985], [0.17, 0.975]], 24, 1.08, 0.82, 0), lea, 'hips', { p: [0, -0.95, 0] });
      S.add(rbox(0.095, 0.075, 0.03, 0.012), G.gold, 'hips', { p: [0, 0.06, -0.155] }); S.add(rbox(0.045, 0.034, 0.012, 0.004), G.glow, 'hips', { p: [0, 0.06, -0.172] });
      S.add(cloth({ h: 0.52, w: [0.095, 0.105, 0.11, 0.095], R: 0.3, rip: 0.006, folds: 1.5, seed: 2 }), lea, null, { p: [0, 0.99, -0.15], w: skirtW(0.95, 0.5) });
      S.add(plate({ h: 0.05, w: [0.092, 0.1], R: 0.3, t: 0.008 }), G.gold, null, { p: [0, 0.475, -0.148], w: skirtW(0.95, 0.5) });
      S.add(cloth({ h: 0.4, w: [0.05, 0.055, 0.06, 0.004], R: 0.3, rip: 0.002, folds: 1, seed: 2 }), mat('#ffffff', 0, 0.9, 0.22, 0.95), null, { p: [0, 0.96, -0.166], w: skirtW(0.95, 0.5) });
      S.add(cloth({ h: 0.5, w: [0.13, 0.15, 0.16, 0.15], R: 0.3, rip: 0.012, folds: 3, seed: 4 }), lea, null, { p: [0, 1.0, 0.145], r: [0, PI, 0], w: backW(S, 'hips') });
      // yelmo de cantería
      S.add(lathe([[0.098, -0.075], [0.122, -0.06], [0.13, 0.05], [0.126, 0.16], [0.105, 0.225], [0.06, 0.25], [0.001, 0.254]], 8, 0.96, 1.08, 0), st, 'head', { r: [0, PI / 8, 0], flat: true });
      S.add(prof([[-0.148, -0.07], [-0.158, 0.05], [-0.15, 0.17], [-0.1, 0.245], [0.02, 0.276], [0.13, 0.235], [0.13, 0.2], [0, 0.24], [-0.09, 0.21], [-0.13, 0.15], [-0.135, -0.07]], 0.036, 0.006), G.gold, 'head');
      S.pair(() => { S.add(rbox(0.074, 0.024, 0.02, 0.005), mat('#ffffff', 0, 0.4, 3.4, 1), 'head', { p: [0.052, 0.1, -0.122], r: [0, -0.32, 0.06] });
        S.add(rock(0.1, 0.05, 0.05, 3, 0.05, 1, 5), st2, 'head', { p: [0.052, 0.138, -0.118], r: [0, -0.32, 0.1], flat: true });
        S.add(rock(0.05, 0.1, 0.09, 7, 0.06, 1, 4), st2, 'head', { p: [0.108, -0.02, -0.055], flat: true });
        for (let i = 0; i < 3; i++) S.add(rbox(0.009, 0.05, 0.012, 0.003), dk, 'head', { p: [0.035 + i * 0.021, 0.0, -0.13 + i * 0.012], r: [0, -0.3, 0] }); });
      // maza de cantero a la espalda
      S.add(bar([-0.13, 0.86, 0.2], [0.13, 1.47, 0.215], 0.017), mat('#5b3b22', 0, 0.7), null, { w: () => [['chest', 1]] });
      S.add(rock(0.2, 0.12, 0.13, 53, 0.05, 2, 6), iron, 'chest', { p: [0.145, 0.31, 0.215], r: [0, 0, -0.4], flat: true }); S.add(ring(0.063, 0.011, 4, PI * 2, 5), G.gold, 'chest', { p: [0.145, 0.31, 0.215], r: [0, PI / 2, -0.4], s: [1.05, 1, 1] });
    },
  },

  iria: {
    j: { sh: 0.165, back: [0, 1.0, 0.13], blen: 0.27, flt: [0, 1.67, 0.105] },
    make(S) {
      const suit = mat('#1c3a46', 0, 0.8), iv = mat('#ded6c6', 0, 0.92), iv2 = mat('#b9b09d', 0, 0.94), teal = mat('#21505f', 0, 0.92), por = mat('#f0eadc', 0.05, 0.24), gold = G.gold;
      torso(S, suit, { w: 0.86, waist: 0.118 }); arms(S, suit, { up: 0.82, fo: 0.85, hand: HANDS.iria[0], pl: null }); legs(S, suit, iv2, { th: 0.9, sh: 0.88, bw: 0.85 });
      // corpiño
      S.add(lathe([[0.132, 1.06], [0.136, 1.12], [0.164, 1.22], [0.194, 1.32], [0.18, 1.4], [0.115, 1.452], [0.072, 1.48], [0.074, 1.52]], 26, 0.9, 0.76), iv, null, { w: torsoW });
      S.pair((s) => { FORE.iria(S, 'foreR', s);
        S.add(plate({ h: 0.24, w: [0.003, 0.03, 0.052, 0.02], R: 0.14, t: 0.01, skew: 0.055 }), teal, 'chest', { p: [0.028, 0.0, -0.122], r: [-0.1, -0.25, 0] });
        S.add(horn([[0.0, 1.17, -0.128], [0.05, 1.3, -0.142], [0.1, 1.41, -0.09], [0.1, 1.47, 0]], [0.004, 0.0055, 0.005], 6, 14), gold, null, { w: torsoW });
        // hombros en pétalos
        for (let i = 0; i < 3; i++) S.add(plate({ h: 0.17 - i * 0.015, w: [0.004, 0.05, 0.06, 0.045], R: 0.075, t: 0.01 }), i === 1 ? gold : iv, 'armR', { p: [0.045 + i * 0.012, -0.12 + i * 0.045, 0], r: [0, -PI / 2, 0.42 + i * 0.22] });
        S.add(lathe([[0.053, 0.0], [0.058, -0.12], [0.056, -0.29]], 16), iv, 'armR'); });
      // túnica: falda exterior abierta y falda interior
      S.add(wrap({ rx: [0.132, 0.196, 0.232, 0.265, 0.285], rz: [0.1, 0.162, 0.2, 0.235, 0.27], cz: [0, 0, 0.01, 0.03, 0.05], y: [1.06, 0.92, 0.7, 0.4, 0.13], am: [3.1, 2.9, 2.62, 2.45, 2.36], nx: 44, ny: 14, rip: [0, 0.01, 0.03, 0.045, 0.05], folds: 11 }), iv, null, { w: skirtW(0.98, 0.45) });
      S.add(wrap({ rx: [0.12, 0.158, 0.18, 0.2], rz: [0.09, 0.138, 0.162, 0.185], y: [1.05, 0.9, 0.6, 0.22], am: [PI, PI, PI, PI], nx: 36, ny: 10, rip: [0, 0.01, 0.03, 0.04], folds: 9 }), teal, null, { w: skirtW(0.98, 0.45) });
      S.pair(() => S.add(horn([[0.03, 1.05, -0.104], [0.09, 0.92, -0.154], [0.133, 0.7, -0.173], [0.174, 0.4, -0.18], [0.202, 0.135, -0.186]], 0.006, 6, 18), gold, null, { w: skirtW(0.98, 0.45) }));
      S.add(lathe([[0.122, 1.1], [0.138, 1.085], [0.138, 1.05], [0.124, 1.035]], 24, 0.94, 0.78), gold, null, { w: torsoW });
      S.add(cloth({ h: 0.78, w: [0.04, 0.046, 0.052, 0.056, 0.004], R: 0.3, rip: 0.005, folds: 1, ny: 14, z: [0, 0.052, 0.07, 0.086, 0.096] }), mat('#ffffff', 0, 0.9, 0.16, 0.9), null, { p: [0, 1.06, -0.112], w: skirtW(0.98, 0.45) });
      S.add(ball(0.024, 1, 1, 0.5), G.glow, 'spine', { p: [0, 0.008, -0.112] }); S.add(ring(0.03, 0.006, 20), gold, 'spine', { p: [0, 0.008, -0.108] });
      // rostro de porcelana sin ojos, con el tercero abierto
      S.add(ball(0.092, 0.92, 1.24, 1.02), suit, 'head', { p: [0, 0.1, 0.008] });
      S.add(plate({ h: 0.225, w: [0.012, 0.055, 0.077, 0.082, 0.07, 0.03], R: 0.085, t: 0.022, b: 0.1, nx: 14, ny: 14, z: [-0.02, 0.0, 0.004, 0.002, -0.006, -0.03] }), por, 'head', { p: [0, -0.022, -0.086] });
      S.add(horn([[0, 0.118, -0.111], [0, 0.085, -0.123], [0, 0.066, -0.116]], [0.004, 0.009, 0.003], 8, 8), por, 'head');
      S.pair(() => { S.add(horn([[0.016, 0.098, -0.11], [0.034, 0.09, -0.107], [0.056, 0.1, -0.092]], [0.0012, 0.0032, 0.0012], 5, 8), gold, 'head');
        S.add(horn([[0.034, 0.088, -0.107], [0.036, 0.05, -0.103], [0.032, 0.012, -0.097]], [0.003, 0.0022, 0.0006], 5, 6), G.glow, 'head'); });
      S.add(new THREE.OctahedronGeometry(1), mat('#ffffff', 0, 0.3, 4, 1), 'head', { p: [0, 0.158, -0.107], s: [0.011, 0.024, 0.008], flat: true }); S.add(ring(1, 0.18, 20, PI * 2, 5), gold, 'head', { p: [0, 0.158, -0.105], s: [0.018, 0.031, 0.02] });
      // velo
      for (const [k, m] of [[1, iv], [0.95, teal]]) S.add(wrap({ rx: [0.004, 0.07, 0.108, 0.114, 0.12, 0.165].map((v) => v * k), rz: [0.004, 0.08, 0.12, 0.125, 0.12, 0.13].map((v) => v * k), y: [0.255, 0.24, 0.17, 0.06, -0.06, -0.2], am: [PI, 2.3, 2.02, 1.95, 2.0, 1.85], cz: [0.02, 0.005, 0, 0, 0.015, 0.045], front: [0, 0.02, 0, 0, 0, 0], nx: 30, ny: 16, rip: [0, 0, 0.01, 0.03, 0.05, 0.07], folds: 10 }), m, 'head');
      S.add(horn([[-0.098, 0.13, -0.05], [-0.07, 0.205, -0.075], [0, 0.236, -0.08], [0.07, 0.205, -0.075], [0.098, 0.13, -0.05]], [0.003, 0.0085, 0.011, 0.0085, 0.003], 6, 18), gold, 'head');
      // halo
      S.add(ring(0.2, 0.0085, 64), gold, 'float'); S.add(ring(0.172, 0.0045, 56), G.glow, 'float');
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, L = i % 3 === 0 ? 0.052 : 0.024; S.add(new THREE.OctahedronGeometry(1), i % 3 === 0 ? G.trim : gold, 'float', { p: [sin(a) * (0.206 + L * 0.5), cos(a) * (0.206 + L * 0.5), 0], r: [0, 0, -a], s: [0.0085, L, 0.0085], flat: true }); }
    },
    float: (t, b) => { b.position.y += sin(t * 1.4) * 0.008; b.rotation.set(-0.12, 0, t * 0.35); }, floatHead: true,
  },

  kite: {
    j: { sh: 0.172, back: [0, 1.36, 0.115], blen: 0.24, flt: [0, 1.36, 0.1] }, lean: 0.1,
    make(S) {
      const suit = mat('#2d2e35', 0.15, 0.55), wh = mat('#ece7da', 0.08, 0.3), gr = mat('#45474f', 0.7, 0.38), blk = mat('#0c0d11', 0.3, 0.12), yel = mat('#ffffff', 0.1, 0.4, 0.22, 1);
      torso(S, suit, { w: 0.9, waist: 0.116 }); arms(S, suit, { up: 0.84, fo: 0.86, hand: HANDS.kite[0], pl: wh }); legs(S, suit, wh, { th: 0.9, sh: 0.88, sole: yel, bw: 0.88 });
      S.pair((s) => { FORE.kite(S, 'foreR', s);
        S.add(plate({ h: 0.17, w: [0.02, 0.05, 0.062, 0.03], R: 0.07, t: 0.012 }), wh, 'armR', { p: [0.05, -0.12, 0], r: [0, -PI / 2, 0.16] });
        S.add(prof([[-0.05, 0.03], [0.03, 0.06], [0.155, 0.15], [0.09, 0.03], [0.03, -0.03]], 0.012, 0.004), wh, 'armR', { p: [0.06, 0.0, 0.0], r: [0, 0.22, -0.3] });
        S.add(prof([[0.0, 0.035], [0.04, 0.05], [0.128, 0.115], [0.07, 0.028]], 0.0145, 0.003), yel, 'armR', { p: [0.06, 0.0, 0.0], r: [0, 0.22, -0.3] });
        // muslos y pantorrillas aerodinámicas
        S.add(plate({ h: 0.29, w: [0.03, 0.064, 0.082, 0.05], R: 0.088, t: 0.012, b: 0.1, skew: 0.035, top: -0.05 }), wh, 'thighR', { p: [0.03, -0.33, -0.072], r: [-0.05, -0.45, 0] });
        S.add(plate({ h: 0.2, w: [0.004, 0.014, 0.016, 0.003], R: 0.09, t: 0.006, skew: 0.03 }), yel, 'thighR', { p: [0.036, -0.3, -0.083], r: [-0.05, -0.5, 0] });
        S.add(plate({ h: 0.17, w: [0.016, 0.055, 0.07, 0.06], R: 0.12, t: 0.014, b: 0.14, skew: -0.02 }), gr, 'hips', { p: [0.13, -0.13, -0.01], r: [0.0, -PI / 2 + 0.25, 0.12] });
        
        S.add(plate({ h: 0.09, w: [0.02, 0.045, 0.04, 0.012], R: 0.055, t: 0.018 }), gr, 'shinR', { p: [0, -0.035, -0.052] });
        S.add(plate({ h: 0.31, w: [0.03, 0.05, 0.066, 0.05], R: 0.064, t: 0.012, b: 0.1, top: -0.04 }), wh, 'shinR', { p: [0, -0.355, -0.055], r: [-0.06, 0, 0] });
        S.add(prof([[0.03, -0.06], [0.06, -0.04], [0.17, 0.045], [0.12, -0.08], [0.05, -0.24], [0.03, -0.22]], 0.012, 0.004), wh, 'shinR', { p: [0.012, 0, 0] });
        S.add(prof([[0.055, -0.065], [0.128, 0.0], [0.1, -0.085], [0.058, -0.17]], 0.0145, 0.003), yel, 'shinR', { p: [0.012, 0, 0] });
        S.add(horn([[0.115, 1.38, -0.09], [0.1, 1.24, -0.125], [0.112, 1.1, -0.085], [0.135, 0.98, -0.05]], 0.0055, 5, 16), yel, null, { w: torsoW });
        // alerones de la espalda
        S.add(prof([[0.0, -0.05], [0.0, 0.08], [0.1, 0.17], [0.27, 0.3], [0.2, 0.14], [0.1, -0.02]], 0.016, 0.005), wh, 'chest', { p: [0.075, 0.1, 0.1], r: [0, 0.35, -0.2] });
        S.add(prof([[0.06, 0.09], [0.12, 0.15], [0.235, 0.255], [0.17, 0.125], [0.1, 0.03]], 0.0185, 0.003), yel, 'chest', { p: [0.075, 0.1, 0.1], r: [0, 0.35, -0.2] });
        S.add(lathe([[0.012, 0.07], [0.03, 0.05], [0.034, -0.02], [0.026, -0.07], [0.02, -0.07]], 14), gr, 'chest', { p: [0.05, 0.06, 0.13], r: [0.25, 0, 0] }); S.add(ball(0.02, 1, 0.5, 1, 10), G.glow, 'chest', { p: [0.05, -0.012, 0.112] });
      });
      S.pair(() => S.add(plate({ h: 0.17, w: [0.02, 0.05, 0.072, 0.06], R: 0.15, t: 0.016, b: 0.12, skew: 0.022 }), wh, 'chest', { p: [0.052, 0.045, -0.112], r: [-0.12, -0.3, 0] }));
      S.add(prof([[0, -0.07], [-0.014, 0.0], [0, 0.07], [0.02, 0.0]], 0.014, 0.003), G.glow, 'chest', { p: [0, 0.13, -0.128] });
      S.add(rbox(0.1, 0.16, 0.06, 0.02), gr, 'chest', { p: [0, 0.1, 0.105] });
      for (let i = 0; i < 4; i++) { S.add(plate({ h: 0.042, w: [0.05 - i * 0.004, 0.06 - i * 0.004], R: 0.13, t: 0.011, b: 0.3, bot: 0.012, top: 0.012 }), i ? gr : wh, null, { p: [0, 1.165 - i * 0.05, -0.098 + (i > 1 ? 0.002 : 0) - (i === 3 ? 0.012 : 0)], w: torsoW }); S.add(plate({ h: 0.036, w: [0.03, 0.036], R: 0.1, t: 0.012, b: 0.3 }), gr, null, { p: [0, 1.17 - i * 0.05, 0.095 + (i === 3 ? 0.012 : 0)], r: [0, PI, 0], w: torsoW }); }
      S.add(plate({ h: 0.12, w: [0.012, 0.05, 0.07], R: 0.14, t: 0.012, b: 0.14, top: 0.02 }), gr, 'hips', { p: [0, -0.1, -0.114], r: [0.12, 0, 0] });
      S.add(plate({ h: 0.17, w: [0.01, 0.06, 0.12, 0.13], R: 0.14, t: 0.012, b: 0.14, top: 0.02 }), gr, 'hips', { p: [0, -0.12, 0.116], r: [0.08, PI, 0] });
      S.pair(() => S.add(plate({ h: 0.24, w: [0.03, 0.062, 0.076, 0.07], R: 0.16, t: 0.012, b: 0.12, skew: 0.02 }), wh, 'chest', { p: [0.075, 0.0, 0.112], r: [0.1, PI + 0.35, 0] }));
      S.add(lathe([[0.146, 1.0], [0.158, 0.985], [0.158, 0.955], [0.146, 0.94]], 22, 0.95, 0.72), gr, 'hips', { p: [0, -0.95, 0] });
      // casco estirado hacia atrás
      S.add(grid(28, 18, (u, v, o) => { const a = u * PI * 2, p = v * PI, y = cos(p), r = sin(p), bk = max(0, cos(a)); o[0] = sin(a) * r * 0.094; o[2] = cos(a) * r * (0.108 + 0.1 * bk * (0.4 + 0.6 * max(0, y))) ; o[1] = y * 0.122 + bk * r * 0.05; }), wh, 'head', { p: [0, 0.1, 0] });
      S.add(plate({ h: 0.085, w: [0.05, 0.088, 0.1, 0.07], R: 0.088, t: 0.014, nx: 16, top: 0.03, bot: 0.028, b: 0.12 }), blk, 'head', { p: [0, 0.055, -0.103], r: [-0.05, 0, 0] });
      S.add(plate({ h: 0.013, w: [0.082, 0.086], R: 0.088, t: 0.006, nx: 16, top: 0.03, bot: 0.03 }), mat('#ffffff', 0, 0.3, 4, 1), 'head', { p: [0, 0.096, -0.116] });
      S.add(plate({ h: 0.075, w: [0.02, 0.042, 0.05], R: 0.08, t: 0.02 }), gr, 'head', { p: [0, -0.022, -0.09] });
      S.add(prof([[-0.09, 0.185], [-0.03, 0.232], [0.12, 0.262], [0.27, 0.285], [0.19, 0.2], [0.1, 0.16]], 0.014, 0.005), yel, 'head');
      S.pair(() => S.add(prof([[-0.02, 0.1], [0.05, 0.135], [0.22, 0.2], [0.14, 0.09], [0.04, 0.06]], 0.011, 0.004), gr, 'head', { p: [0.088, 0, 0], r: [0, 0.1, 0] }));
      // cintas al viento
      S.pair(() => S.add(cloth({ h: 0.66, w: [0.018, 0.026, 0.026, 0.002], R: 0.3, rip: 0.006, folds: 1, nx: 5, ny: 16, seed: 2 }), mat('#ffffff', 0, 0.9, 0.3, 1), null, { p: [0.03, 1.4, 0.125], r: [0, PI, 0.1], w: backW(S) }));
    },
  },

  mora: {
    j: { sh: 0.178, back: [0, 1.5, 0.11], blen: 0.24, flt: [0, 1.3, 0.1] },
    make(S) {
      const suit = mat('#2c2a1f', 0, 0.86), bark = mat('#5c4431', 0, 0.86), bark2 = mat('#7a5c40', 0, 0.8), moss = mat('#587434', 0, 0.94), leaf = mat('#7fa045', 0, 0.7), leaf2 = mat('#476130', 0, 0.75), th = mat('#cfc19d', 0, 0.48);
      torso(S, suit, { w: 0.92, waist: 0.12 }); arms(S, suit, { up: 0.9, fo: 0.9, hand: HANDS.mora[0], pl: bark }); legs(S, suit, bark, { th: 0.95, sh: 0.95 });
      const lf = (h, w, m, bone, o, z = [0, 0.02, 0.012, -0.02]) => { S.add(plate({ h, w: [0.002, w * 0.75, w, w * 0.6], R: 0.09, t: 0.007, b: 0.35, nx: 6, ny: 7, z }), m, bone, o); };
      S.pair((s) => { FORE.mora(S, 'foreR', s);
        for (let k = 0; k < 2; k++) { const p = []; for (let i = 0; i <= 7; i++) { const a = i * 1.0 + k * 3, r = 0.07 - i * 0.003; p.push([cos(a) * r, -0.02 - i * 0.05, sin(a) * r]); } S.add(horn(p, [0.013, 0.011, 0.007], 6, 20), k ? moss : bark2, 'shinR'); }
        for (let i = 0; i < 3; i++) S.add(horn([[0.045, -0.08 - i * 0.09, 0.02], [0.08, -0.07 - i * 0.09, 0.05], [0.09, -0.02 - i * 0.09, 0.08]], [0.012, 0.008, 0.0005], 6, 5), th, 'shinR');
        S.add(plate({ h: 0.12, w: [0.01, 0.045, 0.04, 0.005], R: 0.06, t: 0.022 }), bark2, 'shinR', { p: [0, -0.04, -0.056] });
        // hombro: brote de hojas y espina
        for (let i = 0; i < 4; i++) lf(0.19 - i * 0.02, 0.045, i % 2 ? leaf : leaf2, 'armR', { p: [0.075 + i * 0.004, -0.13 + i * 0.045, (i - 1.5) * 0.035], r: [0, -PI / 2 + (i - 1.5) * 0.4, 0.5 + i * 0.12] });
        S.add(horn([[0.04, 0.04, 0.0], [0.09, 0.1, 0.02], [0.09, 0.19, 0.045]], [0.022, 0.014, 0.0006], 7, 8), th, 'armR'); });
      // costillar de raíces
      for (let i = 0; i < 5; i++) { const y = 1.08 + i * 0.062, r = 0.127 + i * 0.013; S.pair(() => S.add(horn([[0.012, y - 0.03, -r * 0.76 - 0.012], [r * 0.7, y, -r * 0.55], [r * 0.99, y + 0.02, 0], [r * 0.6, y + 0.03, r * 0.66]], [0.012, 0.011, 0.007], 6, 12), i % 2 ? bark : bark2, null, { w: torsoW })); }
      S.add(ball(0.034, 0.9, 1.25, 0.6), G.glow, 'chest', { p: [0, 0.09, -0.128] }); S.pair(() => S.add(horn([[0.0, 0.03, -0.13], [0.045, 0.07, -0.14], [0.04, 0.13, -0.142], [0.006, 0.16, -0.13]], [0.012, 0.011, 0.005], 6, 10), bark2, 'chest'));
      // manto de hojas
      for (let k = 0; k < 2; k++) for (let i = 0; i < 13; i++) { const a = (i + k * 0.5) / 13 * PI * 2; if (abs(((a + PI) % (PI * 2)) - PI) < 0.35 && k === 0) continue; const r = 0.115 + k * 0.055; lf(0.16, 0.042, (i + k) % 3 === 0 ? leaf : k ? leaf2 : moss, 'chest', { p: [sin(a) * r * 1.35, 0.13 + (1 - k) * 0.07, -cos(a) * r * 0.95], r: [-0.42 - k * 0.1, -a, 0], order: 'YXZ' }); }
      // falda de hojas largas; una banda con el color del jugador
      const W = skirtW(0.98, 0.5);
      for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) { const a = (i + k * 0.5) / 12 * PI * 2, h = (k ? 0.36 : 0.5) + hash(i + k * 20) * 0.1, r = 0.155 + k * 0.016;
        S.add(cloth({ h, w: [0.026, 0.05, 0.05, 0.034, 0.002], R: 0.12, rip: 0.004, folds: 1, nx: 6, ny: 9, z: [0, 0.035, 0.06, 0.055] }), k ? (i % 3 ? leaf : mat('#ffffff', 0, 0.7, 0.18, 0.85)) : leaf2, null, { p: [sin(a) * r, 1.03 - k * 0.02, -cos(a) * r * 0.75], r: [0, -a, 0], w: W }); }
      S.add(horn(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * PI * 2; return [sin(a) * 0.158, 1.03 + (i % 2) * 0.012, -cos(a) * 0.118]; }), 0.014, 7, 36), bark2, null, { w: torsoW });
      // máscara de corteza
      S.add(ball(0.095, 0.95, 1.25, 1.02), suit, 'head', { p: [0, 0.095, 0.005] });
      S.add(plate({ h: 0.24, w: [0.008, 0.05, 0.078, 0.084, 0.075, 0.05], R: 0.085, t: 0.024, b: 0.12, nx: 12, ny: 12, z: [0.012, 0.004, 0, 0.006, 0, -0.02] }), bark2, 'head', { p: [0, -0.045, -0.088] });
      S.add(horn([[0, 0.17, -0.11], [0, 0.09, -0.13], [0, 0.03, -0.122], [0, -0.04, -0.105]], [0.004, 0.012, 0.01, 0.002], 6, 10), bark, 'head');
      S.pair(() => { S.add(horn([[0.016, 0.088, -0.114], [0.042, 0.098, -0.112], [0.072, 0.128, -0.09]], [0.002, 0.012, 0.001], 6, 8), mat('#ffffff', 0, 0.4, 3.6, 1), 'head');
        S.add(horn([[0.006, 0.105, -0.122], [0.045, 0.122, -0.122], [0.09, 0.165, -0.09]], [0.004, 0.011, 0.002], 6, 8), bark, 'head');
        S.add(horn([[0.02, 0.03, -0.117], [0.05, 0.05, -0.108], [0.078, 0.08, -0.08]], [0.002, 0.007, 0.002], 5, 8), bark, 'head'); });
      // corona de espinas
      S.add(horn(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * PI * 2; return [sin(a) * 0.105, 0.17 + (i % 2) * 0.014, -cos(a) * 0.112]; }), 0.016, 7, 36), bark, 'head');
      for (let i = 0; i < 11; i++) { const a = (i / 11 - 0.5) * PI * 2 * 0.999, f = 0.6 + 0.4 * abs(cos(a / 2)) ** 0.5, L = (i % 2 ? 0.1 : 0.165) * f, x = sin(a), z = -cos(a); S.add(horn([[x * 0.1, 0.17, z * 0.108], [x * (0.13 + L * 0.35), 0.19 + L * 0.35, z * (0.13 + L * 0.3)], [x * (0.125 + L * 0.42), 0.19 + L * 1.05, z * (0.13 + L * 0.35)]], [0.019, 0.013, 0.0006], 7, 8), i % 2 ? bark2 : th, 'head'); }
      // melena de lianas
      const B = backW(S, 'head');
      for (let i = 0; i < 11; i++) { const x = (i - 5) * 0.021, L = 0.42 + hash(i) * 0.26, q = 0.11 - abs(x) * 0.35; S.add(horn([[x, 1.7, q * 0.9], [x * 1.3, 1.6, q + 0.03], [x * 1.7, 1.42, q + 0.06], [x * 1.8 + sin(i) * 0.015, 1.7 - L, q + 0.055 + cos(i * 2) * 0.012]], [0.012, 0.013, 0.011, 0.002], 5, 12), [moss, bark, leaf2][i % 3], null, { w: B }); if (i % 2) S.add(ball(0.013, 1, 1.4, 1, 8), G.glow, null, { p: [x * 1.8, 1.74 - L, q + 0.06], w: B }); }
    },
  },

  nox: {
    j: { back: [0, 1.04, 0.125], blen: 0.27, flt: [0, 1.3, 0.1] },
    make(S) {
      const blk = mat('#26222b', 0, 0.87), wht = mat('#e2dacb', 0, 0.87), suit = mat('#17151b', 0.05, 0.6), lea = mat('#1c191f', 0.2, 0.4), porW = mat('#f1ebdf', 0.05, 0.22), porB = mat('#1b181f', 0.35, 0.22), pk = mat('#ffffff', 0, 0.9, 0.22, 0.95), gold = G.gold;
      const side = (m1, m2) => (S.mirror ? m2 : m1); // derecha clara, izquierda oscura
      torso(S, suit, { w: 0.92, waist: 0.12 }); arms(S, suit, { up: 0.9, fo: 0.9, hand: HANDS.nox[0] }); legs(S, suit, lea, { th: 0.93, sh: 0.92 });
      const half = (pts, nx = 14, k = 1, d = 0.74) => { const L = pts.length - 1; return grid(nx, L * 3, (u, v, o) => { const a = -0.0 + u * PI, r = curve(pts.map((p) => p[0]), v); o[0] = sin(a) * r * k; o[2] = -cos(a) * r * d; o[1] = curve(pts.map((p) => p[1]), v); }, true); };
      S.pair((s) => { FORE.nox(S, 'foreR', s);
        S.add(half([[0.075, 1.5], [0.12, 1.455], [0.18, 1.405], [0.2, 1.32], [0.172, 1.22], [0.138, 1.12], [0.14, 1.04], [0.17, 0.95]], 14, 0.94), side(wht, blk), null, { w: torsoW });
        S.add(lathe([[0.07, 0.03], [0.066, -0.05], [0.058, -0.15], [0.053, -0.29]], 16), side(wht, blk), 'armR');
        // cuello alzado
        S.add(grid(10, 5, (u, v, o) => { const a = 0.02 + u * curve([2.0, 2.25, 2.75], v); o[0] = sin(a) * curve([0.128, 0.108, 0.08], v); o[2] = 0.01 + cos(a) * curve([0.125, 0.105, 0.075], v); o[1] = curve([1.63, 1.55, 1.45], v) - u * (1 - v) * 0.045; }), side(blk, wht), 'chest', { p: [0, -1.2, 0] });
        S.add(grid(10, 5, (u, v, o) => { const a = 0.02 + u * curve([2.0, 2.25, 2.75], v); o[0] = sin(a) * curve([0.122, 0.102, 0.074], v); o[2] = 0.01 + cos(a) * curve([0.119, 0.099, 0.069], v); o[1] = curve([1.63, 1.55, 1.45], v) - u * (1 - v) * 0.045; }, true), pk, 'chest', { p: [0, -1.2, 0] });
        // solapas y faldones
        S.add(plate({ h: 0.25, w: [0.003, 0.03, 0.04, 0.012], R: 0.14, t: 0.009, skew: 0.045 }), side(blk, wht), 'chest', { p: [0.022, -0.01, -0.138], r: [-0.12, -0.18, 0] });
        S.add(plate({ h: 0.27, w: [0.018, 0.04, 0.042, 0.03], R: 0.06, t: 0.01, top: -0.03 }), side(blk, wht), 'shinR', { p: [0, -0.28, -0.056] });
        S.add(plate({ h: 0.1, w: [0.004, 0.036, 0.03, 0.003], R: 0.06, t: 0.02 }), gold, 'shinR', { p: [0, -0.045, -0.054] });
        for (const y of [1.14, 1.2, 1.26]) S.add(ball(0.0095, 1, 1, 0.5, 8), gold, null, { p: [0.036, y, -0.118 - (y - 1.14) * 0.16], w: torsoW });
        const W = backW(S, 'hips'), Wf = skirtW(1.0, 0.5);
        S.add(cloth({ h: 0.82, w: [0.07, 0.085, 0.085, 0.07, 0.004], R: 0.2, rip: 0.008, folds: 1.5, ny: 16, seed: 2, z: [0, 0.02, 0.05, 0.07] }), side(wht, blk), null, { p: [0.082, 1.05, 0.106], r: [0, PI - 0.45, 0.06], w: W });
        S.add(cloth({ h: 0.78, w: [0.062, 0.076, 0.076, 0.062, 0.003], R: 0.2, rip: 0.008, folds: 1.5, ny: 16, seed: 2, z: [-0.006, 0.013, 0.042, 0.062] }), pk, null, { p: [0.082, 1.05, 0.106], r: [0, PI - 0.45, 0.06], w: W });
        S.add(cloth({ h: 0.46, w: [0.13, 0.15, 0.15, 0.1, 0.004], R: 0.16, rip: 0.008, folds: 2, seed: 5, nx: 16, z: [-0.006, 0.05, 0.062, 0.07] }), side(wht, blk), null, { p: [0.162, 1.045, -0.012], r: [0, -1.25, 0], w: Wf });
      });
      S.add(lathe([[0.146, 1.07], [0.158, 1.06], [0.16, 1.02], [0.15, 1.01]], 24, 0.95, 0.77), lea, null, { w: torsoW }); S.add(ring(0.024, 0.006, 4, PI * 2, 5), gold, 'hips', { p: [0, 0.09, -0.126] });
      // máscara partida
      S.add(ball(0.094, 0.95, 1.25, 1.05), suit, 'head', { p: [0, 0.1, 0.008] });
      S.pair(() => { S.add(grid(12, 14, (u, v, o) => { const y = v * 0.24 - 0.03, w = curve([0.01, 0.052, 0.077, 0.086, 0.082, 0.06], v) * u, a = w / 0.088, off = (u > 0.95 || v < 0.02 || v > 0.98 ? 0 : 0.02) + curve([-0.004, 0.003, 0, 0.004, 0, -0.015], v); o[0] = sin(a) * (0.088 + off) + 0.0012; o[1] = y; o[2] = -(cos(a) * (0.088 + off)) - 0.002; }), side(porW, porB), 'head');
        // ojo en media luna: uno sonríe, el otro llora
        S.add(horn(S.mirror ? [[0.02, 0.085, -0.108], [0.042, 0.106, -0.106], [0.066, 0.088, -0.09]] : [[0.02, 0.112, -0.11], [0.042, 0.092, -0.106], [0.066, 0.114, -0.092]], [0.002, 0.0095, 0.002], 6, 10), mat('#ffffff', 0, 0.4, 3.8, 1), 'head');
        // cuernos de arlequín
        const h = side([[0.05, 0.19, 0.0], [0.1, 0.262, 0.01], [0.165, 0.27, 0.03], [0.215, 0.205, 0.05]], [[0.05, 0.19, 0.0], [0.105, 0.25, 0.015], [0.16, 0.235, 0.035], [0.195, 0.16, 0.055]]);
        S.add(horn(h, [0.06, 0.048, 0.03, 0.004], 12, 16), side(blk, wht), 'head'); S.add(ball(0.016, 1, 1, 1, 10), G.glow, 'head', { p: h[3] });
        S.add(grid(12, 10, (u, v, o) => { const a = u * 2.2, r = curve([0.004, 0.075, 0.106, 0.108, 0.1], v); o[0] = sin(a) * r; o[2] = 0.004 + cos(a) * r * 1.08; o[1] = curve([0.246, 0.232, 0.16, 0.06, -0.05], v); }), side(blk, wht), 'head'); });
      S.add(horn([[0, 0.222, -0.088], [0, 0.17, -0.111], [0, 0.09, -0.113], [0, 0.02, -0.11], [0, -0.03, -0.092]], [0.0022, 0.0034, 0.0034, 0.0022], 6, 14), G.glow, 'head');
      // media capa sobre el hombro oscuro
      S.add(cloth({ h: 0.5, w: [0.09, 0.12, 0.13, 0.12], R: 0.13, rip: 0.012, folds: 3, seed: 4, z: [0, 0.02, 0.03] }), pk, 'armL', { p: [-0.085, 0.055, 0.015], r: [0, PI / 2 + 0.3, -0.06] });
      S.add(horn([[-0.17, 1.46, -0.06], [-0.05, 1.42, -0.128], [0.08, 1.34, -0.145], [0.16, 1.24, -0.1]], 0.0055, 6, 14), gold, null, { w: torsoW });
    },
  },
};

const cache = new Map();
/** Geometría + definición del personaje (se construye una vez). */
export function characterModel(id) {
  if (!cache.has(id)) {
    const def = CHAR[id], J = joints(def.j), S = new Sculpt(J);
    def.make(S);
    cache.set(id, { id, def, J, geo: S.build() });
  }
  return cache.get(id);
}

// ---------- rig ----------
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const X = V().set(1, 0, 0), Y = V().set(0, 1, 0), Z = V().set(0, 0, 1);
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), pl = V(), q1 = Q(), q2 = Q(), q3 = Q(), qChest = Q(), qHips = Q(), qWeap = Q(), mx = new THREE.Matrix4(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
const pChest = V(), pHand = V(), pTmp = V();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
/** Rota y→−dir con el eje z del lado del polo. */
function aim(out, dir, pole, sgn) {
  t4.copy(dir).negate(); t5.copy(pole).addScaledVector(t4, -pole.dot(t4)); if (t5.lengthSq() < 1e-6) t5.set(0, 0, 1); t5.normalize().multiplyScalar(sgn);
  t3.crossVectors(t4, t5); mx.makeBasis(t3, t4, t5); return out.setFromRotationMatrix(mx);
}
/** IK de dos huesos en espacio raíz. parentQ: rotación raíz del padre. Devuelve la rotación raíz del hueso inferior en q2. */
function ik(up, lo, from, to, l1, l2, pole, sgn, parentQ) {
  t1.subVectors(to, from); const L = max(0.08, min(l1 + l2 - 0.002, t1.length())); t1.normalize();
  const c = max(-1, min(1, (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L))), s = Math.sqrt(1 - c * c);
  pl.copy(pole).addScaledVector(t1, -pole.dot(t1)).normalize();
  t2.copy(t1).multiplyScalar(c).addScaledVector(pl, s); // dirección del hueso superior
  aim(q1, t2, pl, sgn); up.quaternion.copy(q3.copy(parentQ).invert()).multiply(q1);
  t1.multiplyScalar(L).addScaledVector(t2, -l1).normalize();
  aim(q2, t1, pl, sgn); lo.quaternion.copy(q3.copy(q1).invert()).multiply(q2);
}

/** Un cuerpo animado con su arma. No sabe nada de reglas: recibe un estado y se mueve. */
export class CharRig {
  constructor(charId, { silhouette = true } = {}) {
    const M = characterModel(charId);
    this.char = charId; this.M = M; this.def = M.def; this.root = new THREE.Group(); this.root.name = 'actor-' + charId;
    this.b = {}; const bones = Object.keys(M.J).map((k) => { const b = new THREE.Bone(); b.name = k; this.b[k] = b; return b; });
    for (const k in M.J) { const p = PARENT[k], a = M.J[k], o = p ? M.J[p] : [0, 0, 0]; this.b[k].position.set(a[0] - o[0], a[1] - o[1], a[2] - o[2]); this.b[k].userData.rest = this.b[k].position.clone(); if (p) this.b[p].add(this.b[k]); }
    const inv = Object.values(M.J).map((a) => new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2]));
    this.u = lookUniforms();
    this.mats = { body: bodyMaterial(this.u), weap: bodyMaterial(this.u), veilB: veilMaterial(this.u), veilW: veilMaterial(this.u) };
    this.skin = new THREE.SkinnedMesh(M.geo, this.mats.body); this.skin.add(this.b.hips);
    this.skin.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
    this.skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5); this.skin.castShadow = true; this.skin.receiveShadow = true;
    this.root.add(this.skin);
    this.weapon = new THREE.Mesh(undefined, this.mats.weap); this.weapon.castShadow = true; this.root.add(this.weapon); this.wid = null;
    if (silhouette) {
      this.uS = { ...this.u, uOp: { value: 0.75 }, uFlat: { value: 1 }, uCol: { value: new THREE.Color() } };
      this.sil = new THREE.SkinnedMesh(M.geo, veilMaterial(this.uS, { through: true })); this.sil.bind(this.skin.skeleton, this.skin.bindMatrix);
      this.sil.boundingSphere = this.skin.boundingSphere; this.sil.renderOrder = 5; this.sil.visible = false; this.root.add(this.sil);
    }
    this.phase = Math.random() * 6; this.t = Math.random() * 10; this.run = 0; this.mx = 0; this.mz = -1; this.hy = 0; this.air = 0; this.ads = 0; this.pitch = 0; this.y0 = 0;
    this.recoil = 0; this.act = null; this.actT = 0; this.rel = 0; this.relT = 0; this.flinch = 0; this.lx = 0; this.lz = 0; this.dead = 0; this.fall = 1; this.low = 0; this.sl = 0;
    this.ch = [0, 0, 0]; this.cv = [0, 0, 0]; this.cs = 0; this.muzzle = new THREE.Vector3(); this.pose = null;
    this.setWeapon('pulse'); this.setVeil(false);
  }
  setWeapon(id) { if (id === this.wid || !WEAPONS[id]) return; this.wid = id; this.w = buildWeapon(id); this.weapon.geometry = this.w.geo; this.swap = 1; }
  setVeil(on) { if (this.veiled === on) return; this.veiled = on; this.skin.material = on ? this.mats.veilB : this.mats.body; this.weapon.material = on ? this.mats.veilW : this.mats.weap; this.skin.castShadow = this.weapon.castShadow = !on; }
  /** 'melee' | 'throw' | 'cast' | 'ult' | 'land' */
  play(k) { this.act = k; this.actT = 0; }
  fire() { this.recoil = min(1.4, this.recoil + (this.wid === 'thunder' || this.wid === 'needle' ? 1.3 : 0.6)); }
  hit() { this.flinch = 1; this.u.uFlash.value = 0.9; }
  die(dir = 1) { this.dead = 1e-4; this.fall = dir; }
  revive() { this.dead = 0; this.weapon.visible = true; }

  /** s: {vx, vz, yaw, pitch, air, ads, walk, reloading} (yaw ya aplicado a root por quien llama) */
  update(s, dt) {
    const b = this.b, J = this.M.J, u = this.u, bulk = this.def.bulk ? 1 : 0; dt = min(dt, 0.1); this.t += dt; const t = this.t;
    // velocidad en ejes del cuerpo
    const cy = cos(s.yaw), sy = sin(s.yaw), lx = s.vx * cy - s.vz * sy, lz = s.vx * sy + s.vz * cy, sp = Math.hypot(lx, lz);
    this.lx = damp(this.lx, lx, 12, dt); this.lz = damp(this.lz, lz, 12, dt); this.run = damp(this.run, min(1.25, sp / 6), 12, dt);
    if (sp > 0.4) { this.mx = damp(this.mx, lx / sp, 14, dt); this.mz = damp(this.mz, lz / sp, 14, dt); const n = Math.hypot(this.mx, this.mz) || 1; this.mx /= n; this.mz /= n; }
    this.air = damp(this.air, s.air ? 1 : 0, 14, dt); this.ads = damp(this.ads, s.ads ? 1 : 0, 12, dt); this.pitch = damp(this.pitch, s.pitch || 0, 22, dt);
    this.recoil = damp(this.recoil, 0, 13, dt); this.flinch = damp(this.flinch, 0, 9, dt); u.uFlash.value = damp(u.uFlash.value, 0, 14, dt); this.swap = damp(this.swap || 0, 0, 9, dt);
    if (s.reloading && !this.rel) this.relT = 0; this.rel = damp(this.rel, s.reloading ? 1 : 0, 14, dt); if (s.reloading) this.relT += dt; else if (this.rel < 0.02) this.rel = 0;
    if (this.act && (this.actT += dt) > 0.6) this.act = null;
    this.low = damp(this.low, s.low ? 1 : 0, 13, dt); this.sl = damp(this.sl, s.slide ? 1 : 0, 14, dt); const sl = this.sl;
    const R = this.run * (1 - 0.85 * sl), W = min(1, R * 1.6) * (1 - sl), cyc = 1.15 + 1.45 * R; this.phase = (this.phase + dt * sp / cyc) % 1;
    const D = this.dead ? min(1, (this.dead += dt) / 0.7) : 0, De = D * D * (3 - 2 * D);
    const ph = this.phase * PI * 2, idle = 1 - W, br = sin(t * 1.9);
    // --- cadera ---
    let ang = Math.atan2(-this.mx, -this.mz); const backw = abs(ang) > 1.75; if (backw) ang -= Math.sign(ang) * PI;
    this.hy = damp(this.hy, max(-0.95, min(0.95, ang)) * W, 12, dt);
    const stance = 0.3 + bulk * 0.05, bob = abs(sin(ph)) * 0.05 * W, crouch = 0.035 * W + 0.02 * idle + this.air * -0.02 + this.ads * 0.02 + this.low * 0.36 + sl * 0.16;
    const hipY = J.hips[1] - 0.02 - crouch + bob * R + br * 0.004 * idle;
    b.hips.position.set(sin(ph) * 0.018 * W, hipY - De * (hipY - 0.2), De * 0.12 * this.fall);
    const lean = (this.def.lean || 0) + 0.09;
    eul.set(-this.mz * (sl * 0.55 - this.low * (1 - sl) * 0.3 - lean * R * 1.5) - De * 1.25 * -this.fall, this.hy - 0.28 * idle * (this.pose ? 0.3 : 1), -this.mx * lean * R * 1.1 + De * 0.25 + cos(ph) * 0.05 * W, 'YXZ');
    b.hips.quaternion.setFromEuler(eul); qHips.copy(b.hips.quaternion);
    // --- torso hacia la mira ---
    const blade = -0.34 * (1 - this.ads * 0.25) * (this.w.two ? 1 : 0.55), P = this.pitch * (1 - De), tw = blade + sin(ph) * 0.07 * W;
    eul.set(P * 0.3 - 0.05 * R + br * 0.012 + this.flinch * 0.12 + De * 0.3, (tw - this.hy) * 0.45, 0); q1.setFromEuler(eul);
    b.spine.quaternion.copy(q1);
    eul.set(P * 0.35 - 0.04 * R + br * 0.012 + this.recoil * 0.05 + De * 0.25, tw, this.flinch * 0.08); q2.setFromEuler(eul); // objetivo raíz del pecho
    q3.copy(qHips).multiply(q1); if (!De) b.chest.quaternion.copy(q3.invert()).multiply(q2); else { b.chest.quaternion.slerp(q1.identity(), De); }
    qChest.copy(qHips).multiply(b.spine.quaternion); t1.copy(b.chest.position).applyQuaternion(qChest); pChest.copy(b.spine.position).applyQuaternion(qHips).add(b.hips.position).add(t1); qChest.multiply(b.chest.quaternion);
    // cabeza: mira al frente
    eul.set(P * 0.85 - (this.ads * 0.06) + (this.pose ? 0.02 : 0), 0, -this.ads * 0.12 * (this.w.two ? 1 : 0.3)); q1.setFromEuler(eul);
    if (this.pose) { eul.y += sin(t * 0.55) * 0.16; q1.setFromEuler(eul); }
    q3.copy(qChest).invert().multiply(q1); if (De) q3.slerp(q1.setFromAxisAngle(X, 0.7), De); b.neck.quaternion.identity().slerp(q3, 0.4); b.head.quaternion.copy(b.neck.quaternion).invert().multiply(q3);
    // --- piernas ---
    const run = sp > 3.8 ? 0.38 : 0.55, amp = min(0.6, cyc * run * 0.5) * W, lift = (0.1 + 0.17 * R) * W;
    for (let k = 0; k < 2; k++) {
      const sd = k ? 'L' : 'R', sg = k ? -1 : 1, th = b['thigh' + sd], c = (this.phase + k * 0.5) % 1;
      let a, h = 0, toe = 0; if (c < run) a = 1 - 2 * c / run; else { const v = (c - run) / (1 - run); a = -cos(v * PI); h = sin(v * PI) ** 1.2; toe = -sin(v * PI * 1.1) * 0.9 * (backw ? -0.3 : 1); }
      pTmp.copy(th.position).applyQuaternion(qHips).add(b.hips.position);
      t1.set(sg * (J.thighR[0] + 0.03 * idle + 0.0) + this.mx * a * amp, 0.092 + h * lift, this.mz * a * amp + (k ? -0.12 : 0.1) * idle * (this.pose ? 0.6 : 1) - 0.01);
      // en el aire recoge las piernas
      t1.lerp(t2.set(sg * 0.13, k ? 0.38 : 0.22, k ? -0.12 : 0.2), this.air * 0.85);
      if (sl > 0.01) t1.lerp(t2.set(sg * 0.12 + this.mx * (k ? 0.72 : 0.4), k ? 0.12 : 0.1, this.mz * (k ? 0.72 : 0.4)), sl); // barrido: una pierna estirada y otra recogida
      if (De) { t1.lerp(t2.set(sg * (0.2 + k * 0.1), 0.12, (k ? 0.25 : -0.35) * 1), De); }
      t2.set(sg * (0.12 + stance * 0.35 * idle), 0, -1); eul.set(0, this.hy, 0); t2.applyEuler(eul); pHand.copy(t1); pTmp.y = max(pTmp.y, 0.1);
      ik(th, b['shin' + sd], pTmp, pHand, TH, SH, pole.copy(t2), -1, qHips);
      eul.set(toe * W + this.air * 0.5 * (1 - De) * -1, this.hy - sg * 0.18 * (0.4 + idle), 0); q1.setFromEuler(eul); b['foot' + sd].quaternion.copy(q3.copy(q2).invert()).multiply(q1);
    }
    // --- arma y brazos ---
    const w = this.w, two = w.two, A = this.act, at = this.actT;
    const px = two ? 0.115 - 0.055 * this.ads : 0.075 - 0.05 * this.ads, py = (two ? -0.16 + 0.1 * this.ads : -0.06 + 0.06 * this.ads) + br * 0.004, pz = two ? -0.24 - bulk * 0.04 : -0.4;
    let wx = px, wy = py + sin(ph * 2) * 0.012 * W, wz = pz + this.recoil * 0.07, rx = this.recoil * 0.12, ry = 0, rz = two ? 0.04 * (1 - this.ads) : 0;
    if (this.pose === 'hero') { wx = two ? 0.13 : 0.16; wy = two ? -0.3 : -0.4; wz = two ? -0.2 : -0.24; rx = two ? 0.62 : -0.75; ry = two ? 0.75 : 0.25; rz = two ? 0.25 : 0; }
    if (this.rel) { rx += this.rel * 0.45; rz += this.rel * 0.5; ry += this.rel * 0.25; wy -= this.rel * 0.03; wz += this.rel * 0.06; }
    if (this.swap > 0.02) { rx -= this.swap * 0.9; wy -= this.swap * 0.16; }
    if (A === 'melee') { const k = min(1, at / 0.34), e = sin(k * PI), f = sin(min(1, k * 1.4) * PI * 0.5); ry += e * 1.25 - f * 0.4 * (1 - k); rz += e * 1.1; wz -= e * 0.2; wx -= e * 0.1; wy += e * 0.05; }
    wy -= De * 0.35;
    eul.set(P + rx, ry, rz); qWeap.setFromEuler(eul); q1.setFromAxisAngle(X, P);
    const pv = t5.set(0.0, 1.43 - crouch * 0.9 + bob * 0.5, -0.0); this.weapon.position.set(wx, wy, wz).applyQuaternion(q1).add(pv); this.weapon.quaternion.copy(qWeap);
    if (De) { this.weapon.position.y = max(0.1, this.weapon.position.y - De * 0.8); this.weapon.quaternion.slerp(q1.setFromAxisAngle(Z, 1.5), De); }
    // derecha a la empuñadura
    this.arm('R', w.grip, w.gripQ, 1);
    // izquierda: guardamanos, recarga, lanzamiento o conjuro
    if (A === 'throw' || A === 'cast' || A === 'ult') {
      const k = min(1, at / (A === 'ult' ? 0.6 : 0.42)), e = sin(k * PI);
      if (A === 'throw') t1.set(-0.24 + 0.1 * k, 1.5 + 0.18 * cos(k * 2.6), 0.18 - 0.62 * k); else if (A === 'cast') t1.set(-0.16, 1.4 + 0.08 * e, -0.22 - 0.3 * e); else t1.set(-0.32, 1.35 + 0.45 * e, -0.12);
      pHand.copy(t1); eul.set(A === 'cast' ? 1.45 : 2.2, 0, 0); q1.setFromEuler(eul); this.armTo('L', pHand, q1, -1);
    } else if (this.rel > 0.05) {
      const T = WEAPONS[this.wid].reload, k = (this.relT / T) % 1, away = smooth(0.12, 0.3, k) - smooth(0.42, 0.62, k);
      pHand.copy(w.mag || w.fore).applyQuaternion(this.weapon.quaternion).add(this.weapon.position); pHand.y -= 0.03; t1.set(-0.17, 1.0, -0.1); pHand.lerp(t1, away);
      q1.copy(this.weapon.quaternion).multiply(w.foreQ); this.armTo('L', pHand, q1, -1);
    } else if (this.pose === 'hero' && !two) { pHand.set(-0.27 - bulk * 0.06, 0.9, 0.02); eul.set(0.15, 0.2, -0.05); q1.setFromEuler(eul); this.armTo('L', pHand, q1, -1); }
    else this.arm('L', w.fore, w.foreQ, -1);
    // --- telas y piezas flotantes: cadena con muelle ---
    const tz = max(-0.25, min(1.15, -this.lz * 0.115)) + this.air * 0.3, tx = this.lx * 0.05;
    for (let i = 0; i < 3; i++) {
      const goal = (tz * (0.55 - i * 0.1) + sin(t * (2.1 + R * 7) - i * 1.1) * (0.03 + 0.07 * R)) * (1 - De * 0.6), v = this.cv;
      v[i] += ((goal - this.ch[i]) * 90 - v[i] * 11) * min(dt, 0.033); this.ch[i] += v[i] * min(dt, 0.033);
    }
    this.cs = damp(this.cs, tx, 8, dt);
    // compensa la inclinación del padre para que cuelgue a plomo
    const par = this.M.J.back1[1] > 1.2 ? P * 0.35 : 0; eul.set(-this.ch[0] - par, 0, this.cs + sin(ph) * 0.05 * W); b.back1.quaternion.setFromEuler(eul); eul.set(-this.ch[1], 0, this.cs * 0.6); b.back2.quaternion.setFromEuler(eul); eul.set(-this.ch[2], 0, this.cs * 0.5); b.back3.quaternion.setFromEuler(eul);
    if (this.def.float) { b.float.position.copy(b.float.userData.rest); this.def.float(t, b.float); if (this.def.floatHead) { q1.copy(b.neck.quaternion).multiply(b.head.quaternion); b.float.position.sub(b.neck.position).applyQuaternion(q1).add(b.neck.position); b.float.quaternion.premultiply(q1); } }
    if (D) { u.uDis.value = smooth(0.45, 1.5, this.dead); }
    u.uTime.value = t;
    if (this.sil) { this.uS.uCol.value.copy(u.uAcc.value); }
  }
  arm(sd, off, q, side) { pHand.copy(off).applyQuaternion(this.weapon.quaternion).add(this.weapon.position); q1.copy(this.weapon.quaternion).multiply(q); this.armTo(sd, pHand, q1, side); }
  /** Lleva la muñeca a p (espacio raíz) con rotación q. */
  armTo(sd, p, q, side) {
    const b = this.b, up = b['arm' + sd], lo = b['fore' + sd]; qHand.copy(q); pW.copy(p);
    pTmp.copy(up.position).applyQuaternion(qChest).add(pChest);
    pole.set(side * 0.75, -0.75, 0.55);
    ik(up, lo, pTmp, pW, UP, FO, pole, 1, qChest);
    b['hand' + sd].quaternion.copy(q3.copy(q2).invert()).multiply(qHand);
  }
  /** Boca del arma en el mundo. */
  muzzleWorld() { this.root.updateWorldMatrix(true, false); this.weapon.updateMatrix(); return this.muzzle.copy(this.w.muzzle).applyMatrix4(this.weapon.matrix).applyMatrix4(this.root.matrixWorld); }
  dispose() { for (const m of Object.values(this.mats)) m.dispose(); this.sil?.material.dispose(); this.skin.skeleton.dispose(); this.root.removeFromParent(); }
}
const pole = V(), qHand = Q(), pW = V();
