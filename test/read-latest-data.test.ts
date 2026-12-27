import { randomUUID } from "node:crypto";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { beforeEach, describe, expect, it } from "vitest";
import type { PendingChallenge } from "../src/challenge.ts";
import { ChallengeStore } from "../src/challenge-store.ts";
import { PlayerNameStore } from "../src/player-name-store.ts";
import { PlayerStore } from "../src/player-store.ts";
import type { PendingRematch } from "../src/rematch.ts";
import { RematchStore } from "../src/rematch-store.ts";
import { answerFromOutdatedCopy } from "./support/database-trouble.ts";
import { connectToDynamoDbLocal, createTable } from "./support/tables.ts";

const ada = randomUUID();
const grace = randomUUID();

describe("Right after something is saved, while a copy of the database is still out of date, Players finds", () => {
  let database: DynamoDBDocumentClient;

  beforeEach(() => {
    database = connectToDynamoDbLocal();
    answerFromOutdatedCopy(database);
  });

  it("the new Challenge", async () => {
    const challenges = new ChallengeStore(
      database,
      await createTable(database, "challengeId"),
    );
    const created: PendingChallenge = {
      challengeId: randomUUID(),
      status: "pending",
      creatorPlayerId: ada,
      boardSize: 9,
      createdAt: "2026-12-14T09:00:00.000Z",
    };

    await challenges.add(created);

    expect(await challenges.find(created.challengeId)).toEqual(created);
  });

  it("the new Rematch", async () => {
    const rematches = new RematchStore(
      database,
      await createTable(database, "endedGameId"),
      await createTable(database, "challengeId"),
    );
    const offered: PendingRematch = {
      endedGameId: randomUUID(),
      challengeId: randomUUID(),
      status: "pending",
      creatorPlayerId: ada,
      opponentPlayerId: grace,
      boardSize: 9,
      createdAt: "2026-12-14T09:00:00.000Z",
    };

    await rematches.replace(undefined, offered);

    expect(await rematches.findLatest(offered.endedGameId)).toEqual(offered);
  });

  it("the Player Name a Player just chose", async () => {
    const playerNames = new PlayerNameStore(
      database,
      await createTable(database, "playerId"),
    );

    await playerNames.set(ada, "Ada.Lovelace");

    expect(await playerNames.find(ada)).toBe("Ada.Lovelace");
  });

  it("the same Player id at the second sign-in", async () => {
    const players = new PlayerStore(
      database,
      await createTable(database, "cognitoUserId"),
    );
    const cognitoUserId = randomUUID();

    const playerId = await players.playerIdFor(cognitoUserId);

    expect(await players.playerIdFor(cognitoUserId)).toBe(playerId);
  });
});
