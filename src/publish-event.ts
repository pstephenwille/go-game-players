import {
  type EventBridgeClient,
  PutEventsCommand,
} from "@aws-sdk/client-eventbridge";

const EVENT_SOURCE = "go-game.players";

export type PublishEvent = (event: { type: string }) => Promise<void>;

export function createEventPublisher(
  eventBridge: EventBridgeClient,
  eventBusName: string,
): PublishEvent {
  return async (event) => {
    const { FailedEntryCount, Entries } = await eventBridge.send(
      new PutEventsCommand({
        Entries: [
          {
            EventBusName: eventBusName,
            Source: EVENT_SOURCE,
            DetailType: event.type,
            Detail: JSON.stringify(event),
          },
        ],
      }),
    );
    if (FailedEntryCount) {
      throw new Error(
        `Could not publish ${JSON.stringify(event)}: ${Entries?.[0]?.ErrorCode}`,
      );
    }
  };
}
