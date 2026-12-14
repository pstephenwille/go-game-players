import { randomUUID } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import {
  CLOCK_STEP_MILLISECONDS,
  createdChallengeId,
  FIRST_CREATED_AT,
  type PlayersApi,
  type Reply,
  startPlayersApi,
} from "./support/players-api.ts";

const creator = randomUUID();

let api: PlayersApi;

beforeEach(async () => {
  api = await startPlayersApi();
});

function createdAtStep(step: number): string {
  return new Date(
    Date.parse(FIRST_CREATED_AT) + step * CLOCK_STEP_MILLISECONDS,
  ).toISOString();
}

test("a Player lists their Pending Challenges, newest first", async () => {
  const first = await createdChallengeId(api, creator, 9);
  const second = await createdChallengeId(api, creator, 13);
  const third = await createdChallengeId(api, creator, 19);

  const reply = await api.listPendingChallenges(creator);

  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({
    challenges: [
      {
        challengeId: third,
        status: "pending",
        boardSize: 19,
        creatorPlayerId: creator,
        createdAt: createdAtStep(2),
      },
      {
        challengeId: second,
        status: "pending",
        boardSize: 13,
        creatorPlayerId: creator,
        createdAt: createdAtStep(1),
      },
      {
        challengeId: first,
        status: "pending",
        boardSize: 9,
        creatorPlayerId: creator,
        createdAt: createdAtStep(0),
      },
    ],
  });
});

function listedIds(reply: Reply) {
  return reply.body.challenges?.map((challenge) => challenge.challengeId);
}

test("an accepted Challenge leaves the list and the others stay", async () => {
  const accepted = await createdChallengeId(api, creator);
  const stillPending = await createdChallengeId(api, creator);
  await api.acceptChallenge(randomUUID(), accepted);

  const reply = await api.listPendingChallenges(creator);

  expect(listedIds(reply)).toEqual([stillPending]);
});

test("another Player's Pending Challenges are not listed", async () => {
  const own = await createdChallengeId(api, creator);
  await createdChallengeId(api, randomUUID());

  const reply = await api.listPendingChallenges(creator);

  expect(listedIds(reply)).toEqual([own]);
});

test("a Player who has created no Challenge gets an empty list", async () => {
  const reply = await api.listPendingChallenges(randomUUID());

  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({ challenges: [] });
});

test("a Player whose Challenges were all accepted gets an empty list", async () => {
  const challengeId = await createdChallengeId(api, creator);
  await api.acceptChallenge(randomUUID(), challengeId);

  const reply = await api.listPendingChallenges(creator);

  expect(reply.body).toEqual({ challenges: [] });
});
