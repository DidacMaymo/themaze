// Los demás: jugadores, señuelos, cepos, granadas, bastiones, miasma y sigilos a cuestas.
import * as THREE from 'three';
import { CharRig } from './characters.js';
import { Sculpt, mat, ring, ball, rock, horn, rbox, prof, bodyMaterial, lookUniforms, GLSL_NOISE } from './sculpt.js';
import { VIGIL, CHARS, MOVE, CELL, WALL_T } from '../core/config.js';
import { playerColor, isEnemy, throughWalls, playerById } from '../core/view.js';

const { sin, cos, PI, min, max, abs, hypot } = Math;
const smooth = (a, b, v) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const MAX_SIGILS = 24, BLIGHT = 170;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 };

// ---------- etiqueta con nombre y vida ----------
class Tag {
  constructor() {
    this.cv = document.createElement('canvas'); this.cv.width = 256; this.cv.height = 64; this.g = this.cv.getContext('2d'); this.tx = new THREE.CanvasTexture(this.cv); this.tx.colorSpace = THREE.SRGBColorSpace;
    this.sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tx, transparent: true, depthWrite: false, depthTest: false, sizeAttenuation: false, toneMapped: false, fog: false })); this.sp.scale.set(0.3, 0.075, 1); this.sp.renderOrder = 20; this.sp.visible = false; this.key = '';
  }
  draw(name, color, hp) {
    const k = name + color + hp; if (k === this.key) return; this.key = k; const g = this.g; g.clearRect(0, 0, 256, 64);
    g.font = '600 27px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,6,6,.8)'; g.strokeText(name, 128, 24, 236); g.fillStyle = color; g.fillText(name, 128, 24, 236);
    if (hp !== null) { g.fillStyle = 'rgba(8,6,6,.75)'; g.fillRect(72, 45, 112, 11); g.fillStyle = hp > 35 ? '#efe6d2' : '#ff5a4f'; g.fillRect(74, 47, 108 * max(0, min(100, hp)) / 100, 7); }
    this.tx.needsUpdate = true;
  }
}

// ---------- modelos de entidades ----------
let G = null;
function models() {
  if (G) return G; G = {};
  const st = mat('#a8967a', 0, 0.86), st2 = mat('#857762', 0, 0.9), gold = mat('#c4954a', 0.95, 0.32), glow = mat('#ffffff', 0, 0.4, 2.4, 1);
  { // bastión: sillares a lo largo de x
    const S = new Sculpt(), H = 3.6, L = CELL, T = 0.6; S.add(rbox(L, H - 0.1, T - 0.14, 0.02), st2, null, { p: [0, H / 2 - 0.05, 0] });
    for (let r = 0; r < 6; r++) { const n = r % 2 ? 4 : 5, h = H / 6; for (let i = 0; i < n; i++) { const w = L / n; S.add(rock(w - 0.03, h - 0.03, T + (r * 7 + i * 5) % 4 * 0.02, r * 10 + i, 0.018, 2, 9), (r + i) % 3 ? st : st2, null, { p: [-L / 2 + w * (i + 0.5), h * (r + 0.5), 0], flat: true }); } }
    for (const z of [-1, 1]) { S.add(prof([[-0.28, 0], [0, -0.4], [0.28, 0], [0, 0.4]], 0.03, 0.008, { holes: [[[-0.2, 0], [0, 0.29], [0.2, 0], [0, -0.29]]] }), gold, null, { p: [0, 1.75, z * 0.335], r: [0, PI / 2, 0] }); S.add(prof([[-0.1, 0], [0, -0.17], [0.1, 0], [0, 0.17]], 0.03, 0.008), glow, null, { p: [0, 1.75, z * 0.335], r: [0, PI / 2, 0] }); }
    G.wall = S.build(0.09);
  }
  { // cepo
    const S = new Sculpt(), bark = mat('#4d3a2a', 0, 0.85), th = mat('#cdbf9a', 0, 0.5);
    S.add(ring(0.34, 0.035, 30, PI * 2, 7), bark, null, { p: [0, 0.03, 0], r: [PI / 2, 0, 0] }); S.add(ring(0.2, 0.012, 26), glow, null, { p: [0, 0.03, 0], r: [PI / 2, 0, 0] }); S.add(ball(0.07, 1, 0.55, 1, 12), glow, null, { p: [0, 0.03, 0] });
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, x = sin(a), z = cos(a), h = i % 2 ? 0.2 : 0.29; S.add(horn([[x * 0.35, 0.03, z * 0.35], [x * 0.42, h * 0.6, z * 0.42], [x * 0.33, h, z * 0.33]], [0.026, 0.017, 0.0008], 6, 7), i % 2 ? bark : th, null); }
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; S.add(horn([[0, 0.02, 0], [sin(a) * 0.2, 0.06, cos(a) * 0.2], [sin(a) * 0.4, 0.02, cos(a) * 0.4], [sin(a + 0.3) * 0.52, 0.01, cos(a + 0.3) * 0.52]], [0.02, 0.02, 0.004], 6, 10), bark, null); }
    G.trap = S.build(0.03);
  }
  { const S = new Sculpt(); S.add(ball(0.095, 1, 1, 1, 18), glow); for (const r of [[0, 0, 0], [PI / 2, 0, 0], [0, PI / 2, 0]]) S.add(ring(0.1, 0.014, 26), gold, null, { r }); G.nade = S.build(0.03); }
  { // sigilo a cuestas: gema en aro
    const S = new Sculpt(); S.add(new THREE.OctahedronGeometry(0.075), mat('#ffe3a0', 0, 0.3, 2.6), null, { s: [0.75, 1.25, 0.75], flat: true }); S.add(ring(0.105, 0.0095, 28), gold); for (let i = 0; i < 4; i++) { const a = i * PI / 2; S.add(new THREE.OctahedronGeometry(0.022), gold, null, { p: [sin(a) * 0.115, cos(a) * 0.115, 0], flat: true }); }
    G.sigil = S.build(0.02);
  }
  return G;
}

