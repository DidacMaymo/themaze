# THE MAZE · Diseño

**En una frase:** cuatro competidores, un laberinto que se mueve y una sola salida. No gana quien más mata: gana quien escapa.

## El bucle
1. **Compra (22 s)** en tu bóveda. Las armas duran una ronda; el dinero se conserva.
2. **Caza de sigilos.** Hay 5: uno en cada santuario y uno en el Corazón. Necesitas **3**. Con 5 en juego solo puede tenerlos un jugador: hay que robar.
3. **La puerta despierta.** Cuando alguien reúne 3, se abre 1 de las 4 salidas: la más **lejana** para él. Queda *marcado* y todos ven su haz de luz por encima de los muros.
4. **Extracción (10 s)** dentro de la sala. Un rival dentro la bloquea; recibir daño resta progreso. Si mueres, sueltas todos los sigilos.
5. Escapar gana la ronda. Primero a 3 rondas gana la partida.

## Por qué funciona
- **Laberinto y FPS se necesitan.** Correr sin pelear no reúne 3 sigilos; pelear sin objetivo no gana rondas.
- **El laberinto respira.** Cada 40 s, con 5 s de aviso, unos muros se hunden y otros se alzan. Memorizar no basta: hay que anticipar.
- **Remontada integrada.** Puerta lejana al líder, dinero extra por perder, y robar todo a quien va ganando.
- **Siempre acaba.** En el minuto 3:30 llega el Colapso: cada 40 s se exige un sigilo menos.
- **Justo por construcción.** Simetría de 90°: los cuatro tienen el mismo laberinto, girado.

## Base común y parte variable
Fijo: Corazón (centro), bóvedas (esquinas), santuarios, puertas (centro de cada lado), galerías rectas Corazón–puerta.
Cambia cada ronda: pasillos, entradas a las salas, muros móviles, viales, y qué puerta se abre.

## Personajes
Una habilidad (Q) y una definitiva (X). Las armas son iguales para todos, así el equilibrio solo depende de las habilidades.
Cada Q domina una dimensión y tiene contrajuego.

| | Domina | Q | X | Contrajuego |
|---|---|---|---|---|
| Vesper | Posición | Atraviesa un muro | 5 s sin muros | Suena fuerte; sin disparar en la X |
| Brann | Espacio | Corta el pasillo | Mueve el laberinto ya | Su muro se rompe |
| Iria | Información | Eco a 28 m | Lo ve todo 9 s | No da daño ni movilidad |
| Kite | Velocidad | Embestida de 8 m | +30 % velocidad | Predecible en línea recta |
| Mora | Terreno | Cepo | Nube tóxica | El cepo se ve de cerca y se rompe |
| Nox | Engaño | Señuelo e invisibilidad breve | Eclipse | El señuelo no dispara |

## Dirección de arte
Un estadio mítico: el laberinto de Dédalo convertido en deporte televisado.
- **Piedra basalto casi negra y cálida, hueso y oro viejo.** El color saturado se reserva a lo que importa: cuadrantes, sigilos, habilidades.
- Cada cuadrante tiene su color (Marea `#35d0ba`, Ámbar `#ffb03b`, Brasa `#ff5470`, Musgo `#9be15d`) en braseros, vetas y suelo: **sirve para orientarse**.
- Cielo abierto nocturno con una luna enorme anillada. Sigilos y puerta lanzan columnas de luz visibles por encima de los muros.
- Personajes estilizados, siluetas inconfundibles. Nada de neón morado genérico.
- Legibilidad antes que espectáculo: un rival siempre se distingue del fondo.

## Equilibrio medido
1.254 rondas simuladas entre bots de nivel medio, 4 jugadores (lo justo es 25 %): Kite 26,5 · Nox 25,8 · Brann 25,4 · Mora 24,5 · Vesper 24,1 · Iria 23,6 (margen ±3). Quien queda marcado primero pierde el 71 % de las rondas: hay remontada de sobra.
Los bots no miden el engaño (Nox) ni la información compartida (Iria): son los primeros a vigilar con personas. En equipos Nox salió algo fuerte (56 %) y las rondas, cortas.
Repetir: `npm run sim -- --rounds 1500 --skill 1`; probar números sin tocar nada: `--set RULES.extractTime=12`.
