import { setTimeout as wait } from "node:timers/promises";
import { DynamoDBClient, paginateListTables } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  paginateScan,
} from "@aws-sdk/lib-dynamodb";

const PLAYERS_TABLE = "go-game-players-dev-PlayersTable-";
const PLAYER_NAMES_TABLE = "go-game-players-dev-PlayerNamesTable-";
const CHALLENGES_TABLE = "go-game-players-dev-ChallengesTable-";
const REMATCHES_TABLE = "go-game-players-dev-RematchesTable-";
const GAMES_TABLE = "go-game-gameplay-dev-GamesTable-";
const GAME_CREATION_ATTEMPTS = 60;
const GAME_CREATION_POLL_MILLISECONDS = 1000;

const client = new DynamoDBClient({ region: "us-east-1" });
const database = DynamoDBDocumentClient.from(client);

async function findTable(namePrefix: string): Promise<string> {
  for await (const { TableNames = [] } of paginateListTables({ client }, {})) {
    const tableName = TableNames.find((name) => name.startsWith(namePrefix));
    if (tableName) return tableName;
  }
  throw new Error(`No table's name starts with ${namePrefix}`);
}

async function deleteRecord(
  tablePrefix: string,
  key: Record<string, string>,
): Promise<Record<string, unknown> | undefined> {
  const { Attributes } = await database.send(
    new DeleteCommand({
      TableName: await findTable(tablePrefix),
      Key: key,
      ReturnValues: "ALL_OLD",
    }),
  );
  return Attributes;
}

/** Waits for the Game, because one that starts during cleanup would be left behind. */
async function deleteGame(gameId: string): Promise<void> {
  for (let attempt = 0; attempt < GAME_CREATION_ATTEMPTS; attempt += 1) {
    if (await deleteRecord(GAMES_TABLE, { gameId })) return;
    await wait(GAME_CREATION_POLL_MILLISECONDS);
  }
  throw new Error(`Game ${gameId} was never created, so never deleted`);
}

async function deleteChallengesOf(playerId: string): Promise<void> {
  const challengesOfPlayer = paginateScan(
    { client: database },
    {
      TableName: await findTable(CHALLENGES_TABLE),
      FilterExpression: "creatorPlayerId = :playerId",
      ExpressionAttributeValues: { ":playerId": playerId },
    },
  );
  for await (const { Items = [] } of challengesOfPlayer) {
    for (const { challengeId, gameId } of Items) {
      if (gameId) {
        await deleteGame(gameId);
        await deleteRecord(REMATCHES_TABLE, { endedGameId: gameId });
      }
      await deleteRecord(CHALLENGES_TABLE, { challengeId });
    }
  }
}

/** Deletes everything the services stored for a deleted test account. */
export async function deleteRecordsOf(cognitoUserId: string): Promise<void> {
  const player = await deleteRecord(PLAYERS_TABLE, { cognitoUserId });
  if (!player) return;
  const playerId = String(player.playerId);
  await deleteRecord(PLAYER_NAMES_TABLE, { playerId });
  await deleteChallengesOf(playerId);
}
