import type { AcceptedChallenge } from "./challenge.ts";
import type { ChallengeStore } from "./challenge-store.ts";
import { PlayersProblem } from "./players-problem.ts";

/** Finds the accepted Challenge that led to the Game, for its two Players only. */
export async function findGame(
  challenges: ChallengeStore,
  gameId: string,
  playerId: string,
): Promise<AcceptedChallenge> {
  const game = await challenges.findByGame(gameId);
  if (!game) throw new PlayersProblem("game-not-found");
  if (playerId !== game.blackPlayerId && playerId !== game.whitePlayerId) {
    throw new PlayersProblem("not-your-game");
  }
  return game;
}
