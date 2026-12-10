import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { expect, test } from "vitest";
import { connectToDynamoDbLocal, createTable } from "./support/tables.ts";

test("a table in DynamoDB Local keeps what is written to it", async () => {
  const database = connectToDynamoDbLocal();
  const tableName = await createTable(database, "id");
  const item = { id: "one", color: "black" };

  await database.send(new PutCommand({ TableName: tableName, Item: item }));
  const result = await database.send(
    new GetCommand({ TableName: tableName, Key: { id: "one" } }),
  );

  expect(result.Item).toEqual(item);
});
