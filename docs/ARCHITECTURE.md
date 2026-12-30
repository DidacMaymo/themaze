# Arquitectura

Sin servidor propio: web estática + WebRTC (Trystero). El navegador de quien crea la sala es el **host** y ejecuta `Match`.

```
src/core/   reglas puras (sin DOM ni three). config.js = TODO el equilibrio
            maze.js / supermaze.js generan cada mapa · mobs.js criaturas (solo host)
            La Vigilia: vigil.js mapa · horde.js oleadas · watch.js grietas, compras, caídas y dones (solo host)
src/net/    sala P2P, host y cliente
src/render/ three.js
src/ui/     menús, HUD, minimapa, tienda (DOM + canvas 2D)
src/audio/  WebAudio, todo sintetizado
src/game.js bucle, entrada, predicción, interpolación   src/main.js  arranque
dev/        páginas de prueba (no se publican)
```

Reglas: ES modules, JS sin TypeScript, comentarios breves en español, textos del juego en español con tildes.
Ningún módulo importa de otro módulo hermano salvo de `core/`. Prohibido poner números de equilibrio fuera de `config.js`.
Sin recursos externos en tiempo de ejecución (ni CDN ni imágenes descargadas): todo procedural o empaquetado.

Coordenadas: x derecha, z abajo en el mapa, y arriba. Laberinto centrado en el origen. `yaw` 0 mira a −z; cámara con orden `YXZ`. Metros.

## Vista `V` (llega cada fotograma a render, ui y audio)
```js
{ S,        // snapshot de Match.snapshot() (core/match.js) con jugadores ya interpolados y el local predicho
  me,       // mi jugador dentro de S.players
  world,    // World (core/world.js): .maze, .shift, .locked, raycast(), los(), path(), roomAt()
  dt, time, // segundos
  cam: { x, y, z, yaw, pitch, fov },
  local: { ads /*0..1*/, gun: { id, ammo, mag, reloading /*s que faltan*/, reload /*total*/ }, spread /*rad*/,
           speed, onGround, walk, spectating /*id o null*/, paused, canQ /*bool*/, spawnAge /*s*/ } }
```
Ayudas en `core/view.js`: `playerColor, isEnemy, poolOf, knows, throughWalls, objective, ultReady, hasThread, rulesOf`.
**Tres juegos:** `S.game` es `'classic'`, `'maze'` o `'vigil'`. El tamaño del mapa cambia: usa siempre `world.g` (`N, cellOf, edgeId, worldToCell…`), nunca constantes globales, y `rulesOf(S)` para los tiempos.
`S.mobs[]` (vacío en el clásico): `{id, k /*clave de MOBS*/, on, n, x, z, yaw, hp, st}`; son ranuras fijas y `n` cambia cuando es otra criatura. `st`: ver `ST` en `core/mobs.js`. `S.wave` = `{n, left, in}` (null en el clásico). Un villano nuevo: números en `MOBS` y `WAVES`, ataque en `core/mobs.js`, modelo en `render/beasts.js`, icono en `ui/icons.js`.
La Vigilia: `S.vigil` = `{doors, cracks, flame, urn{at,st,item,by,t}, drops, boons{fury,gold}}` y cada jugador añade `perks, forged, down, raise, selfUp`. El cliente envía `{c:'use'}` y mantiene `use`; el host decide qué hay al alcance.
Las trampas (`world.maze.hazards`) no viajan por la red: `hazardAt(h, S.clock)` da su estado, y `S.clock` es el reloj del host.
Movimiento: jugadores con `low` y `slide`; `local` añade `low, slide, sprint`; `cam.roll` inclina la cámara.
Campos de jugador: ver `snapshot()`. `fx.*` son segundos restantes (invis, ghost, over, root, protect, omni, blind); `rev[team]` segundos que ese equipo le ve.
Entidades `S.ents[].kind`: `wall` (x,z,w,d,h,hp,max) · `trap` · `decoy` (yaw, w=arma; debe parecer idéntico a su dueño para los rivales) · `miasma` (r) · `nade` (x,y,z).

