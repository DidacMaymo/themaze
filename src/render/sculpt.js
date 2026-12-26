// Taller de modelado procedural: formas suaves, placas curvadas, telas… fundidas en UNA geometría con
// atributos por vértice (color, metal, rugosidad, brillo, acento, oclusión). Lo usan personajes y armas.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
/** Material: color, metal, rugosidad, emisión, mezcla con el color de acento del jugador. */
export const mat = (c, metal = 0, rough = 0.8, emi = 0, acc = 0) => ({ c: new THREE.Color(c), metal, rough, emi, acc });

/** Interpola una lista de valores repartidos en 0..1 (Catmull-Rom). */
export function curve(arr, v) {
  if (typeof arr === 'number') return arr;
  const n = arr.length - 1, f = clamp(v) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
  const p1 = arr[i], p2 = arr[i + 1], p0 = arr[i - 1] ?? p1, p3 = arr[i + 2] ?? p2;
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
}

// ---------- formas ----------
/** Rejilla nu×nv de una función fn(u01, v01, out) → geometría indexada. Cara vista: u×v según `flip`. */
export function grid(nu, nv, fn, flip = false) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), idx = [], o = [0, 0, 0];
  for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k += 3) { fn(i / nu, j / nv, o, i, j); pos[k] = o[0]; pos[k + 1] = o[1]; pos[k + 2] = o[2]; }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Perfil de revolución [[r,y],…] suavizado. sx/sz lo hacen elíptico. */
export function lathe(pts, seg = 20, sx = 1, sz = 1, smooth = 3) {
  let p = pts.map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y));
  if (smooth) p = new THREE.SplineCurve(p).getPoints((pts.length - 1) * smooth).map((q) => q.set(Math.max(1e-4, q.x), q.y));
  if (p[0].y > p[p.length - 1].y) p.reverse();
  const g = new THREE.LatheGeometry(p, seg); g.scale(sx, 1, sz);
  return g;
}

/** Placa de armadura abombada y biselada que mira a −z, curvada con radio R alrededor de y. y: 0..h */
export function plate({ h, w, R = 0.15, t = 0.014, b = 0.16, nx = 8, ny = 8, z = 0, top = 0, bot = 0, skew = 0 }) {
  const stops = (n) => { const a = [0, b / 2]; for (let i = 1; i < n - 2; i++) a.push(b / 2 + (1 - b) * i / (n - 2)); a.push(1 - b / 2, 1); return a; };
  const U = stops(nx), V = stops(ny);
  const mk = (back) => grid(U.length - 1, V.length - 1, (_, __, o, i, j) => {
    const u = U[i] * 2 - 1, v = V[j], hw = Math.max(0.0008, curve(w, v)), edge = i === 0 || j === 0 || i === U.length - 1 || j === V.length - 1;
    const x = u * hw, a = x / R, off = (back ? -0.003 : edge ? 0 : t) + curve(z, v);
    o[0] = Math.sin(a) * (R + off) + skew * v; o[1] = h * v + (v * top + (1 - v) * bot) * u * u; o[2] = -(Math.cos(a) * (R + off) - R);
  }, back);
  return [mk(false), mk(true)];
}

/** Tela que cuelga de y=0 a −h mirando a −z, con pliegues y borde rasgado. Se dibuja por las dos caras. */
export function cloth({ h, w, R = 0.2, rip = 0.012, folds = 3, rag = 0, seed = 1, nx = 14, ny = 9, z = 0, point = 0 }) {
  const g = grid(nx, ny, (u01, v, o) => {
    const u = u01 * 2 - 1, x = u * curve(w, v), a = x / R;
    const off = curve(z, v) + Math.sin(u * folds * Math.PI + seed) * rip * (0.3 + v);
    const cut = 1 - rag * v * (hash(Math.round(u01 * nx) * 3.1 + seed) * 0.8) - point * v * Math.abs(u);
    o[0] = Math.sin(a) * (R + off); o[1] = -h * v * cut; o[2] = -(Math.cos(a) * (R + off) - R);
  }, true);
  g.userData.double = true;
  return g;
}

