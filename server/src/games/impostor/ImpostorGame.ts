import {
  applyScoreAwards,
  countConnectedQuorum,
  haveAllConnectedVoted,
  majorityThreshold,
  normalizeText,
  pickNextActiveTurn,
  shuffleArray,
  tallyVotes,
} from "../helpers.js";
import type { GameModule, GameRoomContext } from "../types.js";
import { IMPOSTOR_CATEGORIES, getPresetCategoryById } from "./categories.js";
import {
  type ImpostorWinner,
  PresetCategoryInfo,
  VoteTallyEntry,
} from "./ImpostorState.js";

export interface PoolEntry {
  authorSessionId: string;
  text: string;
}

export interface ImpostorPrivateState {
  gameId: "impostor";
  roundNumber: number;
  role: "impostor" | "crew" | null;
  secret?: string;
  myEntries?: string[];
}

export const MAX_ENTRIES_PER_PLAYER = 5;
export const MAX_ENTRY_LENGTH = 80;

/**
 * Pure helper implementing ADR-003 secret selection:
 * draws a secret from the pool EXCLUDING entries submitted by the impostor,
 * applying the preset category as fallback or complement.
 */
export function selectSecretForImpostor(options: {
  submissions: readonly PoolEntry[];
  impostorSessionId: string;
  presetCategoryId: string;
  presetMode: string;
  random?: () => number;
}): string {
  const random = options.random ?? Math.random;
  const impostorNormalizedTexts = new Set(
    options.submissions
      .filter((entry) => entry.authorSessionId === options.impostorSessionId)
      .map((entry) => normalizeText(entry.text)),
  );

  const nonImpostorEntries = options.submissions
    .filter((entry) => entry.authorSessionId !== options.impostorSessionId)
    .map((entry) => entry.text);
  const nonImpostorDistinctEntries = nonImpostorEntries.filter(
    (text) => !impostorNormalizedTexts.has(normalizeText(text)),
  );
  const preferredPlayerEntries =
    nonImpostorDistinctEntries.length > 0
      ? nonImpostorDistinctEntries
      : nonImpostorEntries;

  const preset = getPresetCategoryById(options.presetCategoryId);
  const presetEntries = preset ? [...preset.entries] : [];
  const filteredPresetEntries = presetEntries.filter(
    (entry) => !impostorNormalizedTexts.has(normalizeText(entry)),
  );
  const safePresetEntries =
    filteredPresetEntries.length > 0 ? filteredPresetEntries : presetEntries;

  let pool: string[];
  if (options.presetMode === "complement" && safePresetEntries.length > 0) {
    pool = [...preferredPlayerEntries, ...safePresetEntries];
  } else if (preferredPlayerEntries.length > 0) {
    pool = preferredPlayerEntries;
  } else if (safePresetEntries.length > 0) {
    pool = safePresetEntries;
  } else {
    const fallbackEntries = IMPOSTOR_CATEGORIES[0].entries;
    const nonMatchingFallback = fallbackEntries.filter(
      (entry) => !impostorNormalizedTexts.has(normalizeText(entry)),
    );
    pool = nonMatchingFallback.length > 0 ? nonMatchingFallback : [...fallbackEntries];
  }

  const index = Math.floor(random() * pool.length);
  return pool[index];
}

export class ImpostorGame implements GameModule {
  readonly id = "impostor";
  readonly minPlayers = 3;

  // Private server-only state — NEVER synced to clients during active play.
  private submissions: PoolEntry[] = [];
  private impostorSessionId: string = "";
  private secret: string = "";
  private voteRequests = new Set<string>();
  private votes = new Map<string, string>();
  private playerNamesSnapshot = new Map<string, string>();

  initialize(ctx: GameRoomContext): void {
    const impostor = ctx.state.impostor;
    impostor.categories.clear();
    for (const cat of IMPOSTOR_CATEGORIES) {
      const info = new PresetCategoryInfo();
      info.id = cat.id;
      info.name = cat.name;
      info.entryCount = cat.entries.length;
      impostor.categories.push(info);
    }
  }

  enterConfig(ctx: GameRoomContext): void {
    this.clearPrivateRoundState();
    ctx.state.impostor.resetRound();
    ctx.state.impostor.subPhase = "idle";
    ctx.setPhase("config");
    this.syncPrivateStateToAllConnected(ctx);
  }

  resetToLobby(ctx: GameRoomContext): void {
    this.clearPrivateRoundState();
    ctx.state.impostor.resetRound();
    ctx.state.impostor.subPhase = "idle";
    ctx.setPhase("lobby");
    this.syncPrivateStateToAllConnected(ctx);
  }

