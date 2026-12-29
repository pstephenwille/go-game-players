import type { BoardSize } from "./board-size.ts";
import type { ChallengeStore } from "./challenge-store.ts";
import { findGame } from "./find-game.ts";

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
  const { blackPlayerId, whitePlayerId, boardSize } = await findGame(
    challenges,
    endedGameId,
    playerId,
  );
  const opponentPlayerId =
    playerId === blackPlayerId ? whitePlayerId : blackPlayerId;
  return { endedGameId, boardSize, opponentPlayerId };
}