/** Manto envolvente abierto por delante (capuchas, faldas). am(v): semiángulo cubierto desde la espalda. */
export function wrap({ rx, rz, y, am, cz = 0, nx = 24, ny = 14, rip = 0, folds = 8, front = 0, rag = 0, seed = 1 }) {
  const g = grid(nx, ny, (u01, v, o) => {
    const u = u01 * 2 - 1, a = u * curve(am, v), k = 1 + Math.sin(a * folds + seed) * curve(rip, v);
    o[0] = Math.sin(a) * curve(rx, v) * k; o[2] = curve(cz, v) + Math.cos(a) * curve(rz, v) * k;
    o[1] = curve(y, v) + curve(front, v) * u * u + rag * v * v * hash(Math.round(u01 * nx) + seed);
  });
  g.userData.double = true;
  return g;
}

/** Tubo por puntos con radio variable: cuernos, raíces, correas. */
export function horn(points, r, seg = 8, steps = 10) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), F = c.computeFrenetFrames(steps, false), P = new THREE.Vector3();
  return grid(seg, steps + 2, (u, _, o, i, j) => {
    const k = clamp(j - 1, 0, steps), cap = j === 0 || j === steps + 2, a = u * Math.PI * 2, rr = cap ? 0.0001 : Math.max(0.0004, curve(r, k / steps));
    c.getPointAt(k / steps, P); const n = F.normals[k], b = F.binormals[k], cs = Math.cos(a) * rr, sn = Math.sin(a) * rr;
    o[0] = P.x + n.x * cs + b.x * sn; o[1] = P.y + n.y * cs + b.y * sn; o[2] = P.z + n.z * cs + b.z * sn;
  }, true);
}

/** Cápsula cónica de a hasta b. */
export function bar(a, b, r0, r1 = r0, seg = 10) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), p = [];
  for (let i = 0; i <= 3; i++) p.push(new THREE.Vector2(Math.max(1e-4, r0 * Math.sin(i / 3 * Math.PI / 2)), -r0 * Math.cos(i / 3 * Math.PI / 2)));
  for (let i = 0; i <= 3; i++) p.push(new THREE.Vector2(Math.max(1e-4, r1 * Math.cos(i / 3 * Math.PI / 2)), L + r1 * Math.sin(i / 3 * Math.PI / 2)));
  const g = new THREE.LatheGeometry(p, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); g.translate(...a);
  return g;
}

/** Perfil lateral [[z,y],…] extruido en x con bisel: armas, aletas, botas. */
export function prof(pts, width, bevel = 0.004, { round = false, holes = [], seg = 1 } = {}) {
  const v = pts.map(([z, y]) => new THREE.Vector2(z, y));
  const s = round ? new THREE.Shape(new THREE.SplineCurve([...v, v[0]]).getPoints(v.length * 5)) : new THREE.Shape(v);
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([z, y]) => new THREE.Vector2(z, y))));
  const d = Math.max(0.0005, width - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 8 });
  g.translate(0, 0, -d / 2); g.rotateY(-Math.PI / 2); // forma (z,y): x local→z mundial
  return g;
}
export const rbox = (x, y, z, r = 0.01, seg = 2) => new RoundedBoxGeometry(x, y, z, seg, Math.min(r, x / 2.01, y / 2.01, z / 2.01));
export const ball = (r, sx = 1, sy = 1, sz = 1, seg = 16) => { const g = new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)); g.scale(sx, sy, sz); return g; };
export const ring = (R, r, seg = 28, arc = Math.PI * 2, rs = 8) => new THREE.TorusGeometry(R, r, rs, seg, arc);
/** Cilindro a lo largo de z (cañones). z0 delante (negativo) → z1. */
export const cylZ = (r, z0, z1, seg = 16, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, Math.abs(z1 - z0), seg); g.rotateX(Math.PI / 2); g.translate(0, 0, (z0 + z1) / 2); return g; };
/** Tubo hueco a lo largo de z. */
export const tubeZ = (ro, ri, z0, z1, seg = 18) => {
  const g = new THREE.LatheGeometry([[ri, z0], [ro - 0.001, z0], [ro, z0 + 0.001], [ro, z1 - 0.001], [ro - 0.001, z1], [ri, z1], [ri, z0]].map((p) => new THREE.Vector2(...p)), seg);
  g.rotateX(Math.PI / 2); return g;
};
/** Sillar tallado: caja redondeada con ruido, para sombreado plano. */
export function rock(x, y, z, seed = 1, amt = 0.12, detail = 2, sq = 4) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 / Math.pow(Math.abs(v.x) ** sq + Math.abs(v.y) ** sq + Math.abs(v.z) ** sq, 1 / sq);
    const n = 1 + (hash(Math.round(v.x * 9) * 3.3 + Math.round(v.y * 9) * 7.7 + Math.round(v.z * 9) * 13.1 + seed) - 0.5) * 2 * amt;
    p.setXYZ(i, v.x * k * n * x / 2, v.y * k * n * y / 2, v.z * k * n * z / 2);
  }
  g.computeVertexNormals(); return g;
}

