// Worker of load-test.mjs: runs simulated rooms that play '21 Mentiroso' non-stop.
import { monitorEventLoopDelay } from "node:perf_hooks";
import { parentPort, workerData } from "node:worker_threads";
import { Client } from "@colyseus/sdk";

const { endpoint, playersPerRoom } = workerData;
const PING_EVERY_MS = 2000;
const JOIN_GAP_MS = 20;

const loop = monitorEventLoopDelay({ resolution: 10 });
loop.enable();

let stopping = false;
let players = 0;
let sample = emptySample();

function emptySample() {
  return { pings: [], draws: [], joins: [], joinFailures: 0, drops: 0, matches: 0, errors: {} };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const between = (min, max) => min + Math.random() * (max - min);

function countError(key) {
  sample.errors[key] = (sample.errors[key] ?? 0) + 1;
}

/** One simulated phone: thinks for a human-like time, then draws, stands or votes. */
class Bot {
  constructor(room, isHost) {
    this.room = room;
    this.isHost = isHost;
    this.secret = null;
    this.drawSentAt = 0;
    this.step = "";
    room.onMessage("private_state", (payload) => this.onSecret(payload));
    room.onMessage("error", ({ code }) => countError(code));
    room.onMessage("notice", () => {});
    room.onStateChange((state) => this.onState(state));
    room.onError((code) => countError(`room_error_${code}`));
    room.onDrop(() => this.onLost());
    room.onLeave(() => {
      clearInterval(this.pinger);
      players -= 1;
      if (!stopping) countError("left_room");
    });
    this.pinger = setInterval(() => this.ping(), PING_EVERY_MS + between(-200, 200));
  }

  onLost() {
    if (!stopping) sample.drops += 1;
  }

  ping() {
    // A ping still unanswered counts with its age, so a stalled server is never hidden.
    if (this.pingSentAt) {
      sample.pings.push(performance.now() - this.pingSentAt);
      return;
    }
    this.pingSentAt = performance.now();
    this.room.ping(() => {
      sample.pings.push(performance.now() - this.pingSentAt);
      this.pingSentAt = 0;
    });
  }

  onSecret(payload) {
    this.secret = payload;
    if (this.drawSentAt) {
      sample.draws.push(performance.now() - this.drawSentAt);
      this.drawSentAt = 0;
    }
  }

  onState(state) {
    const game = state.veintiuno;
    if (!game) return;
    const step = `${state.roundNumber}:${game.turnNumber}:${game.subPhase}`;
    if (step === this.step) return;
    this.step = step;
    if (game.subPhase === "drawing") void this.playHand(step);
    if (game.subPhase === "voting") void this.vote(step);
    if (game.subPhase === "results" && this.isHost) void this.playAgain(step);
  }

  async playHand(step) {
    const target = between(15, 21);
    for (;;) {
      await sleep(between(1000, 4000));
      if (this.step !== step || stopping) return;
      if (!this.secret || this.secret.isOver || this.secret.total >= target) break;
      const { state } = this.room;
      const hand = state.veintiuno.hands.find((h) => h.sessionId === this.room.sessionId);
      this.drawSentAt = performance.now();
      this.act("draw_card", {
        roundNumber: state.roundNumber,
        currentRound: state.veintiuno.currentRound,
        cardCount: hand.cards.length,
      });
    }
    this.act("stand");
  }

  async vote(step) {
    if (this.room.state.veintiuno.judgedSessionId === this.room.sessionId) return;
    await sleep(between(1000, 6000));
    if (this.step === step && !stopping) {
      this.act("cast_vote", { vote: Math.random() < 0.5 ? "over" : "not_over" });
    }
  }

  async playAgain(step) {
    sample.matches += 1;
    await sleep(between(2000, 5000));
    if (this.step === step && !stopping) this.room.send("new_round", {});
  }

  act(action, payload) {
    this.room.send("game_action", payload ? { action, payload } : { action });
  }
}

async function connect(open, isHost) {
  const startedAt = performance.now();
  try {
    const room = await open();
    sample.joins.push(performance.now() - startedAt);
    players += 1;
    return new Bot(room, isHost);
  } catch (error) {
    sample.joinFailures += 1;
    countError(`join: ${error.message}`);
    return null;
  }
}

async function addRoom() {
  const client = new Client(endpoint);
  const host = await connect(() => client.create("party", { name: "Bot 1" }), true);
  if (!host) return;
  for (let i = 2; i <= playersPerRoom; i++) {
    await sleep(JOIN_GAP_MS);
    await connect(() => client.joinById(host.room.roomId, { name: `Bot ${i}` }), false);
  }
  host.room.send("select_game", { gameId: "veintiuno" });
  host.room.send("start_game", {});
  host.act("update_config", { rounds: 1 });
  // Rooms start at different moments, as real groups do.
  setTimeout(() => host.act("start_round"), between(0, 5000));
}

parentPort.on("message", async ({ type, rooms }) => {
  if (type === "add") {
    for (let i = 0; i < rooms; i++) await addRoom();
    parentPort.postMessage({ type: "added" });
  } else if (type === "reset") {
    sample = emptySample();
    loop.reset();
    parentPort.postMessage({ type: "reset" });
  } else if (type === "report") {
    parentPort.postMessage({ type: "report", ...sample, players, lagP99: loop.percentile(99) / 1e6 - 10 });
  } else if (type === "stop") {
    stopping = true;
  }
});
