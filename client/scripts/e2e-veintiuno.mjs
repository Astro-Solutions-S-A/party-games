// One full round of '21 Mentiroso' with what each role may and may not see.
// Ana and Dani draw up to a visible 12, Bruno stands on one card (never voted)
// and Carla draws until she is secretly over.
import { runOfflineScenario } from "./e2e-veintiuno-offline.mjs";
import { resolveSelectedEngines, startServerIfNeeded } from "./layout-helpers.mjs";
import {
  VOTE_NOT_OVER,
  VOTE_OVER,
  castVote,
  drawToVoteRange,
  drawUntilOver,
  findJudged,
  openVeintiunoConfig,
  ownHand,
  readOwnSecret,
  setShortMatch,
  stand,
  startMatch,
  visibleSum,
  waitForHand,
} from "./veintiuno-driver.mjs";

const NAMES = ["Ana", "Bruno", "Carla", "Dani"];
const MAX_MATCHES = 5;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// Deliberately restates ADR-023 instead of importing the server constants.
function expectedHandPoints({ visible, total }, saidOver) {
  if (visible >= 21) return 0;
  const byTotal = total > 21 ? 0 : total === 21 ? 20 : total === 20 ? 15 : total === 19 ? 10 : total >= 17 ? 5 : 0;
  if (visible <= 11) return byTotal;
  if (total > 21) return saidOver ? -5 : 10;
  return byTotal + (saidOver ? 5 : 0);
}

const signed = (n) => (n > 0 ? `+${n}` : String(n));
const appText = (page) => page.locator("[data-app-shell-content]").innerText();

/** Screen text without the viewer's own hand (either form) and buttons, which may name their own secrets. */
const textAboutOthers = (page) =>
  page.locator("[data-app-shell-content]").evaluate((content) => {
    const copy = content.cloneNode(true);
    for (const own of copy.querySelectorAll('[aria-label="Tu mano"], [data-veintiuno-own-hand], [data-veintiuno-actions]')) own.remove();
    return copy.textContent;
  });

async function assertNoForeignSecrets(player, when) {
  const text = await textAboutOthers(player.page);
  for (const leak of ["Te pasaste", "Tu total real", "Total real", "Dijo:", "La mesa dijo"]) {
    assert(!text.includes(leak), `${player.name} sees "${leak}" ${when}`);
  }
}

/** Other hands: one face-down card each, and only the face-up cards besides it. */
async function assertPublicBoard(viewer, hands) {
  const rows = viewer.page.locator("[data-veintiuno-board] > li");
  assert((await rows.count()) === hands.size, `${viewer.name}: unexpected board size`);
  assert((await viewer.page.locator(".veintiuno-total").count()) === 1, `${viewer.name} sees a foreign total`);
  for (const [name, hand] of hands) {
    const row = rows.filter({ has: viewer.page.locator(".player-name", { hasText: name }) });
    assert((await row.locator(".veintiuno-card.is-hole").count()) === 0, `${viewer.name} sees ${name}'s hidden card`);
    assert((await row.locator(".veintiuno-card.is-back").count()) === 1, `${name}: missing face-down card`);
    assert((await row.locator(".veintiuno-card").count()) === hand.cards, `${name}: wrong card count`);
    assert((await row.innerText()).includes("Pidiendo"), `${viewer.name}: ${name} should look like still drawing`);
  }
}

/**
 * The compact own hand: only for participants still to be resolved, never for the one in
 * the spotlight, and always the viewer's own card and total.
 */
async function assertOwnHands(players, hands, resolved, spotlightName) {
  for (const player of players) {
    const own = ownHand(player.page);
    const expected = !resolved.has(player.name) && player.name !== spotlightName;
    if (!expected) {
      assert((await own.count()) === 0, `${player.name} should not see the compact own hand`);
      continue;
    }
    await own.waitFor({ timeout: 3000 }).catch(() => assert(false, `${player.name}: compact own hand missing`));
    const hand = hands.get(player.name);
    const card = await own.locator(".is-hole").getAttribute("aria-label");
    assert(card.startsWith(hand.label), `${player.name}: compact hand shows the wrong card`);
    const text = await own.innerText();
    assert(text.includes(`Total real ${hand.total}`), `${player.name}: wrong compact total: ${text}`);
    assert(text.toLowerCase().includes("solo tú"), `${player.name}: compact hand not marked as private`);
  }
}

