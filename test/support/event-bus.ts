import { createServer } from "node:http";
import { text } from "node:stream/consumers";
import { EventBridgeClient } from "@aws-sdk/client-eventbridge";

export interface SentEvent {
  EventBusName: string;
  Source: string;
  DetailType: string;
  Detail: string;
}

export interface FakeEventBus {
  client: EventBridgeClient;
  sentEvents: SentEvent[];
  rejectEvents(): void;
  stop(): void;
}

export async function startFakeEventBus(): Promise<FakeEventBus> {
  const sentEvents: SentEvent[] = [];
  let rejecting = false;

  const server = createServer(async (request, response) => {
    const { Entries } = JSON.parse(await text(request));
    if (!rejecting) sentEvents.push(...Entries);
    const outcome = rejecting
      ? { ErrorCode: "ThrottlingException", ErrorMessage: "Try later" }
      : { EventId: "event-1" };
    response.setHeader("content-type", "application/x-amz-json-1.1");
    response.end(
      JSON.stringify({
        FailedEntryCount: rejecting ? Entries.length : 0,
        Entries: [outcome],
      }),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("The fake event bus has no port");
  }

  return {
    client: new EventBridgeClient({
      endpoint: `http://localhost:${address.port}`,
      region: "us-east-1",
      credentials: { accessKeyId: "local", secretAccessKey: "local" },
    }),
    sentEvents,
    rejectEvents: () => {
      rejecting = true;
    },
    stop: () => server.close(),
  };
}
