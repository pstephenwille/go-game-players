import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type PlayersApi,
  startedGameId,
  startPlayersApi,
} from "./support/players-api.ts";

const ada = randomUUID();
const grace = randomUUID();
const alan = randomUUID();

let api: PlayersApi;
let gameWithGrace: string;
let gameWithAlan: string;

beforeEach(async () => {
  api = await startPlayersApi();
  gameWithGrace = await startedGameId(api, ada, grace);
  gameWithAlan = await startedGameId(api, ada, alan);
});

async function listedGameIds(playerId: string) {
  const { body } = await api.listPendingRematches(playerId);
  return body.rematches?.map((rematch) => rematch.endedGameId);
}

describe("After Ada offers Grace a Rematch, and Alan offers Ada one", () => {
  beforeEach(async () => {
    await api.offerRematch(ada, gameWithGrace);
    await api.offerRematch(alan, gameWithAlan);
  });

  it("Ada's list has both, the later one first", async () => {
    expect(await listedGameIds(ada)).toEqual([gameWithAlan, gameWithGrace]);
  });

  it("Grace's list has only the one offered to Grace, as reading it returns", async () => {
    const read = await api.readLatestRematch(grace, gameWithGrace);

    const list = await api.listPendingRematches(grace);

    expect(list).toEqual({
      status: 200,
      body: { rematches: [read.body.rematch] },
    });
  });

  it.each([
    ["accepts it", () => api.acceptRematch(ada, gameWithAlan)],
    ["declines it", () => api.declineRematch(ada, gameWithAlan)],
  ])(
    "Alan's leaves both Players' lists once Ada %s",
    async (_answer, answer) => {
      await answer();

      expect(await listedGameIds(ada)).toEqual([gameWithGrace]);
      expect(await listedGameIds(alan)).toEqual([]);
    },
  );

  it("Ada's leaves both Players' lists once Ada cancels it", async () => {
    await api.cancelRematch(ada, gameWithGrace);

    expect(await listedGameIds(ada)).toEqual([gameWithAlan]);
    expect(await listedGameIds(grace)).toEqual([]);
  });
});