  startRound(ctx: GameRoomContext): void {
    const connectedPlayers = ctx
      .getConnectedPlayers()
      .sort((a, b) => a.joinOrder - b.joinOrder);

    if (connectedPlayers.length < this.minPlayers) {
      ctx.sendError(
        ctx.state.hostSessionId,
        "MIN_PLAYERS_REQUIRED",
        `Se necesitan al menos ${this.minPlayers} jugadores conectados para iniciar la ronda.`,
      );
      return;
    }

    this.clearPrivateRoundState();
    ctx.state.impostor.resetRound();
    ctx.state.roundNumber += 1;

    for (const player of connectedPlayers) {
      ctx.state.impostor.roundPlayerIds.push(player.sessionId);
      ctx.state.impostor.submittedCounts.set(player.sessionId, 0);
      this.playerNamesSnapshot.set(player.sessionId, player.name);
    }

    ctx.state.impostor.subPhase = "submission";
    ctx.setPhase("round");
    this.syncPrivateStateToAllConnected(ctx);
  }

  handleAction(
    ctx: GameRoomContext,
    sessionId: string,
    action: string,
    payload: Record<string, unknown>,
  ): void {
    switch (action) {
      case "update_config":
        this.handleUpdateConfig(ctx, sessionId, payload);
        return;
      case "start_round":
        this.handleStartRoundAction(ctx, sessionId);
        return;
      case "submit_entry":
        this.handleSubmitEntry(ctx, sessionId, payload);
        return;
      case "next_turn":
        this.handleNextTurn(ctx, sessionId);
        return;
      case "request_vote":
        this.handleRequestVote(ctx, sessionId, payload);
        return;
      case "cast_vote":
        this.handleCastVote(ctx, sessionId, payload);
        return;
      case "guess_secret":
        this.handleGuessSecret(ctx, sessionId, payload);
        return;
      case "skip_guess":
        this.handleSkipGuess(ctx, sessionId);
        return;
      default:
        ctx.sendError(sessionId, "UNKNOWN_ACTION", "Acción de juego no reconocida.");
    }
  }

  getPrivateState(ctx: GameRoomContext, sessionId: string): Record<string, unknown> {
    const subPhase = ctx.state.impostor.subPhase;
    const roundNumber = ctx.state.roundNumber;

    if (subPhase === "submission") {
      const myEntries = this.submissions
        .filter((entry) => entry.authorSessionId === sessionId)
        .map((entry) => entry.text);
      const view: ImpostorPrivateState = {
        gameId: "impostor",
        roundNumber,
        role: null,
        myEntries,
      };
      return view as unknown as Record<string, unknown>;
    }

    if (
      subPhase === "turns" ||
      subPhase === "voting" ||
      subPhase === "revote" ||
      subPhase === "impostor_guess"
    ) {
      const isRoundPlayer = this.isRoundParticipant(ctx, sessionId);
      if (!isRoundPlayer) {
        const view: ImpostorPrivateState = {
          gameId: "impostor",
          roundNumber,
          role: null,
        };
        return view as unknown as Record<string, unknown>;
      }

      if (sessionId === this.impostorSessionId) {
        // CRITICAL: Never include `secret` property for the impostor.
        const view: ImpostorPrivateState = {
          gameId: "impostor",
          roundNumber,
          role: "impostor",
        };
        return view as unknown as Record<string, unknown>;
      }

      const view: ImpostorPrivateState = {
        gameId: "impostor",
        roundNumber,
        role: "crew",
        secret: this.secret,
      };
      return view as unknown as Record<string, unknown>;
    }

    const view: ImpostorPrivateState = {
      gameId: "impostor",
      roundNumber,
      role: null,
    };
    return view as unknown as Record<string, unknown>;
  }

  syncPrivateStateForPlayer(ctx: GameRoomContext, sessionId: string): void {
    if (!ctx.isPlayerConnected(sessionId)) {
      return;
    }
    ctx.sendPrivateState(sessionId, this.getPrivateState(ctx, sessionId));
  }

  onPlayerDropped(ctx: GameRoomContext, sessionId: string): void {
    const subPhase = ctx.state.impostor.subPhase;

    if (subPhase === "submission") {
      this.maybeStartTurns(ctx);
      return;
    }

    if (subPhase === "turns") {
      if (ctx.state.impostor.currentTurnSessionId === sessionId) {
        this.advanceTurnPointer(ctx);
      }
      this.evaluateVoteQuorum(ctx);
      return;
    }

    if (subPhase === "voting" || subPhase === "revote") {
      this.maybeResolveVote(ctx);
    }
  }

