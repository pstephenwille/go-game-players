import { setTimeout as wait } from "node:timers/promises";
import { afterAll, beforeAll, expect, test } from "vitest";
import { schemaProblems } from "../test/support/players-contract.ts";
import { type SignedInAccount, TemporaryAccounts } from "./accounts.ts";
import { waitForGameStart, waitForRematchEvent } from "./delivered-events.ts";
import { type Deployment, findDeployment } from "./deployment.ts";

let deployment: Deployment;
let accounts: TemporaryAccounts;
let creator: SignedInAccount;
let friend: SignedInAccount;
const CREATOR_NAME = "Ana.Torres";
const FRIEND_NAME = "Ben.Okafor";

beforeAll(async () => {
  deployment = await findDeployment();
  accounts = new TemporaryAccounts(
    deployment.userPoolId,
    deployment.testClientId,
  );
  creator = await accounts.create();
  friend = await accounts.create();
  await choosePlayerName(CREATOR_NAME, creator.identityToken);
  await choosePlayerName(FRIEND_NAME, friend.identityToken);
});

afterAll(() => accounts?.deleteAll());

interface ReplyBody {
  challengeId?: string;
  gameId?: string;
  color?: string;
  challenges?: ReplyBody[];
  rematches?: { endedGameId: string }[];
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

async function choosePlayerName(
  playerName: string,
  token: string,
): Promise<void> {
  const response = await fetch(`${deployment.apiUrl}/player-name`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify({ playerName }),
  });
  if (!response.ok) throw new Error(`Players answered ${response.status}`);
}

function cancel(challengeId: string, token: string): Promise<Response> {
  return fetch(`${deployment.apiUrl}/challenges/${challengeId}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${token}` },
  });
}

function get(path: string, token: string): Promise<Response> {
  return fetch(deployment.apiUrl + path, {
    headers: { authorization: `Bearer ${token}` },
  });
}

const LISTING_ATTEMPTS = 10;
const LISTING_POLL_MILLISECONDS = 500;

/** The list reads an index that trails each write by a moment, so a just-created Challenge may need a retry. */
async function waitForListedChallenge(
  token: string,
  challengeId: string,
): Promise<ReplyBody> {
  for (let attempt = 0; attempt < LISTING_ATTEMPTS; attempt += 1) {
    const response = await get("/challenges", token);
    expect(response.status).toBe(200);
    const body = await readBody(response);
    if (body.challenges?.some((listed) => listed.challengeId === challengeId)) {
      return body;
    }
    await wait(LISTING_POLL_MILLISECONDS);
  }
  throw new Error(`Challenge ${challengeId} never appeared in the list`);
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
    blackPlayerName: color === "black" ? FRIEND_NAME : CREATOR_NAME,
    whitePlayerName: color === "black" ? CREATOR_NAME : FRIEND_NAME,
    boardSize: BOARD_SIZE,
  });
});

test("a Player lists the Challenge they just created", async () => {
  const created = await post("/challenges", creator.identityToken, {
    boardSize: BOARD_SIZE,
  });
  const { challengeId = "" } = await readBody(created);

  const listed = await waitForListedChallenge(
    creator.identityToken,
    challengeId,
  );

  expect(schemaProblems("pending-challenges.schema.json", listed)).toBe("");
});

test("a Player cancels a Challenge they created, which is then not found", async () => {
  const created = await post("/challenges", creator.identityToken, {
    boardSize: BOARD_SIZE,
  });
  const { challengeId = "" } = await readBody(created);

  const canceled = await cancel(challengeId, creator.identityToken);

  expect(canceled.status).toBe(204);
  const read = await get(`/challenges/${challengeId}`, creator.identityToken);
  expect(read.status).toBe(404);
  expect(await read.json()).toMatchObject({ code: "challenge-not-found" });
});

