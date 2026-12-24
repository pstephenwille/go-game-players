import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  type DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  paginateQuery,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import type {
  AcceptedChallenge,
  Challenge,
  PendingChallenge,
} from "./challenge.ts";

export const BY_CREATOR_INDEX = "ByCreator";
export const BY_GAME_INDEX = "ByGame";

export class ChallengeStore {
  readonly #database: DynamoDBDocumentClient;
  readonly #tableName: string;

  constructor(database: DynamoDBDocumentClient, tableName: string) {
    this.#database = database;
    this.#tableName = tableName;
  }

  async add(challenge: PendingChallenge): Promise<void> {
    await this.#database.send(
      new PutCommand({ TableName: this.#tableName, Item: challenge }),
    );
  }

  async find(challengeId: string): Promise<Challenge | undefined> {
    const { Item } = await this.#database.send(
      new GetCommand({
        TableName: this.#tableName,
        Key: { challengeId },
        ConsistentRead: true,
      }),
    );
    return Item as Challenge | undefined;
  }

  /** Finds the accepted Challenge that started the Game, which records who plays in it. */
  async findByGame(gameId: string): Promise<AcceptedChallenge | undefined> {
    const { Items = [] } = await this.#database.send(
      new QueryCommand({
        TableName: this.#tableName,
        IndexName: BY_GAME_INDEX,
        KeyConditionExpression: "gameId = :gameId",
        ExpressionAttributeValues: { ":gameId": gameId },
      }),
    );
    return Items[0] as AcceptedChallenge | undefined;
  }

  /** Returns false when the Challenge was no longer pending, because an acceptance or another cancel got there first. */
  async deleteIfPending(challengeId: string): Promise<boolean> {
    try {
      await this.#database.send(
        new DeleteCommand({
          TableName: this.#tableName,
          Key: { challengeId },
          ConditionExpression: "#status = :pending",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: { ":pending": "pending" },
        }),
      );
      return true;
    } catch (error) {
      if (!(error instanceof ConditionalCheckFailedException)) throw error;
      return false;
    }
  }

  /** Reads every page, because the status filter applies after each page is read. */
  async listPending(creatorPlayerId: string): Promise<PendingChallenge[]> {
    const pages = paginateQuery(
      { client: this.#database },
      {
        TableName: this.#tableName,
        IndexName: BY_CREATOR_INDEX,
        KeyConditionExpression: "creatorPlayerId = :creatorPlayerId",
        FilterExpression: "#status = :pending",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ":creatorPlayerId": creatorPlayerId,
          ":pending": "pending",
        },
        ScanIndexForward: false,
      },
    );
    const pending: PendingChallenge[] = [];
    for await (const page of pages) {
      pending.push(...((page.Items ?? []) as PendingChallenge[]));
    }
    return pending;
  }

  /**
   * Returns whichever acceptance is stored, because when several Players accept
   * at once, the losers need to learn who won. Returns undefined when the
   * Challenge was canceled first.
   */
  async acceptIfPending(
    accepted: AcceptedChallenge,
  ): Promise<AcceptedChallenge | undefined> {
    try {
      await this.#database.send(
        new PutCommand({
          TableName: this.#tableName,
          Item: accepted,
          ConditionExpression: "#status = :pending",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: { ":pending": "pending" },
        }),
      );
      return accepted;
    } catch (error) {
      if (!(error instanceof ConditionalCheckFailedException)) throw error;
      const stored = await this.find(accepted.challengeId);
      if (!stored) return undefined;
      if (stored.status !== "accepted") throw error;
      return stored;
    }
  }
}
