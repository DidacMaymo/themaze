# THE MAZE

FPS de escape para 4 en el navegador. Un laberinto que se mueve, cinco sigilos y una sola salida: no gana quien más mata, gana quien escapa.

**Jugar:** https://didacmaymo.github.io/themaze/ (Chrome o Edge en ordenador, con ratón)

1. Uno pulsa **Crear sala** y comparte el enlace.
2. Cada uno elige un personaje distinto. Si faltan amigos, añade bots.
3. El juego se elige en la portada (y el anfitrión puede cambiarlo en la sala):
   - **Sigilos**: reúne 3 sigilos, corre a la puerta y aguanta 10 segundos. Primero a 3 rondas.
   - **Super Maze**: un laberinto enorme con siete villanos en oleadas, trampas y una sola salida. El primero que la toca gana. Primero a 2 rondas.
   - **La Vigilia**: cooperativo, de 1 a 4. Oleadas sin fin de Perdidos: cierra grietas, gana óbolos, abre el santuario y resiste una más.

| Tecla | | Tecla | |
|---|---|---|---|
| WASD, Espacio | Moverse, saltar (en el aire y junto a un muro: rebotar) | Q / X | Habilidad / definitiva |
| Clic / clic derecho | Disparar / apuntar | B | Tienda (en tu bóveda) |
| Mayús | Andar (se corre siempre; se cambia en Ajustes) | G / 4 | Granada / vial de vida |
| R, 1, 2, rueda | Recargar, cambiar de arma | V | Cuerpo a cuerpo |
| C | Agacharse sin ruido; a la carrera, deslizarse | Tab | Marcador |
| F | Usar: comprar, reparar, levantar (La Vigilia) | | |
| M | Mapa grande | C + Espacio mantenidos | Salto de conejo: cada salto acelera |

## Desarrollo
```bash
npm install
npm run dev        # http://localhost:5173
npm test           # reglas, laberinto, física, bots
npm run test:e2e   # navegadores reales con relay local
npm run sim        # miles de rondas entre bots para equilibrar (-- --game maze para el Super Maze)
npm run sim:vigil  # La Vigilia con bots (-- partidas jugadores nivel)
```
Cada push a `main` pasa los tests y se publica en GitHub Pages.

- [Diseño del juego](docs/GAME_DESIGN.md)
- [Arquitectura](docs/ARCHITECTURE.md)
- [Plan de lanzamiento público](docs/ROADMAP.md)
- Agentes de Claude Code por especialidad: `.claude/agents/`
