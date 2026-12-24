import { randomUUID } from "node:crypto";
import { CreateTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { inject } from "vitest";
import { BY_CREATOR_INDEX, BY_GAME_INDEX } from "../../src/challenge-store.ts";
import {
  REMATCHES_BY_CREATOR_INDEX,
  REMATCHES_BY_OPPONENT_INDEX,
} from "../../src/rematch-store.ts";

export function connectToDynamoDbLocal(): DynamoDBDocumentClient {
  return DynamoDBDocumentClient.from(
    new DynamoDBClient({
      endpoint: inject("dynamoDbEndpoint"),
      region: "us-east-1",
      credentials: { accessKeyId: "local", secretAccessKey: "local" },
    }),
  );
}

export async function createTable(
  database: DynamoDBDocumentClient,
  keyName: string,
): Promise<string> {
  const tableName = `test-${randomUUID()}`;
  await database.send(
    new CreateTableCommand({
      TableName: tableName,
      AttributeDefinitions: [{ AttributeName: keyName, AttributeType: "S" }],
      KeySchema: [{ AttributeName: keyName, KeyType: "HASH" }],
      BillingMode: "PAY_PER_REQUEST",
    }),
  );
  return tableName;
}

/** Mirrors the deployed Challenges table, indexes included, so listing is tested against a real query. */
export async function createChallengesTable(
  database: DynamoDBDocumentClient,
): Promise<string> {
  const tableName = `test-${randomUUID()}`;
  await database.send(
    new CreateTableCommand({
      TableName: tableName,
      AttributeDefinitions: [
        { AttributeName: "challengeId", AttributeType: "S" },
        { AttributeName: "creatorPlayerId", AttributeType: "S" },
        { AttributeName: "createdAt", AttributeType: "S" },
        { AttributeName: "gameId", AttributeType: "S" },
      ],
      KeySchema: [{ AttributeName: "challengeId", KeyType: "HASH" }],
      GlobalSecondaryIndexes: [
        {
          IndexName: BY_CREATOR_INDEX,
          KeySchema: [
            { AttributeName: "creatorPlayerId", KeyType: "HASH" },
            { AttributeName: "createdAt", KeyType: "RANGE" },
          ],
          Projection: { ProjectionType: "ALL" },
        },
        {
          IndexName: BY_GAME_INDEX,
          KeySchema: [{ AttributeName: "gameId", KeyType: "HASH" }],
          Projection: { ProjectionType: "ALL" },
        },
      ],
      BillingMode: "PAY_PER_REQUEST",
    }),
  );
  return tableName;
}

/** Mirrors the deployed Rematches table, indexes included. */
export async function createRematchesTable(
  database: DynamoDBDocumentClient,
): Promise<string> {
  const tableName = `test-${randomUUID()}`;
  await database.send(
    new CreateTableCommand({
      TableName: tableName,
      AttributeDefinitions: [
        { AttributeName: "endedGameId", AttributeType: "S" },
        { AttributeName: "creatorPlayerId", AttributeType: "S" },
        { AttributeName: "opponentPlayerId", AttributeType: "S" },
        { AttributeName: "createdAt", AttributeType: "S" },
      ],
      KeySchema: [{ AttributeName: "endedGameId", KeyType: "HASH" }],
      GlobalSecondaryIndexes: [
        {
          IndexName: REMATCHES_BY_CREATOR_INDEX,
          KeySchema: [
            { AttributeName: "creatorPlayerId", KeyType: "HASH" },
            { AttributeName: "createdAt", KeyType: "RANGE" },
          ],
          Projection: { ProjectionType: "ALL" },
        },
        {
          IndexName: REMATCHES_BY_OPPONENT_INDEX,
          KeySchema: [
            { AttributeName: "opponentPlayerId", KeyType: "HASH" },
            { AttributeName: "createdAt", KeyType: "RANGE" },
          ],
          Projection: { ProjectionType: "ALL" },
        },
      ],
      BillingMode: "PAY_PER_REQUEST",
    }),
  );
  return tableName;
}
