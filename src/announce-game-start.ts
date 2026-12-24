import { unmarshall } from "@aws-sdk/util-dynamodb";
import type { DynamoDBRecord, DynamoDBStreamEvent } from "aws-lambda";
import type { BoardSize } from "./board-size.ts";
import type { AcceptedChallenge, Challenge } from "./challenge.ts";
import type { PlayerNameStore } from "./player-name-store.ts";
import type { PublishEvent } from "./publish-event.ts";

interface GameStarted {
  type: "GameStarted";
  gameId: string;
  blackPlayerId: string;
  whitePlayerId: string;
  blackPlayerName?: string;
  whitePlayerName?: string;
  boardSize: BoardSize;
  startedAt: string;
}

type StreamImage = NonNullable<DynamoDBRecord["dynamodb"]>["NewImage"];

function readChallenge(image: StreamImage): Challenge | undefined {
  return image && (unmarshall(image as never) as Challenge);
}

function newlyAccepted(record: DynamoDBRecord): AcceptedChallenge | undefined {
  const before = readChallenge(record.dynamodb?.OldImage);
  const after = readChallenge(record.dynamodb?.NewImage);
  if (before?.status === "accepted") return undefined;
  return after?.status === "accepted" ? after : undefined;
}

export function createGameStartAnnouncer(
  publish: PublishEvent,
  playerNames: PlayerNameStore,
) {
  async function announce(challenge: AcceptedChallenge): Promise<void> {
    const { gameId, blackPlayerId, whitePlayerId, boardSize } = challenge;
    const [blackPlayerName, whitePlayerName] = await Promise.all([
      playerNames.find(blackPlayerId),
      playerNames.find(whitePlayerId),
    ]);
    const gameStarted: GameStarted = {
      type: "GameStarted",
      gameId,
      blackPlayerId,
      whitePlayerId,
      blackPlayerName,
      whitePlayerName,
      boardSize,
      startedAt: challenge.gameStartedAt,
    };
    await publish(gameStarted);
  }

  return async ({ Records }: DynamoDBStreamEvent): Promise<void> => {
    for (const record of Records) {
      const challenge = newlyAccepted(record);
      if (challenge) await announce(challenge);
    }
  };
}
