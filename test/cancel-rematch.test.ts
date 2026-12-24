import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type PlayersApi,
  startedGameId,
  startPlayersApi,
} from "./support/players-api.ts";

const RACE_ROUNDS = 20;
const ada = randomUUID();
const grace = randomUUID();
const stranger = randomUUID();

let api: PlayersApi;
let endedGameId: string;

beforeEach(async () => {
  api = await startPlayersApi();
  endedGameId = await startedGameId(api, ada, grace);
});

describe("After Ada offers Grace a Rematch", () => {
  beforeEach(async () => {
    await api.offerRematch(ada, endedGameId);
  });

  it("Ada can cancel it, and then neither Player finds it", async () => {
    const cancellation = await api.cancelRematch(ada, endedGameId);

    expect(cancellation.status).toBe(204);
    for (const playerId of [ada, grace]) {
      const read = await api.readLatestRematch(playerId, endedGameId);
      expect(read.body).toEqual({});
    }
  });

  it("Grace can't accept it once it's canceled", async () => {
    await api.cancelRematch(ada, endedGameId);

    const reply = await api.acceptRematch(grace, endedGameId);

    expect(reply.status).toBe(404);
    expect(reply.body.code).toBe("challenge-not-found");
  });

  it("Grace can't cancel it, since they can decline it instead", async () => {
    const reply = await api.cancelRematch(grace, endedGameId);

    expect(reply.status).toBe(403);
    expect(reply.body.code).toBe("not-your-challenge");
  });

  it("someone who didn't play in the Game can't cancel it", async () => {
    const reply = await api.cancelRematch(stranger, endedGameId);

    expect(reply.status).toBe(403);
    expect(reply.body.code).toBe("not-your-game");
  });

  it("Ada can't cancel it after Grace accepts, and the new Game stands", async () => {
    const acceptance = await api.acceptRematch(grace, endedGameId);

    const reply = await api.cancelRematch(ada, endedGameId);

    expect(reply.status).toBe(409);
    expect(reply.body.code).toBe("challenge-already-accepted");
    const read = await api.readLatestRematch(ada, endedGameId);
    expect(read.body.rematch?.gameId).toBe(acceptance.body.gameId);
  });
});

describe("Before anyone offers a Rematch", () => {
  it("there is none to cancel", async () => {
    const reply = await api.cancelRematch(ada, endedGameId);

    expect(reply.status).toBe(404);
    expect(reply.body.code).toBe("challenge-not-found");
  });
});

describe("When Ada cancels a Rematch at the moment Grace accepts it", () => {
  it("exactly one of them succeeds", async () => {
    for (let round = 0; round < RACE_ROUNDS; round += 1) {
      const racedGameId = await startedGameId(api, ada, grace);
      await api.offerRematch(ada, racedGameId);

      const [cancellation, acceptance] = await Promise.all([
        api.cancelRematch(ada, racedGameId),
        api.acceptRematch(grace, racedGameId),
      ]);

      expect([
        [204, 404],
        [409, 200],
      ]).toContainEqual([cancellation.status, acceptance.status]);
    }
  });
});
