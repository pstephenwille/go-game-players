import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type PlayersApi,
  startedGameId,
  startPlayersApi,
} from "./support/players-api.ts";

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

  it("Grace can decline it, which both Players then see", async () => {
    const decline = await api.declineRematch(grace, endedGameId);

    expect(decline.status).toBe(200);
    expect(decline.body.status).toBe("declined");
    for (const playerId of [ada, grace]) {
      const read = await api.readLatestRematch(playerId, endedGameId);
      expect(read.body.rematch).toEqual(decline.body);
    }
  });

  it("Ada can't decline it, since they can cancel it instead", async () => {
    const reply = await api.declineRematch(ada, endedGameId);

    expect(reply.status).toBe(409);
    expect(reply.body.code).toBe("own-challenge");
  });

  it("someone who didn't play in the Game can't decline it", async () => {
    const reply = await api.declineRematch(stranger, endedGameId);

    expect(reply.status).toBe(403);
    expect(reply.body.code).toBe("not-your-game");
  });

  it("Grace can't decline it after accepting it", async () => {
    await api.acceptRematch(grace, endedGameId);

    const reply = await api.declineRematch(grace, endedGameId);

    expect(reply.status).toBe(409);
    expect(reply.body.code).toBe("challenge-already-accepted");
  });
});

describe("Before anyone offers a Rematch", () => {
  it("there is none to decline", async () => {
    const reply = await api.declineRematch(grace, endedGameId);

    expect(reply.status).toBe(404);
    expect(reply.body.code).toBe("challenge-not-found");
  });
});

describe("After Grace declines Ada's Rematch", () => {
  beforeEach(async () => {
    await api.offerRematch(ada, endedGameId);
    await api.declineRematch(grace, endedGameId);
  });

  it.each([
    ["Ada", ada],
    ["Grace", grace],
  ])(
    "%s can offer another, which replaces the declined one",
    async (_name, playerId) => {
      const offer = await api.offerRematch(playerId, endedGameId);

      expect(offer.status).toBe(201);
      const read = await api.readLatestRematch(playerId, endedGameId);
      expect(read.body.rematch).toEqual(offer.body);
    },
  );

  it("no one can accept, decline or cancel the declined one", async () => {
    const replies = [
      await api.acceptRematch(grace, endedGameId),
      await api.declineRematch(grace, endedGameId),
      await api.cancelRematch(ada, endedGameId),
    ];

    for (const reply of replies) {
      expect(reply.status).toBe(404);
      expect(reply.body.code).toBe("challenge-not-found");
    }
  });
});
