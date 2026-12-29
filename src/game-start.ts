import type { AcceptedChallenge } from "./challenge.ts";

/** Gameplay never creates a Game from then on (domain ADR 0021). */
const START_LIMIT_MILLISECONDS = 20 * 60 * 60 * 1000;

export interface GameStart {
  gameId: string;
  startedAt: string;
  canStillStart: boolean;
}

export function describeGameStart(
  { gameId, gameStartedAt }: AcceptedChallenge,
  now: Date,
): GameStart {
  const elapsedMilliseconds = now.getTime() - Date.parse(gameStartedAt);
  return {
    gameId,
    startedAt: gameStartedAt,
    canStillStart: elapsedMilliseconds < START_LIMIT_MILLISECONDS,
  };
}
