import type { ChallengeStore } from "./challenge-store.ts";
import { PlayersProblem } from "./players-problem.ts";

export async function cancelChallenge(
  challenges: ChallengeStore,
  challengeId: string,
  playerId: string,
): Promise<void> {
  const challenge = await challenges.find(challengeId);
  if (!challenge) throw new PlayersProblem("challenge-not-found");
  if (challenge.creatorPlayerId !== playerId) {
    throw new PlayersProblem("not-your-challenge");
  }
  if (challenge.status === "accepted") {
    throw new PlayersProblem("challenge-already-accepted");
  }
  if (await challenges.deleteIfPending(challengeId)) return;
  const raced = await challenges.find(challengeId);
  throw new PlayersProblem(
    raced ? "challenge-already-accepted" : "challenge-not-found",
  );
}
