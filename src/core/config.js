// TODA la configuración y el equilibrio del juego viven aquí. Sin DOM ni three.js.
export const TICK = 30;          // simulación del host (Hz)
export const NET_HZ = 20;        // snapshots y estado de jugadores (Hz)
export const MAX_PLAYERS = 4;

export const N = 17;             // celdas por lado (impar: hay celda central)
export const CELL = 5;           // metros por celda
export const WALL_T = 0.5;       // grosor de muro
export const WALL_H = 4.6;       // altura de muro
export const HALF = (N * CELL) / 2;

export const MOVE = {
  speed: 6.0, walk: 3.1, ads: 3.6, accel: 60, airAccel: 14, friction: 11,
  jump: 6.4, gravity: 18, radius: 0.4, height: 1.8, eye: 1.62, head: 1.42, // y a partir de la cual cuenta cabeza
  step: 0.45,
  // Esprintar, deslizar y saltar de pared en pared
  sprint: 8.4, vMax: 15.5,
  hopBoost: 1.7, hopMax: 15,     // saltar con la C pulsada: cada salto encadenado acelera, hasta hopMax
  slideStart: 5, slideBoost: 2.6, slideMax: 11.5, slideDrag: 5, slideEnd: 3.4, slideTurn: 1.8, slideCd: 1.8, // el impulso no se repite hasta pasado slideCd
  airTurn: 2.6, airDrag: 0.7,    // en el aire se conserva la inercia y se puede girar (rad/s)
  wallReach: 0.3, wallPush: 5.6, wallUp: 10, wallMax: 4,
  wallTop: 2.92,                  // altura máxima de los pies con saltos de pared: nunca se ve ni se pasa por encima de un muro
  lowH: 1.2, eyeLow: 0.98,       // agachado o deslizando
  sprintLock: 0.3,               // s sin esprintar tras disparar
};

export const RULES = {
  winsToMatch: 3, buyTime: 22, firstBuyTime: 32, roundEndTime: 7,
  respawn: 7, protect: 2,
  sigilsTotal: 5, need: 3, needTeams: 4,
  extractTime: 10, extractHitPenalty: 0.8,
  shiftEvery: 40, shiftWarn: 5,
  collapseAt: 210, collapseEvery: 40, hardCap: 380,
  carrierSlow: 0.03,             // cada sigilo ralentiza un 3 %
  startMoney: 1000, maxMoney: 8000, roundMoney: 1600, winMoney: 300, lossBonus: 450, lossBonusMax: 3,
  killMoney: 250, sigilMoney: 150, meleeMoney: 400,
  ultPassive: 0.45, ultKill: 20, ultDamage: 0.08, ultSigil: 12,
  pickupHeal: 40, pickupEvery: 25,
};

// Los cuatro cuadrantes tienen color propio: orientarse es parte del juego.
export const TEAM_COLORS = ['#35d0ba', '#ffb03b', '#ff5470', '#9be15d']; // esquinas NO, NE, SE, SO
export const CORNER_NAMES = ['Marea', 'Ámbar', 'Brasa', 'Musgo'];

