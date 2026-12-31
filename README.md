# Party Games

Plataforma web *mobile-first* de juegos en grupo para jugar desde el celular sin cuentas ni registros: un jugador crea una sala, comparte el código de 4 letras y todos juegan en tiempo real con estado autoritativo en el servidor.

## Estructura del monorepo

```text
party-games/
├── server/   # Servidor Node.js + TypeScript + Colyseus (estado autoritativo y estáticos en producción)
├── client/   # SPA React + Vite + TypeScript + @colyseus/sdk (interfaz mobile-first en español)
└── README.md
```

- **`server/`**: expone la sala Colyseus `"party"` (puerto por defecto `2567`), gestiona los códigos únicos de 4 letras, la reconexión con periodo de gracia de 60 s, el traspaso de anfitrión y la lógica autoritativa de los 4 juegos disponibles (**Impostor**, **El número**, **La Onda** y **21 Mentiroso**). En producción también sirve los archivos estáticos compilados de `client/dist` desde el mismo origen y puerto.
- **`client/`**: interfaz móvil (360 px+) en español con persistencia de token de reconexión en `localStorage`.

## Requisitos

- Node.js 20+ y npm.
- Instalar dependencias la primera vez en cada paquete:
  ```bash
  cd server && npm install
  cd ../client && npm install
  ```

## Navegadores soportados

El soporte oficial cubre únicamente navegadores basados en **Chromium** (Chrome en Android y escritorio) y **Safari** (iOS y macOS). **Firefox no está soportado**.

- El bundle de producción de Vite (`client/vite.config.ts`) apunta explícitamente a `["chrome111", "safari16"]`.
- La verificación automatizada de layout móvil se ejecuta en **Chromium** (emulación Android) y **WebKit** (emulación iPhone) administrados por Playwright.

## Ejecutar en desarrollo

Abre dos terminales desde la raíz del repositorio (un comando por paquete):

1. **Servidor** (escucha en `http://localhost:2567`):
   ```bash
   cd server && npm run dev
   ```

2. **Cliente** (escucha en `http://localhost:5173` y se conecta automáticamente al servidor en el puerto `2567` del mismo host):
   ```bash
   cd client && npm run dev
   ```

> Opcionalmente puedes definir `VITE_SERVER_URL` en `client/` si necesitas apuntar a otra URL de servidor en desarrollo.

## Compilar y ejecutar en producción

En producción, el servidor sirve tanto WebSockets/matchmaking de Colyseus como el frontend compilado (`client/dist`) desde un único origen y puerto (ideal detrás de Cloudflare Tunnel o un reverse proxy).

1. **Compilar cliente y servidor**:
   ```bash
   cd client && npm run build && cd ../server && npm run build
   ```

2. **Iniciar el servidor de producción**:
   ```bash
   cd server && PORT=2567 npm start
   ```

Abre `http://localhost:2567` en el navegador (o en los celulares dentro de la misma red).

### Recarga automática ante versión desactualizada (`GET /api/build`)

Cada build de producción del cliente genera `client/dist/build-id.json` e incrusta ese mismo identificador (`__BUILD_ID__`) en el bundle. El servidor expone `GET /api/build` (con `Cache-Control: no-store`) leyendo `client/dist/build-id.json`.

- **Cuándo se dispara**: en producción, al **crear sala**, **unirse a una sala** o **reconectar** una sesión guardada, el cliente compara su `__BUILD_ID__` contra `/api/build`. Si difieren, recarga la página automáticamente para descargar la versión nueva.
- **Protección contra bucles**: antes de recargar guarda el `buildId` destino en `sessionStorage` bajo la clave `party_games_build_reload_v1`; si ya recargó para esa versión exacta (o si `sessionStorage` no está disponible), no vuelve a recargar. Al coincidir las versiones limpia la marca.
- **Desarrollo y pestañas antiguas**: el chequeo está desactivado en desarrollo (`import.meta.env.DEV`). Las pestañas abiertas antes de introducir esta verificación (previas a T-006) requieren una recarga manual única para recibirla.

## Despliegue en Dokploy

La app se empaqueta con un `Dockerfile` multi-etapa (build del cliente, build del servidor y runtime `node:26-slim` solo con dependencias de producción, usuario no root) y un `docker-compose.yml` con un único servicio `app` que sirve WebSockets y el cliente estático en el puerto interno `2567`.

