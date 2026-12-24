import { PlayersProblem } from "./players-problem.ts";
import type { DeclinedRematch } from "./rematch.ts";
import type { RematchStore } from "./rematch-store.ts";
import { retryAfterLostRace } from "./retry-after-lost-race.ts";

export async function declineRematch(
  rematches: RematchStore,
  endedGameId: string,
  playerId: string,
): Promise<DeclinedRematch> {
  return retryAfterLostRace(async () => {
    const latest = await rematches.findLatest(endedGameId);
    if (!latest || latest.status === "declined") {
      throw new PlayersProblem("challenge-not-found");
    }
    if (latest.creatorPlayerId === playerId) {
      throw new PlayersProblem("own-challenge");
    }
    if (latest.status === "accepted") {
      throw new PlayersProblem("challenge-already-accepted");
    }
    const declined: DeclinedRematch = { ...latest, status: "declined" };
    const isStored = await rematches.replace(latest, declined);
    return isStored ? declined : undefined;
  });
}
