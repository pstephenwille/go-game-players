import { startGame } from "./accept-challenge.ts";
import type { Color } from "./challenge.ts";
import { PlayersProblem } from "./players-problem.ts";
import type { AcceptedRematch } from "./rematch.ts";
import type { RematchStore } from "./rematch-store.ts";
import { retryAfterLostRace } from "./retry-after-lost-race.ts";

export async function acceptRematch(
  rematches: RematchStore,
  endedGameId: string,
  playerId: string,
  chooseCreatorColor: () => Color,
  now: () => Date,
): Promise<AcceptedRematch> {
  return retryAfterLostRace(async () => {
    const latest = await rematches.findLatest(endedGameId);
    if (!latest || latest.status === "declined") {
      throw new PlayersProblem("challenge-not-found");
    }
    if (latest.creatorPlayerId === playerId) {
      throw new PlayersProblem("own-challenge");
    }
    if (latest.status === "accepted") return latest;
    const challenge = startGame(latest, playerId, chooseCreatorColor(), now());
    return rematches.accept(latest, challenge);
  });
}
