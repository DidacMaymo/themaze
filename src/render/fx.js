// Efectos: partículas, trazadoras, marcas, ondas y portales. Todo en pools animados en la GPU:
// al disparar solo se escriben unos números en un búfer circular, no se crean objetos.
import * as THREE from 'three';
import { GLSL_NOISE } from './sculpt.js';
import { CHARS, WEAPONS, NADE, WALL_H, MOBS, PERKS, BOONS } from '../core/config.js';
import { playerColor, playerById, objective, hasThread } from '../core/view.js';

const NP = 2600, NT = 72, ND = 110, NB = 22, NPATH = 640, { PI, sin, cos, min, max, hypot, random } = Math;
const rnd = (a, b) => a + random() * (b - a), C = (h) => new THREE.Color(h);
const GOLD = C('#ffd27a'), WHITE = C('#fff4e2'), HOT = C('#ffb066'), GREEN = C('#6dff9e'), DUST = C('#a8957e'), SMOKE = C('#2a2624'), RED = C('#ff6a4a'), BLACK = C('#050505'), ASH = C('#8a7a66');
const CC = Object.fromEntries(Object.entries(CHARS).map(([k, c]) => [k, C(c.color)]));
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const SOFT = 0, STREAK = 1, PUFF = 2, SHARD = 3, STAR = 4; // tipos de partícula

/** Búfer circular de instancias; sube solo el tramo escrito. */
class Ring {
  constructor(n, attrs) {
    this.n = n; this.i = 0; this.from = 0; this.count = 0; this.a = attrs.map(([name, size]) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); b.setUsage(THREE.DynamicDrawUsage); b.name = name; return b; });
    const g = this.g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); for (const b of this.a) g.setAttribute(b.name, b); g.instanceCount = n;
  }
  next() { const i = this.i; this.i = (i + 1) % this.n; this.count = min(this.n, this.count + 1); return i; }
  flush() {
    if (!this.count) return; const s = this.from, c = this.count;
    for (const b of this.a) { b.clearUpdateRanges(); if (s + c <= this.n) b.addUpdateRange(s * b.itemSize, c * b.itemSize); else { b.addUpdateRange(s * b.itemSize, (this.n - s) * b.itemSize); b.addUpdateRange(0, (s + c - this.n) * b.itemSize); } b.needsUpdate = true; }
    this.from = this.i; this.count = 0;
  }
  reset() { for (const b of this.a) { b.array.fill(0); b.clearUpdateRanges(); b.needsUpdate = true; } this.i = this.from = this.count = 0; }
}