// ---------- fusión ----------
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export class Sculpt {
  /** joints: {hueso:[x,y,z]} en reposo; sin él, modelo rígido. */
  constructor(joints = null) {
    this.J = joints; this.names = joints ? Object.keys(joints) : []; this.mirror = false;
    this.pos = []; this.nor = []; this.col = []; this.mat = []; this.si = []; this.sw = []; this.idx = [];
  }
  /** Ejecuta fn dos veces: lado derecho y su espejo (huesos …R → …L). */
  pair(fn) { fn(1); this.mirror = true; fn(-1); this.mirror = false; }
  /** o: {p, r, s, flat, w(x,y,z)→[[hueso,peso]…]}. Sin `bone`, coordenadas absolutas del cuerpo. */
  add(geo, m, bone = null, o = {}) {
    if (Array.isArray(geo)) { for (const g of geo) this.add(g, m, bone, o); return this; }
    if (o.flat) { geo = geo.index ? geo.toNonIndexed() : geo; geo.computeVertexNormals(); }
    const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0], s = o.s ?? 1, J = bone && this.J ? this.J[bone] : null;
    _m.compose(_v.set(...p), _q.setFromEuler(_e.set(r[0], r[1], r[2], o.order || 'XYZ')), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
    if (J) { _m.elements[12] += J[0]; _m.elements[13] += J[1]; _m.elements[14] += J[2]; }
    if (this.mirror) _m.premultiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    _n.getNormalMatrix(_m);
    const flip = _m.determinant() < 0, P = geo.attributes.position, N = geo.attributes.normal, base = this.pos.length / 3;
    const bn = bone && this.mirror ? bone.replace(/R$/, 'L') : bone;
    for (let pass = 0; pass < (geo.userData.double ? 2 : 1); pass++) {
      const start = this.pos.length / 3, sg = pass ? -1 : 1;
      for (let i = 0; i < P.count; i++) {
        _v.fromBufferAttribute(P, i).applyMatrix4(_m); const x = _v.x, y = _v.y, z = _v.z;
        _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize().multiplyScalar(sg);
        this.pos.push(x - (pass ? _v.x * -0.002 : 0), y, z - (pass ? _v.z * -0.002 : 0)); this.nor.push(_v.x, _v.y, _v.z);
        this.col.push(m.c.r, m.c.g, m.c.b); this.mat.push(m.metal, m.rough, m.emi, m.acc);
        if (this.J) {
          let W = o.w ? o.w(this.mirror ? -x : x, y, z) : [[bone, 1]];
          W = W.filter((e) => e[1] > 0.001).slice(0, 4); const sum = W.reduce((a, e) => a + e[1], 0) || 1;
          for (let k = 0; k < 4; k++) {
            const e = W[k], nm = e && (this.mirror ? e[0].replace(/([RL])$/, (c) => (c === 'R' ? 'L' : 'R')) : e[0]);
            this.si.push(e ? Math.max(0, this.names.indexOf(o.w ? nm : bn)) : 0); this.sw.push(e ? e[1] / sum : 0);
          }
        }
      }
      const I = geo.index, n = I ? I.count : P.count, fl = flip !== !!pass;
      for (let i = 0; i < n; i += 3) {
        const a = start + (I ? I.getX(i) : i), b = start + (I ? I.getX(i + 1) : i + 1), c = start + (I ? I.getX(i + 2) : i + 2);
        if (fl) this.idx.push(a, c, b); else this.idx.push(a, b, c);
      }
    }
    return this;
  }
  /** Funde. cell: tamaño de vóxel para la oclusión ambiental horneada. */
  build(cell = 0.028) {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aMat', f(this.mat, 4));
    g.setAttribute('aAO', new THREE.BufferAttribute(bakeAO(this.pos, this.nor, this.idx, cell), 1));
    if (this.J) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.si), 4)); g.setAttribute('skinWeight', f(this.sw, 4)); }
    g.setIndex(this.idx); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

