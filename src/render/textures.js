// Texturas procedurales horneadas en GPU una sola vez: basalto con oro, losas, muro móvil, mosaicos, luna y nebulosa.
// Cada superficie da dos mapas: A = color (raíz cuadrada) + máscara de oro; B = normal.xy, rugosidad, máscara emisiva.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// Los bucles van acotados por un uniform a propósito: si el límite es constante, el compilador de Direct3D los desenrolla y tarda segundos.
export const NOISE = /* glsl */`
uniform int uOct;
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float pn(vec2 p, vec2 per){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h1(mod(i,per)), h1(mod(i+vec2(1,0),per)), f.x), mix(h1(mod(i+vec2(0,1),per)), h1(mod(i+vec2(1,1),per)), f.x), f.y);
}
float fbm(vec2 uv, vec2 per){ // uv 0..1
  float a = .5, s = 0.; vec2 p = uv * per;
  for (int i = 0; i < uOct; i++) { s += a * pn(p, per); p *= 2.; per *= 2.; a *= .5; }
  return s;
}`;

const SURF = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform vec2 uSize; // metros
${NOISE}
float line(float d, float w, float aa){ return 1. - smoothstep(w - aa, w + aa, abs(d)); }
// Distancia al borde de Voronoi periódico: grietas (reparadas con oro, a lo kintsugi)
float crack(vec2 uv, vec2 per){
  vec2 p = uv * per, n = floor(p), f = fract(p), mg, mr; float md = 8.;
  for (int j = -1; j < uOct - 3; j++) for (int i = -1; i < uOct - 3; i++) {
    vec2 g = vec2(float(i), float(j)), r = g + h2(mod(n + g, per)) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  md = 8.;
  for (int j = -1; j < uOct - 3; j++) for (int i = -1; i < uOct - 3; i++) {
    vec2 g = mg + vec2(float(i), float(j)), r = g + h2(mod(n + g, per)) - f;
    if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(.5 * (mr + r), normalize(r - mr)));
  }
  return md;
}
// Greca: el laberinto como motivo. c en celdas, 8 de periodo y 7 de alto (0 arriba)
float meander(vec2 c){
  c.x = mod(c.x, 8.); vec2 i = floor(c);
  if (i.y < 0. || i.y > 6.) return 0.;
  bool on = i.y > 5.5 || i.x < .5;
  if (i.y < .5 && i.x < 6.5) on = true;
  if (i.x > 5.5 && i.x < 6.5 && i.y < 4.5) on = true;
  if (i.y > 3.5 && i.y < 4.5 && i.x > 1.5 && i.x < 6.5) on = true;
  if (i.x > 1.5 && i.x < 2.5 && i.y > 1.5 && i.y < 4.5) on = true;
  if (i.y > 1.5 && i.y < 2.5 && i.x > 1.5 && i.x < 4.5) on = true;
  return on ? 1. : 0.;
}
// Laberinto circular: anillos con huecos y radios
float circleMaze(vec2 p, float R, float n, float w){
  float r = length(p) / R * n, a = atan(p.y, p.x), k = floor(r + .5), m = 0.;
  if (k >= 1. && k <= n) {
    float gap = h1(vec2(k, 7.)) * 6.283, da = abs(mod(a - gap + 3.14159, 6.28318) - 3.14159) * k * R / n;
    m = line((r - k) * R / n, w, .008) * ((k > n - .5) ? 1. : smoothstep(.12, .16, da));
  }
  float s = floor(r - .5) + 1.; // corredor entre anillos s-? y s
  float rr = floor(r);
  if (rr >= 1. && rr < n) for (int q = 0; q < 3; q++) {
    float sp = h1(vec2(rr, float(q) + 20.)) * 6.283, d = abs(mod(a - sp + 3.14159, 6.28318) - 3.14159) * length(p);
    m = max(m, line(d, w, .008));
  }
  return m;
}
// Sillería: x = altura, y = id de bloque, z = distancia a la junta
vec3 blocks(vec2 p, float rowH, float minN, float varN, float seed){
  float row = floor(p.y / rowH), n = minN + floor(h1(vec2(row, seed)) * varN);
  float x = p.x / uSize.x * n + h1(vec2(row, seed + 3.)), id = mod(floor(x), n);
  vec2 f = vec2(fract(x), fract(p.y / rowH));
  float d = min(min(f.x, 1. - f.x) * uSize.x / n, min(f.y, 1. - f.y) * rowH), hid = h1(vec2(id + seed, row * 1.7 + 11.));
  float h = smoothstep(0., .045, d) * .02 + hid * .010 + (f.x - .5) * (h1(vec2(id, row + 5.)) - .5) * .014;
  return vec3(h, hid, d);
}
void surf(vec2 uv, out float h, out float gold, out float em, out vec3 col, out float ro){
  vec2 p = uv * uSize; gold = 0.; em = 0.;
  float big = fbm(uv, floor(uSize * .7 + .5)), mid = fbm(uv + .37, floor(uSize * 3.)), fine = fbm(uv + .11, floor(uSize * 22.));
  vec2 wp = p + (vec2(mid, fbm(uv + .7, floor(uSize * 3.))) - .5) * .05;
  float wear = smoothstep(.36, .56, mid * .6 + fine * .4);
#ifdef WALL
  vec3 b = blocks(wp, .575, 6., 3., 1.);
  h = b.x + (fine - .5) * .010 + (mid - .5) * .012;
  col = mix(vec3(.070,.058,.050), vec3(.165,.140,.116), b.y * .7 + big * .35) * (.72 + .55 * fine);
  col = mix(col * .35, col, smoothstep(0., .03, b.z)); ro = .78 - .22 * fine;
  // desgaste claro en aristas y chorretones
  col += vec3(.05,.045,.038) * smoothstep(.045,.02,b.z) * smoothstep(.012,.03,b.z) * wear;
  float stain = fbm(vec2(uv.x, uv.y * .12), vec2(40., 4.));
  col *= 1. - .45 * smoothstep(.5, .75, stain) * smoothstep(.2, 2.8, p.y) * step(p.y, 2.9);
  // grietas doradas, escasas
  float cr = crack(uv + (vec2(mid, big) - .5) * .02, vec2(5., 2.)), cm = smoothstep(.57, .62, fbm(uv + .53, vec2(4., 2.)));
  float ck = (1. - smoothstep(.0035, .0085, cr * (.7 + .8 * fine))) * cm; gold = max(gold, ck); h -= .010 * (1. - smoothstep(.0, .03, cr)) * cm;
  // zona tallada: greca entre 2.95 y 3.55
  float by = p.y - 2.95, inb = step(0., by) * step(by, .6);
  float slab = smoothstep(-.03, .0, by) * (1. - smoothstep(.6, .63, by));
  h = mix(h, .030 + (fine - .5) * .005, slab); col = mix(col, vec3(.074,.066,.060) * (.75 + .5 * fine), slab);
  float mw = uSize.x / 152., key = meander(vec2(p.x / mw, (.6 - by) / (.6 / 9.) - 1.));
  float edge = line(by - .025, .012, .004) + line(by - .575, .012, .004);
  float g = clamp(key + edge, 0., 1.) * inb; h -= .012 * g; gold = max(gold, g * smoothstep(.30, .46, mid * .5 + fine * .5));
  // línea de glifos: luz del cuadrante
  float gy = p.y - 2.80, seg = fract(p.x / 1.25), sid = mod(floor(p.x / 1.25), 8.);
  float bar = line(gy, .014, .004) * smoothstep(.10, .13, abs(seg - .5)) ;
  float gl = 0.; vec2 q = vec2((seg - .5) * 1.25, gy);
  if (h1(vec2(sid, 2.)) > .5) gl = line(abs(q.x) + abs(q.y) - .06, .011, .004); else gl = line(length(q) - .055, .011, .004) + line(q.x, .008, .003) * step(abs(q.y), .05);
  em = clamp(bar + gl, 0., 1.); h -= em * .012;
  // roseta tallada en paneles alternos
  vec2 rp = vec2(mod(p.x, 10.) - 5., p.y - 1.72);
  float ro1 = length(rp);
  if (ro1 < .86) { float disc = 1. - smoothstep(.80, .84, ro1);
    h = mix(h, .026 + (fine - .5) * .006, disc); float c = circleMaze(rp, .76, 6., .020); h -= c * .014 * disc; col = mix(col, vec3(.085,.076,.068) * (.7 + .6 * fine), disc); col *= 1. - .55 * c; gold = max(gold, c * smoothstep(.42, .54, mid) * disc); }
  // zócalo y remate lisos
  float smoothz = max(1. - smoothstep(.44, .47, p.y), smoothstep(4.12, 4.15, p.y));
  float jx = abs(fract(p.x / 2.5) - .5) * 2.5;
  h = mix(h, .02 + (fine - .5) * .008 - .012 * (1. - smoothstep(0., .02, 1.25 - jx)), smoothz); col = mix(col, vec3(.125,.112,.100) * (.7 + .6 * fine), smoothz);
  float tr = line(p.y - .36, .016, .004) + line(p.y - 4.20, .018, .004); gold = max(gold, tr * smoothstep(.34, .5, mid * .5 + fine * .5));
#endif
#ifdef SHIFT
  // Hueso pálido: solo los muros que se mueven son claros
  h = .02 + (fine - .5) * .006 + (mid - .5) * .008; col = mix(vec3(.30,.275,.235), vec3(.42,.39,.34), big * .7 + fine * .4); ro = .62 - .2 * fine;
  vec2 q = vec2((uv.x - .5) * 5., p.y - 2.3), a = abs(q);
  float r = max(a.x / 2.05, a.y / 2.12), rr = r * 6., k = floor(rr), f = fract(rr);
  float side = mod(k, 2.) < .5 ? 1. : -1.;
  float gap = step(a.x, .16) * step(0., q.y * side) ;
  float ring = (1. - smoothstep(.09, .13, abs(f - .5))) * step(k, 5.) * (1. - gap);
  float link = step(abs(a.x - .19), .022) * step(0., q.y * side) * step(k, 4.) * step(.5, f + .02);
  float carve = clamp(ring + link, 0., 1.);
  h -= carve * .022; col *= 1. - .6 * carve;
  float vein = (1. - smoothstep(.022, .045, abs(f - .5))) * step(k, 5.) * (1. - gap) * (.45 + .55 * step(.5, mod(k, 2.)));
  em = max(vein, link * .8);
  float core = 1. - smoothstep(.10, .12, length(q)); em = max(em, core);
  float cr = crack(uv + (vec2(mid, big) - .5) * .03, vec2(4., 4.)); h -= .006 * (1. - smoothstep(0., .02, cr)) * wear; col *= 1. - .35 * (1. - smoothstep(0., .02, cr)) * wear;
  col = mix(col, col * vec3(.5,.48,.46), (1. - smoothstep(0., 1.1, p.y)) * smoothstep(.3, .6, mid) );
#endif
#ifdef FLOOR
  vec2 g = wp / 1.25, id = mod(floor(g), 8.), f = fract(g);
  if (h1(floor(id / 2.) + 31.) > .62) { vec2 g2 = wp / 2.5; f = fract(g2); id = floor(mod(g2, 4.)) + 40.; f = .5 + (f - .5); float d2 = min(min(f.x, 1.-f.x), min(f.y, 1.-f.y)) * 2.5; h = d2; }
  else if (h1(id + 9.) > .74) { f.x = fract(f.x * 2.); id.x += floor(fract(g.x) * 2.) * .37 + 80.; h = min(min(f.x, 1.-f.x) * .625, min(f.y, 1.-f.y) * 1.25); }
  else h = min(min(f.x, 1.-f.x), min(f.y, 1.-f.y)) * 1.25;
  float d = h, hid = h1(id + .5);
  h = smoothstep(0., .035, d) * .016 + hid * .008 + dot(f - .5, h2(id) - .5) * .010 + (fine - .5) * .007 + (mid - .5) * .010;
  col = mix(vec3(.085,.074,.064), vec3(.190,.166,.140), hid * .75 + big * .3) * (.72 + .55 * fine);
  col = mix(col * .3, col, smoothstep(.0, .022, d));
  ro = .70 - .18 * fine - .30 * smoothstep(.50, .66, big); // zonas pulidas por los pasos
  float cr = crack(uv + (vec2(mid, big) - .5) * .02, vec2(5.)), cm = smoothstep(.55, .60, fbm(uv + .23, vec2(4.)));
  gold = (1. - smoothstep(.004, .010, cr * (.7 + .8 * fine))) * cm; h -= .008 * (1. - smoothstep(0., .03, cr)) * cm;
  // rombo tallado en algunas losas
  if (hid > .80) { float t = abs(f.x - .5) + abs(f.y - .5); float c = line(t - .30, .010, .005) + line(t - .22, .006, .004); h -= .008 * c; col *= 1. - .5 * c; gold = max(gold, c * wear * .8); }
#endif
#ifdef DISC
  // Mosaico circular de salas (uv -1..1 -> radio 1)
  vec2 q = (uv - .5) * 2.; float r = length(q), an = atan(q.y, q.x);
  h = .016 + (fine - .5) * .008; col = mix(vec3(.075,.067,.062), vec3(.115,.104,.094), big) * (.75 + .5 * fine); ro = .42 + .25 * mid;
  float m = circleMaze(q * 5., 3.6, 8., .035);
  float seg = abs(fract(an / 6.28318 * 24.) - .5);
  float rim = line(r - .965, .010, .002) + line(r - .80, .007, .002) + line(r - .745, .004, .002);
  float tri = step(.80, r) * step(r, .955) * line(seg - (r - .80) / .155 * .5, .035, .012);
  m = clamp(m + rim + tri, 0., 1.);
  h -= m * .010; gold = m * smoothstep(.30, .44, mid * .5 + fine * .5); col *= 1. - .5 * m;
  em = clamp(line(r - .7725, .006, .002), 0., 1.);
#endif
#ifdef BONE
  vec3 b = blocks(wp, .5, 3., 3., 4.);
  h = b.x * .8 + (fine - .5) * .008 + (mid - .5) * .010; col = mix(vec3(.23,.205,.17), vec3(.36,.33,.28), b.y * .5 + big * .5) * (.75 + .45 * fine);
  col = mix(col * .4, col, smoothstep(0., .03, b.z)); ro = .66 - .2 * fine;
  float cr = crack(uv + (vec2(mid, big) - .5) * .02, vec2(4.)), cm = smoothstep(.54, .60, big);
  gold = (1. - smoothstep(.006, .013, cr)) * cm; h -= .008 * (1. - smoothstep(0., .03, cr)) * cm;
#endif
  col = mix(col, vec3(.80,.52,.20) * (.55 + .6 * fine), gold); ro = mix(ro, .26 + .3 * fine, gold);
}`;

const quadMat = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { ...uniforms, uOct: { value: 5 } }, depthTest: false, depthWrite: false, ...extra });
const mips = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter };
const target = (w, h, opt = {}) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, ...opt });
const draw = (renderer, quad, mat, rt) => { const old = renderer.getRenderTarget(); quad.material = mat; renderer.setRenderTarget(rt); quad.render(renderer); renderer.setRenderTarget(old); return rt; };

const surfaceMat = (kind, sx, sy) => quadMat(SURF.replace('varying vec2 vUv;', 'varying vec2 vUv; layout(location = 1) out highp vec4 outB;') + 'void main(){ float h,g,e,r; vec3 c; surf(vUv,h,g,e,c,r); gl_FragColor = vec4(h,r,e,1.); outB = vec4(sqrt(clamp(c,0.,1.)), g); }',
  { uSize: { value: new THREE.Vector2(sx, sy) } }, { defines: { [kind]: '' } });
const copyMat = () => quadMat('varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, vUv); }', { t: { value: null } });
const normalMat = () => quadMat(`precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 px, uSize;
    void main(){ vec4 c = texture2D(t, vUv); vec2 m = 2. * px * uSize;
      vec2 d = vec2(texture2D(t, vUv + vec2(px.x,0.)).r - texture2D(t, vUv - vec2(px.x,0.)).r, texture2D(t, vUv + vec2(0.,px.y)).r - texture2D(t, vUv - vec2(0.,px.y)).r) / m;
      vec3 n = normalize(vec3(-d * 1.15, 1.)); gl_FragColor = vec4(n.xy * .5 + .5, c.g, c.b); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, uSize: { value: null } });

