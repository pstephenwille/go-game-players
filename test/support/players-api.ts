import { createApp } from "../../src/app.ts";
import type { Color } from "../../src/challenge.ts";
import { ChallengeStore } from "../../src/challenge-store.ts";
import { assertMatchesContract } from "./players-contract.ts";
import { connectToDynamoDbLocal, createTable } from "./tables.ts";

interface ReplyBody {
  challengeId?: string;
  status?: string | number;
  gameId?: string;
  color?: string;
  code?: string;
}

export interface Reply {
  status: number;
  body: ReplyBody;
}

export interface PlayersApi {
  createChallenge(playerId: string): Promise<Reply>;
  createChallengeWithoutPlayerId(): Promise<Reply>;
  readChallenge(playerId: string, challengeId: string): Promise<Reply>;
  acceptChallenge(playerId: string, challengeId: string): Promise<Reply>;
}

interface PlayersApiOptions {
  creatorColor?: Color;
}

export async function startPlayersApi({
  creatorColor = "black",
}: PlayersApiOptions = {}): Promise<PlayersApi> {
  const database = connectToDynamoDbLocal();
  const tableName = await createTable(database, "challengeId");
  const app = createApp(
    new ChallengeStore(database, tableName),
    () => creatorColor,
  );

  async function send(
    method: "get" | "post",
    contractPath: string,
    path: string,
    claims: Record<string, string>,
  ): Promise<Reply> {
    const event = { requestContext: { authorizer: { jwt: { claims } } } };
    const response = await app.request(
      path,
      { method: method.toUpperCase() },
      { event },
    );
    await assertMatchesContract(method, contractPath, response);
    const body = (await response.json()) as ReplyBody;
    return { status: response.status, body };
  }

  return {
    createChallenge: (playerId) =>
      send("post", "/challenges", "/challenges", { playerId }),
    createChallengeWithoutPlayerId: () =>
      send("post", "/challenges", "/challenges", {}),
    readChallenge: (playerId, challengeId) =>
      send("get", "/challenges/{challengeId}", `/challenges/${challengeId}`, {
        playerId,
      }),
    acceptChallenge: (playerId, challengeId) =>
      send(
        "post",
        "/challenges/{challengeId}/acceptance",
        `/challenges/${challengeId}/acceptance`,
        { playerId },
      ),
  };
}

export async function createdChallengeId(
  api: PlayersApi,
  playerId: string,
): Promise<string> {
  const { body } = await api.createChallenge(playerId);
  if (!body.challengeId) throw new Error("The Challenge has no id");
  return body.challengeId;
}
