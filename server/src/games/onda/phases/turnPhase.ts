import { DEFAULT_GRACE_MS } from "../../shared/TurnTimer.js";
import type { GameRoomContext } from "../../types.js";
import type { OndaRuntime } from "../OndaRuntime.js";
import { drawSpectrum } from "../spectra.js";
import { refreshEligibleGuesserCount } from "./guessPhase.js";
import { finishMatch } from "./resultsPhase.js";
import { revealTurn } from "./revealPhase.js";

export const CLUE_GIVER_GRACE_MS = DEFAULT_GRACE_MS;

/** Maximum duration (in seconds) of the clue phase before guessing starts automatically (ADR-015). */
export const CLUE_PHASE_SECONDS = 45;

function drawTarget(random: () => number): number {
  return Math.min(100, Math.floor(random() * 101));
}

export function startMatch(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
  minPlayers: number,
): void {
  const connected = ctx.getConnectedPlayers();
  if (connected.length < minPlayers) {
    const hostId = ctx.state.hostSessionId;
    if (hostId) {
      ctx.sendError(
        hostId,
        "MIN_PLAYERS_REQUIRED",
        `Se necesitan al menos ${minPlayers} jugadores conectados para empezar.`,
      );
    }
    return;
  }

  runtime.clear();
  const onda = ctx.state.onda;
  onda.resetRound();
  ctx.state.roundNumber += 1;

  const ids = connected.map((player) => player.sessionId);
  for (const player of connected) {
    onda.playerIds.push(player.sessionId);
    runtime.names.set(player.sessionId, player.name);
    runtime.matchPoints.set(player.sessionId, 0);
  }

  onda.totalRounds = onda.config.rounds;
  onda.currentRound = 1;
  runtime.turnRotation.start(ids, (id) => runtime.isClueGiverEligible(ctx, id), {
    shuffle: true,
    random: ctx.random,
  });

  ctx.setPhase("round");
  beginTurn(ctx, runtime);
}

export function beginTurn(ctx: GameRoomContext, runtime: OndaRuntime): void {
  const onda = ctx.state.onda;
  runtime.turnTimer.clear(onda);
  onda.lastReveal.reset();
  onda.lockedGuesserIds.clear();
  runtime.lockedGuesses.clear();

  const clueGiverId = runtime.turnRotation.getCurrent();
  onda.subPhase = "clue";
  onda.redrawUsed = false;

  if (clueGiverId === "") {
    onda.clueGiverSessionId = "";
    onda.spectrumLeft = "";
    onda.spectrumRight = "";
    onda.eligibleGuesserCount = 0;
    onda.turnSecondsTotal = 0;
    onda.serverTime = Date.now();
    runtime.target = null;
    runtime.syncPrivateStateToAllConnected(ctx);
    return;
  }

  const spectrum = drawSpectrum(runtime.usedSpectrumIds, ctx.random);
  runtime.target = drawTarget(ctx.random);
  onda.clueGiverSessionId = clueGiverId;
  onda.turnNumber = runtime.turnRotation.getTurnNumber();
  onda.spectrumLeft = spectrum.leftLabel;
  onda.spectrumRight = spectrum.rightLabel;
  refreshEligibleGuesserCount(ctx, runtime);

  runtime.turnTimer.startTurn(onda, {
    durationSeconds: CLUE_PHASE_SECONDS,
    onTimeout: () => onClueTimeout(ctx, runtime, clueGiverId),
  });

  if (!ctx.isPlayerConnected(clueGiverId)) {
    startClueGiverGrace(ctx, runtime);
  }
  runtime.syncPrivateStateToAllConnected(ctx);
}

/**
 * Advances to the next clue-giver (or next round / match results).
 * `markPlayed` is false when a clue-giver's turn is skipped on disconnect so it is not counted.
 */
export function advanceTurn(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
  markPlayed: boolean,
): void {
  const onda = ctx.state.onda;
  const current = onda.clueGiverSessionId;
  if (markPlayed && current !== "") {
    runtime.playedInRound.add(current);
  }

  const fresh = (id: string): boolean =>
    runtime.isClueGiverEligible(ctx, id) && !runtime.playedInRound.has(id);

  let next = runtime.turnRotation.advance(fresh);
  if (next === "") {
    const participants = runtime.getPlayerIds(ctx);
    if (participants.length < 2) {
      finishMatch(ctx, runtime, "not_enough_players");
      return;
    }
    if (participants.some((id) => ctx.isPlayerConnected(id))) {
      if (onda.currentRound >= onda.totalRounds) {
        finishMatch(ctx, runtime, "rounds_completed");
        return;
      }
      onda.currentRound += 1;
      runtime.playedInRound.clear();
      next = runtime.turnRotation.advance((id) => runtime.isClueGiverEligible(ctx, id));
    }
  }

  beginTurn(ctx, runtime);
}