const DIRS = Array.from({ length: 22 }, (_, i) => { const y = 1 - (i + 0.5) / 11, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
function bakeAO(pos, nor, idx, cell) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < pos.length; i++) { const k = i % 3; if (pos[i] < lo[k]) lo[k] = pos[i]; if (pos[i] > hi[k]) hi[k] = pos[i]; }
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1, vox = new Uint8Array(nx * ny * nz);
  const at = (x, y, z) => { const i = ((x - lo[0]) / cell) | 0, j = ((y - lo[1]) / cell) | 0, k = ((z - lo[2]) / cell) | 0; return x < lo[0] || y < lo[1] || z < lo[2] || i >= nx || j >= ny || k >= nz ? -1 : (k * ny + j) * nx + i; };
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const L = Math.max(Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]), Math.hypot(pos[a] - pos[c], pos[a + 1] - pos[c + 1], pos[a + 2] - pos[c + 2]));
    const n = Math.min(40, Math.ceil(L / cell));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const p = u / n, q = v / n, s = 1 - p - q;
      const k = at(pos[a] * s + pos[b] * p + pos[c] * q, pos[a + 1] * s + pos[b + 1] * p + pos[c + 1] * q, pos[a + 2] * s + pos[b + 2] * p + pos[c + 2] * q);
      if (k >= 0) vox[k] = 1;
    }
  }
  const out = new Float32Array(pos.length / 3);
  for (let i = 0; i < out.length; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = nor[i * 3], b = nor[i * 3 + 1], c = nor[i * 3 + 2];
    let occ = 0, tot = 0;
    for (const d of DIRS) {
      const dt = d[0] * a + d[1] * b + d[2] * c; if (dt < 0.25) continue;
      tot += dt;
      for (let s = 2; s <= 6; s++) { const k = at(x + a * cell * 0.9 + d[0] * s * cell, y + b * cell * 0.9 + d[1] * s * cell, z + c * cell * 0.9 + d[2] * s * cell); if (k >= 0 && vox[k]) { occ += dt * (1 - (s - 2) / 6); break; } }
    }
    out[i] = 1 - 0.8 * occ / (tot || 1);
  }
  return out;
}