export const WEAPONS = {
  pulse:   { name: 'Pulso',   type: 'Pistola',       price: 0,    dmg: 23, pellets: 1, rpm: 380, mag: 12, reload: 1.3, auto: false, spread: 0.010, ads: 0.004, recoil: 0.012, head: 1.7, near: 14, far: 32, minMul: 0.65, zoom: 1.2, move: 1 },
  wasp:    { name: 'Avispa',  type: 'Subfusil',      price: 1100, dmg: 18, pellets: 1, rpm: 820, mag: 30, reload: 1.8, auto: true,  spread: 0.026, ads: 0.016, recoil: 0.007, head: 1.5, near: 10, far: 26, minMul: 0.5,  zoom: 1.2, move: 1 },
  thunder: { name: 'Trueno',  type: 'Escopeta',      price: 1300, dmg: 15, pellets: 8, rpm: 75,  mag: 6,  reload: 2.3, auto: false, spread: 0.060, ads: 0.048, recoil: 0.045, head: 1.25, near: 6,  far: 16, minMul: 0.2,  zoom: 1.1, move: 0.98 },
  reaper:  { name: 'Segador', type: 'Rifle',         price: 2900, dmg: 26, pellets: 1, rpm: 500, mag: 25, reload: 2.2, auto: true,  spread: 0.018, ads: 0.005, recoil: 0.013, head: 1.7, near: 22, far: 48, minMul: 0.75, zoom: 1.45, move: 0.95 },
  needle:  { name: 'Aguja',   type: 'Francotirador', price: 2700, dmg: 110, pellets: 1, rpm: 48,  mag: 4,  reload: 2.8, auto: false, spread: 0.070, ads: 0.0006, recoil: 0.06, head: 2,   near: 60, far: 90, minMul: 0.9,  zoom: 3.2, move: 0.9, scope: true },
  // Solo sale de la urna de La Vigilia: el rayo salta de un enemigo a otro
  keraunos: { name: 'Keraunos', type: 'Rayo cautivo', price: 0, urn: true, dmg: 150, pellets: 1, rpm: 95, mag: 8, reload: 2.4, auto: false, spread: 0.012, ads: 0.003, recoil: 0.04, head: 1.2, near: 40, far: 70, minMul: 0.8, zoom: 1.35, move: 0.97, chain: { n: 5, range: 6.5, mul: 0.75 } },
};
export const MELEE = { dmg: 55, range: 2.3, cd: 0.8 };
export const NADE = { dmg: 90, radius: 5, fuse: 1.6, speed: 15, max: 2 };

export const ITEMS = {
  vest:    { name: 'Coraza ligera', desc: '+25 de armadura', price: 400,  icon: 'vest' },
  plate:   { name: 'Coraza pesada', desc: '+50 de armadura', price: 900,  icon: 'plate' },
  medkit:  { name: 'Vial de vida',  desc: 'Cura 50 en 1,5 s (tecla 4)', price: 300, max: 2, icon: 'medkit', heal: 50 },
  nade:    { name: 'Orbe volátil',  desc: 'Granada de área (tecla G)', price: 300, max: 2, icon: 'nade' },
  map:     { name: 'Mapa del cartógrafo', desc: 'Revela todos los pasillos en el minimapa esta ronda', price: 450, icon: 'map' },
  compass: { name: 'Hilo de Ariadna', desc: 'Un hilo de luz te guía al sigilo libre más cercano, o a la salida', price: 700, icon: 'compass' },
};

