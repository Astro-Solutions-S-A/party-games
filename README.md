# Party Games

Plataforma web *mobile-first* de juegos en grupo para jugar desde el celular sin cuentas ni registros: un jugador crea una sala, comparte el código de 4 letras y todos juegan en tiempo real con estado autoritativo en el servidor.

## Estructura del monorepo

```text
party-games/
├── server/   # Servidor Node.js + TypeScript + Colyseus (estado autoritativo y estáticos en producción)
├── client/   # SPA React + Vite + TypeScript + @colyseus/sdk (interfaz mobile-first en español)
└── README.md
```

- **`server/`**: expone la sala Colyseus `"party"` (puerto por defecto `2567`), gestiona los códigos únicos de 4 letras, la reconexión con periodo de gracia de 60 s, el traspaso de anfitrión y la lógica autoritativa de cada juego (actualmente **Impostor**; **El número** y **La Onda** aparecen como *Próximamente*). En producción también sirve los archivos estáticos compilados de `client/dist` desde el mismo origen y puerto.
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

## Pruebas y verificación

Desde la raíz del repositorio:

```bash
cd server && npm test && npm run build && cd ../client && npm run lint && npm run build
```

Las pruebas unitarias del servidor (`vitest`) cubren:
- Unicidad de códigos de sala de 4 letras.
- Selección del secreto excluyendo las entradas enviadas por el impostor.
- Garantía de que el secreto nunca se envía al cliente del impostor.
- Manejo de empates en votación (segunda votación solo entre empatados; segundo empate no expulsa a nadie).
- Regla de mayoría de jugadores conectados para abrir votación.
- Reconexión conservando asiento y puntaje dentro del periodo de gracia y liberación al expirar.

### Verificación automática de layout móvil (Chromium + WebKit)

La primera vez, instala los navegadores administrados por Playwright (`chromium` y `webkit`):

```bash
cd client && npm run check:layout:install
# equivalente a: cd client && npx playwright install chromium webkit
```

Después de compilar cliente y servidor (`cd client && npm run build && cd ../server && npm run build`), ejecuta el recorrido automatizado de 3 jugadores:

```bash
cd client && npm run check:layout
```

El script ejecuta el flujo completo dos veces —en **Chromium** con perfil Android (`Pixel 7`, `360×640`) y en **WebKit** con perfil iPhone (`iPhone 13 Mini`, `375×629`)— validando en cada pantalla (`home`, `lobby`, `config`, `submission`, `turns`, confirmación de salida en header, `voting`, `revote`, `impostor-guess` y `results`) la consistencia de `--page-gutter`, ausencia de desbordamiento horizontal, transiciones asentadas y ajuste del encabezado. Guarda las capturas PNG en `layout-artifacts/chromium/` y `layout-artifacts/webkit/` (ignorado por Git).

Opcionalmente puedes apuntar a un servidor ya levantado con `LAYOUT_CHECK_URL=http://localhost:2567` o filtrar motores con `LAYOUT_CHECK_ENGINES=chromium` (por defecto ejecuta `chromium,webkit`).

> **Nota para distribuciones Linux no basadas en Ubuntu (p. ej. Arch Linux):** si faltan las librerías de sistema de Ubuntu requeridas por Playwright WebKit (`libicu74` / `libxml2.so.2`), puedes ejecutar la verificación dentro de un contenedor Docker usando la imagen oficial `mcr.microsoft.com/playwright`.

## Verificación manual: partida completa de Impostor con 3 pestañas

Con el servidor y el cliente corriendo (en desarrollo `http://localhost:5173`, o en producción `http://localhost:2567`), abre **3 pestañas o ventanas** del navegador (puedes usar modo responsivo a `360px` de ancho en DevTools):

1. **Crear y unirse a la sala**
   - **Pestaña 1 (Anfitrión):** en *Crear sala*, ingresa un nombre (ej. `Ana`) y pulsa **Crear sala**. Anota el código de 4 letras que aparece en el lobby.
   - *(Opcional — validación de errores):* en la Pestaña 2 prueba unirte con un código inexistente (debe mostrar error en español) y luego con el código real usando el nombre `Ana` (debe rechazar nombre duplicado).
   - **Pestaña 2 y Pestaña 3:** en *Unirse a sala*, ingresa `Bruno` y `Carla` junto con el código de 4 letras.
   - Verifica que en la Pestaña 1 aparecen los 3 jugadores, el catálogo muestra **Impostor** habilitado y **El número** / **La Onda** deshabilitados (*Próximamente*), y el botón **Empezar partida** se habilita al llegar a 3 conectados.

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
   - Al terminar, la pantalla de **Resultados** muestra ganador, quién era el impostor, el secreto, puntos otorgados en la ronda y el marcador acumulado. El anfitrión puede iniciar **Nueva ronda**, abrir **Configuración** o **Volver a la sala**.

5. **Reconexión (dentro de 60 s)**
   - En cualquier fase activa (por ejemplo, en turnos o votación), recarga (`F5`) una de las pestañas.
   - Verifica que se reconecta automáticamente usando el token guardado en `localStorage`, mantiene su nombre, puntaje, rol y aterriza en la pantalla actual de la partida.
