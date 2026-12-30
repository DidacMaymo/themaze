// Orquestador del render: escena, cámara, segunda pasada para el arma, resplandor, tono final y paseo del menú.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { World } from '../core/world.js';
import { generateMaze } from '../core/maze.js';
import { Environment } from './environment.js';
import { Actors } from './actors.js';
import { VigilScene } from './vigil.js';
import { Monsters } from './mobs.js';
import { ViewModel } from './viewmodel.js';
import { Fx } from './fx.js';

const QUALITY = {
  low: { pr: 1, scale: .85, samples: 0, bloom: 0, grain: 0 },
  medium: { pr: 1, scale: 1, samples: 4, bloom: .5, grain: 1 },
  high: { pr: 1.5, scale: 1, samples: 4, bloom: 1, grain: 1 },
};
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const RAD = Math.PI / 180;
/** El ajuste `fov` es horizontal en 4:3, como en los FPS clásicos (90 = 73,7° en vertical). */
export const vFov = (h) => 2 * Math.atan(Math.tan(h * RAD / 2) * .75) / RAD;

/** Resplandor que no toca la imagen original: deja el resultado en `texture` y la mezcla la hace la pasada final. */
class Bloom extends UnrealBloomPass {
  constructor() { super(new THREE.Vector2(256, 256), 1, .72, .95); this.highPassUniforms.smoothWidth.value = .55; }
  get texture() { return this.renderTargetsHorizontal[0].texture; }
  draw(renderer, texture) {
    const q = this._fsQuad, pass = (m, rt) => { q.material = m; renderer.setRenderTarget(rt); q.render(renderer); };
    this.highPassUniforms.tDiffuse.value = texture; this.highPassUniforms.luminosityThreshold.value = this.threshold;
    pass(this.materialHighPassFilter, this.renderTargetBright);
    let src = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const u = this.separableBlurMaterials[i].uniforms;
      u.colorTexture.value = src.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; pass(this.separableBlurMaterials[i], this.renderTargetsHorizontal[i]);
      u.colorTexture.value = this.renderTargetsHorizontal[i].texture; u.direction.value = UnrealBloomPass.BlurDirectionY; pass(this.separableBlurMaterials[i], this.renderTargetsVertical[i]);
      src = this.renderTargetsVertical[i];
    }
    this.compositeMaterial.uniforms.bloomStrength.value = 1; this.compositeMaterial.uniforms.bloomRadius.value = this.radius;
    pass(this.compositeMaterial, this.renderTargetsHorizontal[0]);
  }
}

