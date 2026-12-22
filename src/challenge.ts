import type { BoardSize } from "./board-size.ts";

export type Color = "black" | "white";

export interface PendingChallenge {
  challengeId: string;
  status: "pending";
  creatorPlayerId: string;
  boardSize: BoardSize;
  createdAt: string;
}

export interface AcceptedChallenge {
  challengeId: string;
  status: "accepted";
  creatorPlayerId: string;
  boardSize: BoardSize;
  acceptorPlayerId: string;
  gameId: string;
  blackPlayerId: string;
  whitePlayerId: string;
  gameStartedAt: string;
}

export type Challenge = PendingChallenge | AcceptedChallenge;
