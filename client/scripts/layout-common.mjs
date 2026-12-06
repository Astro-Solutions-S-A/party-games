export async function joinPlayer(page, baseUrl, name, roomCode, readySelector = ".room-code-big") {
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "Unirse a sala" }).click();
  await page.locator("#player-name-input").fill(name);
  await page.locator("#room-code-input").fill(roomCode);
  await page.getByRole("button", { name: "Unirse a sala" }).click();
  await page.locator(readySelector).waitFor({ state: "visible" });
}

export async function createRoomAs(page, baseUrl, name) {
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Party Games" }).waitFor();
  await page.locator("#player-name-input").fill(name);
  await page.getByRole("button", { name: "Crear sala" }).click();
  await page.locator(".room-code-big").waitFor({ state: "visible" });
  return (await page.locator(".room-code-big").textContent()).trim();
}