export class Fx {
  constructor(scene, camera, { muzzle }) {
    this.scene = scene; this.camera = camera; this.getMuzzle = muzzle; this.t = 1; this.uT = { value: 1 }; this.group = new THREE.Group(); this.group.name = 'fx'; scene.add(this.group);
    const add = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; this.group.add(o); return o; };
    // --- partículas ---
    this.P = new Ring(NP, [['aP', 4], ['aV', 4], ['aS', 4], ['aC', 4], ['aK', 2]]);
    add(this.P.g, new THREE.ShaderMaterial({ ...PREMUL, uniforms: { uT: this.uT },
      vertexShader: `attribute vec4 aP,aV,aS,aC; attribute vec2 aK; varying vec2 v; varying vec4 vC; varying float vK,vA; uniform float uT;
        void main(){ float a=(uT-aP.w)/max(aV.w,.001); if(aV.w<=0.||a<0.||a>1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float t=a*aV.w, k=max(aS.w,.001), e=(1.-exp(-k*t))/k; vec3 p=aP.xyz+aV.xyz*e; p.y-=.5*aS.z*t*t; vec3 vel=aV.xyz*exp(-k*t); vel.y-=aS.z*t; if(aS.z>0.&&p.y<.03){ p.y=.03; vel*=.05; }
          vec4 m=modelViewMatrix*vec4(p,1.); float s=mix(aS.x,aS.y,a); vec2 q=position.xy*s; v=uv*2.-1.; vK=aK.x; vA=a; vC=aC;
          if(aK.x==1.){ vec3 d=(modelViewMatrix*vec4(vel,0.)).xyz; vec2 dir=d.xy; float L=length(dir); dir=L>1e-4?dir/L:vec2(1.,0.); m.xy+=dir*position.x*(s+L*aK.y)+vec2(-dir.y,dir.x)*position.y*s; }
          else { float r=aK.y+(aK.x==3.?t*7.*(fract(aK.y*3.7)-.5):0.); m.xy+=mat2(cos(r),-sin(r),sin(r),cos(r))*q; }
          gl_Position=projectionMatrix*m; vC.a*=smoothstep(.15,.6,-m.z); }`,
      fragmentShader: `varying vec2 v; varying vec4 vC; varying float vK,vA; ${GLSL_NOISE}
        void main(){ float d=length(v),a,k=0.; vec3 c=vC.rgb;
          if(vK==0.){ a=max(0.,1.-d); a=a*a*(1.-vA)*(1.-vA*.3); }
          else if(vK==1.){ a=max(0.,1.-abs(v.y))*smoothstep(-1.,.6,v.x)*smoothstep(1.,.75,v.x)*(1.-vA*vA); c+=.6*c*step(.5,a); }
          else if(vK==2.){ float n=vn(vec3(v*1.8+vC.rg*9.,vA*1.6+vC.b*7.)); a=smoothstep(1.,.1,d)*smoothstep(.2,.8,n+.25*(1.-vA))*(1.-vA)*smoothstep(0.,.08,vA); k=1.; }
          else if(vK==3.){ a=step(abs(v.x)*2.1+abs(v.y),1.)*(1.-vA*vA); c*=.7+.9*step(0.,v.x); }
          else { float r=abs(v.x*v.y); a=max(0.,1.-d); a=a*a*1.1+max(0.,.05-r)*13.*a; a*=(1.-vA)*(1.-vA); }
          a*=vC.a; if(a<.003) discard; gl_FragColor=vec4(c*a,a*k); ${OUT} }` }), 12);
    // --- trazadoras ---
    this.T = new Ring(NT, [['aA', 4], ['aB', 4], ['aC', 4]]);
    add(this.T.g, new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: { uT: this.uT },
      vertexShader: `attribute vec4 aA,aB,aC; varying vec2 v; varying vec3 vC; varying float vA,vH,vL; uniform float uT;
        void main(){ float a=(uT-aA.w)/max(aB.w,.001); if(aB.w<=0.||a<0.||a>1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vec3 d=aB.xyz-aA.xyz; float L=length(d); vec3 p=aA.xyz+d*uv.x; vec3 s=normalize(cross(d,cameraPosition-p)); float dist=length(cameraPosition-p);
          p+=s*position.y*2.*max(aC.w,dist*.0011); v=vec2(uv.x,uv.y*2.-1.); vC=aC.rgb; vA=a; vL=L; vH=(uT-aA.w)*260./max(L,.1); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 v; varying vec3 vC; varying float vA,vH,vL;
        void main(){ float y=1.-abs(v.y), head=smoothstep(vH-5./vL,vH,v.x)*step(v.x,vH), tr=step(v.x,vH)*(1.-vA)*(1.-vA)*.32*smoothstep(0.,1.2/vL,v.x);
          float a=(head*1.5+tr)*y*y; if(a<.003) discard; gl_FragColor=vec4((vC+vec3(.5)*head*y)*a,0.); ${OUT} }` }), 11);
    // --- marcas de impacto ---
    this.D = new Ring(ND, [['aP', 4], ['aN', 4], ['aC', 4]]);
    add(this.D.g, new THREE.ShaderMaterial({ ...PREMUL, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, uniforms: { uT: this.uT },
      vertexShader: `attribute vec4 aP,aN,aC; varying vec2 v; varying vec3 vC; varying float vA,vS; uniform float uT;
        void main(){ float a=(uT-aP.w)/max(aC.w,.001); if(aC.w<=0.||a<0.||a>1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vec3 n=aN.xyz, t=normalize(abs(n.y)>.9?cross(n,vec3(1.,0.,0.)):cross(n,vec3(0.,1.,0.))), b=cross(n,t); float r=fract(aP.w*13.7+aP.x)*6.28; vec2 q=mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy*aN.w;
          vec3 p=aP.xyz+n*.012+t*q.x+b*q.y; v=uv*2.-1.; vC=aC.rgb; vA=a*aC.w; vS=a; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 v; varying vec3 vC; varying float vA,vS; ${GLSL_NOISE}
        void main(){ float d=length(v)+.35*(vn(vec3(v*4.,vC.r*9.))-.5); float s=smoothstep(.95,.25,d)*.75*(1.-smoothstep(.7,1.,vS)), h=smoothstep(.42,.0,d)*exp(-vA*2.4); if(s+h<.004) discard; gl_FragColor=vec4(vC*h*3.,s*(1.-.5*h)); ${OUT} }` }), 6);
    // --- ondas, columnas, esferas, portales y tajos ---
    const geo = { ring: new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), col: new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), ball: new THREE.SphereGeometry(1, 28, 18), door: new THREE.PlaneGeometry(2, 2), arc: new THREE.PlaneGeometry(2, 2) };
    const FR = {
      ring: 'float d=length(v); float w=mix(.22,.05,uK); a=smoothstep(1.-w,1.-w*.25,d)*smoothstep(1.,.985,d)*1.6+smoothstep(1.,.0,1.-d)*.12*step(d,1.); a*=.75+.5*vn(vec3(v*9.,uT*2.));',
      col: 'float h=1.-uv0.y; a=h*h*(.25+1.1*vn(vec3(uv0.x*22.,uv0.y*2.5-uT*1.8,uK*3.)))*pow(abs(dot(normalize(vN),normalize(vV))),1.6);',
      wave: 'float h=1.-uv0.y; a=(.10+.75*pow(h,5.)+.35*smoothstep(.04,.0,abs(fract(uv0.y*5.-uT)-.5)))*(.6+.6*vn(vec3(uv0.x*60.,uv0.y*4.,uT)));',
      ball: 'float n=1.-abs(dot(normalize(vN),normalize(vV))); a=pow(n,2.)*smoothstep(1.,.72,n)*2.4*(.35+1.1*vn(vP*5.+uT*2.))+.12*vn(vP*4.+uT);',
      door: 'vec2 q=v*vec2(1.,1.); float d=length(q),an=atan(q.y,q.x); float n=vn(vec3(cos(an)*2.4,sin(an)*2.4,d*4.-uT*3.)); float open=smoothstep(0.,.18,uK)*smoothstep(1.,.65,uK); float r=.86*open; a=smoothstep(.16,.0,abs(d-r+.12*(n-.5)))*2.2*step(.02,open); float in_=smoothstep(r,r-.16,d); k=in_*.92; c=mix(c,c*.25+c*smoothstep(.55,.8,vn(vec3(q*rot(d*5.-uT*4.)*3.,uT*.7)))*1.2,in_); a=max(a,in_);',
      arc: 'float d=length(v),an=atan(v.x,v.y); float s=uK*3.6-1.9; a=smoothstep(.62,.85,d)*smoothstep(1.,.9,d)*smoothstep(s-1.3,s,an)*smoothstep(s+.12,s,an)*1.6;',
    };
    const VS = 'varying vec2 v,uv0; varying vec3 vN,vV,vP; void main(){ uv0=uv; v=uv*2.-1.; vP=position; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }';
    this.B = Array.from({ length: NB }, () => ({ on: false })); this.pools = {};
    const N = { ring: 6, col: 5, wave: 2, ball: 3, door: 4, arc: 2 };
    for (const kind in N) this.pools[kind] = Array.from({ length: N[kind] }, () => {
      const u = { uC: { value: new THREE.Color() }, uA: { value: 1 }, uK: { value: 0 }, uT: this.uT };
      const m = add(geo[kind === 'wave' ? 'col' : kind], new THREE.ShaderMaterial({ ...PREMUL, side: kind === 'ball' ? THREE.FrontSide : THREE.DoubleSide, uniforms: u, vertexShader: VS, fragmentShader: `varying vec2 v,uv0; varying vec3 vN,vV,vP; uniform vec3 uC; uniform float uA,uK,uT; ${GLSL_NOISE} mat2 rot(float a){ return mat2(cos(a),-sin(a),sin(a),cos(a)); } void main(){ float a=0.,k=0.; vec3 c=uC; ${FR[kind]} a*=uA; if(a<.003) discard; gl_FragColor=vec4(c*a,min(1.,k*uA)); ${OUT} }` }), 10);
      m.visible = false; return { m, u, t: 0, life: 0, kind, o: { r0: 0, r1: 1, h0: 1, h1: 1, a: 1, ease: 2 } };
    });
    this.act = [];
    // --- hilo de Ariadna ---
    const pg = this.pg = new THREE.BufferGeometry(); this.pp = new THREE.BufferAttribute(new Float32Array(NPATH * 6), 3); this.pu = new THREE.BufferAttribute(new Float32Array(NPATH * 4), 2); const ix = []; for (let i = 0; i < NPATH - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    pg.setAttribute('position', this.pp); pg.setAttribute('uv', this.pu); pg.setIndex(ix); this.pathU = { uT: this.uT, uA: { value: 0 }, uMe: { value: new THREE.Vector3() }, uC: { value: C('#ffc65c') }, uB: { value: 0 } };
    this.path = add(pg, new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: this.pathU, vertexShader: 'varying vec2 v; varying float vD; uniform vec3 uMe; void main(){ v=uv; vD=distance(position.xz,uMe.xz); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 v; varying float vD; uniform vec3 uC; uniform float uT,uA,uB; void main(){ float y=abs(v.y); float core=smoothstep(mix(.16,.26,uB),.0,y), glow=pow(max(0.,1.-y),2.2)*mix(.16,.34,uB); float f=fract(v.x*.32-uT*.75); float pulse=smoothstep(.0,.75,f)*smoothstep(1.,.93,f); float a=(core*(.42+1.3*pulse)+glow*(.6+.9*pulse))*uA*smoothstep(.7,2.4,vD)*mix(smoothstep(34.,10.,vD),1.,uB); if(a<.004) discard; gl_FragColor=vec4(mix(uC,vec3(1.,.95,.8),core*pulse*.7)*a,0.); ${OUT} }` }), 7);
    this.path.visible = false; this.pathT = 0; this.pathN = 0; this.pts = [];
    this.light = new THREE.PointLight('#ffffff', 0, 14, 1.8); this.group.add(this.light); this.lk = 0; this.ld = 1;
    this.prev = new Map(); this.dash = new Map(); this.S = null;
  }

  // ---------- primitivas ----------
  p(kind, x, y, z, vx, vy, vz, life, s0, s1, c, a = 1, g = 0, drag = 0, k = random() * 6.28, delay = 0) {
    const R = this.P, i = R.next(), [P, Vv, S, Cc, K] = R.a; P.setXYZW(i, x, y, z, this.t + delay); Vv.setXYZW(i, vx, vy, vz, life); S.setXYZW(i, s0, s1, g, drag); Cc.setXYZW(i, c.r, c.g, c.b, a); K.setXY(i, kind, k);
  }
  /** Chispas en abanico alrededor de una normal. */
  sparks(n, x, y, z, nx, ny, nz, sp, c, { life = 0.35, size = 0.014, g = 9, spread = 0.9, kind = STREAK, k = 0.028, a = 1, drag = 2 } = {}) {
    for (let i = 0; i < n; i++) { const u = rnd(-1, 1), th = random() * 2 * PI, r = Math.sqrt(1 - u * u), q = sp * rnd(0.35, 1); this.p(kind, x, y, z, (nx + cos(th) * r * spread) * q, (ny + u * spread) * q, (nz + sin(th) * r * spread) * q, life * rnd(0.5, 1.2), size, size * 0.3, c, a, g, drag, kind === STREAK ? k : undefined); }
  }
  puff(n, x, y, z, sp, s0, s1, c, a = 0.35, life = 0.9, up = 0.4) { for (let i = 0; i < n; i++) { const th = random() * 2 * PI, q = sp * rnd(0.3, 1); this.p(PUFF, x + rnd(-0.1, 0.1), y + rnd(-0.1, 0.1), z + rnd(-0.1, 0.1), cos(th) * q, rnd(-0.1, 1) * up, sin(th) * q, life * rnd(0.7, 1.3), s0, s1 * rnd(0.7, 1.2), c, a, 0, 2.4); } }
  tracer(a, x, y, z, c, w, life) { const R = this.T, i = R.next(), [A, B, Cc] = R.a; A.setXYZW(i, a.x, a.y, a.z, this.t); B.setXYZW(i, x, y, z, life); Cc.setXYZW(i, c.r, c.g, c.b, w); }
  decal(x, y, z, nx, ny, nz, size, c, life = 11) { const R = this.D, i = R.next(), [P, N, Cc] = R.a; P.setXYZW(i, x, y, z, this.t); N.setXYZW(i, nx, ny, nz, size); Cc.setXYZW(i, c.r, c.g, c.b, life); }
  burst(kind, x, y, z, c, life, o) {
    const L = this.pools[kind]; let b = L[0]; for (const q of L) { if (!q.m.visible) { b = q; break; } if (q.t / q.life > b.t / b.life) b = q; }
    b.t = 0; b.life = life; b.m.visible = true; b.m.position.set(x, y, z); b.m.rotation.set(o.rx || 0, o.yaw || 0, o.rz || 0, 'YXZ'); b.u.uC.value.copy(c); Object.assign(b.o, { r0: 0.1, r1: 1, h0: 1, h1: 1, a: 1, ease: 2, hold: 0 }, o); if (!this.act.includes(b)) this.act.push(b);
  }
  flash(x, y, z, c, k, d = 10) { if (k < this.light.intensity * 0.6) return; this.light.position.set(x, y, z); this.light.color.copy(c); this.light.intensity = this.lk = k; this.light.decay = 1.8; this.ld = d; }
  clear() { this.P.reset(); this.T.reset(); this.D.reset(); for (const b of this.act) b.m.visible = false; this.act.length = 0; this.path.visible = false; this.pathN = 0; this.light.intensity = 0; this.dash.clear(); }

  // ---------- sucesos ----------
  event(e, V) {
    const { S, me } = V, who = e.id !== undefined ? playerById(S, e.id) : null, acc = who ? (this._acc ||= new THREE.Color()).set(playerColor(S, who)) : WHITE, mine = who && me && who.id === me.id;
    switch (e.t) {
      case 'fire': return this.fire(e, V, who, acc, mine);
      case 'hit': if (who && (e.w === 'melee' || e.w === 'trap')) { this.sparks(8, who.x, who.y + 1.1, who.z, 0, 0.3, 0, 3, acc, { kind: SHARD, size: 0.06, life: 0.4 }); } if (who && e.head && !mine) this.p(STAR, who.x, who.y + 1.62, who.z, 0, 0, 0, 0.16, 0.5, 0.7, WHITE, 0.7); return;
      case 'melee': if (who) { const y = who.yaw, d = mine ? 0.9 : 0.7; this.burst('arc', who.x - sin(y) * d, who.y + (mine ? 1.38 : 1.25), who.z - cos(y) * d, _c.copy(acc).lerp(WHITE, 0.4), 0.2, { r0: mine ? 0.55 : 0.8, r1: mine ? 0.7 : 1, a: mine ? 0.5 : 0.9, yaw: y, rx: -1.15, rz: 0.35 }); } return;
      case 'boom': return this.boom(e);
      case 'kill': {
        const { x, y, z } = e; this.sparks(26, x, y + 1.1, z, 0, 0.35, 0, 5.2, acc, { kind: SHARD, size: 0.085, life: 0.9, g: 7 }); this.sparks(14, x, y + 1.1, z, 0, 0.3, 0, 6.5, WHITE, { life: 0.4 }); this.p(STAR, x, y + 1.15, z, 0, 0, 0, 0.22, 1.5, 2, acc, 0.8);
        for (let i = 0; i < 26; i++) this.p(SOFT, x + rnd(-0.35, 0.35), y + rnd(0.1, 1.5), z + rnd(-0.35, 0.35), rnd(-0.2, 0.2), rnd(0.5, 1.6), rnd(-0.2, 0.2), rnd(0.9, 2), 0.07, 0.02, acc, 0.9, 0, 0.6, 0, rnd(0.2, 0.9));
        this.burst('ring', x, y + 0.05, z, acc, 0.55, { r0: 0.2, r1: 2.6, a: 0.8 }); if (!mine) this.flash(x, y + 1.2, z, acc, 14, 7); if (e.drop) this.burst('col', x, y, z, GOLD, 1.1, { r0: 0.9, r1: 0.4, h0: 0.5, h1: 5, a: 0.8 }); return;
      }
      case 'spawn': if (S.phase === 'live' && !mine) { this.burst('col', e.x, 0, e.z, acc, 0.8, { r0: 0.75, r1: 0.35, h0: 1.5, h1: 4, a: 0.7 }); this.burst('ring', e.x, 0.05, e.z, acc, 0.6, { r0: 0.3, r1: 1.7, a: 0.7 }); } return;
      case 'ability': return this.ability(e, V, who, acc, mine);
      case 'ult': return this.ult(e, V, who, acc, mine);
      case 'trap': { const c = CC.mora; this.sparks(18, e.x, 0.2, e.z, 0, 0.9, 0, 5, c, { kind: SHARD, size: 0.09, life: 0.6 }); this.burst('ring', e.x, 0.05, e.z, c, 0.5, { r0: 0.2, r1: 2, a: 1.2 }); this.burst('col', e.x, 0, e.z, c, 0.9, { r0: 0.6, r1: 0.5, h0: 0.3, h1: 2, a: 0.9 }); this.puff(5, e.x, 0.3, e.z, 1.2, 0.4, 1.1, C_MOSS, 0.4); this.flash(e.x, 0.8, e.z, c, 12, 8); return; }
      case 'entDie':
        if (e.kind === 'decoy') this.vanish(e.x, e.z, CC.nox); else if (e.kind === 'trap') { this.sparks(10, e.x, 0.15, e.z, 0, 0.7, 0, 3, CC.mora, { kind: SHARD, size: 0.07, life: 0.5 }); }
        else if (e.kind === 'wall') { this.puff(16, e.x, 1.2, e.z, 2.4, 0.6, 2.4, DUST, 0.5, 1.4, 1.2); for (let i = 0; i < 26; i++) this.p(SHARD, e.x + rnd(-1.4, 1.4), rnd(0.3, 3), e.z + rnd(-1.4, 1.4), rnd(-2.5, 2.5), rnd(0, 3), rnd(-2.5, 2.5), rnd(0.7, 1.3), 0.2, 0.12, ASH, 0.8, 12); } return;
      case 'sigil': if (who) { const { x, y, z } = who; this.burst('ring', x, y + 0.05, z, GOLD, 0.6, { r0: 0.2, r1: 2.3, a: 1 }); if (!mine) this.burst('col', x, y, z, GOLD, 0.9, { r0: 0.7, r1: 0.25, h0: 1, h1: 5, a: 0.9 }); for (let i = 0; i < 28; i++) { const a = i / 28 * 2 * PI; this.p(SOFT, x + cos(a) * 1, y + rnd(0.2, 1.2), z + sin(a) * 1, -cos(a) * 1.1 - sin(a) * 2, rnd(0.6, 2.2), -sin(a) * 1.1 + cos(a) * 2, rnd(0.5, 1), 0.1, 0.02, GOLD, 1, 0, 1.4); } if (!mine) this.flash(x, y + 1.3, z, GOLD, 16, 6); } return;
      case 'marked': if (who && !mine) this.burst('ring', who.x, who.y + 0.05, who.z, acc, 0.9, { r0: 0.3, r1: 5, a: 1 }); return;
      case 'extractStart': if (who) this.burst('ring', who.x, who.y + 0.05, who.z, acc, 0.8, { r0: 4.5, r1: 0.6, a: 1.1, ease: 1 }); return;
      case 'escape': if (who) { const { x, z } = who; this.burst('col', x, 0, z, WHITE, 1.6, { r0: 0.5, r1: 2.4, h0: 6, h1: 26, a: 1.4 }); this.burst('col', x, 0, z, acc, 2.4, { r0: 1.2, r1: 4, h0: 4, h1: 16, a: 1 }); this.burst('ring', x, 0.05, z, acc, 1.2, { r0: 0.4, r1: 9, a: 1.4 }); this.sparks(60, x, 1.2, z, 0, 0.9, 0, 9, acc, { kind: SHARD, size: 0.12, life: 1.5, g: 5 }); this.flash(x, 2, z, acc, 40, 3); } return;
      case 'heal': case 'pickup': if (who && !mine) for (let i = 0; i < 16; i++) this.p(SOFT, who.x + rnd(-0.4, 0.4), who.y + rnd(0.1, 1.4), who.z + rnd(-0.4, 0.4), 0, rnd(0.5, 1.4), 0, rnd(0.5, 1), 0.09, 0.02, GREEN, 0.9); return;
      case 'mobSpawn': if (e.k !== 'boss') { this.puff(8, e.x, 0.3, e.z, 1.3, 0.4, 1.4, e.k === 'goblin' ? C_MOSS : e.k === 'lost' ? DUST : SMOKE, 0.5, 0.9, 0.7); this.burst('ring', e.x, 0.05, e.z, BLOOD[e.k], 0.6, { r0: 0.2, r1: 1.6, a: 0.8 }); } return;
      case 'mobHit': if (e.by !== undefined) { const y = MOBS[e.k].h * 0.6; this.sparks(6, e.x, y, e.z, 0, 0.4, 0, 3, BLOOD[e.k], { kind: SHARD, size: 0.055, life: 0.4 }); } return;
      case 'mobDie': { const b = e.k === 'boss' || e.k === 'cyclops', c = BLOOD[e.k], y = MOBS[e.k].h * 0.5; this.sparks(b ? 60 : 20, e.x, y, e.z, 0, 0.5, 0, b ? 8 : 4.5, c, { kind: SHARD, size: b ? 0.13 : 0.08, life: b ? 1.3 : 0.7, g: 7 }); this.puff(b ? 16 : 6, e.x, y, e.z, b ? 3 : 1.4, 0.5, b ? 2.6 : 1.4, b ? SMOKE : e.k === 'goblin' ? C_MOSS : SMOKE, 0.5, 1.2, 1); this.burst('ring', e.x, 0.05, e.z, c, 0.6, { r0: 0.3, r1: b ? 8 : 2, a: 1 }); if (b) { this.burst('col', e.x, 0, e.z, GOLD, 1.6, { r0: 0.8, r1: 1.8, h0: 3, h1: 14, a: 1 }); this.flash(e.x, 2, e.z, GOLD, 34, 4); } return; }
      case 'roar': this.burst('ring', e.x, 0.06, e.z, RED, 0.8, { r0: 0.6, r1: e.hot ? 5 : 9, a: 1 }); if (e.hot) this.puff(6, e.x, 0.2, e.z, 1.6, 0.4, 1.3, DUST, 0.4, 0.8, 0.4); return;
      case 'gaze': this.burst('ring', e.x, 1.6, e.z, GAZE, 0.5, { r0: 0.3, r1: 7, a: 1.3 }); this.burst('ball', e.x, 1.6, e.z, GAZE, 0.35, { r0: 0.2, r1: 1.4, a: 1.2 }); this.flash(e.x, 1.7, e.z, GAZE, 26, 4);
        for (const id of e.got) { const p = playerById(S, id); if (p) { this.puff(8, p.x, p.y + 0.8, p.z, 0.8, 0.3, 1, ASH, 0.6, 1.1, 0.3); this.sparks(20, p.x, p.y + 1, p.z, 0, 0.5, 0, 3, ASH, { kind: SHARD, size: 0.09, life: 0.8, g: 8 }); } } return;
      case 'beam': { const h = MOBS.cyclops.beam.height, o = _v2.set(e.x, h + 0.25, e.z), L = hypot(e.ex - e.x, e.ez - e.z) || 1; for (const [w, c, l] of [[0.34, RED, 0.45], [0.16, HOT, 0.38], [0.07, WHITE, 0.3]]) for (let i = 0; i < 2; i++) this.tracer(o, e.ex, h, e.ez, c, w, l);
        for (let d = 1; d < L; d += 1.1) this.p(SOFT, e.x + (e.ex - e.x) * d / L, h + rnd(-0.1, 0.1), e.z + (e.ez - e.z) * d / L, rnd(-0.4, 0.4), rnd(-0.2, 0.6), rnd(-0.4, 0.4), rnd(0.3, 0.7), 0.35, 0.05, RED, 0.9, 0, 1);
        this.sparks(26, e.ex, h, e.ez, (e.x - e.ex) / L, 0.3, (e.z - e.ez) / L, 7, HOT, { life: 0.6 }); this.puff(6, e.ex, h, e.ez, 1.4, 0.3, 1.2, SMOKE, 0.5); this.flash(e.ex, h, e.ez, RED, 26, 5); return; }
      case 'chain': { // Keraunos: quiebros de luz de un cuerpo al siguiente
        for (let i = 1; i < e.pts.length; i++) { const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i], n = 5; let px = ax, py = 1.2, pz = az; for (let j = 1; j <= n; j++) { const k = j / n, q = j < n ? 0.32 : 0, x = ax + (bx - ax) * k + rnd(-q, q), y = 1.2 + rnd(-q, q), z = az + (bz - az) * k + rnd(-q, q); this.tracer(_v2.set(px, py, pz), x, y, z, BOLT, 0.05, 0.28); this.tracer(_v2.set(px, py, pz), x, y, z, WHITE, 0.018, 0.2); px = x; py = y; pz = z; } this.sparks(10, bx, 1.2, bz, 0, 0.4, 0, 5, BOLT, { life: 0.4 }); }
        this.flash(e.pts.at(-1)[0], 1.4, e.pts.at(-1)[1], BOLT, 20, 7); return; }
      case 'down': this.burst('ring', e.x, 0.05, e.z, RED, 0.9, { r0: 0.3, r1: 3.2, a: 1 }); return;
      case 'raise': if (who) { this.burst('col', who.x, 0, who.z, GREEN, 0.9, { r0: 0.7, r1: 0.3, h0: 0.5, h1: 4, a: 0.8 }); this.burst('ring', who.x, 0.05, who.z, GREEN, 0.7, { r0: 0.3, r1: e.by ? 2.2 : 4, a: 1 }); } return;
      case 'perk': case 'forge': if (who) { const c = _c.set(e.t === 'perk' ? PERKS[e.k].color : '#ffb12e').clone(); this.bloomAt(who.x, 0.9, who.z, c, 2.4); } return;
      case 'boon': { const B = BOONS[e.k]; if (who) this.bloomAt(who.x, 0.9, who.z, B.color, e.k === 'wrath' ? 16 : 4); return; }
      case 'hop': if (who) { const k = min(1, max(0, ((e.v || 9) - 8) / 7)); this.puff(3, who.x, 0.1, who.z, 1.4, 0.25, 0.9, DUST, 0.3, 0.6, 0.2); this.burst('ring', who.x, 0.05, who.z, _c.copy(DUST).lerp(acc, k), 0.4, { r0: 0.3, r1: 1.2 + k * 1.6, a: 0.4 + k * 0.6 }); } return;
      case 'charge': if (e.id[0] === 'g') { this.puff(5, e.x, 0.2, e.z, 1.6, 0.3, 1, DUST, 0.4, 0.7, 0.3); return; } this.puff(12, e.x, 0.3, e.z, 2.6, 0.6, 2, DUST, 0.5, 1, 0.6); this.flash(e.x, 1.4, e.z, RED, 16, 6); return;
      case 'slam': this.puff(18, e.x, 1, e.z, 3.2, 0.7, 2.6, DUST, 0.5, 1.4, 1.2); this.sparks(24, e.x, 1.4, e.z, 0, 0.6, 0, 7, HOT, { life: 0.5, size: 0.02 }); this.burst('ring', e.x, 0.05, e.z, DUST, 0.6, { r0: 0.5, r1: 6, a: 0.9 }); return;
      case 'slide': if (who) { this.puff(mine ? 3 : 7, who.x, 0.1, who.z, 1.2, 0.25, 1, DUST, 0.32, 0.7, 0.15); this.sparks(mine ? 5 : 10, who.x, 0.08, who.z, -who.vx * 0.1, 0.5, -who.vz * 0.1, 3, HOT, { life: 0.3, size: 0.01 }); } return;
      case 'walljump': if (who) { const x = who.x - (e.nx || 0) * 0.4, z = who.z - (e.nz || 0) * 0.4; this.puff(5, x, who.y + 0.3, z, 1, 0.2, 0.8, DUST, 0.35, 0.6, 0.2); this.sparks(8, x, who.y + 0.3, z, (e.nx || 0) * 0.8, 0.3, (e.nz || 0) * 0.8, 3.2, HOT, { life: 0.28, size: 0.01 }); } return;
      case 'throw': return;
      case 'land': if (who && !mine) this.puff(3, who.x, 0.08, who.z, 0.9, 0.2, 0.6, DUST, 0.22, 0.5, 0.1); return;
    }
  }

  fire(e, V, who, acc, mine) {
    const w = WEAPONS[e.w], m = this.getMuzzle(e.id, mine) || _v.set(e.o[0], e.o[1] - 0.15, e.o[2]), big = e.w === 'thunder' || e.w === 'keraunos' ? 1.5 : e.w === 'needle' ? 1.35 : e.w === 'reaper' ? 1 : 0.75, ads = mine ? 1 - 0.55 * (V.local?.ads || 0) : 1, mx = m.x, my = m.y, mz = m.z; if (!w || !e.ends) return;
    const c = _c.copy(acc).lerp(WHITE, 0.3), quiet = who?.fx?.invis > 0 && !mine; let first = null;
    for (const q of e.ends) {
      const [x, y, z, nx, ny, nz, k] = q; first ||= q;
      this.tracer(_v2.set(mx, my, mz), x, y, z, c, e.w === 'needle' ? 0.028 : e.w === 'thunder' ? 0.009 : 0.014, e.w === 'needle' ? 0.5 : e.w === 'thunder' ? 0.13 : 0.17);
      if (k === 'wall') { const n = e.w === 'thunder' ? 3 : e.w === 'needle' ? 14 : 6; this.sparks(n, x + nx * 0.03, y + ny * 0.03, z + nz * 0.03, nx, ny, nz, 4.2, HOT, { life: 0.3 }); this.p(SOFT, x + nx * 0.04, y + ny * 0.04, z + nz * 0.04, 0, 0, 0, 0.12, 0.3, 0.12, c, 0.9); if (e.w !== 'thunder' || random() < 0.4) this.p(PUFF, x + nx * 0.08, y + ny * 0.08, z + nz * 0.08, nx * 0.7, ny * 0.7 + 0.25, nz * 0.7, rnd(0.5, 0.8), 0.12, 0.5 * big, DUST, 0.32, 0, 2); if (nx || ny || nz) this.decal(x, y, z, nx, ny, nz, e.w === 'needle' ? 0.34 : e.w === 'thunder' ? 0.12 : 0.17, acc); }
      else if (k === 'body') { this.sparks(e.w === 'thunder' ? 2 : 6, x, y, z, 0, 0.35, 0, 3, WHITE, { life: 0.22, size: 0.011 }); this.sparks(e.w === 'thunder' ? 1 : 4, x, y, z, 0, 0.4, 0, 2.2, RED, { kind: SHARD, size: 0.045, life: 0.35, a: 0.9 }); }
    }
    if (quiet || !first) return; const L = hypot(first[0] - mx, first[1] - my, first[2] - mz) || 1, dx = (first[0] - mx) / L, dy = (first[1] - my) / L, dz = (first[2] - mz) / L, sc = big * ads * (mine ? 0.55 : 1);
    this.p(STAR, mx + dx * 0.05, my + dy * 0.05, mz + dz * 0.05, 0, 0, 0, 0.06, 0.42 * sc, 0.55 * sc, c, mine ? 0.75 : 1.3); this.p(SOFT, mx + dx * 0.12, my + dy * 0.12, mz + dz * 0.12, dx * 2, dy * 2, dz * 2, 0.09, 0.3 * sc, 0.16 * sc, c, 1.1);
    this.sparks(mine ? 3 : 5, mx, my, mz, dx * 1.6, dy * 1.6, dz * 1.6, 3.4 * big, c, { life: 0.13, spread: 0.5, g: 0, size: 0.009 }); if (big > 1) this.p(PUFF, mx + dx * 0.2, my + dy * 0.2, mz + dz * 0.2, dx * 1.5, dy + 0.3, dz * 1.5, 0.6, 0.1, 0.55, DUST, mine ? 0.12 : 0.28, 0, 2);
    this.flash(mx, my, mz, c, 5 * big, 26);
  }
  /** Estallido de color a ras de suelo (dones, ofrendas, la Llama). */
  bloomAt(x, y, z, color, r) { const c = C(color); this.burst('ring', x, 0.05, z, c, 0.8, { r0: 0.3, r1: r, a: 1.2 }); this.burst('col', x, 0, z, c, 0.9, { r0: 0.8, r1: 0.3, h0: 0.6, h1: 4, a: 0.7 }); this.sparks(22, x, y, z, 0, 0.6, 0, 4.5, c, { kind: SHARD, size: 0.07, life: 0.8, g: 5 }); this.flash(x, y + 0.6, z, c, 18, 5); }
  /** Astillas de una grieta. */
  debris(x, y, z, n, dust) { this.sparks(n, x, y, z, 0, 0.3, 0, dust ? 4 : 2, WOOD, { kind: SHARD, size: 0.09, life: 0.8, g: 9 }); if (dust) this.puff(4, x, y, z, 1.2, 0.3, 1.1, DUST, 0.35, 0.8, 0.3); }
  /** Un sello que se hunde: polvo a lo ancho del vano. */
  gate(x, z) { this.puff(18, x, 0.3, z, 2.6, 0.6, 2.4, DUST, 0.5, 1.5, 0.9); this.sparks(30, x, 1.8, z, 0, 0.3, 0, 6, GOLD, { life: 0.7 }); this.burst('ring', x, 0.05, z, GOLD, 0.9, { r0: 0.4, r1: 5, a: 1 }); this.flash(x, 1.8, z, GOLD, 18, 4); }
  boom({ x, y, z }) {
    const r = NADE.radius; this.flash(x, y + 0.7, z, HOT, 60, 6); this.burst('ball', x, y + 0.3, z, HOT, 0.4, { r0: 0.5, r1: r * 0.55, a: 0.55 }); this.burst('ring', x, 0.05, z, HOT, 0.55, { r0: 0.4, r1: r, a: 1.3 });
    this.p(STAR, x, y + 0.5, z, 0, 0, 0, 0.16, 4, 5, WHITE, 1); for (let i = 0; i < 12; i++) this.p(SOFT, x + rnd(-0.5, 0.5), y + rnd(0.1, 0.9), z + rnd(-0.5, 0.5), rnd(-3, 3), rnd(0, 3), rnd(-3, 3), rnd(0.2, 0.42), 1.5, 0.5, HOT, 0.9, 0, 4);
    this.sparks(44, x, y + 0.25, z, 0, 0.35, 0, 12, GOLD, { life: 0.6, size: 0.022, g: 12, spread: 1 }); this.puff(12, x, y + 0.6, z, 2.6, 0.8, 2.7, SMOKE, 0.5, 1.4, 1.3); this.decal(x, 0, z, 0, 1, 0, 2.6, HOT, 14);
  }
  vanish(x, z, c) { this.puff(12, x, 1, z, 1.2, 0.5, 1.5, C_NOX, 0.6, 1, 0.9); this.sparks(16, x, 1.1, z, 0, 0.2, 0, 3, c, { kind: SHARD, size: 0.07, life: 0.6, g: 3 }); this.burst('ring', x, 0.05, z, c, 0.45, { r0: 0.2, r1: 1.8, a: 0.9 }); }

  ability(e, V, who, acc, mine) {
    const c = CC[e.char], { x, z } = e, y = e.yaw ?? who?.yaw ?? 0, dx = -sin(y), dz = -cos(y);
    switch (e.char) {
      case 'vesper': { // portal a cada lado del muro
        const tx = e.tx ?? x, tz = e.tz ?? z; for (const [px, pz, s] of [[x + dx * 0.3, z + dz * 0.3, 1], [tx - dx * 0.3, tz - dz * 0.3, -1]]) { if (mine && s < 0) { this.sparks(12, px, 1.1, pz, dx, 0.2, dz, 4, c, { kind: SHARD, size: 0.07, life: 0.5, g: 2 }); continue; } this.burst('door', px, 1.05, pz, c, 0.95, { r0: 0.95, r1: 0.95, h0: 1.3, h1: 1.3, yaw: y, a: 1.2, flat: 1 }); this.sparks(18, px, 1.1, pz, dx * s * -0.4, 0.2, dz * s * -0.4, 3.4, c, { kind: SHARD, size: 0.09, life: 0.7, g: 1.5 }); this.puff(5, px, 0.9, pz, 1, 0.5, 1.4, C_VES, 0.5, 0.9, 0.5); }
        this.burst('ring', tx, 0.05, tz, c, 0.6, { r0: 0.2, r1: 3, a: 1 }); this.flash(tx, 1.2, tz, c, 16, 7); return;
      }
      case 'brann': { const bx = e.tx ?? x + dx * 3, bz = e.tz ?? z + dz * 3, al = Math.abs(dx) > Math.abs(dz); for (let i = 0; i < 24; i++) { const o = rnd(-2.3, 2.3), s = random() < 0.5 ? -1 : 1, px = bx + (al ? s * 0.45 : o), pz = bz + (al ? o : s * 0.45); this.p(PUFF, px, 0.15, pz, al ? s * rnd(0.5, 2) : rnd(-0.5, 0.5), rnd(0.3, 1.8), al ? rnd(-0.5, 0.5) : s * rnd(0.5, 2), rnd(0.7, 1.4), 0.4, 1.5, DUST, 0.45, 0, 2.2); if (i % 2) this.p(SHARD, px, 0.2, pz, rnd(-2, 2), rnd(2, 5), rnd(-2, 2), 0.8, 0.13, 0.08, ASH, 0.8, 12); } this.sparks(16, bx, 0.3, bz, 0, 1, 0, 5, HOT, { life: 0.5 }); this.flash(bx, 1, bz, c, 12, 7); return; }
      case 'iria': { const R = CHARS.iria.q.radius; this.burst('ring', x, 0.07, z, c, 1.05, { r0: 0.5, r1: R, a: 1.5, ease: 1.5 }); this.burst('wave', x, 0, z, c, 1.05, { r0: 0.5, r1: R, h0: WALL_H * 0.8, h1: WALL_H * 0.8, a: mine ? 0.55 : 0.75, ease: 1.5 }); this.burst('ring', x, 0.05, z, WHITE, 0.6, { r0: 0.2, r1: 4, a: 0.7 }); for (const id of e.found || []) { const p = playerById(V.S, id); if (p) for (let i = 0; i < 10; i++) this.p(SOFT, p.x + rnd(-0.4, 0.4), p.y + rnd(0.2, 1.8), p.z + rnd(-0.4, 0.4), 0, rnd(0.3, 1), 0, 0.8, 0.1, 0.02, c, 1, 0, 0, 0, 0.4); } return; }
      case 'kite': this.dash.set(e.id, 0.34); this.burst('ring', x, 0.05, z, c, 0.4, { r0: 0.3, r1: 2.2, a: 1 }); this.puff(4, x, 0.15, z, 1.6, 0.3, 0.9, DUST, 0.3, 0.6, 0.2); this.sparks(12, x, 0.6, z, -dx, 0.3, -dz, 5, c, { life: 0.3 }); return;
      case 'mora': { if (!mine && V.me && who && who.team !== V.me.team) { this.puff(2, x + dx, 0.1, z + dz, 0.5, 0.2, 0.5, C_MOSS, 0.25, 0.5, 0.2); return; } const px = x + dx * 1.2, pz = z + dz * 1.2; this.burst('ring', px, 0.05, pz, c, 0.6, { r0: 1.2, r1: 0.3, a: 1, ease: 1 }); this.sparks(10, px, 0.1, pz, 0, 1, 0, 2.4, c, { kind: SHARD, size: 0.05, life: 0.5 }); return; }
      case 'nox': if (mine || (who && V.me && who.team === V.me.team)) this.vanish(x, z, c); else this.puff(3, x, 0.6, z, 0.7, 0.3, 0.9, C_NOX, 0.3, 0.6, 0.4); return;
    }
  }
  ult(e, V, who, acc, mine) {
    const c = CC[e.char], { x, z } = e, y = who?.y || 0; if (!mine || e.char === 'brann' || e.char === 'mora') this.burst('col', x, y, z, c, 1.2, { r0: 0.4, r1: 1.5, h0: 2, h1: 9, a: 1 }); this.burst('ring', x, y + 0.05, z, c, 0.9, { r0: 0.3, r1: 7, a: 1.3 }); this.flash(x, y + 1.6, z, c, 26, 4.5);
    this.sparks(30, x, y + 1.1, z, 0, 0.5, 0, 7, c, { kind: SHARD, size: 0.1, life: 0.9, g: 4 });
    if (e.char === 'brann') { this.burst('ring', x, 0.06, z, HOT, 1.6, { r0: 1, r1: 34, a: 1.3, ease: 1.4 }); this.puff(18, x, 0.3, z, 4, 0.7, 2.6, DUST, 0.45, 1.6, 0.8); }
    if (e.char === 'iria') this.burst('wave', x, 0, z, c, 1.6, { r0: 0.5, r1: 46, h0: 3.8, h1: 3.8, a: 0.6, ease: 1.4 });
    if (e.char === 'mora') { this.puff(22, x, 0.5, z, 4.5, 0.7, 2.6, C_MOSS, 0.5, 1.6, 0.8); }
    if (e.char === 'nox') { this.burst('ball', x, y + 1, z, C_NOX, 0.7, { r0: 0.3, r1: 5, a: 0.9 }); this.puff(18, x, 1, z, 2.6, 0.7, 2.2, BLACK, 0.7, 1.2, 0.8); }
    if (e.char === 'vesper') this.burst('ball', x, y + 1.1, z, c, 0.6, { r0: 0.3, r1: 2.6, a: 1 }); if (e.char === 'kite') this.sparks(26, x, y + 0.9, z, 0, 0.2, 0, 10, WHITE, { life: 0.35, g: 0 });
  }

  // ---------- continuo ----------
  update(V) {
    const dt = min(V.dt, 0.05), { S, me } = V; this.t += dt; this.uT.value = this.t; if (this.t > 2000) { this.t = 1; this.clear(); }
    for (let i = this.act.length - 1; i >= 0; i--) {
      const b = this.act[i], o = b.o; b.t += dt; const k = b.t / b.life; if (k >= 1) { b.m.visible = false; this.act.splice(i, 1); continue; }
      const q = 1 - (1 - k) ** o.ease, r = o.r0 + (o.r1 - o.r0) * q, h = o.h0 + (o.h1 - o.h0) * q; b.u.uK.value = k; b.u.uA.value = o.a * (o.flat ? 1 : (1 - k) ** 1.4 * min(1, k * 14));
      if (b.kind === 'col' || b.kind === 'wave') b.m.scale.set(r, h, r); else if (b.kind === 'door') b.m.scale.set(r, h, 1); else b.m.scale.setScalar(r);
    }
    this.light.intensity = this.lk *= Math.exp(-this.ld * dt); if (this.lk < 0.02) this.light.intensity = this.lk = 0;
    if (S && me) for (const p of S.players) {
      const mine = p.id === me.id, d = this.dash.get(p.id); let v = this.prev.get(p.id); if (!v) this.prev.set(p.id, (v = { x: p.x, z: p.z }));
      if (d) { const n = min(10, Math.ceil(hypot(p.x - v.x, p.z - v.z) / 0.35)), c = CC.kite, L = hypot(p.vx, p.vz) || 1; for (let i = 0; i < n; i++) { const k = i / n, x = v.x + (p.x - v.x) * k, z = v.z + (p.z - v.z) * k; for (let j = 0; j < 3; j++) this.p(STREAK, x + rnd(-0.3, 0.3), p.y + rnd(0.15, 1.6), z + rnd(-0.3, 0.3), p.vx / L * 2, 0, p.vz / L * 2, rnd(0.25, 0.5), 0.02, 0.006, c, 0.9, 0, 3, 0.28); this.p(SOFT, x, p.y + 0.9, z, 0, 0, 0, 0.32, 0.8, 0.3, c, mine ? 0.12 : 0.35); } const nd = d - dt; if (nd > 0) this.dash.set(p.id, nd); else this.dash.delete(p.id); }
      v.x = p.x; v.z = p.z; if (!p.alive) continue; const inv = p.fx.invis > 0 && !mine; if (inv) continue; const acc = _c.set(playerColor(S, p));
      if (p.fx.over > 0 && hypot(p.vx, p.vz) > 2 && random() < dt * (mine ? 14 : 50)) this.p(STREAK, p.x + rnd(-0.3, 0.3), p.y + rnd(0.1, mine ? 0.7 : 1.6), p.z + rnd(-0.3, 0.3), -p.vx * 0.15, 0.2, -p.vz * 0.15, 0.4, 0.016, 0.005, CC.kite, 1, 0, 1, 0.35);
      if (p.slide && p.y < 0.2 && random() < dt * (mine ? 12 : 40)) { this.p(PUFF, p.x + rnd(-0.2, 0.2), 0.08, p.z + rnd(-0.2, 0.2), -p.vx * 0.08, 0.25, -p.vz * 0.08, 0.6, 0.15, 0.7, DUST, 0.28, 0, 2); if (random() < 0.5) this.p(STREAK, p.x, 0.06, p.z, -p.vx * 0.2 + rnd(-1, 1), rnd(0.6, 1.8), -p.vz * 0.2 + rnd(-1, 1), 0.3, 0.012, 0.004, HOT, 1, 9, 1, 0.03); }
      if (p.fx.ghost > 0 && random() < dt * (mine ? 8 : 34)) this.p(SHARD, p.x + rnd(-0.35, 0.35), p.y + rnd(0.1, 1.7), p.z + rnd(-0.35, 0.35), rnd(-0.2, 0.2), rnd(0.1, 0.6), rnd(-0.2, 0.2), rnd(0.5, 1), 0.07, 0.01, CC.vesper, 0.8);
      if (p.fx.root > 0 && random() < dt * 26) this.p(SOFT, p.x + rnd(-0.5, 0.5), p.y + 0.05, p.z + rnd(-0.5, 0.5), 0, rnd(0.6, 1.4), 0, 0.7, 0.09, 0.02, CC.mora, 1);
      if (p.heal > 0 && !mine && random() < dt * 24) this.p(SOFT, p.x + rnd(-0.35, 0.35), p.y + rnd(0.2, 1.3), p.z + rnd(-0.35, 0.35), 0, 0.8, 0, 0.7, 0.08, 0.02, GREEN, 0.9);
      if (p.extract > 0 && !p.contested) { // hélice de extracción
        const n = (random() < dt * 70 ? 1 : 0) + (random() < dt * 70 ? 1 : 0); for (let i = 0; i < n; i++) { const a = this.t * 5 + i * PI + rnd(-0.3, 0.3), r = 1.25 - p.extract * 0.5; this.p(SOFT, p.x + cos(a) * r, p.y + 0.05, p.z + sin(a) * r, -sin(a) * 1.5, rnd(1.6, 3.4 + p.extract * 3), cos(a) * 1.5, rnd(0.8, 1.4), 0.13, 0.03, random() < 0.3 ? WHITE : acc, 1, 0, 0.4); }
        if (this.t - (v.ex || 0) > 0.55 - p.extract * 0.25) { v.ex = this.t; this.burst('ring', p.x, p.y + 0.05, p.z, acc, 0.8, { r0: 2.2, r1: 0.4, a: 0.8, ease: 1 }); }
      }
    }
    this.thread(V, dt); this.P.flush(); this.T.flush(); this.D.flush();
  }
  /** Línea de oro sobre el suelo hasta el objetivo. */
  thread(V, dt) {
    const { S, me, world } = V, U = this.pathU, omni = me && (me.fx.omni > 0 || me.fx.thread > 0), on = me && me.alive && S.phase === 'live' && hasThread(S, me) && !V.local.spectating;
    U.uA.value += ((on && this.pathN ? 1 : 0) - U.uA.value) * min(1, dt * 7); U.uB.value += ((omni ? 1 : 0) - U.uB.value) * min(1, dt * 7); this.path.visible = U.uA.value > 0.02; if (!on) { this.pathT = 0; return; }
    U.uMe.value.set(me.x, 0, me.z); this.pathT -= dt; if (this.pathT > 0) return; this.pathT = 0.33;
    const o = objective(S, world, me); if (!o) { this.pathN = 0; return; }
    const R = world.path(me, o, 220), pts = this.pts; pts.length = 0; pts.push(me.x, me.z); for (const q of R) pts.push(q.x, q.z);
    // recorta el primer zigzag si ya vamos hacia la segunda celda
    if (R.length > 1 && hypot(R[1].x - me.x, R[1].z - me.z) < hypot(R[1].x - R[0].x, R[1].z - R[0].z) + 0.2 && world.los({ x: me.x, y: 0.6, z: me.z }, { x: R[1].x, y: 0.6, z: R[1].z })) pts.splice(2, 2);
    const w = omni ? 0.24 : 0.17, P = this.pp, Q = this.pu, n = pts.length / 2; let k = 0, len = 0, px = pts[0], pz = pts[1], tx = 0, tz = 1;
    const put = (x, z) => { if (k >= NPATH) return; const dx = x - px, dz = z - pz, L = hypot(dx, dz); if (L > 1e-3) { tx = dx / L; tz = dz / L; } len += L; P.setXYZ(k * 2, x - tz * w, 0.035, z + tx * w); P.setXYZ(k * 2 + 1, x + tz * w, 0.035, z - tx * w); Q.setXY(k * 2, len, -1); Q.setXY(k * 2 + 1, len, 1); k++; px = x; pz = z; };
    put(pts[0], pts[1]);
    for (let i = 1; i < n - 1; i++) { const ax = pts[i * 2 - 2], az = pts[i * 2 - 1], bx = pts[i * 2], bz = pts[i * 2 + 1], cx = pts[i * 2 + 2], cz = pts[i * 2 + 3], ab = hypot(bx - ax, bz - az) || 1, bc = hypot(cx - bx, cz - bz) || 1; if (Math.abs((bx - ax) / ab - (cx - bx) / bc) + Math.abs((bz - az) / ab - (cz - bz) / bc) < 0.02) { put(bx, bz); continue; }
      const r = min(1.5, ab * 0.45, bc * 0.45), x0 = bx - (bx - ax) / ab * r, z0 = bz - (bz - az) / ab * r, x1 = bx + (cx - bx) / bc * r, z1 = bz + (cz - bz) / bc * r; for (let j = 0; j <= 5; j++) { const t = j / 5, u = 1 - t; put(u * u * x0 + 2 * u * t * bx + t * t * x1, u * u * z0 + 2 * u * t * bz + t * t * z1); } }
    put(pts[n * 2 - 2], pts[n * 2 - 1]); this.pathN = k; this.pg.setDrawRange(0, (k - 1) * 6); P.needsUpdate = Q.needsUpdate = true;
  }
}
const _c = new THREE.Color(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), LIME = C('#b9e04a'), BLOOD = { lost: C('#ff8a4a'), goblin: LIME, hound: HOT, amphora: C('#e0703a'), shade: C('#8fe3ff'), gorgon: C('#a8e06a'), cyclops: C('#c9a6e0'), boss: RED }, GAZE = C('#e6ff4a'), BOLT = C('#8fd8ff'), WOOD = C('#a87a4a'), C_MOSS = C('#31451c'), C_NOX = C('#3a1526'), C_VES = C('#2b2348');