export function handleRedrawSpectrum(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
  sessionId: string,
): void {
  const onda = ctx.state.onda;
  if (onda.subPhase !== "clue") {
    ctx.sendError(
      sessionId,
      "INVALID_PHASE",
      "Solo puedes cambiar el espectro antes de iniciar el temporizador.",
    );
    return;
  }
  if (onda.clueGiverSessionId !== sessionId) {
    ctx.sendError(
      sessionId,
      "NOT_CLUE_GIVER",
      "Solo quien da la pista puede cambiar el espectro.",
    );
    return;
  }
  if (onda.redrawUsed) {
    ctx.sendError(
      sessionId,
      "REDRAW_ALREADY_USED",
      "Ya usaste tu cambio de espectro en este turno.",
    );
    return;
  }

  const spectrum = drawSpectrum(runtime.usedSpectrumIds, ctx.random);
  onda.spectrumLeft = spectrum.leftLabel;
  onda.spectrumRight = spectrum.rightLabel;
  onda.redrawUsed = true;
}

export function handleStartGuessing(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
  sessionId: string,
): void {
  const onda = ctx.state.onda;
  if (onda.subPhase !== "clue") {
    ctx.sendError(
      sessionId,
      "INVALID_PHASE",
      "Solo puedes iniciar el tiempo desde la fase de pista.",
    );
    return;
  }
  if (onda.clueGiverSessionId !== sessionId) {
    ctx.sendError(
      sessionId,
      "NOT_CLUE_GIVER",
      "Solo quien da la pista puede iniciar el turno de adivinar.",
    );
    return;
  }

  beginGuessingPhase(ctx, runtime);
}

function beginGuessingPhase(ctx: GameRoomContext, runtime: OndaRuntime): void {
  const onda = ctx.state.onda;
  const clueGiverId = onda.clueGiverSessionId;
  onda.subPhase = "guessing";
  onda.lockedGuesserIds.clear();
  runtime.lockedGuesses.clear();
  refreshEligibleGuesserCount(ctx, runtime);

  runtime.turnTimer.startTurn(onda, {
    durationSeconds: onda.config.turnSeconds,
    onTimeout: () => onGuessingTimeout(ctx, runtime, clueGiverId),
  });
  runtime.syncPrivateStateToAllConnected(ctx);
}

function onClueTimeout(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
  expectedClueGiverId: string,
): void {
  const onda = ctx.state.onda;
  if (onda.subPhase !== "clue" || onda.clueGiverSessionId !== expectedClueGiverId) {
    return;
  }
  // ADR-012/014/015: if the clue-giver is still disconnected when clue timer expires, skip uncounted.
  if (!ctx.isPlayerConnected(expectedClueGiverId)) {
    advanceTurn(ctx, runtime, false);
    return;
  }
  beginGuessingPhase(ctx, runtime);
}

function onGuessingTimeout(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
  expectedClueGiverId: string,
): void {
  const onda = ctx.state.onda;
  if (onda.subPhase !== "guessing" || onda.clueGiverSessionId !== expectedClueGiverId) {
    return;
  }
  // ADR-012/014: if the clue-giver is still disconnected when turn timer expires, skip uncounted.
  if (!ctx.isPlayerConnected(expectedClueGiverId)) {
    advanceTurn(ctx, runtime, false);
    return;
  }
  revealTurn(ctx, runtime, () => advanceTurn(ctx, runtime, false));
}

export function startClueGiverGrace(ctx: GameRoomContext, runtime: OndaRuntime): void {
  const onda = ctx.state.onda;
  const holder = onda.clueGiverSessionId;
  if (holder === "" || (onda.subPhase !== "clue" && onda.subPhase !== "guessing")) {
    return;
  }
  runtime.turnTimer.startGrace(onda, {
    graceMs: CLUE_GIVER_GRACE_MS,
    onExpire: () => {
      const activePhase = onda.subPhase === "clue" || onda.subPhase === "guessing";
      if (activePhase && onda.clueGiverSessionId === holder && !ctx.isPlayerConnected(holder)) {
        advanceTurn(ctx, runtime, false);
      }
    },
  });
}

export function endClueGiverGrace(ctx: GameRoomContext, runtime: OndaRuntime): void {
  runtime.turnTimer.endGrace(ctx.state.onda);
}
