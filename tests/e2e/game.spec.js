// Partidas con navegadores reales conectados por WebRTC (señalización con relay local).
import { test, expect } from '@playwright/test';
import { fakeLock } from './support/fake-lock.js';

test.beforeEach(({ context }) => context.addInitScript(fakeLock));

const watch = (page, errors) => { page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1])); page.on('console', (m) => m.type() === 'error' && !/ERR_|404|pointer/i.test(m.text()) && errors.push(m.text())); };
const t0 = Date.now(), log = (m) => console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', m);
const q = (page, fn, arg) => page.evaluate(fn, arg);
const low = (ctx) => ctx.addInitScript(() => { try { localStorage.setItem('maze.settings', JSON.stringify({ quality: 'low', music: 0, master: 0 })); } catch { /* about:blank */ } });

test('4 navegadores: sala, personajes únicos, combate, sigilos, escape, desconexión y vuelta', async ({ browser }) => {
  const errors = [], pages = [];
  for (let i = 0; i < 4; i++) { const c = await browser.newContext(); await c.addInitScript(fakeLock); await low(c); const p = await c.newPage(); watch(p, errors); pages.push(p); }
  const [host, a, b, c] = pages;
  await host.goto('/?norender'); await host.waitForFunction(() => window.__maze);
  await q(host, () => __maze.api.create('Host'));
  await host.waitForFunction(() => __maze.session?.L?.code);
  const code = await q(host, () => __maze.session.L.code);
  await Promise.all([a, b, c].map(async (p, i) => {
    await p.goto('/?norender#sala=' + code); await p.waitForFunction(() => window.__maze);
    await q(p, ([code, n]) => __maze.api.join(code, n), [code, 'Amigo' + i]);
    await p.waitForFunction(() => __maze.session?.L, null, { timeout: 30000 });
  }));
  await host.waitForFunction(() => __maze.session.L.players.length === 4);

  log('paso 1'); // Personaje único: el segundo que pide el mismo no lo consigue
  await q(host, () => __maze.api.setChar('iria'));
  await a.waitForFunction(() => __maze.session.L.players.some((p) => p.char === 'iria'));
  await q(a, () => __maze.api.setChar('iria')); await a.waitForTimeout(300);
  expect(await q(a, () => __maze.session.L.players.filter((p) => p.char === 'iria').length)).toBe(1);
  await q(a, () => __maze.api.setChar('kite')); await q(b, () => __maze.api.setChar('nox')); await q(c, () => __maze.api.setChar('brann'));
  await host.waitForFunction(() => __maze.session.L.players.every((p) => p.char));
  for (const p of [a, b, c]) await q(p, () => __maze.api.setReady(true));
  await host.waitForFunction(() => __maze.session.L.players.filter((p) => p.ready).length === 3);
  await q(host, () => __maze.api.start());
  for (const p of pages) await p.waitForFunction(() => __maze.game?.V, null, { timeout: 30000 });

  log('paso 2'); // Mismo laberinto en todos
  const seeds = await Promise.all(pages.map((p) => q(p, () => __maze.game.world.maze.edges.join(''))));
  expect(new Set(seeds).size).toBe(1);

  log('paso 3'); // Comprar desde un invitado y empezar
  await q(a, () => __maze.api.buy('vest'));
  await a.waitForFunction(() => __maze.game.V.me.armor === 25 && __maze.game.V.me.money === 600);
  await q(host, () => { __maze.session.match.t = 999; });
  for (const p of pages) await p.waitForFunction(() => __maze.game.V.S.phase === 'live');

  log('paso 4'); // El movimiento de un invitado llega a otro invitado
  const idA = await q(a, () => __maze.session.id), idB = await q(b, () => __maze.session.id);
  const put = (p, x, z, yaw = 0) => q(p, ([x, z, yaw]) => { Object.assign(__maze.game.body, { x, z, yaw, pitch: 0, vx: 0, vz: 0 }); }, [x, z, yaw]);
  await put(a, 0, 3.5, 0); await put(b, 0, -1.5, 0); // a mira a −z, b está delante, en el Corazón
  await a.waitForFunction((id) => { const p = __maze.game.V.S.players.find((o) => o.id === id); return Math.abs(p.z + 1.5) < 0.2 && Math.abs(p.x) < 0.2; }, idB);

  log('paso 5'); // Disparo real de invitado a invitado (el host arbitra)
  await q(host, () => { __maze.session.match.players.forEach((p) => { p.fx.protect = 0; }); });
  await a.waitForTimeout(300);
  await q(a, () => { const g = __maze.game; g.gun.cd = 0; g.shoot(g.V.S, g.V.me, 0); });
  await b.waitForFunction(() => __maze.game.V.me.hp < 100);
  log('paso 6'); // Remate, y b reaparece en una bóveda controlando su cuerpo
  await q(host, (id) => { const m = __maze.session.match; m.damage(m.byId.get(id), 500, m.players[1], 'pulse'); }, idB);
  await b.waitForFunction(() => !__maze.game.V.me.alive);
  await b.waitForFunction(() => __maze.game.V.me.alive && Math.abs(__maze.game.body.x) > 30, null, { timeout: 30000 });

  log('paso 7'); // Desconexión: un bot ocupa su sitio. Al recargar, lo recupera
  const idC = await q(c, () => __maze.session.id);
  await c.goto('about:blank');
  await host.waitForFunction((id) => __maze.session.match.byId.get(id).bot, idC, { timeout: 40000 });
  await c.goto('/?norender#sala=' + code); await c.waitForFunction(() => window.__maze);
  await q(c, (code) => __maze.api.join(code, 'x'), code);
  await c.waitForFunction(() => __maze.game?.V, null, { timeout: 30000 });
  expect(await q(c, () => __maze.session.id)).toBe(idC);
  await host.waitForFunction((id) => !__maze.session.match.byId.get(id).bot, idC);

  log('paso 8'); // a tiene 3 sigilos: se abre una puerta, corre y escapa
  await q(host, (id) => { const m = __maze.session.match; m.ents = []; m.sigils.slice(0, 3).forEach((s) => { s.by = id; s.home = false; }); }, idA);
  await a.waitForFunction(() => __maze.game.V.S.gate >= 0 && __maze.game.V.me.marked);
  await q(a, () => { const g = __maze.game, r = g.world.maze.gates[g.V.S.gate]; g.body.x = r.x; g.body.z = r.z; });
  await c.waitForFunction((id) => __maze.game.V.S.phase === 'roundEnd' && __maze.game.V.S.winner === id, idA, { timeout: 20000 });
  log('paso 9'); // Siguiente ronda: laberinto nuevo, igual en todos
  const before = seeds[0];
  for (const p of pages) await p.waitForFunction(() => __maze.game.V.S.round === 2 && __maze.game.world.maze.seed === __maze.game.V.S.seed, null, { timeout: 20000 });
  const next = await Promise.all(pages.map((p) => q(p, () => __maze.game.world.maze.edges.join(''))));
  expect(new Set(next).size).toBe(1); expect(next[0]).not.toBe(before);

  log('paso 10'); // El host se va: los demás reciben aviso y vuelven al menú
  await host.goto('about:blank');
  await a.waitForFunction(() => !__maze.session, null, { timeout: 40000 });
  expect(errors).toEqual([]);
});