  onPlayerReconnected(ctx: GameRoomContext, sessionId: string): void {
    this.syncPrivateStateForPlayer(ctx, sessionId);

    const subPhase = ctx.state.impostor.subPhase;
    if (subPhase === "turns") {
      if (
        ctx.state.impostor.currentTurnSessionId === "" &&
        this.isActivePlayer(ctx, sessionId)
      ) {
        ctx.state.impostor.currentTurnSessionId = sessionId;
      }
      this.refreshVoteRequestMetrics(ctx);
    }
  }

  onPlayerLeft(ctx: GameRoomContext, sessionId: string): void {
    const impostor = ctx.state.impostor;
    const subPhase = impostor.subPhase;

    if (subPhase === "idle" || subPhase === "results") {
      return;
    }

    this.removeFromArraySchema(impostor.roundPlayerIds, sessionId);
    this.removeFromArraySchema(impostor.ejectedPlayerIds, sessionId);
    this.removeFromArraySchema(impostor.voteCandidateIds, sessionId);
    this.removeFromArraySchema(impostor.votedPlayerIds, sessionId);
    impostor.submittedCounts.delete(sessionId);
    this.voteRequests.delete(sessionId);
    this.votes.delete(sessionId);
    // Remove any votes cast for the departed player so tallies stay valid.
    for (const [voterId, targetId] of this.votes.entries()) {
      if (targetId === sessionId) {
        this.votes.delete(voterId);
        this.removeFromArraySchema(impostor.votedPlayerIds, voterId);
      }
    }

    if (subPhase === "submission") {
      if (impostor.roundPlayerIds.length < this.minPlayers) {
        this.finishRound(
          ctx,
          "cancelled",
          "Un jugador abandonó la sala y no quedan suficientes jugadores para continuar.",
        );
        return;
      }
      this.maybeStartTurns(ctx);
      return;
    }

    if (subPhase === "impostor_guess") {
      if (sessionId === this.impostorSessionId) {
        this.finishRound(
          ctx,
          "crew",
          "El impostor abandonó la partida antes de adivinar. ¡Ganan los inocentes!",
        );
      }
      return;
    }

    // Active play: turns, voting, revote
    if (sessionId === this.impostorSessionId) {
      this.finishRound(
        ctx,
        "crew",
        "El impostor abandonó la partida. ¡Ganan los inocentes!",
      );
      return;
    }

    const remainingCrew = this.getActivePlayerIds(ctx).filter(
      (id) => id !== this.impostorSessionId,
    ).length;
    if (remainingCrew <= impostor.config.impostorWinRemainingCrew) {
      this.finishRound(
        ctx,
        "impostor",
        "Quedaron muy pocos inocentes en la partida. ¡Gana el impostor!",
      );
      return;
    }

    if (subPhase === "turns") {
      if (impostor.currentTurnSessionId === sessionId) {
        this.advanceTurnPointer(ctx);
      }
      this.evaluateVoteQuorum(ctx);
      return;
    }

    if (subPhase === "voting" || subPhase === "revote") {
      if (impostor.voteCandidateIds.length < 2) {
        this.resumeTurnsAfterVote(ctx);
        return;
      }
      this.maybeResolveVote(ctx);
    }
  }

