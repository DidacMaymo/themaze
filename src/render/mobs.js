// Super Maze: monstruos (modelos nuevos en beasts.js), pinchos y sierras. Un dibujo por criatura; las trampas van instanciadas.
import * as THREE from 'three';
import { Sculpt, mat, ball, bar, horn, ring, rbox, cloth, prof, lathe, bodyMaterial, lookUniforms } from './sculpt.js';
import { MOBS, VIGIL } from '../core/config.js';
import { hazardAt } from '../core/supermaze.js';
import { houndModel, amphoraModel, shadeModel, gorgonModel, cyclopsModel, lostModel } from './beasts.js';

const { sin, cos, PI, min, max, abs, hypot } = Math;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), sm = (v) => { const t = max(0, min(1, v)); return t * t * (3 - 2 * t); };
const ST = { idle: 0, run: 1, windup: 2, hit: 3, aim: 4, charge: 5, stun: 6, out: 7, pry: 8, climb: 9, rise: 10 };
/** Aspecto en juego: brillo, aura al preparar el ataque, tamaño del paso y esfera de recorte. */
const LOOK = { lost: ['#ff7a3c', '#ff3a18', 1.45, 0.95, 1.3], goblin: ['#c9e04a', '#ff3a18', 1.5, 0.7, 1.1], hound: ['#ff8a3c', '#ff5a10', 1.9, 0.7, 1.2], amphora: ['#ffb12e', '#ff7a10', 1.1, 0.8, 1], shade: ['#8fe3ff', '#7fd4ff', 9, 1.1, 1.5], gorgon: ['#c8ff7a', '#e6ff3a', 9, 1, 1.7], cyclops: ['#ff8a7a', '#ff2a18', 2.6, 1.4, 2.4], boss: ['#ff5a2c', '#ff3a18', 3.1, 1.6, 2.6] };
const PARENT = { headR: 'chest', headL: 'chest', chest: 'hips', head: 'chest', armR: 'chest', armL: 'chest', foreR: 'armR', foreL: 'armL', thighR: 'hips', thighL: 'hips', shinR: 'thighR', shinL: 'thighL' };
const both = (J) => { for (const k of Object.keys(J)) if (k.endsWith('R')) J[k.slice(0, -1) + 'L'] = [-J[k][0], J[k][1], J[k][2]]; return J; };
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler(), _c = new THREE.Color();

