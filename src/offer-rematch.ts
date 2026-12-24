import { randomUUID } from "node:crypto";
import { acceptRematch } from "./accept-rematch.ts";
import type { Color } from "./challenge.ts";
import type { EndedGame } from "./ended-game.ts";
import type { PendingRematch, Rematch } from "./rematch.ts";
import type { RematchStore } from "./rematch-store.ts";
import { retryAfterLostRace } from "./retry-after-lost-race.ts";

export interface OfferedRematch {
  rematch: Rematch;
  isNew: boolean;
}

export async function offerRematch(
  rematches: RematchStore,
  endedGame: EndedGame,
  playerId: string,
  chooseCreatorColor: () => Color,
  now: () => Date,
): Promise<OfferedRematch> {
  const { endedGameId } = endedGame;
  return retryAfterLostRace(async () => {
    const latest = await rematches.findLatest(endedGameId);
    if (latest?.status === "pending") {
      const rematch =
        latest.creatorPlayerId === playerId
          ? latest
          : await acceptRematch(
              rematches,
              endedGameId,
              playerId,
              chooseCreatorColor,
              now,
            );
      return { rematch, isNew: false };
    }
    const rematch: PendingRematch = {
      ...endedGame,
      challengeId: randomUUID(),
      status: "pending",
      creatorPlayerId: playerId,
      createdAt: now().toISOString(),
    };
    const isStored = await rematches.replace(latest, rematch);
    return isStored ? { rematch, isNew: true } : undefined;
  });
}
