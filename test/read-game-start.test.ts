import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type PlayersApi,
  startedGameId,
  startPlayersApi,
} from "./support/players-api.ts";

const ACCEPTED_AT = "2026-12-14T09:00:00.000Z";
const JUST_BEFORE_20_HOURS = "2026-12-15T04:59:59.999Z";
const AT_20_HOURS = "2026-12-15T05:00:00.000Z";
const ada = randomUUID();
const grace = randomUUID();
const stranger = randomUUID();

let api: PlayersApi;
let gameId: string;
let time: string;

beforeEach(async () => {
  time = ACCEPTED_AT;
  api = await startPlayersApi({ now: () => new Date(time) });
  gameId = await startedGameId(api, ada, grace);
});

describe("After Grace accepts Ada's Challenge, while its Game may not be created yet", () => {
  it.each([
    ["Ada", ada],
    ["Grace", grace],
  ])(
    "%s can read when it was accepted, and that the Game can still be created",
    async (_name, playerId) => {
      const reply = await api.readGameStart(playerId, gameId);

      expect(reply).toEqual({
        status: 200,
        body: { gameId, startedAt: ACCEPTED_AT, canStillStart: true },
      });
    },
  );

  it("the Game can still be created just before 20 hours have passed", async () => {
    time = JUST_BEFORE_20_HOURS;

    const { body } = await api.readGameStart(ada, gameId);

    expect(body.canStillStart).toBe(true);
  });

  it("the Game can't be created any more once 20 hours have passed", async () => {
    time = AT_20_HOURS;

    const { body } = await api.readGameStart(ada, gameId);

    expect(body.canStillStart).toBe(false);
  });

  it("someone who doesn't play in the Game can't read any of this", async () => {
    const reply = await api.readGameStart(stranger, gameId);

    expect(reply.status).toBe(403);
    expect(reply.body.code).toBe("not-your-game");
  });
});

describe("When no accepted Challenge led to a Game", () => {
  it("the Game is not found", async () => {
    const reply = await api.readGameStart(ada, randomUUID());

    expect(reply.status).toBe(404);
    expect(reply.body.code).toBe("game-not-found");
  });
});
