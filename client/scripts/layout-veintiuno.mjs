import { joinPlayer } from "./layout-common.mjs";
import { verifyScreen } from "./layout-helpers.mjs";
import {
  VOTE_NOT_OVER,
  VOTE_OVER,
  castVote,
  drawToVoteRange,
  findJudged,
  openVeintiunoConfig,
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

async function assertActionsReachable(page, where) {
  const viewport = page.viewportSize();
  for (const label of ["Otra", "Me planto"]) {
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

async function runDrawing(runCtx, players, spectator, baseUrl, code) {
  const [ana, ...others] = players;
  const drawers = others.slice(0, 6);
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
  await Promise.all(players.map((p) => stand(p.page)));
}

async function captureVoting(runCtx, players, spectator) {
  const judged = await findJudged(players);
  const voters = players.filter((p) => p !== judged);
  await castVote(voters[0].page, VOTE_OVER);
  await voters[1].page.getByText("1 de 7 votaron").waitFor();
  await verify(runCtx, voters[1].page, "veintiuno-04-voting");
  await voters[1].page.getByRole("button", { name: /^Ver todos/ }).click();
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
    if (hand.stage === "reveal") continue;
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
      revealDone = true;
    }
  }
  if (!votingDone) throw new Error("No hand reached a vote with seven drawing players");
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
  } finally {
    await Promise.all([...players, spectator].map((p) => p.context.close()));
  }
}
