// Movimiento de un cuerpo (jugador local y bots usan EXACTAMENTE lo mismo).
import { MOVE, WEAPONS, CHARS, RULES } from './config.js';

export function makeBody(x = 0, z = 0, yaw = 0) {
  return { x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, onGround: true, dash: null, justLanded: false, justJumped: false };
}

/** Multiplicador de velocidad según estado público del jugador `p` (snapshot). */
export function speedMul(p, inMiasma = false) {
  if (!p) return 1;
  let m = WEAPONS[p.weapon]?.move ?? 1;
  m *= 1 - RULES.carrierSlow * (p.sigils || 0);
  if (p.fx?.over > 0) m *= CHARS.kite.ult.speed;
  if (p.fx?.ghost > 0) m *= CHARS.vesper.ult.speed;
  if (inMiasma) m *= CHARS.mora.ult.slow;
  if (p.fx?.root > 0) m = 0;
  return m;
}

/** input: {mx, mz (−1..1, mz>0 = delante), jump, walk, ads} */
export function stepBody(world, b, input, dt, mul = 1, ghost = false) {
  b.justLanded = b.justJumped = false;
  if (b.dash) {
    const s = Math.min(dt, b.dash.t), n = Math.max(1, Math.ceil(b.dash.v * s / 0.3));
    for (let i = 0; i < n; i++) {
      b.x += b.dash.dx * b.dash.v * s / n; b.z += b.dash.dz * b.dash.v * s / n;
      world.resolve(b, MOVE.radius, ghost);
    }
    b.dash.t -= s; b.vy = 0;
    if (b.dash.t <= 1e-4) { b.vx = b.dash.dx * MOVE.speed; b.vz = b.dash.dz * MOVE.speed; b.dash = null; }
    return b;
  }
  const sp = (input.ads ? MOVE.ads : input.walk ? MOVE.walk : MOVE.speed) * mul;
  let mx = input.mx || 0, mz = input.mz || 0;
  const L = Math.hypot(mx, mz); if (L > 1) { mx /= L; mz /= L; }
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw);
  const wx = (mx * c - mz * s) * sp, wz = (-mx * s - mz * c) * sp;
  const k = Math.min(1, (b.onGround ? (L > 0 ? MOVE.friction * 1.3 : MOVE.friction) : MOVE.airAccel / 5) * dt);
  b.vx += (wx - b.vx) * k; b.vz += (wz - b.vz) * k;
  if (input.jump && b.onGround && mul > 0) { b.vy = MOVE.jump; b.onGround = false; b.justJumped = true; }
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
  if (b.y <= f) { if (!b.onGround && b.vy < -3) b.justLanded = true; b.y = f; b.vy = 0; b.onGround = true; }
  else if (b.y > f + 0.02) b.onGround = false;
  return b;
}

export function startDash(b, input) {
  const q = CHARS.kite.q;
  let mx = input?.mx || 0, mz = input?.mz || 0;
  if (!mx && !mz) mz = 1;
  const L = Math.hypot(mx, mz), s = Math.sin(b.yaw), c = Math.cos(b.yaw);
  b.dash = { dx: (mx * c - mz * s) / L, dz: (-mx * s - mz * c) / L, t: q.time, v: q.dist / q.time };
}
