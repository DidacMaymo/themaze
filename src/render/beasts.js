// Modelos de los villanos del Super Maze (el duende y el minotauro están en mobs.js). Huesos como los de los personajes.
import * as THREE from 'three';
import { Sculpt, mat, ball, bar, horn, ring, rbox, cloth, lathe, prof } from './sculpt.js';

const { sin, cos, PI } = Math;
export const both = (J) => { for (const k of Object.keys(J)) if (k.endsWith('R')) J[k.slice(0, -1) + 'L'] = [-J[k][0], J[k][1], J[k][2]]; return J; };

/** Cerbero: tres cabezas, lomo de brasas. Las patas delanteras usan los huesos de los brazos. */
export function houndModel() {
  const J = both({ hips: [0, 0.74, 0.36], chest: [0, 0.76, -0.2], head: [0, 0.98, -0.52], headR: [0.17, 0.9, -0.46], armR: [0.17, 0.66, -0.26], foreR: [0.19, 0.36, -0.22], thighR: [0.16, 0.68, 0.42], shinR: [0.18, 0.38, 0.52] });
  const S = new Sculpt(J), hide = mat('#241c1d', 0, 0.7), dark = mat('#120e10', 0, 0.9), ember = mat('#ff6a1e', 0, 0.4, 3), eye = mat('#ffd23a', 0, 0.4, 5), bone = mat('#e9dcc0', 0, 0.45), iron = mat('#55504c', 0.9, 0.45), tongue = mat('#a3281c', 0, 0.5);
  S.add(ball(0.21, 0.9, 1, 1.25), hide, 'hips'); S.add(bar([0, 0.02, 0.05], [0, 0.03, -0.5], 0.19, 0.24, 14), hide, 'hips'); S.add(ball(0.29, 0.9, 1.05, 1.1), hide, 'chest', { p: [0, 0.01, 0] });
  for (let i = 0; i < 9; i++) S.add(horn([[0, 0.17, 0.12 - i * 0.075], [0, 0.31 - Math.abs(i - 5) * 0.012, 0.2 - i * 0.075]], [0.045, 0.002], 5, 5), i % 2 ? ember : dark, 'hips');
  S.add(horn([[0, 0.08, 0.2], [0, 0.22, 0.45], [0, 0.42, 0.55], [0, 0.55, 0.45]], [0.05, 0.04, 0.03, 0.004], 7, 12), dark, 'hips'); S.add(ball(0.05, 1, 1, 1, 8), ember, 'hips', { p: [0, 0.55, 0.45] });
  const skull = (b, k) => {
    S.add(ball(0.13 * k, 1, 0.9, 1.1), hide, b, { p: [0, 0.03, -0.04] }); S.add(bar([0, 0, -0.1], [0, -0.03, -0.33 * k], 0.085 * k, 0.05 * k, 10), hide, b); S.add(bar([0, -0.07, -0.08], [0, -0.12, -0.28 * k], 0.05 * k, 0.03 * k, 8), dark, b); S.add(rbox(0.05, 0.015, 0.2, 0.006), tongue, b, { p: [0, -0.075, -0.24] });
    for (const s of [-1, 1]) { S.add(ball(0.024 * k, 1.2, 0.8, 0.8, 8), eye, b, { p: [s * 0.065 * k, 0.065, -0.145 * k] }); S.add(horn([[s * 0.08, 0.1, 0], [s * 0.13, 0.27 * k, 0.05]], [0.05, 0.003], 6, 6), dark, b, { s: [1, 1, 0.6] }); for (const z of [-0.3, -0.22]) S.add(horn([[s * 0.04, -0.04, z * k], [s * 0.04, -0.12, z * k]], [0.013, 0.001], 5, 4), bone, b); }
  };
  S.add(bar([0, 0.08, -0.12], [0, 0.23, -0.32], 0.15, 0.11, 12), hide, 'chest'); S.add(ring(0.17, 0.03, 20), iron, 'chest', { p: [0, 0.15, -0.21], r: [0.9, 0, 0] }); skull('head', 1.12);
  S.pair(() => {
    S.add(bar([0.1, 0.05, -0.1], [0.17, 0.15, -0.27], 0.12, 0.09, 10), hide, 'chest'); skull('headR', 0.92);
    S.add(bar([0, 0, 0], [0.02, -0.31, 0.04], 0.1, 0.055), hide, 'armR'); S.add(bar([0, 0, 0], [0, -0.3, -0.03], 0.05, 0.036), dark, 'foreR'); S.add(ball(0.065, 1, 0.6, 1.4, 10), dark, 'foreR', { p: [0, -0.32, -0.06] });
    S.add(ball(0.13, 0.8, 1.2, 1.1), hide, 'thighR', { p: [0, -0.05, 0] }); S.add(bar([0, -0.05, 0], [0.02, -0.31, 0.1], 0.09, 0.05), hide, 'thighR'); S.add(bar([0, 0, 0], [0, -0.32, -0.08], 0.048, 0.034), dark, 'shinR'); S.add(ball(0.065, 1, 0.6, 1.4, 10), dark, 'shinR', { p: [0, -0.34, -0.12] });
  });
  return { J, geo: S.build(0.026) };
}

