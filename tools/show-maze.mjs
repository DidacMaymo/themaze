// node tools/show-maze.mjs [semilla] — dibuja el laberinto en los dos estados
import { generateMaze, mazeToText } from '../src/core/maze.js';
const m = generateMaze(Number(process.argv[2] ?? 1));
console.log(mazeToText(m, 0)); console.log(mazeToText(m, 1));
