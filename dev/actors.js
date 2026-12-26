// Banco de pruebas de personajes, armas y efectos.
// ?view=lineup&dist=5&anim=idle|run|strafe|jump|reload|melee|death&gun=…&back=1&only=vesper
import * as THREE from 'three';
import { CharRig } from '../src/render/characters.js';
import { CHAR_IDS, TEAM_COLORS } from '../src/core/config.js';

const P = new URLSearchParams(location.search), q = (k, d) => P.get(k) ?? d, num = (k, d) => +(P.get(k) ?? d);
const info = document.getElementById('i'), canvas = document.getElementById('c'), view = q('view', 'lineup');

export function makeWorldScene() {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true }); r.setPixelRatio(1); r.setSize(innerWidth, innerHeight, false);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#14100f'); scene.fog = new THREE.FogExp2('#14100f', 0.012);
  const cam = new THREE.PerspectiveCamera(num('fov', 60), innerWidth / innerHeight, 0.05, 400); cam.rotation.order = 'YXZ'; scene.add(cam);
  scene.add(new THREE.HemisphereLight('#8fa3c4', '#3a2a20', 0.9));
  const moon = new THREE.DirectionalLight('#cfdcff', 1.7); moon.position.set(-8, 14, -9); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, far: 60 }); moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.02; scene.add(moon);
  const warm = new THREE.PointLight('#ffae62', 22, 16); warm.position.set(4, 2.6, -2.5); scene.add(warm);
  const st = new THREE.MeshStandardMaterial({ color: '#2b2624', roughness: 0.85 });
  if (view === 'lineup') { const f = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), st); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; scene.add(f); const w = new THREE.Mesh(new THREE.BoxGeometry(60, 4.6, 0.5), st); w.position.set(0, 2.3, 2.4); w.receiveShadow = true; scene.add(w); }
  return { r, scene, cam, st };
}
const loop = (fn) => { let last = performance.now(), n = 0, acc = 0; const f = (t) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; const a = performance.now(); fn(dt, t / 1000); acc += performance.now() - a; if (++n === 60) { window.__fps = 'cpu ' + (acc / 60).toFixed(2) + 'ms'; n = acc = 0; } requestAnimationFrame(f); }; requestAnimationFrame(f); };

if (view === 'lineup') {
  const { r, scene, cam } = makeWorldScene(), ids = P.get('only') ? P.get('only').split(',') : CHAR_IDS, anim = q('anim', 'idle'), dist = num('dist', 5), t0 = performance.now();
  const guns = ['reaper', 'thunder', 'pulse', 'wasp', 'needle', 'pulse'];
  const rigs = ids.map((id, i) => { const g = new CharRig(id); g.u.uAcc.value.set(TEAM_COLORS[i % 4]); g.u.uRim.value = num('rim', 0.9); g.setWeapon(q('gun', guns[CHAR_IDS.indexOf(id)])); g.root.position.set((i - (ids.length - 1) / 2) * num('gap', 1.15), 0, 0); g.root.rotation.y = num('yaw', 0); scene.add(g.root); return g; });
  console.log('build', performance.now() - t0);
  cam.position.set(num('cx', 0), num('cy', 1.35), -dist); cam.rotation.set(num('cp', -0.06), Math.PI, 0); if (P.get('back')) rigs.forEach((g) => { g.root.rotation.y += Math.PI; });
  let T = 0; const freeze = P.get('t');
  loop((dt) => {
    if (freeze && T > +freeze) dt = 0; T += dt;
    for (const g of rigs) {
      const y = g.root.rotation.y, v = { run: [0, -6], back: [0, 6], strafe: [6, 0], diag: [-4.3, -4.3], walk: [0, -3], jump: [0, -5] }[anim] || [0, 0];
      const vx = v[0] * Math.cos(y) + v[1] * Math.sin(y), vz = -v[0] * Math.sin(y) + v[1] * Math.cos(y);
      if (anim === 'death' && !g.dead && T > 0.3) g.die(1); if (anim === 'hero') g.pose = 'hero'; if (['melee', 'throw', 'cast', 'ult'].includes(anim) && !g.act) g.play(anim);
      if (dt) g.update({ vx, vz, yaw: y, pitch: num('pitch', 0), air: anim === 'jump', ads: anim === 'ads', reloading: anim === 'reload' }, dt);
      if (P.get('veil')) { g.setVeil(true); g.u.uOp.value = +P.get('veil'); g.u.uCol.value.copy(g.u.uAcc.value); }
    }
    r.render(scene, cam); info.textContent = `calls ${r.info.render.calls} tris ${r.info.render.triangles}`;
  });
} else import('./actors-views.js').then((m) => m.run({ view, P, q, num, info, canvas, makeWorldScene, loop }));
