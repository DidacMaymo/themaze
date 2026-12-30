// Escena de La Vigilia: sellos, grietas con tablas, armas de muro, altares, forja, Llama, urna y dones.
import * as THREE from 'three';
import { Sculpt, mat, ball, bar, horn, ring, rbox, prof, lathe, rock, bodyMaterial, lookUniforms } from './sculpt.js';
import { buildWeapon } from './weapons.js';
import { icon } from '../ui/icons.js';
import { VIGIL, PERKS, BOONS, WEAPONS } from '../core/config.js';

const { sin, cos, PI, min, max, hypot, random } = Math;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), sm = (v) => { const t = max(0, min(1, v)); return t * t * (3 - 2 * t); };
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
const P = VIGIL.planks, SPIN = Object.keys(VIGIL.urn.weights);

// ---------- modelos (una vez) ----------
let G = null;
function models() {
  if (G) return G; G = {};
  const st = mat('#8f7148', 0, 0.9), st2 = mat('#634c30', 0, 0.94), gold = mat('#c4954a', 0.95, 0.34), bronze = mat('#7a5a32', 0.9, 0.46), dark = mat('#221d18', 0.4, 0.8), iron = mat('#4b4643', 0.9, 0.5), wood = mat('#6b4a2c', 0, 0.86), wood2 = mat('#4d331e', 0, 0.9), glow = mat('#ffc45a', 0, 0.4, 2.4), hot = mat('#ff7a24', 0, 0.4, 3);
  { // marco de la grieta: jambas partidas, antepecho y dintel. +z mira al santuario
    const S = new Sculpt(); S.add(rock(2.5, 0.8, 0.6, 3, 0.03, 2, 8), st, null, { p: [0, 0.41, 0], flat: true }); S.add(rbox(2.75, 0.1, 0.74, 0.03), st2, null, { p: [0, 0.83, 0] });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) S.add(rock(0.36 + (i * 7 % 3) * 0.06, 0.8, 0.62, i * 3 + s, 0.03, 2, 8), i % 2 ? st : st2, null, { p: [s * 1.34, 0.42 + i * 0.8, 0], flat: true });
    S.add(rock(3.1, 1.42, 0.58, 9, 0.03, 2, 8), st, null, { p: [0, 3.86, 0], flat: true }); S.add(rbox(3, 0.14, 0.7, 0.03), st2, null, { p: [0, 3.18, 0] }); for (const z of [-1, 1]) S.add(ring(0.2, 0.025, 22), gold, null, { p: [0, 3.8, z * 0.31] });
    G.frame = S.build(0.09);
  }
  { const S = new Sculpt(); S.add(rbox(2.86, 0.27, 0.075, 0.018), wood); S.add(rbox(2.7, 0.03, 0.08, 0.008), wood2, null, { p: [0, 0.05, 0] }); for (const s of [-1, 1]) for (const y of [-0.06, 0.06]) S.add(ball(0.024, 1, 1, 0.6, 8), iron, null, { p: [s * 1.28, y, 0.045] }); G.plank = S.build(0.04); }
  { // sello: reja de bronce con el rombo del laberinto
    const S = new Sculpt(); S.add(rbox(4.46, 4.3, 0.16, 0.02), dark, null, { p: [0, 2.15, 0] });
    for (let i = -4; i <= 4; i++) S.add(rbox(0.11, 4.36, 0.34, 0.03), bronze, null, { p: [i * 0.53, 2.18, 0] }); for (const y of [0.16, 1.3, 3.1, 4.28]) S.add(rbox(4.5, 0.16, 0.4, 0.03), bronze, null, { p: [0, y, 0] });
    for (const z of [-1, 1]) { S.add(new THREE.CylinderGeometry(0.86, 0.86, 0.1, 40), dark, null, { p: [0, 2.2, z * 0.2], r: [PI / 2, 0, 0] }); S.add(ring(0.86, 0.07, 44), gold, null, { p: [0, 2.2, z * 0.24] }); S.add(prof([[-0.62, 0], [0, -0.62], [0.62, 0], [0, 0.62]], 0.05, 0.01, { holes: [[[-0.5, 0], [0, 0.5], [0.5, 0], [0, -0.5]]] }), glow, null, { p: [0, 2.2, z * 0.26], r: [0, PI / 2, 0] }); }
    G.seal = S.build(0.1);
  }
  { const S = new Sculpt(); S.add(rbox(2.3, 1.05, 0.08, 0.02), dark, null, { p: [0, 1.6, -0.16] }); for (const y of [1.09, 2.11]) S.add(rbox(2.36, 0.05, 0.12, 0.015), gold, null, { p: [0, y, -0.15] }); for (const x of [-1.16, 1.16]) S.add(rbox(0.05, 1.05, 0.12, 0.015), gold, null, { p: [x, 1.6, -0.15] }); for (const x of [-0.5, 0.45]) S.add(horn([[x, 1.5, -0.12], [x, 1.47, 0.03], [x, 1.55, 0.06]], [0.022, 0.018, 0.012], 6, 6), iron); G.rack = S.build(0.05); }
  { // altar: estela y pebetero
    const S = new Sculpt(); S.add(rbox(1.7, 3.05, 0.2, 0.04), st, null, { p: [0, 1.52, -0.12] }); S.add(prof([[-0.14, 3.02], [0.14, 3.02], [0.14, 3.2], [-0.14, 3.2]], 1.9, 0.02), st2, null, { p: [0, 0, -0.12] }); S.add(ring(0.56, 0.035, 36), gold, null, { p: [0, 2.05, 0] });
    S.add(lathe([[0.4, 0], [0.42, 0.1], [0.24, 0.2], [0.17, 0.5], [0.22, 0.72], [0.44, 0.86], [0.46, 0.94], [0.36, 0.95], [0.1, 0.86]], 26), st2, null, { p: [0, 0, 0.42] }); S.add(ring(0.45, 0.03, 30), gold, null, { p: [0, 0.92, 0.42], r: [PI / 2, 0, 0] }); G.altar = S.build(0.07);
  }
  { // forja de Hefesto: yunque y horno
    const S = new Sculpt(); S.add(rock(2.5, 2.5, 0.5, 4, 0.03, 2, 8), st2, null, { p: [0, 1.25, -0.05], flat: true }); S.add(rock(1.6, 1.1, 0.42, 6, 0.03, 2, 8), st, null, { p: [0, 3, -0.08], flat: true }); S.add(rock(0.72, 0.6, 0.6, 8, 0.03, 2, 8), st, null, { p: [0, 0.3, 0.85], flat: true });
    S.add(prof([[-0.2, 0.6], [0.2, 0.6], [0.14, 0.72], [0.3, 0.86], [0.3, 0.96], [-0.3, 0.96], [-0.3, 0.86], [-0.14, 0.72]], 0.8, 0.02), iron, null, { p: [0, 0, 0.85] }); S.add(horn([[0.36, 0.9, 0.85], [0.6, 0.92, 0.85], [0.78, 0.94, 0.85]], [0.12, 0.08, 0.01], 10, 8), iron);
    S.add(bar([-0.32, 1.03, 0.8], [0.2, 1.05, 1.0], 0.022), wood); S.add(rbox(0.16, 0.14, 0.28, 0.02), gold, null, { p: [-0.32, 1.05, 0.8], r: [0, 0.36, 0] }); for (const s of [-1, 1]) S.add(ring(0.3, 0.04, 26), bronze, null, { p: [s * 0.95, 2.0, 0.22] }); G.forge = S.build(0.08);
    const F = new Sculpt(); F.add(rbox(1.15, 0.72, 0.1, 0.05), hot, null, { p: [0, 1.62, 0.19] }); for (let i = 0; i < 7; i++) F.add(rock(0.2, 0.16, 0.16, i, 0.04, 1, 4), hot, null, { p: [-0.45 + i * 0.15, 1.3, 0.24], flat: true }); G.coals = F.build(0.06);
    const B = new Sculpt(); for (let i = 0; i < 4; i++) B.add(rbox(0.05, 0.8, 0.08, 0.02), iron, null, { p: [-0.42 + i * 0.28, 1.62, 0.28] }); G.grate = B.build(0.05);
  }
  { // brasero mayor
    const S = new Sculpt(); S.add(rock(2.1, 0.34, 1.7, 2, 0.03, 2, 8), st2, null, { p: [0, 0.17, 0.5], flat: true }); S.add(lathe([[0.2, 0.3], [0.17, 0.75], [0.3, 0.95], [0.85, 1.2], [0.92, 1.36], [0.8, 1.37], [0.3, 1.12], [0, 1.1]], 34), bronze, null, { p: [0, 0, 0.5] }); S.add(ring(0.9, 0.05, 40), gold, null, { p: [0, 1.34, 0.5], r: [PI / 2, 0, 0] });
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; S.add(horn([[sin(a) * 0.62, 0.34, 0.5 + cos(a) * 0.62], [sin(a) * 0.5, 0.8, 0.5 + cos(a) * 0.5], [sin(a) * 0.95, 1.5, 0.5 + cos(a) * 0.95]], [0.07, 0.055, 0.02], 8, 12), gold); } G.brazier = S.build(0.07);
  }
  { const S = new Sculpt(); S.add(rock(1.15, 0.3, 1.15, 5, 0.03, 2, 8), st2, null, { p: [0, 0.15, 0], flat: true }); S.add(rock(0.86, 0.62, 0.86, 7, 0.03, 2, 8), st, null, { p: [0, 0.6, 0], flat: true }); S.add(rbox(1, 0.1, 1, 0.03), st2, null, { p: [0, 0.94, 0] }); G.plinth = S.build(0.07); }
  { const S = new Sculpt(), clay = mat('#8a3f22', 0, 0.6), ink = mat('#1a120e', 0, 0.55), rune = mat('#7dffcf', 0, 0.4, 2.2);
    S.add(lathe([[0.13, 0], [0.16, 0.05], [0.12, 0.1], [0.33, 0.42], [0.37, 0.62], [0.27, 0.82], [0.15, 0.92], [0.15, 1.06], [0.23, 1.12], [0.2, 1.14], [0.12, 1.06]], 34), clay); for (const [y, r] of [[0.42, 0.335], [0.74, 0.325]]) S.add(ring(r, 0.03, 34), ink, null, { p: [0, y, 0], r: [PI / 2, 0, 0] });
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; S.add(rbox(0.09, 0.14, 0.02, 0.004), rune, null, { p: [sin(a) * 0.368, 0.58, cos(a) * 0.368], r: [0, a, PI / 4] }); } S.pair(() => S.add(horn([[0.15, 1.04, 0], [0.36, 1.06, 0], [0.4, 0.88, 0], [0.3, 0.78, 0]], [0.028, 0.03, 0.03, 0.026], 8, 12), ink)); G.urn = S.build(0.04); }
  { const S = new Sculpt(); S.add(ring(0.5, 0.022, 44), mat('#ffffff', 0, 0.4, 2.4, 1)); S.add(ring(0.6, 0.01, 44), mat('#ffffff', 0, 0.4, 1.6, 1), null, { r: [0.5, 0.4, 0] }); G.halo = S.build(0.05); }
  return G;
}

