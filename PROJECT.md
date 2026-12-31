---
publicar: true
titulo: "Party Games"
descripcion_corta: "Plataforma web mobile-first de juegos en grupo en tiempo real para jugar desde el celular sin cuentas ni registros, mediante salas con código de 4 letras."
categoria: "FullStack"
estado: "En desarrollo"
tecnologias:
  - "React"
  - "TypeScript"
  - "Node.js"
  - "Colyseus"
  - "WebSockets"
  - "Vite"
  - "Docker"
  - "Playwright"
cliente: "Astro Solutions"
fecha_inicio: "2026-12-05"
url_demo: "https://pg.astro-solutions.net"
url_repositorio: "https://github.com/Astro-Solutions-S-A/party-games"
imagenes:
  - src: "docs/images/00-principal.png"
    alt: "Pantalla principal de Party Games con el formulario para crear sala y la explicación de cómo funciona"
  - src: "docs/images/01-inicio.png"
    alt: "Pantalla de inicio de Party Games para crear o unirse a una sala desde el celular"
  - src: "docs/images/02-sala.png"
    alt: "Sala de espera con código de 4 letras, lista de jugadores y catálogo de juegos"
  - src: "docs/images/03-impostor.png"
    alt: "Partida de Impostor mostrando el rol secreto y el turno activo del jugador"
  - src: "docs/images/04-el-numero.png"
    alt: "Turno activo en El número con tema, rango, cronómetro y preguntas sugeridas"
  - src: "docs/images/05-la-onda.png"
    alt: "Revelación de espectro en La Onda con marcas de cada jugador y puntajes por cercanía"
  - src: "docs/images/06-resultados.png"
    alt: "Pantalla de resultados con marcador acumulado de la sala y controles del anfitrión"
  - src: "docs/images/07-21-mentiroso.png"
    alt: "Votación en 21 Mentiroso para decidir si un jugador se pasó de 21, con su carta oculta y la mano propia"
---

## Descripción

**Party Games** es una plataforma web *mobile-first* diseñada para jugar en persona durante reuniones y fiestas usando únicamente el navegador del celular, sin cuentas, descargas ni registros previos. Una persona crea una sala, comparte un código de 4 letras y el resto del grupo se une al instante para jugar en tiempo real.

La plataforma incluye actualmente cuatro juegos completos con reglas y puntuación integradas:

- **Impostor:** los jugadores envían palabras o conceptos, el servidor asigna un secreto a los inocentes (excluyendo siempre las entradas del impostor) y el grupo da pistas en voz alta por turnos hasta abrir votación, con desempate automático e intento final del impostor descubierto.
- **El número:** cada jugador recibe un número secreto asignado por otro participante que todos ven menos él. Incluye temas configurables con rango y paso (Edad, Nota del 1 al 10, Precio en colones o Personalizado), pozo de preguntas sugeridas, bonificación por rondas sin usar, espectadores para ingresos tardíos y la regla opcional de *Última oportunidad*.
- **La Onda:** juego de espectro (0–100) con más de 40 espectros en español. Quien da la pista conoce el objetivo secreto, cuenta con 45 s y un cambio único de espectro, y el resto fija su posición en el deslizador antes de la revelación visual con zonas de puntuación por cercanía.
- **21 Mentiroso:** variante del 21 con faroles. Cada jugador tiene una carta oculta que solo él ve y pide cartas o se planta; si se pasa de 21, nadie más se entera. Luego la mesa vota en secreto si cada mano dudosa se pasó, y se ganan puntos por acercarse a 21, engañar a la mesa o acertar el voto.

Los puntajes pertenecen a la sala y se acumulan al cambiar entre juegos, con opción para que el anfitrión los reinicie desde la sala de espera.

## Desafío

Los juegos presenciales desde el celular presentan restricciones muy concretas de experiencia y confiabilidad en tiempo real:

- **Cero fricción al entrar:** en una fiesta nadie quiere crear cuentas ni instalar apps; unirse debe tomar segundos desde Android (Chrome) o iPhone (Safari).
- **Privacidad estricta de secretos:** roles, palabras secretas, números ocultos y objetivos de espectro no pueden filtrarse en el estado sincronizado que reciben todos los clientes.
- **Redes móviles inestables y pantallas pequeñas:** los jugadores bloquean el teléfono, cambian de app o recargan la página a mitad de un turno; además, con grupos grandes (hasta 8+ personas), la interfaz en pantallas de 360 px debe mantener visibles las acciones principales sin saturarse.
- **Despliegues sin romper sesiones abiertas:** cuando se actualiza la aplicación en producción, las pestañas móviles con versiones en caché pueden quedar desincronizadas respecto al servidor.

## Solución

Se construyó un monorepo TypeScript dividido en un **servidor autoritativo con Colyseus** y una **SPA móvil con React y Vite**, empaquetados para servirse desde un único origen en producción:

- **Arquitectura modular de juegos (`GameModule`):** una sala única (`PartyRoom`) gestiona el ciclo de vida (`lobby → config → round/vote → results`) y delega cada juego en módulos desacoplados que reutilizan mecánicas compartidas (`TurnRotation`, `QuorumTracker`, `VoteSession`, `TurnTimer`, cálculo de puntajes y parser de entradas).
- **Seguridad de información por jugador:** el estado sincronizado por `@colyseus/schema` contiene únicamente datos públicos; cualquier secreto individual (rol, palabra, números visibles u objetivo) se envía exclusivamente mediante mensajes privados (`private_state`).
- **Reconexión y tolerancia a desconexiones:** un token de sesión en `localStorage` permite recuperar automáticamente el asiento, rol y puntaje dentro de un periodo de gracia de 60 s (con ventanas de 15 s para turnos activos y traspaso automático de anfitrión).
- **Interfaz *mobile-first* consistente:** todos los juegos comparten un `AppShell` con tokens de diseño, `TurnSpotlight`, listas de jugadores colapsables para grupos grandes, `MatchResults` y `Scoreboard`.
- **Recarga automática ante versión desactualizada:** cada compilación incrusta un `buildId` expuesto en `GET /api/build`; al crear, unirse o reconectar en producción, el cliente verifica la versión y se recarga automáticamente (con protección contra bucles en `sessionStorage`).
- **Despliegue y verificación automatizada:** imagen Docker multi-etapa (`node:26-slim`, usuario no root, healthcheck en `/api/health`) desplegada en Dokploy detrás de Cloudflare Tunnel, respaldada por pruebas unitarias en servidor (Vitest) y cliente, más suites automatizadas de layout móvil y E2E en **Chromium (Android)** y **WebKit (iPhone)** con Playwright.

## Resultado

- **En producción:** aplicación activa y verificada en [pg.astro-solutions.net](https://pg.astro-solutions.net) con conexión WebSocket estable a través de Cloudflare y despliegue en un solo contenedor.
- **Cuatro juegos jugables de principio a fin** (Impostor, El número, La Onda y 21 Mentiroso) sobre una misma base extensible que permite incorporar nuevos juegos reutilizando sala, reconexión, puntajes y componentes visuales.
- **Cobertura automatizada multi-motor:** validación continua de reglas de juego, reconexión, persistencia de puntajes entre juegos, detección de bundles desactualizados y verificación visual de layout móvil en perfiles Android (`360×640`) e iPhone (`375×629`).
