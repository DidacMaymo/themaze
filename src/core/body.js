// Movimiento de un cuerpo (jugador local y bots usan EXACTAMENTE lo mismo).
import { MOVE, WEAPONS, CHARS, RULES, PERKS, VIGIL } from './config.js';

export function makeBody(x = 0, z = 0, yaw = 0) {
  return { x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, onGround: true, dash: null, justLanded: false, justJumped: false,
    low: false, slide: false, justSlid: false, justWall: false, justHop: false, slideCd: 0, lock: 0, tap: 0, walls: 0, wnx: 0, wnz: 0 };
}

/** Multiplicador de velocidad según estado público del jugador `p` (snapshot). */
export function speedMul(p, inMiasma = false) {
  if (!p) return 1;
  let m = WEAPONS[p.weapon]?.move ?? 1;
  m *= 1 - RULES.carrierSlow * (p.sigils || 0);
  if (p.fx?.over > 0) m *= CHARS.kite.ult.speed;
  if (p.fx?.ghost > 0) m *= CHARS.vesper.ult.speed;
  if (inMiasma) m *= CHARS.mora.ult.slow;
  if (p.perks?.includes('hermes')) m *= PERKS.hermes.speed;
  if (p.down > 0) m *= VIGIL.downSpeed;
  if (p.fx?.root > 0) m = 0;
  return m;
}

/** Gira la velocidad hacia (wx, wz) sin perder rapidez, como mucho `max` radianes. */
function turn(b, wx, wz, max) {
  const a = Math.atan2(b.vx * wz - b.vz * wx, b.vx * wx + b.vz * wz), t = Math.max(-max, Math.min(max, a)), c = Math.cos(t), s = Math.sin(t);
  [b.vx, b.vz] = [b.vx * c - b.vz * s, b.vx * s + b.vz * c];
}
const scaleTo = (b, v, to) => { if (v > 1e-6) { b.vx *= to / v; b.vz *= to / v; } };

/** Salto de pared: hace falta un muro al alcance que no sea el mismo de antes. */
function wallJump(world, b) {
  if (b.walls >= MOVE.wallMax || b.y > MOVE.wallTop) return false;
  const q = { x: b.x, y: b.y, z: b.z };
  if (!world.resolve(q, MOVE.radius + MOVE.wallReach)) return false;
  let nx = q.x - b.x, nz = q.z - b.z; const n = Math.hypot(nx, nz);
  if (n < 1e-4) return false;
  nx /= n; nz /= n;
  if (b.walls && nx * b.wnx + nz * b.wnz > 0.9) return false;
  const into = Math.min(0, b.vx * nx + b.vz * nz);
  b.vx += nx * (MOVE.wallPush - into); b.vz += nz * (MOVE.wallPush - into);
  // Nunca más alto que wallTop: los muros no se saltan ni se mira por encima
  b.vy = Math.min(MOVE.wallUp, Math.sqrt(2 * MOVE.gravity * Math.max(0, MOVE.wallTop - b.y)));
  b.walls++; b.wnx = nx; b.wnz = nz; b.justWall = true;
  return true;
}

