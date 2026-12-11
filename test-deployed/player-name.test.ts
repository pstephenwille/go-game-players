import { afterAll, beforeAll, expect, test } from "vitest";
import { type SignedInAccount, TemporaryAccounts } from "./accounts.ts";
import { type Deployment, findDeployment } from "./deployment.ts";

let deployment: Deployment;
let accounts: TemporaryAccounts;
let player: SignedInAccount;
let friend: SignedInAccount;

beforeAll(async () => {
  deployment = await findDeployment();
  accounts = new TemporaryAccounts(
    deployment.userPoolId,
    deployment.testClientId,
  );
  player = await accounts.create();
  friend = await accounts.create();
});

afterAll(() => accounts?.deleteAll());

function call(
  method: string,
  path: string,
  token?: string,
  body?: object,
): Promise<Response> {
  const headers = new Headers();
  if (token) headers.set("authorization", `Bearer ${token}`);
  return fetch(deployment.apiUrl + path, {
    method,
    headers,
    body: body && JSON.stringify(body),
  });
}

test("one Player chooses a Player Name and another reads it", async () => {
  const chosen = await call("PUT", "/player-name", player.identityToken, {
    playerName: "Ada.Lovelace",
  });
  expect(chosen.status).toBe(200);
  const { playerId } = (await chosen.json()) as { playerId: string };

  const read = await call("GET", `/players/${playerId}`, friend.identityToken);

  expect(await read.json()).toEqual({ playerId, playerName: "Ada.Lovelace" });
});

test("choosing a Player Name without a token is rejected", async () => {
  const response = await call("PUT", "/player-name", undefined, {
    playerName: "Ada.Lovelace",
  });

  expect(response.status).toBe(401);
});

test("a browser may choose a Player Name from another site", async () => {
  const preflight = await fetch(`${deployment.apiUrl}/player-name`, {
    method: "OPTIONS",
    headers: {
      origin: "https://example.com",
      "access-control-request-method": "PUT",
      "access-control-request-headers": "authorization,content-type",
    },
  });

  expect(preflight.ok).toBe(true);
  expect(preflight.headers.get("access-control-allow-methods")).toMatch(
    /\*|PUT/,
  );
});
