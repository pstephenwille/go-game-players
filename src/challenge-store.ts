import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import {
  type DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";
import type {
  AcceptedChallenge,
  Challenge,
  PendingChallenge,
} from "./challenge.ts";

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

  /**
   * Returns whichever acceptance is stored, because when several Players accept
   * at once, the losers need to learn who won.
   */
  async acceptIfPending(
    accepted: AcceptedChallenge,
  ): Promise<AcceptedChallenge> {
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
      if (stored?.status !== "accepted") throw error;
      return stored;
    }
  }
}