  private handleUpdateConfig(
    ctx: GameRoomContext,
    sessionId: string,
    payload: Record<string, unknown>,
  ): void {
    if (!ctx.isHost(sessionId)) {
      ctx.sendError(
        sessionId,
        "HOST_ONLY",
        "Solo el anfitrión puede modificar la configuración.",
      );
      return;
    }

    const inConfig = ctx.state.phase === "config";
    const inSubmission =
      ctx.state.phase === "round" && ctx.state.impostor.subPhase === "submission";

    if (!inConfig && !inSubmission) {
      ctx.sendError(
        sessionId,
        "INVALID_PHASE",
        "No se puede cambiar la configuración en esta fase.",
      );
      return;
    }

    const config = ctx.state.impostor.config;

    if (payload.presetCategoryId !== undefined) {
      if (typeof payload.presetCategoryId !== "string") {
        ctx.sendError(sessionId, "INVALID_CONFIG", "Categoría inválida.");
        return;
      }
      if (
        payload.presetCategoryId !== "" &&
        !getPresetCategoryById(payload.presetCategoryId)
      ) {
        ctx.sendError(sessionId, "INVALID_CATEGORY", "La categoría seleccionada no existe.");
        return;
      }
      config.presetCategoryId = payload.presetCategoryId;
    }

    if (payload.presetMode !== undefined) {
      if (payload.presetMode !== "fallback" && payload.presetMode !== "complement") {
        ctx.sendError(
          sessionId,
          "INVALID_CONFIG",
          "El modo de categoría debe ser respaldo o complemento.",
        );
        return;
      }
      config.presetMode = payload.presetMode;
    }

    if (inConfig) {
      if (payload.pointsNonImpostorWin !== undefined) {
        const val = this.parseIntInRange(payload.pointsNonImpostorWin, 0, 1000);
        if (val === null) {
          ctx.sendError(
            sessionId,
            "INVALID_CONFIG",
            "Los puntos de los inocentes deben ser un número entre 0 y 1000.",
          );
          return;
        }
        config.pointsNonImpostorWin = val;
      }

      if (payload.pointsImpostorWin !== undefined) {
        const val = this.parseIntInRange(payload.pointsImpostorWin, 0, 1000);
        if (val === null) {
          ctx.sendError(
            sessionId,
            "INVALID_CONFIG",
            "Los puntos del impostor deben ser un número entre 0 y 1000.",
          );
          return;
        }
        config.pointsImpostorWin = val;
      }

      if (payload.pointsImpostorSteal !== undefined) {
        const val = this.parseIntInRange(payload.pointsImpostorSteal, 0, 1000);
        if (val === null) {
          ctx.sendError(
            sessionId,
            "INVALID_CONFIG",
            "Los puntos por robar deben ser un número entre 0 y 1000.",
          );
          return;
        }
        config.pointsImpostorSteal = val;
      }

      if (payload.impostorWinRemainingCrew !== undefined) {
        const val = this.parseIntInRange(payload.impostorWinRemainingCrew, 1, 10);
        if (val === null) {
          ctx.sendError(
            sessionId,
            "INVALID_CONFIG",
            "La condición de victoria del impostor debe ser al menos 1 inocente restante.",
          );
          return;
        }
        config.impostorWinRemainingCrew = val;
      }
    }
  }

  private handleStartRoundAction(ctx: GameRoomContext, sessionId: string): void {
    if (!ctx.isHost(sessionId)) {
      ctx.sendError(
        sessionId,
        "HOST_ONLY",
        "Solo el anfitrión puede iniciar la ronda.",
      );
      return;
    }
    if (ctx.state.phase !== "config") {
      ctx.sendError(
        sessionId,
        "INVALID_PHASE",
        "La ronda solo puede iniciarse desde la pantalla de configuración.",
      );
      return;
    }
    this.startRound(ctx);
  }

  private handleSubmitEntry(
    ctx: GameRoomContext,
    sessionId: string,
    payload: Record<string, unknown>,
  ): void {
    if (ctx.state.phase !== "round" || ctx.state.impostor.subPhase !== "submission") {
      ctx.sendError(
        sessionId,
        "INVALID_PHASE",
        "No estamos en la fase de envío de palabras.",
      );
      return;
    }

    if (!this.isRoundParticipant(ctx, sessionId)) {
      ctx.sendError(sessionId, "NOT_IN_ROUND", "No participas en esta ronda.");
      return;
    }

    const rawText = typeof payload.text === "string" ? payload.text : "";
    const trimmed = rawText.trim();
    if (trimmed.length === 0) {
      ctx.sendError(
        sessionId,
        "EMPTY_ENTRY",
        "Escribe una palabra o frase antes de enviar.",
      );
      return;
    }
    if (trimmed.length > MAX_ENTRY_LENGTH) {
      ctx.sendError(
        sessionId,
        "ENTRY_TOO_LONG",
        `La entrada no puede superar los ${MAX_ENTRY_LENGTH} caracteres.`,
      );
      return;
    }

    const currentCount = ctx.state.impostor.submittedCounts.get(sessionId) ?? 0;
    if (currentCount >= MAX_ENTRIES_PER_PLAYER) {
      ctx.sendError(
        sessionId,
        "MAX_ENTRIES_REACHED",
        `Ya enviaste el máximo de ${MAX_ENTRIES_PER_PLAYER} entradas en esta ronda.`,
      );
      return;
    }

    const normalized = normalizeText(trimmed);
    const duplicateOwn = this.submissions.some(
      (entry) =>
        entry.authorSessionId === sessionId && normalizeText(entry.text) === normalized,
    );
    if (duplicateOwn) {
      ctx.sendError(
        sessionId,
        "DUPLICATE_ENTRY",
        "Ya enviaste esa misma entrada en esta ronda.",
      );
      return;
    }

    this.submissions.push({ authorSessionId: sessionId, text: trimmed });
    ctx.state.impostor.submittedCounts.set(sessionId, currentCount + 1);
    ctx.state.impostor.totalPoolEntries = this.submissions.length;

    this.syncPrivateStateForPlayer(ctx, sessionId);
    this.maybeStartTurns(ctx);
  }

