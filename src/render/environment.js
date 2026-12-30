// Escenario: laberinto, luz, cielo, sigilos y puertas. Todo fusionado o instanciado (unas 30 draw calls).
// La luz de braseros se hornea en un mapa de planta con oclusión real (uno por estado del laberinto): cuesta cero luces dinámicas.
import * as THREE from 'three';
import { CELL, WALL_H, TEAM_COLORS, RULES, PERKS } from '../core/config.js';
import { WALL, SHIFT_A, DIRS, isClosed } from '../core/maze.js';
import { playerColor } from '../core/view.js';
import { makeTextures, NOISE } from './textures.js';

const GOLD = '#ffc46b', BONE_LIGHT = '#e6eeff';
const LMAX = 6, DMAX = 2.2; // mapa de luz de planta
const NODE = 0.36, TAU = Math.PI * 2;
const MOON_AZ = 0.50, MOON_DIR = new THREE.Vector3(Math.sin(MOON_AZ), 0.62, -Math.cos(MOON_AZ)).normalize();
const SUN_DIR = new THREE.Vector3(Math.sin(MOON_AZ), 1.15, -Math.cos(MOON_AZ)).normalize(); // luz algo más alta que la luna visible
const col = (c) => new THREE.Color(c);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

const GLSL = /* glsl */`
uniform vec3 uQ[4]; uniform vec3 uGold, uFogC; uniform float uTime, uFogD, uCollapse;
vec3 quadColor(vec2 p){
  float x = smoothstep(-5., 5., p.x), z = smoothstep(-5., 5., p.y);
  vec3 c = mix(mix(uQ[0], uQ[1], x), mix(uQ[3], uQ[2], x), z);
  return mix(uGold, c, smoothstep(1.2, 6.5, min(abs(p.x), abs(p.y))));
}
float fogK(float d){ return 1. - exp(-uFogD * uFogD * d * d); }`;

// ---------- Geometría ----------
class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.sv = 0; }
  vert(x, y, z, nx, ny, nz, u, v, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.s.push(this.sv); if (c) this.c.push(c.r, c.g, c.b); }
  quad(a, b, c, d, n, ua, ub, uc, ud) {
    for (const [p, u] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]]) this.vert(p[0], p[1], p[2], n[0], n[1], n[2], u[0], u[1]);
  }
  /** Muro: perfil [[grosor, altura]...] extruido a lo largo de un eje, por las dos caras. */
  wall(cx, cz, axis, len, prof, u0 = null) {
    const h = len / 2, ax = axis === 'x', c = ax ? cx : -cz;
    const P = (u, y, t) => (ax ? [cx + u, y, cz + t] : [cx + t, y, cz - u]);
    const D = (u, y, t) => (ax ? [u, y, t] : [t, y, -u]);
    const U = (u) => (u0 === null ? (c + u) / 10 : u0 + u / 5);
    for (const s of [1, -1]) for (let i = 0; i < prof.length - 1; i++) {
      const [t0, y0] = prof[i], [t1, y1] = prof[i + 1], L = Math.hypot(t1 - t0, y1 - y0) || 1, n = D(0, -(t1 - t0) / L, s * (y1 - y0) / L);
      const a = -h * s, b = h * s;
      this.quad(P(a, y0, t0 * s), P(b, y0, t0 * s), P(b, y1, t1 * s), P(a, y1, t1 * s), n, [U(a), y0 / WALL_H], [U(b), y0 / WALL_H], [U(b), y1 / WALL_H], [U(a), y1 / WALL_H]);
    }
    const [t, y] = prof[prof.length - 1];
    this.quad(P(-h, y, t), P(h, y, t), P(h, y, -t), P(-h, y, -t), [0, 1, 0], [U(-h), .925], [U(h), .925], [U(h), .985], [U(-h), .985]);
  }
  /** Pilar o bloque: perfil [[saliente, altura]...] alrededor de una planta rectangular, con remate. */
  column(cx, cz, hw, hd, prof, peak = 0, vs = 1 / WALL_H, us = .1) {
    for (let r = 0; r < 4; r++) {
      const c = [1, 0, -1, 0][r], s = [0, 1, 0, -1][r], e = r % 2 ? hd : hw, f = r % 2 ? hw : hd; // e: media anchura de la cara; f: distancia al centro
      const P = (u, y, t) => [cx + u * c + t * s, y, cz - u * s + t * c], base = r % 2 ? -cz * s : cx * c;
      for (let i = 0; i < prof.length - 1; i++) {
        const [t0, y0] = prof[i], [t1, y1] = prof[i + 1], L = Math.hypot(t1 - t0, y1 - y0) || 1, ny = -(t1 - t0) / L, nt = (y1 - y0) / L;
        const U = (u) => (base + u) * us;
        this.quad(P(-e - t0, y0, f + t0), P(e + t0, y0, f + t0), P(e + t1, y1, f + t1), P(-e - t1, y1, f + t1), [nt * s, ny, nt * c], [U(-e - t0), y0 * vs], [U(e + t0), y0 * vs], [U(e + t1), y1 * vs], [U(-e - t1), y1 * vs]);
      }
      const [t, y] = prof[prof.length - 1], w = e + t, d = f + t, L = Math.hypot(d, peak) || 1, n = [s * peak / L, d / L, c * peak / L];
      const a = P(-w, y, d), b = P(w, y, d), k = [cx, y + peak, cz];
      for (const [p, u] of [[a, [(base - w) * us, .93]], [b, [(base + w) * us, .93]], [k, [base * us, .985]]]) this.vert(p[0], p[1], p[2], n[0], n[1], n[2], u[0], u[1]);
    }
  }
  add(g, m, c) {
    const q = g.index ? g.toNonIndexed() : g; q.applyMatrix4(m);
    const p = q.attributes.position, n = q.attributes.normal, u = q.attributes.uv;
    for (let i = 0; i < p.count; i++) this.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), u ? u.getX(i) : 0, u ? u.getY(i) : 0, c);
    q.dispose(); if (q !== g) g.dispose();
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(this.s, 1));
    if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
const M4 = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));

const WALL_PROF = [[.32, 0], [.32, .42], [.25, .50], [.25, 4.06], [.34, 4.16], [.34, 4.60]];
const NODE_PROF = [[.07, 0], [.07, .50], [0, .60], [0, 3.96], [.10, 4.10], [.10, 4.74]];
const PILLAR_PROF = [[.10, 0], [.10, .45], [0, .60], [0, 3.70], [.16, 4.02], [.16, 4.60]];
const CRATE_PROF = [[0, 0], [0, 1.03], [-.07, 1.15]];
const SHIFT_PROF = [[.27, 0], [.27, 4.36], [.20, 4.44]];

// ---------- Materiales ----------
/** MeshStandard con luz de planta, oro, normales y veta emisiva propias. */
function worldMaterial(U, tex, defs = {}, params = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 1, ...params });
  m.defines = { STANDARD: '', W_REP: 'vec2(9., 4.14)', ...defs, ...(tex ? { W_TEX: '' } : {}) };
  const own = { uTexA: { value: tex?.a }, uTexB: { value: tex?.b }, uGrain: { value: tex?.grain } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aS; uniform vec2 uRise, uShake; uniform float uTime; varying vec3 vWP, vWN; varying vec2 vSUv; varying float vS;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef W_SHIFT
        float rise = aS < .5 ? uRise.x : uRise.y, sh = aS < .5 ? uShake.x : uShake.y;
        transformed.y -= (1. - rise) * 4.62; transformed.xz += sh * .018 * vec2(sin(uTime * 71. + position.x), cos(uTime * 83. + position.z));
      #endif
      vWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * normal); vSUv = uv; vS = aS;`);
    s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `#include <fog_fragment>
      { float d = length(vViewPosition), hy = exp(-max(vWP.y, 0.) * 1.15); float mk = (1. - exp(-max(d - 3., 0.) * .035)) * hy * (.75 + .25 * sin(vWP.x * .31 + uTime * .23) * sin(vWP.z * .27 - uTime * .19));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogC * 1.6 + quadColor(vWP.xz) * .045 + lmc.rgb * .05, mk * .62); }`).replace('#include <common>', `#include <common>
      ${GLSL}
      uniform sampler2D uTexA, uTexB, uLA, uLB, uGrain; uniform float uMix, uLight, uSpan; uniform vec2 uWarn, uRise; uniform vec4 uGateP;
      varying vec3 vWP, vWN; varying vec2 vSUv; varying float vS;
      vec4 lm(vec2 p){ vec2 q = p / uSpan + .5; vec4 c = mix(texture2D(uLA, q), texture2D(uLB, q), uMix); c.rgb *= c.rgb * ${LMAX}.; return c; }`)
      .replace('#include <map_fragment>', `
      vec4 lmc = lm(vWP.xz + vWN.xz * .40); float gold = 0., emi = 0.; vec4 tB = vec4(.5,.5,.6,0.);
      #ifdef W_TEX
        vec4 tA = texture2D(uTexA, vSUv); tB = texture2D(uTexB, vSUv); diffuseColor.rgb *= tA.rgb * tA.rgb; gold = tA.a; emi = tB.a;
        vec3 gn = texture2D(uGrain, vSUv * W_REP).rgb; float gk = 1. - smoothstep(4., 14., length(vViewPosition)); tB.xy += (gn.xy - .5) * .8 * gk; diffuseColor.rgb *= mix(1., gn.z * 2.1, gk * .75); tB.z = clamp(tB.z + (gn.z - .48) * .5 * gk, .2, 1.);
      #endif
      #ifdef W_FLOOR
        float fd = lmc.a * ${DMAX}, fw = max(fwidth(fd), .004), fnear = 1. - smoothstep(22., 40., length(vViewPosition));
        float l1 = (1. - smoothstep(.022, .022 + fw, abs(fd - .60))) , l2 = (1. - smoothstep(.007, .007 + fw, abs(fd - .70)));
        float worn = smoothstep(.12, .40, tB.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55,.34,.13), clamp(l1 + l2, 0., 1.) * worn); gold = max(gold, clamp(l1 + l2, 0., 1.) * worn);
        emi = l1 * smoothstep(.12, .2, abs(fract((vWP.x + vWP.z) * .4) - .5)) * .9;
      #endif`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * tB.z;
      #ifdef W_FLOOR
        roughnessFactor = mix(roughnessFactor, .34, gold * .8);
      #endif`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(metalness, gold * .85);')
      .replace('#include <normal_fragment_maps>', `
      vec3 wN = vWN;
      #ifdef W_TEX
        { vec3 q0 = dFdx(vWP), q1 = dFdy(vWP); vec2 s0 = dFdx(vSUv), s1 = dFdy(vSUv); vec3 q1p = cross(q1, wN), q0p = cross(wN, q0);
          vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float dt = max(dot(T, T), dot(B, B)), sc = dt == 0. ? 0. : inversesqrt(dt);
          vec3 tn; tn.xy = tB.xy * 2. - 1.; tn.z = sqrt(max(0., 1. - dot(tn.xy, tn.xy))); wN = normalize(T * tn.x * sc + B * tn.y * sc + wN * tn.z); }
        normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);
      #endif`)
      .replace('#include <emissivemap_fragment>', `
      vec3 qc = quadColor(vWP.xz);
      #ifdef W_SHIFT
        float wr = vS < .5 ? uWarn.x : uWarn.y;
        float run = .75 + .25 * sin(uTime * 1.6 - length(vSUv - .5) * 16.);
        totalEmissiveRadiance += emi * mix(vec3(.72,.84,1.) * 1.7 * run, vec3(1.,.93,.80) * 7., wr);
      #elif defined(W_SLOT)
        float ri = vS < .5 ? uRise.x : uRise.y, wr = vS < .5 ? uWarn.x : uWarn.y; vec2 e = abs(vSUv - .5) * 2.;
        float ed = smoothstep(.62, .74, e.y) * (1. - smoothstep(.86, .96, e.y)), ch = 1. - smoothstep(.10, .2, abs(fract(vSUv.x * 9. + abs(vSUv.y - .5) * 1.4) - .5));
        diffuseColor.rgb = vec3(.02); totalEmissiveRadiance += (ed + ch * (1. - step(.55, e.y)) * .55) * mix(vec3(.72,.84,1.) * .75, vec3(1.,.93,.80) * 6., wr) * (1. - ri * .6);
      #else
        totalEmissiveRadiance += emi * qc * W_EMI * (1. + .18 * sin(uTime * 1.3 + vWP.x * .35 + vWP.z * .27));
      #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { // luz horneada con dirección estimada por el gradiente
        float vf = vWP.y - 2.0; vf = 1. / (1. + vf * vf * .16); vec3 K = vec3(.299,.587,.114);
        float l0 = dot(lmc.rgb, K) + .02; vec2 pp = vWP.xz + vWN.xz * .40;
        vec2 gr = vec2(dot(lm(pp + vec2(.45,0.)).rgb, K), dot(lm(pp + vec2(0.,.45)).rgb, K)) - l0 + .02;
        vec3 Ld = normalize(vec3(gr.x / l0 * 2.2, .28 + clamp(2.2 - vWP.y, -.6, 1.) * .35, gr.y / l0 * 2.2) + vWN * .55);
        float nl = max(dot(wN, Ld), 0.) * .85 + .15; vec3 E = lmc.rgb * vf * uLight;
        // puerta despierta: solo ilumina su sala
        vec3 gp = uGateP.xyz - vWP; float gd = dot(gp, gp); vec2 gq = abs(vWP.xz - uGateP.xz);
        float inr = 1. - smoothstep(6.8, 8.6, max(gq.x, gq.y)); vec3 gE = vec3(1.,.80,.48) * uGateP.w * inr * 9. / (gd + 5.); float gnl = max(dot(wN, gp * inversesqrt(gd + .01)), 0.) * .8 + .2;
        reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseContribution) * (E * nl + gE * gnl) * PI;
        vec3 V = normalize(cameraPosition - vWP), H = normalize(V + Ld); float ra = max(material.roughness * material.roughness, .06), nh = max(dot(wN, H), 0.), dn = nh * nh * (ra * ra - 1.) + 1.;
        reflectedLight.directSpecular += E * mix(vec3(.04), diffuseColor.rgb, metalnessFactor) * min(ra * ra / (dn * dn) * .30 / ra, 6.) * nl;
        float ao;
        if (vWN.y > .5 && vWP.y < .5) ao = mix(.34, 1., smoothstep(0., .42, lmc.a)); else ao = mix(.48, 1., smoothstep(-.1, 1.1, vWP.y)) * mix(.80, 1., smoothstep(.02, .15, lmc.a));
        reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; reflectedLight.directDiffuse *= mix(1., ao, .35);
        reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseContribution) * qc * .40 * ao;
      }`);
  };
  return m;
}
const additive = (U, vertexShader, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...(extra.uniforms || {}) }, vertexShader, fragmentShader: GLSL + fragmentShader,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, defines: extra.defines || {} });

