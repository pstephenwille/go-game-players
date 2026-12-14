import { randomUUID } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import {
  createdChallengeId,
  FIRST_CREATED_AT,
  type PlayersApi,
  startPlayersApi,
} from "./support/players-api.ts";

const creator = randomUUID();
const stranger = randomUUID();

let api: PlayersApi;

beforeEach(async () => {
  api = await startPlayersApi();
});

test("the Player who created a pending Challenge reads it", async () => {
  const challengeId = await createdChallengeId(api, creator);

  const reply = await api.readChallenge(creator, challengeId);

  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({
    challengeId,
    status: "pending",
    boardSize: 19,
    creatorPlayerId: creator,
    createdAt: FIRST_CREATED_AT,
  });
});

test("a friend with the link reads a pending Challenge before accepting", async () => {
  const challengeId = await createdChallengeId(api, creator, 13);

  const reply = await api.readChallenge(stranger, challengeId);

  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({
    challengeId,
    status: "pending",
    boardSize: 13,
    creatorPlayerId: creator,
    createdAt: FIRST_CREATED_AT,
  });
});

test("a Challenge that does not exist is not found", async () => {
  const reply = await api.readChallenge(creator, randomUUID());

  expect(reply.status).toBe(404);
  expect(reply.body.code).toBe("challenge-not-found");
});

test("an id that is not a UUID is not found", async () => {
  const reply = await api.readChallenge(creator, "not-a-uuid");

  expect(reply.status).toBe(404);
  expect(reply.body.code).toBe("challenge-not-found");
});
