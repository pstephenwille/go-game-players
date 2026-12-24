import { EventBridgeClient } from "@aws-sdk/client-eventbridge";
import { PlayerNameStore } from "../player-name-store.ts";
import { createEventPublisher } from "../publish-event.ts";
import { database } from "./database.ts";
import { requiredEnvironment } from "./required-environment.ts";

export const publishEvent = createEventPublisher(
  new EventBridgeClient(),
  requiredEnvironment("EVENT_BUS_NAME"),
);

export const playerNames = new PlayerNameStore(
  database,
  requiredEnvironment("PLAYER_NAMES_TABLE"),
);
