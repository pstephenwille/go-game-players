import { handle } from "hono/aws-lambda";
import { createApp } from "../app.ts";
import { ChallengeStore } from "../challenge-store.ts";
import { chooseColorAtRandom } from "../color-assignment.ts";
import { PlayerNameStore } from "../player-name-store.ts";
import { RematchStore } from "../rematch-store.ts";
import { database } from "./database.ts";
import { requiredEnvironment } from "./required-environment.ts";

const challenges = new ChallengeStore(
  database,
  requiredEnvironment("CHALLENGES_TABLE"),
);

const rematches = new RematchStore(
  database,
  requiredEnvironment("REMATCHES_TABLE"),
  requiredEnvironment("CHALLENGES_TABLE"),
);

const playerNames = new PlayerNameStore(
  database,
  requiredEnvironment("PLAYER_NAMES_TABLE"),
);

export const handler = handle(
  createApp(
    challenges,
    rematches,
    playerNames,
    chooseColorAtRandom,
    () => new Date(),
  ),
);