// ---------- materiales ----------
const NOISE = /* glsl */`
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
export const GLSL_NOISE = NOISE;

/** Uniforms que comparten el cuerpo y el arma de un actor. */
export const lookUniforms = () => ({
  uAcc: { value: new THREE.Color('#ffffff') }, uRim: { value: 0.35 }, uGlow: { value: 1 }, uFill: { value: 1 }, uDis: { value: 0 }, uFlash: { value: 0 },
  uAuraC: { value: new THREE.Color('#ffffff') }, uAura: { value: 0 }, uTime: { value: 0 }, uAlpha: { value: 1 }, uCrack: { value: 0 },
  uCol: { value: new THREE.Color('#ffffff') }, uOp: { value: 0.1 }, uFlat: { value: 0 },
});

/** PBR con atributos por vértice. opts: {vm: primera persona, transparent, crack} */
export function bodyMaterial(u, { vm = false, transparent = false, crack = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, transparent });
  m.onBeforeCompile = (s) => {
    for (const k in u) s.uniforms[k] = u[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; attribute float aAO; varying vec4 vMat; varying float vAO; varying vec3 vB;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat=aMat; vAO=aAO; vB=position;');
    // primera persona: profundidad comprimida para que nunca atraviese muros
    if (vm) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.z*.04 - gl_Position.w*.955;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vMat; varying float vAO; varying vec3 vB;
      uniform vec3 uAcc,uAuraC; uniform float uRim,uGlow,uFill,uDis,uFlash,uAura,uTime,uAlpha,uCrack; ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dn = 1.;
        if (uDis > 0.) { dn = vn(vB*13.)*.6 + vn(vB*37.)*.4 - uDis*1.08 + .04; if (dn < 0.) discard; }
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*uAcc, vMat.w);
        vec3 pure = diffuseColor.rgb;
        float g1 = vn(vB*21.), g2 = vn(vB*95.), isCloth = step(.86, vMat.y)*step(vMat.x,.05);
        diffuseColor.rgb *= mix(.88+.2*g1, (.86+.1*g1)*(.92+.09*sin(vB.y*900.)*sin((vB.x+vB.z)*900.)*(1.-smoothstep(.4,1.4,length(fwidth(vB))*900.))+.1*g2), isCloth);
        diffuseColor.a *= uAlpha;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.y + (g1-.5)*.22 + (g2-.5)*.1, .08, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.x;')
      .replace('#include <emissivemap_fragment>', `
        vec3 Ve = normalize(vViewPosition); float nv = clamp(dot(normal,Ve),0.,1.);
        vec3 upV = (viewMatrix*vec4(0.,1.,0.,0.)).xyz, sdV = (viewMatrix*vec4(-.55,.5,.67,0.)).xyz;
        vec3 rf = reflect(-Ve, normal); float up = dot(rf,upV), nu = dot(normal,upV);
        // cielo falso: metal legible aunque la escena no tenga mapa de entorno
        float gls = 1.-roughnessFactor;
        vec3 sky = mix(vec3(.055,.045,.04), vec3(.34,.38,.46), smoothstep(-.25,.8,up)) + vec3(.9,.82,.7)*smoothstep(.55,.95,dot(rf,sdV))*gls + vec3(.5,.42,.32)*smoothstep(.12,.0,abs(up-.06))*gls;
        vec3 F0 = mix(vec3(.04), diffuseColor.rgb, metalnessFactor);
        vec3 fr = F0 + (1.-F0)*pow(1.-nv,5.)*gls*.6;
        totalEmissiveRadiance += (sky*fr*(.35+gls) + diffuseColor.rgb*(1.-metalnessFactor)*mix(vec3(.09,.075,.065),vec3(.2,.215,.25),nu*.5+.5))*uFill*vAO*vAO;
        totalEmissiveRadiance += pure*vMat.z*uGlow;
        float rim = pow(1.-nv, 3.4)*(.4+.6*smoothstep(-.6,.6,nu))*1.25;
        totalEmissiveRadiance += uAcc*rim*uRim;
        ${crack ? `{ vec3 q=vB*vec3(1.6,1.6,1.6); q+= .35*vec3(vn(q*2.3),vn(q*2.3+9.),vn(q*2.3+17.)); float c=min(abs(vn(q*1.7)-.5),abs(vn(q*3.1+5.)-.5)*1.5);
          float k=smoothstep(.035*uCrack+.001,.0,c)*step(.001,uCrack); diffuseColor.rgb*=1.-.8*smoothstep(.09*uCrack,.0,c); totalEmissiveRadiance+=uAcc*k*(1.2+2.*uCrack); }` : ''}
        if (uAura > 0.) { float bn = .5+.5*sin(vB.y*26. - uTime*11. + vn(vB*7.+uTime)*5.); totalEmissiveRadiance += uAuraC*uAura*(pow(1.-nv,1.7)*1.3 + bn*bn*.28); }
        totalEmissiveRadiance += vec3(1.,.93,.86)*uFlash;
        if (uDis > 0.) totalEmissiveRadiance += uAcc*smoothstep(.09,.0,dn)*3.5;`)
      .replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse *= .35+.65*vAO; reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directSpecular *= .25+.75*vAO;');
  };
  m.customProgramCacheKey = () => 'maze-body' + (vm ? 'V' : '') + (crack ? 'C' : '');
  return m;
}

/** Translúcido: invisibilidad, fantasma y silueta a través de muros. */
export function veilMaterial(u, { through = false, vm = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: !through, depthTest: true, depthFunc: through ? THREE.GreaterDepth : THREE.LessEqualDepth,
    vertexShader: `#include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN,vV,vB;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        vN=normalize(transformedNormal); vV=-mvPosition.xyz; vB=position;
        ${vm ? 'gl_Position.z = gl_Position.z*.04 - gl_Position.w*.955;' : ''}
        ${through ? '// la profundidad se adelanta 1,2 m: el propio cuerpo no cuenta como obstáculo\n vec4 q = projectionMatrix*vec4(mvPosition.xyz*max(.05,1.-1.2/length(mvPosition.xyz)),1.); gl_Position.z = q.z/q.w*gl_Position.w;' : ''}
      }`,
    fragmentShader: `#include <common>
      varying vec3 vN,vV,vB; uniform vec3 uCol; uniform float uOp,uFlat,uTime; ${NOISE}
      void main(){
        float nv=clamp(dot(normalize(vN),normalize(vV)),0.,1.), f=pow(1.-nv,2.2);
        float s=vn(vB*9.+vec3(0.,-uTime*1.7,uTime*.6));
        float a=mix(uOp*(.35+1.9*f+.9*smoothstep(.55,.8,s)), uOp, uFlat);
        gl_FragColor=vec4(uCol*mix(.55+1.3*f+.5*s,.8+.5*f,uFlat), min(a,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
