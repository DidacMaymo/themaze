// Iconos propios: geometría recta, como tallada. 32×32 (armas 64×24), color heredado.
const svg = (body, vb = '0 0 32 32', cls = 'ico') => `<svg class="${cls}" viewBox="${vb}" aria-hidden="true">${body}</svg>`;
const L = (d, w = 3) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}"/>`;
const F = (d) => `<path d="${d}" fill="currentColor" fill-rule="evenodd"/>`;

const RAW = {
  sigil: L('M18.500 27.500 30 16 16 2 2 16l11.500 11.500') + L('M13.600 11.600 9 16l7 7 7-7-4.600-4.400') + F('M16 13.500 18.500 16 16 18.500 13.500 16z'),
  gate: F('M3 30V13L16 2l13 11v17h-6V16l-7-6-7 6v14z') + F('M14 15h4v15h-4z'),
  skull: F('M16 2C8.500 2 4 7 4 14c0 4 1.500 7 4 9v6h4v-3h2v3h4v-3h2v3h4v-6c2.500-2 4-5 4-9 0-7-4.500-12-12-12zM8.500 13h5.500v5H8.500zM18 13h5.500v5H18z'),
  head: L('M16 5a11 11 0 1 0 .01 0z', 2.500) + L('M16 1v8M16 23v8M1 16h8M23 16h8', 2.500) + F('M13.500 13.500h5v5h-5z'),
  coin: L('M10 3h12l7 7v12l-7 7H10l-7-7V10z') + L('M21 11h-8v10h8v-5h-4', 2.500),
  crown: F('M3 9l7 6 6-11 6 11 7-6-3 18H6z'),
  lock: F('M8 14V9a8 8 0 0 1 16 0v5h3v15H5V14zm4 0h8V9a4 4 0 0 0-8 0z'),
  check: L('M4 17l8 8L28 7', 4),
  link: L('M13 19l6-6M11 14l-5 5a5 5 0 0 0 7 7l5-5M21 18l5-5a5 5 0 0 0-7-7l-5 5'),
  bot: F('M14 2h4v5h9v18H5V7h9zM10 13v5h4v-5zm8 0v5h4v-5zM9 27h14v3H9z'),
  user: F('M10 3h12v11H10zM4 29V18h24v11z'),
  x: L('M6 6l20 20M26 6L6 26', 4),
  arrow: F('M16 3l11 14h-7v12h-8V17H5z'),
  move: L('M3 11h9V3M20 3v9h9M29 20h-9v9M12 29v-9H3'),
  // objetos
  vest: L('M8 4l4 3h8l4-3 4 5-3 5v14H7V14L4 9z', 2.500) + F('M12 14h8v3h-8zM12 20h8v3h-8z'),
  plate: F('M8 2l4 4h8l4-4 6 7-4 6v14H6V15L2 9zm3 11v4h10v-4zm0 7v4h10v-4z'),
  medkit: L('M11 3h10M13 3v8L6 25l2 4h16l2-4-7-14V3', 2.500) + F('M10 21h12l2 4-1 2H9l-1-2z'),
  nade: L('M16 9l9 5v9l-9 6-9-6v-9z', 2.500) + F('M16 14l5 3v5l-5 3-5-3v-5zM14 1h7v3h-3v4h-4z'),
  map: L('M3 6l8-3 10 4 8-3v22l-8 3-10-4-8 3z', 2.500) + L('M11 9v5h6v5h5', 2.500),
  compass: L('M9 3h14M9 29h14M11 3v26M21 3v26', 2.500) + L('M11 9l10 3M11 14l10 3M11 19l10 3', 2.500) + L('M21 24h9', 2),
  // bajas y estados
  melee: F('M2 27L22 4l8-2-3 8L9 27l-2-2-3 5-2-1z'),
  trap: L('M3 21a13 11 0 0 1 26 0', 2.500) + F('M2 21h28v4H2zM7 21l2-7 4 7zM13 21l3-9 3 9zM19 21l4-7 2 7z'),
  miasma: F('M12 3h8v7h-8zM3 12h9v9H3zM20 13h9v9h-9zM12 22h8v7h-8zM13 13h5v6h-5z'),
  hound: F('M3 7l5 3 3-5 5 4 5-4 3 5 5-3-2 9-4 3-1 7-6 3-6-3-1-7-4-3zM10 14l1 3 3-1zM22 14l-4 2 3 1zM14 22l2 3 2-3z'),
  amphora: F('M11 3h10v3h-2v3c5 2 7 6 6 11-1 5-4 7-5 9h-8c-1-2-4-4-5-9-1-5 1-9 6-11V6h-2zM12 15l1 4 3-2zM20 15l-4 2 3 2zM12 22l2 2 2-2 2 2 2-2-2 4h-4z'),
  shade: F('M16 2c6 0 9 5 9 11v16l-4-3-2 4-3-4-3 4-2-4-4 3V13C7 7 10 2 16 2zM11 12l1 4 3-1zM21 12l-4 3 3 1z'),
  gorgon: F('M16 9c-5 0-7 4-7 8 0 6 4 12 7 12s7-6 7-12c0-4-2-8-7-8zM11 16l4 1-1 3-3-1zM21 16l-4 1 1 3 3-1zM3 3c4 0 5 3 7 6l-3 2C6 8 5 6 2 6zM29 3c-4 0-5 3-7 6l3 2c1-3 2-5 5-5zM11 1c3 1 3 4 4 7h-3c0-3-1-4-3-5zM21 1c-3 1-3 4-4 7h3c0-3 1-4 3-5zM1 14c3-1 5 1 6 3l-1 3c-1-3-3-3-5-3zM31 14c-3-1-5 1-6 3l1 3c1-3 3-3 5-3z'),
  cyclops: F('M15 1h2l2 6c6 1 9 5 9 11 0 7-5 12-12 12S4 25 4 18C4 12 7 8 13 7zM16 11c-4 0-7 3-8 5 1 3 4 5 8 5s7-2 8-5c-1-2-4-5-8-5zM16 13a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM10 24l2 3 2-2h4l2 2 2-3z'),
  goblin: F('M1 8l8 3c2-3 4-4 7-4s5 1 7 4l8-3-6 9c0 7-4 12-9 12S7 24 7 17zM10 15l1 4 4-1zM22 15l-5 3 4 1zM12 23l2 3 2-2 2 2 2-3z'),
  boss: F('M2 2c0 7 3 9 8 9h12c5 0 8-2 8-9 3 9-1 14-7 15l-2 8-3 5h-4l-3-5-2-8C3 16-1 11 2 2zM11 15l1 4 3-1zM21 15l-4 3 3 1z') + L('M13 26a3 3 0 0 0 6 0', 2),
  spikes: F('M2 26h28v4H2zM4 25l3-19 3 19zM13 25l3-23 3 23zM22 25l3-19 3 19z'),
  saw: F('M16 1l3 5 6-2v6l6 2-3 5 3 5-6 2v6l-6-2-3 4-3-4-6 2v-6l-6-2 3-5-3-5 6-2V4l6 2zm0 10a5 5 0 1 0 .01 0z'),
  shield: F('M16 2l12 5v9c0 7-5 11-12 14C9 27 4 23 4 16V7z'),
  eyeoff: L('M2 16l8-7h12l8 7-8 7H10z', 2.500) + L('M5 29L27 3'),
  eye: L('M2 16l8-8h12l8 8-8 8H10z', 2.500) + F('M12.500 12.500h7v7h-7z'),
  ghost: L('M7 2v8M7 14v5M7 23v7M25 2v8M25 14v5M25 23v7', 3) + F('M13 6h6v6h-6zM11 14h10v11H11z'),
  bolt: F('M19 1L5 18h9l-3 13 16-18h-9z'),
  // La Vigilia
  lost: F('M16 2C9 2 5 7 5 14c0 7 5 12 9 16l2-6 2 6c4-4 9-9 9-16 0-7-4-12-11-12zM9 13l6 2-1 4-5-2zM23 13l-6 2 1 4 5-2zM17 2l-3 5 3 3-2 4 1-4-3-3z'),
  bleed: F('M16 2C8.500 2 4 7 4 14c0 4 1.500 7 4 9v6h4v-3h2v3h4v-3h2v3h4v-6c2.500-2 4-5 4-9 0-7-4.500-12-12-12zM8.500 13h5.500v5H8.500zM18 13h5.500v5H18z'),
  seed: F('M16 2l3 5a11 11 0 1 1-6 0zM12 14v4h3v-4zM17 14v4h3v-4zM14 20v4h4v-4z'),
  reload: L('M26 16a10 10 0 1 1-4-8') + F('M20 1l8 7-9 4z'),
  ammo: F('M5 12l3-7 3 7v13H5zM13 12l3-7 3 7v13h-6zM21 12l3-7 3 7v13h-6zM5 27h22v3H5z'),
  wall: F('M2 5h13v6H2zM17 5h13v6H17zM2 13h6v6H2zM10 13h12v6H10zM24 13h6v6h-6zM2 21h13v6H2zM17 21h13v6H17z'),
  flame: F('M17 1c2 7 9 10 9 18a10 10 0 0 1-20 0c0-5 3-7 5-11 1 2 2 3 2 5 3-3 4-7 4-12zM16 18c-2 2-4 4-4 6a4 4 0 0 0 8 0c0-2-2-4-4-6z'),
  urn: F('M9 2h14v4h-2v3c5 2 7 6 6 11-1 4-4 6-6 7v3H11v-3c-2-1-5-3-6-7-1-5 1-9 6-11V6H9zM9 15v3h14v-3zM11 21h10v3H11z'),
  // emblemas
  vesper: F('M20 2A15 15 0 0 0 5 16a15 15 0 0 0 15 14v-6a9 9 0 0 1 0-16z') + F('M23 2h4v11h-4zM23 19h4v11h-4z'),
  brann: F('M4 22h11v8H4zM17 22h11v8H17zM10 12h12v8H10zM4 12h4v8H4zM24 12h4v8h-4zM8 2h16v8H8z'),
  iria: L('M2 16l9-9h10l9 9-9 9H11z', 2.800) + L('M16 1v5M16 26v5', 2.800) + F('M16 10.500l5.500 5.500-5.500 5.500-5.500-5.500z'),
  kite: F('M16 1l11 12-11 18L5 13zm-2 8-4 4.500 4 7z') + F('M18 9l4 4.500-4 7z'),
  mora: F('M16 1l3 8 8-3-3 8 7 4-8 2 1 9-8-6-8 6 1-9-8-2 7-4-3-8 8 3zm0 11l-4 4 4 5 4-5z'),
  nox: F('M3 4h14v13l-7 9-7-9zm3 6v3h3v-3zm5 0v3h3v-3z') + L('M20 7h9v11l-7 9-3-4', 2.500),
  // habilidades
  vesper_q: F('M14 1h4v9h-4zM14 22h4v9h-4z') + L('M2 16h24M19 9l8 7-8 7'),
  vesper_x: L('M6 2v6M6 13v6M6 24v6M26 2v6M26 13v6M26 24v6') + F('M16 8l6 8-6 8-6-8z'),
  brann_q: F('M2 7h13v6H2zM17 7h13v6H17zM2 15h6v6H2zM10 15h12v6H10zM24 15h6v6h-6zM2 23h13v6H2zM17 23h13v6H17z'),
  brann_x: L('M5 14V5h13M27 18v9H14') + F('M17 0l7 5-7 5zM15 22l-7 5 7 5z') + F('M13 13h6v6h-6z'),
  iria_q: L('M16 26a10 10 0 0 0 0-20M16 31a15 15 0 0 0 0-30M16 21a5 5 0 0 0 0-10', 2.800) + F('M7 13h6v6H7z'),
  iria_x: L('M2 16l9-9h10l9 9-9 9H11z', 2.800) + F('M16 10l6 6-6 6-6-6z'),
  kite_q: L('M4 5l10 11L4 27M16 5l10 11-10 11', 4),
  kite_x: F('M19 1L5 18h9l-3 13 16-18h-9z'),
  mora_q: L('M3 21a13 11 0 0 1 26 0', 2.500) + F('M2 21h28v4H2zM7 21l2-7 4 7zM13 21l3-9 3 9zM19 21l4-7 2 7z'),
  mora_x: F('M12 3h8v7h-8zM3 12h9v9H3zM20 13h9v9h-9zM12 22h8v7h-8zM13 13h5v6h-5z'),
  nox_q: F('M5 4h9v8H5zM2 14h15v15H2z') + L('M19 5h8v7h-7M20 15h9v13h-9', 2.500),
  nox_x: L('M16 3a13 13 0 1 0 .01 0z', 2.500) + F('M16 8a8 8 0 1 0 .01 0z'),
};
const GUNS = {
  pulse: 'M12 5h34v3h4v4H34l-2 3h-6l-3 8h-9l4-11h-6z',
  wasp: 'M3 8h7V5h34v3h14v3H44v3h-6v9h-7v-9h-5l-2 6h-7l2-6h-9l-7 4z',
  thunder: 'M1 11l15-4h46v3H40v1.500h18V15H34l-2 1H22l-3 5h-6l2-6L1 20z',
  reaper: 'M1 9h13l3-3h8V3h10v3h15v2h13v3H48v2h-8l2 10h-7l-3-9h-4l-3 6h-6l2-6h-7L1 18z',
  keraunos: 'M1 10l14-4h16l2-4 8 2-3 3h10l4-5h11l-9 8 9 8H48l-4-5h-9l3 4-8 2-2-5h-6l-3 7h-7l2-8z',
  needle: 'M0 11h14l4-3h6V6h-2V2h18v4h-3v2h10v1h17v2H46v2H32l-3 1-3 6h-6l2-6h-8L0 20z',
};
export const icon = (n) => (GUNS[n] ? svg(F(GUNS[n]), '0 0 64 24', 'ico gun') : svg(RAW[n] || RAW.x));
export const isGun = (n) => !!GUNS[n];
/** Rutas para dibujar en canvas. */
export const PATHS = {
  sigil: new Path2D('M0-7 7 0 0 7-7 0z'),
  gate: new Path2D('M-7 8V-1L0-8l7 7v9H3V1L0-2-3 1v7z'),
  lock: new Path2D('M-4-1v-2a4 4 0 0 1 8 0v2h2v8H-6v-8zm2 0h4v-2a2 2 0 0 0-4 0z'),
  ammo: new Path2D('M-6-1l2-5 2 5v7h-4zM-2 6v-7l2-5 2 5v7zM2-1l2-5 2 5v7H2z'),
  crown: new Path2D('M-7-4l4 3 3-6 3 6 4-3-2 10H-5z'),
  melee: new Path2D('M-7 6L4-7l3-1-1 4-9 10-1-1-2 3z'),
  flame: new Path2D('M0-8c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 3-6l1 3c1-2 1-4 1-7z'),
  urn: new Path2D('M-4-7h8v2H3v2c3 1 4 3 3 6-1 2-2 3-3 4h-6c-1-1-2-2-3-4-1-3 0-5 3-6v-2h-1z'),
  boon: new Path2D('M0-8l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'),
  cross: new Path2D('M-1.500-5h3v3.500H5v3H1.500V5h-3V1.500H-5v-3h3.500z'),
};

// Logotipo: cada letra es un corredor visto desde arriba; el hilo de Ariadna las recorre y sale por la E.
const LETTERS = 'M11 100V11H91V100M51 11V80M133 100V11H193V100M133 60H193M224 11H276L246 89H298M384 11H320V89H384M320 50H374';
const THREAD = 'M11 116V11H91V108H133V11H193V108H212V11H276L246 89H320V50H400';
export const logo = (cls = '') => `<svg class="logo ${cls}" viewBox="0 0 410 118" role="img" aria-label="THE MAZE">
<path d="${LETTERS}" fill="none" stroke="#ece3d0" stroke-width="22" stroke-miterlimit="6"/>
<path d="${LETTERS}" fill="none" stroke="#1a1612" stroke-width="11.500" stroke-miterlimit="6"/>
<path class="thread" pathLength="1" d="${THREAD}" fill="none" stroke="#e2b04a" stroke-width="3.500"/>
<path class="exit" d="M402 42l8 8-8 8-8-8z" fill="#e2b04a"/></svg>`;
