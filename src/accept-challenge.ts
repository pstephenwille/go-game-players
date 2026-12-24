import { randomUUID } from "node:crypto";
import type {
  AcceptedChallenge,
  Color,
  PendingChallenge,
} from "./challenge.ts";
import type { ChallengeStore } from "./challenge-store.ts";
import { PlayersProblem } from "./players-problem.ts";

type ChallengeToAccept = Pick<
  PendingChallenge,
  "challengeId" | "creatorPlayerId" | "boardSize"
>;

export async function acceptChallenge(
  challenges: ChallengeStore,
  challengeId: string,
  playerId: string,
  chooseCreatorColor: () => Color,
  now: () => Date,
): Promise<AcceptedChallenge> {
  const challenge = await challenges.find(challengeId);
  if (!challenge) throw new PlayersProblem("challenge-not-found");
  if (challenge.creatorPlayerId === playerId) {
    throw new PlayersProblem("own-challenge");
  }

  const accepted =
    challenge.status === "accepted"
      ? challenge
      : await challenges.acceptIfPending(
          startGame(challenge, playerId, chooseCreatorColor(), now()),
        );
  if (!accepted) throw new PlayersProblem("challenge-not-found");
  if (accepted.acceptorPlayerId !== playerId) {
    throw new PlayersProblem("challenge-already-accepted");
  }
  return accepted;
}

export function startGame(
  { challengeId, creatorPlayerId, boardSize }: ChallengeToAccept,
  acceptorPlayerId: string,
  creatorColor: Color,
  gameStartedAt: Date,
): AcceptedChallenge {
  const [blackPlayerId, whitePlayerId] =
    creatorColor === "black"
      ? [creatorPlayerId, acceptorPlayerId]
      : [acceptorPlayerId, creatorPlayerId];
  return {
    challengeId,
    status: "accepted",
    creatorPlayerId,
    boardSize,
    acceptorPlayerId,
    gameId: randomUUID(),
    blackPlayerId,
    whitePlayerId,
    gameStartedAt: gameStartedAt.toISOString(),
  };
}
