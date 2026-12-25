import { joinPlayer } from "./layout-common.mjs";
import { verifyScreen } from "./layout-helpers.mjs";
import {
  VOTE_NOT_OVER,
  VOTE_OVER,
  assertAtTop,
  castVote,
  doubleTapDraw,
  drawToVoteRange,
  findJudged,
  openVeintiunoConfig,
  ownHand,
  scrollToBottom,
  setShortMatch,
  stand,
  startMatch,
  visibleSum,
  waitForHand,
} from "./veintiuno-driver.mjs";

const NAMES = ["Ana", "Bruno", "Carla", "Dani", "Elena", "Fran", "Gaby", "Maximiliano"];
const OPTS = { expectHeader: true };

/**
 * The root clips horizontal overflow, so scrollWidth alone cannot reveal it:
 * every element must also stay inside the gutters (content) or the viewport (header).
 */
async function assertNoClippedContent(runCtx, page, name) {
  const offenders = await page.evaluate(() => {
    const content = document.querySelector("[data-app-shell-content]");
    const box = content.getBoundingClientRect();
    const outside = (selector, left, right) =>
      [...document.querySelectorAll(selector)]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && (r.left < left - 1 || r.right > right + 1);
        })
        .map((el) => `${el.tagName}.${el.className}`);
    return [
      ...outside("[data-app-shell-content] *", box.left, box.right),
      ...outside(".app-shell-header *", 0, window.innerWidth),
    ].slice(0, 5);
  });
  if (offenders.length === 0) return;
  const message = `[${runCtx.engine}] ${name}: elements outside the gutter: ${offenders.join(", ")}`;
  console.error(`FAIL ${message}`);
  runCtx.failures.push(message);
}

async function verify(runCtx, page, name) {
  await verifyScreen(runCtx, page, name, OPTS);
  await assertNoClippedContent(runCtx, page, name);
}

async function assertActionsReachable(page, where, labels = ["Otra", "Me planto"]) {
  const viewport = page.viewportSize();
  for (const label of labels) {
    const box = await page.getByRole("button", { name: label, exact: true }).boundingBox();
    if (!box || box.y < 0 || box.y + box.height > viewport.height + 1) {
      throw new Error(`"${label}" outside the viewport ${where}: ${JSON.stringify(box)}`);
    }
  }
}

/** The sticky action bar must not change how the shared room header scrolls. */
async function checkDrawingScroll(runCtx, page) {
  // The host started the match from the bottom of the config screen.
  const scrollY = await page.evaluate(() => window.scrollY);
  const hand = await page.getByRole("heading", { name: "Tu mano" }).boundingBox();
  const { height } = page.viewportSize();
  if (scrollY !== 0 || !hand || hand.y < 0 || hand.y + hand.height > height) {
    throw new Error(`Drawing opened mid-page: scrollY=${scrollY}, "Tu mano"=${JSON.stringify(hand)}`);
  }
  await assertActionsReachable(page, "without scrolling");
  await page.screenshot({ path: `${runCtx.outDir}/veintiuno-02a-drawing-8p-viewport.png` });
  const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (const y of [Math.round(max / 2), max]) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
    await assertActionsReachable(page, `at scroll ${y}/${max}`);
    const headerTop = await page.evaluate(
      () => document.querySelector(".app-shell-header").getBoundingClientRect().top,
    );
    if (Math.abs(headerTop + y) > 1) {
      throw new Error(`Room header scrolls differently here: top=${headerTop} at scroll ${y}`);
    }
    if (y !== max) {
      await page.screenshot({ path: `${runCtx.outDir}/veintiuno-02b-drawing-8p-scrolled.png` });
    }
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
}

/** A further tap after a double tap draws again; a player who went over cannot, so try the next. */
async function checkRepeatedDraws(drawers) {
  for (const player of drawers) {
    await doubleTapDraw(player.page);
    if (await player.page.getByRole("button", { name: "Otra", exact: true }).isEnabled()) {
      await doubleTapDraw(player.page);
      return;
    }
  }
  throw new Error("Every drawer went over with one card");
}

/** Other players' moves must not move the viewer's page. */
async function assertScrollKept(page, act, where) {
  const before = await scrollToBottom(page);
  await act();
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => window.scrollY);
  if (Math.abs(after - before) > 1) throw new Error(`Scroll moved ${where}: ${before} -> ${after}`);
}

/** Best effort: a short reveal has nowhere to scroll. */
async function pushDown(page) {
  await page.evaluate(() =>
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }),
  );
}

async function assertNoOwnHand(page, who) {
  if ((await ownHand(page).count()) !== 0) throw new Error(`${who} sees a compact own hand`);
}

async function runDrawing(runCtx, players, spectator, baseUrl, code) {
  const [ana, ...others] = players;
  const drawers = others.slice(0, 6);
  await checkRepeatedDraws(drawers);
  await Promise.all(drawers.map((p) => drawToVoteRange(p.page)));
  await verify(runCtx, ana.page, "veintiuno-02-drawing-8p");
  await checkDrawingScroll(runCtx, ana.page);

  await joinPlayer(spectator.page, baseUrl, spectator.name, code, ".match-bar");
  await spectator.page.getByText("Espectador:").waitFor();
  if ((await spectator.page.getByRole("button", { name: "Otra", exact: true }).count()) !== 0) {
    throw new Error("Spectator can draw");
  }
  await verify(runCtx, spectator.page, "veintiuno-03-spectator-drawing");

  const sums = await Promise.all(players.map((p) => visibleSum(p.page)));
  if (!sums.some((s) => s >= 12 && s <= 20)) console.log("No voted hand this deal");
  await assertScrollKept(ana.page, () => stand(drawers[0].page), "while another player stood");
  await Promise.all(players.filter((p) => p !== drawers[0]).map((p) => stand(p.page)));
}