test('práctica contra bots con teclado y ratón, de principio a fin', async ({ page }) => {
  const errors = []; watch(page, errors); await low(page.context());
  await page.goto('/'); await page.waitForFunction(() => window.__maze);
  await q(page, () => __maze.api.practice('Solo'));
  await q(page, () => { __maze.api.setChar('kite'); __maze.api.setWins(1); __maze.api.start(); });
  await page.waitForFunction(() => __maze.game?.V);
  await page.mouse.click(480, 300);
  await q(page, () => { __maze.session.match.t = 999; });
  await page.waitForFunction(() => __maze.game.V.S.phase === 'live');
  const p0 = await q(page, () => ({ ...__maze.game.body }));
  // Se espera al efecto, no a un tiempo fijo: sin GPU (CI) un fotograma puede tardar más de medio segundo
  await page.keyboard.down('KeyW');
  await page.waitForFunction((p) => Math.hypot(__maze.game.body.x - p.x, __maze.game.body.z - p.z) > 1, p0, { timeout: 20000 });
  await page.keyboard.up('KeyW');
  await page.mouse.down(); await page.mouse.up();
  await page.waitForFunction(() => __maze.game.gun.ammo < 12, null, { timeout: 10000 });
  await page.keyboard.press('KeyQ');
  await page.waitForFunction(() => __maze.game.V.me.cd > 0);
  await q(page, () => { const m = __maze.session.match, me = m.players[0]; m.sigils.slice(0, 3).forEach((s) => { s.by = me.id; s.home = false; }); m.R.extractTime = 0.2; });
  await page.waitForFunction(() => __maze.game.V.S.gate >= 0);
  await q(page, () => { const g = __maze.game, r = g.world.maze.gates[g.V.S.gate]; g.body.x = r.x; g.body.z = r.z; });
  await page.waitForFunction(() => __maze.game.ended, null, { timeout: 45000 });
  await q(page, () => __maze.api.rematch());
  await page.waitForFunction(() => !__maze.game && !__maze.session.L.playing);
  expect(errors).toEqual([]);
});

