// Vestíbulo: el competidor elegido posa en un pedestal. Un único contexto WebGL propio con fondo transparente.
import * as THREE from 'three';
import { CharRig } from './characters.js';
import { Sculpt, mat, lathe, ring, rbox, bodyMaterial, lookUniforms, GLSL_NOISE } from './sculpt.js';
import { CHARS } from '../core/config.js';

const GUN = { vesper: 'wasp', brann: 'thunder', iria: 'pulse', kite: 'wasp', mora: 'needle', nox: 'pulse' };
export class CharStage {
  constructor(canvas) {
    this.canvas = canvas; this.rigs = {}; this.cur = null; this.active = false; this.set = false; this.raf = 0; this.t = 0; this.last = 0; this.want = null;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setClearColor(0, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const s = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(26, 1, 0.1, 40); this.cam.position.set(0, 1.18, -5.3); this.cam.lookAt(0, 0.93, 0);
    s.add(new THREE.HemisphereLight('#7f93b8', '#3b2618', 0.55));
    const key = new THREE.DirectionalLight('#ffd9ac', 3.1); key.position.set(2.6, 3.6, -3.4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 2.4, bottom: -1, near: 0.5, far: 10 }); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.015; s.add(key, key.target); key.target.position.set(0, 0.9, 0);
    this.rimA = new THREE.SpotLight('#ffffff', 60, 12, 0.6, 0.7); this.rimA.position.set(-2.6, 2.8, 2.6); this.rimA.target.position.set(0, 1, 0); s.add(this.rimA, this.rimA.target);
    this.rimB = new THREE.SpotLight('#9fc2ff', 34, 12, 0.6, 0.7); this.rimB.position.set(2.8, 1.8, 2.4); this.rimB.target.position.set(0, 1, 0); s.add(this.rimB, this.rimB.target);
    // pedestal
    this.pu = lookUniforms(); const S = new Sculpt(), st = mat('#37312e', 0.05, 0.62), gold = mat('#c4954a', 0.95, 0.32);
    S.add(lathe([[0.001, 0], [0.7, 0], [0.715, -0.012], [0.72, -0.075], [0.76, -0.09], [0.79, -0.1], [0.8, -0.2], [0.86, -0.22], [0.87, -0.34], [0.001, -0.34]], 72, 1, 1, 0), st);
    S.add(ring(0.722, 0.009, 90), gold, null, { p: [0, -0.012, 0], r: [Math.PI / 2, 0, 0] }); S.add(ring(0.8, 0.007, 90), gold, null, { p: [0, -0.1, 0], r: [Math.PI / 2, 0, 0] }); S.add(ring(0.62, 0.0045, 90), mat('#ffffff', 0, 0.4, 2.2, 1), null, { p: [0, 0.001, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.4] });
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; S.add(rbox(i % 6 ? 0.012 : 0.03, 0.006, 0.05, 0.002), i % 6 ? gold : mat('#ffffff', 0, 0.4, 2.2, 1), null, { p: [Math.sin(a) * 0.665, 0.001, Math.cos(a) * 0.665], r: [0, a, 0] }); }
    this.plinth = new THREE.Mesh(S.build(0.03), bodyMaterial(this.pu)); this.plinth.receiveShadow = true; this.turn = new THREE.Group(); this.turn.add(this.plinth); s.add(this.turn);
    // haz de luz y motas
    this.beamU = { uC: { value: new THREE.Color() }, uT: { value: 0 } };
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.4), new THREE.ShaderMaterial({ uniforms: this.beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 v; uniform vec3 uC; uniform float uT; ${GLSL_NOISE} void main(){ vec2 p=(v-vec2(.5,.42))*vec2(2.,1.7); float d=length(p); float n=vn(vec3(v*5.,uT*.15))*.6+vn(vec3(v*11.,uT*.2+4.))*.4; float a=smoothstep(1.,.0,d); gl_FragColor=vec4(uC*a*a*(.25+.6*n)*.55, a*a*.2*n); }` }));
    beam.position.set(0, 1.2, 1.5); beam.rotation.y = Math.PI; s.add(beam);
    const n = 70, p = new Float32Array(n * 3), q = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 2.8; p[i * 3 + 1] = Math.random() * 2.4; p[i * 3 + 2] = (Math.random() - 0.5) * 2; q[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(q, 1));
    s.add(new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float s; varying float a; uniform float uT; void main(){ vec3 p=position; p.y=mod(p.y+uT*(.04+.09*s),2.4); p.x+=sin(uT*.4+s*30.)*.1; a=(.4+.6*sin(uT*(1.+s)+s*40.))*smoothstep(0.,.3,p.y)*smoothstep(2.4,1.8,p.y); vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=(6.+14.*s)/-m.z*2.; }',
      fragmentShader: 'varying float a; uniform vec3 uC; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4((uC*.6+.4)*max(0.,a)*pow(max(0.,1.-d),2.),0.); }' })));
    this.loop = this.loop.bind(this); this.resize();
  }
  show(id) {
    if (!CHARS[id] || this.cur === id) return;
    this.cur = id; const c = CHARS[id].color; this.beamU.uC.value.set(c); this.rimA.color.set(c).lerp(new THREE.Color('#ffffff'), 0.25); this.pu.uAcc.value.set(c);
    if (!this.rigs[id]) { const r = this.rigs[id] = new CharRig(id, { silhouette: false }); r.pose = 'hero'; r.setWeapon(GUN[id]); r.u.uAcc.value.set(c); r.u.uRim.value = 0.3; this.turn.add(r.root); for (let i = 0; i < 20; i++) r.update(STILL, 0.05); }
    for (const k in this.rigs) this.rigs[k].root.visible = k === id;
    this.turn.rotation.y = -0.45;
    // Suele crearse con el vestíbulo ya abierto: arranca solo salvo que alguien lo haya parado
    if (!this.active && !this.set) this.setActive(true);
    this.in = this.active ? 1 : 0; if (!this.active) this.render(0);
  }
  setActive(on) {
    this.set = true; on = !!on; if (on === this.active) return; this.active = on; cancelAnimationFrame(this.raf);
    if (on) { this.resize(); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  }
  resize() {
    const w = this.canvas.clientWidth || this.canvas.width || 1, h = this.canvas.clientHeight || this.canvas.height || 1; this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.fov = w / h < 0.62 ? 26 * 0.62 / (w / h) : 26; this.cam.updateProjectionMatrix();
  }
  loop(now) { if (!this.active) return; this.raf = requestAnimationFrame(this.loop); const c = this.canvas, pr = this.r.getPixelRatio(); if (c.clientWidth && Math.abs(c.width - Math.floor(c.clientWidth * pr)) > 1 || c.clientHeight && Math.abs(c.height - Math.floor(c.clientHeight * pr)) > 1) this.resize(); this.render(Math.max(0, Math.min(0.05, (now - this.last) / 1000))); this.last = now; }
  render(dt) {
    this.t += dt; this.beamU.uT.value = this.t; const rig = this.rigs[this.cur];
    // giro lento que se demora de frente
    this.turn.rotation.y += dt * (0.22 + 0.3 * (0.5 - 0.5 * Math.cos(this.turn.rotation.y)));
    if (rig) { this.in = Math.max(0, (this.in || 0) - dt * 1.7); rig.u.uDis.value = this.in * this.in; rig.update(STILL, dt); }
    this.r.render(this.scene, this.cam);
  }
  dispose() { this.setActive(false); this.r.dispose(); }
}
const STILL = { vx: 0, vz: 0, yaw: 0, pitch: 0, air: false, ads: false, reloading: false };