  private maybeStartTurns(ctx: GameRoomContext): void {
    const impostor = ctx.state.impostor;
    if (impostor.subPhase !== "submission") {
      return;
    }

    const connectedRoundIds = this.getConnectedActivePlayerIds(ctx);
    if (connectedRoundIds.length < 2) {
      return;
    }

    const allConnectedSubmitted = connectedRoundIds.every(
      (id) => (impostor.submittedCounts.get(id) ?? 0) >= 1,
    );

    if (!allConnectedSubmitted) {
      return;
    }

    this.beginTurns(ctx);
  }

  private beginTurns(ctx: GameRoomContext): void {
    const impostor = ctx.state.impostor;
    const connectedRoundIds = this.getConnectedActivePlayerIds(ctx);
    const allRoundIds = Array.from(impostor.roundPlayerIds);

    const impostorIndex = Math.floor(ctx.random() * connectedRoundIds.length);
    this.impostorSessionId = connectedRoundIds[impostorIndex];

    this.secret = selectSecretForImpostor({
      submissions: this.submissions,
      impostorSessionId: this.impostorSessionId,
      presetCategoryId: impostor.config.presetCategoryId,
      presetMode: impostor.config.presetMode,
      random: ctx.random,
    });

    const shuffledOrder = shuffleArray(allRoundIds, ctx.random);
    impostor.roundPlayerIds.clear();
    for (const id of shuffledOrder) {
      impostor.roundPlayerIds.push(id);
    }

    this.voteRequests.clear();
    impostor.voteRequestIds.clear();
    impostor.lastVoteOutcome.reset();
    impostor.subPhase = "turns";
    impostor.turnNumber = 1;
    impostor.currentTurnSessionId = pickNextActiveTurn(
      shuffledOrder,
      "",
      (id) => this.isActiveAndConnected(ctx, id),
    );
    impostor.voteRequestsNeeded = majorityThreshold(connectedRoundIds.length);

    ctx.setPhase("round");
    this.syncPrivateStateToAllConnected(ctx);
  }

  private handleNextTurn(ctx: GameRoomContext, sessionId: string): void {
    const impostor = ctx.state.impostor;
    if (ctx.state.phase !== "round" || impostor.subPhase !== "turns") {
      ctx.sendError(
        sessionId,
        "INVALID_PHASE",
        "No estamos en la fase de turnos.",
      );
      return;
    }

    if (impostor.currentTurnSessionId !== sessionId) {
      ctx.sendError(
        sessionId,
        "NOT_YOUR_TURN",
        "Solo el jugador en turno puede pasar al siguiente jugador.",
      );
      return;
    }

    this.advanceTurnPointer(ctx);
  }

  private handleRequestVote(
    ctx: GameRoomContext,
    sessionId: string,
    payload: Record<string, unknown>,
  ): void {
    const impostor = ctx.state.impostor;
    if (ctx.state.phase !== "round" || impostor.subPhase !== "turns") {
      ctx.sendError(
        sessionId,
        "INVALID_PHASE",
        "Solo puedes pedir votación durante la fase de turnos.",
      );
      return;
    }

    if (!this.isActiveAndConnected(ctx, sessionId)) {
      ctx.sendError(
        sessionId,
        "NOT_ACTIVE_PLAYER",
        "Solo los jugadores activos pueden pedir votación.",
      );
      return;
    }

    const wantVote =
      typeof payload.wantVote === "boolean"
        ? payload.wantVote
        : !this.voteRequests.has(sessionId);

    if (wantVote) {
      this.voteRequests.add(sessionId);
    } else {
      this.voteRequests.delete(sessionId);
    }

    this.evaluateVoteQuorum(ctx);
  }

  private refreshVoteRequestMetrics(ctx: GameRoomContext): {
    connectedActive: string[];
    reached: boolean;
  } {
    const impostor = ctx.state.impostor;
    const connectedActive = this.getConnectedActivePlayerIds(ctx);
    const { needed, reached } = countConnectedQuorum(connectedActive, this.voteRequests);

    impostor.voteRequestsNeeded = needed;
    impostor.voteRequestIds.clear();
    for (const id of connectedActive) {
      if (this.voteRequests.has(id)) {
        impostor.voteRequestIds.push(id);
      }
    }

    return { connectedActive, reached };
  }