/** Ánfora maldita: cerámica con patas y una mecha dentro. */
export function amphoraModel() {
  const J = both({ hips: [0, 0.42, 0], thighR: [0.12, 0.4, 0], shinR: [0.13, 0.21, -0.02] }), S = new Sculpt(J);
  const clay = mat('#b4552b', 0, 0.55), black = mat('#17110f', 0, 0.4), fire = mat('#ffb12e', 0, 0.4, 5), crack = mat('#ff5a1a', 0, 0.4, 3.5);
  S.add(lathe([[0.02, -0.02], [0.12, -0.01], [0.26, 0.16], [0.34, 0.38], [0.31, 0.56], [0.17, 0.7], [0.12, 0.76], [0.13, 0.86], [0.19, 0.9], [0.17, 0.92], [0.1, 0.88]], 30), clay, 'hips');
  S.add(lathe([[0.315, 0.3], [0.347, 0.38], [0.335, 0.46]], 30), black, 'hips'); S.add(lathe([[0.2, 0.09], [0.225, 0.11], [0.24, 0.14]], 30), black, 'hips'); S.add(ring(0.185, 0.022, 26), black, 'hips', { p: [0, 0.9, 0], r: [PI / 2, 0, 0] });
  // Cara tallada: dos ojos y una boca encendidos por dentro
  for (const s of [-1, 1]) S.add(ball(0.055, 1, 1.3, 0.5, 10), fire, 'hips', { p: [s * 0.11, 0.56, -0.265], r: [0.35, s * -0.35, s * 0.35] });
  for (let i = -2; i <= 2; i++) S.add(horn([[i * 0.055, 0.26 + Math.abs(i) * 0.025, -0.3 + Math.abs(i) * 0.012], [i * 0.055, 0.18 + Math.abs(i) * 0.03, -0.285 + Math.abs(i) * 0.02]], [0.026, 0.002], 5, 4), fire, 'hips');
  for (let k = 0; k < 4; k++) { const a = 0.9 + k * 1.45; S.add(horn([0, 1, 2, 3].map((i) => { const b = a + (i % 2 ? 0.14 : -0.08), y = 0.18 + i * 0.13, r = [0.285, 0.33, 0.35, 0.29][i]; return [sin(b) * r, y, -cos(b) * r]; }), [0.004, 0.014, 0.012, 0.002], 5, 10), crack, 'hips'); }
  for (let i = 0; i < 5; i++) S.add(horn([[sin(i * 1.26) * 0.05, 0.84, cos(i * 1.26) * 0.05], [sin(i * 1.26 + 0.5) * 0.09, 1, cos(i * 1.26 + 0.5) * 0.09], [0, 1.2 - i * 0.03, 0]], [0.05, 0.045, 0.002], 6, 7), fire, 'hips');
  S.pair(() => { S.add(horn([[0.14, 0.8, 0], [0.36, 0.84, 0], [0.4, 0.62, 0], [0.31, 0.5, 0]], [0.03, 0.034, 0.03, 0.026], 7, 14), black, 'hips'); S.add(bar([0, 0, 0], [0.01, -0.19, -0.02], 0.05, 0.04), clay, 'thighR'); S.add(bar([0, 0, 0], [0, -0.17, 0.02], 0.04, 0.032), clay, 'shinR'); S.add(ball(0.065, 1, 0.55, 1.7, 10), black, 'shinR', { p: [0, -0.18, -0.03] }); });
  return { J, geo: S.build(0.03) };
}

