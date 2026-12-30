// Arma y brazos en primera persona. Se cuelga de la cámara; la profundidad va comprimida en el sombreador
// (nunca atraviesa muros), así que puede pintarse en la misma pasada que el mundo o en una aparte.
import * as THREE from 'three';
import { Sculpt, mat, lathe, ball, ring, bodyMaterial, veilMaterial, lookUniforms } from './sculpt.js';
import { addHand, addSleeve, HANDS } from './characters.js';
import { buildWeapon } from './weapons.js';
import { WEAPONS, CHARS } from '../core/config.js';
import { playerColor } from '../core/view.js';

const VM_FOV = 56, FO = 0.255, { PI, sin, cos, min, max, abs } = Math;
const smooth = (a, b, v) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const eul = new THREE.Euler(0, 0, 0, 'YXZ'), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = V3(), vb = V3(), vc = V3(), vx = V3(), vy = V3(), vz = V3(), mx = new THREE.Matrix4();
// hip: posición en cadera; ads: distancia ojo–mira; k: [atrás, cabeceo, balanceo]; rack: mano a la corredera al final
const POSE = {
  pulse: { hip: [0.115, -0.165, -0.4], ads: 0.42, k: [0.035, 0.11, 0.05], rack: null },
  wasp: { hip: [0.13, -0.19, -0.335], ads: 0.27, k: [0.016, 0.022, 0.05], rack: [-0.05, 0.1, -0.05] },
  thunder: { hip: [0.135, -0.19, -0.32], ads: 0.3, k: [0.085, 0.2, 0.06], rack: null },
  reaper: { hip: [0.135, -0.2, -0.315], ads: 0.22, k: [0.03, 0.035, 0.035], rack: [-0.05, 0.12, -0.05] },
  needle: { hip: [0.14, -0.21, -0.31], ads: 0.2, k: [0.1, 0.16, 0.05], rack: [0.05, 0.08, 0.06] },
};
// Encuadre en cadera: escala y desplazamiento del conjunto. Regla: nada dentro del 40 % × 45 % central y < 12 % de la pantalla.
POSE.keraunos = { ...POSE.thunder, k: [0.06, 0.13, 0.05] };
export const HIP = { keraunos: [0.6, 0.21, -0.045, -0.1], pulse: [0.62, 0.155, -0.035, -0.12], wasp: [0.62, 0.2, -0.045, -0.12], thunder: [0.62, 0.21, -0.045, -0.12], reaper: [0.62, 0.21, -0.045, -0.11], needle: [0.55, 0.26, -0.05, -0.15] };
const geoCache = new Map();
function armGeo(char) {
  if (geoCache.has(char)) return geoCache.get(char);
  const mk = (left, fn) => { const S = new Sculpt(); S.mirror = left; fn(S); return S.build(0.008); }, [m, pl] = HANDS[char];
  const hand = (curl, index) => (S) => addHand(S, null, m, { curl, index, plate: pl });
  const g = { fR: mk(false, (S) => addSleeve(S, char, 1)), fL: mk(true, (S) => addSleeve(S, char, -1)), hR: mk(false, hand(0.88, 0.5)), hL: mk(true, hand(0.8, 0.8)), oL: mk(true, hand(0.12, 0.05)) };
  geoCache.set(char, g); return g;
}
let vialGeo, orbGeo;
function props() {
  if (vialGeo) return;
  const S = new Sculpt(), gold = mat('#c4954a', 0.95, 0.3);
  S.add(lathe([[0.001, -0.052], [0.017, -0.05], [0.02, -0.04], [0.02, 0.02], [0.012, 0.034], [0.01, 0.045]], 16), mat('#7dffb0', 0, 0.12, 0.9)); S.add(ring(0.0205, 0.0032, 20), gold, null, { p: [0, -0.038, 0], r: [PI / 2, 0, 0] }); S.add(ring(0.0205, 0.0032, 20), gold, null, { p: [0, 0.018, 0], r: [PI / 2, 0, 0] }); S.add(ball(0.012, 1, 1.1, 1, 10), mat('#d9ceb6', 0, 0.5), null, { p: [0, 0.052, 0] });
  vialGeo = S.build(0.01);
  const O = new Sculpt(); O.add(ball(0.034, 1, 1, 1, 14), mat('#ffffff', 0, 0.4, 2.2, 1)); for (const r of [[0, 0, 0], [PI / 2, 0, 0], [0, PI / 2, 0]]) O.add(ring(0.036, 0.0045, 24), gold, null, { r }); orbGeo = O.build(0.01);
}
// Gestos de habilidad de la mano izquierda: [posición inicial, final, rotación final]
const CAST = {
  vesper: [[-0.12, -0.2, -0.24], [-0.045, -0.055, -0.5], [1.45, 0.25, 0.25]], brann: [[-0.2, -0.34, -0.3], [-0.13, -0.06, -0.42], [2.9, 0.4, 0]], iria: [[-0.18, -0.28, -0.3], [-0.11, -0.1, -0.4], [2.6, 0.3, -0.9]],
  kite: [[-0.14, -0.12, -0.5], [-0.28, -0.22, -0.14], [1.2, -0.6, 0.5]], mora: [[-0.14, -0.1, -0.36], [-0.1, -0.24, -0.46], [0.9, 0.1, 0.4]], nox: [[-0.22, -0.2, -0.26], [-0.08, -0.07, -0.44], [1.7, -0.4, 1.2]],
};

