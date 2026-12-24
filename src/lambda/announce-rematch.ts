import { createRematchAnnouncer } from "../announce-rematch.ts";
import { playerNames, publishEvent } from "./announcing.ts";

export const handler = createRematchAnnouncer(publishEvent, playerNames);