  private evaluateVoteQuorum(ctx: GameRoomContext): void {
    if (ctx.state.impostor.subPhase !== "turns") {
      return;
    }

    const { connectedActive, reached } = this.refreshVoteRequestMetrics(ctx);
    if (connectedActive.length >= 2 && reached) {
      this.startVoting(ctx, 1, this.getActivePlayerIds(ctx));
    }
  }

  private startVoting(
    ctx: GameRoomContext,
    voteRound: number,
    candidateIds: string[],
  ): void {
    const impostor = ctx.state.impostor;
    this.votes.clear();
    this.voteRequests.clear();

    impostor.voteRequestIds.clear();
    impostor.voteRequestsNeeded = 0;
    impostor.voteRound = voteRound;
    impostor.subPhase = voteRound === 1 ? "voting" : "revote";
    impostor.voteCandidateIds.clear();
    for (const id of candidateIds) {
      impostor.voteCandidateIds.push(id);
    }
    impostor.votedPlayerIds.clear();

    ctx.setPhase("vote");
  }

  private handleCastVote(
    ctx: GameRoomContext,
    sessionId: string,
    payload: Record<string, unknown>,
  ): void {
    const impostor = ctx.state.impostor;
    if (
      ctx.state.phase !== "vote" ||
      (impostor.subPhase !== "voting" && impostor.subPhase !== "revote")
    ) {
      ctx.sendError(sessionId, "INVALID_PHASE", "No hay una votación activa.");
      return;
    }

    if (!this.isActiveAndConnected(ctx, sessionId)) {
      ctx.sendError(
        sessionId,
        "NOT_ACTIVE_PLAYER",
        "Solo los jugadores activos pueden votar.",
      );
      return;
    }

    if (this.votes.has(sessionId)) {
      ctx.sendError(sessionId, "ALREADY_VOTED", "Ya emitiste tu voto.");
      return;
    }

    const targetSessionId =
      typeof payload.targetSessionId === "string" ? payload.targetSessionId : "";

    if (!impostor.voteCandidateIds.includes(targetSessionId)) {
      ctx.sendError(
        sessionId,
        "INVALID_VOTE_TARGET",
        "El jugador seleccionado no es un candidato válido en esta votación.",
      );
      return;
    }

    if (targetSessionId === sessionId) {
      ctx.sendError(
        sessionId,
        "SELF_VOTE_FORBIDDEN",
        "No puedes votarte a ti mismo.",
      );
      return;
    }

    this.votes.set(sessionId, targetSessionId);
    impostor.votedPlayerIds.push(sessionId);
    this.maybeResolveVote(ctx);
  }

  private maybeResolveVote(ctx: GameRoomContext): void {
    const impostor = ctx.state.impostor;
    if (impostor.subPhase !== "voting" && impostor.subPhase !== "revote") {
      return;
    }

    const candidates = Array.from(impostor.voteCandidateIds);
    const eligibleConnectedVoters = this.getConnectedActivePlayerIds(ctx).filter(
      (voterId) => candidates.some((candidateId) => candidateId !== voterId),
    );

    if (!haveAllConnectedVoted(eligibleConnectedVoters, this.votes)) {
      return;
    }

    const tally = tallyVotes(candidates, this.votes);
    const outcome = impostor.lastVoteOutcome;
    outcome.reset();

    const sortedCandidates = [...candidates].sort(
      (a, b) => (tally.counts.get(b) ?? 0) - (tally.counts.get(a) ?? 0),
    );
    for (const candidateId of sortedCandidates) {
      const entry = new VoteTallyEntry();
      entry.targetSessionId = candidateId;
      entry.targetName = this.getPlayerName(ctx, candidateId);
      entry.votes = tally.counts.get(candidateId) ?? 0;
      outcome.tallies.push(entry);
    }

    if (tally.isTie) {
      for (const tiedId of tally.leaders) {
        outcome.tiedPlayerIds.push(tiedId);
      }

      if (impostor.voteRound === 1) {
        outcome.outcomeType = "tie_revote";
        this.startVoting(ctx, 2, tally.leaders);
      } else {
        outcome.outcomeType = "tie_no_ejection";
        this.resumeTurnsAfterVote(ctx);
      }
      return;
    }

    if (tally.leaders.length === 0) {
      outcome.outcomeType = "tie_no_ejection";
      this.resumeTurnsAfterVote(ctx);
      return;
    }

    const ejectedId = tally.leaders[0];
    const wasImpostor = ejectedId === this.impostorSessionId;
    const ejectedName = this.getPlayerName(ctx, ejectedId);

    impostor.ejectedPlayerIds.push(ejectedId);
    outcome.outcomeType = "ejected";
    outcome.ejectedSessionId = ejectedId;
    outcome.ejectedName = ejectedName;
    outcome.wasImpostor = wasImpostor;

    if (wasImpostor) {
      impostor.voteRound = 0;
      impostor.voteCandidateIds.clear();
      impostor.votedPlayerIds.clear();
      this.votes.clear();

      if (ctx.getPlayer(this.impostorSessionId)) {
        impostor.subPhase = "impostor_guess";
        ctx.setPhase("vote");
      } else {
        this.finishRound(
          ctx,
          "crew",
          "¡El impostor fue descubierto! Ganan los inocentes.",
        );
      }
      return;
    }

    const remainingCrew = this.getActivePlayerIds(ctx).filter(
      (id) => id !== this.impostorSessionId,
    ).length;
    if (remainingCrew <= impostor.config.impostorWinRemainingCrew) {
      const plural = remainingCrew === 1 ? "queda 1 inocente" : `quedan ${remainingCrew} inocentes`;
      this.finishRound(
        ctx,
        "impostor",
        `¡El impostor ganó porque solo ${plural}!`,
      );
      return;
    }

    this.resumeTurnsAfterVote(ctx);
  }

