import { randomUUID } from "node:crypto";
import type { AttributeValue } from "@aws-sdk/client-dynamodb";
import { marshall } from "@aws-sdk/util-dynamodb";
import type { DynamoDBRecord } from "aws-lambda";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createGameStartAnnouncer } from "../src/announce-game-start.ts";
import type { AcceptedChallenge, PendingChallenge } from "../src/challenge.ts";
import { PlayerNameStore } from "../src/player-name-store.ts";
import { createEventPublisher } from "../src/publish-event.ts";
import { type FakeEventBus, startFakeEventBus } from "./support/event-bus.ts";
import { schemaProblems } from "./support/players-contract.ts";
import { connectToDynamoDbLocal, createTable } from "./support/tables.ts";

const EVENT_BUS_NAME = "players-events";

const pending: PendingChallenge = {
  challengeId: randomUUID(),
  status: "pending",
  creatorPlayerId: randomUUID(),
  boardSize: 13,
  createdAt: "2026-12-14T09:00:00.000Z",
};
const acceptorPlayerId = randomUUID();
const accepted: AcceptedChallenge = {
  ...pending,
  status: "accepted",
  acceptorPlayerId,
  gameId: randomUUID(),
  blackPlayerId: pending.creatorPlayerId,
  whitePlayerId: acceptorPlayerId,
  gameStartedAt: "2026-12-14T09:05:00.000Z",
};

let eventBus: FakeEventBus;
let playerNames: PlayerNameStore;
let announce: (record: DynamoDBRecord) => Promise<void>;

beforeEach(async () => {
  eventBus = await startFakeEventBus();
  const database = connectToDynamoDbLocal();
  playerNames = new PlayerNameStore(
    database,
    await createTable(database, "playerId"),
  );
  const announcer = createGameStartAnnouncer(
    createEventPublisher(eventBus.client, EVENT_BUS_NAME),
    playerNames,
  );
  announce = (record) => announcer({ Records: [record] });
});

afterEach(() => eventBus.stop());

type Image = NonNullable<DynamoDBRecord["dynamodb"]>["NewImage"];

function image(challenge: object): Image {
  return marshall(challenge) as Record<string, AttributeValue> as Image;
}

const created: DynamoDBRecord = {
  eventName: "INSERT",
  dynamodb: { NewImage: image(pending) },
};
const acceptance: DynamoDBRecord = {
  eventName: "MODIFY",
  dynamodb: { OldImage: image(pending), NewImage: image(accepted) },
};
const rematchAcceptance: DynamoDBRecord = {
  eventName: "INSERT",
  dynamodb: { NewImage: image(accepted) },
};
const laterEdit: DynamoDBRecord = {
  eventName: "MODIFY",
  dynamodb: { OldImage: image(accepted), NewImage: image(accepted) },
};
const deletion: DynamoDBRecord = {
  eventName: "REMOVE",
  dynamodb: { OldImage: image(accepted) },
};
const cancellation: DynamoDBRecord = {
  eventName: "REMOVE",
  dynamodb: { OldImage: image(pending) },
};

test("an accepted Challenge announces its Game on its Board Size, started when the Challenge was accepted", async () => {
  await announce(acceptance);

  expect(eventBus.sentEvents).toHaveLength(1);
  const [event] = eventBus.sentEvents;
  expect(event).toMatchObject({
    EventBusName: EVENT_BUS_NAME,
    Source: "go-game.players",
    DetailType: "GameStarted",
  });
  const detail = JSON.parse(event.Detail);
  expect(schemaProblems("game-started.schema.json", detail)).toBe("");
  expect(detail).toEqual({
    type: "GameStarted",
    gameId: accepted.gameId,
    blackPlayerId: accepted.blackPlayerId,
    whitePlayerId: accepted.whitePlayerId,
    boardSize: 13,
    startedAt: accepted.gameStartedAt,
  });
});

test("an accepted Rematch, stored as a Challenge that is accepted from the start, announces its Game", async () => {
  await announce(rematchAcceptance);

  expect(
    eventBus.sentEvents.map(({ Detail }) => JSON.parse(Detail).gameId),
  ).toEqual([accepted.gameId]);
});

test.each([
  ["created Challenge", created],
  ["later edit of an accepted Challenge", laterEdit],
  ["deleted Challenge", deletion],
  ["canceled Challenge", cancellation],
])("a %s announces nothing", async (_change, record) => {
  await announce(record);

  expect(eventBus.sentEvents).toEqual([]);
});

test("a rejected event fails, so that the stream retries it", async () => {
  eventBus.rejectEvents();

  await expect(announce(acceptance)).rejects.toThrow(/ThrottlingException/);
});

describe("An accepted Challenge announces its Game with the Player Names", () => {
  test("of both Players, when both have one", async () => {
    await playerNames.set(accepted.blackPlayerId, "Ana.Torres");
    await playerNames.set(accepted.whitePlayerId, "Ben.Okafor");

    await announce(acceptance);

    const detail = JSON.parse(eventBus.sentEvents[0].Detail);
    expect(detail).toMatchObject({
      blackPlayerName: "Ana.Torres",
      whitePlayerName: "Ben.Okafor",
    });
    expect(schemaProblems("game-started.schema.json", detail)).toBe("");
  });

  test("of only the Player who has one", async () => {
    await playerNames.set(accepted.whitePlayerId, "Ben.Okafor");

    await announce(acceptance);

    const detail = JSON.parse(eventBus.sentEvents[0].Detail);
    expect(detail.whitePlayerName).toBe("Ben.Okafor");
    expect(detail).not.toHaveProperty("blackPlayerName");
  });
});