async function playDrawing(players) {
  const [ana, , carla, dani] = players;
  await Promise.all([drawToVoteRange(ana.page), drawToVoteRange(dani.page), drawUntilOver(carla.page)]);
  assert(await carla.page.getByRole("button", { name: "Otra", exact: true }).isDisabled(), "Over player can draw");

  const hands = new Map();
  for (const p of players) {
    hands.set(p.name, {
      ...(await readOwnSecret(p.page)),
      visible: await visibleSum(p.page),
      cards: await p.page.locator('[aria-label="Tu mano"] .veintiuno-card').count(),
    });
  }
  assert(hands.get("Carla").total > 21, "Carla should be over 21");
  for (const viewer of players) {
    await assertPublicBoard(viewer, hands);
    await assertNoForeignSecrets(viewer, "while drawing");
  }
  for (const p of players) await stand(p.page);
  return hands;
}

async function assertVotingViews(players, judged, hand) {
  for (const player of players) {
    await player.page.getByText("0 de 3 votaron").waitFor();
    const spotlight = player.page.locator("[data-turn-spotlight]");
    const buttons = await player.page.getByRole("button", { name: /^(No se pasó|Se pasó)$/ }).count();
    if (player === judged) {
      assert(buttons === 0, "Judged player has vote buttons");
      await player.page.getByText("Te juzgan").waitFor();
      const own = await spotlight.locator(".is-hole").getAttribute("aria-label");
      assert(own.startsWith(hand.label), "Judged player does not see the own hidden card");
      continue;
    }
    assert(buttons === 2, `${player.name} should have two vote buttons`);
    assert((await spotlight.locator(".is-hole").count()) === 0, `${player.name} sees the judged hidden card`);
    assert((await spotlight.locator(".is-back").count()) === 1, "Judged hidden card is not face down");
    await assertNoForeignSecrets(player, "before the reveal");
  }
}

async function playVote(players, hand, firstVotedHand) {
  const judged = await findJudged(players);
  const voters = players.filter((p) => p !== judged);
  await assertVotingViews(players, judged, hand);
  const votes = new Map();
  for (const [n, voter] of voters.entries()) {
    const vote = firstVotedHand || n % 2 === 0 ? VOTE_OVER : VOTE_NOT_OVER;
    await castVote(voter.page, vote);
    votes.set(voter.name, vote === VOTE_OVER);
    if (n === voters.length - 1) break;
    await voter.page.getByText("Tu voto:").waitFor();
    for (const other of players) {
      await other.page.getByText(`${n + 1} de 3 votaron`).waitFor();
      if (other !== judged && !votes.has(other.name)) {
        assert(!(await appText(other.page)).includes("Tu voto:"), `${other.name} sees another vote`);
        await assertNoForeignSecrets(other, "during the vote");
      }
    }
  }
  return { judgedName: judged.name, votes };
}

async function assertReveal(players, name, hand, votes, points) {
  const saidOver = [...votes.values()].filter(Boolean).length * 2 > votes.size;
  const isOver = hand.total > 21;
  const handPoints = expectedHandPoints(hand, saidOver);
  for (const player of players) {
    const reveal = player.page.locator('[aria-label="Mano revelada"]');
    await reveal.locator(".spotlight-title", { hasText: name }).waitFor();
    const card = await reveal.locator(".is-hole").getAttribute("aria-label");
    assert(card.startsWith(hand.label), `${player.name}: wrong revealed card for ${name}`);
    const text = await reveal.innerText();
    assert(text.includes(`Total real ${hand.total}`), `${player.name}: wrong total for ${name}`);
    assert(text.includes(`Mano ${signed(handPoints)} pts`), `${name}: expected ${handPoints} pts, got ${text}`);
    assert(text.includes(isOver ? "Se pasó" : "No se pasó"), `${name}: wrong over badge`);
    for (const [voter, over] of votes) {
      const row = player.page.locator(".veintiuno-hand-row", { hasText: "Dijo:" }).filter({ hasText: voter });
      const expected = over === isOver ? "Acertó · +2" : "Falló · 0";
      assert((await row.innerText()).includes(expected), `${voter}: expected "${expected}"`);
    }
  }
  points.set(name, points.get(name) + handPoints);
  for (const [voter, over] of votes) {
    if (over === isOver) points.set(voter, points.get(voter) + 2);
  }
}