// Regla de diseño: cada Q domina UNA dimensión (posición, espacio, información, velocidad, terreno, engaño)
// y todas tienen contrajuego. `ult.cost` y `q.cd` son las palancas principales de equilibrio.
export const CHARS = {
  vesper: {
    name: 'Vesper', title: 'La que atraviesa', role: 'Infiltración', color: '#a78bfa', difficulty: 3,
    lore: 'Murió en el laberinto una vez. El laberinto no se dio cuenta.',
    q:   { name: 'Umbral', cd: 16, desc: 'Atraviesa el muro que tienes delante. Suena fuerte al salir.', reach: 3, depth: 4 },
    ult: { name: 'Sin paredes', cost: 110, dur: 5, speed: 1.12, desc: 'Durante 5 s los muros no existen para ti. No puedes disparar y brillas al cruzarlos.' },
  },
  brann: {
    name: 'Brann', title: 'El cantero', role: 'Control', color: '#ff8a3d', difficulty: 2,
    lore: 'Talló la mitad de estos pasillos. La otra mitad le tiene miedo.',
    q:   { name: 'Bastión', cd: 22, desc: 'Levanta un muro que corta el pasillo. Se puede destruir a tiros.', hp: 230, dur: 9, dist: 3.5 },
    ult: { name: 'Reconfigurar', cost: 110, desc: 'Obliga al laberinto a moverse ya, te revela a los rivales 4 s y te da 50 de armadura.', armor: 50, reveal: 4 },
  },
  iria: {
    name: 'Iria', title: 'La oráculo', role: 'Información', color: '#4cc9f0', difficulty: 1,
    lore: 'Oye el eco de los pasos antes de que se den.',
    q:   { name: 'Eco', cd: 12, desc: 'Onda que revela a los rivales en 28 m, a través de muros, durante 4 s.', radius: 28, dur: 4 },
    ult: { name: 'Omnisciencia', cost: 80, dur: 9, desc: 'Durante 9 s ves a todos a través de los muros y el camino más corto a tu objetivo.' },
  },
  kite: {
    name: 'Kite', title: 'El relámpago', role: 'Velocidad', color: '#ffe14d', difficulty: 2,
    lore: 'Récord del circuito: 41 segundos. Nadie vio cómo.',
    q:   { name: 'Impulso', cd: 14, desc: 'Embestida de 8 m en la dirección en que te mueves.', dist: 8, time: 0.2 },
    ult: { name: 'Sobrecarga', cost: 100, dur: 7, speed: 1.3, rate: 1.2, desc: 'Durante 7 s corres un 30 % más y disparas y recargas un 20 % más rápido.' },
  },
  mora: {
    name: 'Mora', title: 'La zarza', role: 'Terreno', color: '#7ddf64', difficulty: 2,
    lore: 'Todo lo que crece aquí dentro crece para ella.',
    q:   { name: 'Cepo', cd: 14, desc: 'Planta un cepo casi invisible (máx. 2). Inmoviliza, daña y revela. Se rompe de un disparo.', max: 2, dmg: 30, root: 1.3, radius: 1.1, hp: 10, reveal: 3 },
    ult: { name: 'Miasma', cost: 100, dur: 8, radius: 8, dps: 17, slow: 0.6, desc: 'Nube tóxica de 8 m que se extiende por los pasillos: daña y ralentiza a los rivales.' },
  },
  nox: {
    name: 'Nox', title: 'El doble', role: 'Engaño', color: '#ff4d8d', difficulty: 3,
    lore: 'Hay cuatro competidores. Las cámaras siempre cuentan cinco.',
    q:   { name: 'Señuelo', cd: 20, desc: 'Lanza una copia que corre por el laberinto y te vuelve invisible 1,6 s. Quien la destruya queda revelado.', dur: 7, invis: 1.6, hp: 40, reveal: 3 },
    ult: { name: 'Eclipse', cost: 105, dur: 6, desc: '6 s de invisibilidad (disparar la rompe) y apagas el minimapa de los rivales.' },
  },
};
export const CHAR_IDS = Object.keys(CHARS);