function goblinModel() {
  const J = both({ hips: [0, 0.5, 0], chest: [0, 0.68, 0], head: [0, 0.98, -0.1], armR: [0.2, 0.88, 0], foreR: [0.25, 0.67, 0], thighR: [0.1, 0.47, 0], shinR: [0.12, 0.25, -0.03] });
  const S = new Sculpt(J), skin = mat('#7f9a3c', 0, 0.62), dark = mat('#566b27', 0, 0.75), rag = mat('#4a3324', 0, 0.92), eye = mat('#ffcf33', 0, 0.4, 3.2), bone = mat('#e3d6b4', 0, 0.5), strap = mat('#2f2019', 0, 0.7);
  S.add(ball(0.15, 1.05, 0.8, 0.95), rag, 'hips'); for (const r of [0, PI]) S.add(cloth({ h: 0.27, w: [0.12, 0.15], R: 0.16, rag: 0.6, folds: 2, seed: 3 + r }), rag, 'hips', { p: [0, 0, r ? 0.13 : -0.13], r: [0, r, 0] });
  S.add(ball(0.19, 1.05, 1.1, 0.85), skin, 'chest', { p: [0, 0.07, 0] }); S.add(ball(0.14, 1, 1, 0.9), dark, 'chest', { p: [0, 0.16, 0.1] }); S.add(ring(0.2, 0.022, 24), strap, 'chest', { p: [0, 0.07, 0], r: [PI / 2, 0.5, 0], s: [1.02, 0.86, 1] });
  for (let i = 0; i < 4; i++) S.add(horn([[0, 0.24 - i * 0.07, 0.17], [0, 0.29 - i * 0.07, 0.26]], [0.022, 0.001], 5, 4), bone, 'chest');
  S.add(ball(0.175, 1, 0.9, 1.05), skin, 'head', { p: [0, 0.07, -0.03] }); S.add(ball(0.12, 1.05, 0.55, 1), dark, 'head', { p: [0, -0.02, -0.08] });
  S.add(horn([[0, 0.09, -0.18], [0, 0.06, -0.3], [0, -0.01, -0.35]], [0.042, 0.032, 0.008], 8, 8), skin, 'head');
  S.pair(() => {
    S.add(horn([[0.13, 0.09, 0], [0.3, 0.17, 0.05], [0.5, 0.3, 0.13]], [0.065, 0.06, 0.003], 8, 10), skin, 'head', { s: [1, 1, 0.7] });
    S.add(ball(0.036, 1.15, 0.8, 0.8, 10), eye, 'head', { p: [0.075, 0.105, -0.175] }); S.add(bar([0.02, 0.135, -0.2], [0.14, 0.175, -0.16], 0.02, 0.016, 6), dark, 'head');
    S.add(horn([[0.055, -0.04, -0.18], [0.06, 0.01, -0.21], [0.055, 0.045, -0.2]], [0.014, 0.011, 0.001], 5, 5), bone, 'head');
    S.add(bar([0, 0, 0], [0.05, -0.2, 0], 0.052, 0.04), skin, 'armR'); S.add(bar([0, 0, 0], [0, -0.21, -0.05], 0.042, 0.034), skin, 'foreR'); S.add(ring(0.045, 0.016, 14), strap, 'foreR', { p: [0, -0.16, -0.04], r: [PI / 2, 0, 0] }); S.add(ball(0.052, 1, 1.1, 1, 10), dark, 'foreR', { p: [0, -0.24, -0.06] });
    S.add(bar([0, 0, 0], [0.02, -0.21, -0.03], 0.075, 0.05), skin, 'thighR'); S.add(bar([0, 0, 0], [0, -0.2, 0.03], 0.05, 0.034), skin, 'shinR'); S.add(ball(0.07, 0.9, 0.5, 1.7, 10), dark, 'shinR', { p: [0, -0.215, -0.04] });
  });
  S.add(horn([[0, -0.24, 0.02], [0, -0.25, -0.22], [0, -0.17, -0.5]], [0.028, 0.04, 0.002], 8, 10), bone, 'foreR', { s: [0.55, 1, 1] }); // puñal de hueso
  return { J, geo: S.build(0.022) };
}
function bossModel() {
  const J = both({ hips: [0, 1.28, 0], chest: [0, 1.62, 0], head: [0, 2.3, -0.3], armR: [0.58, 2.12, -0.02], foreR: [0.72, 1.62, -0.02], thighR: [0.26, 1.22, 0], shinR: [0.3, 0.68, -0.08] });
  const S = new Sculpt(J), hide = mat('#5a3a2b', 0, 0.78), fur = mat('#1f1512', 0, 0.95), hornM = mat('#d9c9a3', 0, 0.42), gold = mat('#c4954a', 0.95, 0.34), iron = mat('#4b4643', 0.9, 0.5), eye = mat('#ff3a1c', 0, 0.4, 5), red = mat('#6a1b16', 0, 0.9), rune = mat('#ff4a24', 0, 0.4, 2.2);
  S.add(ball(0.36, 1.1, 0.75, 0.9), hide, 'hips'); S.add(ring(0.37, 0.05, 30), gold, 'hips', { p: [0, 0.1, 0], r: [PI / 2, 0, 0], s: [1.08, 0.92, 1] }); for (const r of [0, PI]) S.add(cloth({ h: 0.85, w: [0.24, 0.3], R: 0.4, rag: 0.4, folds: 3, seed: 5 + r }), red, 'hips', { p: [0, 0.08, r ? 0.35 : -0.35], r: [0, r, 0] });
  S.add(ball(0.52, 1.15, 0.95, 0.78, 22), hide, 'chest', { p: [0, 0.3, 0] }); S.add(ball(0.36, 1.1, 0.8, 0.85), hide, 'chest', { p: [0, 0.02, 0] }); S.add(ball(0.42, 1.15, 0.85, 0.9), fur, 'chest', { p: [0, 0.58, 0.12] });
  S.add(prof([[-0.16, 0], [0, -0.22], [0.16, 0], [0, 0.22]], 0.05, 0.012), rune, 'chest', { p: [0, 0.32, -0.42], r: [0, PI / 2, 0] }); S.add(ring(0.24, 0.028, 26), gold, 'chest', { p: [0, 0.32, -0.41] });
  for (let i = 0; i < 26; i++) { const a = i * 2.4, k = i / 26; S.add(horn([[sin(a) * 0.34, 0.62 - k * 0.3, 0.14 + cos(a) * 0.2], [sin(a) * 0.5, 0.52 - k * 0.45, 0.3 + cos(a) * 0.26], [sin(a) * 0.5, 0.25 - k * 0.5, 0.4 + cos(a) * 0.22]], [0.07, 0.05, 0.002], 5, 6), fur, 'chest'); }
  S.add(ball(0.27, 0.95, 1, 1.05), hide, 'head', { p: [0, 0.1, 0] }); S.add(bar([0, 0.04, -0.1], [0, -0.1, -0.42], 0.21, 0.145, 14), hide, 'head'); S.add(ball(0.15, 1.05, 0.7, 0.6), fur, 'head', { p: [0, -0.08, -0.5] }); S.add(ring(0.085, 0.017, 22), gold, 'head', { p: [0, -0.2, -0.56], r: [0.25, 0, 0] }); S.add(ball(0.2, 0.9, 0.8, 0.9), fur, 'head', { p: [0, 0.26, 0.02] });
  S.pair(() => {
    S.add(horn([[0.16, 0.22, 0], [0.5, 0.26, 0.02], [0.82, 0.46, -0.1], [0.84, 0.86, -0.3]], [0.105, 0.1, 0.07, 0.003], 10, 18), hornM, 'head'); S.add(ring(0.1, 0.02, 18), gold, 'head', { p: [0.42, 0.25, 0.01], r: [0, PI / 2, 0] });
    S.add(horn([[0.2, 0.08, 0.02], [0.4, 0.04, 0.08], [0.5, -0.04, 0.1]], [0.05, 0.06, 0.004], 7, 8), hide, 'head', { s: [1, 1, 0.6] }); S.add(ball(0.04, 1.2, 0.8, 0.8, 10), eye, 'head', { p: [0.135, 0.13, -0.235] }); S.add(bar([0.05, 0.17, -0.27], [0.22, 0.23, -0.17], 0.04, 0.03, 7), fur, 'head');
    S.add(bar([0, 0, 0], [0.14, -0.48, 0], 0.21, 0.155, 14), hide, 'armR'); S.add(lathe([[0.02, 0.27], [0.2, 0.22], [0.3, 0.06], [0.31, -0.08], [0.28, -0.1]], 18), iron, 'armR', { p: [0.06, 0.02, 0], r: [0, 0, -0.35] }); S.add(ring(0.3, 0.025, 24), gold, 'armR', { p: [0.035, -0.06, 0], r: [PI / 2, 0.35, 0] }); S.add(horn([[0.12, 0.22, 0], [0.22, 0.42, 0]], [0.06, 0.002], 6, 5), iron, 'armR');
    S.add(bar([0, 0, 0], [0.04, -0.48, -0.1], 0.155, 0.11, 12), hide, 'foreR'); S.add(lathe([[0.12, -0.42], [0.16, -0.38], [0.175, -0.16], [0.16, -0.12]], 16), iron, 'foreR', { p: [0.02, 0, -0.05], r: [0.2, 0, 0.08] }); S.add(ball(0.13, 1, 1, 1.1, 12), hide, 'foreR', { p: [0.04, -0.56, -0.12] });
    S.add(bar([0, 0, 0], [0.04, -0.52, -0.08], 0.25, 0.155, 14), fur, 'thighR'); S.add(bar([0, 0, 0], [0, -0.52, 0.1], 0.145, 0.09, 12), hide, 'shinR'); S.add(lathe([[0.14, -0.13], [0.145, -0.08], [0.1, 0.03]], 14), fur, 'shinR', { p: [0, -0.55, 0.06] });
  });
  // Labrys: el hacha doble del laberinto
  const hp = [0.04, -0.56, -0.12]; S.add(bar([0, 0, 0.55], [0, 0, -1.25], 0.038, 0.038, 9), iron, 'foreR', { p: hp });
  for (const s of [1, -1]) { S.add(prof([[-0.86, 0.05 * s], [-0.72, 0.3 * s], [-0.5, 0.52 * s], [-0.95, 0.62 * s], [-1.4, 0.52 * s], [-1.18, 0.3 * s], [-1.04, 0.05 * s]], 0.07, 0.02), iron, 'foreR', { p: hp }); S.add(prof([[-0.9, 0.26 * s], [-0.95, 0.42 * s], [-1.0, 0.26 * s]], 0.085, 0.006), rune, 'foreR', { p: hp }); }
  S.add(ball(0.075, 1, 1, 1, 10), gold, 'foreR', { p: [hp[0], hp[1], hp[2] + 0.58] });
  return { J, geo: S.build(0.05) };
}
let G = null;
const models = () => (G ||= { goblin: goblinModel(), boss: bossModel(), hound: houndModel(), amphora: amphoraModel(), shade: shadeModel(), gorgon: gorgonModel(), cyclops: cyclopsModel(), lost: lostModel(), ...traps() });

