// Vistas del banco de pruebas aparte de la alineación:
// ?view=vm&gun=reaper&char=vesper&ads=0..1&act=reload|melee|cast|throw|ult|heal&p=0..1   ·  ?view=stage&char=mora
// ?view=fx&test=fire|boom|kill|vesper|brann|iria|kite|mora|nox|ult-…|trap|sigil|extract|path  ·  ?view=game
import * as THREE from 'three';
import { ViewModel, HIP } from '../src/render/viewmodel.js';
import { CharStage } from '../src/render/stage.js';
import { WEAPONS } from '../src/core/config.js';

const FX0 = { invis: 0, ghost: 0, over: 0, root: 0, protect: 0, omni: 0, blind: 0 };
export function run(ctx) {
  const { view, q, num, info, canvas, makeWorldScene, loop } = ctx;
  if (view === 'stage') { const s = new CharStage(canvas); s.show(q('char', 'vesper')); s.setActive(true); window.stage = s; canvas.style.background = 'radial-gradient(#241d1b,#0c0a0a)'; if (q('rot')) { s.in = 0; s.turn.rotation.y = num('rot', 0); s.render = ((f) => function (dt) { const y = this.turn.rotation.y; f.call(this, dt); this.turn.rotation.y = y; })(s.render); } return; }
  if (view === 'vm') {
    const { r, scene, cam, st } = makeWorldScene(); cam.near = 0.05; cam.fov = 90 / 1; cam.updateProjectionMatrix(); cam.position.set(0, 1.62, 4);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), st); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; scene.add(f);
    for (const x of [-2.6, 2.6]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.6, 40), st); w.position.set(x, 2.3, -10); scene.add(w); } const e = new THREE.Mesh(new THREE.BoxGeometry(6, 4.6, 0.5), st); e.position.set(0, 2.3, -14); scene.add(e);
    const vm = new ViewModel(cam), gun = q('gun', 'reaper'), act = q('act', ''), p = num('p', 0.5), ads = num('ads', 0), w = WEAPONS[gun], hf = 90, z = 1 + (w.zoom - 1) * ads; const vf = 2 * Math.atan(Math.tan(hf * Math.PI / 360) * 0.75 / z) * 180 / Math.PI;
    cam.fov = vf; cam.updateProjectionMatrix();
    const me = { id: 'p0', char: q('char', 'vesper'), alive: true, team: 0, corner: num('corner', 0), fx: { ...FX0 }, heal: act === 'heal' ? 1.5 * (1 - p) : 0 }, S = { mode: 'ffa', phase: 'live', players: [me] };
    // Mide lo que tapa: % de pantalla, píxeles en la caja central (40×45 %), alto máximo y boca del arma
    window.__measure = (g, char, ads = 0, hip = null) => {
      if (hip) HIP[g] = hip; const W = WEAPONS[g], zz = 1 + (W.zoom - 1) * ads; cam.fov = 2 * Math.atan(Math.tan(hf * Math.PI / 360) * 0.75 / zz) * 180 / Math.PI; cam.updateProjectionMatrix(); me.char = char;
      for (let i = 0; i < 80; i++) vm.update({ S, me, dt: 0.05, time: 0, cam: { x: 0, y: 1.62, z: 4, yaw: 0, pitch: 0, fov: hf }, local: { ads, gun: { id: g, reload: 1, reloading: 0 }, speed: 0, onGround: true } });
      const hid = scene.children.filter((o) => o !== cam && !o.isLight), bg = scene.background; hid.forEach((o) => (o.visible = false)); scene.background = null; r.setClearColor(0xff00ff, 1); r.render(scene, cam);
      const gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); hid.forEach((o) => (o.visible = true)); scene.background = bg;
      let n = 0, box = 0, top = 1, col = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (px[i] > 250 && px[i + 1] < 5 && px[i + 2] > 250) continue; n++; const u = x / w, v = 1 - y / h; if (v < top) top = v; if (u > 0.3 && u < 0.7 && v > 0.275 && v < 0.725) box++; if (Math.abs(u - 0.5) < 0.02 && v < 0.495) col++; }
      const m = vm.muzzle().clone().project(cam); return { g, char, area: +(100 * n / w / h).toFixed(1), box, top: +(top * 100).toFixed(1), sobreMira: col, muzzle: [+((m.x + 1) * 50).toFixed(1), +((1 - m.y) * 50).toFixed(1)] };
    };
    let time = 0, fired = 0; if (q('fx')) me.fx[q('fx')] = 5;
    loop((dt) => { time += dt; const V = { S, me, dt, time, cam: { x: 0, y: 1.62, z: 4, yaw: 0, pitch: 0, fov: vf }, local: { ads, gun: { id: gun, ammo: 5, mag: 10, reload: w.reload, reloading: act === 'reload' ? w.reload * (1 - p) : 0 }, speed: num('speed', 0), onGround: true } };
      if (['melee', 'cast', 'throw', 'ult'].includes(act) && time > 1) { vm.act = act; vm.at = p * { melee: 0.42, throw: 0.5, cast: 0.55, ult: 0.85 }[act]; V.dt = 0.0001; }
      if (act === 'fire' && time > 1 && time - fired > 60 / w.rpm) { fired = time; vm.event({ t: 'fire', id: 'p0' }, V); } vm.update(V); r.render(scene, cam); info.textContent = `${gun} ads ${ads} calls ${r.info.render.calls} tris ${r.info.render.triangles}`; });
    return;
  }
  import('./actors-game.js').then((m) => m.run(ctx));
}