export class Environment {
  constructor(scene, renderer, settings = {}) {
    this.scene = scene; this.renderer = renderer;
    this.q = { low: 0, medium: 1, high: 2 }[settings.quality] ?? 1;
    this.root = new THREE.Group(); this.root.name = 'env'; scene.add(this.root);
    this.mazeRoot = null; this.world = null; this.time = 0; this.shadowDirty = true; this.dustT = 9; this.lockK = 0; this.gateK = 0; this.collapseK = 0;
    this.gate = -1; this.shift = 0; this.flash = 0; this.fillColor = new THREE.Color();
    this.tex = makeTextures(renderer, this.q); for (const k of ['wall', 'shift', 'floor', 'disc', 'bone']) this.tex[k].grain = this.tex.grain;
    this.U = {
      uTime: { value: 0 }, uOct: { value: 5 }, uQ: { value: TEAM_COLORS.map(col) }, uGold: { value: col(GOLD) }, uFogC: { value: col('#0d1626') }, uFogD: { value: .0105 }, uCollapse: { value: 0 },
      uLA: { value: null }, uLB: { value: null }, uSpan: { value: 88 }, uMix: { value: 0 }, uLight: { value: 1 }, uRise: { value: new THREE.Vector2(0, 1) }, uShake: { value: new THREE.Vector2() },
      uWarn: { value: new THREE.Vector2() }, uGateP: { value: new THREE.Vector4(0, 3, 0, 0) }, uAwake: { value: new THREE.Vector4() }, uExtract: { value: 0 }, uLock: { value: 0 }, uDust: { value: 9 }, uFlash: { value: 0 },
    };
    this._lightmap(512, 88);
    scene.fog = new THREE.FogExp2(this.U.uFogC.value, this.U.uFogD.value); scene.fog.color = this.U.uFogC.value;
    this._lights(); this._materials(); this._sky(); this._dynamic();
  }

