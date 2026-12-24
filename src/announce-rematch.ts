import { unmarshall } from "@aws-sdk/util-dynamodb";
import type { DynamoDBRecord, DynamoDBStreamEvent } from "aws-lambda";
import type { PlayerNameStore } from "./player-name-store.ts";
import type { PublishEvent } from "./publish-event.ts";
import type { Rematch } from "./rematch.ts";

interface RematchPlayers {
  endedGameId: string;
  creatorPlayerId: string;
  opponentPlayerId: string;
}

interface RematchOffered extends RematchPlayers {
  type: "RematchOffered";
  creatorPlayerName?: string;
}

interface RematchAccepted extends RematchPlayers {
  type: "RematchAccepted";
  gameId: string;
  opponentPlayerName?: string;
}

interface RematchDeclined extends RematchPlayers {
  type: "RematchDeclined";
  opponentPlayerName?: string;
}

type RematchEvent = RematchOffered | RematchAccepted | RematchDeclined;

type StreamImage = NonNullable<DynamoDBRecord["dynamodb"]>["NewImage"];

function readRematch(image: StreamImage): Rematch | undefined {
  return image && (unmarshall(image as never) as Rematch);
}

function newlyOfferedOrAnswered({
  dynamodb,
}: DynamoDBRecord): Rematch | undefined {
  const before = readRematch(dynamodb?.OldImage);
  const after = readRematch(dynamodb?.NewImage);
  return after?.status === before?.status ? undefined : after;
}

export function createRematchAnnouncer(
  publish: PublishEvent,
  playerNames: PlayerNameStore,
) {
  async function describeRematch(rematch: Rematch): Promise<RematchEvent> {
    const { endedGameId, creatorPlayerId } = rematch;
    switch (rematch.status) {
      case "pending":
        return {
          type: "RematchOffered",
          endedGameId,
          creatorPlayerId,
          opponentPlayerId: rematch.opponentPlayerId,
          creatorPlayerName: await playerNames.find(creatorPlayerId),
        };
      case "accepted":
        return {
          type: "RematchAccepted",
          endedGameId,
          gameId: rematch.gameId,
          creatorPlayerId,
          opponentPlayerId: rematch.acceptorPlayerId,
          opponentPlayerName: await playerNames.find(rematch.acceptorPlayerId),
        };
      case "declined":
        return {
          type: "RematchDeclined",
          endedGameId,
          creatorPlayerId,
          opponentPlayerId: rematch.opponentPlayerId,
          opponentPlayerName: await playerNames.find(rematch.opponentPlayerId),
        };
    }
  }

  return async ({ Records }: DynamoDBStreamEvent): Promise<void> => {
    for (const record of Records) {
      const rematch = newlyOfferedOrAnswered(record);
      if (rematch) await publish(await describeRematch(rematch));
    }
  };
}
