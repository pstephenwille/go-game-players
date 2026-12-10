import { randomUUID } from "node:crypto";
import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import {
  type DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";

export class PlayerStore {
  readonly #database: DynamoDBDocumentClient;
  readonly #tableName: string;

  constructor(database: DynamoDBDocumentClient, tableName: string) {
    this.#database = database;
    this.#tableName = tableName;
  }

  async playerIdFor(cognitoUserId: string): Promise<string> {
    return (
      (await this.#find(cognitoUserId)) ?? (await this.#add(cognitoUserId))
    );
  }

  async #find(cognitoUserId: string): Promise<string | undefined> {
    const { Item } = await this.#database.send(
      new GetCommand({
        TableName: this.#tableName,
        Key: { cognitoUserId },
        ConsistentRead: true,
      }),
    );
    return Item?.playerId;
  }

  async #add(cognitoUserId: string): Promise<string> {
    const playerId = randomUUID();
    try {
      await this.#database.send(
        new PutCommand({
          TableName: this.#tableName,
          Item: { cognitoUserId, playerId },
          ConditionExpression: "attribute_not_exists(cognitoUserId)",
        }),
      );
      return playerId;
    } catch (error) {
      const addedMeanwhile =
        error instanceof ConditionalCheckFailedException &&
        (await this.#find(cognitoUserId));
      if (!addedMeanwhile) throw error;
      return addedMeanwhile;
    }
  }
}