/** Espectro: sudario vacío, máscara funeraria y manos de hueso. */
export function shadeModel() {
  const J = both({ hips: [0, 1, 0], chest: [0, 1.25, 0], head: [0, 1.66, -0.05], armR: [0.22, 1.48, 0], foreR: [0.3, 1.2, -0.05] }), S = new Sculpt(J);
  const veil = mat('#3d4a63', 0, 0.9), deep = mat('#141925', 0, 1), mask = mat('#dcd2b8', 0.3, 0.4), glow = mat('#8fe3ff', 0, 0.4, 5), bone = mat('#d8cdb2', 0, 0.5);
  for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; S.add(cloth({ h: 1 + (i % 3) * 0.12, w: [0.13, 0.17], R: 0.25, rag: 0.8, folds: 2, seed: 11 + i }), i % 2 ? veil : deep, 'hips', { p: [sin(a) * 0.2, 0.12, cos(a) * 0.2], r: [0.12 * cos(a), a, -0.12 * sin(a)] }); }
  S.add(ball(0.24, 1.05, 1.5, 0.8), veil, 'chest', { p: [0, 0.08, 0.02] }); S.add(ball(0.21, 1, 1.2, 1.05), deep, 'head', { p: [0, 0.05, 0.03] });
  for (let i = -4; i <= 4; i++) S.add(horn([[i * 0.045, 0.31 - i * i * 0.004, 0.02], [i * 0.062, 0.2, 0.2], [i * 0.075, -0.2, 0.24], [i * 0.085, -0.55 - (i & 1) * 0.12, 0.3]], [0.06, 0.07, 0.06, 0.003], 6, 9), veil, 'head');
  S.add(ball(0.135, 0.95, 1.3, 0.45), mask, 'head', { p: [0, 0.03, -0.17] }); S.add(horn([[0, 0.08, -0.22], [0, 0, -0.265], [0, -0.02, -0.225]], [0.012, 0.022, 0.01], 6, 6), mask, 'head'); S.add(ball(0.035, 1.1, 0.5, 0.5, 8), deep, 'head', { p: [0, -0.075, -0.222] });
  S.pair(() => {
    S.add(ball(0.03, 1.3, 0.7, 0.5, 8), glow, 'head', { p: [0.055, 0.06, -0.222] }); S.add(horn([[0.05, 0.045, -0.225], [0.05, -0.04, -0.222]], [0.007, 0.001], 5, 4), glow, 'head');
    S.add(bar([0, 0, 0], [0.08, -0.28, -0.05], 0.1, 0.075), veil, 'armR'); S.add(bar([0, 0, 0], [0.02, -0.2, -0.06], 0.085, 0.12), deep, 'foreR'); S.add(bar([0.02, -0.15, -0.05], [0.02, -0.34, -0.1], 0.025, 0.022), bone, 'foreR');
    for (let i = 0; i < 4; i++) S.add(horn([[0.02 + (i - 1.5) * 0.02, -0.33, -0.1], [0.02 + (i - 1.5) * 0.045, -0.46, -0.15], [0.02 + (i - 1.5) * 0.05, -0.58, -0.09]], [0.014, 0.012, 0.001], 5, 6), bone, 'foreR');
  });
  return { J, geo: S.build(0.035) };
}