/** Nube de Mora: solo ocupa las celdas a las que llega por pasillos. */
class Blight {
  constructor() {
    const g = this.g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(BLIGHT * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(BLIGHT * 4), 4); g.setAttribute('aP', this.a); g.setAttribute('aS', this.b); g.instanceCount = 0;
    this.u = { uT: { value: 0 }, uAge: { value: 0 }, uFade: { value: 1 }, uC: { value: new THREE.Color(CHARS.mora.color) }, uMine: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aP,aS; varying vec2 v; varying float vA,vS,vK; uniform float uT,uAge,uFade;
        void main(){ v=uv*2.-1.; float in_=smoothstep(aP.w*.085,aP.w*.085+.5,uAge); vS=aS.x; vK=aS.z;
          vec3 p=aP.xyz; float t=uT*(.25+.3*aS.x); p.xz+=vec2(sin(t+aS.y),cos(t*1.2+aS.y*2.))*.4*(1.-.6*aS.z); p.y+=sin(t*.9+aS.y*3.)*.18+aS.z*mod(uT*.35+aS.x*3.,2.6);
          float sz=mix(2.7+1.1*aS.x,.09,aS.z)*mix(.4,1.,in_); float r=aS.y+uT*.16*(aS.x-.5); vec2 q=mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy*sz;
          vec4 m=modelViewMatrix*vec4(p,1.); m.xy+=q; gl_Position=projectionMatrix*m; vA=in_*uFade*smoothstep(.5,1.8,-m.z)*mix(1.,.5+.5*sin(uT*3.+aS.y*9.),aS.z); }`,
      fragmentShader: `varying vec2 v; varying float vA,vS,vK; uniform vec3 uC; uniform float uT,uMine; ${GLSL_NOISE}
        void main(){ float d=length(v); if(d>1.) discard; if(vK>.5){ float g=pow(1.-d,2.); gl_FragColor=vec4(uC*2.6*g*vA,0.); return; }
          float n=vn(vec3(v*1.7+vS*17.,uT*.22))*.62+vn(vec3(v*4.2+vS*9.,uT*.35))*.38; float a=smoothstep(1.,.15,d)*smoothstep(.34,.78,n)*vA*mix(.34,.17,uMine);
          vec3 c=mix(vec3(.03,.04,.018),vec3(.33,.40,.11),n*n*1.25); gl_FragColor=vec4(c*a,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = false; this.key = '';
  }
  fill(e, world) {
    const key = e.id + ':' + world.shift; if (key === this.key) return; this.key = key;
    const { worldToCell, cellToWorld, inGrid } = world.g, cells = [], R = Math.ceil(e.r / CELL), [cx, cy] = worldToCell(e.x, e.z), x0 = e.x, z0 = e.z;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { if (!inGrid(cx + i, cy + j)) continue; const d = world.pathDist(cellToWorld(cx + i, cy + j), e); if (d <= e.r + CELL) cells.push(i, j, d); }
    const half = CELL / 2 - WALL_T / 2 - 0.15, C = cellToWorld(cx, cy); let n = 0;
    for (let t = 0; t < BLIGHT * 6 && n < BLIGHT; t++) {
      const k = (t % (cells.length / 3)) * 3, x = C.x + cells[k] * CELL + (Math.random() * 2 - 1) * half, z = C.z + cells[k + 1] * CELL + (Math.random() * 2 - 1) * half, L = hypot(x - x0, z - z0);
      if (L > e.r) continue; const spark = n % 4 === 0 ? 1 : 0;
      this.a.setXYZW(n, x, spark ? Math.random() * 0.8 : 0.25 + Math.random() ** 1.6 * 1.9, z, max(L, cells[k + 2] * 0.8)); this.b.setXYZW(n, Math.random(), Math.random() * 6.3, spark, 0); n++;
    }
    this.g.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = true;
  }
}

export class Actors {
  constructor(scene) {
    models(); this.scene = scene; this.group = new THREE.Group(); this.group.name = 'actors'; scene.add(this.group);
    this.map = new Map(); this.pool = []; this.ents = new Map(); this.free = { trap: [], nade: [], wall: [], miasma: [] }; this.t = 0; this.aimT = 0; this.aimed = null; this.frame = 0; this.me = null;
    this.sig = new THREE.InstancedMesh(G.sigil, bodyMaterial(this.sigU = lookUniforms()), MAX_SIGILS); this.sig.frustumCulled = false; this.sig.count = 0; this.group.add(this.sig);
    this.st = { vx: 0, vz: 0, yaw: 0, pitch: 0, air: false, ads: false, reloading: false };
  }
  /** Actor (cuerpo + etiqueta) reutilizable por personaje. */
  actor(key, char) {
    let a = this.map.get(key); if (a && a.rig.char === char) return a; if (a) this.drop(key);
    const i = this.pool.findIndex((o) => o.rig.char === char); a = i >= 0 ? this.pool.splice(i, 1)[0] : null;
    if (!a) { a = { rig: new CharRig(char), tag: new Tag() }; this.group.add(a.rig.root, a.tag.sp); }
    Object.assign(a, { seq: -1, py: 0, vy: 0, born: 9, name: 0, seen: this.frame, gone: false, shield: 0 }); a.rig.revive(); a.rig.u.uDis.value = 0; a.rig.setVeil(false); a.rig.root.visible = true;
    this.map.set(key, a); return a;
  }
  drop(key) { const a = this.map.get(key); if (!a) return; a.rig.root.visible = a.tag.sp.visible = false; this.map.delete(key); this.pool.push(a); }
  clear() { for (const k of [...this.map.keys()]) this.drop(k); for (const [id, o] of this.ents) this.dropEnt(id, o); this.sig.count = 0; }
  dropEnt(id, o) { o.mesh.visible = false; this.ents.delete(id); this.free[o.kind].push(o); }

  muzzle(id) { const a = this.map.get(id); return a && a.rig.root.visible ? a.rig.muzzleWorld() : null; }

  event(e, V) {
    const a = e.id !== undefined ? this.map.get(e.id) : null; if (!a) return; const r = a.rig;
    switch (e.t) {
      case 'fire': r.setWeapon(e.w); r.fire(); break;
      case 'melee': r.play('melee'); break;
      case 'throw': r.play('throw'); break;
      case 'ability': r.play('cast'); break;
      case 'ult': r.play('ult'); break;
      case 'hit': r.hit(); break;
      case 'spawn': a.born = 0; r.revive(); break;
      case 'kill': { const by = e.by && playerById(V.S, e.by), p = playerById(V.S, e.id); let dir = 1; if (by && p) dir = (by.x - p.x) * -sin(p.yaw) + (by.z - p.z) * -cos(p.yaw) >= 0 ? 1 : -1; if (!r.dead) r.die(dir); break; }
    }
  }

  /** Aspecto según efectos. rel: 'enemy' | 'team' | 'me' */
  look(a, p, rel, acc, dt) {
    const r = a.rig, u = r.u, fx = p.fx, ghost = fx.ghost > 0, inv = fx.invis > 0 && !r.dead; u.uAcc.value.set(acc); u.uFill.value = 2;
    u.uRim.value = damp(u.uRim.value, rel === 'enemy' ? 1.15 : 0.45, 8, dt); r.setVeil(inv || ghost);
    if (inv) { u.uOp.value = rel === 'enemy' ? 0.05 : 0.35; u.uCol.value.set(rel === 'enemy' ? '#cfd6e6' : acc); }
    else if (ghost) { u.uOp.value = 0.42; u.uCol.value.set(CHARS.vesper.color).lerp(_c.set(acc), 0.25).multiplyScalar(1.5); }
    let aura = 0; if (fx.protect > 0) { aura = 0.75 * min(1, fx.protect * 2); u.uAuraC.value.set('#ffe3a3'); } else if (fx.root > 0) { aura = 0.9; u.uAuraC.value.set(CHARS.mora.color); } else if (fx.over > 0) { aura = 0.7; u.uAuraC.value.set(CHARS.kite.color); } else if (p.heal > 0) { aura = 0.4; u.uAuraC.value.set('#7dffb0'); }
    u.uAura.value = damp(u.uAura.value, aura, 10, dt); u.uGlow.value = p.marked ? 1.5 + 0.5 * sin(this.t * 5) : 1;
  }

  update(V) {
    const { S, me, cam, world } = V, dt = min(V.dt, 0.05); this.t += dt; this.frame++; this.me = me; const st = this.st; if (!me) return;
    let ns = 0, best = null, bestA = 1e9;
    this.aimT -= dt; const check = this.aimT <= 0; if (check) this.aimT = 0.12; const fx = -sin(cam.yaw) * cos(cam.pitch), fy = sin(cam.pitch), fz = -cos(cam.yaw) * cos(cam.pitch);
    const consider = (key, a, x, y, z) => { const dx = x - cam.x, dy = y + 1.1 - cam.y, dz = z - cam.z, L = hypot(dx, dy, dz) || 1; if (L > 32) return; const ang = Math.acos(max(-1, min(1, (dx * fx + dy * fy + dz * fz) / L))); if (ang < max(0.035, 0.75 / L) && ang < bestA) { bestA = ang; best = a; _b.x = x; _b.y = y + 1.2; _b.z = z; } };

    for (const p of S.players) {
      const mine = p.id === me.id, a = this.actor(p.id, p.char), r = a.rig; a.seen = this.frame; const rel = mine ? 'me' : isEnemy(me, p) ? 'enemy' : 'team', acc = playerColor(S, p);
      if (p.alive) { if (r.dead) { r.revive(); a.born = 0; } if (a.seq !== p.seq) { if (a.seq >= 0) a.born = 0; a.seq = p.seq; a.py = p.y; } }
      else if (!r.dead) r.die(1);
      const close = hypot(p.x - cam.x, p.y + 1.55 - cam.y, p.z - cam.z) < 0.75, show = (p.alive || r.dead < 1.6) && !(mine && p.alive) && !(close && p.alive) && !(V.local.spectating === p.id && close);
      r.root.visible = show; a.tag.sp.visible = false; if (!show) { r.dead && (r.dead += dt); continue; }
      r.root.position.set(p.x, p.y, p.z); r.root.rotation.y = p.yaw; r.setWeapon(p.weapon);
      a.vy = damp(a.vy, (p.y - a.py) / max(dt, 1e-3), 14, dt); a.py = p.y;
      st.vx = p.alive ? p.vx : 0; st.vz = p.alive ? p.vz : 0; st.yaw = p.yaw; st.pitch = p.pitch; st.air = abs(a.vy) > 0.9; st.ads = p.ads; st.reloading = p.reloading; st.low = p.alive && p.low; st.slide = p.alive && (p.slide || p.down > 0); // caído: sentado contra el suelo, aún dispara
      this.look(a, p, rel, acc, dt); a.born += dt; if (p.alive) r.u.uDis.value = a.born < 0.7 ? 1 - a.born / 0.7 : 0;
      r.update(st, dt);
      const thr = !mine && throughWalls(me, p); r.sil.visible = thr; if (thr) r.uS.uOp.value = 0.62 + 0.16 * sin(this.t * 6);
      if (p.alive && !(p.fx.invis > 0 && rel === 'enemy')) for (let i = 0; i < p.sigils; i++) ns = this.orbit(ns, p.x, p.y, p.z, i, p.sigils);
      if (p.alive) { if (rel === 'team') this.tag(a, p.name, p.down > 0 ? '#ff6a56' : acc, p.down > 0 ? Math.round(p.down / VIGIL.bleed * 100) : p.hp, p.x, p.y, p.z, 0.95, false); else if (rel === 'enemy') { if (check && !(p.fx.invis > 0)) consider(p.id, a, p.x, p.y, p.z); this.tagEnemy(a, p.name, acc, p, dt); } }
    }

    // --- entidades ---
    for (const e of S.ents) {
      const o = playerById(S, e.owner); if (!o) continue; const foe = isEnemy(me, o), acc = playerColor(S, o);
      if (e.kind === 'decoy') {
        const a = this.actor(e.id, o.char), r = a.rig, u = r.u; a.seen = this.frame; r.root.position.set(e.x, e.y || 0, e.z); r.root.rotation.y = e.yaw; r.setWeapon(e.w || 'pulse');
        st.vx = -sin(e.yaw) * MOVE.speed; st.vz = -cos(e.yaw) * MOVE.speed; st.yaw = e.yaw; st.pitch = 0; st.air = st.ads = st.reloading = st.low = st.slide = false;
        u.uAcc.value.set(acc); u.uFill.value = 2; u.uRim.value = foe ? 1.15 : 0.45; u.uGlow.value = 1; u.uDis.value = 0; r.sil.visible = false; r.setVeil(false);
        // guiño solo para el dueño y su equipo: interferencia
        if (foe) u.uAura.value = 0; else { u.uAuraC.value.set(CHARS.nox.color); u.uAura.value = 0.35; u.uDis.value = 0.2 + 0.05 * sin(this.t * 23); }
        r.update(st, dt); if (foe) for (let i = 0; i < o.sigils; i++) ns = this.orbit(ns, e.x, 0, e.z, i, o.sigils);
        if (foe) { if (check) consider(e.id, a, e.x, 0, e.z); this.tagEnemy(a, o.name, acc, e, dt); } else a.tag.sp.visible = false;
        continue;
      }
      let k = this.ents.get(e.id);
      if (!k) { k = this.free[e.kind]?.pop() || this.makeEnt(e.kind); if (!k) continue; k.age = 0; this.ents.set(e.id, k); k.mesh.visible = true; if (k.look) k.look.uAcc.value.set(e.kind === 'wall' ? CHARS.brann.color : e.kind === 'trap' ? CHARS.mora.color : '#ffb45a'); if (k.look) k.look.uFill.value = 1.6; if (e.kind === 'wall') { k.rise = 0; k.crack = 0; } if (k.blight) k.blight.key = ''; }
      k.seen = this.frame; k.age += dt; const m = k.mesh;
      if (e.kind === 'nade') { m.position.set(e.x, e.y, e.z); m.rotation.x += dt * 9; m.rotation.z += dt * 6; k.look.uGlow.value = 0.7 + 1.6 * (0.5 + 0.5 * sin(e.ttl * e.ttl * -26)); }
      else if (e.kind === 'trap') {
        const d = hypot(e.x - me.x, e.z - me.z), arm = min(1, k.age / 0.6), al = foe ? (me.alive ? 0.05 + 0.6 * smooth(5, 2.2, d) : 0.5) : 1; m.position.set(e.x, (1 - arm) * -0.2, e.z); m.scale.setScalar(0.55 + 0.45 * arm); m.rotation.y = k.age * (foe ? 0 : 0.25);
        const tr = al < 0.99; if (k.tr !== tr) { k.tr = tr; m.material = tr ? k.matT : k.matO; } k.look.uAlpha.value = al; k.look.uGlow.value = foe ? 0.35 * al : 1.1 + 0.6 * sin(this.t * 3.2); k.look.uRim.value = foe ? 0.05 : 0.6;
      } else if (e.kind === 'wall') {
        const K = CHARS.brann.q; m.rotation.y = e.w >= e.d ? 0 : PI / 2; k.rise = min(1, k.age / 0.24); const s = 1 - (1 - k.rise) ** 3, over = sin(k.rise * PI) * 0.05, sink = smooth(0.45, 0, e.ttl); m.position.set(e.x, (s + over - 1) * e.h - sink * e.h, e.z);
        const hp = e.hp / (e.max || K.hp), was = k.crack; k.crack = damp(k.crack, 1 - hp, 14, dt); k.look.uCrack.value = k.crack; k.look.uFlash.value = max(0, (1 - hp - was) * 1.2); k.look.uGlow.value = 0.7 + 0.6 * hp * (0.7 + 0.3 * sin(this.t * 2)); k.look.uRim.value = 0.12;
      } else if (e.kind === 'miasma') { const B = k.blight; B.fill(e, world); B.u.uT.value = this.t; B.u.uAge.value = max(k.age, 0); B.u.uFade.value = min(1, e.ttl / 0.9); B.u.uMine.value = foe ? 0 : 1; }
    }
    for (const [key, a] of this.map) if (a.seen !== this.frame) this.drop(key);
    for (const [id, k] of this.ents) if (k.seen !== this.frame) this.dropEnt(id, k);
    this.sig.count = ns; if (ns) this.sig.instanceMatrix.needsUpdate = true; this.sigU.uTime.value = this.t; this.sigU.uGlow.value = 1 + 0.25 * sin(this.t * 4);
    if (check) { this.aimed = null; if (best) { _a.x = cam.x; _a.y = cam.y; _a.z = cam.z; if (world.los(_a, _b)) this.aimed = best; } }
  }
  orbit(n, x, y, z, i, c) {
    if (n >= MAX_SIGILS) return n; const a = this.t * 1.7 + i / c * PI * 2; _p.set(x + cos(a) * 0.62, y + 1.28 + sin(this.t * 2.1 + i * 2) * 0.09, z + sin(a) * 0.62); _q.setFromEuler(_e.set(0.25, this.t * 2.2 + i, 0)); _s.setScalar(1); this.sig.setMatrixAt(n, _m.compose(_p, _q, _s)); return n + 1;
  }
  tag(a, name, color, hp, x, y, z, op, depth) { const s = a.tag.sp; a.tag.draw(name, color, hp); s.visible = op > 0.02; s.material.opacity = op; s.material.depthTest = depth; s.position.set(x, y + 2.25, z); }
  tagEnemy(a, name, acc, p, dt) { a.name = damp(a.name, this.aimed === a ? 1 : 0, 10, dt); if (a.name > 0.03) this.tag(a, name, acc, null, p.x, p.y || 0, p.z, a.name * 0.9, true); }

  makeEnt(kind) {
    if (kind === 'miasma') { const b = new Blight(); this.group.add(b.mesh); return { kind, mesh: b.mesh, blight: b }; }
    const g = G[kind]; if (!g) return null; const look = lookUniforms(), matO = bodyMaterial(look, { crack: kind === 'wall' }), mesh = new THREE.Mesh(g, matO); mesh.castShadow = kind === 'wall'; mesh.receiveShadow = kind !== 'nade'; this.group.add(mesh);
    return { kind, mesh, look, matO, matT: kind === 'trap' ? bodyMaterial(look, { transparent: true }) : null, tr: false };
  }
}
