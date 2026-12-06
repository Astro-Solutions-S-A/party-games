import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveServerEndpoint } from "./endpoint.ts";

const https = {
  protocol: "https:",
  hostname: "party.example.com",
  origin: "https://party.example.com",
};
const http = {
  protocol: "http:",
  hostname: "localhost",
  origin: "http://localhost:8080",
};

describe("resolveServerEndpoint", () => {
  it("uses the page origin in production (https -> wss, http -> ws)", () => {
    assert.equal(
      resolveServerEndpoint({ configured: undefined, isDev: false, location: https }),
      "https://party.example.com",
    );
    assert.equal(
      resolveServerEndpoint({ configured: "", isDev: false, location: http }),
      "http://localhost:8080",
    );
  });

  it("uses the dev server port in development", () => {
    assert.equal(
      resolveServerEndpoint({ configured: undefined, isDev: true, location: http }),
      "http://localhost:2567",
    );
  });

  it("prefers an explicit VITE_SERVER_URL", () => {
    assert.equal(
      resolveServerEndpoint({ configured: " https://x.test ", isDev: false, location: https }),
      "https://x.test",
    );
  });
});
