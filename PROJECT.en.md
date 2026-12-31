---
titulo: "Party Games"
descripcion_corta: "Mobile-first real-time party game platform played directly from your phone browser with no accounts or sign-ups, powered by 4-letter room codes."
---

## Description

**Party Games** is a mobile-first web platform built for playing in person at parties and gatherings using only each player's phone browser—no accounts, downloads, or sign-ups required. One player creates a room, shares a 4-letter code, and everyone joins immediately to play together in real time.

The platform currently ships with four complete party games with built-in rules and scoring:

- **Impostor:** players submit words or concepts, the server assigns a secret word to innocents (always excluding entries submitted by the impostor), and the group gives spoken clues in turns until voting opens, complete with automatic tie-break revotes and a final guess attempt for a caught impostor.
- **El número:** each player receives a secret number assigned by another participant that everyone else can see except them. Includes configurable themes with range and step (Age, 1–10 score, Colones price, or Custom), a suggested questions pool, unused-round bonuses, spectator mode for late joiners, and an optional *Last Chance* rule.
- **La Onda:** a 0–100 spectrum guessing game featuring 40+ Spanish spectrums. The clue giver sees the hidden target, gets a 45 s clue timer with a one-time spectrum swap, and the rest of the group locks their slider positions before an animated reveal with proximity scoring zones.
- **21 Mentiroso:** a bluffing take on blackjack. Each player holds one hidden card only they can see and either draws or stands; if they go over 21, nobody else is told. The table then votes secretly on whether each doubtful hand went over, with points for getting close to 21, fooling the table, or voting correctly.

Scores belong to the room and carry over across games, with a host-only option in the lobby to reset them at any time.

## Challenge

In-person mobile party games come with strict UX and real-time reliability constraints:

- **Zero-friction onboarding:** at a party, nobody wants to sign up or install an app; joining must take seconds on both Android (Chrome) and iPhone (Safari).
- **Strict per-player secrecy:** secret roles, hidden words, assigned numbers, and spectrum targets must never leak through the shared synchronized room state.
- **Unstable mobile sessions and compact screens:** players lock their phones, switch apps, or refresh mid-turn; at the same time, larger groups (8+ players) require keeping primary actions visible without clutter on 360 px viewports.
- **Seamless deploys for cached mobile tabs:** when a new version ships to production, previously open mobile tabs can fall out of sync with the running server.

## Solution

We built a TypeScript monorepo combining an **authoritative Colyseus server** and a **mobile-first React + Vite SPA**, packaged to serve both WebSockets and static assets from a single production origin:

- **Modular game architecture (`GameModule`):** a single `PartyRoom` manages the core state machine (`lobby → config → round/vote → results`) and delegates game logic to decoupled modules built on shared mechanics (`TurnRotation`, `QuorumTracker`, `VoteSession`, `TurnTimer`, scoring/ranking, and entry parsing).
- **Server-enforced secret isolation:** synchronized `@colyseus/schema` state carries only public information, while every per-player secret (role, word, visible numbers, or hidden target) is delivered exclusively over private messages (`private_state`).
- **Graceful reconnection and session recovery:** a session token in `localStorage` automatically restores a player's seat, role, and score within a 60 s grace period (alongside 15 s active-turn grace windows and automatic host handover).
- **Consistent mobile-first UI:** all games share an `AppShell` with unified design tokens, `TurnSpotlight`, collapsible player lists for large groups, `MatchResults`, and `Scoreboard`.
- **Automatic stale-bundle reload:** each production build embeds a `buildId` exposed via `GET /api/build`; before creating, joining, or reconnecting in production, the client checks for version skew and reloads itself automatically with a `sessionStorage` loop guard.
- **Containerized deployment and automated QA:** multi-stage Docker build (`node:26-slim`, non-root user, `/api/health` healthcheck) deployed on Dokploy behind Cloudflare Tunnel, backed by server unit tests (Vitest), client unit tests, and automated mobile layout and E2E verification across both **Chromium (Android)** and **WebKit (iPhone)** via Playwright.

## Result

- **Live in production:** running and verified at [pg.astro-solutions.net](https://pg.astro-solutions.net) with stable WebSocket connections through Cloudflare from a single container.
- **Four playable end-to-end games** (Impostor, El número, La Onda, and 21 Mentiroso) built on an extensible platform core ready to host additional party games while reusing rooms, reconnection, scoring, and UI components.
- **Multi-engine automated quality checks:** continuous verification of game rules, reconnection, cross-game score persistence, stale-bundle recovery, and mobile layout integrity on Android (`360×640`) and iPhone (`375×629`) viewports.
