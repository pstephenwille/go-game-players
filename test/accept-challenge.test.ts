import { randomUUID } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import {
  CLOCK_STEP_MILLISECONDS,
  createdChallengeId,
  FIRST_CREATED_AT,
  type PlayersApi,
  startPlayersApi,
} from "./support/players-api.ts";

const RIVAL_COUNT = 10;
const creator = randomUUID();
const friend = randomUUID();
const thirdPlayer = randomUUID();

let api: PlayersApi;
let challengeId: string;

beforeEach(async () => {
  api = await startPlayersApi();
  challengeId = await createdChallengeId(api, creator);
});

test("the first other Player to accept joins a new Game", async () => {
  const reply = await api.acceptChallenge(friend, challengeId);

  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({
    challengeId,
    status: "accepted",
    boardSize: 19,
    gameId: expect.any(String),
    color: "white",
  });
});

test("accepting records that the Game started then", async () => {
  await api.acceptChallenge(friend, challengeId);

  const acceptedOneClockStepAfterCreation = new Date(
    Date.parse(FIRST_CREATED_AT) + CLOCK_STEP_MILLISECONDS,
  ).toISOString();
  expect(await api.readStoredChallenge(challengeId)).toMatchObject({
    status: "accepted",
    gameStartedAt: acceptedOneClockStepAfterCreation,
  });
});

test("accepting again keeps the time the Game started", async () => {
  await api.acceptChallenge(friend, challengeId);
  const firstAcceptance = await api.readStoredChallenge(challengeId);

  await api.acceptChallenge(friend, challengeId);

  expect(await api.readStoredChallenge(challengeId)).toEqual(firstAcceptance);
});

test("accepting again gives the same Game and Color", async () => {
  const first = await api.acceptChallenge(friend, challengeId);

  const second = await api.acceptChallenge(friend, challengeId);

  expect(second).toEqual(first);
});

test("accepting twice at once gives the same Game and Color", async () => {
  const [first, second] = await Promise.all([
    api.acceptChallenge(friend, challengeId),
    api.acceptChallenge(friend, challengeId),
  ]);

  expect(first.status).toBe(200);
  expect(second).toEqual(first);
});

test("when many Players accept at once, only one joins", async () => {
  const rivals = Array.from({ length: RIVAL_COUNT }, () => randomUUID());

  const replies = await Promise.all(
    rivals.map((rival) => api.acceptChallenge(rival, challengeId)),
  );

  const rejected = replies.filter((reply) => reply.status !== 200);
  expect(rejected).toHaveLength(RIVAL_COUNT - 1);
  for (const reply of rejected) {
    expect(reply.body.code).toBe("challenge-already-accepted");
  }
});

test("a third Player cannot accept an accepted Challenge", async () => {
  await api.acceptChallenge(friend, challengeId);

  const reply = await api.acceptChallenge(thirdPlayer, challengeId);

  expect(reply.status).toBe(409);
  expect(reply.body.code).toBe("challenge-already-accepted");
});

test("a Player cannot accept their own pending Challenge", async () => {
  const reply = await api.acceptChallenge(creator, challengeId);

  expect(reply.status).toBe(409);
  expect(reply.body.code).toBe("own-challenge");
});

test("a Player cannot accept their own accepted Challenge", async () => {
  await api.acceptChallenge(friend, challengeId);

  const reply = await api.acceptChallenge(creator, challengeId);

  expect(reply.status).toBe(409);
  expect(reply.body.code).toBe("own-challenge");
});

test.each([
  ["that does not exist", randomUUID()],
  ["whose id is not a UUID", "not-a-uuid"],
])("a Challenge %s is not found", async (_reason, unknownId) => {
  const reply = await api.acceptChallenge(friend, unknownId);

  expect(reply.status).toBe(404);
  expect(reply.body.code).toBe("challenge-not-found");
});

test("each Player reads the same Game and their own Color", async () => {
  await api.acceptChallenge(friend, challengeId);

  const creatorView = (await api.readChallenge(creator, challengeId)).body;
  const friendView = (await api.readChallenge(friend, challengeId)).body;

  expect(creatorView).toMatchObject({ status: "accepted", color: "black" });
  expect(friendView).toEqual({ ...creatorView, color: "white" });
});

test("any other Player cannot read an accepted Challenge", async () => {
  await api.acceptChallenge(friend, challengeId);

  const reply = await api.readChallenge(thirdPlayer, challengeId);

  expect(reply.status).toBe(403);
  expect(reply.body.code).toBe("not-your-challenge");
});

test("the accepting Player plays Black when the creator plays White", async () => {
  const whiteCreatorApi = await startPlayersApi({ creatorColor: "white" });
  const whiteChallengeId = await createdChallengeId(whiteCreatorApi, creator);

  const reply = await whiteCreatorApi.acceptChallenge(friend, whiteChallengeId);

  expect(reply.body.color).toBe("black");
});