export class ViewModel {
  constructor(camera) {
    props(); this.camera = camera; this.group = new THREE.Group(); this.group.name = 'viewmodel'; camera.add(this.group);
    this.u = lookUniforms(); this.u.uRim.value = 0.07; this.u.uCol.value.set('#ffffff');
    this.m = bodyMaterial(this.u, { vm: true }); this.mv = veilMaterial(this.u, { vm: true });
    const mesh = (p) => { const o = new THREE.Mesh(undefined, this.m); o.frustumCulled = false; p.add(o); return o; };
    this.gun = new THREE.Group(); this.group.add(this.gun);
    this.body = mesh(this.gun); this.mag = mesh(this.gun); this.fR = mesh(this.group); this.hR = mesh(this.group); this.fL = mesh(this.group); this.hL = mesh(this.group); this.oL = mesh(this.group);
    this.vial = mesh(this.group); this.vial.geometry = vialGeo; this.orb = mesh(this.group); this.orb.geometry = orbGeo;
    this.fR.scale.set(0.76, 1, 0.76); this.fL.scale.set(0.76, 1, 0.76);
    this.meshes = [this.body, this.mag, this.fR, this.hR, this.fL, this.hL, this.oL, this.vial, this.orb];
    this.id = null; this.char = null; this.t = 0; this.bob = 0; this.spd = 0; this.sx = 0; this.sy = 0; this.ly = null; this.lp = 0; this.equip = 1; this.dip = 0; this.air = 0;
    this.rz = 0; this.rv = 0; this.rp = 0; this.rpv = 0; this.rr = 0; this.rrv = 0; this.act = null; this.at = 0; this.low = 0; this.sl = 0; this.dash = 0; this._m = V3(); this.group.visible = false;
  }
  event(e, V) {
    const id = V.me?.id;
    if (e.t === 'land' && e.id === id) { this.dip = 1; return; }
    if (e.id !== id) return;
    const k = POSE[this.id]?.k;
    if (e.t === 'fire' && k) { const a = 1 - 0.45 * (V.local?.ads || 0); this.rv += k[0] * 26; this.rpv += k[1] * 22 * a * a; this.rrv += (Math.random() - 0.5) * k[2] * 44 * a; this.u.uGlow.value = 1.7; }
    else if (e.t === 'melee') this.play('melee'); else if (e.t === 'throw') this.play('throw'); else if (e.t === 'ability') this.play('cast'); else if (e.t === 'ult') this.play('ult');
    else if (e.t === 'jump') this.dip = -0.5; else if (e.t === 'spawn' || e.t === 'weapon') this.equip = 1; else if (e.t === 'empty') this.rrv += 0.5;
  }
  play(a) { this.act = a; this.at = 0; }

