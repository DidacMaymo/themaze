# THE MAZE
FPS de escape multijugador en el navegador. Diseño: docs/GAME_DESIGN.md · Contratos entre módulos: docs/ARCHITECTURE.md · Lanzamiento: docs/ROADMAP.md

- `src/core` es puro (sin DOM ni three): se prueba y simula en Node. Todos los números de equilibrio están en `src/core/config.js`.
- El host manda en reglas y daño; cada cliente manda en su propio movimiento y puntería.
- Antes de subir: `npm test`, `npm run build`, `npm run test:e2e`. Si tocas equilibrio: `npm run sim`.
- Agentes especializados en `.claude/agents/`: cada uno es dueño de sus archivos; delega por área y no dejes que dos editen lo mismo.
- Textos en español con tildes.
