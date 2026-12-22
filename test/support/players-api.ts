import { createApp } from "../../src/app.ts";
import type { Challenge, Color } from "../../src/challenge.ts";
import { ChallengeStore } from "../../src/challenge-store.ts";
import { PlayerNameStore } from "../../src/player-name-store.ts";
import { assertMatchesContract } from "./players-contract.ts";
import {
  connectToDynamoDbLocal,
  createChallengesTable,
  createTable,
} from "./tables.ts";

interface ReplyBody {
  challengeId?: string;
  status?: string | number;
  gameId?: string;
  color?: string;
  boardSize?: number;
  creatorPlayerId?: string;
  createdAt?: string;
  code?: string;
  playerId?: string;
  playerName?: string;
  challenges?: ReplyBody[];
}

export interface Reply {
  status: number;
  body: ReplyBody;
}

export interface PlayersApi {
  createChallenge(playerId: string, request?: object): Promise<Reply>;
  sendChallengeBody(playerId: string, body: string): Promise<Reply>;
  createChallengeWithoutPlayerId(): Promise<Reply>;
  readChallenge(playerId: string, challengeId: string): Promise<Reply>;
  listPendingChallenges(playerId: string): Promise<Reply>;
  cancelChallenge(playerId: string, challengeId: string): Promise<Reply>;
  acceptChallenge(playerId: string, challengeId: string): Promise<Reply>;
  choosePlayerName(playerId: string, playerName: unknown): Promise<Reply>;
  sendPlayerNameBody(playerId: string, body: string): Promise<Reply>;
  readPlayer(readerPlayerId: string, playerId: string): Promise<Reply>;
  readStoredChallenge(challengeId: string): Promise<Challenge | undefined>;
}

interface PlayersApiOptions {
  creatorColor?: Color;
}

export const FIRST_CREATED_AT = "2026-12-14T09:00:00.000Z";
export const CLOCK_STEP_MILLISECONDS = 60_000;

/** Each reading is a minute after the last, so Challenges created in a row have distinct, known times. */
function steppingClock(): () => Date {
  let nextTime = Date.parse(FIRST_CREATED_AT);
  return () => {
    const time = new Date(nextTime);
    nextTime += CLOCK_STEP_MILLISECONDS;
    return time;
  };
}

export async function startPlayersApi({
  creatorColor = "black",
}: PlayersApiOptions = {}): Promise<PlayersApi> {
  const database = connectToDynamoDbLocal();
  const challengesTable = await createChallengesTable(database);
  const playerNamesTable = await createTable(database, "playerId");
  const challenges = new ChallengeStore(database, challengesTable);
  const app = createApp(
    challenges,
    new PlayerNameStore(database, playerNamesTable),
    () => creatorColor,
    steppingClock(),
  );

  async function send(
    method: "get" | "post" | "put" | "delete",
    contractPath: string,
    path: string,
    claims: Record<string, string>,
    body?: string,
  ): Promise<Reply> {
    const event = { requestContext: { authorizer: { jwt: { claims } } } };
    const response = await app.request(
      path,
      { method: method.toUpperCase(), body },
      { event },
    );
    await assertMatchesContract(method, contractPath, response);
    const text = await response.text();
    const replyBody = (text ? JSON.parse(text) : {}) as ReplyBody;
    return { status: response.status, body: replyBody };
  }

  return {
    readStoredChallenge: (challengeId) => challenges.find(challengeId),
    createChallenge: (playerId, request) =>
      send(
        "post",
        "/challenges",
        "/challenges",
        { playerId },
        request && JSON.stringify(request),
      ),
    sendChallengeBody: (playerId, body) =>
      send("post", "/challenges", "/challenges", { playerId }, body),
    createChallengeWithoutPlayerId: () =>
      send("post", "/challenges", "/challenges", {}),
    readChallenge: (playerId, challengeId) =>
      send("get", "/challenges/{challengeId}", `/challenges/${challengeId}`, {
        playerId,
      }),
    listPendingChallenges: (playerId) =>
      send("get", "/challenges", "/challenges", { playerId }),
    cancelChallenge: (playerId, challengeId) =>
      send(
        "delete",
        "/challenges/{challengeId}",
        `/challenges/${challengeId}`,
        { playerId },
      ),
    acceptChallenge: (playerId, challengeId) =>
      send(
        "post",
        "/challenges/{challengeId}/acceptance",
        `/challenges/${challengeId}/acceptance`,
        { playerId },
      ),
    choosePlayerName: (playerId, playerName) =>
      send(
        "put",
        "/player-name",
        "/player-name",
        { playerId },
        JSON.stringify({ playerName }),
      ),
    sendPlayerNameBody: (playerId, body) =>
      send("put", "/player-name", "/player-name", { playerId }, body),
    readPlayer: (readerPlayerId, playerId) =>
      send("get", "/players/{playerId}", `/players/${playerId}`, {
        playerId: readerPlayerId,
      }),
  };
}

export async function createdChallengeId(
  api: PlayersApi,
  playerId: string,
  boardSize = 19,
): Promise<string> {
  const { body } = await api.createChallenge(playerId, { boardSize });
  if (!body.challengeId) throw new Error("The Challenge has no id");
  return body.challengeId;
}
