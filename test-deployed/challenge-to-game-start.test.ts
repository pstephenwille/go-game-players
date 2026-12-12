import { afterAll, beforeAll, expect, test } from "vitest";
import { schemaProblems } from "../test/support/players-contract.ts";
import { type SignedInAccount, TemporaryAccounts } from "./accounts.ts";
import { waitForGameStart } from "./delivered-events.ts";
import { type Deployment, findDeployment } from "./deployment.ts";

let deployment: Deployment;
let accounts: TemporaryAccounts;
let creator: SignedInAccount;
let friend: SignedInAccount;

beforeAll(async () => {
  deployment = await findDeployment();
  accounts = new TemporaryAccounts(
    deployment.userPoolId,
    deployment.testClientId,
  );
  creator = await accounts.create();
  friend = await accounts.create();
});

afterAll(() => accounts?.deleteAll());

interface ReplyBody {
  challengeId?: string;
  gameId?: string;
  color?: string;
}

async function readBody(response: Response): Promise<ReplyBody> {
  return (await response.json()) as ReplyBody;
}

/** Larger than 9×9, so every deployed run proves the chosen size reaches the event. */
const BOARD_SIZE = 19;

function post(path: string, token?: string, body?: object): Promise<Response> {
  const headers = new Headers();
  if (token) headers.set("authorization", `Bearer ${token}`);
  return fetch(deployment.apiUrl + path, {
    method: "POST",
    headers,
    body: body && JSON.stringify(body),
  });
}

function playerIdIn(identityToken: string): string {
  const [, payload] = identityToken.split(".");
  return JSON.parse(Buffer.from(payload, "base64url").toString()).playerId;
}

test("a request without a token is rejected", async () => {
  expect((await post("/challenges")).status).toBe(401);
});

test("a token this user pool did not issue is rejected", async () => {
  const [header, payload] = creator.identityToken.split(".");
  const forgedToken = [header, payload, "Zm9yZ2Vk"].join(".");

  expect((await post("/challenges", forgedToken)).status).toBe(401);
});

test("an access token is rejected as unauthenticated", async () => {
  const response = await post("/challenges", creator.accessToken);

  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ code: "unauthenticated" });
});

test("accepting a Challenge announces its Game to other services", async () => {
  const created = await post("/challenges", creator.identityToken, {
    boardSize: BOARD_SIZE,
  });
  expect(created.status).toBe(201);
  const { challengeId } = await readBody(created);

  const accepted = await post(
    `/challenges/${challengeId}/acceptance`,
    friend.identityToken,
  );
  expect(accepted.status).toBe(200);
  const { gameId = "", color } = await readBody(accepted);

  const event = await waitForGameStart(deployment.deliveredEventsUrl, gameId);
  expect(event.source).toBe("go-game.players");
  expect(event["detail-type"]).toBe("GameStarted");
  expect(schemaProblems("game-started.schema.json", event.detail)).toBe("");
  const friendSeat = color === "black" ? "blackPlayerId" : "whitePlayerId";
  const creatorSeat = color === "black" ? "whitePlayerId" : "blackPlayerId";
  expect(event.detail).toMatchObject({
    gameId,
    [friendSeat]: playerIdIn(friend.identityToken),
    [creatorSeat]: playerIdIn(creator.identityToken),
    boardSize: BOARD_SIZE,
  });
});
