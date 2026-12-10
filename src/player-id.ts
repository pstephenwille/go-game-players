import type { PreTokenGenerationTriggerEvent } from "aws-lambda";
import type { PlayerStore } from "./player-store.ts";

export function createPlayerIdHandler(players: PlayerStore) {
  return async (
    event: PreTokenGenerationTriggerEvent,
  ): Promise<PreTokenGenerationTriggerEvent> => {
    const playerId = await players.playerIdFor(
      event.request.userAttributes.sub,
    );
    event.response.claimsOverrideDetails = {
      claimsToAddOrOverride: { playerId },
    };
    return event;
  };
}
