import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type PlayersApi,
  startedGameId,
  startPlayersApi,
} from "./support/players-api.ts";

const BOARD_SIZE = 13;
const ada = randomUUID();
const grace = randomUUID();
const stranger = randomUUID();

let api: PlayersApi;
let endedGameId: string;

beforeEach(async () => {
  api = await startPlayersApi();
  endedGameId = await startedGameId(api, ada, grace, BOARD_SIZE);
});

describe("After a Game between Ada and Grace, before anyone offers a Rematch", () => {
  it.each([
    ["Ada", ada],
    ["Grace", grace],
  ])("%s finds none", async (_name, playerId) => {
    const reply = await api.readLatestRematch(playerId, endedGameId);

    expect(reply).toEqual({ status: 200, body: {} });
  });

  it.each([
    ["Ada", ada, grace],
    ["Grace", grace, ada],
  ])(
    "%s can offer the other one, on the same Board Size",
    async (_name, creatorPlayerId, opponentPlayerId) => {
      const offer = await api.offerRematch(creatorPlayerId, endedGameId);

      expect(offer.status).toBe(201);
      expect(offer.body).toMatchObject({
        status: "pending",
        endedGameId,
        boardSize: BOARD_SIZE,
        creatorPlayerId,
        opponentPlayerId,
      });
    },
  );

  it("someone who didn't play in it can't offer one or look for one", async () => {
    const offer = await api.offerRematch(stranger, endedGameId);
    const read = await api.readLatestRematch(stranger, endedGameId);

    for (const reply of [offer, read]) {
      expect(reply.status).toBe(403);
      expect(reply.body.code).toBe("not-your-game");
    }
  });
});

describe("After Ada offers Grace a Rematch", () => {
  it.each([
    ["Ada", ada],
    ["Grace", grace],
  ])("%s finds it waiting", async (_name, playerId) => {
    const offer = await api.offerRematch(ada, endedGameId);

    const read = await api.readLatestRematch(playerId, endedGameId);

    expect(read).toEqual({ status: 200, body: { rematch: offer.body } });
  });

  it("offering again gives Ada the same one, still waiting", async () => {
    const offer = await api.offerRematch(ada, endedGameId);

    const repeated = await api.offerRematch(ada, endedGameId);

    expect(repeated).toEqual({ status: 200, body: offer.body });
  });

  it("Ada's Challenges to share don't include it", async () => {
    await api.offerRematch(ada, endedGameId);

    const listed = await api.listPendingChallenges(ada);

    expect(listed.body).toEqual({ challenges: [] });
  });
});

describe("A Game that doesn't exist", () => {
  it.each([
    ["an unknown id", randomUUID()],
    ["an id that is not a UUID", "not-a-uuid"],
  ])("can't have a Rematch, given %s", async (_case, unknownGameId) => {
    const offer = await api.offerRematch(ada, unknownGameId);
    const read = await api.readLatestRematch(ada, unknownGameId);

    for (const reply of [offer, read]) {
      expect(reply.status).toBe(404);
      expect(reply.body.code).toBe("game-not-found");
    }
  });
});
