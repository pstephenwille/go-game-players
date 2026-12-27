import { randomUUID } from "node:crypto";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { beforeEach, describe, expect, it } from "vitest";
import { acceptRematch } from "../src/accept-rematch.ts";
import { RematchStore } from "../src/rematch-store.ts";
import { justBeforeNext } from "./support/database-trouble.ts";
import {
  type PlayersApi,
  startedGameId,
  startPlayersApi,
} from "./support/players-api.ts";
import { connectToDynamoDbLocal, createTable } from "./support/tables.ts";

const RACE_ROUNDS = 20;
const BOARD_SIZE = 13;
const ada = randomUUID();
const grace = randomUUID();
const stranger = randomUUID();

let api: PlayersApi;
let endedGameId: string;

beforeEach(async () => {
  api = await startPlayersApi({ creatorColor: "white" });
  endedGameId = await startedGameId(api, ada, grace, BOARD_SIZE);
});

describe("After Ada offers Grace a Rematch", () => {
  beforeEach(async () => {
    await api.offerRematch(ada, endedGameId);
  });

  describe("Grace", () => {
    it("can accept it, which starts a new Game on the same Board Size", async () => {
      const acceptance = await api.acceptRematch(grace, endedGameId);

      expect(acceptance.status).toBe(200);
      expect(acceptance.body).toEqual({
        status: "accepted",
        endedGameId,
        boardSize: BOARD_SIZE,
        gameId: expect.any(String),
        color: "black",
      });
      expect(acceptance.body.gameId).not.toBe(endedGameId);
    });

    it("can accept it by offering a Rematch too", async () => {
      const offer = await api.offerRematch(grace, endedGameId);

      expect(offer.status).toBe(200);
      expect(offer.body.status).toBe("accepted");
    });

    it("joins the same Game when accepting it again", async () => {
      const acceptance = await api.acceptRematch(grace, endedGameId);

      const repeated = await api.acceptRematch(grace, endedGameId);

      expect(repeated).toEqual(acceptance);
    });
  });

  describe("Ada", () => {
    it("can't accept it, since it is for their Opponent", async () => {
      const reply = await api.acceptRematch(ada, endedGameId);

      expect(reply.status).toBe(409);
      expect(reply.body.code).toBe("own-challenge");
    });

    it("finds the same new Game, and plays the other Color in it", async () => {
      const acceptance = await api.acceptRematch(grace, endedGameId);

      const read = await api.readLatestRematch(ada, endedGameId);

      expect(read.body.rematch).toEqual({
        ...acceptance.body,
        color: "white",
      });
    });
  });

  it("Ada finds that they play Black when Color Assignment gives them Black", async () => {
    const blackCreatorApi = await startPlayersApi({ creatorColor: "black" });
    const gameId = await startedGameId(blackCreatorApi, ada, grace);
    await blackCreatorApi.offerRematch(ada, gameId);
    await blackCreatorApi.acceptRematch(grace, gameId);

    const read = await blackCreatorApi.readLatestRematch(ada, gameId);

    expect(read.body.rematch?.color).toBe("black");
  });

  it("someone who didn't play in the Game can't accept it", async () => {
    const reply = await api.acceptRematch(stranger, endedGameId);

    expect(reply.status).toBe(403);
    expect(reply.body.code).toBe("not-your-game");
  });
});

describe("Before anyone offers a Rematch", () => {
  it("there is none to accept", async () => {
    const reply = await api.acceptRematch(grace, endedGameId);

    expect(reply.status).toBe(404);
    expect(reply.body.code).toBe("challenge-not-found");
  });
});

describe("When Ada and Grace offer each other a Rematch at the same moment", () => {
  it("one new Game starts, and both Players find it", async () => {
    for (let round = 0; round < RACE_ROUNDS; round += 1) {
      const racedGameId = await startedGameId(api, ada, grace);

      const offers = await Promise.all([
        api.offerRematch(ada, racedGameId),
        api.offerRematch(grace, racedGameId),
      ]);

      expect(offers.map(({ status }) => status).sort()).toEqual([200, 201]);
      const [adasView, gracesView] = await Promise.all([
        api.readLatestRematch(ada, racedGameId),
        api.readLatestRematch(grace, racedGameId),
      ]);
      expect(adasView.body.rematch?.status).toBe("accepted");
      expect(adasView.body.rematch?.gameId).toBe(
        gracesView.body.rematch?.gameId,
      );
    }
  });
});

describe("When the database refuses Grace's acceptance because another request is changing the Rematch", () => {
  it("Players tries again, and the Rematch is accepted", async () => {
    const database = connectToDynamoDbLocal();
    const rematches = new RematchStore(
      database,
      await createTable(database, "endedGameId"),
      await createTable(database, "challengeId"),
    );
    await rematches.replace(undefined, {
      endedGameId,
      challengeId: randomUUID(),
      status: "pending",
      creatorPlayerId: ada,
      opponentPlayerId: grace,
      boardSize: BOARD_SIZE,
      createdAt: "2026-12-14T09:00:00.000Z",
    });
    justBeforeNext(database, "TransactWriteItemsCommand", async () => {
      throw new TransactionCanceledException({
        message: "Transaction cancelled",
        CancellationReasons: [{ Code: "TransactionConflict" }],
        $metadata: {},
      });
    });

    const accepted = await acceptRematch(
      rematches,
      endedGameId,
      grace,
      () => "black",
      () => new Date("2026-12-14T09:05:00.000Z"),
    );

    expect(accepted).toMatchObject({ status: "accepted", endedGameId });
  });
});

describe("After a Rematch was accepted and its Game ended", () => {
  let secondGameId: string;

  beforeEach(async () => {
    await api.offerRematch(ada, endedGameId);
    const { body } = await api.acceptRematch(grace, endedGameId);
    secondGameId = String(body.gameId);
  });

  it("either Player can offer another from the first Game", async () => {
    const offer = await api.offerRematch(grace, endedGameId);

    expect(offer.status).toBe(201);
    expect(offer.body.status).toBe("pending");
  });

  it("either Player can offer one from the second Game, even after another from the first", async () => {
    await api.offerRematch(ada, endedGameId);

    const offer = await api.offerRematch(grace, secondGameId);

    expect(offer.status).toBe(201);
    expect(offer.body).toMatchObject({
      endedGameId: secondGameId,
      opponentPlayerId: ada,
    });
  });
});