function surface(renderer, quad, mat, copy, normal, w, h, clamp) {
  const wrap = clamp ? { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping } : {}, anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tmp = draw(renderer, quad, mat, target(w, h, { count: 2, type: THREE.HalfFloatType, ...wrap }));
  copy.uniforms.t.value = tmp.textures[1]; const A = draw(renderer, quad, copy, target(w, h, { anisotropy, ...mips, ...wrap }));
  const u = normal.uniforms; u.t.value = tmp.textures[0]; u.px.value.set(1 / w, 1 / h); u.uSize.value = mat.uniforms.uSize.value; const B = draw(renderer, quad, normal, target(w, h, { anisotropy, ...mips, ...wrap }));
  tmp.dispose(); return { a: A.texture, b: B.texture, dispose() { A.dispose(); B.dispose(); } };
}

/** Lanza la compilación de varios materiales a la vez: el navegador la reparte en hilos y el arranque baja mucho. */
export function warm(renderer, mats, rt) {
  const s = new THREE.Scene(), g = new THREE.PlaneGeometry(1, 1), old = renderer.getRenderTarget(); for (const m of mats) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; s.add(o); }
  if (rt) renderer.setRenderTarget(rt); renderer.compile(s, new THREE.OrthographicCamera()); renderer.setRenderTarget(old); g.dispose();
}

