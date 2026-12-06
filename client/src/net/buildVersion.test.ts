import assert from "node:assert/strict";
import { test } from "node:test";
import { reloadIfBuildMismatch, shouldReloadForBuild } from "./buildVersion.ts";

function harness(clientId: string, serverId: string | null, isDev = false) {
  const store = new Map<string, string>();
  let reloads = 0;
  const run = () =>
    reloadIfBuildMismatch({
      clientBuildId: clientId,
      isDev,
      fetchServerBuildId: async () => serverId,
      storage: {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => void store.set(k, v),
        removeItem: (k) => void store.delete(k),
      },
      reload: () => void reloads++,
    });
  return { run, reloads: () => reloads, store };
}

test("comparison", () => {
  assert.equal(shouldReloadForBuild("a", "b", null), true);
  assert.equal(shouldReloadForBuild("a", "a", null), false);
  assert.equal(shouldReloadForBuild("a", null, null), false);
  assert.equal(shouldReloadForBuild("a", "b", "b"), false);
  assert.equal(shouldReloadForBuild("a", "c", "b"), true);
  assert.equal(shouldReloadForBuild("a", "b", null, true), false);
});

test("mismatch reloads once, then the loop guard stops it", async () => {
  const h = harness("old", "new");
  assert.equal(await h.run(), true);
  assert.equal(await h.run(), false);
  assert.equal(h.reloads(), 1);
});

test("matching ids clear the marker and never reload", async () => {
  const h = harness("new", "new");
  h.store.set("party_games_build_reload_v1", "new");
  assert.equal(await h.run(), false);
  assert.equal(h.store.size, 0);
  assert.equal(h.reloads(), 0);
});

test("dev mode and unknown server id never reload", async () => {
  assert.equal(await harness("old", "new", true).run(), false);
  assert.equal(await harness("old", null).run(), false);
});

test("fetch failure does not reload", async () => {
  const r = await reloadIfBuildMismatch({
    clientBuildId: "a",
    isDev: false,
    fetchServerBuildId: async () => {
      throw new Error("offline");
    },
    storage: { getItem: () => null, setItem() {}, removeItem() {} },
    reload: () => assert.fail("must not reload"),
  });
  assert.equal(r, false);
});
