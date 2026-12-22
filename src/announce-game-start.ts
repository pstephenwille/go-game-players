import {
  type EventBridgeClient,
  PutEventsCommand,
} from "@aws-sdk/client-eventbridge";
import { unmarshall } from "@aws-sdk/util-dynamodb";
import type { DynamoDBRecord, DynamoDBStreamEvent } from "aws-lambda";
import type { AcceptedChallenge, Challenge } from "./challenge.ts";

const EVENT_SOURCE = "go-game.players";
const GAME_STARTED = "GameStarted";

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

function describeGameStart(challenge: AcceptedChallenge) {
  return {
    type: GAME_STARTED,
    gameId: challenge.gameId,
    blackPlayerId: challenge.blackPlayerId,
    whitePlayerId: challenge.whitePlayerId,
    boardSize: challenge.boardSize,
    startedAt: challenge.gameStartedAt,
  };
}

export function createGameStartAnnouncer(
  eventBridge: EventBridgeClient,
  eventBusName: string,
) {
  async function announce(challenge: AcceptedChallenge): Promise<void> {
    const { FailedEntryCount, Entries } = await eventBridge.send(
      new PutEventsCommand({
        Entries: [
          {
            EventBusName: eventBusName,
            Source: EVENT_SOURCE,
            DetailType: GAME_STARTED,
            Detail: JSON.stringify(describeGameStart(challenge)),
          },
        ],
      }),
    );
    if (FailedEntryCount) {
      throw new Error(
        `Could not announce game ${challenge.gameId}: ${Entries?.[0]?.ErrorCode}`,
      );
    }
  }

  return async ({ Records }: DynamoDBStreamEvent): Promise<void> => {
    for (const record of Records) {
      const challenge = newlyAccepted(record);
      if (challenge) await announce(challenge);
    }
  };
}