function traps() {
  const stone = mat('#2e2a25', 0, 0.9), hole = mat('#0b0a09', 0, 1), steel = mat('#b9b3a8', 0.9, 0.35), blood = mat('#5c1712', 0.5, 0.45), glow = mat('#ffffff', 0, 0.4, 1.6), iron = mat('#4b4643', 0.9, 0.5), out = {};
  const at = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) at.push([i * 0.68 + (j % 2) * 0.1, j * 0.68]);
  { const S = new Sculpt(); S.add(rbox(3.6, 0.05, 3.6, 0.015), stone, null, { p: [0, 0.012, 0] }); for (const [x, z] of at) S.add(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 10), hole, null, { p: [x, 0.04, z] }); out.plate = S.build(0.1); }
  { const S = new Sculpt(); for (const [x, z, w, d] of [[0, 1.68, 3.44, 0.06], [0, -1.68, 3.44, 0.06], [1.68, 0, 0.06, 3.3], [-1.68, 0, 0.06, 3.3]]) S.add(new THREE.BoxGeometry(w, 0.02, d), glow, null, { p: [x, 0.036, z] }); out.rune = S.build(0.1); }
  { const S = new Sculpt(); at.forEach(([x, z], i) => { const h = 1.05 + (i * 7 % 5) * 0.09; S.add(new THREE.ConeGeometry(0.075, h, 6), steel, null, { p: [x, h / 2, z], flat: true }); S.add(new THREE.ConeGeometry(0.03, h * 0.35, 6), blood, null, { p: [x, h * 0.835, z] }); }); out.spike = S.build(0.08); }
  { const S = new Sculpt(); S.add(new THREE.BoxGeometry(4.4, 0.016, 0.16), hole, null, { p: [0, 0.03, 0] }); for (const z of [-1, 1]) S.add(rbox(4.6, 0.045, 0.12, 0.01), iron, null, { p: [0, 0.018, z * 0.15] }); out.slot = S.build(0.08); }
  { const sh = new THREE.Shape(), n = 20; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, b = (i + 0.85) / n * PI * 2; sh[i ? 'lineTo' : 'moveTo'](cos(a) * 0.7, sin(a) * 0.7); sh.lineTo(cos(b) * 0.86, sin(b) * 0.86); } sh.closePath();
    const S = new Sculpt(); S.add(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }), steel, null, { p: [0, 0, -0.015] }); for (const z of [-1, 1]) { S.add(ring(0.52, 0.014, 40), blood, null, { p: [0, 0, z * 0.03] }); S.add(new THREE.CylinderGeometry(0.17, 0.2, 0.05, 14), iron, null, { p: [0, 0, z * 0.045], r: [PI / 2, 0, 0] }); for (let i = 0; i < 3; i++) S.add(new THREE.CircleGeometry(0.09, 10), hole, null, { p: [cos(i * 2.09) * 0.36, sin(i * 2.09) * 0.36, z * 0.029], r: [0, z < 0 ? PI : 0, 0] }); } out.saw = S.build(0.05); }
  return out;
}