const FINAL = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tS, tB; uniform vec2 uRes; uniform float uT, uExp, uBloom, uGrain, uHurt, uLow, uGhost, uBlind, uFade, uCol, uVig;
vec3 aces(vec3 c){ // ajuste de Hill
  c = mat3(.59719,.07600,.02840, .35458,.90834,.13383, .04823,.01566,.83777) * c;
  c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
  return clamp(mat3(1.60475,-.10208,-.00327, -.53108,1.10813,-.07276, -.07367,-.00605,1.07602) * c, 0., 1.); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 q = vUv - .5; float r = length(q * vec2(1.15, 1.)), e = smoothstep(.30, .82, r); vec2 uv = vUv; vec3 c;
  float ab = (uGhost * .010 + uHurt * .006 + uBlind * .003) * r;
  if (uGhost > .01) uv += q * .035 * uGhost * sin(r * 14. - uT * 5.) * r;
  if (ab > .0002) c = vec3(texture2D(tS, uv + q * ab).r, texture2D(tS, uv).g, texture2D(tS, uv - q * ab).b); else c = texture2D(tS, uv).rgb;
  c = max(c, 0.); if (uBloom > 0.) c += texture2D(tB, uv).rgb * uBloom;
  c *= uExp * (1. - uVig * smoothstep(.35, 1.02, r));
  float l = dot(c, vec3(.2126,.7152,.0722));
  // Sin paredes: el mundo se vuelve espectral. Se conserva el rojo para no perder rivales
  c = mix(c, mix(vec3(l), c, .35) * vec3(.80,.74,1.25) + vec3(.045,.03,.11) * e * 2., uGhost);
  // Eclipse: oscuridad en los bordes; el centro sigue legible
  c = mix(c, mix(vec3(l), c, .45) * mix(1.05, .10, smoothstep(.22, .74, r)) + vec3(.9,.16,.38) * .05 * smoothstep(.45, 1., r) * (.7 + .3 * sin(uT * 2.)) , uBlind);
  c = aces(c * 1.12); c = mix(c, c * vec3(1.05,.97,.93), uCol);
  c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .38);
  float edge = smoothstep(.34, .95, r + .02 * sin(uT * 3.)); float hurt = clamp(uHurt + uLow * (.55 + .25 * pow(.5 + .5 * sin(uT * 5.2), 3.)), 0., 1.);
  c = mix(c, vec3(.62,.03,.05), edge * hurt * .85);
  c += (hash(gl_FragCoord.xy + fract(uT * 7.13) * 511.) - .5) * (uGrain * .022 + .004);
  gl_FragColor = vec4(c * uFade, 1.); }`;

export class Renderer {
  constructor(canvas, settings = {}) {
    this.canvas = canvas; this.settings = { quality: 'medium', fov: 90, ...settings };
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    r.info.autoReset = false; r.autoClear = false; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(74, 16 / 9, .05, 1300); this.camera.rotation.order = 'YXZ'; this.scene.add(this.camera);
    // El arma vive en su propia escena, con una cámara gemela: nunca atraviesa muros y siempre está iluminada
    this.vmScene = new THREE.Scene(); this.vmCamera = new THREE.PerspectiveCamera(74, 16 / 9, .01, 20); this.vmCamera.rotation.order = 'YXZ'; this.vmScene.add(this.vmCamera);
    this.vmKey = new THREE.DirectionalLight('#dfe7ff', 1.7); this.vmFill = new THREE.PointLight('#ffffff', 0, 0, 0); this.vmFill.position.set(-.8, -.3, .4); this.vmHemi = new THREE.HemisphereLight('#a9bde6', '#6b5540', 1.3);
    this.vmScene.add(this.vmKey, this.vmKey.target, this.vmHemi); this.vmCamera.add(this.vmFill); this.local = new THREE.Color();
    this.rt = null; this.bloom = new Bloom();
    this.final = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FINAL, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { tS: { value: null }, tB: { value: null }, uRes: { value: new THREE.Vector2() }, uT: { value: 0 }, uExp: { value: 1.45 }, uBloom: { value: 0 }, uGrain: { value: 1 }, uHurt: { value: 0 }, uLow: { value: 0 }, uGhost: { value: 0 }, uBlind: { value: 0 }, uFade: { value: 1 }, uCol: { value: 0 }, uVig: { value: .42 } } });
    this.quad = new FullScreenQuad(this.final);
    this.env = new Environment(this.scene, r, this.settings);
    this.actors = new Actors(this.scene); this.mobs = new Monsters(this.scene); this.viewmodel = new ViewModel(this.vmCamera); this.meId = null;
    this.fx = new Fx(this.scene, this.camera, { muzzle: (id, isLocal) => (isLocal ? this.viewmodel.muzzle() : this.actors.muzzle(id)) });
    this.vigil = new VigilScene(this.scene, this.fx, () => this.env);
    this.menu = false; this.menuWorld = null; this._warm = true; this.world = null; this.last = 0; this.fps = 60; this.hurt = 0;
    this._quality(); this.resize();
  }

  _quality() {
    const q = this.Q = QUALITY[this.settings.quality] || QUALITY.medium; this.final.uniforms.uGrain.value = q.grain;
    this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.samples, depthBuffer: true }); this.w = 0;
  }
  setSettings(s) {
    const old = this.settings.quality; Object.assign(this.settings, s); if (this.settings.quality === old) return;
    this._quality(); this.env.dispose(); this.env = new Environment(this.scene, this.r, this.settings); if (this.world) this.env.setWorld(this.world); this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, pr = Math.min(devicePixelRatio || 1, this.Q.pr) * this.Q.scale;
    if (w === this.w && h === this.h && pr === this.pr) return; this.w = w; this.h = h; this.pr = pr;
    this.r.setPixelRatio(pr); this.r.setSize(w, h, false); const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)); this.rt.setSize(W, H); this.bloom.setSize(W * (this.Q.bloom || .5), H * (this.Q.bloom || .5));
    this.camera.aspect = this.vmCamera.aspect = w / h; this.camera.updateProjectionMatrix(); this.vmCamera.updateProjectionMatrix();
  }

  /** Nueva ronda. */
  setWorld(world) {
    if (this.menu) this.showMenu(false);
    this.world = world; this.env.setWorld(world); this.mobs.setWorld(world); this.vigil.setWorld(world); this.actors.clear(); this.fx.clear(); this.hurt = 0;
  }
  /** Paseo cinematográfico por un laberinto real, tras los menús. */
  showMenu(on) {
    if (on === this.menu) return; this.menu = on; this.final.uniforms.uFade.value = 1; if (!on) return;
    this.actors.clear(); this.mobs.clear(); this.vigil.clear(); this.fx.clear(); this.world = null; this.menuWorld ||= new World(generateMaze(20260)); this.menuWorld.setShift(0); this.env.setWorld(this.menuWorld); this.menuT = 0; const m = this.menuWorld.maze;
    this.menuV = { S: { phase: 'live', shift: 0, shiftIn: 30, gate: -1, collapse: 0, players: [], ents: [], sigils: m.sigilHomes.map((s, i) => ({ id: i, x: s.x, z: s.z, home: true, by: null })), pickups: m.pickups.map((p, i) => ({ id: i, x: p.x, z: p.z, up: true })) }, me: null, world: this.menuWorld, cam: { x: 0, y: 8, z: 30, yaw: 0, pitch: 0, fov: 80 }, dt: 0, time: 0 };
  }
  _menuCam(dt) {
    const V = this.menuV, t = (this.menuT += dt), c = V.cam, D = 13, n = Math.floor(t / D) % 4, k = (t % D) / D, lin = (a, b) => a + (b - a) * k; V.dt = dt; V.time = t;
    const look = (x, y, z) => { const dx = x - c.x, dy = y - c.y, dz = z - c.z; c.yaw = Math.atan2(-dx, -dz); c.pitch = Math.atan2(dy, Math.hypot(dx, dz)); };
    V.S.gate = n === 3 ? 0 : -1;
    if (n === 0) { const a = lin(.10, .62); c.x = Math.sin(a) * lin(40, 33); c.z = Math.cos(a) * lin(40, 33); c.y = lin(10.5, 8); c.fov = 78; look(Math.sin(a) * -40, lin(12, 17), -40); } // el laberinto y la luna
    else if (n === 1) { c.x = Math.sin(t * .35) * .35; c.z = lin(30, 13); c.y = lin(2.0, 2.7); c.fov = 76; look(0, lin(3.4, 6.8), -6); } // galería hacia el Corazón
    else if (n === 2) { const a = lin(2.5, 3.6); c.x = Math.sin(a) * 17; c.z = Math.cos(a) * 17; c.y = lin(7.2, 11); c.fov = 74; look(0, 5.2, 0); } // el Corazón
    else { c.x = lin(-2.6, 2.2); c.z = lin(-27, -33.5); c.y = lin(1.7, 2.3); c.fov = 74; look(0, lin(3.8, 4.8), -41); } // despierta la puerta
    this.final.uniforms.uFade.value = Math.min(1, Math.min(k * D / .9, (1 - k) * D / .9)) ** 1.5;
    return V;
  }

  event(e, V) {
    if (e.t === 'hit' && V?.me && e.id === V.me.id) this.hurt = Math.min(1, this.hurt + .22 + (e.dmg || 0) * .010);
    this.env.event(e, V); if (this.menu) return;
    this.actors.event(e, V); this.mobs.event(e); this.viewmodel.event(e, V); this.fx.event(e, V); this.vigil.event(e);
  }

  frame(V) {
    const now = performance.now(), real = Math.min(.1, (now - (this.last || now)) / 1000); this.last = now; if (real > 0) { this.fps = damp(this.fps, 1 / real, 2, real); window.__fps = Math.round(this.fps); }
    if (this.menu) V = this._menuCam(real); if (!V) return; this.resize();
    const { cam, me } = V, dt = V.dt, C = this.camera, F = this.final.uniforms, r = this.r; r.info.reset();
    C.position.set(cam.x, cam.y, cam.z); C.rotation.set(cam.pitch, cam.yaw, cam.roll || 0); const fov = vFov(cam.fov || this.settings.fov); if (Math.abs(fov - C.fov) > .001) { C.fov = fov; C.updateProjectionMatrix(); } C.updateMatrixWorld();
    const vc = this.vmCamera; vc.position.copy(C.position); vc.quaternion.copy(C.quaternion); if (vc.fov !== C.fov) { vc.fov = C.fov; vc.updateProjectionMatrix(); } vc.updateMatrixWorld();
    this.env.update(V);
    const play = !this.menu; if (play) { this.actors.update(V); this.mobs.update(V); this.vigil.update(V); this.viewmodel.update(V); this.fx.update(V); C.updateMatrixWorld(true); vc.updateMatrixWorld(true); }

    if (this._warm) { this._warm = false; r.setRenderTarget(this.rt); this.env.showAll(true); r.compile(this.scene, C); this.env.showAll(false); r.compile(this.vmScene, vc); }
    this.env.renderShadow(C);
    r.setRenderTarget(this.rt); r.clear(true, true, false); r.render(this.scene, C);
    if (play) {
      const env = this.env; env.sample(cam.x, cam.z, this.local); const m = Math.max(this.local.r, this.local.g, this.local.b, .001);
      this.vmFill.color.setRGB(this.local.r / m, this.local.g / m, this.local.b / m); this.vmFill.intensity = damp(this.vmFill.intensity, Math.min(2.6, m * 1.9), 8, dt);
      this.vmKey.color.copy(env.moon.color); this.vmKey.position.copy(env.moon.position).multiplyScalar(.1).add(C.position); this.vmKey.target.position.copy(C.position); this.vmKey.target.updateMatrixWorld(); this.vmScene.environment = env.envMap; this.vmScene.environmentIntensity = 1.2;
      r.clearDepth(); r.render(this.vmScene, vc);
    }
    if (this.Q.bloom) this.bloom.draw(r, this.rt.texture);
    this.hurt = Math.max(0, this.hurt - dt * 1.9); const fx = me?.fx || {}, dead = !me || !me.alive;
    F.tS.value = this.rt.texture; F.tB.value = this.bloom.texture; F.uBloom.value = this.Q.bloom ? .26 : 0; F.uT.value = V.time % 1000; F.uHurt.value = this.hurt;
    F.uLow.value = damp(F.uLow.value, !dead && me.hp < 35 ? 1 - me.hp / 35 * .6 : 0, 6, dt); F.uGhost.value = damp(F.uGhost.value, !dead && fx.ghost > 0 ? 1 : 0, 9, dt); F.uBlind.value = damp(F.uBlind.value, !dead && fx.blind > 0 ? 1 : 0, 5, dt); F.uCol.value = this.env.collapseK;
    r.setRenderTarget(null); this.quad.render(r);
    window.__stats = { fps: window.__fps, calls: r.info.render.calls, tris: r.info.render.triangles, geos: r.info.memory.geometries, tex: r.info.memory.textures, programs: r.info.programs.length };
  }
}
