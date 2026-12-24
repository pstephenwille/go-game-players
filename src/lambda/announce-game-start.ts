import { createGameStartAnnouncer } from "../announce-game-start.ts";
import { playerNames, publishEvent } from "./announcing.ts";

export const handler = createGameStartAnnouncer(publishEvent, playerNames);
