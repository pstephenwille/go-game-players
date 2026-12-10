import { randomUUID } from "node:crypto";
import type { PreTokenGenerationTriggerEvent } from "aws-lambda";
import { beforeEach, expect, test } from "vitest";
import { createPlayerIdHandler } from "../src/player-id.ts";
import { PlayerStore } from "../src/player-store.ts";
import { connectToDynamoDbLocal, createTable } from "./support/tables.ts";

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const SIMULTANEOUS_SIGN_INS = 10;

let signIn: (cognitoUserId: string) => Promise<string | undefined>;

beforeEach(async () => {
  const database = connectToDynamoDbLocal();
  const tableName = await createTable(database, "cognitoUserId");
  const addPlayerId = createPlayerIdHandler(
    new PlayerStore(database, tableName),
  );

  signIn = async (cognitoUserId) => {
    const event = {
      request: { userAttributes: { sub: cognitoUserId } },
      response: {},
    } as unknown as PreTokenGenerationTriggerEvent;
    const { response } = await addPlayerId(event);
    return response.claimsOverrideDetails?.claimsToAddOrOverride?.playerId;
  };
});

test("a first sign-in gets a new Player id, not the identity service's", async () => {
  const cognitoUserId = randomUUID();

  const playerId = await signIn(cognitoUserId);

  expect(playerId).toMatch(UUID_PATTERN);
  expect(playerId).not.toBe(cognitoUserId);
});

test("a later sign-in gets the same Player id", async () => {
  const cognitoUserId = randomUUID();
  const first = await signIn(cognitoUserId);

  const later = await signIn(cognitoUserId);

  expect(later).toBe(first);
});

test("first sign-ins at the same moment get the same Player id", async () => {
  const cognitoUserId = randomUUID();

  const playerIds = await Promise.all(
    Array.from({ length: SIMULTANEOUS_SIGN_INS }, () => signIn(cognitoUserId)),
  );

  expect(new Set(playerIds).size).toBe(1);
});

test("different accounts get different Player ids", async () => {
  expect(await signIn(randomUUID())).not.toBe(await signIn(randomUUID()));
});
