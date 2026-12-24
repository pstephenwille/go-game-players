import { randomUUID } from "node:crypto";
import { marshall } from "@aws-sdk/util-dynamodb";
import type { DynamoDBRecord } from "aws-lambda";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createRematchAnnouncer } from "../src/announce-rematch.ts";
import { PlayerNameStore } from "../src/player-name-store.ts";
import { createEventPublisher } from "../src/publish-event.ts";
import type {
  AcceptedRematch,
  DeclinedRematch,
  PendingRematch,
  Rematch,
} from "../src/rematch.ts";
import { type FakeEventBus, startFakeEventBus } from "./support/event-bus.ts";
import { schemaProblems } from "./support/players-contract.ts";
import { connectToDynamoDbLocal, createTable } from "./support/tables.ts";

const EVENT_BUS_NAME = "players-events";
const endedGameId = randomUUID();
const creatorPlayerId = randomUUID();
const opponentPlayerId = randomUUID();
const players = { endedGameId, creatorPlayerId, opponentPlayerId };

const offer: PendingRematch = {
  ...players,
  challengeId: randomUUID(),
  status: "pending",
  boardSize: 9,
  createdAt: "2026-12-24T09:00:00.000Z",
};
const declined: DeclinedRematch = { ...offer, status: "declined" };
const accepted: AcceptedRematch = {
  challengeId: offer.challengeId,
  status: "accepted",
  endedGameId,
  boardSize: 9,
  creatorPlayerId,
  acceptorPlayerId: opponentPlayerId,
  gameId: randomUUID(),
  blackPlayerId: creatorPlayerId,
  whitePlayerId: opponentPlayerId,
  gameStartedAt: "2026-12-24T09:05:00.000Z",
};
const laterOffer: PendingRematch = { ...offer, challengeId: randomUUID() };

let eventBus: FakeEventBus;
let playerNames: PlayerNameStore;
let store: (before?: Rematch, after?: Rematch) => Promise<void>;

type Image = NonNullable<DynamoDBRecord["dynamodb"]>["NewImage"];

function image(rematch?: Rematch): Image {
  return rematch && (marshall(rematch) as Image);
}

beforeEach(async () => {
  eventBus = await startFakeEventBus();
  const database = connectToDynamoDbLocal();
  playerNames = new PlayerNameStore(
    database,
    await createTable(database, "playerId"),
  );
  const announce = createRematchAnnouncer(
    createEventPublisher(eventBus.client, EVENT_BUS_NAME),
    playerNames,
  );
  store = (before, after) =>
    announce({
      Records: [
        { dynamodb: { OldImage: image(before), NewImage: image(after) } },
      ],
    });
});

afterEach(() => eventBus.stop());

function sentDetails() {
  return eventBus.sentEvents.map(({ Detail }) => JSON.parse(Detail));
}

describe("When a Player offers a Rematch", () => {
  test("it is announced with their Player Name", async () => {
    await playerNames.set(creatorPlayerId, "Ana.Torres");

    await store(undefined, offer);

    expect(eventBus.sentEvents).toMatchObject([
      {
        EventBusName: EVENT_BUS_NAME,
        Source: "go-game.players",
        DetailType: "RematchOffered",
      },
    ]);
    const [detail] = sentDetails();
    expect(detail).toEqual({
      type: "RematchOffered",
      ...players,
      creatorPlayerName: "Ana.Torres",
    });
    expect(schemaProblems("rematch-offered.schema.json", detail)).toBe("");
  });

  test("it is announced without a name when they have none", async () => {
    await store(undefined, offer);

    expect(sentDetails()).toEqual([{ type: "RematchOffered", ...players }]);
  });

  test.each([
    ["declined", declined],
    ["accepted", accepted],
  ])(
    "it is announced after an earlier one from the same Game was %s",
    async (_answer, earlier) => {
      await store(earlier, laterOffer);

      expect(sentDetails()).toEqual([{ type: "RematchOffered", ...players }]);
    },
  );
});

describe("When the Opponent answers a Rematch", () => {
  test("accepting it is announced with their Player Name and the new Game", async () => {
    await playerNames.set(opponentPlayerId, "Ben.Okafor");

    await store(offer, accepted);

    const [detail] = sentDetails();
    expect(detail).toEqual({
      type: "RematchAccepted",
      ...players,
      gameId: accepted.gameId,
      opponentPlayerName: "Ben.Okafor",
    });
    expect(schemaProblems("rematch-accepted.schema.json", detail)).toBe("");
  });

  test("declining it is announced with their Player Name", async () => {
    await playerNames.set(opponentPlayerId, "Ben.Okafor");

    await store(offer, declined);

    const [detail] = sentDetails();
    expect(detail).toEqual({
      type: "RematchDeclined",
      ...players,
      opponentPlayerName: "Ben.Okafor",
    });
    expect(schemaProblems("rematch-declined.schema.json", detail)).toBe("");
  });
});

test("canceling a Rematch announces nothing", async () => {
  await store(offer, undefined);

  expect(eventBus.sentEvents).toEqual([]);
});

test("storing a Rematch again unchanged announces nothing", async () => {
  await store(offer, offer);

  expect(eventBus.sentEvents).toEqual([]);
});

test("a rejected event fails, so that the stream retries it", async () => {
  eventBus.rejectEvents();

  await expect(store(undefined, offer)).rejects.toThrow(/ThrottlingException/);
});
