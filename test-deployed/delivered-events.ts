import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";

const WAIT_SECONDS = 10;
const ATTEMPTS = 4;
const sqs = new SQSClient();

export interface DeliveredEvent {
  source: string;
  "detail-type": string;
  detail: { gameId?: string; endedGameId?: string };
}

/** Kept, because reading an event for one test takes it off the queue for the next. */
const receivedEvents: DeliveredEvent[] = [];

async function receiveEvents(queueUrl: string): Promise<void> {
  const { Messages = [] } = await sqs.send(
    new ReceiveMessageCommand({
      QueueUrl: queueUrl,
      WaitTimeSeconds: WAIT_SECONDS,
      MaxNumberOfMessages: 10,
    }),
  );
  for (const { Body = "", ReceiptHandle } of Messages) {
    await sqs.send(
      new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle }),
    );
    receivedEvents.push(JSON.parse(Body));
  }
}

async function waitForEvent(
  queueUrl: string,
  description: string,
  isAwaited: (event: DeliveredEvent) => boolean,
): Promise<DeliveredEvent> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const alreadyReceived = receivedEvents.find(isAwaited);
    if (alreadyReceived) return alreadyReceived;
    await receiveEvents(queueUrl);
  }
  const lastReceived = receivedEvents.find(isAwaited);
  if (lastReceived) return lastReceived;
  throw new Error(`No event announced ${description}`);
}

export function waitForGameStart(
  queueUrl: string,
  gameId: string,
): Promise<DeliveredEvent> {
  return waitForEvent(
    queueUrl,
    `game ${gameId}`,
    (event) =>
      event["detail-type"] === "GameStarted" && event.detail.gameId === gameId,
  );
}

export function waitForRematchEvent(
  queueUrl: string,
  type: "RematchOffered" | "RematchAccepted" | "RematchDeclined",
  endedGameId: string,
): Promise<DeliveredEvent> {
  return waitForEvent(
    queueUrl,
    `${type} for game ${endedGameId}`,
    (event) =>
      event["detail-type"] === type && event.detail.endedGameId === endedGameId,
  );
}