test('Super Maze por red: se elige en la sala, mismo laberinto y criaturas, y gana quien toca la salida', async ({ browser }) => {
  const errors = [], pages = [];
  for (let i = 0; i < 2; i++) { const c = await browser.newContext(); await c.addInitScript(fakeLock); await low(c); const p = await c.newPage(); watch(p, errors); pages.push(p); }
  const [host, a] = pages;
  await host.goto('/?norender'); await host.waitForFunction(() => window.__maze);
  await q(host, () => __maze.api.create('Host')); await host.waitForFunction(() => __maze.session?.L?.code);
  const code = await q(host, () => __maze.session.L.code);
  await a.goto('/?norender#sala=' + code); await a.waitForFunction(() => window.__maze);
  await q(a, (code) => __maze.api.join(code, 'Amigo'), code); await a.waitForFunction(() => __maze.session?.L, null, { timeout: 30000 });
  await q(a, () => __maze.api.setGame('maze')); await a.waitForTimeout(300); // un invitado no puede cambiar el juego
  expect(await q(host, () => __maze.session.L.game)).toBe('classic');
  await host.getByRole('button', { name: 'Super Maze' }).click();
  await a.waitForFunction(() => __maze.session.L.game === 'maze' && __maze.session.L.wins === 2);
  await q(host, () => __maze.api.setChar('iria')); await q(a, () => __maze.api.setChar('kite'));
  await host.waitForFunction(() => __maze.session.L.players.every((p) => p.char)); await q(a, () => __maze.api.setReady(true));
  await host.waitForFunction(() => __maze.session.L.players.some((p) => p.ready)); await q(host, () => __maze.api.start());
  for (const p of pages) await p.waitForFunction(() => __maze.game?.V, null, { timeout: 30000 });
  const mazes = await Promise.all(pages.map((p) => q(p, () => [__maze.game.world.g.N, __maze.game.world.maze.edges.join('')].join())));
  expect(mazes[0]).toBe(mazes[1]); expect(mazes[0].startsWith('29,')).toBe(true);
  await q(host, () => { __maze.session.match.t = 999; });
  for (const p of pages) await p.waitForFunction(() => __maze.game.V.S.phase === 'live');
  // El invitado sale del Claro: le ve el minotauro y le golpea
  await q(a, () => { const g = __maze.game, l = g.world.maze.lairs[0]; Object.assign(g.body, { x: l.x + 3, z: l.z, vx: 0, vz: 0 }); });
  await q(host, () => { __maze.session.match.players.forEach((p) => { p.fx.protect = 0; }); });
  await a.waitForFunction(() => __maze.game.V.S.mobs.some((m) => m.id === 'b0' && m.on && m.st > 0) && __maze.game.V.me.hp < 100, null, { timeout: 20000 });
  const idA = await q(a, () => __maze.session.id);
  await q(host, (id) => { const m = __maze.session.match; m.kill(m.byId.get(id), null, 'boss'); }, idA);
  await a.waitForFunction(() => !__maze.game.V.me.alive);
  await a.waitForFunction(() => __maze.game.V.me.alive && __maze.game.world.roomAt(__maze.game.body.x, __maze.game.body.z) === 'heart', null, { timeout: 20000 });
  await q(a, () => { const g = __maze.game, r = g.world.maze.gates[0]; Object.assign(g.body, { x: r.px, z: r.pz }); });
  await host.waitForFunction((id) => __maze.game.V.S.phase === 'roundEnd' && __maze.game.V.S.winner === id, idA, { timeout: 20000 });
  expect(errors).toEqual([]);
});