const RAY = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5);
class Beast {
  constructor(type) {
    const M = models()[type]; this.type = type; this.root = new THREE.Group(); this.b = {}; this.big = type === 'boss' || type === 'cyclops'; const [acc, aura, step, cy, cr] = LOOK[type]; this.stepL = step;
    const bones = Object.keys(M.J).map((k) => (this.b[k] = new THREE.Bone())); for (const k in M.J) { const p = PARENT[k], a = M.J[k], o = p ? M.J[p] : [0, 0, 0]; this.b[k].position.set(a[0] - o[0], a[1] - o[1], a[2] - o[2]); if (p) this.b[p].add(this.b[k]); }
    this.u = lookUniforms(); this.u.uFill.value = 2; this.u.uAcc.value.set(acc); this.u.uAuraC.value.set(aura);
    this.mesh = new THREE.SkinnedMesh(M.geo, bodyMaterial(this.u)); this.mesh.add(this.b.hips); this.mesh.bind(new THREE.Skeleton(bones, Object.values(M.J).map((a) => new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2]))), new THREE.Matrix4());
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, cy, 0), cr); this.root.add(this.mesh); this.hipY = M.J.hips[1];
    this.phase = Math.random(); this.t = Math.random() * 9; this.st = 0; this.age = 0; this.n = -1; this.dead = 0; this.sp = 0; this.born = 0; this.k = { lean: 0, run: 0, aim: 0, stun: 0 }; this.root.visible = false;
    if (type === 'cyclops') { // línea de puntería: por ahí va a salir el rayo
      this.ray = new THREE.Mesh(RAY, new THREE.MeshBasicMaterial({ color: '#ff3018', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); this.ray.frustumCulled = false; this.ray.visible = false; this.root.add(this.ray);
    }
  }
  spawn(m) { this.n = m.n; this.dead = 0; this.born = 0; this.x = m.x; this.z = m.z; this.sp = 0; this.yaw = m.yaw; this.root.visible = true; this.b.hips.scale.set(1, 1, 1); this.rayL ??= 10; this.lame = (m.n * 37 + m.id.length * 11 + (+m.id.slice(1) || 0) * 17) % 10 / 5 - 1; this.lift = 0; }
  die() { if (!this.dead) this.dead = 1e-3; }
  pose(dt) {
    const { b, k, u, big } = this, t = (this.t += dt), st = this.st, age = this.age; this.born += dt;
    if (this.type === 'hound') return this.poseHound(dt);
    const run = min(1, this.sp / (big ? 5 : 5.5)); k.run = damp(k.run, run, 12, dt); k.aim = damp(k.aim, st === ST.aim ? 1 : 0, 9, dt); k.stun = damp(k.stun, st === ST.stun ? 1 : 0, 9, dt); k.lean = damp(k.lean, st === ST.charge ? 1 : 0, 12, dt);
    this.phase = (this.phase + dt * this.sp / this.stepL) % 1; const ph = this.phase * PI * 2, R = k.run, br = sin(t * (big ? 1.5 : 2.6)), W = MOBS[this.type].windup;
    const up = st === ST.windup ? sm(age / W) : st === ST.hit ? 1 - sm(age / 0.1) : 0, sw = st === ST.hit ? sm(age / 0.1) * (1 - sm((age - 0.16) / 0.2)) : 0, D = this.dead ? sm(this.dead / 0.6) : 0, set = (n, x, y = 0, z = 0) => b[n]?.rotation.set(x, y, z), kind = this.type, float = kind === 'shade' ? 1 : 0;
    const low = big ? 0.08 * k.aim + 0.34 * k.stun + 0.1 * k.lean : 0.05 + up * 0.06;
    b.hips.position.y = this.hipY - low * (big ? 1 : 1) + abs(sin(ph)) * (big ? 0.07 : 0.06) * R + float * (0.12 + sin(t * 2.1) * 0.08) - D * (this.hipY - (big ? 0.45 : 0.16)); b.hips.position.x = sin(ph) * 0.03 * R;
    set('hips', -(big ? 0.12 : 0.22) * R - k.lean * 0.4 - k.aim * 0.2 - D * 1.2, sin(ph) * 0.12 * R, cos(ph) * 0.05 * R + sin(t * 3) * 0.08 * k.stun);
    set('chest', (big ? -0.12 : -0.3) + br * 0.03 - k.lean * 0.35 - k.aim * 0.3 + up * 0.28 - sw * 0.55 + k.stun * -0.25, -sin(ph) * 0.18 * R + (up - sw) * 0.5, 0);
    const calm = st === ST.idle && big ? 0.3 : 0; set('head', (big ? 0.12 : 0.45) + R * 0.14 + k.lean * 0.05 - k.aim * 0.25 - calm - up * 0.15 + sw * 0.4 - k.stun * 0.3, sin(t * (big ? 0.6 : 1.7)) * 0.25 * (1 - R) + sin(t * 7) * 0.35 * k.stun, sin(t * 5) * 0.2 * k.stun);
    // Brazos: el derecho lleva el arma
    set('armR', sin(ph) * 0.7 * R * (1 - k.lean) + 0.15 + up * 2.5 - sw * 0.2 + sw * 1.1 + k.lean * -0.5, 0, 0.14 + up * 0.25 + k.stun * 0.1); set('foreR', 0.45 + 0.35 * R + up * 0.7 - sw * 0.3 + k.lean * 0.3);
    set('armL', -sin(ph) * 0.7 * R + 0.15 + up * 0.5 - k.lean * 0.6 + k.aim * 0.4, 0, -0.14 - up * 0.3 - k.aim * 0.3); set('foreL', 0.5 + 0.35 * R + k.aim * 0.4);
    for (let i = 0; i < 2; i++) { const s = i ? 'L' : 'R', c = ph + i * PI, paw = big && i === 0 ? k.aim * max(0, sin(t * 9)) : 0; // al apuntar, escarba el suelo
      set('thigh' + s, sin(c) * 0.85 * R + (big ? 0.18 : 0.3) + low * 1.3 + k.lean * 0.4 + paw * 0.6 + D * 0.9, 0, (i ? -1 : 1) * (0.06 + 0.1 * k.stun)); set('shin' + s, -(0.3 + max(0, cos(c)) * 1.1 * R + low * 2.4 + paw * 0.9 + D * 1.1)); }
    if (kind === 'shade') { set('armR', 1.1 + up * 1.2 - sw * 1.4 + br * 0.1, 0, 0.25); set('armL', 1.1 + up * 1.2 - sw * 1.4 - br * 0.1, 0, -0.25); set('foreR', 0.5); set('foreL', 0.5); set('head', 0.1 + sw * 0.4, sin(t * 0.9) * 0.2, sin(t * 1.3) * 0.12); }
    if (kind === 'gorgon') { b.hips.rotation.set(-0.05 * R - k.aim * 0.15 - D * 1.2, sin(t * 2.4) * 0.14, sin(t * 3.1) * 0.06); set('chest', br * 0.04 + k.aim * 0.35, sin(t * 2.4 + 1) * -0.16, 0); set('head', k.aim * -0.3 + sw * 0.5, 0, sin(t * 2) * 0.08); if (k.aim > 0.02) { set('armR', 0.2, 0, 0.3 + k.aim * 1.1); set('armL', 0.2, 0, -0.3 - k.aim * 1.1); } }
    if (kind === 'lost') { // un cuerpo que ya no recuerda correr: arrastra un pie, brazos por delante
      const lag = sin(ph) > 0 ? 1 : 0.55, w = this.lame, reach = 0.5 + 0.7 * R; set('hips', -0.16 * R - D * 1.35, sin(ph) * 0.16 * R, w * 0.08 + cos(ph) * 0.1 * R); set('chest', -0.22 + br * 0.05 + up * 0.35 - sw * 0.7, -sin(ph) * 0.2 * R + (up - sw) * 0.45, -w * 0.12); set('head', 0.2 + sw * 0.4, sin(t * 0.9 + w * 5) * 0.2, w * 0.3 + sin(t * 1.3) * 0.12);
      set('armR', reach + sin(ph) * 0.25 * R + up * 1.7 - sw * 0.9, 0, 0.12 + up * 0.3); set('armL', reach * (w > 0 ? 0.5 : 1) - sin(ph) * 0.25 * R + up * 1.1 - sw * 0.6, 0, -0.16); set('foreR', 0.35 + up * 0.5); set('foreL', 0.55); set(w > 0 ? 'thighL' : 'thighR', sin(ph + (w > 0 ? PI : 0)) * 0.55 * R * lag + 0.12 + D * 0.9, 0, 0);
    }
    if (st === ST.pry) { const q = sin(t * 9 + this.phase * 6); set('armR', 1.75 + q * 0.45, 0, 0.15); set('armL', 1.75 - q * 0.45, 0, -0.15); set('foreR', 0.35 - q * 0.3); set('foreL', 0.35 + q * 0.3); set('chest', -0.25 + 0.08 * q); }
    if (st === ST.climb) { const c = sm(age / VIGIL.climb), a = sin(c * PI); set('hips', -0.95 * a, 0, 0.1 * a); set('armR', 1.5 * a + 0.3); set('armL', 1.5 * a + 0.3); set('thighR', 1.5 * a); set('shinR', -1.4 * a); }
    if (kind === 'amphora') { b.hips.rotation.z = sin(ph) * 0.16 * R + sin(t * 46) * 0.1 * up; b.hips.rotation.x = -0.1 * R; const f = 1 + up * 0.22; b.hips.scale.set(f, f, f); }
    if (this.ray) { this.ray.visible = k.aim > 0.05 && !this.dead; if (this.ray.visible) { const w = 0.02 + 0.05 * sm(age / 1.2) * (0.7 + 0.3 * sin(t * 50)); this.ray.position.set(0, MOBS.cyclops.beam.height + 0.25, -0.75); this.ray.rotation.x = -0.25 / max(4, this.rayL); this.ray.scale.set(w, w, this.rayL); this.ray.material.opacity = k.aim * 0.8; } }
    this.look(dt, up, sin(t * 22));
  }
  /** Galope: patas en diagonal, lomo que se arquea y tres cabezas a su aire. */
  poseHound(dt) {
    const { b, k } = this, t = this.t, st = this.st, R = k.run = damp(k.run, min(1, this.sp / 7), 12, dt), ph = (this.phase = (this.phase + dt * this.sp / this.stepL) % 1) * PI * 2, D = this.dead ? sm(this.dead / 0.6) : 0;
    k.aim = damp(k.aim, st === ST.aim ? 1 : 0, 12, dt); k.lean = damp(k.lean, st === ST.charge ? 1 : 0, 16, dt); k.stun = damp(k.stun, st === ST.stun ? 1 : 0, 9, dt); const J = k.lean, G = R * (1 - J), bite = st === ST.windup ? -sm(this.age / 0.3) : st === ST.hit ? 1 - sm(this.age / 0.25) : 0;
    const set = (n, x, y = 0, z = 0) => b[n].rotation.set(x, y, z);
    b.hips.position.y = this.hipY + sin(ph) * 0.07 * G - k.aim * 0.16 + J * 0.35 - D * 0.5; set('hips', -sin(ph) * 0.13 * G - k.aim * 0.12 + J * 0.1, 0, D * 1.4 + sin(t * 9) * 0.06 * k.stun); set('chest', sin(ph) * 0.2 * G + k.aim * 0.08);
    for (const [n, o] of [['head', 0], ['headR', 1.7], ['headL', 3.4]]) set(n, sin(t * 2.3 + o) * 0.1 + bite * -0.5 + k.aim * 0.25 + sin(t * 30 + o) * 0.05 * k.aim, (n === 'headR' ? -0.3 : n === 'headL' ? 0.3 : 0) + sin(t * 1.7 + o) * 0.16, sin(t * 6 + o) * 0.25 * k.stun);
    for (const [s, o] of [['R', 0], ['L', 0.7]]) { const f = ph + o, h = ph + PI + o; set('arm' + s, sin(f) * 0.95 * G + J * 1.25 + k.aim * 0.5); set('fore' + s, -max(0, cos(f)) * 1.1 * G - k.aim * 0.9 - J * 0.2); set('thigh' + s, sin(h) * 0.95 * G - J * 1.1 + k.aim * 0.35); set('shin' + s, max(0, cos(h)) * 0.9 * G - k.aim * 0.6 + J * 0.3); }
    this.look(dt, st === ST.windup ? 1 : 0, sin(t * 22));
  }
  look(dt, up, blink) {
    const { u, k, t, st } = this; const kind = this.type;
    u.uTime.value = t; u.uFlash.value = damp(u.uFlash.value, 0, 14, dt); u.uRim.value = 0.75; u.uGlow.value = 1 + k.aim * (1.2 + blink) * (kind === 'gorgon' ? 2.5 : 1) + k.lean + (kind === 'amphora' ? up * (3 + blink * 2) : 0); u.uAura.value = damp(u.uAura.value, st === ST.aim || st === ST.charge ? 0.85 : st === ST.windup ? (kind === 'amphora' ? 1 : 0.45) : kind === 'shade' ? 0.5 + 0.2 * sin(t * 3) : 0, 12, dt);
    u.uDis.value = this.dead ? sm((this.dead - 0.35) / 0.8) : this.born < 0.5 ? 1 - this.born / 0.5 : kind === 'shade' ? 0.2 + 0.1 * sin(t * 2.2) : 0;
  }
}