// ---------- Modos ----------
export const GAMES = {
  classic: { name: 'Sigilos', desc: 'Reúne 3 sigilos y escapa por la puerta.', long: 'Roba tres sigilos, corre a la puerta y aguanta mientras todos van a por ti.' },
  maze: { name: 'Super Maze', desc: 'Una salida, oleadas de monstruos y muros que se mueven.', long: 'Una sola salida, siete villanos en oleadas y un laberinto que cambia. Gana quien la encuentre.' },
  vigil: { name: 'La Vigilia', desc: 'Cooperativo: aguantad juntos oleadas sin fin.', long: 'De 1 a 4 aliados contra los Perdidos. Sella las grietas, abre el santuario y resiste una oleada más.' },
};
/** Super Maze: `rules` sustituye a RULES; el resto son el laberinto, las trampas y las criaturas. */
export const MAZE = {
  rules: { shiftEvery: 45, respawn: 4, protect: 2.5, firstBuyTime: 25, buyTime: 15, roundEndTime: 9, collapseAt: 300, collapseEvery: 9999, hardCap: 600, need: 0, needTeams: 0, pickupEvery: 35, startMoney: 1600, roundMoney: 1800 },
  wins: 2, exitRadius: 2.2,
  n: 29, braid: 0.5, swaps: 56, minPath: 32,
  spikes: 34, saws: 15,
  spikeEvery: 3.4, spikeUp: 0.9, spikeWarn: 0.5, spikeDmg: 35, sawDmg: 40, sawSpeed: 1.5, hazardCd: 0.9,
  iriaThread: 4,                 // s de hilo hacia la salida con Omnisciencia
};
/** Bestiario. `tip`: cómo se le vence, sale al presentarlo. charge/gaze/beam/burst: su ataque especial. cap: cuántos a la vez. */
export const MOBS = {
  goblin: { name: 'Duende', tip: 'Solo es débil. Nunca viene solo', hp: 45, r: 0.42, h: 1.25, speed: 6.8, dmg: 13, range: 1.5, windup: 0.36, cd: 1, sight: 44, money: 40, ult: 3 },
  hound: { name: 'Cerbero', tip: 'Se agacha y salta sobre ti: apártate de lado', hp: 70, r: 0.5, h: 1.15, speed: 8.6, dmg: 16, range: 1.7, windup: 0.32, cd: 1.2, sight: 52, money: 60, ult: 4, cap: 5,
    charge: { min: 3, max: 9, windup: 0.5, lock: 0.15, speed: 15, dist: 8.5, dmg: 24, cd: 3.5, stun: 0.7, stunMul: 1.5 } },
  amphora: { name: 'Ánfora maldita', tip: 'Explota. Dispárale cuando esté junto a otros', hp: 40, r: 0.42, h: 1.3, speed: 7.4, dmg: 0, range: 2.3, windup: 0.75, cd: 1, sight: 48, money: 50, ult: 4, cap: 5,
    burst: { radius: 4, dmg: 60 } },
  shade: { name: 'Espectro', tip: 'Atraviesa los muros. Dispárale cuando asome', hp: 90, r: 0.45, h: 2, speed: 4.4, dmg: 24, range: 1.7, windup: 0.5, cd: 1.3, sight: 60, money: 80, ult: 6, cap: 3, ghost: true },
  gorgon: { name: 'Gorgona', tip: 'Si la miras cuando brilla, te convierte en piedra', hp: 150, r: 0.5, h: 2, speed: 4.8, dmg: 16, range: 2, windup: 0.4, cd: 1.2, sight: 44, money: 120, ult: 10, cap: 2,
    gaze: { min: 0, max: 17, windup: 1.15, lock: 0, cos: 0.72, dmg: 28, root: 1.4, cd: 6 } },
  cyclops: { name: 'Cíclope', tip: 'Su rayo pasa alto: agáchate o deslízate con la C', hp: 340, r: 0.8, h: 2.8, speed: 4.2, dmg: 32, range: 2.6, windup: 0.6, cd: 1.6, sight: 40, money: 200, ult: 15, cap: 2,
    beam: { min: 3, max: 26, windup: 1.2, lock: 0.35, width: 0.75, height: 1.35, dmg: 50, cd: 5 } },
  boss: { name: 'Minotauro', tip: 'Haz que se estampe contra un muro', hp: 600, r: 0.95, h: 2.9, speed: 5.4, dmg: 35, range: 2.7, windup: 0.6, cd: 1.5, sight: 17, leash: 32, money: 800, ult: 30, respawn: 90, thread: 20,
    charge: { min: 5.5, max: 20, windup: 0.95, lock: 0.25, speed: 15, dist: 24, dmg: 55, cd: 6, stun: 2.2, stunMul: 1.5, push: 11, lift: 5 } },
  lost: { name: 'Perdido', tip: 'Fue competidor, como tú. Apunta a la máscara', vigil: true, hp: 60, r: 0.42, h: 1.86, head: 1.5, speed: 2, dmg: 32, range: 1.6, windup: 0.42, cd: 1.1, sight: 200, money: 50, ult: 2 },
};
/** Los villanos del Super Maze (el Perdido solo vive en La Vigilia). */
export const VILLAINS = Object.keys(MOBS).filter((k) => !MOBS[k].vigil);
/** Oleadas del Super Maze. Cada una estrena un villano (en orden distinto cada ronda) y endurece a todos. */
export const WAVES = {
  first: 6, every: 30, rest: 6,  // s hasta la primera, entre oleadas, y respiro si se limpia antes
  slots: 22, size: 9, grow: 4, max: 34, gap: 0.3,
  weights: { goblin: 5, hound: 2.4, amphora: 2, shade: 1.6, gorgon: 1.1, cyclops: 0.9 },
  hp: 0.08, dmg: 0.07, speed: 0.025, steps: 7, // dureza extra por oleada, hasta `steps` oleadas
  hunter: 3,                     // cada cuántas oleadas viene un Minotauro cazador
  hunterSight: 90,
};

