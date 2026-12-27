import { randomUUID } from "node:crypto";
import { ResourceNotFoundException } from "@aws-sdk/client-dynamodb";
import { describe, expect, test } from "vitest";
import { createApp } from "../src/app.ts";
import type { AcceptedChallenge } from "../src/challenge.ts";
import { ChallengeStore } from "../src/challenge-store.ts";
import { PlayerNameStore } from "../src/player-name-store.ts";
import { PlayerStore } from "../src/player-store.ts";
import type { PendingRematch } from "../src/rematch.ts";
import { RematchStore } from "../src/rematch-store.ts";
import { justBeforeNext } from "./support/database-trouble.ts";
import { connectToDynamoDbLocal, createTable } from "./support/tables.ts";

const MISSING_TABLE = "a-table-that-does-not-exist";
const ada = randomUUID();
const grace = randomUUID();

const offer: PendingRematch = {
  endedGameId: randomUUID(),
  challengeId: randomUUID(),
  status: "pending",
  creatorPlayerId: ada,
  opponentPlayerId: grace,
  boardSize: 9,
  createdAt: "2026-12-14T09:00:00.000Z",
};
const acceptance: AcceptedChallenge = {
  challengeId: offer.challengeId,
  status: "accepted",
  creatorPlayerId: ada,
  acceptorPlayerId: grace,
  boardSize: 9,
  gameId: randomUUID(),
  blackPlayerId: ada,
  whitePlayerId: grace,
  gameStartedAt: "2026-12-14T09:05:00.000Z",
};

describe("When the database fails while saving what a Player did, it is an error, and never mistaken for another Player acting first", () => {
  const database = connectToDynamoDbLocal();
  const challenges = new ChallengeStore(database, MISSING_TABLE);
  const rematches = new RematchStore(database, MISSING_TABLE, MISSING_TABLE);

  test.each([
    [
      "canceling a Challenge",
      () => challenges.deleteIfPending(offer.challengeId),
    ],
    ["offering a Rematch", () => rematches.replace(undefined, offer)],
    ["accepting a Rematch", () => rematches.accept(offer, acceptance)],
    ["canceling a Rematch", () => rematches.delete(offer)],
  ])("%s", async (_action, save) => {
    await expect(save()).rejects.toThrow(ResourceNotFoundException);
  });
});

describe("When the database fails while Players handles a request", () => {
  test("the request fails too, so that the site can try again, and it never looks like a success", async () => {
    const database = connectToDynamoDbLocal();
    const app = createApp(
      new ChallengeStore(database, MISSING_TABLE),
      new RematchStore(database, MISSING_TABLE, MISSING_TABLE),
      new PlayerNameStore(database, MISSING_TABLE),
      () => "black",
      () => new Date(offer.createdAt),
    );
    const signedInAsAda = {
      event: {
        requestContext: { authorizer: { jwt: { claims: { playerId: ada } } } },
      },
    };

    const readChallenge = async () =>
      app.request(`/challenges/${offer.challengeId}`, {}, signedInAsAda);

    await expect(readChallenge()).rejects.toThrow(ResourceNotFoundException);
  });

  test("a first sign-in fails too, and gives no Player id", async () => {
    const database = connectToDynamoDbLocal();
    const players = new PlayerStore(
      database,
      await createTable(database, "cognitoUserId"),
    );
    justBeforeNext(database, "PutItemCommand", async () => {
      throw new Error("The database is down");
    });

    await expect(players.playerIdFor(randomUUID())).rejects.toThrow(
      "The database is down",
    );
  });
});