  private handleGuessSecret(
    ctx: GameRoomContext,
    sessionId: string,
    payload: Record<string, unknown>,
  ): void {
    if (ctx.state.phase !== "vote" || ctx.state.impostor.subPhase !== "impostor_guess") {
      ctx.sendError(
        sessionId,
        "INVALID_PHASE",
        "No estamos en la fase de intento final del impostor.",
      );
      return;
    }

    if (sessionId !== this.impostorSessionId) {
      ctx.sendError(
        sessionId,
        "IMPOSTOR_ONLY",
        "Solo el impostor puede intentar adivinar el secreto.",
      );
      return;
    }

    const rawGuess = typeof payload.guess === "string" ? payload.guess : "";
    const trimmedGuess = rawGuess.trim();
    if (trimmedGuess.length === 0) {
      ctx.sendError(
        sessionId,
        "EMPTY_GUESS",
        "Escribe tu intento para adivinar el secreto.",
      );
      return;
    }

    const correct = normalizeText(trimmedGuess) === normalizeText(this.secret);
    if (correct) {
      this.finishRound(
        ctx,
        "impostor_steal",
        "¡El impostor adivinó el secreto en su última oportunidad y robó los puntos!",
        trimmedGuess,
        true,
      );
    } else {
      this.finishRound(
        ctx,
        "crew",
        "¡El impostor falló su intento! Ganan los inocentes.",
        trimmedGuess,
        false,
      );
    }
  }

  private handleSkipGuess(ctx: GameRoomContext, sessionId: string): void {
    if (ctx.state.phase !== "vote" || ctx.state.impostor.subPhase !== "impostor_guess") {
      ctx.sendError(
        sessionId,
        "INVALID_PHASE",
        "No estamos en la fase de intento final del impostor.",
      );
      return;
    }

    if (sessionId !== this.impostorSessionId) {
      ctx.sendError(
        sessionId,
        "IMPOSTOR_ONLY",
        "Solo el impostor puede rendirse en esta fase.",
      );
      return;
    }

    this.finishRound(
      ctx,
      "crew",
      "El impostor no intentó adivinar. ¡Ganan los inocentes!",
      "",
      false,
    );
  }

  private resumeTurnsAfterVote(ctx: GameRoomContext): void {
    const impostor = ctx.state.impostor;
    this.votes.clear();
    this.voteRequests.clear();
    impostor.voteRound = 0;
    impostor.voteCandidateIds.clear();
    impostor.votedPlayerIds.clear();
    impostor.voteRequestIds.clear();
    impostor.subPhase = "turns";

    if (!this.isActiveAndConnected(ctx, impostor.currentTurnSessionId)) {
      this.advanceTurnPointer(ctx);
    }

    const connectedActive = this.getConnectedActivePlayerIds(ctx);
    impostor.voteRequestsNeeded = majorityThreshold(connectedActive.length);
    ctx.setPhase("round");
  }