## Eventos `e` (`e.t`)
`round{round,seed}` `live` `spawn{id,x,z,yaw}` `fire{id,w,o:[x,y,z],ends:[[x,y,z,nx,ny,nz,k]]}` (k 'wall'|'body'|'air') `hit{id,by,dmg,head,w}`
`kill{id,by,w,head,drop,x,y,z}` `melee{id}` `throw{id}` `boom{x,y,z}` `ability{id,char,x,z,yaw,tx?,tz?,found?}` `ult{id,char,x,z}`
`trap{id,by,x,z}` `entDie{e,kind,x,z,by}` `sigil{id,s,act:'take',n}` `marked{id}` `gate{i,x,z}` `extractStart{id}` `escape{id}`
`shiftWarn` `shift{n,by?}` `collapse{need}` `buy{id,item}` `heal{id}` `healStart{id}` `pickup{id,k}` `roundEnd{winner,team,reason}` `matchEnd{winner}`
Super Maze: `mobSpawn{id,k,x,z}` `mobHit{id,k,by,dmg,x,z}` (o `{id,k,act:'swing'}` cuando ataca) `mobDie{id,k,by,x,z}` `roar{id,x,z,hot?}` `charge{id,x,z}` `slam{id,x,z}` `wave{n,size,fresh,hunter}` `aim{id,k,x,z}` `gaze{id,x,z,got}` `beam{id,x,z,ex,ez}`; en `hit` y `kill`, `w` puede ser una clave de `MOBS`, `spikes` o `saw` y `hit` trae el origen `sx,sz`.
La Vigilia: `waveEnd{n}` `plank{i,n,fix,id,x,z}` `open{i,id,zone,x,z}` `down{id,w,lost,self,x,z}` `raise{id,by}` `ammo{id|all,w?}` `urn{act:'spin'|'offer'|'move',id,item}` `flame{id}` `perk{id,k}` `forge{id,w}` `drop{k,x,z}` `boon{k,id}` `deny{id}` `chain{pts}`; `roundEnd` llega con reason `'overrun'` y sin ganador.
Solo locales: `slide{id}` `walljump{id,nx,nz}` `hop{id,v}` `reload{id,w}` `step{id,x,z,walk}` `jump{id}` `land{id}` `empty` `weapon{id,w}`

## Interfaces
```js
// render/index.js
class Renderer { constructor(canvas, settings); setWorld(world) /*nueva ronda*/; frame(V); event(e, V); resize(); setSettings(s); showMenu(bool) /*cámara de paseo por un laberinto*/ }
// render/environment.js
class Environment { constructor(scene, renderer, settings); setWorld(world); update(V); event(e, V); dispose() }
// render/actors.js
class Actors { constructor(scene); update(V); event(e, V); muzzle(id) /*Vector3 mundial de la boca del arma o null*/; clear() }
// render/mobs.js — duendes, minotauros, pinchos y sierras
class Monsters { constructor(scene); setWorld(world); update(V); event(e); clear() }
// render/viewmodel.js
class ViewModel { constructor(camera); update(V); event(e, V); muzzle() /*Vector3 mundial*/ }
// render/fx.js
class Fx { constructor(scene, camera, { muzzle /*(id, isLocal) => Vector3|null*/ }); update(V); event(e, V); clear() }
// render/stage.js — vestíbulo: personaje posando
class CharStage { constructor(canvas); show(charId); setActive(bool); resize() }
// ui/index.js
createUI(root, api) => { menu(state), lobby(L, myId), game(), update(V), event(e, V), toast(text), pause(bool), settings, shopOpen, toggleShop(force), scoreboard(bool), end(V) }
// audio/index.js
createAudio(settings) => { unlock(), event(e, V), update(V), scene('menu'|'lobby'|'game'), ui('hover'|'click'|'buy'|'error'|'ready'), setSettings(s) }
// core/bots.js
class BotBrain { constructor(match, playerId, skill /*0..2*/, rng); update(dt) } // mueve match.byId.get(id) con stepBody y llama match.cmd()
```
Los otros jugadores solo dibujan pasos (`step`) que genera `game.js`.

## Ajustes (`settings`, en localStorage)
`{ name, sens:1, fov:90, quality:'low'|'medium'|'high', master:.8, music:.5, sfx:.9, minimapRotate:true, shake:true, invertY:false, autoSprint:true, game:'classic'|'maze'|'vigil' }`

## Vestíbulo `L`
`{ code, hostId, game:'classic'|'maze'|'vigil', mode:'ffa'|'teams', wins:3, players:[{id,name,char|null,team,ready,bot,skill}], connecting?:bool }`
`api`: `create(name,game) practice(name,game) join(code,name) setChar(id) setTeam(playerId,team) setReady(b) setGame(g) setMode(m) setWins(n) addBot(skill) removePlayer(id) start() leave() copyLink() buy(item) resume() rematch() saveSettings(s) sound(kind)`

## Probar
`npm run dev`; `node tools/shot.mjs <url> <salida.png> [ms] [ancho] [alto]` captura con GPU; `node tools/maze-shots.mjs <url> <carpeta>` recorre el Super Maze (criaturas, trampas, salida); `villain-shots.mjs` retrata a los villanos y genera las portadas de `src/ui/art/`; `vigil-shots.mjs <url> <carpeta> [portada]` recorre La Vigilia. `dev/fake.js` da una `V` real con una partida simulada.
