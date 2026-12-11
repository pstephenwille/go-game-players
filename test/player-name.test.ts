import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { startPlayersApi } from "./support/players-api.ts";

test("other Players can read the Player Name a Player chooses", async () => {
  const api = await startPlayersApi();
  const playerId = randomUUID();
  const player = { playerId, playerName: "Ada.Lovelace" };

  const chosen = await api.choosePlayerName(playerId, player.playerName);
  const read = await api.readPlayer(randomUUID(), playerId);

  expect(chosen).toEqual({ status: 200, body: player });
  expect(read).toEqual({ status: 200, body: player });
});

test("a Player without a Player Name is known only by id", async () => {
  const api = await startPlayersApi();
  const playerId = randomUUID();

  const read = await api.readPlayer(randomUUID(), playerId);

  expect(read).toEqual({ status: 200, body: { playerId } });
});

test("a Player can change their Player Name", async () => {
  const api = await startPlayersApi();
  const playerId = randomUUID();

  await api.choosePlayerName(playerId, "Ada.Lovelace");
  await api.choosePlayerName(playerId, "Countess");

  const { body } = await api.readPlayer(playerId, playerId);
  expect(body.playerName).toBe("Countess");
});

test("two Players can have the same Player Name", async () => {
  const api = await startPlayersApi();
  const first = randomUUID();
  const second = randomUUID();

  await api.choosePlayerName(first, "Ada.Lovelace");
  await api.choosePlayerName(second, "Ada.Lovelace");

  const names = [
    (await api.readPlayer(first, first)).body.playerName,
    (await api.readPlayer(first, second)).body.playerName,
  ];
  expect(names).toEqual(["Ada.Lovelace", "Ada.Lovelace"]);
});

test.each(["abc123", "a".repeat(30), "ADA.99", "1.2.3.4"])(
  "%j is a usable Player Name",
  async (playerName) => {
    const api = await startPlayersApi();

    const reply = await api.choosePlayerName(randomUUID(), playerName);

    expect(reply.body.playerName).toBe(playerName);
  },
);

test.each([
  ["missing", undefined],
  ["not text", 123456],
  ["blank", ""],
  ["too short", "abc12"],
  ["too long", "a".repeat(31)],
  ["spaced", "Ada Lovelace"],
  ["accented", "Adélaïde"],
  ["dashed", "Ada-Lovelace"],
  ["underscored", "Ada_Lovelace"],
  ["ended by a line break", "Ada.Lovelace\n"],
  ["started by a period", ".Lovelace"],
  ["ended by a period", "Lovelace."],
  ["given two periods in a row", "Ada..Lovelace"],
])("a Player Name that is %s is rejected", async (_problem, playerName) => {
  const api = await startPlayersApi();
  const playerId = randomUUID();
  await api.choosePlayerName(playerId, "Previous");

  const reply = await api.choosePlayerName(playerId, playerName);

  expect(reply.status).toBe(400);
  expect(reply.body.code).toBe("invalid-player-name");
  const { body } = await api.readPlayer(playerId, playerId);
  expect(body.playerName).toBe("Previous");
});

test.each(["", "not JSON", "null"])("the body %j is rejected", async (body) => {
  const api = await startPlayersApi();

  const reply = await api.sendPlayerNameBody(randomUUID(), body);

  expect(reply.status).toBe(400);
  expect(reply.body.code).toBe("invalid-player-name");
});
