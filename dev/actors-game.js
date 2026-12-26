// ?view=game: Actors + Fx + ViewModel con una V real, dentro del Renderer del juego (simple=1: escenario mínimo). ?test= lanza un suceso cada `every` s.
import * as THREE from 'three';
import { makeFake } from './fake.js';
import { Actors } from '../src/render/actors.js';
import { Fx } from '../src/render/fx.js';
import { ViewModel } from '../src/render/viewmodel.js';
import { CHARS, WALL_H } from '../src/core/config.js';
import { EDGE_COUNT } from '../src/core/maze.js';

export async function run({ q, num, info, canvas, makeWorldScene, loop }) {
  const Rr = q('simple') ? null : new (await import('../src/render/index.js')).Renderer(canvas, { quality: q('quality', 'high') });
  const { r, scene, cam, st } = Rr ? { r: Rr.r, scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(), st: new THREE.MeshBasicMaterial() } : makeWorldScene(), test = q('test', ''), chars = q('chars', 'vesper,brann,iria,nox').split(','), fake = makeFake({ seed: num('seed', 7), chars, mode: q('mode', 'ffa') }), M = fake.match;
  const f = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), st); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; scene.add(f);
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), st, EDGE_COUNT); scene.add(walls); let sh = -1; const m4 = new THREE.Matrix4();
  const actors = Rr ? Rr.actors : new Actors(scene), vm = Rr ? Rr.viewmodel : new ViewModel(cam), fx = Rr ? Rr.fx : new Fx(scene, cam, { muzzle: (id, l) => (l ? vm.muzzle() : actors.muzzle(id)) });
  Rr?.setWorld(fake.world); fake.onRound = (w) => Rr?.setWorld(w);
  const ev = (e, V) => { if (Rr) return Rr.event(e, V); actors.event(e, V); vm.event(e, V); fx.event(e, V); }; fake.onEvent = ev;
  // sala central: yo miro a los demás desde `d` metros
  const [me, A, B, C] = M.players, d = num('d', 6); const place = () => { Object.assign(me, { x: num('mx', 0), z: num('oz', 0) + d, y: 0, yaw: 0, pitch: num('pitch', -0.04), hp: 100, alive: true }); [A, B, C].forEach((p, i) => { if (p && p.alive) Object.assign(p, { x: (i - 1) * 1.6 + num('ox', 0), z: num('oz', 0) - 1.5 + (i === 1 ? -1 : 0), y: 0, yaw: Math.PI + num('yaw', 0), hp: p.hp <= 0 ? 100 : p.hp, vx: 0, vz: 0 }); }); };
  M.gate = -1; for (const p of M.players) { p.fx.protect = 0; p.primary = 'reaper'; p.weapon = q('gun', 'reaper'); } M.world.maze.props.length = 0;
  let T = 0, next = 0.5, cpu = 0, n = 0; const every = num('every', 1.2), wait = num('wait', 9e9);
  const shot = (p, tx, ty, tz, w = p.weapon) => { const o = [p.x, p.y + 1.6, p.z], D = [tx - o[0], ty - o[1], tz - o[2]], L = Math.hypot(...D), dir = { x: D[0] / L, y: D[1] / L, z: D[2] / L }, h = M.world.raycast({ x: o[0], y: o[1], z: o[2] }, dir, 60), body = L < h.t; const t = body ? L : h.t; ev({ t: 'fire', id: p.id, w, o, ends: [[o[0] + dir.x * t, o[1] + dir.y * t, o[2] + dir.z * t, h.nx, h.ny, h.nz, body ? 'body' : 'wall']] }, V); };
  let V = null; const X = { fire: () => { shot(me, 1.2, 1.4, me.z - 12); shot(A, -1, 0.4, me.z); shot(B, 1.5, 2.4, me.z + 3); }, body: () => shot(me, B.x, 1.3, B.z), boom: () => ev({ t: 'boom', x: 0, y: 0.1, z: num('oz', 0) }, V), kill: () => { B.hp = 1; M.damage(B, 50, me, 'reaper'); }, sigil: () => ev({ t: 'sigil', id: B.id, s: 0, act: 'take', n: 1 }, V), trap: () => ev({ t: 'trap', id: A.id, by: B.id, x: A.x, z: A.z }, V), escape: () => ev({ t: 'escape', id: B.id }, V), melee: () => ev({ t: 'melee', id: q('who', 'p2') }, V), spawn: () => ev({ t: 'spawn', id: B.id, x: B.x, z: B.z }, V) };
  loop((dt) => {
    T += dt; place(); if (q('sig')) M.sigils.forEach((s, i) => { s.by = i < 3 ? B.id : A.id; }); if (q('rev')) for (const p of [A, B, C]) p.rev[me.team] = 1; if (q('fx')) for (const p of [A, B, C]) p.fx[q('fx')] = 1; if (V && q('ads')) fake.local = { ads: num('ads', 0), gun: { id: q('gun', 'reaper'), ammo: 9, mag: 12, reloading: 0, reload: 2 } }; if (q('compass')) me.items.compass = true; if (q('omni')) me.fx.omni = 5; if (q('extract')) B.extract = 0.5;
    if (q('cx')) fake.cam = { x: num('cx', 0), y: num('cy', 1.6), z: num('cz', 0), yaw: num('cyaw', 0), pitch: num('cpitch', 0), fov: 90 };
    if (V && test && T > next) { next += every; if (X[test]) X[test](); else if (test.startsWith('q-') || test.startsWith('x-')) { const c = test.slice(2), p = q('mine') ? me : B; p.char = c; p.cd = 0; p.ult = 999; if (test[0] === 'x') M.useUlt(p); else M.useQ(p, { yaw: num('qyaw', p.yaw) }); } }
    if (T > wait) dt = 0.00001; const t0 = performance.now(); V = fake.step(dt); const t1 = performance.now();
    if (Rr) { Rr.frame(V); if (q('novm')) vm.group.visible = false; cpu += performance.now() - t1; if (++n > 60) { window.__fps = JSON.stringify(window.__stats) + ' cpu ' + (cpu / n).toFixed(2); n = cpu = 0; } return; }
    if (sh !== M.shift) { sh = M.shift; let i = 0; for (const b of V.world.boxes) if (V.world.edgeClosed(b.edge)) walls.setMatrixAt(i++, m4.makeScale(b.w, WALL_H, b.d).setPosition(b.x, WALL_H / 2, b.z)); walls.count = i; walls.instanceMatrix.needsUpdate = true; }
    const c = V.cam; cam.position.set(c.x, c.y, c.z); cam.rotation.set(c.pitch, c.yaw, 0); cam.fov = 73.7; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const t2 = performance.now(); actors.update(V); vm.update(V); fx.update(V); cpu += performance.now() - t2; n++; if (q('novm')) vm.group.visible = false;
    r.render(scene, cam); info.textContent = `calls ${r.info.render.calls} tris ${r.info.render.triangles} cpu ${(cpu / n).toFixed(2)} ms`; if (n > 120) n = cpu = 0; window.__fps = info.textContent;
  });
}
