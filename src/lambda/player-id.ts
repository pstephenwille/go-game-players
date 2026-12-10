import { createPlayerIdHandler } from "../player-id.ts";
import { PlayerStore } from "../player-store.ts";
import { database } from "./database.ts";
import { requiredEnvironment } from "./required-environment.ts";

export const handler = createPlayerIdHandler(
  new PlayerStore(database, requiredEnvironment("PLAYERS_TABLE")),
);
