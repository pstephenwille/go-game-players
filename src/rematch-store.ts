import {
  ConditionalCheckFailedException,
  TransactionCanceledException,
  TransactionConflictException,
} from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  type DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  paginateQuery,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import type { AcceptedChallenge } from "./challenge.ts";
import type { AcceptedRematch, PendingRematch, Rematch } from "./rematch.ts";

/** The reasons DynamoDB gives when another request changed, or is changing, the same record. */
const LOST_RACE_REASONS = ["ConditionalCheckFailed", "TransactionConflict"];

export const REMATCHES_BY_CREATOR_INDEX = "ByCreator";
export const REMATCHES_BY_OPPONENT_INDEX = "ByOpponent";

function lostRace(error: unknown): boolean {
  if (error instanceof TransactionCanceledException) {
    return Boolean(
      error.CancellationReasons?.some(({ Code = "" }) =>
        LOST_RACE_REASONS.includes(Code),
      ),
    );
  }
  return (
    error instanceof ConditionalCheckFailedException ||
    error instanceof TransactionConflictException
  );
}

/** Holds while the stored Rematch is still the one the caller last read. */
function unchangedSince(latest: Rematch | undefined) {
  if (!latest) {
    return { ConditionExpression: "attribute_not_exists(endedGameId)" };
  }
  return {
    ConditionExpression: "challengeId = :challengeId AND #status = :status",
    ExpressionAttributeNames: { "#status": "status" },
    ExpressionAttributeValues: {
      ":challengeId": latest.challengeId,
      ":status": latest.status,
    },
  };
}

/** Keeps only the latest Rematch from each ended Game, so that at most one can be waiting. */
export class RematchStore {
  readonly #database: DynamoDBDocumentClient;
  readonly #tableName: string;
  readonly #challengesTableName: string;

  constructor(
    database: DynamoDBDocumentClient,
    tableName: string,
    challengesTableName: string,
  ) {
    this.#database = database;
    this.#tableName = tableName;
    this.#challengesTableName = challengesTableName;
  }

  async findLatest(endedGameId: string): Promise<Rematch | undefined> {
    const { Item } = await this.#database.send(
      new GetCommand({
        TableName: this.#tableName,
        Key: { endedGameId },
        ConsistentRead: true,
      }),
    );
    return Item as Rematch | undefined;
  }

  async listPending(playerId: string): Promise<PendingRematch[]> {
    const [offered, received] = await Promise.all([
      this.#queryPending(
        REMATCHES_BY_CREATOR_INDEX,
        "creatorPlayerId",
        playerId,
      ),
      this.#queryPending(
        REMATCHES_BY_OPPONENT_INDEX,
        "opponentPlayerId",
        playerId,
      ),
    ]);
    return [...offered, ...received].sort((first, second) =>
      second.createdAt.localeCompare(first.createdAt),
    );
  }

  /** Reads every page, because the status filter applies after each page is read. */
  async #queryPending(
    indexName: string,
    playerKey: "creatorPlayerId" | "opponentPlayerId",
    playerId: string,
  ): Promise<PendingRematch[]> {
    const pages = paginateQuery(
      { client: this.#database },
      {
        TableName: this.#tableName,
        IndexName: indexName,
        KeyConditionExpression: "#playerKey = :playerId",
        FilterExpression: "#status = :pending",
        ExpressionAttributeNames: {
          "#playerKey": playerKey,
          "#status": "status",
        },
        ExpressionAttributeValues: {
          ":playerId": playerId,
          ":pending": "pending",
        },
      },
    );
    const pending: PendingRematch[] = [];
    for await (const page of pages) {
      pending.push(...((page.Items ?? []) as PendingRematch[]));
    }
    return pending;
  }

  /** Returns false when the latest Rematch changed since the caller read it. */
  async delete(latest: PendingRematch): Promise<boolean> {
    try {
      await this.#database.send(
        new DeleteCommand({
          TableName: this.#tableName,
          Key: { endedGameId: latest.endedGameId },
          ...unchangedSince(latest),
        }),
      );
      return true;
    } catch (error) {
      if (!lostRace(error)) throw error;
      return false;
    }
  }

  /** Returns false when the latest Rematch changed since the caller read it. */
  async replace(
    latest: Rematch | undefined,
    replacement: Rematch,
  ): Promise<boolean> {
    try {
      await this.#database.send(
        new PutCommand({
          TableName: this.#tableName,
          Item: replacement,
          ...unchangedSince(latest),
        }),
      );
      return true;
    } catch (error) {
      if (!lostRace(error)) throw error;
      return false;
    }
  }

  /**
   * Also stores the accepted Challenge, because its table is where Game starts
   * are announced from and where the new Game's Players are looked up, even
   * after a later Rematch replaces this one. Returns undefined when the latest
   * Rematch changed since the caller read it.
   */
  async accept(
    pending: PendingRematch,
    challenge: AcceptedChallenge,
  ): Promise<AcceptedRematch | undefined> {
    const accepted: AcceptedRematch = {
      ...challenge,
      endedGameId: pending.endedGameId,
    };
    try {
      await this.#database.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.#tableName,
                Item: accepted,
                ...unchangedSince(pending),
              },
            },
            { Put: { TableName: this.#challengesTableName, Item: challenge } },
          ],
        }),
      );
      return accepted;
    } catch (error) {
      if (!lostRace(error)) throw error;
      return undefined;
    }
  }
}