  private finishRound(
    ctx: GameRoomContext,
    winner: ImpostorWinner,
    reason: string,
    impostorGuess: string = "",
    impostorGuessCorrect: boolean = false,
  ): void {
    const impostor = ctx.state.impostor;
    const awards = new Map<string, number>();

    for (const id of impostor.roundPlayerIds) {
      awards.set(id, 0);
    }

    if (winner === "crew") {
      const remainingCrew = this.getActivePlayerIds(ctx).filter(
        (id) => id !== this.impostorSessionId && ctx.getPlayer(id) !== undefined,
      );
      for (const id of remainingCrew) {
        awards.set(id, impostor.config.pointsNonImpostorWin);
      }
    } else if (winner === "impostor") {
      if (ctx.getPlayer(this.impostorSessionId)) {
        awards.set(this.impostorSessionId, impostor.config.pointsImpostorWin);
      }
    } else if (winner === "impostor_steal") {
      if (ctx.getPlayer(this.impostorSessionId)) {
        awards.set(this.impostorSessionId, impostor.config.pointsImpostorSteal);
      }
    }

    applyScoreAwards(ctx, awards);

    impostor.result.reset();
    impostor.result.winner = winner;
    impostor.result.reason = reason;
    impostor.result.impostorSessionId = this.impostorSessionId;
    impostor.result.impostorName = this.impostorSessionId
      ? this.getPlayerName(ctx, this.impostorSessionId)
      : "";
    impostor.result.secret = this.secret;
    impostor.result.impostorGuess = impostorGuess;
    impostor.result.impostorGuessCorrect = impostorGuessCorrect;
    for (const [id, pts] of awards.entries()) {
      impostor.result.awardedPoints.set(id, pts);
    }

    impostor.currentTurnSessionId = "";
    impostor.voteRequestIds.clear();
    impostor.voteRequestsNeeded = 0;
    impostor.voteRound = 0;
    impostor.voteCandidateIds.clear();
    impostor.votedPlayerIds.clear();
    this.votes.clear();
    this.voteRequests.clear();

    impostor.subPhase = "results";
    ctx.setPhase("results");
    this.syncPrivateStateToAllConnected(ctx);
  }

  private advanceTurnPointer(ctx: GameRoomContext): void {
    const impostor = ctx.state.impostor;
    const order = Array.from(impostor.roundPlayerIds);
    const nextId = pickNextActiveTurn(order, impostor.currentTurnSessionId, (id) =>
      this.isActiveAndConnected(ctx, id),
    );
    impostor.currentTurnSessionId = nextId;
    if (nextId !== "") {
      impostor.turnNumber += 1;
    }
  }

  private syncPrivateStateToAllConnected(ctx: GameRoomContext): void {
    for (const player of ctx.getConnectedPlayers()) {
      this.syncPrivateStateForPlayer(ctx, player.sessionId);
    }
  }

  private isRoundParticipant(ctx: GameRoomContext, sessionId: string): boolean {
    return ctx.state.impostor.roundPlayerIds.includes(sessionId);
  }

  private isActivePlayer(ctx: GameRoomContext, sessionId: string): boolean {
    return (
      ctx.state.impostor.roundPlayerIds.includes(sessionId) &&
      !ctx.state.impostor.ejectedPlayerIds.includes(sessionId)
    );
  }

  private isActiveAndConnected(ctx: GameRoomContext, sessionId: string): boolean {
    return this.isActivePlayer(ctx, sessionId) && ctx.isPlayerConnected(sessionId);
  }

  private getActivePlayerIds(ctx: GameRoomContext): string[] {
    const ejected = new Set(ctx.state.impostor.ejectedPlayerIds);
    return Array.from(ctx.state.impostor.roundPlayerIds).filter((id) => !ejected.has(id));
  }

  private getConnectedActivePlayerIds(ctx: GameRoomContext): string[] {
    return this.getActivePlayerIds(ctx).filter((id) => ctx.isPlayerConnected(id));
  }

  private getPlayerName(ctx: GameRoomContext, sessionId: string): string {
    return (
      ctx.getPlayer(sessionId)?.name ??
      this.playerNamesSnapshot.get(sessionId) ??
      "Jugador"
    );
  }

  private removeFromArraySchema(arr: { indexOf(v: string): number; splice(i: number, n: number): unknown }, value: string): void {
    const idx = arr.indexOf(value);
    if (idx !== -1) {
      arr.splice(idx, 1);
    }
  }

  private parseIntInRange(value: unknown, min: number, max: number): number | null {
    if (typeof value !== "number" || !Number.isInteger(value)) {
      return null;
    }
    if (value < min || value > max) {
      return null;
    }
    return value;
  }

  private clearPrivateRoundState(): void {
    this.submissions = [];
    this.impostorSessionId = "";
    this.secret = "";
    this.voteRequests.clear();
    this.votes.clear();
    this.playerNamesSnapshot.clear();
  }
}
