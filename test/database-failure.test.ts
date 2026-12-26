import { randomUUID } from "node:crypto";
import { ResourceNotFoundException } from "@aws-sdk/client-dynamodb";
import { describe, expect, test } from "vitest";
import type { AcceptedChallenge } from "../src/challenge.ts";
import { ChallengeStore } from "../src/challenge-store.ts";
import type { PendingRematch } from "../src/rematch.ts";
import { RematchStore } from "../src/rematch-store.ts";
import { connectToDynamoDbLocal } from "./support/tables.ts";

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