/** input: {mx, mz (−1..1, mz>0 = delante), jump (mantenido), tap (recién pulsado), sprint, crouch, ads} */
export function stepBody(world, b, input, dt, mul = 1, ghost = false) {
  b.justLanded = b.justJumped = b.justSlid = b.justWall = b.justHop = false;
  b.slideCd = Math.max(0, b.slideCd - dt); b.lock = Math.max(0, b.lock - dt); b.tap = input.tap ? 0.12 : Math.max(0, b.tap - dt);
  if (b.dash) {
    const s = Math.min(dt, b.dash.t), n = Math.max(1, Math.ceil(b.dash.v * s / 0.3));
    for (let i = 0; i < n; i++) {
      b.x += b.dash.dx * b.dash.v * s / n; b.z += b.dash.dz * b.dash.v * s / n;
      world.resolve(b, MOVE.radius, ghost);
    }
    b.dash.t -= s; b.vy = 0;
    if (b.dash.t <= 1e-4) { b.vx = b.dash.dx * MOVE.speed; b.vz = b.dash.dz * MOVE.speed; b.dash = null; }
    b.slide = false;
    return b;
  }
  let mx = input.mx || 0, mz = input.mz || 0;
  const L = Math.hypot(mx, mz); if (L > 1) { mx /= L; mz /= L; }
  b.sprint = !!input.sprint && mz > 0.4 && !input.ads && !input.crouch && b.lock <= 0;
  const sp = (input.crouch && b.onGround ? MOVE.walk : input.ads ? MOVE.ads : b.sprint ? MOVE.sprint : MOVE.speed) * mul;
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw);
  const wx = (mx * c - mz * s) * sp, wz = (-mx * s - mz * c) * sp;
  let v = Math.hypot(b.vx, b.vz);
  // Deslizar: agacharse con velocidad. El primer impulso empuja; encadenarlos solo conserva la inercia
  if (!b.slide && input.crouch && b.onGround && mul > 0 && !ghost && v > MOVE.slideStart * Math.min(1, mul)) {
    b.slide = b.justSlid = true;
    if (b.slideCd <= 0) { scaleTo(b, v, Math.max(v, Math.min(MOVE.slideMax * Math.min(1, mul), v + MOVE.slideBoost * mul))); b.slideCd = MOVE.slideCd; }
    v = Math.hypot(b.vx, b.vz);
  }
  if (b.slide && (!input.crouch || !b.onGround || mul <= 0 || v < MOVE.slideEnd)) b.slide = false;
  if (b.slide) {
    if (L > 0) turn(b, wx, wz, MOVE.slideTurn * dt);
    scaleTo(b, v, Math.max(0, v - MOVE.slideDrag / Math.max(0.3, Math.min(1, mul)) * dt));
  } else if (!b.onGround && mul > 0 && v > 0.5 && (L === 0 || wx * b.vx + wz * b.vz > 0) && (v > sp || L === 0)) {
    if (L > 0) turn(b, wx, wz, MOVE.airTurn * dt);
    scaleTo(b, v, Math.max(L > 0 ? sp : 0, v - MOVE.airDrag * dt));
  } else {
    const k = Math.min(1, (b.onGround ? (L > 0 ? MOVE.friction * 1.3 : MOVE.friction) : MOVE.airAccel / 5) * dt);
    b.vx += (wx - b.vx) * k; b.vz += (wz - b.vz) * k;
  }
  if ((input.jump || b.tap > 0) && b.onGround && mul > 0) {
    // Salto de conejo: con la C pulsada y a la carrera, cada salto suma velocidad
    const cap = MOVE.hopMax * Math.min(1, mul); v = Math.hypot(b.vx, b.vz);
    if (input.crouch && L > 0 && !ghost && v > MOVE.slideStart * Math.min(1, mul) && v < cap) { scaleTo(b, v, Math.min(cap, v + MOVE.hopBoost * mul)); b.justHop = true; }
    b.vy = MOVE.jump; b.onGround = b.slide = false; b.tap = 0; b.justJumped = true; }
  else if (b.tap > 0 && !b.onGround && mul > 0 && !ghost && wallJump(world, b)) b.tap = 0;
  v = Math.hypot(b.vx, b.vz); if (v > MOVE.vMax) scaleTo(b, v, MOVE.vMax);
  const ox = b.x, oz = b.z, steps = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vz) * dt / 0.2));
  for (let i = 0; i < steps; i++) {
    b.x += b.vx * dt / steps; b.z += b.vz * dt / steps;
    world.resolve(b, MOVE.radius, ghost);
  }
  if (dt > 0) { // la velocidad real tras chocar (deslizar por el muro)
    const rx = (b.x - ox) / dt, rz = (b.z - oz) / dt;
    if (Math.hypot(rx, rz) < Math.hypot(b.vx, b.vz)) { b.vx = rx; b.vz = rz; }
  }
  b.vy -= MOVE.gravity * dt; b.y += b.vy * dt;
  const f = ghost ? 0 : world.floorAt(b);
  if (b.y <= f) { if (!b.onGround && b.vy < -3) b.justLanded = true; b.y = f; b.vy = 0; b.onGround = true; b.walls = 0; }
  else if (b.y > f + 0.02) b.onGround = false;
  b.low = !!input.crouch && b.onGround;
  return b;
}

export function startDash(b, input) {
  const q = CHARS.kite.q;
  let mx = input?.mx || 0, mz = input?.mz || 0;
  if (!mx && !mz) mz = 1;
  const L = Math.hypot(mx, mz), s = Math.sin(b.yaw), c = Math.cos(b.yaw);
  b.dash = { dx: (mx * c - mz * s) / L, dz: (-mx * s - mz * c) / L, t: q.time, v: q.dist / q.time };
}
