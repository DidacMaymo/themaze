# De jugar con amigos a público de verdad

La arquitectura ya está pensada para esto: `src/core/match.js` no sabe nada de navegadores ni de red, así que **el mismo archivo puede ejecutarse en un servidor**. Lo que hay que cambiar es quién lo ejecuta y cuánto se fía de los clientes.

## Fase 0 · Ahora: amigos en GitHub Pages (0 €)
P2P, el que crea la sala es el host. Límites conocidos:
- Sin TURN, algunas redes (4G, universidades, NAT estricto) no conectan.
- Si el host se va, la partida acaba. El host juega con algo menos de latencia.
- El cliente decide su movimiento y a quién acierta: hacer trampas es fácil. Entre amigos da igual.

## Fase 1 · Beta con conocidos de conocidos (1–2 semanas)
1. **TURN** para que conecte todo el mundo. Cloudflare: 1.000 GB/mes gratis, después 0,05 $/GB. Las credenciales caducan, así que hace falta una función mínima (Worker) que las emita; nunca una clave fija en el código.
2. **Página en itch.io**: subir el ZIP de `npm run build`. Las rutas ya son relativas. Es donde se consigue opinión sin compromiso.
3. **Métricas mínimas y anónimas**: partidas empezadas y terminadas, personaje ganador, duración. El equilibrio con humanos solo se puede medir así.
4. Migración de host, o al menos aviso y revancha rápida.

**Pasar de fase cuando** ≥ 60 % de las partidas empezadas se terminen y la gente pida otra ronda.

## Fase 2 · Randoms: servidor autoritativo (3–6 semanas)
Con desconocidos, el P2P deja de valer: trampas, IP visibles entre jugadores y hosts que se van.
1. **Una sala = un servidor.** Opción recomendada: Cloudflare Durable Objects (se paga por uso, cerca del jugador). Estimación propia con 4 jugadores a 20 mensajes/s y 10 min: ~2.400 peticiones facturadas y ~75 GB-s por partida. El plan gratuito publicado (100.000 peticiones y 13.000 GB-s al día) daría para **unas 40 partidas diarias**; hay que medir la CPU real antes de decidir. Alternativa: Node en un VPS propio, más barato y predecible si hay una sola región.
2. **Validar de verdad**: velocidad, colisiones, línea de visión y cadencia en el servidor; mandar a cada cliente solo los rivales que puede conocer (contra los *wallhacks*). Compensación de lag para los disparos.
3. **Emparejamiento**: cola única al principio, con bots de relleno a los 20 s. Un juego nuevo no tiene gente para varias colas.
4. **Cuentas opcionales**: jugar sin registro siempre; entrar con Google/Discord solo para guardar progreso. Aquí entra la base de datos (D1 o Postgres): jugadores, partidas, estadísticas.
5. **Seguridad básica**: filtro de nombres, denuncias, límites de peticiones, política de privacidad (RGPD) y edad mínima.

## Fase 3 · Plataformas
| Plataforma | Coste | Qué pide |
|---|---|---|
| itch.io | 0 € | ZIP. Ya se puede |
| CrazyGames | 0 €, reparto de ingresos | Descarga inicial ≤ 50 MB, ≤ 1.500 archivos, SDK para el lanzamiento completo, contenido PEGI 12 |
| Descargable (Windows/Mac) | 0 € (firma aparte) | Tauri o Electron sobre el mismo `dist/`. Electron es más predecible con WebGL |
| Steam | 100 $ por juego, recuperables a partir de 1.000 $ de ingresos | Revisión de ficha y build; página «próximamente» con antelación. Integrar Steamworks para invitar amigos |

Orden propuesto: **itch.io → servidor propio → CrazyGames → Steam**. Los portales traen gente; Steam exige que ya haya comunidad.

## Fase 4 · Que se queden
Clasificatoria por temporadas, repeticiones (la semilla y los eventos bastan), 2 personajes nuevos por temporada, rotación de reglas («Laberinto a oscuras», «Muros cada 15 s»), solo cosméticos de pago: nunca ventaja.

## Riesgos, en orden
1. **Falta de jugadores a la vez.** Mitigación: bots decentes, salas privadas excelentes, horas «punta» anunciadas.
2. **Equilibrio con humanos.** Los bots no miden bien engaño ni información (Nox, Iria).
3. **Rendimiento en portátiles sin gráfica.** Calidad «Baja» y detección automática.
4. **El nombre.** «The Maze» es muy genérico y difícil de buscar o registrar; conviene un nombre propio antes de la Fase 3.

Fuentes (consultadas en diciembre de 2026): [Cloudflare TURN](https://www.cloudflare.com/products/turn-sfu/) · [Durable Objects](https://www.cloudflare.com/product/durable-objects/) y [proporción 20:1](https://developers.cloudflare.com/durable-objects/release-notes/) · [CrazyGames](https://docs.crazygames.com/requirements/technical/) · [Steam Direct](https://partner.steamgames.com/doc/gettingstarted/appfee). Revisar precios antes de comprometerse.
