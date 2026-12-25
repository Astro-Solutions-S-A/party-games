// Shared '21 Mentiroso' browser helpers for the layout and e2e checks.
// Cards are random, so every step is driven by what the page shows.
import { createRoomAs, joinPlayer } from "./layout-common.mjs";

export const GAME_LABEL = "21 Mentiroso";
export const VOTE_OVER = "Se pasó";
export const VOTE_NOT_OVER = "No se pasó";

const hand = (page) => page.locator('[aria-label="Tu mano"]');

export async function openVeintiunoConfig(players, baseUrl) {
  const [host, ...others] = players;
  const code = await createRoomAs(host.page, baseUrl, host.name);
  await Promise.all(others.map((p) => joinPlayer(p.page, baseUrl, p.name, code)));
  await host.page.getByText(`${players.length} conectados`).waitFor();
  await host.page.locator(".game-card", { hasText: GAME_LABEL }).click();
  await host.page.locator(".game-card.is-selected", { hasText: GAME_LABEL }).waitFor();
  await host.page.getByRole("button", { name: "Empezar partida" }).click();
  await host.page.getByText("Configuración de la partida").waitFor();
  return code;
}

/** One round and the longest clocks, so no step depends on a timeout. */
export async function setShortMatch(host) {
  const fields = [
    ["veintiuno-rounds", "1"],
    ["veintiuno-draw-seconds", "60"],
    ["veintiuno-vote-seconds", "30"],
  ];
  for (const [id, value] of fields) {
    await host.page.locator(`#${id}`).fill(value);
    await host.page.waitForFunction(
      ([sel, expected]) => document.querySelector(sel)?.value === expected,
      [`#${id}`, value],
    );
  }
}

export async function startMatch(players) {
  await players[0].page.getByRole("button", { name: "Comenzar partida" }).click();
  await Promise.all(players.map((p) => hand(p.page).waitFor()));
}

export async function visibleSum(page) {
  return Number(await hand(page).locator(".veintiuno-sum strong").textContent());
}

async function drawOne(page) {
  const before = await hand(page).locator(".veintiuno-card").count();
  await page.getByRole("button", { name: "Otra", exact: true }).click();
  await page.waitForFunction(
    (n) => document.querySelectorAll('[aria-label="Tu mano"] .veintiuno-card').length > n,
    before,
  );
  // The private total travels in its own message.
  await page.waitForTimeout(150);
}

/** Draws until the visible sum reaches 12; it ends in 12-21, never over in private. */
export async function drawToVoteRange(page) {
  while ((await visibleSum(page)) < 12) await drawOne(page);
}

/** Draws until the game blocks "Otra": the hand is then over 21 for sure. */
export async function drawUntilOver(page) {
  const otra = page.getByRole("button", { name: "Otra", exact: true });
  while (await otra.isEnabled()) await drawOne(page);
  await page.getByText("Te pasaste de 21. Solo tú lo ves").waitFor();
}

export async function stand(page) {
  await page.getByRole("button", { name: "Me planto" }).click();
}

/** The owner's secrets as their own page shows them. */
export async function readOwnSecret(page) {
  const card = hand(page).locator(".veintiuno-card.is-hole");
  await card.waitFor();
  const label = (await card.getAttribute("aria-label")).split(",")[0];
  const total = Number(await hand(page).locator(".veintiuno-total strong").textContent());
  return { label, total };
}

/** Waits for hand `index` of `count` and says whether it is voting or revealing. */
export async function waitForHand(page, index, count) {
  await page.getByText(`Jugador ${index} de ${count}`, { exact: true }).waitFor({ timeout: 45000 });
  const reveal = page.locator('[aria-label="Mano revelada"]');
  const voting = page.getByText(/^\d+ de \d+ votaron$/);
  await reveal.or(voting).first().waitFor();
  if (await reveal.isVisible()) return { stage: "reveal", name: await spotlightTitle(page) };
  return { stage: "voting" };
}

export async function spotlightTitle(page) {
  return (await page.locator("[data-turn-spotlight] .spotlight-title").textContent()).trim();
}

export async function findJudged(players) {
  for (const player of players) {
    if (await player.page.getByText("La mesa vota sobre ti").isVisible()) return player;
  }
  throw new Error("Judged player not found");
}

export async function castVote(page, vote) {
  await page.getByRole("button", { name: vote, exact: true }).click();
}
