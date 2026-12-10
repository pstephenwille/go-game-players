import { expect, test } from "vitest";
import { startPlayersApi } from "./support/players-api.ts";

test("a token without a Player id is unauthenticated", async () => {
  const api = await startPlayersApi();

  const reply = await api.createChallengeWithoutPlayerId();

  expect(reply.status).toBe(401);
  expect(reply.body.code).toBe("unauthenticated");
});
