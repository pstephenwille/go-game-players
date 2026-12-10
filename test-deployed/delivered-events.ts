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
  detail: { gameId: string };
}

export async function waitForGameStart(
  queueUrl: string,
  gameId: string,
): Promise<DeliveredEvent> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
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
      const event: DeliveredEvent = JSON.parse(Body);
      if (event.detail.gameId === gameId) return event;
    }
  }
  throw new Error(`No event announced game ${gameId}`);
}
