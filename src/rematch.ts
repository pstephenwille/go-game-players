import type { BoardSize } from "./board-size.ts";
import type { AcceptedChallenge } from "./challenge.ts";

interface OfferedRematch {
  challengeId: string;
  endedGameId: string;
  boardSize: BoardSize;
  creatorPlayerId: string;
  opponentPlayerId: string;
  createdAt: string;
}

export interface PendingRematch extends OfferedRematch {
  status: "pending";
}

export interface DeclinedRematch extends OfferedRematch {
  status: "declined";
}

export interface AcceptedRematch extends AcceptedChallenge {
  endedGameId: string;
}

export type Rematch = PendingRematch | AcceptedRematch | DeclinedRematch;
