import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { createdChallengeId, startPlayersApi } from "./support/players-api.ts";

test("a Player creates a pending Challenge", async () => {
  const api = await startPlayersApi();

  const reply = await api.createChallenge(randomUUID());

  expect(reply.status).toBe(201);
  expect(reply.body).toMatchObject({ status: "pending" });
});

test("each Challenge has its own id", async () => {
  const api = await startPlayersApi();
  const playerId = randomUUID();

  const first = await createdChallengeId(api, playerId);
  const second = await createdChallengeId(api, playerId);

  expect(first).not.toBe(second);
});