  /** Reserva el mapa de luz: LM píxeles para SPAN metros de lado. */
  _lightmap(LM, SPAN) {
    if (this.LM === LM && this.SPAN === SPAN) return; this.LM = LM; this.SPAN = SPAN; this.lmTex?.forEach((t) => t.dispose());
    const two = (f) => [f(), f()]; this.lmData = two(() => new Uint8Array(LM * LM * 4)); this.lmAcc = two(() => new Float32Array(LM * LM * 3)); this.dist = two(() => new Float32Array(LM * LM));
    this.lmTex = this.lmData.map((d) => { const t = new THREE.DataTexture(d, LM, LM, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; });
    this.U.uLA.value = this.lmTex[0]; this.U.uLB.value = this.lmTex[1]; this.U.uSpan.value = SPAN;
  }
  /** La sombra de la luna cubre el laberinto entero, mida lo que mida. */
  _shadow(big) {
    if (this.bigS === big) return; this.bigS = big; const s = this.moon.shadow, c = s.camera, r = big ? 104 : 62;
    this.moon.position.copy(SUN_DIR).multiplyScalar(big ? 135 : 90); s.mapSize.setScalar(big || this.q > 1 ? 4096 : 2048); s.map?.dispose(); s.map = null;
    c.left = c.bottom = -r; c.right = c.top = r; c.near = 20; c.far = big ? 250 : 170; c.updateProjectionMatrix();
  }

  _lights() {
    this.moonI = this.q ? 4.2 : 2.0; // sin sombras, menos luna
    this.moon = new THREE.DirectionalLight('#c3d4ff', this.moonI);
    const s = this.moon.shadow; this.moon.castShadow = this.q > 0; this._shadow(false); s.bias = -.0006; s.normalBias = .05; s.radius = this.q > 1 ? 2.2 : 1.4;
    this.hemi = new THREE.HemisphereLight('#8fa9da', '#7a5f45', 1.2);
    this.root.add(this.moon, this.moon.target, this.hemi);
  }

  _materials() {
    const U = this.U, t = this.tex;
    this.mat = {
      wall: worldMaterial(U, t.wall, { W_EMI: '1.5' }), floor: worldMaterial(U, t.floor, { W_FLOOR: '', W_EMI: '.75', W_REP: 'vec2(9.)' }),
      disc: worldMaterial(U, t.disc, { W_EMI: '1.6', W_REP: 'vec2(9.)' }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, transparent: false }),
      bone: worldMaterial(U, t.bone, { W_EMI: '1.', W_REP: 'vec2(3.6)' }), shift: worldMaterial(U, t.shift, { W_SHIFT: '', W_EMI: '1.', W_REP: 'vec2(4.5, 4.14)' }),
      slot: worldMaterial(U, null, { W_SLOT: '', W_EMI: '1.' }, { roughness: .8 }), metal: worldMaterial(U, null, { W_EMI: '1.' }, { vertexColors: true, metalness: .92, roughness: .62 }),
      pre: new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    };
    const dm = this.mat.shiftDepth = new THREE.MeshDepthMaterial();
    dm.onBeforeCompile = (s) => { s.uniforms.uRise = U.uRise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; uniform vec2 uRise;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y -= (1. - (aS < .5 ? uRise.x : uRise.y)) * 4.62;'); };
    // Llamas: tarjetas que miran a cámara, con halo
    this.mat.flame = additive(U, `attribute vec4 iP; attribute vec3 iC; varying vec2 v; varying vec3 vC; varying float vR, vD;
      void main(){ v = position.xy * 2.; vC = iC; vR = fract(sin(dot(iP.xz, vec2(12.9, 78.2))) * 4375.5); vec4 c = viewMatrix * vec4(iP.xyz, 1.); vD = -c.z;
        c.xy += position.xy * iP.w * 6.8; c.z += .15; gl_Position = projectionMatrix * c; }`,
    `varying vec2 v; varying vec3 vC; varying float vR, vD; ${NOISE}
      void main(){ vec2 q = v * 3.4; float t = uTime * 1.5 + vR * 40.; float fl = .86 + .14 * sin(t * 5.1) * sin(t * 3.3);
        float n = pn(vec2(q.x * 3.2, q.y * 2.4 - t * 2.2), vec2(997.)) - .5; float y = q.y + .28; float w = .30 * sqrt(max(1. - y / .95, 0.)) * smoothstep(-.12, .10, y);
        float b = 1. - smoothstep(w * .35, w + .02, abs(q.x + n * .30 * max(y, 0.))); b *= step(y, .95) * smoothstep(-.12, -.04, y);
        float r = length(v * vec2(1., .92)); float halo = (pow(max(1. - r, 0.), 2.2) * .075 + pow(max(1. - r * 2., 0.), 3.) * .22) * fl;
        vec3 c = mix(vC, vec3(1.), .55 * b * smoothstep(.5, .0, y)) * b * 3.0 * fl + vC * halo; float k = 1. - fogK(vD) * .6;
        gl_FragColor = vec4(c * k, 1.); }`);
    // Barreras de energía de las bóvedas
    this.mat.barrier = additive(U, 'varying vec2 v; varying vec3 w; void main(){ v = uv; w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      `uniform float uLock; varying vec2 v; varying vec3 w; ${NOISE}
      void main(){ vec3 c = quadColor(w.xz); vec2 p = v * vec2(4.4, 4.2), g = abs(fract(p * 1.25) - .5); float lat = smoothstep(.44, .49, max(g.x, g.y)); vec2 id = floor(p * 1.25);
        float cell = pow(.5 + .5 * sin(uTime * 2.2 + h1(id) * 6.28), 6.); float e = min(min(v.x, 1. - v.x) * 4.4, min(v.y, 1. - v.y) * 4.2);
        float edge = exp(-e * 5.); float scan = pow(.5 + .5 * sin(v.y * 9. - uTime * 3.), 12.);
        float k = smoothstep(0., .12, uLock * 1.12 - v.y); gl_FragColor = vec4(c * (.10 + lat * .55 + cell * .22 + edge * 1.8 + scan * .22) * k * uLock, 1.); }`);
    // Aviso: silueta de luz donde va a alzarse un muro
    this.mat.curtain = additive(U, 'attribute float aS; varying vec2 v; varying float s; void main(){ v = uv; s = aS; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      `uniform vec2 uWarn, uRise; varying vec2 v; varying float s;
      void main(){ float w = s < .5 ? uWarn.x : uWarn.y, r = s < .5 ? uRise.x : uRise.y; float ln = pow(.5 + .5 * sin(v.y * 60. - uTime * 14.), 8.);
        float ed = exp(-min(min(v.x, 1. - v.x) * 4.4, (1. - v.y) * 4.4) * 7.); gl_FragColor = vec4(vec3(1.,.92,.78) * w * (1. - r) * (.10 + pow(1. - v.y, 3.) * 1.1 + ln * .16 + ed * .8), 1.); }`);
    // Superficie de los portales
    this.mat.portal = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: 'attribute float aS; varying vec2 v; varying float s; varying float d; void main(){ v = uv * 2. - 1.; s = aS; vec4 m = viewMatrix * vec4(position, 1.); d = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: GLSL + NOISE + `uniform vec4 uAwake; uniform float uExtract; varying vec2 v; varying float s, d;
      void main(){ float r = length(v); if (r > 1.) discard; float a = atan(v.y, v.x), aw = s < .5 ? uAwake.x : s < 1.5 ? uAwake.y : s < 2.5 ? uAwake.z : uAwake.w;
        float t = uTime * (1. + uExtract * 2.); float tw = a / 6.28318 * 6. + 1.6 / (r + .22);
        float n = fbm(vec2(fract(tw / 6. + .5), r * .5 - t * .10), vec2(6., 7.)), n2 = fbm(vec2(fract(tw / 6. - t * .03), r * .8 - t * .22), vec2(12., 9.));
        float f = pow(smoothstep(.30, .82, n * .55 + n2 * .55), 2.); float core = exp(-r * 3.6), rim = exp(-(1. - r) * 9.);
        vec3 on = mix(vec3(.55,.18,.03), vec3(1.,.74,.36), f) * (f * 1.5 + .05) + vec3(1.,.90,.70) * pow(core, 1.6) * (1.9 + uExtract * 3.) + vec3(1.,.62,.22) * rim * 1.9;
        float arms = pow(.5 + .5 * sin(a * 7. - 6. / (r + .3) + t * 2.4), 6.); on += vec3(1.,.82,.5) * arms * (1. - r) * .9;
        vec3 off = vec3(.010,.014,.022) + vec3(.10,.13,.18) * pow(n, 3.) * .8 + vec3(.20,.24,.32) * rim * .25;
        float k = smoothstep(0., .25, aw * 1.25 - r); gl_FragColor = vec4(mix(mix(off, on, k), uFogC, fogK(d) * .6), 1.); }` });
    this.mat.banner = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: `uniform float uTime; varying vec2 v; varying vec3 w; varying float sh, d; attribute float aS;
      void main(){ v = uv; vec3 p = position; float k = 1. - uv.y, a = sin(uTime * 1.7 + k * 4. + position.x + position.z) * .09 * k; p += normal * (a + .05); sh = cos(uTime * 1.7 + k * 4. + position.x + position.z + uv.x * 2.) * k; w = p; vec4 m = viewMatrix * vec4(p, 1.); d = -m.z; gl_Position = projectionMatrix * m; }`,
      fragmentShader: GLSL + NOISE + `varying vec2 v; varying vec3 w; varying float sh, d;
      void main(){ if (v.y < .10 * (1. - abs(v.x - .5) * 2.) ) discard; vec3 c = quadColor(w.xz); float wv = .5 + .5 * sin(v.x * 260.) * sin(v.y * 560.);
        vec2 q = (v - vec2(.5,.60)) * vec2(1.5, 3.1); float r = length(q), an = atan(q.y, q.x), k = floor(r * 9. + .5); float m = 0.;
        if (k > 0. && k < 5.) m = smoothstep(.17, .11, abs(r * 9. - k)) * step(.35, abs(mod(an - k * 2.1 + 3.14, 6.283) - 3.14));
        float b = step(.035, v.x) * step(v.x, .075) + step(.925, v.x) * step(v.x, .965); m = clamp(m + b, 0., 1.);
        vec3 o = mix(c * .16, vec3(1.,.70,.32) * .62, m) * (.75 + .25 * wv) * (1. + sh * .35); gl_FragColor = vec4(mix(o, uFogC, fogK(d)), 1.); }` });
  }

  // ---------- Cielo ----------
  _sky() {
    const U = this.U, far = this.far = new THREE.Group(); this.root.add(far);
    const bakeScene = new THREE.Scene();
    const neb = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 v; uniform vec3 uM; uniform int uOct; float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fb(vec3 p){ float s = 0., a = .5; for (int i = 0; i < uOct; i++) { s += a * n(p); p = p * 2.03 + 1.7; a *= .5; } return s; }
      void main(){ vec3 d = normalize(v); float y = max(d.y, 0.);
        vec3 c = mix(vec3(.036,.060,.105), vec3(.006,.011,.028), pow(y, .42)); c += vec3(.16,.115,.075) * exp(-y * 9.) * .55;
        vec3 w = d * 2.1 + vec3(fb(d * 2.6), fb(d * 2.6 + 9.), fb(d * 2.6 + 20.)) * 1.5; float band = exp(-pow(dot(d, normalize(vec3(.52,.55,.66))) * 2.3, 2.));
        float a = smoothstep(.42, .80, fb(w)), b = smoothstep(.45, .85, fb(w * 1.7 + 5.)); float dark = smoothstep(.45, .68, fb(w * 1.3 + 30.));
        c += (vec3(.060,.135,.21) * a + vec3(.30,.165,.085) * b * a * 1.5 + vec3(.05,.10,.12) * b) * (.25 + band * 1.35) * (1. - dark * .75);
        c += vec3(.20,.24,.34) * pow(max(dot(d, uM), 0.), 10.) * .28; gl_FragColor = vec4(c, 1.); }`, uniforms: { uM: { value: MOON_DIR }, uOct: { value: 6 } } }));
    bakeScene.add(neb);
    this.cubeRT = new THREE.WebGLCubeRenderTarget(this.q ? 512 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cc = new THREE.CubeCamera(.1, 50, this.cubeRT), old = this.renderer.toneMapping; this.renderer.toneMapping = THREE.NoToneMapping; cc.update(this.renderer, bakeScene);
    const pm = new THREE.PMREMGenerator(this.renderer); this.envRT = pm.fromCubemap(this.cubeRT.texture); pm.dispose(); this.renderer.toneMapping = old;
    neb.geometry.dispose(); neb.material.dispose();
    this.envMap = this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = 1.0;

    const skyOpt = { depthWrite: false, depthTest: true, fog: false };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({ ...skyOpt, side: THREE.BackSide, uniforms: { ...U, uSky: { value: this.cubeRT.texture } },
      vertexShader: 'varying vec3 v; void main(){ v = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: GLSL + NOISE + `uniform samplerCube uSky; uniform float uFlash; varying vec3 v; void main(){ vec3 d = normalize(v); vec3 c = textureCube(uSky, vec3(-d.x, d.yz)).rgb;
        if (uCollapse > .001) { float l = dot(c, vec3(.4)); vec2 q = d.xz / (d.y + .35); float r = length(q), a = atan(q.y, q.x) / 6.28318 + .5; float s = fbm(vec2(fract(a + r * .22 - uTime * .012), r * .35 - uTime * .02), vec2(6., 8.));
          float vein = pow(1. - abs(s - .5) * 2., 22.) * smoothstep(.0, .3, d.y); vec3 k = vec3(.085,.010,.006) * (.10 + pow(s, 3.) * 5.) + vec3(l * .55, l * .10, l * .07) + vec3(1.,.24,.07) * vein * .8 + vec3(.60,.12,.03) * exp(-max(d.y, 0.) * 7.) * .45;
          c = mix(c, k, uCollapse); }
        gl_FragColor = vec4(c + vec3(1.,.85,.6) * uFlash * .25, 1.); }` }));
    // Estrellas
    const sp = [], sc = [], rnd = mulberry(5); const tint = [[1, .92, .8], [.8, .9, 1], [1, 1, 1], [1, .8, .6]];
    for (let i = 0; i < 2600; i++) { const y = Math.pow(rnd(), .8) * .98 + .02, a = rnd() * TAU, r = Math.sqrt(1 - y * y), m = Math.pow(rnd(), 9), t = tint[(rnd() * 4) | 0]; sp.push(Math.cos(a) * r * 850, y * 850, Math.sin(a) * r * 850); sc.push(...t.map((k) => k * (.25 + m * 3.2)), 1.0 + m * 2.4); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('aC', new THREE.Float32BufferAttribute(sc, 4));
    const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ ...skyOpt, transparent: true, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: `attribute vec4 aC; uniform float uTime, uCollapse; varying vec3 c; void main(){ c = aC.rgb * (.75 + .25 * sin(uTime * (1. + fract(position.x) * 3.) + position.z)) * (1. - uCollapse * .8); gl_PointSize = aC.a * 1.25; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }`,
      fragmentShader: 'varying vec3 c; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * max(1. - r * r, 0.), 1.); }' }));
    // Luna anillada
    const moon = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...skyOpt, transparent: true, premultipliedAlpha: true, uniforms: { ...U, tM: { value: this.tex.moon } },
      vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: GLSL + NOISE + `uniform sampler2D tM; varying vec2 v; void main(){ vec2 q = v * 3.; float r = length(q); vec4 m = texture2D(tM, q * .5 + .5); if (r > 1.) m = vec4(0.); vec3 mc = m.rgb * m.rgb * .85;
        mc = mix(mc, mc * vec3(1.7,.34,.18), uCollapse); float ma = m.a;
        float c = cos(-.42), s = sin(-.42); vec2 k = mat2(c, s, -s, c) * q; k.y /= .23; float R = length(k); float ring = smoothstep(1.42, 1.46, R) * (1. - smoothstep(2.62, 2.70, R));
        float bands = .30 + .70 * pn(vec2(R * 26., 1.), vec2(999.)); bands *= mix(1., .12, smoothstep(.03, .0, abs(R - 2.12) - .035)) * mix(1., .35, step(R, 1.62)); 
        float shd = 1. - .9 * smoothstep(1.15, .75, length((q - vec2(1.75,-.62)) * vec2(.95,1.1)));
        vec3 rc = mix(vec3(.95,.82,.62), vec3(.62,.72,.92), smoothstep(1.5, 2.6, R)) * bands * .62 * shd; rc = mix(rc, rc * vec3(1.6,.4,.22), uCollapse); float ra = ring * bands * .85;
        vec3 o; float a; if (k.y < 0.) { o = mc * ma * (1. - ra) + rc * ring; a = max(ma, ra); } else { o = mc * ma + rc * ring * (1. - ma); a = max(ma, ra); }
        vec3 hc = mix(vec3(.42,.55,.85), vec3(1.,.25,.1), uCollapse); o += hc * (exp(-max(r - 1., 0.) * 3.0) * .13 * (1. - ma) + exp(-max(r - 1., 0.) * 1.15) * .03) * smoothstep(3., 2., r); gl_FragColor = vec4(o, a); }` }));
    moon.position.copy(MOON_DIR).multiplyScalar(800); moon.scale.setScalar(800 * Math.tan(.235) * 3); moon.lookAt(0, 0, 0);
    // Anfiteatro que rodea el laberinto y colosos
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(124, 116, 46, 160, 1, true), new THREE.ShaderMaterial({ fog: false, side: THREE.BackSide, uniforms: U,
      vertexShader: 'varying vec2 v; varying vec3 w; void main(){ v = uv; w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
      fragmentShader: GLSL + NOISE + `varying vec2 v; varying vec3 w; void main(){ float u = v.x * 72., y = v.y * 46.; float top = 25. + 19. * pow(pn(vec2(floor(u / 2.) * .5, 3.), vec2(36., 99.)), 1.5) + 2.5 * pn(vec2(u * 1.7, 9.), vec2(122.4, 99.)); if (y > top) discard;
        float tier = floor(y / 11.), ty = mod(y, 11.), k = fract(u) - .5; float ax = abs(k) * 10.4; float arch = ty < 6.2 ? step(ax, 3.2) : step(length(vec2(ax, ty - 6.2)), 3.2); arch *= step(1.4, ty);
        float led = step(9.7, ty) + step(ty, .5); vec3 L = normalize(vec3(${SUN_DIR.toArray().map((x) => x.toFixed(3)).join(',')})); vec3 nn = normalize(vec3(-w.x, 0., -w.z)); float l = max(dot(nn, L), 0.);
        vec3 c = vec3(.045,.052,.070) * (.55 + l * 2.6) * (1. + led * .5) * (.8 + .4 * pn(vec2(u * 9., y), vec2(648., 99.))); vec2 id = vec2(floor(u), tier); float on = step(.52, h1(id)); vec3 wc = mix(vec3(1.,.50,.18), quadColor(w.xz), .45);
        c = mix(c, vec3(.010,.012,.018) + wc * on * (.10 + .55 * exp(-(ty - 1.4) * .55)) * (.8 + .2 * sin(uTime * 3. + id.x * 7.)), arch);
        float cr = step(.80, h1(floor(vec2(u * 26., y * 3.)))) * step(1.4, ty) * step(ty, 3.) * arch * on; c += wc * cr * .6 * step(.5, h1(floor(vec2(u * 26., y * 3.)) + floor(uTime * 2.)));
        vec3 hz = mix(vec3(.045,.072,.120), vec3(.19,.035,.015), uCollapse); c = mix(hz, c, .22 + .70 * smoothstep(0., 40., y)); gl_FragColor = vec4(c, 1.); }` }));
    ring.position.y = 19;
    const cg = new Geo(); for (let i = 0; i < 4; i++) colossus(cg, i);
    const colossi = new THREE.Mesh(cg.build(), new THREE.ShaderMaterial({ fog: false, uniforms: U, vertexShader: 'attribute float aS; varying float gl; varying vec3 n, w; void main(){ gl = aS; n = normal; w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      side: THREE.DoubleSide, fragmentShader: GLSL + NOISE + `varying float gl; varying vec3 n, w; void main(){ vec3 N = normalize(n + (pn(w.xy * .4 + w.z * .2, vec2(9999.)) - .5) * .35); vec3 L = normalize(vec3(${MOON_DIR.toArray().map((x) => x.toFixed(3)).join(',')})), V = normalize(cameraPosition - w); float l = max(dot(N, L), 0.); float rim = pow(1. - max(dot(N, V), 0.), 2.5);
        float gr = .75 + .5 * pn(vec2(atan(w.z, w.x) * 180., w.y * .55), vec2(9999.)); vec3 c = vec3(.014,.018,.028) * gr + vec3(.30,.36,.50) * l * .34 * gr + vec3(.14,.19,.30) * rim * .30; vec3 hz = mix(vec3(.045,.072,.120), vec3(.20,.035,.015), uCollapse); c = mix(c, c * vec3(1.7,.6,.45), uCollapse);
        c = mix(hz, c, .10 + .78 * smoothstep(5., 95., w.y)); if (gl > .5) c = mix(vec3(1.,.66,.26), vec3(1.,.16,.05), uCollapse) * (2.3 + .5 * sin(uTime * 1.3 + w.x)); gl_FragColor = vec4(c, 1.); }` }));
    dome.renderOrder = 50; stars.renderOrder = 51; moon.renderOrder = 52; ring.renderOrder = 40; colossi.renderOrder = 41;
    for (const m of [dome, stars, moon]) { m.frustumCulled = false; m.onBeforeRender = () => {}; }
    this.skyFollow = new THREE.Group(); this.skyFollow.add(dome, stars, moon); far.add(this.skyFollow, ring, colossi);
    // El suelo exterior, para que nada flote
    const ground = new THREE.Mesh(new THREE.RingGeometry(42.4, 122, 64, 1), new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.05; far.add(ground);
  }

  // ---------- Elementos que cambian ----------
  _dynamic() {
    const U = this.U, d = this.dyn = new THREE.Group(); this.root.add(d);
    // Reliquia: hacha doble (labrys), el símbolo del laberinto
    const g = new Geo(), gold = col('#ffbe55'), sh = new THREE.Shape();
    sh.moveTo(0, .07); sh.quadraticCurveTo(.13, .09, .30, .27); sh.quadraticCurveTo(.40, 0, .30, -.27); sh.quadraticCurveTo(.13, -.09, 0, -.07); sh.quadraticCurveTo(-.13, -.09, -.30, -.27); sh.quadraticCurveTo(-.40, 0, -.30, .27); sh.quadraticCurveTo(-.13, .09, 0, .07);
    g.add(new THREE.ExtrudeGeometry(sh, { depth: .035, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 2, curveSegments: 10 }), M4(0, .10, -.018), gold);
    g.add(new THREE.CylinderGeometry(.022, .028, .86, 10), M4(0, -.06, 0), gold); g.add(new THREE.OctahedronGeometry(.06), M4(0, .42, 0), gold); g.add(new THREE.SphereGeometry(.042, 10, 8), M4(0, -.50, 0), gold);
    this.relic = new THREE.InstancedMesh(g.build(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .85, roughness: .30, envMapIntensity: 2.6 }), 5);
    const rg = new Geo(); for (const [R, rx, rz] of [[.62, 1.25, .2], [.74, 1.75, -.25]]) rg.add(new THREE.TorusGeometry(R, .011, 6, 56), M4(0, 0, 0, 0, 1, rx, rz), gold);
    this.relic.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'float rf = 1. - abs(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += vec3(1.,.52,.12) * (.16 + 2.2 * rf * rf);'); };
    this.relicRing = new THREE.InstancedMesh(rg.build(), new THREE.MeshBasicMaterial({ color: col('#ffb347').multiplyScalar(2.2) }), 5);
    // Haces: 5 sigilos + 4 marcados + 1 puerta
    const bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 0, 0, .5, 1, 0, -.5, 1, 0], 3));
    this.beamP = new THREE.InstancedBufferAttribute(new Float32Array(40), 4); this.beamC = new THREE.InstancedBufferAttribute(new Float32Array(30), 3); bg.setAttribute('iP', this.beamP); bg.setAttribute('iC', this.beamC); bg.instanceCount = 0;
    this.beams = new THREE.Mesh(bg, additive(U, `attribute vec4 iP; attribute vec3 iC; varying vec2 v; varying vec3 c; varying float w; varying float nd; void main(){ vec3 b = iP.xyz; vec2 to = cameraPosition.xz - b.xz; nd = length(to); vec2 r = normalize(vec2(to.y, -to.x) + 1e-4);
      w = max(iP.w, nd * .012); v = vec2(position.x * 2., position.y); c = iC; b.xz += r * position.x * w * 2.6; b.y += position.y * 110.; gl_Position = projectionMatrix * viewMatrix * vec4(b, 1.); }`,
    `varying vec2 v; varying vec3 c; varying float w, nd; ${NOISE} void main(){ float x = abs(v.x), y = v.y * 110.; float core = exp(-x * x * 70.), gl = exp(-x * x * 9.) * (1. - x); float n = pn(vec2(v.x * 3., y * .35 - uTime * 3.2), vec2(997.));
      float k = pow(1. - v.y, 1.4) * smoothstep(.6, 5., nd) * smoothstep(.0, 2.2, y); gl_FragColor = vec4((c * gl * (.30 + .35 * n) + mix(c, vec3(1.), .6) * core * (.95 + .5 * n)) * k, 1.); }`));
    this.beams.frustumCulled = false; this.beams.renderOrder = 60;
    // Viales de vida
    const vg = new Geo(), wh = col('#ffffff'), br = col('#c98f45'), li = col('#7dffcf');
    vg.add(new THREE.CapsuleGeometry(.105, .20, 4, 12), M4(0, 0, 0), li); for (const y of [-.19, .19]) vg.add(new THREE.CylinderGeometry(.13, .13, .05, 12), M4(0, y, 0), br); vg.add(new THREE.CylinderGeometry(.05, .05, .1, 8), M4(0, .25, 0), br);
    for (const r of [0, Math.PI]) { vg.add(new THREE.BoxGeometry(.13, .042, .02), M4(Math.sin(r) * .125, 0, Math.cos(r) * .125, r), wh); vg.add(new THREE.BoxGeometry(.042, .13, .02), M4(Math.sin(r) * .125, 0, Math.cos(r) * .125, r), wh); }
    this.vials = new THREE.InstancedMesh(vg.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: .1, emissive: '#5ad9ad', emissiveIntensity: .55 }), 16);
    // Anillos colosales sobre el Corazón: referencia visible desde todo el laberinto
    const hr = new Geo(), hb = col('#d9a452');
    const halo = (R, w, n) => { for (let i = 0; i < n; i++) { const a = i / n * TAU; hr.add(new THREE.BoxGeometry(TAU * R / n * (i % 6 === 5 ? .35 : .90), w, .16), M4(Math.sin(a) * R, 0, Math.cos(a) * R, a), hb); if (i % 6 === 5) hr.add(new THREE.OctahedronGeometry(.32), M4(Math.sin(a) * R, 0, Math.cos(a) * R, a, [1, 2, 1]), hb); } };
    halo(6.2, .52, 48); this.haloA = new THREE.Mesh(hr.build(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .8, roughness: .45, emissive: '#7a3c10', emissiveIntensity: .10, envMapIntensity: 3 }));
    hr.p.length = hr.n.length = hr.u.length = hr.c.length = hr.s.length = 0; halo(4.5, .30, 36); this.haloB = new THREE.Mesh(hr.build(), this.haloA.material); const glow = new THREE.MeshBasicMaterial({ color: col('#ffb24a').multiplyScalar(1.7) }); this.haloA.add(new THREE.Mesh(new THREE.TorusGeometry(6.07, .035, 6, 90).rotateX(Math.PI / 2), glow)); this.haloB.add(new THREE.Mesh(new THREE.TorusGeometry(4.37, .03, 6, 80).rotateX(Math.PI / 2), glow)); this.haloA.position.y = 8.4; this.haloB.position.y = 9.6;
    // Ascuas que siguen a la cámara
    const eg = new THREE.BufferGeometry(), ep = [], rnd = mulberry(9), ne = [160, 380, 700][this.q]; for (let i = 0; i < ne; i++) ep.push(rnd(), rnd(), rnd()); eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
    this.embers = new THREE.Points(eg, additive(U, `${GLSL} varying vec3 c; void main(){ vec3 S = vec3(34., 12., 34.), p = position * S; p += vec3(sin(uTime * .3 + position.y * 30.) * 1.2, uTime * (.25 + position.x * .5) * (1. + uCollapse * 3.), cos(uTime * .23 + position.x * 40.) * 1.2);
      vec3 o = vec3(cameraPosition.x, 5.8, cameraPosition.z); p = mod(p - o + S * .5, S) + o - S * .5; vec4 m = viewMatrix * vec4(p, 1.); float d = -m.z; float tw = .5 + .5 * sin(uTime * (1. + position.z * 3.) + position.x * 50.);
      c = mix(mix(quadColor(p.xz), vec3(1.,.62,.25), .5), vec3(1.,.30,.08), uCollapse) * tw * smoothstep(17., 9., d) * smoothstep(.5, 2.2, d) * 1.7; gl_PointSize = clamp((.018 + .022 * position.y) * 900. / max(d, .5), 1.5, 9.); gl_Position = projectionMatrix * m; }`,
    'varying vec3 c; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * pow(max(1. - r, 0.), 1.6), 1.); }')); this.embers.material.fragmentShader = this.embers.material.fragmentShader.replace(GLSL, 'precision highp float;'); this.embers.frustumCulled = false;
    d.add(this.relic, this.relicRing, this.beams, this.vials, this.haloA, this.haloB, this.embers);
    for (const m of [this.relic, this.relicRing, this.vials]) { m.frustumCulled = false; m.count = 0; }
    this.haloA.castShadow = this.haloB.castShadow = false;
  }

  // ---------- Ronda ----------
  setWorld(world) {
    this._clearMaze(); this.world = world; const maze = world.maze, big = maze.game === 'maze', vigil = maze.game === 'vigil', { N, EDGE_COUNT, edgeId, edgeInfo, edgeWorld, edgeBetween, cellToWorld, idx, inGrid } = world.g, U = this.U, R = this.mazeRoot = new THREE.Group(); this.root.add(R);
    const wall = new Geo(), bone = new Geo(), shift = new Geo(), slot = new Geo(), curtain = new Geo(), barrier = new Geo(), metal = new Geo(), disc = new Geo(), portal = new Geo(), banner = new Geo();
    this._lightmap(big ? 640 : 512, big ? 150 : 88); this._shadow(big);
    const lights = this.lights = [], blood = col('#ff4a24'); // {x,z,y,s,c,i,r}
    const E = maze.edges, corner = TEAM_COLORS.map(col), gold = col(GOLD), nodeKind = new Uint8Array((N + 1) * (N + 1));
    // Muros
    for (let e = 0; e < EDGE_COUNT; e++) {
      const st = E[e]; if (!st) continue; const { dir, x, y } = edgeInfo(e); if (dir === 0 ? x >= N : y >= N) continue;
      const w = edgeWorld(e), a = y * (N + 1) + x, b = dir === 0 ? a + 1 : a + N + 1, k = st === WALL ? 1 : 2;
      nodeKind[a] |= k; nodeKind[b] |= k;
      if (st === WALL) wall.wall(w.x, w.z, w.axis, CELL - NODE * 2 + .06, WALL_PROF);
      else {
        const s = st === SHIFT_A ? 0 : 1; shift.sv = slot.sv = curtain.sv = s; shift.wall(w.x, w.z, w.axis, CELL - NODE * 2 + .04, SHIFT_PROF, .5);
        const h = (CELL - NODE * 2) / 2, t = .30, ax = w.axis === 'x', P = (u, v, y0 = .012) => (ax ? [w.x + u, y0, w.z + v] : [w.x + v, y0, w.z - u]);
        slot.quad(P(-h, t), P(h, t), P(h, -t), P(-h, -t), [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1]);
        curtain.quad(P(-h, 0), P(h, 0), P(h, 0, 4.4), P(-h, 0, 4.4), [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1]);
      }
    }
    // La Vigilia: alrededor de cada grieta, muro de verdad; el marco y las tablas son de render/vigil.js
    if (vigil) for (const c of maze.cracks) { const { dir, x, y } = edgeInfo(c.e), a = y * (N + 1) + x, ax = c.axis === 'x'; nodeKind[a] |= 1; nodeKind[dir === 0 ? a + 1 : a + N + 1] |= 1; for (const s of [-1, 1]) wall.wall(c.x + (ax ? s * 1.82 : 0), c.z + (ax ? 0 : s * 1.82), c.axis, 1.1, WALL_PROF); }
    for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) { const k = nodeKind[y * (N + 1) + x]; if (k) (k & 2 ? bone : wall).column((x - N / 2) * CELL, (y - N / 2) * CELL, NODE, NODE, NODE_PROF, .22, k & 2 ? .25 : 1 / WALL_H, k & 2 ? .25 : .1); }
    // Pilares, coberturas y fuego en lo alto
    const quad = (x, z) => corner[z < 0 ? (x < 0 ? 0 : 1) : x < 0 ? 3 : 2];
    for (const p of maze.props) {
      if (p.kind === 'pillar') { wall.column(p.x, p.z, p.w / 2, p.d / 2, PILLAR_PROF); const big = p.w > 1.5; brazier(metal, p.x, 4.6, p.z, big ? 1.5 : 1); lights.push({ x: p.x, z: p.z, y: 5.25 + (big ? .35 : 0), s: big ? 1.5 : 1.0, c: world.roomAt(p.x, p.z)?.startsWith('lair') ? blood : quad(p.x, p.z), i: big ? 2.3 : 1.7, r: big ? 12 : 9, up: 1 }); }
      else { wall.column(p.x, p.z, p.w / 2, p.d / 2, CRATE_PROF); }
    }
    // Apliques en los pasillos: misma órbita, mismo sitio en los cuatro cuadrantes
    const placed = []; const rotW = (o, n) => { let { x, z, nx, nz } = o; for (let i = 0; i < n; i++) { [x, z] = [-z, x]; [nx, nz] = [-nz, nx]; } return { x, z, nx, nz }; };
    const tryCell = (x, y, min) => {
      const c = cellToWorld(x, y); if (placed.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < min)) return;
      const opt = DIRS.filter(([dx, dy]) => { const nx = x + dx, ny = y + dy; const e = inGrid(nx, ny) ? edgeBetween(x, y, nx, ny) : dx ? edgeId(1, dx > 0 ? x + 1 : x, y) : edgeId(0, x, dy > 0 ? y + 1 : y); return !inGrid(nx, ny) || E[e] === WALL; });
      if (!opt.length) return; const [dx, dy] = opt[(x * 7 + y * 3) % opt.length], o = { x: c.x + dx * 1.86, z: c.z + dy * 1.86, nx: -dx, nz: -dy };
      for (let r = 0; r < (big || vigil ? 1 : 4); r++) { const q = rotW(o, r); placed.push(q); sconce(metal, q); lights.push({ ...q, y: 2.42, s: .62, c: Math.min(Math.abs(q.x), Math.abs(q.z)) < 2.6 ? gold : quad(q.x, q.z), i: 2.3, r: 10, orb: r }); }
    };
    const C = (N - 1) / 2;
    // El Super Maze no es simétrico y está más oscuro: menos fuegos, cada uno donde caiga
    if (big) for (const min of [13, 10.5]) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (x * 11 + y * 5) % N, b = (y * 7 + 3) % N; if (!maze.room[idx(a, b)]) tryCell(a, b, min); }
    if (vigil) {
      const busy = new Set([...maze.stations, ...maze.plinths, ...maze.cracks.map((c) => c.in)].map((s) => idx(...world.g.worldToCell(s.x, s.z)))); // ahí el muro ya cuenta algo
      for (const min of [9.8, 7.4]) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (x * 5 + y * 3) % N, b = (y * 7 + 2) % N; if (maze.room[idx(a, b)] !== '.' && !busy.has(idx(a, b))) tryCell(a, b, min); }
      for (const c of maze.cracks) lights.push({ x: c.out.x - c.nx, z: c.out.z - c.nz, y: 2, s: 0, c: blood, i: 2.4, r: 7 }); // los Perdidos llegan a contraluz
      for (const s of maze.stations) if (s.kind !== 'flame') lights.push({ x: s.x + s.nx * 0.6, z: s.z + s.nz * 0.6, y: 2, s: 0, c: s.kind === 'altar' ? col(PERKS[s.item].color) : gold, i: 1.5, r: 5 });
      { const f = maze.stations.find((s) => s.kind === 'flame'); lights.push({ x: f.x + f.nx, z: f.z + f.nz, y: 2, s: 0, c: gold, i: 2.6, r: 10 }); }
    }
    if (!big && !vigil) for (const y of [2, 4]) if (!maze.room[idx(C, y)]) tryCell(C, y, 5);
    if (!big && !vigil) for (const min of [9.5, 7.6]) for (let y = 0; y < N; y++) for (let x = 0; x <= C; x++) if (!maze.room[idx(x, y)] && (x < C || y < C)) tryCell(x, y, min);
    // Bóvedas: mosaico, estandartes y pebeteros
    const D = (x, z, r) => { const s = r; disc.quad([x - s, .02, z + s], [x + s, .02, z + s], [x + s, .02, z - s], [x - s, .02, z - s], [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1]); };
    maze.vaults.forEach((v, i) => {
      D(v.x, v.z, 3.6); const sx = Math.sign(v.x), sz = Math.sign(v.z);
      for (const o of [-2.4, 2.4]) { cloth(banner, v.x + o, v.z + sz * 4.68, 0, -sz); cloth(banner, v.x + sx * 4.68, v.z + o, -sx, 0); }
      const bx = v.x + sx * 3.9, bz = v.z + sz * 3.9; tripod(metal, bx, bz); lights.push({ x: bx, z: bz, y: 1.75, s: 1.05, c: corner[i], i: 3.6, r: 13 });
    });
    maze.shrines.forEach((s) => { D(s.x, s.z, 5.2); lights.push({ x: s.x, z: s.z, y: 2, s: 0, c: gold, i: 1.9, r: 9 }); });
    const H0 = maze.heart || { x: 0, z: 0 }; this.haloA.position.z = this.haloB.position.z = H0.z; this.haloA.position.x = this.haloB.position.x = H0.x;
    D(H0.x, H0.z, vigil ? 8.2 : 9.4); lights.push({ x: H0.x, z: H0.z, y: 3, s: 0, c: gold, i: 3.6, r: 14 });
    for (const l of maze.lairs || []) { D(l.x, l.z, 5.6); for (const s of [-1, 1]) { const x = l.x + s * 6, z = l.z + (l.i % 2 ? s : -s) * 6; tripod(metal, x, z); lights.push({ x, z, y: 1.75, s: 1.1, c: blood, i: 3.4, r: 13 }); } }
    // Puertas monumentales
    maze.gates.forEach((g, i) => {
      const ry = Math.atan2(g.nx, g.nz), F = (x, y, z, r2 = 0, s = 1, rx = 0, rz = 0) => M4(g.px, 0, g.pz, ry).multiply(M4(x, y, z, r2, s, rx, rz));
      gateFrame(bone, metal, F); portal.sv = i; portal.add(new THREE.CircleGeometry(2.42, 64), F(0, 2.95, -.45));
      for (const s of [-1, 1]) { const p = new THREE.Vector3(s * 5.6, 0, 1.2).applyMatrix4(F(0, 0, 0)); tripod(metal, p.x, p.z); lights.push({ x: p.x, z: p.z, y: 1.75, s: .95, c: gold, i: 2.6, r: 11 }); }
    });
    for (const e of maze.vaultDoors) { const w = edgeWorld(e), h = 2.2, ax = w.axis === 'x', P = (u, y) => (ax ? [w.x + u, y, w.z] : [w.x, y, w.z - u]); barrier.quad(P(-h, .02), P(h, .02), P(h, 4.2), P(-h, 4.2), [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1]); }

    const mk = (geo, mat, cast, recv, order = 0) => { const m = new THREE.Mesh(geo instanceof Geo ? geo.build() : geo, mat); m.castShadow = cast; m.receiveShadow = recv; m.renderOrder = order; m.matrixAutoUpdate = false; R.add(m); return m; };
    const wg = wall.build(); mk(wg, this.mat.pre, false, false, -10); mk(wg, this.mat.wall, true, true, 1);
    const sm = mk(shift, this.mat.shift, true, true, 0); sm.customDepthMaterial = this.mat.shiftDepth; sm.frustumCulled = false;
    mk(slot, this.mat.slot, false, true, 6); mk(bone, this.mat.bone, true, true, 0); mk(metal, this.mat.metal, false, true, 2);
    const fg = new Geo(), H = N * CELL / 2; fg.quad([-H, 0, H], [H, 0, H], [H, 0, -H], [-H, 0, -H], [0, 1, 0], [-H / 10, -H / 10], [H / 10, -H / 10], [H / 10, H / 10], [-H / 10, H / 10]); mk(fg, this.mat.floor, false, true, 5);
    // recortar el mosaico a un círculo sin coste: geometría circular ya basta visualmente gracias al borde oscuro
    mk(roundDiscs(disc), this.mat.disc, false, true, 4);
    this.curtain = mk(curtain, this.mat.curtain, false, false, 61); this.barrier = mk(barrier, this.mat.barrier, false, false, 62); mk(portal, this.mat.portal, false, false, 7); mk(banner, this.mat.banner, false, false, 8);
    // Llamas
    const fl = lights.filter((l) => l.s > 0), ig = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); ig.index = q.index; ig.setAttribute('position', q.attributes.position);
    ig.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(fl.flatMap((l) => [l.x, l.y, l.z, l.s])), 4)); ig.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(fl.flatMap((l) => { const c = l.c.clone().lerp(gold, .12); return [c.r, c.g, c.b]; })), 3)); ig.instanceCount = fl.length;
    const fm = mk(ig, this.mat.flame, false, false, 55); fm.frustumCulled = false;
    // Polvo de los muros móviles
    const dp = [], da = [], rnd = mulberry(3), per = [6, 14, 22][this.q]; for (const e of maze.shifters) { const w = edgeWorld(e); for (let i = 0; i < per; i++) { const u = (rnd() - .5) * 4.4, t = (rnd() < .5 ? -1 : 1) * .3; dp.push(w.axis === 'x' ? w.x + u : w.x + t, 0, w.axis === 'x' ? w.z + t : w.z + u); da.push(w.axis === 'x' ? 0 : Math.sign(t), rnd(), w.axis === 'x' ? Math.sign(t) : 0, rnd()); } }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('aD', new THREE.Float32BufferAttribute(da, 4));
    this.dustMat ||= new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: `attribute vec4 aD; uniform float uDust; varying float a; void main(){ float t = uDust; vec3 p = position + vec3(aD.x, 0., aD.z) * (1. - exp(-t * 2.4)) * (.4 + aD.y * 1.3); p.y = .1 + aD.w * 1.5 * (1. - exp(-t * 1.6)); vec4 m = viewMatrix * vec4(p, 1.); a = smoothstep(0., .12, t) * (1. - smoothstep(.5, 1.9, t)) * smoothstep(.4, 2., -m.z); gl_PointSize = min((.7 + t * .8) * (.6 + aD.y) * 620. / max(-m.z, .6), 260.); gl_Position = projectionMatrix * m; }`,
      fragmentShader: 'varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(.17,.16,.15, a * .26 * pow(max(1. - r, 0.), 1.4)); }' });
    this.dust = new THREE.Points(dg, this.dustMat); this.dust.frustumCulled = false; this.dust.renderOrder = 58; R.add(this.dust);

    this._bake(world);
    this.shift = world.shift; const p = world.shift % 2; U.uRise.value.set(p, 1 - p); U.uMix.value = p; U.uWarn.value.set(0, 0); this.dustT = 9; this.lockK = world.locked ? 1 : 0; this.gateK = 0; this.gate = -1; U.uAwake.value.set(0, 0, 0, 0); U.uGateP.value.w = 0; this.shadowDirty = true;
  }

  /** Mapa de luz de planta: por cada foco, visibilidad contra las aristas con 5 muestras (penumbra). Aprovecha la simetría de 90°. */
  _bake(world) {
    const E = world.maze.edges, { N, EDGE_COUNT, edgeId } = world.g, { LM, SPAN } = this, TEX = SPAN / LM, off = (N * CELL) / 2, sym = world.maze.game === 'classic', L4 = sym ? 4 : 1, LH = sym ? LM / 2 : LM;
    for (let st = 0; st < 2; st++) {
      const closed = new Uint8Array(EDGE_COUNT); for (let e = 0; e < EDGE_COUNT; e++) closed[e] = isClosed(E[e], st) ? 1 : 0;
      const blocked = (ax, az, bx, bz) => {
        ax = (ax + off) / CELL; az = (az + off) / CELL; bx = (bx + off) / CELL; bz = (bz + off) / CELL; const dx = bx - ax, dz = bz - az;
        for (let k = Math.floor(Math.min(ax, bx)) + 1, K = Math.max(ax, bx); k < K; k++) { const y = Math.floor(az + dz * (k - ax) / dx); if (y >= 0 && y < N && k >= 0 && k <= N && closed[(N + 1) * (N + 1) + y * (N + 1) + k]) return true; }
        for (let k = Math.floor(Math.min(az, bz)) + 1, K = Math.max(az, bz); k < K; k++) { const x = Math.floor(ax + dx * (k - az) / dz); if (x >= 0 && x < N && k >= 0 && k <= N && closed[k * (N + 1) + x]) return true; }
        return false;
      };
      const acc = this.lmAcc[st]; acc.fill(0);
      const J = [[0, 0], [.22, .1], [-.2, .16], [.06, -.24]];
      const splat = (l, copies) => {
        const r = l.r, i0 = Math.max(0, Math.floor((l.x - r + SPAN / 2) / TEX)), i1 = Math.min(LM - 1, Math.ceil((l.x + r + SPAN / 2) / TEX)), j0 = Math.max(0, Math.floor((l.z - r + SPAN / 2) / TEX)), j1 = Math.min(LM - 1, Math.ceil((l.z + r + SPAN / 2) / TEX));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = (i + .5) * TEX - SPAN / 2, z = (j + .5) * TEX - SPAN / 2, dx = x - l.x, dz = z - l.z, d2 = dx * dx + dz * dz; if (d2 > r * r) continue;
          let v = 0; if (l.up) v = blocked(l.x, l.z, x, z) ? 0 : 4; else for (let q = 0; q < 4; q++) if (!blocked(l.x + J[q][0], l.z + J[q][1], x, z)) v++; if (!v) continue;
          const f = 1 - d2 / (r * r), k = l.i * v * .25 * f * f / (1 + d2 / 5.5);
          let a = i, b = j; for (const c of copies) { const o = (b * LM + a) * 3; acc[o] += c.r * k; acc[o + 1] += c.g * k; acc[o + 2] += c.b * k; const t = a; a = LM - 1 - b; b = t; }
        }
      };
      const warm = col('#ffd9a8'), mixC = (c) => c.clone().lerp(warm, .16);
      const L = this.lights; for (let i = 0; i < L.length;) { if (L[i].x === 0 && L[i].z === 0) { splat(L[i], [mixC(L[i].c)]); i++; continue; }
        // los cuatro giros son consecutivos en props y apliques; en salas se comprueba
        const a = L[i], four = [L[i], L[i + 1], L[i + 2], L[i + 3]], ok = four.every((q, n) => { if (!q) return false; let x = a.x, z = a.z; for (let m = 0; m < n; m++) [x, z] = [-z, x]; return Math.abs(q.x - x) + Math.abs(q.z - z) < .05; });
        if (ok) { splat(a, four.map((q) => mixC(q.c))); i += 4; } else { splat(a, [mixC(a.c)]); i++; } }
      // Distancia a muros, postes y objetos: oclusión e incrustaciones del suelo
      const dist = this.dist[st], h = CELL / 2;
      for (let j = 0; j < LH; j++) for (let i = 0; i < LH; i++) { // un cuarto; el resto son giros
        const x = (i + .5) * TEX - SPAN / 2, z = (j + .5) * TEX - SPAN / 2; let cx = Math.floor((x + off) / CELL), cy = Math.floor((z + off) / CELL); if (cx < 0 || cy < 0 || cx >= N || cy >= N) continue;
        const lx = x + off - cx * CELL, lz = z + off - cy * CELL; let d = 9;
        if (closed[edgeId(1, cx, cy)]) d = Math.min(d, lx - .25); if (closed[edgeId(1, cx + 1, cy)]) d = Math.min(d, CELL - lx - .25); if (closed[edgeId(0, cx, cy)]) d = Math.min(d, lz - .25); if (closed[edgeId(0, cx, cy + 1)]) d = Math.min(d, CELL - lz - .25);
        const nx = lx > h ? CELL - lx : lx, nz = lz > h ? CELL - lz : lz, X = cx + (lx > h ? 1 : 0), Y = cy + (lz > h ? 1 : 0);
        if ((X < N && closed[edgeId(0, X, Y)]) || (X > 0 && closed[edgeId(0, X - 1, Y)]) || (Y < N && closed[edgeId(1, X, Y)]) || (Y > 0 && closed[edgeId(1, X, Y - 1)])) d = Math.min(d, Math.hypot(Math.max(0, nx - .25), Math.max(0, nz - .25)));
        for (const p of world.propGrid[cy * N + cx]) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(x - p.x) - p.w / 2), Math.max(0, Math.abs(z - p.z) - p.d / 2)));
        for (let r = 0, a = i, b = j; r < L4; r++) { dist[b * LM + a] = d; const t = a; a = LM - 1 - b; b = t; }
      }
      const out = this.lmData[st]; for (let i = 0, o = 0, a = 0; i < LM * LM; i++, o += 4, a += 3) { out[o] = Math.min(255, Math.sqrt(acc[a] / LMAX) * 255); out[o + 1] = Math.min(255, Math.sqrt(acc[a + 1] / LMAX) * 255); out[o + 2] = Math.min(255, Math.sqrt(acc[a + 2] / LMAX) * 255); out[o + 3] = Math.max(0, Math.min(255, dist[i] / DMAX * 255)); }
      this.lmTex[st].needsUpdate = true;
    }
  }
  /** Luz ambiente de color en un punto (para iluminar el arma). */
  sample(x, z, out) {
    const { LM, SPAN } = this, TEX = SPAN / LM, i = Math.max(0, Math.min(LM - 1, ((x + SPAN / 2) / TEX) | 0)), j = Math.max(0, Math.min(LM - 1, ((z + SPAN / 2) / TEX) | 0)), a = this.lmAcc[this.shift % 2], o = (j * LM + i) * 3;
    return out.setRGB(a[o], a[o + 1], a[o + 2]);
  }

  event(e) {
    if (e.t === 'gate') this.flash = 1;
    if (e.t === 'collapse') this.flash = .7;
    if (e.t === 'shift') this.dustT = 0;
  }

  update(V) {
    const { S, world, dt } = V, U = this.U, t = (this.time += dt); U.uTime.value = t % 3600; if (!this.world) return;
    // Muros móviles
    if (world.shift !== this.shift) { this.shift = world.shift; if (this.dustT > .3) this.dustT = 0; }
    const p = this.shift % 2, r = U.uRise.value, step = dt / .8, nx = r.x + Math.max(-step, Math.min(step, p - r.x)), ny = r.y + Math.max(-step, Math.min(step, 1 - p - r.y)), moving = nx !== r.x || ny !== r.y;
    r.set(nx, ny); U.uShake.value.set(moving ? 1 : 0, moving ? 1 : 0); U.uMix.value = smooth(0, 1, r.x); if (moving) this.shadowDirty = true;
    const warn = S.phase === 'live' && S.shiftIn <= RULES.shiftWarn && S.shiftIn > 0 && !moving ? (.45 + .55 * Math.pow(.5 + .5 * Math.sin(t * (6 + (RULES.shiftWarn - S.shiftIn) * 1.8)), 2)) * Math.min(1, (RULES.shiftWarn - S.shiftIn) * 3 + .2) : moving ? .7 : 0;
    U.uWarn.value.set(warn, warn); if (warn && !moving && S.shiftIn < 1.2) U.uShake.value.set(.4 * r.x, .4 * r.y); this.curtain.visible = warn > 0;
    this.dustT += dt; U.uDust.value = this.dustT; this.dust.visible = this.dustT < 1.95;
    this.lockK = damp(this.lockK, world.locked ? 1 : 0, world.locked ? 9 : 5, dt); U.uLock.value = this.lockK; this.barrier.visible = this.lockK > .01;
    // Puerta
    const gate = world.maze.game === 'maze' ? 0 : S.gate; // la única salida siempre brilla: basta con encontrarla
    if (gate !== this.gate) { this.gate = gate; this.gateK = 0; if (gate < 0) U.uAwake.value.set(0, 0, 0, 0); }
    if (this.gate >= 0) { this.gateK = Math.min(1, this.gateK + dt / 1.6); const g = world.maze.gates[this.gate]; U.uAwake.value.setComponent(this.gate, smooth(0, 1, this.gateK)); U.uGateP.value.set(g.px + g.nx * 1.2, 2.9, g.pz + g.nz * 1.2, smooth(.2, 1, this.gateK) * (1 + .07 * Math.sin(t * 5))); } else U.uGateP.value.w = 0;
    let ex = 0; for (const q of S.players) if (q.extract > 0) ex = 1; U.uExtract.value = damp(U.uExtract.value, ex, 4, dt);
    // Colapso
    this.collapseK = damp(this.collapseK, S.collapse > 0 ? Math.min(1, .75 + S.collapse * .12) : 0, .9, dt); const k = U.uCollapse.value = this.collapseK < .002 ? 0 : this.collapseK; this.flash = Math.max(0, this.flash - dt * 1.2); U.uFlash.value = this.flash * this.flash;
    U.uFogC.value.set('#0d1626').lerp(this._cr ||= col('#1c0806'), k); this.moon.color.set('#c3d4ff').lerp(this._cm ||= col('#ff8d62'), k * .85); this.moon.intensity = this.moonI + this.flash * 4; this.hemi.color.set('#8fa9da').lerp(this._ch ||= col('#d98a78'), k * .8); U.uLight.value = 1 + k * .15 * Math.sin(t * 7);
    this.skyFollow.position.set(V.cam.x, 0, V.cam.z);
    // Sigilos y haces
    const m = this._m ||= new THREE.Matrix4(), qt = this._q ||= new THREE.Quaternion(), pos = this._p ||= new THREE.Vector3(), scl = this._s ||= new THREE.Vector3(), up = this._u ||= new THREE.Vector3(0, 1, 0); let n = 0, b = 0;
    const beam = (x, y, z, w, c, i) => { const P = this.beamP.array, K = this.beamC.array; P[b * 4] = x; P[b * 4 + 1] = y; P[b * 4 + 2] = z; P[b * 4 + 3] = w; K[b * 3] = c.r * i; K[b * 3 + 1] = c.g * i; K[b * 3 + 2] = c.b * i; b++; };
    for (const s of S.sigils) { if (s.by !== null && s.by !== undefined) continue; const y = 1.45 + Math.sin(t * 1.4 + s.id) * .1, big = s.x === 0 && s.z === 0 ? 1.2 : 1; pos.set(s.x, y, s.z); scl.setScalar(.72 * big);
      this.relic.setMatrixAt(n, m.compose(pos, qt.setFromAxisAngle(up, t * 1.1 + s.id), scl)); this.relicRing.setMatrixAt(n, m.compose(pos, qt.setFromAxisAngle(up, -t * .7 + s.id), scl)); n++; beam(s.x, 2.2, s.z, .55, U.uGold.value, 1.0); }
    this.relic.count = this.relicRing.count = n; this.relic.instanceMatrix.needsUpdate = this.relicRing.instanceMatrix.needsUpdate = true;
    for (const q of S.players) if (q.marked && q.alive && q !== V.me && b < 9) beam(q.x, 2.1, q.z, .7, (this._pc ||= {})[playerColor(S, q)] ||= col(playerColor(S, q)), 1.8);
    if (S.gate >= 0) { const g = world.maze.gates[S.gate]; beam(g.px, 5.6, g.pz, 2.6, this._gc ||= col('#ffdf9e'), 1.0 * this.gateK); }
    this.beams.geometry.instanceCount = b; this.beams.visible = b > 0; this.beamP.needsUpdate = this.beamC.needsUpdate = true;
    n = 0; for (const v of S.pickups) { if (!v.up || n >= 16) continue; pos.set(v.x, .85 + Math.sin(t * 2 + v.id) * .06, v.z); this.vials.setMatrixAt(n++, m.compose(pos, qt.setFromAxisAngle(up, t * 1.4 + v.id), scl.setScalar(1.15))); } this.vials.count = n; this.vials.instanceMatrix.needsUpdate = true;
    this.haloA.rotation.set(Math.sin(t * .2) * .07, t * .10, Math.cos(t * .17) * .07); this.haloB.rotation.set(Math.cos(t * .23) * .12, -t * .16, Math.sin(t * .19) * .12);
  }

  /** Muestra lo oculto mientras se compilan los shaders, para que nada dé un tirón en plena partida. */
  showAll(on) { for (const m of [this.curtain, this.barrier, this.dust, this.beams]) if (m) { if (on) { m.userData.v = m.visible; m.visible = true; } else m.visible = m.userData.v; } }

  /** Sombras estáticas: se redibujan solo cuando algo del laberinto se mueve, y sin personajes. */
  renderShadow(camera) {
    if (!this.shadowDirty || !this.moon.castShadow) { this.shadowDirty = false; return; }
    this.shadowDirty = false; const hide = []; for (const c of this.scene.children) if (c !== this.root && c.visible) { c.visible = false; hide.push(c); } this.dyn.visible = this.far.visible = false;
    const rt = this._tiny ||= new THREE.WebGLRenderTarget(1, 1), old = this.renderer.getRenderTarget(); this.renderer.shadowMap.needsUpdate = true; this.renderer.setRenderTarget(rt); this.renderer.render(this.scene, camera); this.renderer.setRenderTarget(old);
    for (const c of hide) c.visible = true; this.dyn.visible = this.far.visible = true;
  }

  _clearMaze() { if (!this.mazeRoot) return; this.root.remove(this.mazeRoot); this.mazeRoot.traverse((o) => o.geometry?.dispose()); this.mazeRoot = null; }
  dispose() {
    this._clearMaze(); this.scene.remove(this.root); this.root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); for (const m of Object.values(this.mat)) m.dispose(); this.dustMat?.dispose();
    this.tex.dispose(); this.cubeRT.dispose(); this.envRT.dispose(); this.lmTex.forEach((t) => t.dispose()); this._tiny?.dispose(); this.moon.shadow.map?.dispose(); if (this.scene.environment === this.envMap) this.scene.environment = null;
  }
}

function mulberry(a) { return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- Piezas ----------
const BRONZE = col('#8a5a2a'), OLD_GOLD = col('#d39a45'), IRON = col('#2b2622');
function bowl(m, x, y, z, s) { m.add(new THREE.LatheGeometry([[.03, 0], [.12, .02], [.26, .14], [.30, .24], [.27, .25], [.0, .16]].map(([a, b]) => new THREE.Vector2(a * s, b * s)), 10), M4(x, y, z), BRONZE); m.add(new THREE.TorusGeometry(.295 * s, .022 * s, 5, 16), M4(x, y + .245 * s, z, 0, 1, Math.PI / 2), OLD_GOLD); }
function sconce(m, o) { const x = o.x, z = o.z, ry = Math.atan2(o.nx, o.nz); m.add(new THREE.BoxGeometry(.24, .78, .06), M4(x - o.nx * .36, 2.02, z - o.nz * .36, ry), BRONZE); m.add(new THREE.BoxGeometry(.32, .07, .09), M4(x - o.nx * .36, 2.40, z - o.nz * .36, ry), OLD_GOLD); m.add(new THREE.BoxGeometry(.05, .05, .36), M4(x - o.nx * .18, 1.98, z - o.nz * .18, ry), IRON); bowl(m, x, 1.98, z, .82); }
function brazier(m, x, y, z, s) { m.add(new THREE.CylinderGeometry(.22 * s, .34 * s, .22 * s, 8), M4(x, y + .11 * s, z), BRONZE); bowl(m, x, y + .2 * s, z, 1.7 * s); }
function tripod(m, x, z) { for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; m.add(new THREE.CylinderGeometry(.025, .035, 1.25, 6), M4(x + Math.sin(a) * .2, .6, z + Math.cos(a) * .2, a, 1, -.18), BRONZE); } m.add(new THREE.TorusGeometry(.19, .018, 5, 14), M4(x, .62, z, 0, 1, Math.PI / 2), OLD_GOLD); bowl(m, x, 1.12, z, 1.45); }
function cloth(b, x, z, nx, nz) { b.add(new THREE.PlaneGeometry(1.35, 2.7, 3, 10), M4(x, 2.35, z, Math.atan2(nx, nz)), null); }
function roundDiscs(d) { // cada cuadrado se convierte en disco de 48 lados
  const g = new Geo(); for (let i = 0; i < d.p.length; i += 18) { const x0 = d.p[i], x1 = d.p[i + 3], z0 = d.p[i + 2], z1 = d.p[i + 8], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = (x1 - x0) / 2; for (let k = 0; k < 48; k++) for (const [q, s] of [[0, 0], [k, 1], [k + 1, 1]]) { const a = q / 48 * TAU, c = Math.cos(a) * s, n = Math.sin(a) * s; g.vert(cx + c * r, .02, cz - n * r, 0, 1, 0, .5 + c * .5, .5 + n * .5); } } return g;
}
function gateFrame(bone, metal, F) {
  const box = (w, h, d, x, y, z, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)); u.setXY(i, ((nx > .5 ? p.getZ(i) : p.getX(i)) + x) / 4, ((ny > .5 ? p.getZ(i) : p.getY(i)) + y) / 4); } bone.add(g, F(x, y, z, 0, 1, 0, rz), null); };
  // Pilonos escalonados y dintel
  for (const s of [-1, 1]) { box(1.5, 1.1, 1.5, s * 3.75, .55, -.45); box(1.15, 5.8, 1.15, s * 3.75, 3.6, -.5); box(1.45, .5, 1.4, s * 3.75, 6.7, -.5); box(.85, 1.7, .85, s * 3.75, 7.8, -.5); box(.5, 1.1, .5, s * 3.75, 9.2, -.5); metal.add(new THREE.OctahedronGeometry(.42), F(s * 3.75, 10.2, -.5, 0, [.7, 1.4, .7]), OLD_GOLD); for (const y of [1.25, 3.4, 5.6]) metal.add(new THREE.BoxGeometry(1.24, .10, 1.24), F(s * 3.75, y, -.5), OLD_GOLD); }
  // Anillo de dovelas
  for (let i = 0; i < 20; i++) { const a = (i + .5) / 20 * TAU, k = i % 5 === 2; const c = Math.cos(a), s = Math.sin(a); if (2.95 + s * 2.9 < .1) continue; const g = new THREE.BoxGeometry(.62 + (k ? .22 : 0), .90, k ? 1.05 : .85), u = g.attributes.uv; for (let q = 0; q < u.count; q++) u.setXY(q, u.getX(q) * .2 + i * .21, u.getY(q) * .22); bone.add(g, F(c * 2.88, 2.95 + s * 2.88, -.45, 0, 1, 0, a), null); }
  metal.add(new THREE.TorusGeometry(2.46, .07, 8, 72), F(0, 2.95, 0), OLD_GOLD); metal.add(new THREE.TorusGeometry(3.30, .05, 8, 72), F(0, 2.95, -.02), OLD_GOLD);
  box(6.4, .75, 1.0, 0, 6.75, -.5); box(4.2, .6, .9, 0, 7.4, -.5); box(2.2, .6, .8, 0, 7.95, -.5);
  // Cuernos de consagración: silueta reconocible sobre los muros
  for (const s of [-1, 1]) { const g = new THREE.TorusGeometry(1.5, .20, 8, 20, 1.75); metal.add(g, F(s * .15, 8.35, -.5, s < 0 ? Math.PI : 0, 1, 0, -.25), OLD_GOLD); }
  metal.add(new THREE.OctahedronGeometry(.5), F(0, 8.9, -.5, 0, [.8, 1.3, .8]), OLD_GOLD);
}
/** Cuatro colosos tras el anfiteatro, uno por punto cardinal: también orientan. aS=1 marca lo que brilla. */
function colossus(g, i) {
  const a = i * Math.PI / 2, R = 215, base = M4(Math.sin(a) * R, -6, -Math.cos(a) * R, -a, 1);
  const A = (geo, x = 0, y = 0, z = 0, s = 1, ry = 0, rx = 0, rz = 0, glow = 0) => { g.sv = glow; g.add(geo, base.clone().multiply(M4(x, y, z, ry, s, rx, rz)), null); g.sv = 0; };
  // Torneado con pliegues: [radio, altura, hondura del pliegue]
  const lathe = (prof, folds, seg = 72, phase = 0) => { const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg), p = geo.attributes.position, n = prof.length; for (let q = 0; q < p.count; q++) { const d = prof[q % n][2] || 0, x = p.getX(q), z = p.getZ(q), t = Math.atan2(z, x), k = 1 + d * (Math.sin(t * folds + phase + prof[q % n][1] * .02) * .6 + Math.sin(t * folds * 2.3 + 1) * .4); p.setX(q, x * k); p.setZ(q, z * k); } geo.computeVertexNormals(); return geo; };
  // Miembro: tubo que se afina a lo largo de una curva
  const limb = (pts, rad, seg = 20) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), geo = new THREE.TubeGeometry(c, seg, 1, 10), p = geo.attributes.position, P = new THREE.Vector3(); for (let q = 0; q < p.count; q++) { const t = Math.floor(q / 11) / seg, f = t * (rad.length - 1), j = Math.min(rad.length - 2, Math.floor(f)), r = rad[j] + (rad[j + 1] - rad[j]) * (f - j); c.getPointAt(t, P); p.setXYZ(q, P.x + (p.getX(q) - P.x) * r, P.y + (p.getY(q) - P.y) * r, P.z + (p.getZ(q) - P.z) * r); } geo.computeVertexNormals(); return geo; };
  const sph = (r) => new THREE.SphereGeometry(r, 20, 16), flat = [1, 1, .68];
  A(lathe([[31, 0, .09], [27, 18, .10], [21, 44, .09], [16.5, 62, .05], [15.5, 66, .02]], 17), 0, 0, 0, flat); // túnica
  A(lathe([[16.6, 64], [17, 66], [17, 69], [16, 70]], 1), 0, 0, 0, flat); // cinto
  A(lathe([[14.5, 69, .03], [17, 80, .03], [20, 90, .02], [19, 96, .01], [12, 101], [6, 104], [5.6, 110]], 9), 0, 0, 0, [1, 1, .62]); // torso
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) A(new THREE.SphereGeometry(9.5 - k * 1.1, 18, 8, 0, TAU, 0, 1.45), s * (18 + k * 2.4), 91 - k * 4.2, 0, [1, .85, 1], 0, 0, -s * (.35 + k * .2)); // hombreras escalonadas
  A(lathe([[24, 0, .12], [23, 40, .12], [19, 80, .05], [15, 97, .02]], 11, 40), 0, 0, -8, [1.12, 1, .5]); // capa
  const arm = (s, el, ha) => { A(limb([[s * 20, 90, 0], el, ha], [6.6, 5.4, 4.2, 3.4])); A(sph(4.4), ...ha); };
  if (i === 0) { // Minotauro sobre su hacha
    A(sph(9), 0, 113, 1, [.95, 1.05, 1.05]); A(limb([[0, 113, 6], [0, 109, 13], [0, 105, 17]], [7, 5.6, 4.6])); A(sph(4.9), 0, 105, 17, [1.1, .8, .8]);
    for (const s of [-1, 1]) { A(limb([[s * 6, 118, 0], [s * 17, 120, 1], [s * 26, 128, 2], [s * 25, 141, 4], [s * 20, 148, 6]], [3.6, 3.3, 2.7, 1.7, .15], 28)); A(limb([[s * 8, 114, -1], [s * 15, 111, 0]], [2.6, .4])); A(sph(1.25), s * 4.1, 114.5, 9.6, [1.3, .7, .7], 0, 0, s * .3, 1); arm(s, [s * 25, 70, 8], [s * 3.5, 60, 19]);
      const ax = new THREE.Shape(); ax.moveTo(0, 5); ax.quadraticCurveTo(10, 6, 23, 18); ax.quadraticCurveTo(30, 0, 23, -18); ax.quadraticCurveTo(10, -6, 0, -5); A(new THREE.ExtrudeGeometry(ax, { depth: 2.4, bevelEnabled: true, bevelSize: .8, bevelThickness: 1, bevelSegments: 1 }), 0, 24, 18, 1, s < 0 ? Math.PI : 0); } A(new THREE.CylinderGeometry(1.7, 1.7, 66, 10), 0, 32, 19);
  } else if (i === 1) { // Dédalo encapuchado, con el compás en alto
    A(lathe([[13, 98, .04], [12, 106, .03], [11.5, 114, .02], [9.5, 121], [5, 127], [.2, 132]], 8), 0, 0, -1.5, [1, 1, 1.05]); A(sph(7.4), 0, 113, 6.5, [.8, 1.1, .7]); for (const s of [-1, 1]) A(sph(1), s * 2.7, 114.5, 11.4, [1.3, .6, .6], 0, 0, 0, 1); A(limb([[0, 109, 9], [0, 101, 11], [0, 91, 10]], [5, 4.4, .4]));
    arm(-1, [-32, 84, 8], [-34, 118, 14]); arm(1, [27, 70, 6], [14, 66, 17]); A(sph(3), -34, 142, 14); for (const s of [-1, 1]) A(limb([[-34, 142, 14], [-34 + s * 7, 118, 14], [-34 + s * 14, 90, 14]], [1.7, 1.4, .2])); A(new THREE.TorusGeometry(8.6, .6, 6, 30, Math.PI), -34, 116, 14, 1, 0, 0, Math.PI, 1);
  } else if (i === 2) { // Ariadna alza el ovillo de luz
    A(sph(8), 0, 113, 1.5, [.88, 1.15, .95]); A(lathe([[9.4, 98, .05], [9.6, 108, .05], [9, 117, .04], [5, 122], [.2, 123]], 13), 0, 0, -3, [1, 1, .9]); A(new THREE.TorusGeometry(8.3, .7, 6, 30), 0, 118, 0, 1, 0, 1.35, 0, 1);
    arm(1, [27, 110, 5], [24, 138, 9]); arm(-1, [-27, 72, 6], [-15, 62, 17]); A(sph(6.4), 25, 149, 9, 1, 0, 0, 0, 1); for (const t of [0, 1, 2]) A(new THREE.TorusGeometry(9.5, .55, 6, 40), 25, 149, 9, 1, t * 1.1, .5 + t); A(limb([[24, 141, 11], [20, 110, 18], [4, 80, 18], [-14, 63, 19]], [.5, .5, .5, .5], 40), 0, 0, 0, 1, 0, 0, 0, 1);
  } else { // El coloso caído: sin cabeza ni brazo, aún en guardia
    A(lathe([[7, 102, .25], [5, 106, .4], [.3, 108]], 5, 20)); A(limb([[-20, 90, 0], [-27, 80, 2], [-28, 74, 2]], [6.6, 5.6, 5])); arm(1, [31, 76, 8], [31, 84, 20]); A(new THREE.CylinderGeometry(1.5, 1.5, 158, 10), 31, 78, 21); A(new THREE.ConeGeometry(4.6, 24, 4), 31, 168, 21, [1, 1, .4], 0, 0, 0, 1);
    A(new THREE.CylinderGeometry(25, 25, 3, 36), -24, 32, 20, 1, 0, 1.42); A(new THREE.TorusGeometry(19, 1.1, 6, 40), -24, 32, 22, 1, 0, -.15); A(new THREE.TorusGeometry(9, 1.1, 6, 30), -24, 32, 22.3, 1, 0, -.15);
  }
}