/** Gorgona: torso de mujer con escamas de bronce, cola de serpiente y melena viva. */
export function gorgonModel() {
  const J = both({ hips: [0, 0.92, 0], chest: [0, 1.16, 0], head: [0, 1.62, -0.03], armR: [0.21, 1.47, 0], foreR: [0.27, 1.2, 0] }), S = new Sculpt(J);
  const skin = mat('#7fb08a', 0, 0.5), scale = mat('#2f6b52', 0.35, 0.4), belly = mat('#c9c38a', 0, 0.5), bronze = mat('#b98a3f', 0.95, 0.32), eye = mat('#f4ff5a', 0, 0.4, 6), snake = mat('#3f8a4e', 0.1, 0.42), fang = mat('#f1e8d2', 0, 0.4);
  S.add(ball(0.17, 1.05, 1, 0.85), scale, 'hips');
  const tail = [[0, 0, 0], [0, -0.45, 0.03], [0.05, -0.76, 0.16], [0.36, -0.8, 0.42], [0.2, -0.82, 0.86], [-0.3, -0.83, 0.92], [-0.5, -0.84, 0.55], [-0.72, -0.86, 0.75], [-0.85, -0.88, 1.05]];
  S.add(horn(tail, [0.165, 0.17, 0.165, 0.15, 0.13, 0.11, 0.085, 0.055, 0.004], 14, 60), scale, 'hips'); S.add(horn([[0, 0, -0.06], [0, -0.42, -0.06], [0.03, -0.7, 0.03]], [0.12, 0.13, 0.1], 10, 14), belly, 'hips');
  S.add(ball(0.17, 1.05, 1.35, 0.75), skin, 'chest', { p: [0, 0.1, 0] }); S.add(lathe([[0.185, 0.02], [0.205, 0.1], [0.2, 0.2], [0.17, 0.25]], 22), bronze, 'chest', { s: [1, 1, 0.78] }); S.add(ring(0.17, 0.024, 26), bronze, 'hips', { p: [0, 0.07, 0], r: [PI / 2, 0, 0], s: [1.1, 0.9, 1] }); S.add(bar([0, 0.3, 0], [0, 0.44, -0.02], 0.055, 0.05), skin, 'chest');
  S.add(ball(0.125, 0.92, 1.18, 0.98), skin, 'head', { p: [0, 0.06, -0.02] }); S.add(ball(0.04, 1.2, 0.5, 0.5, 8), mat('#4a1514', 0, 0.6), 'head', { p: [0, -0.03, -0.122] }); S.add(ring(0.115, 0.014, 22), bronze, 'head', { p: [0, 0.13, -0.01], r: [PI / 2 - 0.15, 0, 0] });
  for (let i = 0; i < 17; i++) { // cada mechón, una serpiente con ojos
    const a = i * 2.4, k = i / 17, r = 0.1 + 0.04 * k, y = 0.19 - k * 0.12, L = 0.24 + (i * 7 % 5) * 0.035, x = sin(a), z = cos(a) * 0.8 + 0.25, e = [x * (r + L), y + 0.14 - k * 0.32 + (i % 3) * 0.05, z * (r + L * 0.8)];
    S.add(horn([[x * r * 0.7, y, z * r * 0.7], [x * (r + L * 0.45), y + 0.14 - k * 0.08, z * (r + L * 0.3)], [x * (r + L * 0.8), y + 0.02 - k * 0.22, z * (r + L * 0.7)], e], [0.032, 0.03, 0.024, 0.022], 7, 12), snake, 'head'); S.add(ball(0.034, 1, 0.75, 1.2, 8), snake, 'head', { p: e }); S.add(ball(0.012, 1, 1, 1, 6), eye, 'head', { p: [e[0], e[1] + 0.02, e[2] - 0.028] });
  }
  S.pair(() => {
    S.add(ball(0.03, 1.4, 0.75, 0.6, 10), eye, 'head', { p: [0.05, 0.075, -0.125] }); S.add(horn([[0.022, -0.025, -0.13], [0.022, -0.085, -0.135]], [0.009, 0.001], 5, 4), fang, 'head'); S.add(ball(0.075, 1.1, 0.9, 1), bronze, 'armR');
    S.add(bar([0, 0, 0], [0.06, -0.27, 0], 0.055, 0.042), skin, 'armR'); S.add(bar([0, 0, 0], [0.01, -0.24, -0.04], 0.042, 0.032), skin, 'foreR'); S.add(lathe([[0.05, -0.2], [0.056, -0.08], [0.05, -0.05]], 14), bronze, 'foreR', { p: [0.005, 0, -0.015] });
    for (let i = 0; i < 4; i++) S.add(horn([[0.01 + (i - 1.5) * 0.02, -0.25, -0.05], [0.01 + (i - 1.5) * 0.028, -0.4, -0.1]], [0.014, 0.001], 5, 5), bronze, 'foreR');
  });
  return { J, geo: S.build(0.03) };
}