async function captureVoting(runCtx, players, spectator) {
  const judged = await findJudged(players);
  const others = players.filter((p) => p !== judged);
  // voters[1] must still be waiting for their own reveal, to measure the compact hand.
  const owns = await Promise.all(others.map((p) => ownHand(p.page).count()));
  const waiting = others[owns.indexOf(1)];
  if (!waiting) throw new Error("No voter with an unresolved hand in the first vote");
  const rest = others.filter((p) => p !== waiting);
  const voters = [rest[0], waiting, ...rest.slice(1)];
  await verify(runCtx, waiting.page, "veintiuno-04-voting");
  await assertAtTop(waiting.page, "Voting");
  await assertActionsReachable(waiting.page, "while voting", [VOTE_OVER, VOTE_NOT_OVER]);
  await assertNoOwnHand(judged.page, "The judged player");
  await assertNoOwnHand(spectator.page, "The spectator");
  await voters[1].page.getByRole("button", { name: /^Ver todos/ }).click();
  await assertScrollKept(voters[1].page, () => castVote(voters[0].page, VOTE_OVER), "on a vote");
  await voters[1].page.getByText("1 de 7 votaron").waitFor();
  await verify(runCtx, voters[1].page, "veintiuno-04b-voting-board");
  await voters[1].page.getByRole("button", { name: /^Ver todos/ }).click();
  await verify(runCtx, voters[0].page, "veintiuno-04c-voted");
  if ((await judged.page.getByRole("button", { name: VOTE_OVER, exact: true }).count()) !== 0) {
    throw new Error("Judged player has vote buttons");
  }
  await verify(runCtx, judged.page, "veintiuno-05-judged");
  await verify(runCtx, spectator.page, "veintiuno-06-spectator-voting");
  return voters.slice(1);
}

async function runResolution(runCtx, players, spectator) {
  const count = players.length;
  let votingDone = false;
  let revealDone = false;
  for (let i = 1; i <= count; i += 1) {
    const hand = await waitForHand(players[0].page, i, count);
    await assertAtTop(players[0].page, `Hand ${i} (${hand.stage})`);
    if (hand.stage === "reveal") {
      await pushDown(players[0].page);
      continue;
    }
    let voters;
    if (!votingDone) {
      await Promise.all(players.map((p) => p.page.getByText(/votaron$/).waitFor()));
      voters = await captureVoting(runCtx, players, spectator);
    } else {
      const judged = await findJudged(players);
      voters = players.filter((p) => p !== judged);
    }
    votingDone = true;
    await Promise.all(voters.map((p, n) => castVote(p.page, n % 2 ? VOTE_NOT_OVER : VOTE_OVER)));
    if (!revealDone) {
      await players[0].page.locator('[aria-label="Mano revelada"]').waitFor();
      await verify(runCtx, players[0].page, "veintiuno-07-reveal");
      await assertNoOwnHand(spectator.page, "The spectator");
      revealDone = true;
    }
    await players[0].page.locator('[aria-label="Mano revelada"]').waitFor();
    await pushDown(players[0].page);
  }
  if (!votingDone) throw new Error("No hand reached a vote with seven drawing players");
}

/** A second match where nobody draws: every hand is revealed without a vote, back to back. */
async function checkConsecutiveReveals(runCtx, players) {
  await players[0].page.getByRole("button", { name: "Nueva partida" }).click();
  await Promise.all(players.map((p) => p.page.locator('[aria-label="Tu mano"]').waitFor()));
  await Promise.all(players.map((p) => stand(p.page)));
  const first = await waitForHand(players[0].page, 1, players.length);
  if (first.stage !== "reveal") throw new Error("A single visible card opened a vote");
  const viewer = players.find((p) => p.name !== first.name);
  await ownHand(viewer.page).waitFor({ timeout: 3000 });
  await verify(runCtx, viewer.page, "veintiuno-10-reveal-waiting");
  // With the board open there is surely somewhere to scroll.
  await viewer.page.getByRole("button", { name: /^Ver todos/ }).click();
  await scrollToBottom(viewer.page);
  const second = await waitForHand(viewer.page, 2, players.length);
  if (second.stage !== "reveal") throw new Error("A single visible card opened a vote");
  await assertAtTop(viewer.page, "The second reveal in a row");
}

export async function runVeintiunoFlow(runCtx, _unusedPlayers, baseUrl) {
  const players = [];
  for (const name of NAMES) players.push(await runCtx.newPlayer(name));
  const spectator = await runCtx.newPlayer("Zoe");
  try {
    const [host, guest] = players;
    const code = await openVeintiunoConfig(players, baseUrl);
    await verify(runCtx, host.page, "veintiuno-01-config");
    await verify(runCtx, guest.page, "veintiuno-01b-config-guest");
    await setShortMatch(host);
    await startMatch(players);
    await runDrawing(runCtx, players, spectator, baseUrl, code);
    await runResolution(runCtx, players, spectator);

    await host.page.getByText("Fin de la partida").waitFor({ timeout: 20000 });
    await verify(runCtx, host.page, "veintiuno-08-results");
    await host.page.getByRole("button", { name: "Reglas y puntos" }).click();
    await verify(runCtx, host.page, "veintiuno-08b-results-rules");
    await verify(runCtx, spectator.page, "veintiuno-09-spectator-results");
    // Gone before the next deal, so it stays at 8 participants.
    await spectator.context.close();
    await host.page.waitForTimeout(500);
    await checkConsecutiveReveals(runCtx, players);
  } finally {
    await Promise.all([...players, spectator].map((p) => p.context.close()));
  }
}
