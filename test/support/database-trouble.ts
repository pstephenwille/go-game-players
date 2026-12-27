import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

type Write =
  | "PutItemCommand"
  | "DeleteItemCommand"
  | "TransactWriteItemsCommand";

/** Makes something happen at the worst moment, which a real race only does sometimes. */
export function justBeforeNext(
  database: DynamoDBDocumentClient,
  write: Write,
  interrupt: () => Promise<unknown>,
): void {
  let hasInterrupted = false;
  database.middlewareStack.add(
    (next, { commandName }) =>
      async (request) => {
        if (commandName === write && !hasInterrupted) {
          hasInterrupted = true;
          await interrupt();
        }
        return next(request);
      },
    { step: "initialize" },
  );
}

/**
 * DynamoDB may answer from a copy that lacks the last change, unless a read asks
 * for the latest. DynamoDB Local never does, so this answers as if nothing was saved.
 */
export function answerFromOutdatedCopy(database: DynamoDBDocumentClient): void {
  database.middlewareStack.add(
    (next, { commandName }) =>
      async (request) => {
        const asksForLatest =
          "ConsistentRead" in request.input && request.input.ConsistentRead;
        return commandName === "GetItemCommand" && !asksForLatest
          ? { response: undefined, output: { $metadata: {} } }
          : next(request);
      },
    { step: "initialize" },
  );
}