/** Cíclope: encorvado, un solo ojo y una columna rota por maza. */
export function cyclopsModel() {
  const J = both({ hips: [0, 1.05, 0.1], chest: [0, 1.4, 0.06], head: [0, 1.95, -0.42], armR: [0.62, 1.95, -0.05], foreR: [0.76, 1.42, -0.1], thighR: [0.26, 1, 0.08], shinR: [0.3, 0.55, 0] }), S = new Sculpt(J);
  const skin = mat('#8a7f92', 0, 0.7), dark = mat('#5d5468', 0, 0.8), eyeW = mat('#f3e9d2', 0, 0.25, 0.4), iris = mat('#ff2f1e', 0, 0.3, 6), hide = mat('#4b3122', 0, 0.95), stone = mat('#b9ad97', 0, 0.85), bone = mat('#e5d8b8', 0, 0.45), iron = mat('#4b4643', 0.9, 0.5);
  S.add(ball(0.44, 1.05, 0.8, 0.95), hide, 'hips'); for (let i = 0; i < 6; i++) S.add(cloth({ h: 0.5, w: [0.2, 0.24], R: 0.42, rag: 0.8, folds: 2, seed: 40 + i }), hide, 'hips', { p: [sin(i * 1.05) * 0.36, 0, cos(i * 1.05) * 0.34], r: [0, i * 1.05, 0] });
  S.add(ball(0.5, 1.1, 0.95, 0.95, 22), skin, 'chest', { p: [0, 0.02, -0.06] }); S.add(ball(0.52, 1.25, 0.85, 0.85, 22), skin, 'chest', { p: [0, 0.48, 0.02] }); S.add(ball(0.36, 1.3, 0.8, 0.8), dark, 'chest', { p: [0, 0.76, 0.16] }); S.add(ring(0.5, 0.035, 30), hide, 'chest', { p: [0, 0.35, 0], r: [PI / 2, 0.7, 0], s: [1.18, 0.95, 1] });
  S.add(ball(0.3, 1, 1.02, 1), skin, 'head', { p: [0, 0.06, 0] }); S.add(ball(0.23, 1.15, 0.6, 1), dark, 'head', { p: [0, -0.15, -0.1] }); S.add(ball(0.135, 1.1, 1, 0.7, 20), eyeW, 'head', { p: [0, 0.1, -0.22] }); S.add(ball(0.075, 1, 1, 0.6, 14), iris, 'head', { p: [0, 0.1, -0.3] }); S.add(bar([-0.2, 0.27, -0.2], [0.2, 0.27, -0.2], 0.06, 0.06, 8), dark, 'head'); S.add(horn([[0, 0.3, -0.08], [0, 0.52, -0.16], [0, 0.72, -0.05]], [0.09, 0.07, 0.003], 8, 10), bone, 'head');
  S.pair(() => {
    S.add(horn([[0.1, -0.2, -0.28], [0.12, -0.06, -0.33]], [0.035, 0.002], 6, 5), bone, 'head'); S.add(ball(0.09, 0.5, 1, 0.8, 10), skin, 'head', { p: [0.3, 0.05, 0.03] }); S.add(ball(0.24), skin, 'armR');
    S.add(bar([0, 0, 0], [0.14, -0.52, -0.05], 0.2, 0.16, 14), skin, 'armR'); S.add(bar([0, 0, 0], [0.02, -0.5, -0.12], 0.16, 0.14, 12), skin, 'foreR'); S.add(lathe([[0.15, -0.4], [0.18, -0.36], [0.19, -0.16], [0.17, -0.12]], 16), iron, 'foreR', { p: [0.01, 0, -0.06], r: [0.22, 0, 0] }); S.add(ball(0.16, 1, 1, 1.1, 12), dark, 'foreR', { p: [0.02, -0.58, -0.14] });
    S.add(bar([0, 0, 0], [0.04, -0.46, -0.08], 0.24, 0.17, 14), skin, 'thighR'); S.add(bar([0, 0, 0], [0, -0.44, 0.04], 0.16, 0.14, 12), skin, 'shinR'); S.add(ball(0.17, 1, 0.5, 1.5, 12), dark, 'shinR', { p: [0, -0.48, -0.08] });
  });
  const hp = [0.02, -0.58, -0.14]; S.add(new THREE.CylinderGeometry(0.13, 0.11, 1.15, 12).rotateX(PI / 2), stone, 'foreR', { p: [hp[0], hp[1], hp[2] - 0.45] }); S.add(rbox(0.42, 0.42, 0.16, 0.03), stone, 'foreR', { p: [hp[0], hp[1], hp[2] - 1.06] }); S.add(new THREE.CylinderGeometry(0.2, 0.15, 0.14, 12).rotateX(-PI / 2), stone, 'foreR', { p: [hp[0], hp[1], hp[2] - 0.93] });
  return { J, geo: S.build(0.048) };
}

