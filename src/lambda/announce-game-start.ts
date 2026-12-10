import { EventBridgeClient } from "@aws-sdk/client-eventbridge";
import { createGameStartAnnouncer } from "../announce-game-start.ts";
import { requiredEnvironment } from "./required-environment.ts";

export const handler = createGameStartAnnouncer(
  new EventBridgeClient(),
  requiredEnvironment("EVENT_BUS_NAME"),
);
