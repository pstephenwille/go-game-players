export type Color = "black" | "white";

export interface PendingChallenge {
  challengeId: string;
  status: "pending";
  creatorPlayerId: string;
}

export interface AcceptedChallenge {
  challengeId: string;
  status: "accepted";
  creatorPlayerId: string;
  acceptorPlayerId: string;
  gameId: string;
  blackPlayerId: string;
  whitePlayerId: string;
}

export type Challenge = PendingChallenge | AcceptedChallenge;
