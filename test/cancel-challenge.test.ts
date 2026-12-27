import { randomUUID } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import { cancelChallenge } from "../src/cancel-challenge.ts";
import { ChallengeStore } from "../src/challenge-store.ts";
import { justBeforeNext } from "./support/database-trouble.ts";
import {
  createdChallengeId,
  type PlayersApi,
  startPlayersApi,
} from "./support/players-api.ts";
import { connectToDynamoDbLocal, createTable } from "./support/tables.ts";

const RACE_ROUNDS = 20;
const creator = randomUUID();
const friend = randomUUID();

let api: PlayersApi;
let challengeId: string;

beforeEach(async () => {
  api = await startPlayersApi();
  challengeId = await createdChallengeId(api, creator);
});

test("the creator cancels their Pending Challenge, which is then not found", async () => {
  const reply = await api.cancelChallenge(creator, challengeId);

  expect(reply.status).toBe(204);
  const read = await api.readChallenge(creator, challengeId);
  expect(read.status).toBe(404);
  expect(read.body.code).toBe("challenge-not-found");
});

test("a canceled Challenge cannot be accepted", async () => {
  await api.cancelChallenge(creator, challengeId);

  const reply = await api.acceptChallenge(friend, challengeId);

  expect(reply.status).toBe(404);
  expect(reply.body.code).toBe("challenge-not-found");
});

test("a canceled Challenge leaves the creator's Pending Challenges", async () => {
  const kept = await createdChallengeId(api, creator);

  await api.cancelChallenge(creator, challengeId);

  const listed = await api.listPendingChallenges(creator);
  expect(
    listed.body.challenges?.map((challenge) => challenge.challengeId),
  ).toEqual([kept]);
});

test("a Player cannot cancel someone else's Challenge, which stays pending", async () => {
  const reply = await api.cancelChallenge(friend, challengeId);

  expect(reply.status).toBe(403);
  expect(reply.body.code).toBe("not-your-challenge");
  const read = await api.readChallenge(friend, challengeId);
  expect(read.body.status).toBe("pending");
});

test("an accepted Challenge cannot be canceled, and its Game stands", async () => {
  const accepted = await api.acceptChallenge(friend, challengeId);

  const reply = await api.cancelChallenge(creator, challengeId);

  expect(reply.status).toBe(409);
  expect(reply.body.code).toBe("challenge-already-accepted");
  const read = await api.readChallenge(creator, challengeId);
  expect(read.body.gameId).toBe(accepted.body.gameId);
});

test.each([
  ["does not exist", () => randomUUID()],
  ["is not a UUID", () => "not-a-uuid"],
])("canceling a Challenge that %s is not found", async (_case, unknownId) => {
  const reply = await api.cancelChallenge(creator, unknownId());

  expect(reply.status).toBe(404);
  expect(reply.body.code).toBe("challenge-not-found");
});

test("canceling a Challenge twice finds nothing the second time", async () => {
  await api.cancelChallenge(creator, challengeId);

  const reply = await api.cancelChallenge(creator, challengeId);

  expect(reply.status).toBe(404);
  expect(reply.body.code).toBe("challenge-not-found");
});

test("when the creator cancels a Challenge in two tabs at once, the tab that comes second finds nothing", async () => {
  const database = connectToDynamoDbLocal();
  const tableName = await createTable(database, "challengeId");
  const secondTab = new ChallengeStore(database, tableName);
  const firstTab = new ChallengeStore(connectToDynamoDbLocal(), tableName);
  await firstTab.add({
    challengeId,
    status: "pending",
    creatorPlayerId: creator,
    boardSize: 9,
    createdAt: "2026-12-14T09:00:00.000Z",
  });
  justBeforeNext(database, "DeleteItemCommand", () =>
    cancelChallenge(firstTab, challengeId, creator),
  );

  await expect(
    cancelChallenge(secondTab, challengeId, creator),
  ).rejects.toMatchObject({ code: "challenge-not-found" });
});

test("a cancel and an acceptance at the same moment never both succeed", async () => {
  for (let round = 0; round < RACE_ROUNDS; round += 1) {
    const racedId = await createdChallengeId(api, creator);

    const [canceled, accepted] = await Promise.all([
      api.cancelChallenge(creator, racedId),
      api.acceptChallenge(friend, racedId),
    ]);

    const outcome = [canceled.status, accepted.status];
    expect([
      [204, 404],
      [409, 200],
    ]).toContainEqual(outcome);
    if (accepted.status === 404) {
      expect(accepted.body.code).toBe("challenge-not-found");
    }
    if (canceled.status === 409) {
      expect(canceled.body.code).toBe("challenge-already-accepted");
    }
  }
});
