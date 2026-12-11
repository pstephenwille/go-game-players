import {
  type DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";

export class PlayerNameStore {
  readonly #database: DynamoDBDocumentClient;
  readonly #tableName: string;

  constructor(database: DynamoDBDocumentClient, tableName: string) {
    this.#database = database;
    this.#tableName = tableName;
  }

  async find(playerId: string): Promise<string | undefined> {
    const { Item } = await this.#database.send(
      new GetCommand({
        TableName: this.#tableName,
        Key: { playerId },
        ConsistentRead: true,
      }),
    );
    return Item?.playerName;
  }

  async set(playerId: string, playerName: string): Promise<void> {
    await this.#database.send(
      new PutCommand({
        TableName: this.#tableName,
        Item: { playerId, playerName },
      }),
    );
  }
}
