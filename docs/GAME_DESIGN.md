# THE MAZE · Diseño

**En una frase:** cuatro competidores, un laberinto que se mueve y una sola salida. No gana quien más mata: gana quien escapa.

Tres juegos con los mismos personajes, armas y movimiento: **Sigilos** (el original, descrito aquí), **Super Maze** y **La Vigilia** (más abajo).

## Movimiento
Rápido y encadenable, al estilo Apex: la velocidad se gana y se conserva.
- **Correr** es lo normal: 8,4 m/s sin pulsar nada (Mayús para andar). Disparar frena.
- **Salto de conejo** (C + Espacio): cada salto encadenado suma velocidad, hasta 15 m/s. Exige pasillo y puntería: un choque lo corta.
- **Deslizarse** (C a la carrera): impulso y perfil bajo. Se puede disparar. El impulso no se repite hasta pasados 1,8 s.
- **Saltar desde el deslizamiento** conserva la inercia, y en el aire se puede girar.
- **Rebotar en los muros** (Espacio en el aire junto a uno): hasta 4 seguidos, casi hasta el borde del muro. Nunca se pasa ni se ve por encima.
- **Agacharse** (C parado o despacio): silencioso y con menos blanco.

## El bucle (Sigilos)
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

## Super Maze
Un laberinto de 29×29 (el clásico es de 17×17), sin simetría y a oscuras en el mapa. No hay sigilos: **solo una salida, y gana el primero que la toca.**
- **El Claro.** Todos salen del centro y ahí se reaparece al morir (4 s). Es zona segura de criaturas y tiene tienda.
- **Muros vivos.** Cada 45 s el laberinto cambia, siempre dejando camino.
- **Oleadas.** La primera a los 6 s y luego cada 30 (o antes, si se limpia). Cada una es mayor, endurece a todos y **estrena un villano**, en orden distinto cada ronda. Cada tres, un **Minotauro cazador** sale a por los jugadores.
- **Villanos**, cada uno con su aviso y su forma de vencerlo:

| | Ataque | Cómo se le vence |
|---|---|---|
| Duende | En manada | Solo es débil |
| Cerbero | Se agacha y salta | Apartarse de lado |
| Ánfora maldita | Corre y explota | Romperla junto a otros: también hiere a monstruos y rivales |
| Espectro | Atraviesa los muros | Dispararle cuando asoma |
| Gorgona | Petrifica a quien la mira | Apartar la vista cuando brilla |
| Cíclope | Rayo recto que atraviesa el pasillo | Agacharse o deslizarse |
| Minotauro | Embestida | Que choque contra un muro |

- **Guaridas**, un minotauro dormido en cada una. Escarban antes de embestir: apártate y chocarán contra el muro, aturdidos y más vulnerables. Matar uno cura del todo, paga 800 y enseña **20 s de hilo hasta la salida**.
- **Pinchos y sierras**, con ritmo fijo; los pinchos avisan antes de salir. Hieren a cualquier jugador.
- **Siempre acaba.** A los 5 minutos la salida se revela a todos con su haz de luz.

La tensión: explorar en silencio, pelear por la ventaja del hilo o cazar a quien lo tiene.

## Base común y parte variable
Fijo: Corazón (centro), bóvedas (esquinas), santuarios, puertas (centro de cada lado), galerías rectas Corazón–puerta.
Cambia cada ronda: pasillos, entradas a las salas, muros móviles, viales, y qué puerta se abre.

## La Vigilia
Cooperativo de 1 a 4: supervivencia por oleadas. No hay salida ni victoria, solo hasta dónde llegáis. Toma la estructura clásica del género; mapa, criaturas, nombres, arte y sonido son propios.
- **Los Perdidos.** Quienes no encontraron la salida, tras una máscara de bronce. Entran por grietas del muro o salen del suelo; cada oleada son más, más duros y más rápidos. Desde la 3 se suman los villanos del Super Maze, y cada 5 baja un **Minotauro**.
- **Grietas.** Cinco tablas cada una: ellos las arrancan, tú las repones con F y cobras (con tope por oleada).
- **Óbolos.** Por impacto y por baja; la máscara y el cuerpo a cuerpo pagan más. Se gastan en sellos (abren salas), armas de los muros, munición, la **urna** (arma al azar; se muda al agotarse) y ofrendas.
- **La Llama.** Prenderla en el Oráculo despierta los altares y la forja.
- **Ofrendas.** Piel de león (menos daño), Sandalias aladas (velocidad), Manos de bronce (recarga), Semilla de granada (te levanta sola una vez) y Égida (armadura en cada oleada). Se pierden al caer.
- **Forja de Hefesto.** Mejora mucho el arma. **Keraunos**, el rayo que salta entre enemigos, solo sale de la urna.
- **Dones.** Algunas bajas sueltan uno: matar de un golpe, óbolos dobles, munición, todas las grietas selladas o limpiar la oleada.
- **Caer.** Quien cae se arrastra con la pistola 32 s; un aliado lo levanta manteniendo F. Quien muere vuelve en la oleada siguiente. Si caen todos, se acaba.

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
Bots de nivel medio, 4 jugadores (lo justo es 25 %), con el movimiento nuevo.
- **Sigilos**, 716 rondas (margen ±4): Kite 28,1 · Brann 27,5 · Nox 25,9 · Iria 25,2 · Mora 22,3 · Vesper 20,7. Mediana 80 s. Quien queda marcado primero pierde el 70 % de las rondas: hay remontada de sobra.
- **Super Maze con oleadas**, solo 114 rondas (margen ±7 a ±14): Iria 30,4 · Mora 28,8 · Kite 23,7 · Vesper 22,9 · Brann 22,2 · Nox 20,3. Mediana 83 s, 9,6 muertes por ronda (4,3 antes de las oleadas), 100 % acaba en escape. Los bots no esquivan ni a la Gorgona ni al Cíclope: con personas será más fácil. Si Iria sigue arriba, bajar `MAZE.iriaThread`.

- **La Vigilia**, pocas partidas (orientativo): en solitario la mediana es la oleada 7; cuatro bots medios llegan a la 13-14. `npm run sim:vigil -- 8 4 1`.

Los bots no miden el engaño (Nox) ni la información compartida (Iria): son los primeros a vigilar con personas. Antes del movimiento nuevo, en equipos Nox salió algo fuerte (56 %) y las rondas, cortas; está sin volver a medir.
Repetir: `npm run sim -- --rounds 1500 --skill 1`; probar números sin tocar nada: `--set RULES.extractTime=12`.