/** El Perdido: competidor de otra noche. Túnica raída, costillas al aire y media máscara de bronce que aún arde por dentro. */
export function lostModel() {
  const J = both({ hips: [0, 0.98, 0], chest: [0, 1.2, 0], head: [0, 1.6, -0.03], armR: [0.21, 1.46, 0], foreR: [0.25, 1.17, 0], thighR: [0.1, 0.95, 0], shinR: [0.12, 0.5, -0.01] }), S = new Sculpt(J);
  const skin = mat('#7b7f74', 0, 0.78), pale = mat('#a39f8d', 0, 0.72), rag = mat('#5b3528', 0, 0.95), rag2 = mat('#38261f', 0, 0.96), bronze = mat('#a9793c', 0.95, 0.38), rust = mat('#4f3a26', 0.8, 0.6), hole = mat('#0c0908', 0, 1), eye = mat('#ff7a2c', 0, 0.4, 6), strap = mat('#2a1c14', 0, 0.8);
  S.add(ball(0.16, 1.05, 0.85, 0.8), rag2, 'hips'); S.add(ring(0.17, 0.022, 26), strap, 'hips', { p: [0, 0.06, 0], r: [PI / 2, 0, 0], s: [1.04, 0.84, 1] });
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + 0.3; S.add(cloth({ h: 0.42 + (i % 3) * 0.1, w: [0.13, 0.16], R: 0.17, rag: 0.85, folds: 2, seed: 21 + i }), i % 2 ? rag : rag2, 'hips', { p: [sin(a) * 0.15, 0.07, cos(a) * 0.13], r: [0.08 * cos(a), a, -0.08 * sin(a)] }); }
  S.add(bar([0, -0.18, 0.01], [0, 0.1, 0.02], 0.1, 0.12, 12), skin, 'chest'); S.add(ball(0.19, 1.05, 1.05, 0.72), skin, 'chest', { p: [0, 0.18, 0.01] });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) S.add(horn([[s * 0.16, 0.24 - i * 0.065, 0.02], [s * 0.12, 0.215 - i * 0.065, -0.115], [s * 0.02, 0.2 - i * 0.065, -0.142]], [0.012, 0.014, 0.008], 5, 8), pale, 'chest');
  S.add(cloth({ h: 0.4, w: [0.2, 0.15], R: 0.19, rag: 0.7, folds: 2, seed: 5 }), rag, 'chest', { p: [0.05, 0.3, 0.13], r: [0, 0, 0.2] }); S.add(bar([0.17, 0.32, -0.05], [-0.14, -0.05, -0.13], 0.022, 0.018, 6), strap, 'chest'); S.add(lathe([[0.02, 0.13], [0.1, 0.1], [0.135, 0], [0.12, -0.03]], 16), rust, 'chest', { p: [-0.24, 0.27, 0], r: [0, 0, 0.5] });
  S.add(bar([0, -0.16, 0.02], [0, 0.02, 0], 0.055, 0.05), skin, 'head'); S.add(ball(0.115, 0.92, 1.18, 1.02), pale, 'head', { p: [0, 0.09, 0] }); S.add(ball(0.07, 0.9, 0.5, 0.9, 10), hole, 'head', { p: [0, 0, -0.07] });
  // máscara: entera a un lado, partida al otro
  S.add(ball(0.125, 0.92, 1.28, 0.62), bronze, 'head', { p: [0.008, 0.09, -0.05] }); S.add(prof([[-0.012, 0.0], [0.012, 0.0], [0.03, 0.1], [0.008, 0.2], [-0.016, 0.24], [0.002, 0.13]], 0.012, 0.002), hole, 'head', { p: [-0.045, -0.01, -0.128], r: [0, PI / 2, 0.15] });
  S.add(horn([[0, 0.15, -0.115], [0, 0.07, -0.148], [0, 0.055, -0.118]], [0.012, 0.018, 0.007], 6, 7), bronze, 'head'); S.add(ball(0.034, 1.25, 0.55, 0.5, 8), hole, 'head', { p: [0, 0.0, -0.117] }); S.add(ring(0.118, 0.012, 26, PI), bronze, 'head', { p: [0, 0.13, -0.03], r: [0.3, 0, 0] });
  S.add(horn([[0.06, 0.21, -0.03], [0.1, 0.3, -0.01], [0.09, 0.37, 0.03]], [0.026, 0.02, 0.002], 7, 7), rust, 'head');
  S.pair(() => {
    S.add(ball(0.026, 1.35, 0.8, 0.6, 10), hole, 'head', { p: [0.045, 0.11, -0.118] }); S.add(ball(0.017, 1.3, 0.75, 0.6, 8), eye, 'head', { p: [0.045, 0.11, -0.131] });
    S.add(ball(0.066, 1, 1, 1, 12), skin, 'armR'); S.add(bar([0, 0, 0], [0.04, -0.28, 0], 0.052, 0.038), skin, 'armR'); S.add(bar([0, 0, 0], [0.01, -0.25, -0.03], 0.038, 0.027), pale, 'foreR'); S.add(ring(0.036, 0.013, 14), rust, 'foreR', { p: [0.01, -0.2, -0.024], r: [PI / 2, 0, 0] }); S.add(ball(0.038, 0.8, 1.2, 1, 10), skin, 'foreR', { p: [0.012, -0.29, -0.036] });
    for (let i = 0; i < 4; i++) S.add(horn([[0.012, -0.31, -0.06 + i * 0.016], [0.02, -0.37, -0.075 + i * 0.022], [0.006, -0.42, -0.062 + i * 0.022]], [0.011, 0.009, 0.0015], 5, 6), pale, 'foreR');
    S.add(bar([0, 0, 0], [0.02, -0.44, -0.01], 0.076, 0.05), skin, 'thighR'); S.add(bar([0, 0, 0], [0, -0.42, 0.03], 0.048, 0.03), skin, 'shinR'); S.add(ball(0.052, 0.85, 0.55, 1.9, 10), skin, 'shinR', { p: [0, -0.46, -0.03] }); S.add(ring(0.045, 0.012, 14), strap, 'shinR', { p: [0, -0.32, 0.022], r: [PI / 2, 0, 0] });
  });
  return { J, geo: S.build(0.024) };
}