// ---------- rótulos ----------
const FONT = '"Big Shoulders Display", Impact, sans-serif';
/** Plano con icono y dos líneas; se vuelve a pintar al llegar la letra y el icono. */
function label({ ic, title = '', sub = '', color = '#e2b04a', w = 1.7 }) {
  const cv = document.createElement('canvas'), only = !title; cv.width = only ? 192 : 512; cv.height = only ? 192 : 160; const g = cv.getContext('2d'), tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  let img = null;
  const draw = () => {
    g.clearRect(0, 0, cv.width, cv.height); if (img) g.drawImage(img, only ? 12 : 172, only ? 12 : 0, 168, 168);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,6,5,.9)'; g.lineWidth = 10;
    if (title) { g.font = `900 66px ${FONT}`; g.strokeText(title, 256, 48, 490); g.fillStyle = '#f1e8d2'; g.fillText(title, 256, 48, 490); }
    if (sub) { g.font = `900 74px ${FONT}`; g.strokeText(sub, 256, 116, 490); g.fillStyle = color; g.fillText(sub, 256, 116, 490); }
    tx.needsUpdate = true;
  };
  draw(); document.fonts?.load(`900 66px "Big Shoulders Display"`).then(draw, () => {});
  if (ic) { const im = new Image(); im.onload = () => { img = im; draw(); }; im.src = 'data:image/svg+xml,' + encodeURIComponent(icon(ic).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="168" height="168" ').replaceAll('currentColor', color)); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * cv.height / cv.width), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false })); m.renderOrder = 12; return m;
}

export class VigilScene {
  constructor(scene, fx, env) {
    this.fx = fx; this.env = env; this.group = new THREE.Group(); this.group.name = 'vigil'; scene.add(this.group); this.world = null; this.t = 0;
    const look = (o) => { const u = lookUniforms(); u.uFill.value = 1.5; u.uRim.value = 0; Object.assign(u, o); return u; };
    this.uS = look(); this.uF = look(); this.uW = look(); this.uW.uAcc.value.set('#ffb12e'); this.uU = look(); // piedra, lo que alimenta la Llama, armas y urna
    [this.mS, this.mF, this.mW, this.mU] = [this.uS, this.uF, this.uW, this.uU].map((u) => bodyMaterial(u));
  }
  setWorld(world) {
    this.clear(); if (world?.maze.game !== 'vigil') return;
    models(); this.world = world; const Z = world.maze, add = (geo, m, x, z, ry, parent = this.group) => { const o = new THREE.Mesh(geo, m); o.position.set(x, 0, z); o.rotation.y = ry; o.receiveShadow = true; parent.add(o); return o; };
    const tag = (par, o, y, z, ry = 0) => { const l = label(o); l.position.set(0, y, z); l.rotation.y = ry; par.add(l); return l; };
    this.seals = Z.doors.map((d) => { const o = add(G.seal, this.mS, d.x, d.z, d.axis === 'x' ? 0 : PI / 2); for (const s of [0, 1]) tag(o, { title: 'Sello', sub: String(d.price) }, 1.02, s ? -0.27 : 0.27, s * PI); return { o, k: 0 }; });
    for (const c of Z.cracks) add(G.frame, this.mS, c.x, c.z, Math.atan2(c.nx, c.nz));
    this.planks = new THREE.InstancedMesh(G.plank, this.mS, Z.cracks.length * P); this.planks.frustumCulled = false; this.planks.receiveShadow = true; this.group.add(this.planks);
    this.pk = new Float32Array(Z.cracks.length * P).fill(1); this.pn = Z.cracks.map(() => P); this.moving = true;
    this.fires = [];
    for (const s of Z.stations) {
      const ry = Math.atan2(s.nx, s.nz), root = add(s.kind === 'wall' ? G.rack : s.kind === 'altar' ? G.altar : s.kind === 'forge' ? G.forge : G.brazier, this.mS, s.x, s.z, ry);
      if (s.kind === 'wall') { const w = buildWeapon(s.item), k = s.item === 'needle' ? 1.65 : 1.9, o = add(w.geo, this.mW, 0, 0, -PI / 2, root); o.scale.setScalar(k); o.position.set(s.item === 'needle' ? -0.38 : -0.24, 1.55, -0.02); tag(root, { title: WEAPONS[s.item].name, sub: String(VIGIL.walls[s.item]), w: 1.5 }, 0.72, -0.05); }
      if (s.kind === 'altar') {
        const K = PERKS[s.item];
        tag(root, { ic: K.icon, color: K.color, w: 0.78 }, 2.05, 0.02); tag(root, { title: K.name, sub: String(K.price), color: K.color, w: 1.55 }, 2.78, 0.02); this.fires.push({ item: s.item, x: s.x + s.nx * 0.42, y: 1.26, z: s.z + s.nz * 0.42, s: 0.85, c: new THREE.Color(K.color) });
      }
      if (s.kind === 'forge') { add(G.coals, this.mF, 0, 0, 0, root); add(G.grate, this.mS, 0, 0, 0, root); tag(root, { title: 'Forja', sub: String(VIGIL.forge.price), w: 1.6 }, 2.95, 0.2); }
      if (s.kind === 'flame') { this.fireAt = { x: s.x + s.nx * 0.5, z: s.z + s.nz * 0.5 }; for (const [dx, k] of [[0, 1.5], [0.36, 0.95], [-0.38, 0.85]]) this.fires.push({ x: this.fireAt.x + s.nz * dx, y: 1.15 + k * 0.4, z: this.fireAt.z - s.nx * dx, s: k, c: new THREE.Color('#ff9a2e').multiplyScalar(0.5) }); }
    }
    { // las mismas llamas que arden en el resto del laberinto
      const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); this.fP = new THREE.InstancedBufferAttribute(new Float32Array(this.fires.length * 4), 4); g.setAttribute('iP', this.fP);
      g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(this.fires.flatMap((f) => [f.c.r, f.c.g, f.c.b])), 3)); g.instanceCount = this.fires.length; this.flames = new THREE.Mesh(g, this.env().mat.flame); this.flames.frustumCulled = false; this.flames.renderOrder = 55; this.group.add(this.flames);
    }
    for (const u of Z.plinths) add(G.plinth, this.mS, u.x, u.z, Math.atan2(u.nx, u.nz));
    this.urn = add(G.urn, this.mU, 0, 0, 0); this.urn.position.y = 0.98; this.urnAt = -1;
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.16, 11, 20, 1, true).translate(0, 5.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 u; varying float f; void main(){ u = uv; vec4 m = modelViewMatrix * vec4(position, 1.); f = abs(normalize(normalMatrix * normal).z); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec2 u; varying float f; uniform float k; void main(){ gl_FragColor = vec4(vec3(.25,1.,.72) * f * f * pow(1. - u.y, 1.8) * .3 * k, 1.); }' }));
    this.group.add(this.beam);
    this.show = SPIN.map((id) => { const o = add(buildWeapon(id).geo, this.mW, 0, 0, 0); o.scale.setScalar(1.35); o.visible = false; return o; });
    this.drops = new Map(); this.glow = 0;
  }
  clear() {
    this.group.traverse((o) => { if (o.material?.map) { o.material.map.dispose(); o.material.dispose(); o.geometry.dispose(); } }); this.planks?.dispose(); if (this.beam) { this.beam.geometry.dispose(); this.beam.material.dispose(); } this.flames?.geometry.dispose(); if (this.drops) for (const d of this.drops.values()) d.mat.dispose();
    this.group.clear(); this.world = null; this.planks = this.beam = this.flames = null; this.fires = []; this.drops = null;
  }

  event(e) {
    if (!this.world) return; const { fx } = this;
    if (e.t === 'plank') { fx.debris(e.x, 1.5, e.z, e.fix ? 4 : 12, !e.fix); }
    else if (e.t === 'open') { fx.gate(e.x, e.z); }
    else if (e.t === 'flame') { this.flare = 1; const f = this.fireAt; fx.bloomAt(f.x, 1.6, f.z, '#ffb12e', 9); }
    else if (e.t === 'urn' && e.act === 'move') fx.bloomAt(this.urn.position.x, 1.5, this.urn.position.z, '#7dffcf', 3);
    else if (e.t === 'drop') fx.bloomAt(e.x, 0.8, e.z, BOONS[e.k].color, 2.4);
  }

  update(V) {
    const { S } = V, D = S.vigil; if (!this.world || !D) return;
    const dt = min(V.dt, 0.05), t = (this.t += dt), Z = this.world.maze, { fx } = this; for (const u of [this.uS, this.uF, this.uW, this.uU]) u.uTime.value = t;
    // Sellos: se hunden al romperse
    this.seals.forEach((s, i) => { if (D.doors[i] ? s.k < 1 : s.k > 0) { s.k = D.doors[i] ? min(1, s.k + dt / 1.1) : 0; s.o.position.y = -4.6 * s.k * s.k; s.o.position.x = Z.doors[i].x + (s.k < 1 ? sin(t * 70) * 0.015 : 0); s.o.visible = s.k < 1; } });
    // Tablas: entran de golpe y salen astilladas
    let dirty = this.moving; this.moving = false;
    for (const c of Z.cracks) for (let j = 0; j < P; j++) {
      const i = c.i * P + j, goal = j < D.cracks[c.i] ? 1 : 0, k = this.pk[i]; if (k === goal && !dirty) continue;
      const n = this.pk[i] = goal ? min(1, k + dt * 6) : max(0, k - dt * 7); dirty = true; if (n !== goal) this.moving = true;
      const off = 0.36 + (1 - n) * 0.8, h = (i * 37 % 11) / 11 - 0.5; _p.set(c.x + c.nx * off, 1.12 + j * 0.42 + (1 - n) * 0.3, c.z + c.nz * off); _q.setFromEuler(_e.set(0, Math.atan2(c.nx, c.nz), h * 0.32 + (1 - n) * 0.7, 'YXZ')); this.planks.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(max(0.0001, sm(n)))));
    }
    if (dirty) this.planks.instanceMatrix.needsUpdate = true;
    // La Llama y lo que alimenta
    this.glow = damp(this.glow, D.flame ? 1 : 0, 2.5, dt); this.flare = max(0, (this.flare || 0) - dt * 0.8); const fl = 0.9 + 0.1 * sin(t * 13) + 0.06 * sin(t * 31); this.uF.uGlow.value = 0.05 + this.glow * 0.95 * fl + this.flare;
    if (this.fireAt) { if (this.glow > 0.5 && random() < dt * 16) fx.p(0, this.fireAt.x + (random() - 0.5) * 0.7, 1.6, this.fireAt.z + (random() - 0.5) * 0.7, 0, 1.2 + random(), 0, 1.4, 0.07, 0.01, _c.set('#ffb12e'), 1, 0, 0.4); }
    this.flames.material = this.env().mat.flame; this.fires.forEach((q, i) => { const own = q.item && V.me?.perks?.includes(q.item); this.fP.setXYZW(i, q.x, q.y, q.z, this.glow < 0.02 ? 0 : q.s * this.glow * (own ? 0.5 : 1) * (1 + this.flare * 0.5)); }); this.fP.needsUpdate = true;
    // Urna: tiembla mientras elige y ofrece el arma en alto
    const at = Z.plinths[D.urn.at], U = this.urn, st = D.urn.st; U.position.set(at.x, 0.98 + (st === 1 ? Math.abs(sin(t * 17)) * 0.05 : 0), at.z); U.rotation.set(0, t * 0.25, st === 1 ? sin(t * 34) * 0.06 : 0); this.uU.uGlow.value = st ? 2.4 : 0.9 + 0.35 * sin(t * 2.2); this.beam.position.set(at.x, 2.05, at.z); this.beam.material.uniforms.k.value = st ? 0.5 : 0.9 + 0.15 * sin(t * 1.7);
    const pick = st === 1 ? Math.floor(t * (3 + D.urn.t * 3.2)) % SPIN.length : st === 2 ? SPIN.indexOf(D.urn.item) : -1, y = st === 1 ? 2.2 + 0.18 * (1 - D.urn.t / VIGIL.urn.spin) : 2.38 - 0.22 * (1 - min(1, D.urn.t / VIGIL.urn.keep));
    this.show.forEach((o, i) => { o.visible = i === pick; if (i === pick) { o.position.set(at.x, y, at.z); o.rotation.y = t * 1.6; } });
    // Dones en el suelo
    for (const d of D.drops) {
      let o = this.drops.get(d.id); if (!o) { const u = lookUniforms(); u.uAcc.value.set(BOONS[d.k].color); o = { g: new THREE.Group(), mat: bodyMaterial(u), i: null }; o.h = new THREE.Mesh(G.halo, o.mat); o.i = label({ ic: BOONS[d.k].icon, color: BOONS[d.k].color, w: 0.72 }); o.g.add(o.h, o.i); this.group.add(o.g); this.drops.set(d.id, o); }
      o.seen = true; o.g.position.set(d.x, 1.15 + sin(t * 2.4) * 0.1, d.z); o.h.rotation.set(sin(t) * 0.3, t * 1.8, 0); o.i.rotation.y = V.cam.yaw; o.g.visible = d.t > 6 || sin(t * 14) > -0.2; if (random() < dt * 10) fx.p(0, d.x + (random() - 0.5) * 0.6, 0.2, d.z + (random() - 0.5) * 0.6, 0, 1, 0, 0.9, 0.08, 0.02, _c.set(BOONS[d.k].color), 1);
    }
    for (const [id, o] of this.drops) { if (o.seen) { o.seen = false; continue; } o.g.removeFromParent(); o.mat.dispose(); o.i.material.map.dispose(); o.i.material.dispose(); o.i.geometry.dispose(); this.drops.delete(id); }
  }
}
