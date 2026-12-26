// Partida simulada en local para probar render, HUD y audio sin red.
import { Match } from '../src/core/match.js';
import { World } from '../src/core/world.js';
import { CHAR_IDS, TICK } from '../src/core/config.js';

export function makeFake({ seed = 7, mode = 'ffa', live = true, chars = CHAR_IDS.slice(0, 4), meIndex = 0 } = {}) {
  const match = new Match({ seed, mode, players: chars.map((char, i) => ({ id: 'p' + i, name: ['Ana', 'Laia', 'Marc', 'Nil'][i], char, bot: true })) });
  if (live) { match.t = 1e3; match.update(1 / TICK); }
  match.drainEvents();
  let world = new World(match.world.maze), acc = 0, time = 0;
  const fake = {
    match, cam: null, local: {}, onEvent: () => {}, onRound: () => {},
    get world() { return world; },
    get me() { return match.players[meIndex]; },
    /** Avanza y devuelve V. fake.cam = {...} fija la cámara; si no, ojos de `me`. */
    step(dt) {
      time += dt; acc += dt;
      while (acc >= 1 / TICK) { acc -= 1 / TICK; match.update(1 / TICK); }
      if (world.maze !== match.world.maze) { world = new World(match.world.maze); fake.onRound(world); }
      world.setShift(match.shift); world.locked = match.world.locked; world.walls = match.world.walls;
      const S = match.snapshot(), me = S.players[meIndex];
      const V = { S, me, world, dt, time, cam: fake.cam || { x: me.x, y: me.y + 1.62, z: me.z, yaw: me.yaw, pitch: me.pitch, fov: 90 },
        local: { ads: 0, gun: { id: me.weapon, ammo: 9, mag: 12, reloading: 0, reload: 1.3 }, spread: 0.02, speed: Math.hypot(me.vx, me.vz), onGround: true, walk: false, spectating: null, paused: false, canQ: me.cd <= 0, spawnAge: 5, ...fake.local } };
      for (const e of match.drainEvents()) fake.onEvent(e, V);
      return V;
    },
  };
  return fake;
}
