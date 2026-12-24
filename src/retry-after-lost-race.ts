import { setTimeout as wait } from "node:timers/promises";

const ATTEMPTS = 10;
const MILLISECONDS_BETWEEN_ATTEMPTS = 20;

/** Tries again while the attempt returns undefined, which means that someone else changed what it had read. */
export async function retryAfterLostRace<Outcome>(
  attempt: () => Promise<Outcome | undefined>,
): Promise<Outcome> {
  for (let attemptNumber = 1; attemptNumber <= ATTEMPTS; attemptNumber += 1) {
    const outcome = await attempt();
    if (outcome !== undefined) return outcome;
    await wait(MILLISECONDS_BETWEEN_ATTEMPTS);
  }
  throw new Error(`Lost the race to change a record ${ATTEMPTS} times`);
}