test('Super Maze con gráficos: esprintar, deslizarse, rebotar en un muro y escapar', async ({ page }) => {
  const errors = []; watch(page, errors); await low(page.context());
  await page.goto('/'); await page.waitForFunction(() => window.__maze);
  // Por el menú, como cualquiera: elegir juego, nombre y a jugar
  await page.getByRole('button', { name: /^Sigilos/ }).click(); await page.getByRole('button', { name: /^Super Maze/ }).click();
  await page.fill('#f-name', 'Solo'); await page.getByRole('button', { name: 'Jugar con bots' }).click();
  await page.waitForFunction(() => __maze.session?.L?.game === 'maze'); await page.getByRole('button', { name: '1', exact: true }).click();
  await q(page, () => { __maze.api.setChar('kite'); __maze.api.start(); });
  await page.waitForFunction(() => __maze.game?.V); await page.mouse.click(480, 300);
  await q(page, () => { __maze.session.match.t = 999; __maze.session.brains.clear(); }); await page.waitForFunction(() => __maze.game.V.S.phase === 'live');
  await q(page, () => { window.seen = {}; const g = __maze.game, h = g.handle.bind(g); g.handle = (e, V) => { seen[e.t] = 1; h(e, V); }; const l = g.world.maze.lairs[1]; __maze.session.match.mobs.list.forEach((m) => { m.on = false; m.wait = 1e9; }); Object.assign(g.body, { x: l.x, z: l.z + 6.5, yaw: 0, vx: 0, vz: 0 }); });
  await page.keyboard.down('KeyW'); // se corre sin tocar Mayús
  await page.waitForFunction(() => Math.hypot(__maze.game.body.vx, __maze.game.body.vz) > 7, null, { timeout: 20000 });
  await page.keyboard.down('KeyC'); await page.waitForFunction(() => window.seen.slide, null, { timeout: 10000 }); await page.keyboard.up('KeyC'); await page.keyboard.up('KeyW');
  await page.waitForFunction(() => !__maze.game.body.slide && !__maze.game.body.low);
  await q(page, () => { const g = __maze.game, l = g.world.maze.lairs[1]; Object.assign(g.body, { x: l.x - 6.85, z: l.z, y: 1, yaw: Math.PI / 2, vx: -6, vz: 0, vy: 2, onGround: false }); });
  for (let i = 0; i < 8 && !(await q(page, () => window.seen.walljump)); i++) {
    await q(page, () => { const g = __maze.game, l = g.world.maze.lairs[1]; Object.assign(g.body, { x: l.x - 6.85, z: l.z, y: 1.2, vx: -4, vz: 0, vy: 2, onGround: false }); }); await page.keyboard.press('Space', { delay: 60 }); await page.waitForTimeout(120);
  }
  expect(await q(page, () => window.seen.walljump)).toBe(1);
  // Los siete villanos se dibujan, atacan y mueren sin errores
  await q(page, () => { const m = __maze.session.match, l = __maze.game.world.maze.lairs[1]; window.god = setInterval(() => { m.players[0].hp = 100; m.players[0].fx.protect = 0; }, 30); Object.assign(__maze.game.body, { x: l.x, z: l.z + 5, y: 0, yaw: 0, vx: 0, vz: 0 }); ['goblin', 'hound', 'amphora', 'shade', 'gorgon', 'cyclops', 'boss'].forEach((k, i) => { const o = m.mobs.list.find((o) => o.id === (k === 'boss' ? 'b1' : 'g' + i)); m.mobs.appear(o, { x: l.x - 4 + i * 1.3, z: l.z - 3 }, k); o.ccd = 0.5; }); });
  await page.waitForFunction(() => window.seen.gaze && window.seen.beam && window.seen.boom, null, { timeout: 30000 });
  await q(page, () => { const m = __maze.session.match.mobs; m.list.forEach((o) => { if (o.on) m.hurt(o, 9999, null); o.wait = 1e9; }); clearInterval(window.god); });
  await page.waitForFunction(() => window.seen.mobDie && __maze.game.V.S.mobs.every((m) => !m.on));
  await q(page, () => { const p = __maze.session.match.players[0]; p.hp = 100; p.fx.root = 0; });
  // Embestida contra la pared: el golpe te saca de debajo del minotauro
  const far = await q(page, async () => { const g = __maze.game, l = g.world.maze.lairs[1], x = l.x, z = l.z + 6.4; Object.assign(g.body, { x, z, y: 0, vx: 0, vz: 0, vy: 0, onGround: true }); g.fling({ sx: x, sz: z - 2 }); await new Promise((r) => { const t = setInterval(() => { if (g.body.onGround) { clearInterval(t); r(); } }, 50); }); return Math.hypot(g.body.x - x, g.body.z - z); });
  expect(far).toBeGreaterThan(2);
  await q(page, () => { const g = __maze.game, r = g.world.maze.gates[0]; Object.assign(g.body, { x: r.px, z: r.pz }); });
  await page.waitForFunction(() => __maze.game.ended, null, { timeout: 45000 });
  await page.getByText('Monstruos', { exact: true }).first().waitFor({ timeout: 10000 });
  expect(errors).toEqual([]);
});