/** Conjunto completo. `q`: 0 baja, 1 media, 2 alta. */
export function makeTextures(renderer, q = 1) {
  const s = [512, 1536, 2048][q];
  const quad = new FullScreenQuad(), moonM = quadMat(`precision highp float; varying vec2 vUv; ${NOISE}
    float craters(vec2 p, float n){ vec2 i = floor(p), f = fract(p); float o = 0.;
      for (int y = -1; y < uOct - 3; y++) for (int x = -1; x < uOct - 3; x++) { vec2 g = vec2(float(x), float(y)), c = i + g; if (h1(c + n) < .62) continue; float R = .06 + .40 * pow(h1(c + n + 9.), 3.), d = length(g + h2(c + n) - f) / R;
        o += (smoothstep(1.25, 1., d) * smoothstep(.75, 1., d) * .7 - smoothstep(.95, .3, d) * .55) * R * 2.; } return o; }
    float hgt(vec2 q){ return craters(q * 2.6, 3.) * .55 + craters(q * 6., 40.) * .45 + craters(q * 15., 80.) * .28 + fbm(q * .5 + .5, vec2(9.)) * 1.1 + fbm(q * .5 + .5, vec2(40.)) * .25; }
    void main(){ vec2 q = (vUv - .5) * 2.; float r2 = dot(q, q); if (r2 > 1.) { gl_FragColor = vec4(0.); return; }
      float z = sqrt(1. - r2); vec2 s = q / (.35 + z * .65) ; vec2 e = vec2(.004, 0.);
      float h = hgt(s); vec3 n = normalize(vec3(q, z) + vec3(h - hgt(s + e.xy), h - hgt(s + e.yx), 0.) * 6.);
      float maria = smoothstep(.40, .62, fbm(s * .25 + .5, vec2(5.)));
      vec3 c = mix(vec3(.96,.90,.80), vec3(.50,.50,.55), maria * .85) * (.75 + .4 * fbm(s * .5 + .5, vec2(30.)));
      float l = max(dot(n, normalize(vec3(-.62, .38, .62))), 0.); c *= .035 + 1.25 * l;
      c += vec3(.25,.35,.6) * pow(1. - z, 3.) * .35 * smoothstep(-.6, .6, -q.x + q.y);
      gl_FragColor = vec4(sqrt(clamp(c, 0., 1.)), 1. - smoothstep(.985, 1., r2)); }`, {});
  const gs = [256, 512, 512][q];
  const grainM = quadMat(`precision highp float; varying vec2 vUv; ${NOISE} float g(vec2 u){ return fbm(fract(u), vec2(16.)) + .35 * fbm(fract(u + .3), vec2(64.)); }
    void main(){ float e = 1. / ${gs}., h = g(vUv); vec2 d = vec2(g(vUv + vec2(e,0.)) - h, g(vUv + vec2(0.,e)) - h); vec3 n = normalize(vec3(-d * 7., 1.)); gl_FragColor = vec4(n.xy * .5 + .5, h * .74, 1.); }`, {});
  const S = { wall: surfaceMat('WALL', 10, 4.6), shift: surfaceMat('SHIFT', 5, 4.6), floor: surfaceMat('FLOOR', 10, 10), disc: surfaceMat('DISC', 10, 10), bone: surfaceMat('BONE', 4, 4) }, copy = copyMat(), normal = normalMat(), all = [...Object.values(S), copy, normal, moonM, grainM];
  const probe = target(4, 4); warm(renderer, all, probe); probe.dispose();
  const grain = draw(renderer, quad, grainM, target(gs, gs, mips)), moon = draw(renderer, quad, moonM, target(s, s, { ...mips, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }));
  const mk = (k, w, h, c) => surface(renderer, quad, S[k], copy, normal, w, h, c);
  const t = { grain: grain.texture, moon: moon.texture, wall: mk('wall', s * 2, s), shift: mk('shift', s, s), floor: mk('floor', s, s), disc: mk('disc', s, s, true), bone: mk('bone', s / 2, s / 2) };
  for (const m of all) m.dispose(); quad.dispose();
  t.dispose = () => { for (const k in S) t[k].dispose(); moon.dispose(); grain.dispose(); };
  return t;
}