/** Finding the Game reads an index that trails the acceptance by a moment, so the offer may need a retry. */
async function offerRematchOnceFound(
  endedGameId: string,
  token: string,
): Promise<Response> {
  for (let attempt = 0; attempt < LISTING_ATTEMPTS; attempt += 1) {
    const offer = await post(`/games/${endedGameId}/rematch`, token);
    if (offer.status !== 404) return offer;
    await wait(LISTING_POLL_MILLISECONDS);
  }
  throw new Error(`Game ${endedGameId} never became ready for a Rematch`);
}

/** The list reads an index that trails each write by a moment. */
async function waitForListedRematch(
  token: string,
  endedGameId: string,
): Promise<ReplyBody> {
  for (let attempt = 0; attempt < LISTING_ATTEMPTS; attempt += 1) {
    const body = await readBody(await get("/rematches", token));
    if (body.rematches?.some((listed) => listed.endedGameId === endedGameId)) {
      return body;
    }
    await wait(LISTING_POLL_MILLISECONDS);
  }
  throw new Error(`The Rematch of Game ${endedGameId} was never listed`);
}

test("a friend finds a Rematch in their list, and both the offer and its acceptance are announced", async () => {
  const created = await post("/challenges", creator.identityToken, {
    boardSize: BOARD_SIZE,
  });
  const { challengeId } = await readBody(created);
  const firstAcceptance = await post(
    `/challenges/${challengeId}/acceptance`,
    friend.identityToken,
  );
  const { gameId: endedGameId = "" } = await readBody(firstAcceptance);

  const offer = await offerRematchOnceFound(endedGameId, creator.identityToken);
  expect(offer.status).toBe(201);
  const offered = await waitForRematchEvent(
    deployment.deliveredEventsUrl,
    "RematchOffered",
    endedGameId,
  );
  expect(schemaProblems("rematch-offered.schema.json", offered.detail)).toBe(
    "",
  );
  expect(offered.detail).toMatchObject({ creatorPlayerName: CREATOR_NAME });
  const listed = await waitForListedRematch(friend.identityToken, endedGameId);
  expect(schemaProblems("pending-rematches.schema.json", listed)).toBe("");

  const acceptance = await post(
    `/games/${endedGameId}/rematch/acceptance`,
    friend.identityToken,
  );
  expect(acceptance.status).toBe(200);
  const { gameId = "" } = await readBody(acceptance);
  const event = await waitForGameStart(deployment.deliveredEventsUrl, gameId);
  expect(event.detail).toMatchObject({ gameId, boardSize: BOARD_SIZE });
  const accepted = await waitForRematchEvent(
    deployment.deliveredEventsUrl,
    "RematchAccepted",
    endedGameId,
  );
  expect(schemaProblems("rematch-accepted.schema.json", accepted.detail)).toBe(
    "",
  );
  expect(accepted.detail).toMatchObject({
    gameId,
    opponentPlayerName: FRIEND_NAME,
  });
});

test("a friend declines a Rematch, and its creator cancels the next one", async () => {
  const created = await post("/challenges", creator.identityToken, {
    boardSize: BOARD_SIZE,
  });
  const { challengeId } = await readBody(created);
  const acceptance = await post(
    `/challenges/${challengeId}/acceptance`,
    friend.identityToken,
  );
  const { gameId: endedGameId = "" } = await readBody(acceptance);
  await offerRematchOnceFound(endedGameId, creator.identityToken);

  const decline = await post(
    `/games/${endedGameId}/rematch/decline`,
    friend.identityToken,
  );
  expect(decline.status).toBe(200);
  const declined = await waitForRematchEvent(
    deployment.deliveredEventsUrl,
    "RematchDeclined",
    endedGameId,
  );
  expect(schemaProblems("rematch-declined.schema.json", declined.detail)).toBe(
    "",
  );
  expect(declined.detail).toMatchObject({ opponentPlayerName: FRIEND_NAME });

  await post(`/games/${endedGameId}/rematch`, creator.identityToken);
  const cancellation = await fetch(
    `${deployment.apiUrl}/games/${endedGameId}/rematch`,
    {
      method: "DELETE",
      headers: { authorization: `Bearer ${creator.identityToken}` },
    },
  );
  expect(cancellation.status).toBe(204);
});