async function playResolution(players, hands) {
  const points = new Map(NAMES.map((name) => [name, 0]));
  let votedHands = 0;
  const resolved = new Set();
  for (let i = 1; i <= players.length; i += 1) {
    const stage = await waitForHand(players[0].page, i, players.length);
    await Promise.all(players.map((p) => p.page.getByText(`Jugador ${i} de ${players.length}`).waitFor()));
    let name = stage.name;
    let votes = new Map();
    if (stage.stage === "voting") {
      const judged = await findJudged(players);
      await assertOwnHands(players, hands, resolved, judged.name);
      ({ judgedName: name, votes } = await playVote(players, hands.get(judged.name), votedHands === 0));
      votedHands += 1;
    }
    const hand = hands.get(name);
    const votable = hand.visible >= 12 && hand.visible <= 20;
    assert(votable === (stage.stage === "voting"), `${name}: visible ${hand.visible} went to ${stage.stage}`);
    await assertReveal(players, name, hand, votes, points);
    resolved.add(name);
    await assertOwnHands(players, hands, resolved, name);
  }
  return { points, votedHands };
}

async function assertResults(players, points, roomScores) {
  for (const player of players) {
    await player.page.getByRole("heading", { name: "Fin de la partida" }).waitFor({ timeout: 20000 });
    for (const [name, matchPoints] of points) {
      const row = player.page.locator(".match-results-row", { hasText: name });
      const delta = Number.parseInt(await row.locator(".match-results-delta").textContent(), 10);
      const total = await row.locator(".match-results-total").textContent();
      assert(delta === matchPoints, `${name}: match points ${delta}, expected ${matchPoints}`);
      assert(total === `Total: ${roomScores.get(name)} pts`, `${name}: room total "${total}"`);
    }
  }
}

async function assertRoomScores(players, roomScores) {
  const [host, guest] = players;
  await host.page.getByRole("button", { name: "Volver a la sala de espera" }).click();
  await guest.page.locator(".room-code-big").waitFor();
  await guest.page.getByRole("button", { name: "Puntajes" }).click();
  for (const [name, score] of roomScores) {
    const row = guest.page.locator(".scoreboard-row", { has: guest.page.getByText(name, { exact: true }) });
    const shown = await row.locator(".points-total").textContent();
    assert(shown === `${score} pts`, `${name}: scoreboard ${shown}, expected ${score} pts`);
  }
}

/** Replays on the rare deal where no hand lands in the voting range. */
async function playUntilVoted(players) {
  const roomScores = new Map(NAMES.map((name) => [name, 0]));
  await startMatch(players);
  for (let match = 1; match <= MAX_MATCHES; match += 1) {
    const hands = await playDrawing(players);
    const { points, votedHands } = await playResolution(players, hands);
    for (const [name, value] of points) roomScores.set(name, roomScores.get(name) + value);
    await assertResults(players, points, roomScores);
    if (votedHands > 0) return { roomScores, votedHands };
    await players[0].page.getByRole("button", { name: "Nueva partida" }).click();
    await Promise.all(players.map((p) => p.page.locator('[aria-label="Tu mano"]').waitFor()));
  }
  throw new Error(`No voted hand in ${MAX_MATCHES} matches`);
}

async function runScenario(browser, engine, baseUrl) {
  const players = [];
  for (const name of NAMES) {
    const context = await browser.newContext(engine.contextOptions);
    players.push({ name, context, page: await context.newPage() });
  }
  try {
    await openVeintiunoConfig(players, baseUrl);
    await setShortMatch(players[0]);
    const { roomScores, votedHands } = await playUntilVoted(players);
    await assertRoomScores(players, roomScores);
    const scores = [...roomScores].map(([n, s]) => `${n}=${s}`).join(" ");
    console.log(`PASS ${engine.name}/veintiuno-round (${votedHands} voted hands; ${scores})`);
  } finally {
    await Promise.all(players.map((p) => p.context.close()));
  }
}

async function main() {
  const server = await startServerIfNeeded();
  let failed = false;
  try {
    for (const engine of resolveSelectedEngines()) {
      const browser = await engine.launcher.launch();
      try {
        await runScenario(browser, engine, server.baseUrl);
        await runOfflineScenario(browser, engine, server.baseUrl);
      } catch (err) {
        failed = true;
        console.error(`FAIL ${engine.name}/veintiuno: ${err.message.split("\n").slice(0, 4).join(" | ")}`);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.stop();
  }
  process.exit(failed ? 1 : 0);
}

main();
