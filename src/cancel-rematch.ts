import { PlayersProblem } from "./players-problem.ts";
import type { PendingRematch } from "./rematch.ts";
import type { RematchStore } from "./rematch-store.ts";
import { retryAfterLostRace } from "./retry-after-lost-race.ts";

export async function cancelRematch(
  rematches: RematchStore,
  endedGameId: string,
  playerId: string,
): Promise<PendingRematch> {
  return retryAfterLostRace(async () => {
    const latest = await rematches.findLatest(endedGameId);
    if (!latest || latest.status === "declined") {
      throw new PlayersProblem("challenge-not-found");
    }
    if (latest.creatorPlayerId !== playerId) {
      throw new PlayersProblem("not-your-challenge");
    }
    if (latest.status === "accepted") {
      throw new PlayersProblem("challenge-already-accepted");
    }
    const isDeleted = await rematches.delete(latest);
    return isDeleted ? latest : undefined;
  });
}