1. En Dokploy crea un proyecto de tipo **Compose** desde el repositorio Git.
2. Ruta del compose: `./docker-compose.yml`.
3. En la pestaña **Domains** añade el dominio con servicio `app` y puerto del contenedor `2567` (o el valor de `PORT`). Activa **HTTPS** (Let's Encrypt). Dokploy añade las etiquetas de Traefik y la red `dokploy-network`; por eso el compose no define `ports`, `container_name`, `labels` ni `networks`.
4. El cliente se conecta al mismo origen de la página (`wss` en https, `ws` en http), sin host ni puerto fijos.
5. Healthcheck: `/api/health`. Variables opcionales: `PORT` (por defecto `2567`).

Notas importantes:

- **Cloudflare**: si el dominio pasa por Cloudflare (proxy o Tunnel), debe permitir WebSockets.
- **Una sola réplica**: las salas viven en memoria del servidor, así que no se puede escalar horizontalmente (no cambies el número de réplicas).
- **Aviso**: redesplegar o reiniciar durante una partida termina las salas activas. El servidor se apaga limpiamente con SIGTERM (Colyseus `gracefullyShutdown`).

Prueba local del empaquetado:

```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build
# http://localhost:8080 (cambia el puerto local con LOCAL_PORT)
```

## Pruebas y verificación

Desde la raíz del repositorio:

```bash
cd server && npm test && npm run build && cd ../client && npm test && npm run lint && npm run build
```

Las pruebas unitarias del servidor (`vitest`) cubren:
- Unicidad de códigos de sala de 4 letras.
- Selección del secreto excluyendo las entradas enviadas por el impostor.
- Garantía de que el secreto nunca se envía al cliente del impostor.
- Manejo de empates en votación (segunda votación solo entre empatados; segundo empate no expulsa a nadie).
- Regla de mayoría de jugadores conectados para abrir votación.
- Reconexión conservando asiento y puntaje dentro del periodo de gracia y liberación al expirar.
- **Puntajes de la sala** (`server/test/roomScores.test.ts`): `reset_scores` (solo anfitrión, solo en la sala de espera, incluye asientos en gracia y emite el aviso) y persistencia de los puntajes al cambiar de juego (Impostor → El número → La Onda) dentro de la misma sala.
- **El número** (`server/test/numero*.test.ts`): derangement de asignaciones, validación de configuración y rango, fase de asignación y pozo de preguntas, rotación de turnos y quórum de «Siguiente», puntaje de aciertos/fallos, fin de partida y garantía de que nadie recibe su propio número.
- **La Onda** (`server/test/onda*.test.ts`): catálogo de espectros, privacidad del objetivo y posiciones bloqueadas antes de la revelación, cambio de espectro único, puntuación por cercanía y promedio del dador de pista, revelación de 8 s, gracia de 15 s, espectadores y mejor acierto de la partida.
- **21 Mentiroso** (`server/test/veintiuno*.test.ts`): valor del as (1 u 11), cada fila de puntaje, límites de suma visible (11/12/20/21), empate y cero votos, rechazo del voto propio y de pedir tras plantarse o pasarse, plantarse al agotarse el tiempo, rotación del orden de revelación, reconexión, espectadores, dos mazos con más de 8 participantes y que las cartas ocultas, totales, excesos y votos no lleguen a otros clientes antes de la revelación.

Las pruebas unitarias del cliente (`node --test`) cubren el helper compartido de pluralización en español (`client/src/utils/pluralize.test.ts`), la resolución del endpoint del servidor (`client/src/net/endpoint.test.ts`), la decodificación de snapshots y rutas de juego (`client/src/net/snapshot.test.ts`), y la detección de versión desactualizada (`client/src/net/buildVersion.test.ts`).

### Verificación automática de layout móvil y E2E (Chromium + WebKit)

La primera vez, instala los navegadores administrados por Playwright (`chromium` y `webkit`):

```bash
cd client && npm run check:layout:install
# equivalente a: cd client && npx playwright install chromium webkit
```

Después de compilar cliente y servidor (`cd client && npm run build && cd ../server && npm run build`), ejecuta las verificaciones automatizadas:

```bash
# Recorrido de layout móvil (3 jugadores en Impostor, El número y La Onda + flujos de 8 jugadores, incluido 21 Mentiroso)
cd client && npm run check:layout

# Suites E2E (inicio de partida en los 4 juegos y unión tardía, puntajes persistentes al cambiar de juego, recarga ante build desactualizado y una ronda completa de 21 Mentiroso, más un toque en **Otra** sin conexión que no saca carta en la ronda siguiente)
cd client && npm run check:e2e
```

Para medir cuántos jugadores soporta el servidor hay una prueba de carga local con jugadores simulados que juegan **21 Mentiroso** en salas de 16. Levanta su propio servidor en `127.0.0.1` y sube por escalones hasta que se degrada (ping p95 mayor a 200 ms o más de 1 % de jugadores perdidos):

```bash
cd client && npm run check:load
# escalones y duración propios
cd client && npm run check:load -- --steps 12000,24000 --workers 12 --hold 15
```

El script `check:layout` ejecuta el flujo completo dos veces —en **Chromium** con perfil Android (`Pixel 7`, `360×640`) y en **WebKit** con perfil iPhone (`iPhone 13 Mini`, `375×629`)— validando en cada pantalla de **Impostor**, **El número** y **La Onda** (más el flujo de **8 jugadores** que verifica el spotlight y botones principales visibles sin scroll, `Ver todos` colapsado por defecto y persistente entre turnos, empates en `MatchResults` y el marcador para no-anfitriones durante la configuración; además el lobby con **Reiniciar puntajes**, su diálogo de confirmación y el aviso de reinicio, y la leyenda de puntos de la revelación de La Onda; y el recorrido de **21 Mentiroso** con 8 jugadores: configuración, pedir cartas con **Otra** y **Me planto** visibles con y sin scroll, votación, jugador juzgado, revelación, resultados y espectador; además el doble toque en **Otra** (una sola carta), la mano propia compacta mientras se juzga a otro y que cada mano juzgada abra arriba, incluidas dos revelaciones seguidas) la consistencia de `--page-gutter`, ausencia de desbordamiento horizontal, transiciones asentadas y ajuste del encabezado. Guarda las capturas PNG en `layout-artifacts/chromium/` y `layout-artifacts/webkit/` (ignorado por Git).

Opcionalmente puedes apuntar a un servidor ya levantado con `LAYOUT_CHECK_URL=http://localhost:2567` o filtrar motores con `LAYOUT_CHECK_ENGINES=chromium` (por defecto ejecuta `chromium,webkit`).

### `check:layout:docker` y `check:e2e:docker` (hosts sin librerías de WebKit)

En distribuciones como Arch Linux faltan las librerías de sistema que requiere Playwright WebKit (`libicu74` / `libxml2.so.2`). Con Docker instalado, compila servidor y cliente y ejecuta ambas verificaciones completas (Chromium + WebKit) dentro del contenedor oficial de Playwright:

```bash
cd server && npm run build && cd ../client && npm run build
cd client && npm run check:layout:docker
cd client && npm run check:e2e:docker
```

Ambos scripts usan la imagen `mcr.microsoft.com/playwright:v<versión>-noble`, donde `<versión>` es la versión de Playwright instalada en `client/` (hoy `1.65.2`), montan el repositorio en `/work` y ejecutan los scripts con tu usuario, de modo que las capturas quedan en `layout-artifacts/`. El servidor se inicia dentro del contenedor desde `server/dist`. Respetan `LAYOUT_CHECK_ENGINES` y permiten cambiar la imagen con `LAYOUT_DOCKER_IMAGE`.

## Verificación manual: partida completa de Impostor con 3 pestañas

Con el servidor y el cliente corriendo (en desarrollo `http://localhost:5173`, o en producción `http://localhost:2567`), abre **3 pestañas o ventanas** del navegador (puedes usar modo responsivo a `360px` de ancho en DevTools):

1. **Crear y unirse a la sala**
   - **Pestaña 1 (Anfitrión):** en *Crear sala*, ingresa un nombre (ej. `Ana`) y pulsa **Crear sala**. Anota el código de 4 letras que aparece en el lobby.
   - *(Opcional — validación de errores):* en la Pestaña 2 prueba unirte con un código inexistente (debe mostrar error en español) y luego con el código real usando el nombre `Ana` (debe rechazar nombre duplicado).
   - **Pestaña 2 y Pestaña 3:** en *Unirse a sala*, ingresa `Bruno` y `Carla` junto con el código de 4 letras.
   - Verifica que en la Pestaña 1 aparecen los 3 jugadores, el catálogo muestra **Impostor**, **El número**, **La Onda** y **21 Mentiroso** habilitados, y el botón **Empezar partida** se habilita al llegar a 3 conectados.

2. **Configuración y envío de palabras**
   - En la Pestaña 1 pulsa **Empezar partida**. Ajusta (si quieres) la categoría predeterminada, el modo (*Respaldo* o *Complemento*) o los puntajes y pulsa **Comenzar ronda**.
   - En las 3 pestañas, cada jugador escribe al menos 1 palabra y pulsa **Enviar**. Al enviar el último jugador conectado, la ronda pasa automáticamente a la fase de turnos.

3. **Roles y fase de turnos**
   - Verifica en las 3 pestañas que **dos jugadores ven «Eres INOCENTE» con el mismo secreto** (y nunca es una palabra enviada por el impostor) mientras **uno ve «Eres el IMPOSTOR» sin el secreto**.
   - Comprueba que el jugador en turno está resaltado en todas las pestañas y que solo ese jugador puede pulsar **Siguiente jugador**.
   - Pulsa **Votar** en 2 de las 3 pestañas (mayoría de conectados) para abrir la votación automáticamente.

4. **Votación, desempate e intento final**
   - Cada jugador vota por otro participante (no puede votarse a sí mismo).
   - Si votan empatados, se abre una segunda votación solo entre los empatados; un segundo empate continúa la ronda sin expulsar a nadie.
   - Si expulsan al impostor, se revela que era el impostor y solo en su pestaña aparece el formulario de **última oportunidad** para adivinar el secreto (o rendirse).
   - Al terminar, la pantalla de **Resultados** muestra ganador, quién era el impostor, el secreto, puntos otorgados en la partida y el marcador acumulado. El anfitrión puede iniciar **Nueva partida**, abrir **Configuración** o **Volver a la sala**.

5. **Reconexión (dentro de 60 s)**
   - En cualquier fase activa (por ejemplo, en turnos o votación), recarga (`F5`) una de las pestañas.
   - Verifica que se reconecta automáticamente usando el token guardado en `localStorage`, mantiene su nombre, puntaje, rol y aterriza en la pantalla actual de la partida.

## Cómo jugar «El número»

Juego para 3 o más jugadores en el que cada uno debe adivinar un número que **todos ven menos él**. Las preguntas se responden de viva voz: la app no recoge respuestas.

1. **Configuración (anfitrión).** En la sala, el anfitrión elige **El número** y pulsa **Empezar partida**. Define el tema (*Edad*, *Precio en colones*, *Nota del 1 al 10* o *Personalizado* con nombre libre), el rango y el paso de los números. Cada tema trae rango y paso fijos (*Edad* 1–100 de 1 en 1, *Nota del 1 al 10* de 1 en 1, *Precio en colones* 500–50 000 de 500 en 500); con *Personalizado* el anfitrión define mínimo, máximo y paso (el paso es ≥ 1 y la diferencia máximo − mínimo debe ser divisible entre el paso). La pantalla muestra cuántos valores posibles hay. Los números asignados y los intentos deben estar en el rango y ser múltiplos del paso contados desde el mínimo, los puntos por acertar, los puntos que se restan por fallar, los segundos por turno, el máximo de rondas y la opción **Última oportunidad** (activada por defecto). La configuración muestra la fórmula con los valores actuales (p. ej. «Ronda 1: +18, Ronda 5: +10»). El tema se muestra en todas las pantallas de la partida.
2. **Asignación.** El servidor le asigna a cada jugador *otro* jugador al que le dará un número válido (dentro del rango y del paso). Puedes **corregir** el número que asignaste las veces que quieras hasta que la fase se cierre; vale el último y no afecta el estado de «listo». Además, cada uno puede añadir preguntas opcionales (hasta 10) al pozo de sugerencias. La partida empieza cuando todos los jugadores conectados asignaron su número.
3. **Juego.** Cada jugador ve los números de los demás, nunca el suyo. Los turnos rotan entre quienes aún no adivinaron. El jugador en turno ve el tema, el rango, el cronómetro y hasta 3 preguntas sugeridas al azar, y elige:
   - **Ya pregunté:** terminó de preguntar en voz alta. El turno avanza cuando la mayoría de los demás jugadores conectados confirma **Siguiente**, o al agotarse el tiempo. El cronómetro no se pausa por desconexiones: si el jugador en turno se desconecta, tiene **15 s de gracia** (los demás ven la cuenta regresiva); si vuelve a tiempo continúa su turno con el tiempo restante y, si no, el turno pasa al siguiente y no cuenta como usado. El resultado de cada intento se muestra a todos durante 8 s; el turno del siguiente jugador (y su cronómetro) empieza recién cuando termina ese resultado, y su pantalla lo avisa. En la cabecera, «Partida N» cuenta las partidas de la sala; dentro de El número, «Ronda X/Y» es una pasada completa de turnos.
   - **Adivinar:** escribe un número en lugar de preguntar. Si acierta, suma los puntos base **más 2 por cada ronda sin usar** (máximo de rondas − ronda en que acertó; con 10 puntos y 5 rondas: ronda 1 = +18, ronda 5 = +10) y deja de adivinar (sigue respondiendo a los demás); si falla, se le restan puntos y el turno termina.
4. **Espectadores.** Quien entra a la sala con una partida de El número en curso es **espectador** hasta la próxima partida: ve el tablero (los números de todos los jugadores, turnos y resultados), pero no recibe número, no asigna, no confirma «Siguiente» y no cuenta para el quórum. Aparece un aviso «Espectador».
5. **Fin.** La partida termina cuando todos adivinaron, se alcanza el máximo de rondas o, con **Última oportunidad** activada, cuando queda un único jugador conectado sin adivinar: ese jugador tiene un turno final (se anuncia con un aviso) y, acierte, falle o se acabe el tiempo, la partida termina con el motivo «Última oportunidad». Los desconectados y espectadores no cuentan como pendientes; si el jugador del turno final se desconecta y no vuelve en 15 s, el turno no se consume y espera. Con la opción desactivada continúa hasta el máximo de rondas. Quienes aciertan en la misma ronda con los mismos intentos empatan y comparten posición. La pantalla de resultados muestra el número de cada jugador, quién se lo asignó, sus intentos y el desglose de puntos (base, bonus por rondas sin usar y fallos). El anfitrión puede iniciar otra partida, abrir la configuración o volver a la sala.

## Puntajes de la sala

Los puntajes pertenecen a la sala, no a un juego: se acumulan entre Impostor, El número, La Onda y 21 Mentiroso mientras el grupo siga en la misma sala, y elegir otro juego o volver a la sala de espera nunca los modifica. Quien pierde su asiento (más de 60 s desconectado) y vuelve a entrar empieza de nuevo en 0.

En la sala de espera, el anfitrión puede pulsar **Reiniciar puntajes** (deshabilitado si todos ya tienen 0). Tras confirmar en el diálogo (**Cancelar** / **Reiniciar**), todos los puntajes vuelven a 0 —incluidos los de jugadores desconectados dentro del periodo de gracia— y cada jugador ve el aviso «El anfitrión reinició los puntajes». No está disponible durante una partida.

## Cómo jugar «La Onda»

Juego de espectro al estilo *Wavelength* para 3 o más jugadores: en cada turno, una persona conoce la posición secreta (0–100) entre dos conceptos opuestos y da una pista en voz alta para que el resto acerque su indicador lo más posible.

1. **Configuración (anfitrión).** En la sala, el anfitrión elige **La Onda** y pulsa **Empezar partida**. Define la cantidad de **Rondas** (1–5, por defecto 2; en cada ronda todos dan una pista una vez) y el **Tiempo por turno** (30–300 s, por defecto 90 s). El juego incluye más de 40 espectros en español (por ejemplo, *Frío ↔ Caliente*, *Sobrevalorado ↔ Infravalorado*).
2. **Fase de pista (máx. 45 s).** Quien da la pista ve el espectro y su **objetivo secreto** (0–100) con las zonas de puntuación (puede ocultarlo para proteger su pantalla). Todos los jugadores ven una cuenta regresiva de **45 s** para esta fase. Durante la fase de pista, quien da la pista puede pulsar **Cambiar espectro** una sola vez por turno si el espectro no le convence. La pista se dice siempre **en voz alta** (no hay campo de texto); al terminar, pulsa **Ya di mi pista · Iniciar tiempo**. Si pasan los **45 s** sin pulsar el botón, el temporizador para adivinar empieza automáticamente y ya no es posible cambiar el espectro.
3. **Adivinar y fijar.** Al empezar el cronómetro, el resto de jugadores mueve el deslizador (0–100) libremente en su celular y pulsa **Fijar** cuando esté seguro. Las posiciones elegidas permanecen ocultas hasta la revelación; la pantalla solo muestra cuántos jugadores ya fijaron (`X de Y fijaron`).
4. **Revelación (8 s) y puntuación.** Cuando todos fijan o se acaba el tiempo, se muestran durante **8 s** el objetivo, la marca de cada jugador con su nombre, distancia y puntos:
   - `±3`: **20 puntos**
   - `±8`: **15 puntos**
   - `±15`: **10 puntos**
   - `±25`: **5 puntos**
   - Más de 25 o sin fijar: **0 puntos**
   - Quien dio la pista suma el **promedio redondeado** de los puntos que obtuvo el grupo en ese turno.
5. **Desconexiones y espectadores.** Si quien da la pista se desconecta durante su turno, se abre una ventana de **15 s de gracia** (visible para el resto); si no vuelve a tiempo, el turno pasa al siguiente jugador sin contar como usado. Quien entra con una partida en curso participa como **espectador** (ve el espectro, el progreso y la revelación, sin dar pista ni fijar posición) y se suma como jugador en la siguiente partida.
6. **Resultados.** Al completar todas las rondas, la pantalla de resultados muestra el marcador acumulado con los puntos de la partida y destaca el **Mejor acierto de la partida**. El anfitrión puede iniciar **Nueva partida**, volver a **Configuración** o **Volver a la sala de espera**.

## Cómo jugar «21 Mentiroso»

Juego de cartas y engaño para 3 o más jugadores, solo por puntos (sin apuestas): todos piden cartas a la vez y después la mesa vota quién se pasó de 21. Las defensas y las mentiras se dicen de viva voz.

1. **Configuración (anfitrión).** En la sala, el anfitrión elige **21 Mentiroso** y pulsa **Empezar partida**. Define las **Rondas** (1–5, por defecto 3), el **Tiempo para pedir** (15–60 s, por defecto 30) y el **Tiempo para votar** (10–30 s, por defecto 15), y pulsa **Comenzar partida**. Cada ronda usa un mazo nuevo de 52 cartas (dos con más de 8 jugadores).
2. **Pedir cartas.** Cada jugador recibe una carta **oculta** (solo la ve su dueño) y una visible. Sin turnos, cada quien pulsa **Otra** (una carta más, a la vista de todos) o **Me planto**. Todos ven en vivo las cartas visibles, su suma (ases como 1) y quién sigue **Pidiendo** o está **Plantado**; cada uno ve además su total real (un as vale 1 u 11). Tocar **Otra** varias veces antes de que llegue la carta pide una sola.
3. **Pasarse.** Quien pasa de 21 es el único que lo sabe: ya no puede pedir y debe plantarse disimulando. No hay plantado automático ni con 21 ni al pasarse. La fase termina cuando todos los conectados se plantan o se agota el tiempo (quien no lo hizo queda plantado).
4. **La mesa juzga.** Las manos se resuelven de una en una (empieza un jugador distinto cada ronda), según la suma **visible**:
   - **11 o menos:** no pudo pasarse; no se vota.
   - **12 a 20:** los demás, incluidos quienes se pasaron, votan en secreto **Se pasó** o **No se pasó**. El juzgado no vota. Un empate (o ningún voto) cuenta como «No se pasó».
   - **21 o más:** ya se pasó a la vista; 0 puntos y sin votación.
5. **Revelación (8 s).** Se muestran la carta oculta, el total real, cada voto y los puntos.

   Mientras se juzga o revela la mano de otro, quien aún no ha sido revelado sigue viendo, solo en su pantalla, su carta oculta y su total real para preparar su defensa.
6. **Puntos.**

   | Situación | Puntos |
   | --- | --- |
   | Total real 21 | 20 |
   | Total real 20 | 15 |
   | Total real 19 | 10 |
   | Total real 17 o 18 | 5 |
   | Total real 16 o menos | 0 |
   | No se pasó y la mesa creyó que sí | +5 extra |
   | Se pasó y no lo pillaron | 10 |
   | Se pasó y lo pillaron | −5 |
   | Se pasó a la vista (21 o más visibles) | 0 |
   | Cada voto acertado | +2 |

7. **Espectadores, desconexiones y resultados.** Quien entra con una partida en curso es **espectador** hasta la siguiente. Quien se desconecta conserva su mano y puede volver; las esperas de «todos plantados» y «todos votaron» solo cuentan a los conectados. Al terminar las rondas se muestra la clasificación y los puntos quedan en el marcador de la sala.