  update(V) {
    const { me, local: L, cam } = V, dt = min(V.dt, 0.05), g = this.group;
    const show = !!me && me.alive && !L.spectating && V.S.phase !== 'matchEnd' && !(L.gun.id === 'needle' && L.ads > 0.8);
    g.visible = show; if (!me) return;
    if (this.char !== me.char) { this.char = me.char; const a = armGeo(me.char); this.fR.geometry = a.fR; this.fL.geometry = a.fL; this.hR.geometry = a.hR; this.hL.geometry = a.hL; this.oL.geometry = a.oL; }
    if (this.id !== L.gun.id) { this.id = L.gun.id; this.w = buildWeapon(this.id); this.body.geometry = this.w.body; this.mag.geometry = this.w.magGeo; this.equip = 1; }
    const w = this.w, P = POSE[this.id], t = (this.t += dt), ads = L.ads || 0, hipK = 1 - ads;
    // el arma conserva su encuadre aunque cambie el campo de visión del mundo
    const k = Math.tan(this.camera.fov * PI / 360) / Math.tan(VM_FOV * PI / 360); const H = HIP[this.id], he = smooth(0, 1, ads), hs = H[0] + (1 - H[0]) * he; g.scale.set(k * hs, k * hs, hs); g.position.set(H[1] * k * (1 - he), H[2] * k * (1 - he), H[3] * (1 - he));
    this.u.uAcc.value.set(playerColor(V.S, me)); this.u.uTime.value = t; this.u.uGlow.value = damp(this.u.uGlow.value, 0.62, 9, dt);
    const fx = me.fx, inv = fx.invis > 0; this.setVeil(inv || fx.ghost > 0); this.u.uOp.value = 0.3;
    this.u.uAura.value = damp(this.u.uAura.value, fx.over > 0 ? 0.5 : fx.root > 0 ? 0.6 : fx.protect > 0 ? 0.35 : 0, 8, dt); if (fx.over > 0) this.u.uAuraC.value.set(CHARS.kite.color); else if (fx.root > 0) this.u.uAuraC.value.set(CHARS.mora.color); else if (fx.protect > 0) this.u.uAuraC.value.set('#ffe9b8');
    // --- inercia al girar ---
    if (this.ly === null) { this.ly = cam.yaw; this.lp = cam.pitch; }
    let dy = cam.yaw - this.ly; if (dy > PI) dy -= 2 * PI; if (dy < -PI) dy += 2 * PI; const dp = cam.pitch - this.lp; this.ly = cam.yaw; this.lp = cam.pitch;
    this.sx = damp(max(-0.09, min(0.09, this.sx + dy * 0.32)), 0, 9, dt); this.sy = damp(max(-0.07, min(0.07, this.sy + dp * 0.32)), 0, 9, dt);
    // --- pasos, salto y respiración ---
    const run = min(1.3, (L.speed || 0) / 6) * (L.onGround === false ? 0 : 1); this.spd = damp(this.spd, run, 9, dt); this.bob += dt * (4.5 + 7.5 * this.spd) * min(1, this.spd * 3 + 0.001);
    this.air = damp(this.air, L.onGround === false ? 1 : 0, 8, dt); this.dip = damp(this.dip, 0, 9, dt);
    const bk = this.spd * (1 - 0.88 * ads), b1 = sin(this.bob), b2 = sin(this.bob * 2), br = sin(t * 1.6) * (1 - 0.7 * ads);
    // --- retroceso (muelles) ---
    const st = max(1, Math.ceil(dt / 0.008)), h = dt / st;
    for (let i = 0; i < st; i++) { this.rv += (-this.rz * 420 - this.rv * 30) * h; this.rz += this.rv * h; this.rpv += (-this.rp * 260 - this.rpv * 22) * h; this.rp += this.rpv * h; this.rrv += (-this.rr * 300 - this.rrv * 18) * h; this.rr += this.rrv * h; }
    this.equip = damp(this.equip, 0, 9, dt);
    if (this.act) { this.at += dt; if (this.at > { melee: 0.42, throw: 0.5, cast: 0.55, ult: 0.85 }[this.act]) this.act = null; }
    const A = this.act, heal = me.heal > 0 && !A ? 1 : 0, lowGoal = fx.ghost > 0 ? 1 : heal ? 0.75 : A === 'ult' ? 0.6 : 0;
    this.low = damp(this.low, lowGoal, 11, dt);
    // --- posición base: cadera ↔ mira ---
    const e = smooth(0, 1, ads), G = this.gun.position;
    G.set(P.hip[0] * (1 - e), P.hip[1] * (1 - e) - w.sight.y * e, P.hip[2] * (1 - e) + (-P.ads - w.sight.z) * e);
    G.y += sin(e * PI) * -0.012; let rx = 0.015 * hipK, ry = 0.045 * hipK, rz = 0.03 * hipK - sin(e * PI) * 0.08;
    G.x += b1 * 0.0115 * bk + this.sx * 0.22 * (1 - 0.8 * ads); G.y += -abs(cos(this.bob)) * 0.013 * bk + br * 0.0016 - this.sy * 0.2 * (1 - 0.8 * ads) - this.dip * 0.028 + this.air * 0.012; G.z += this.rz + this.spd * 0.012 * hipK;
    rx += b2 * 0.007 * bk + this.sy * (0.7 - 0.55 * ads) + this.rp * (1 - 0.6 * ads) + this.dip * 0.05 - this.air * 0.03; ry += b1 * 0.012 * bk + this.sx * (0.9 - 0.7 * ads); rz += b1 * 0.02 * bk + this.rr + this.sx * 1.1 * (1 - 0.8 * ads);
    rx -= this.equip * 0.95; G.y -= this.equip * 0.17; rz += this.equip * 0.35;
    rx -= this.low * 0.75; G.y -= this.low * 0.16; ry += this.low * 0.35; G.x += this.low * 0.03;
    // --- deslizarse y esprintar ---
    this.sl = damp(this.sl, L.slide ? 1 : 0, 12, dt); this.dash = damp(this.dash, L.sprint && L.onGround !== false && !this.act && !(L.gun.reloading > 0) && this.rz < 0.004 ? 1 : 0, 10, dt); const slk = this.sl * (1 - 0.8 * ads), dk = this.dash * hipK * (1 - this.sl);
    rz += slk * 0.42 + dk * 0.1; G.x -= slk * 0.03; G.y += slk * 0.018 - dk * 0.035; rx -= dk * 0.24; ry += dk * 0.42; G.z += dk * 0.03;
    // --- recarga ---
    const R = L.gun, T = R.reload || WEAPONS[this.id].reload, p = R.reloading > 0 ? 1 - R.reloading / T : -1, vis = p >= 0; let magOut = 0, toMag = 0, rack = 0;
    if (vis) {
      const tilt = smooth(0, 0.13, p) - smooth(0.84, 0.98, p), slam = smooth(0.6, 0.625, p) - smooth(0.625, 0.72, p), yank = smooth(0.2, 0.24, p) - smooth(0.24, 0.34, p);
      rx += tilt * 0.3 + slam * 0.07 - yank * 0.05; rz += tilt * (w.two ? -0.42 : -0.3) + slam * 0.04; ry += tilt * 0.22; G.x -= tilt * 0.035; G.y += tilt * 0.035 + slam * 0.018 - yank * 0.012; G.z -= tilt * 0.02;
      magOut = smooth(0.2, 0.36, p) - smooth(0.42, 0.6, p); toMag = smooth(0.04, 0.17, p) - smooth(0.66, 0.74, p);
      if (P.rack) { const pull = smooth(0.79, 0.83, p) - smooth(0.83, 0.87, p); rack = smooth(0.68, 0.77, p) - smooth(0.86, 0.96, p); G.z += pull * 0.014; rx += pull * 0.05; this.pull = pull; }
    } else this.pull = 0;
    // --- golpe cuerpo a cuerpo: revés de derecha a izquierda ---
    if (A === 'melee') { const q = this.at / 0.42, wu = smooth(0, 0.18, q) - smooth(0.18, 0.4, q), sw = smooth(0.16, 0.42, q) - smooth(0.55, 1, q); G.x += wu * 0.07 - sw * 0.2; G.y += wu * 0.03 + sw * 0.045; G.z += wu * 0.05 - sw * 0.14; ry += -wu * 0.45 + sw * 1.15; rz += -wu * 0.3 + sw * 1.0; rx += sw * 0.1; }
    if (A === 'cast' || A === 'throw') { const q = sin(min(1, this.at / 0.5) * PI); rz += q * 0.1; G.y -= q * 0.025; G.x += q * 0.02; ry -= q * 0.06; }
    eul.set(rx, ry, rz); this.gun.quaternion.setFromEuler(eul);
    this.mag.visible = magOut < 0.93; this.mag.position.set(0, -0.26 * magOut, 0.05 * magOut * magOut); this.mag.rotation.x = -0.5 * magOut;
    // --- mano derecha ---
    this.place(this.hR, w.grip, w.gripQ); this.forearm(this.fR, this.hR, 0.2 - 0.07 * e, -0.36, 0.1, 1);
    // --- mano izquierda ---
    let open = false; this.vial.visible = this.orb.visible = false;
    if (A === 'cast' || A === 'throw' || A === 'ult' || heal) {
      const H = this.oL, ps = this.oL.position; open = true;
      if (A === 'cast') { const C = CAST[me.char], q = this.at / 0.55, i = smooth(0, 0.35, q), o = smooth(0.62, 1, q); va.set(...C[0]); va.y -= 0.12 * (1 - i); vb.set(...C[1]); ps.lerpVectors(va, vb, i); ps.y -= o * 0.3; ps.z += o * 0.12; eul.set(...C[2]); H.quaternion.setFromEuler(eul); }
      else if (A === 'throw') { const q = this.at / 0.5; ps.set(-0.2 + 0.1 * q, -0.24 + 0.3 * sin(min(1, q * 1.5) * PI * 0.62) - 0.34 * smooth(0.5, 1, q), -0.16 - 0.4 * smooth(0.12, 0.5, q)); eul.set(2.4 - 1.5 * smooth(0.1, 0.5, q), 0.2, 0.1); H.quaternion.setFromEuler(eul); if (q < 0.34) { this.orb.visible = true; this.orb.position.set(0.045, -0.085, 0).applyQuaternion(H.quaternion).add(ps); } }
      else if (A === 'ult') { const q = this.at / 0.85, i = smooth(0, 0.3, q), o = smooth(0.74, 1, q); ps.set(-0.12 + 0.02 * sin(t * 31) * i * (1 - o), -0.36 + 0.28 * i - 0.32 * o, -0.4); eul.set(2.75, 0.5 - q * 0.6, 0); H.quaternion.setFromEuler(eul); this.u.uGlow.value = 1 + 3 * i * (1 - o); }
      else { const q = 1 - me.heal / 1.5, i = smooth(0, 0.22, q), o = smooth(0.86, 1, q), tip = smooth(0.25, 0.45, q); ps.set(-0.13 + 0.05 * tip, -0.36 + 0.27 * i - 0.3 * o, -0.4 + 0.07 * tip); eul.set(1.9 + 0.35 * tip, 0.35, 0.35 + 0.8 * tip); H.quaternion.setFromEuler(eul); open = false; this.vial.visible = true; }
      const S = open ? this.oL : this.hL; if (S !== H) { S.position.copy(ps); S.quaternion.copy(H.quaternion); }
      if (this.vial.visible) { this.vial.position.set(0.032, -0.088, 0).applyQuaternion(H.quaternion).add(ps); qb.setFromAxisAngle(vx.set(1, 0, 0), -PI / 2); this.vial.quaternion.copy(H.quaternion).multiply(qb); }
      this.forearm(this.fL, S, -0.24, -0.42, 0.06, -1);
    } else {
      va.copy(w.fore); if (toMag) { vb.copy(w.mag).add(this.mag.position); va.lerp(vb, toMag); }
      if (rack) { vb.set(...P.rack); vb.z += (this.pull || 0) * 0.06; va.lerp(vb, rack); }
      this.place(this.hL, va, w.foreQ); this.forearm(this.fL, this.hL, w.two ? -0.24 : -0.17, -0.4, 0.06, -1);
    }
    this.hL.visible = !open; this.oL.visible = open;
    this.u.uFlash.value = 0;
  }
  setVeil(on) { if (this.veiled === on) return; this.veiled = on; for (const m of this.meshes) m.material = on ? this.mv : this.m; }
  place(h, off, q) { h.position.copy(off).applyQuaternion(this.gun.quaternion).add(this.gun.position); h.quaternion.copy(this.gun.quaternion).multiply(q); }
  /** Antebrazo de la muñeca hacia un codo fuera de cuadro. */
  forearm(f, hand, ex, ey, ez, s) {
    vy.set(ex, ey, ez).sub(hand.position).normalize(); vx.set(0.55, s * 1, 0).addScaledVector(vy, -(0.55 * vy.x + s * vy.y)).normalize(); vz.crossVectors(vx, vy);
    mx.makeBasis(vx, vy, vz); f.quaternion.setFromRotationMatrix(mx); f.position.copy(hand.position).addScaledVector(vy, FO);
  }
  /** Boca del arma en el mundo (coherente con lo que se ve en pantalla). */
  muzzle() {
    const m = this._m; if (this.w) m.copy(this.w.muzzle).applyQuaternion(this.gun.quaternion).add(this.gun.position); else m.set(0.1, -0.1, -0.6);
    if (!this.group.visible) m.set(0, -0.07, -0.7);
    this.group.updateWorldMatrix(true, false); return m.applyMatrix4(this.group.matrixWorld);
  }
}
