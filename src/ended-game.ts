import type { BoardSize } from "./board-size.ts";
import type { ChallengeStore } from "./challenge-store.ts";
import { PlayersProblem } from "./players-problem.ts";

export interface EndedGame {
  endedGameId: string;
  boardSize: BoardSize;
  opponentPlayerId: string;
}

/** Can't check that the Game has ended, because Players is never told. The site offers Rematches only after Game End. */
export async function findEndedGame(
  challenges: ChallengeStore,
  endedGameId: string,
  playerId: string,
): Promise<EndedGame> {
  const game = await challenges.findByGame(endedGameId);
  if (!game) throw new PlayersProblem("game-not-found");
  const { blackPlayerId, whitePlayerId, boardSize } = game;
  if (playerId !== blackPlayerId && playerId !== whitePlayerId) {
    throw new PlayersProblem("not-your-game");
  }
  const opponentPlayerId =
    playerId === blackPlayerId ? whitePlayerId : blackPlayerId;
  return { endedGameId, boardSize, opponentPlayerId };
}