export class Monsters {
  constructor(scene) {
    models(); this.group = new THREE.Group(); this.group.name = 'mobs'; scene.add(this.group); this.map = new Map(); this.pool = Object.fromEntries(Object.keys(LOOK).map((k) => [k, []])); this.traps = null; this.u = lookUniforms(); this.u.uFill.value = 1.5; this.mat = bodyMaterial(this.u);
  }
  setWorld(world) {
    this.clear(); const H = world.maze.hazards || []; if (!H.length) return;
    const sp = H.filter((h) => h.kind === 'spikes'), sw = H.filter((h) => h.kind === 'saw'), T = this.traps = { sp, sw, saws: [], meshes: [] };
    const mk = (g, n) => { const m = new THREE.InstancedMesh(g, this.mat, max(1, n)); m.count = n; m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); T.meshes.push(m); return m; };
    T.plate = mk(G.plate, sp.length); T.rune = mk(G.rune, sp.length); T.spike = mk(G.spike, sp.length); T.slot = mk(G.slot, sw.length); T.saw = mk(G.saw, sw.length); _s.set(1, 1, 1);
    sp.forEach((h, i) => { _m.makeTranslation(h.x, 0, h.z); T.plate.setMatrixAt(i, _m); T.rune.setMatrixAt(i, _m); T.rune.setColorAt(i, _c.set('#3a2208')); }); sw.forEach((h, i) => T.slot.setMatrixAt(i, _m.compose(_p.set(h.x, 0, h.z), _q.setFromEuler(_e.set(0, h.axis === 'x' ? 0 : PI / 2, 0)), _s)));
  }
  clear() { for (const [id, a] of this.map) this.drop(id, a); if (this.traps) for (const m of this.traps.meshes) { m.removeFromParent(); m.dispose(); } this.traps = null; }
  drop(id, a) { a.root.visible = false; this.map.delete(id); this.pool[a.type].push(a); }
  get(m) { let a = this.map.get(m.id); if (a && a.type !== m.k && m.on) { this.drop(m.id, a); a = null; } if (!a) { a = this.pool[m.k].pop() || new Beast(m.k); a.n = -1; this.group.add(a.root); this.map.set(m.id, a); } return a; }

  event(e) {
    const a = this.map.get(e.id); if (!a) return;
    if (e.t === 'mobHit' && e.by !== undefined) a.u.uFlash.value = 0.7;
    if (e.t === 'mobDie') { a.x = e.x; a.z = e.z; a.die(); }
  }
  update(V) {
    const dt = min(V.dt, 0.05), { S, cam } = V;
    for (const m of S.mobs || []) {
      if (!m.on && !this.map.has(m.id)) continue; const a = this.get(m);
      if (m.on && a.n !== m.n) a.spawn(m); // otra vida de la misma ranura
      if (a.dead) { a.dead += dt; if (a.dead > 1.25) { this.drop(m.id, a); continue; } } else if (!m.on) { a.gone = (a.gone || 0) + dt; if (a.gone > 0.4) { a.gone = 0; this.drop(m.id, a); } continue; }
      else { a.gone = 0; const v = hypot(m.x - a.x, m.z - a.z) / max(dt, 1e-3); a.sp = damp(a.sp, min(18, v), 10, dt); a.x = m.x; a.z = m.z; let d = m.yaw - a.yaw; d -= Math.round(d / (2 * PI)) * 2 * PI; a.yaw += d * (1 - Math.exp(-14 * dt)); if (m.st !== a.st) { a.st = m.st; a.age = 0; } else a.age += dt; }
      a.root.visible = hypot(a.x - cam.x, a.z - cam.z) > (a.big ? 1.15 : 0.5); // nunca se ve por dentro
      const rs = m.on && !a.dead && m.st >= ST.out; a.lift = rs && m.st === ST.climb ? sin(min(1, a.age / VIGIL.climb) * PI) * 0.95 : rs && m.st === ST.rise ? -(1 - sm(a.age / VIGIL.rise)) * MOBS[a.type].h : damp(a.lift || 0, 0, 14, dt); // trepar y brotar del suelo
      a.root.position.set(a.x, a.lift, a.z); a.root.rotation.y = a.yaw; if (hypot(a.x - cam.x, a.z - cam.z) < 70) { if (a.ray && m.st === ST.aim) a.rayL = V.world.raycast({ x: a.x, y: MOBS.cyclops.beam.height, z: a.z }, { x: -sin(a.yaw), y: 0, z: -cos(a.yaw) }, 40).t; a.pose(dt); }
    }
    const T = this.traps; if (!T) return; const t = S.clock ?? V.time;
    T.sp.forEach((h, i) => { const s = hazardAt(h, t); _m.makeTranslation(h.x, (s.k - 1) * 1.5, h.z); T.spike.setMatrixAt(i, _m); const p = s.warn ? 0.5 + 0.5 * sin(t * 38) : 0; T.rune.setColorAt(i, _c.set(s.on ? '#ff2a10' : s.warn ? '#ff8a1c' : '#4a2c0c').multiplyScalar(s.warn ? 1 + p * 2 : s.on ? 1.6 : 1)); });
    T.sw.forEach((h, i) => { const s = hazardAt(h, t); T.saw.setMatrixAt(i, _m.compose(_p.set(s.x, 0.05, s.z), _q.setFromEuler(_e.set(0, h.axis === 'x' ? 0 : PI / 2, -t * 16, 'YXZ')), _s.set(1, 1, 1))); });
    T.spike.instanceMatrix.needsUpdate = T.saw.instanceMatrix.needsUpdate = T.rune.instanceColor.needsUpdate = true;
  }
}