/** La Vigilia: cooperativo de oleadas sin fin en un santuario cerrado. `rules` sustituye a RULES. */
export const VIGIL = {
  rules: { firstBuyTime: 7, buyTime: 7, roundEndTime: 8, startMoney: 400, maxMoney: 99999, shiftEvery: 1e6, shiftWarn: 5, collapseAt: 1e7, hardCap: 1e7, need: 0, needTeams: 0, protect: 1.5, ultPassive: 0.25 },
  n: 13, reach: 2.1,              // m a los que se usa una estación
  rest: 11,                       // s de respiro entre oleadas; al acabar, el santuario mueve sus muros
  // Cuántos vienen: (base + lin·n + cuad·n²) · factor por número de jugadores
  size: { base: 5, lin: 2.7, quad: 0.13, max: 130, players: [0.8, 1.1, 1.45, 1.8] },
  gap: [1.5, 0.35],               // s entre apariciones: primera oleada y mínimo
  hp: { lin: 0.2, until: 10, exp: 1.08 }, // dureza: lineal hasta `until`, exponencial después
  speed: { base: 1.9, grow: 0.36, max: 6.1 },
  weights: { lost: 11, goblin: 1.8, amphora: 1.1, hound: 1.7, shade: 0.8, gorgon: 0.5, cyclops: 0.4 },
  from: { lost: 1, goblin: 3, amphora: 4, hound: 6, shade: 8, gorgon: 11, cyclops: 13 }, // oleada en que se estrena cada uno
  boss: 5, bossSize: 0.6,         // cada cuántas oleadas baja el Minotauro
  hitMoney: 6, headMoney: 85, meleeMoney: 105,
  planks: 5, plankBreak: 1.15, plankFix: 0.65, plankMoney: 9, plankCap: 135, climb: 0.85, rise: 1.2, graves: 0.22,
  regenAfter: 4, regen: 24,
  bleed: 32, raise: 3, raiseHp: 60, selfRise: 3.5, raiseMoney: 120, downSpeed: 0.28,
  forge: { price: 4200, mul: 2.4 }, ammo: 0.4, forgedAmmo: 1.1, // fracción del precio del arma
  urn: { price: 850, spin: 3, keep: 9, uses: [4, 8], weights: { wasp: 3, thunder: 3, reaper: 3, needle: 2, keraunos: 1.2 } },
  drop: { chance: 0.03, max: 4, ttl: 24, boon: 22 },
  reserve: { pulse: 96, wasp: 210, thunder: 48, reaper: 175, needle: 32, keraunos: 32 },
  walls: { wasp: 1100, thunder: 1000, reaper: 2200, needle: 1900 },
};
export const PERKS = {
  lion: { name: 'Piel de león', god: 'Heracles', desc: 'Recibes un 45 % menos de daño', price: 2300, color: '#ff8a3d', mul: 0.55, icon: 'plate' },
  hermes: { name: 'Sandalias aladas', god: 'Hermes', desc: 'Corres un 13 % más', price: 1700, color: '#4cc9f0', speed: 1.13, icon: 'move' },
  bronze: { name: 'Manos de bronce', god: 'Hefesto', desc: 'Recargas un 70 % más rápido', price: 2600, color: '#ffe14d', reload: 1.7, icon: 'reload' },
  seed: { name: 'Semilla de granada', god: 'Perséfone', desc: 'Te levanta sola una vez y alzas a otros el doble de rápido', price: 1500, color: '#ff4d8d', icon: 'medkit' },
  aegis: { name: 'Égida', god: 'Atenea', desc: '60 de armadura al empezar cada oleada', price: 2000, color: '#a78bfa', armor: 60, icon: 'shield' },
};
export const BOONS = {
  wrath: { name: 'Ira del laberinto', desc: 'Todos los Perdidos caen', color: '#ff5a3c', icon: 'skull' },
  fury: { name: 'Filo de Átropos', desc: 'Cada golpe mata', color: '#f1e8d2', icon: 'melee' },
  gold: { name: 'Cuerno de la abundancia', desc: 'Óbolos dobles', color: '#ffd23a', icon: 'coin' },
  quiver: { name: 'Carcaj sin fondo', desc: 'Munición al máximo', color: '#7dffcf', icon: 'ammo' },
  mason: { name: 'Mano del cantero', desc: 'Todas las grietas selladas', color: '#4cc9f0', icon: 'wall' },
};
export const FORGED = { pulse: 'Latido de Cronos', wasp: 'Enjambre de Aristeo', thunder: 'Voz de Tifón', reaper: 'Hoz de Deméter', needle: 'Huso de Cloto', keraunos: 'Keraunos desatado' };
