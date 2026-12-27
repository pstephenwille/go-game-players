import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import {
  createdChallengeId,
  FIRST_CREATED_AT,
  startPlayersApi,
} from "./support/players-api.ts";

test("a Player creates a pending Challenge on the Board Size they choose", async () => {
  const api = await startPlayersApi();
  const playerId = randomUUID();

  const reply = await api.createChallenge(playerId, { boardSize: 13 });

  expect(reply.status).toBe(201);
  expect(reply.body).toEqual({
    challengeId: expect.any(String),
    status: "pending",
    boardSize: 13,
    creatorPlayerId: playerId,
    createdAt: FIRST_CREATED_AT,
  });
});

test.each([
  ["a size with no Board", { boardSize: 7 }],
  ["a size written as text", { boardSize: "19" }],
  ["no size in the request", {}],
])("a Challenge on %s is rejected", async (_case, request) => {
  const api = await startPlayersApi();

  const reply = await api.createChallenge(randomUUID(), request);

  expect(reply.status).toBe(400);
  expect(reply.body.code).toBe("invalid-board-size");
});

test("a Challenge request with no body is rejected", async () => {
  const api = await startPlayersApi();

  const reply = await api.createChallenge(randomUUID());

  expect(reply.status).toBe(400);
  expect(reply.body.code).toBe("invalid-board-size");
});

test("a Challenge request that is not JSON is rejected", async () => {
  const api = await startPlayersApi();

  const reply = await api.sendChallengeBody(randomUUID(), "{boardSize");

  expect(reply.status).toBe(400);
  expect(reply.body.code).toBe("invalid-board-size");
});

test("a Challenge request that holds null is rejected", async () => {
  const api = await startPlayersApi();

  const reply = await api.sendChallengeBody(randomUUID(), "null");

  expect(reply.status).toBe(400);
  expect(reply.body.code).toBe("invalid-board-size");
});

test("each Challenge has its own id", async () => {
  const api = await startPlayersApi();
  const playerId = randomUUID();

  const first = await createdChallengeId(api, playerId);
  const second = await createdChallengeId(api, playerId);

  expect(first).not.toBe(second);
});
