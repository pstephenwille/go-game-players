import { PlayersProblem } from "./players-problem.ts";

const MIN_LENGTH = 6;
const MAX_LENGTH = 30;
const WORDS_JOINED_BY_PERIODS = /^[A-Za-z0-9]+(\.[A-Za-z0-9]+)*$/;

function isPlayerName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= MIN_LENGTH &&
    value.length <= MAX_LENGTH &&
    WORDS_JOINED_BY_PERIODS.test(value) &&
    !value.startsWith("Admin.")
  );
}

function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    throw new PlayersProblem("invalid-player-name");
  }
}

export function readPlayerName(requestBody: string): string {
  const request = parse(requestBody) as { playerName?: unknown } | null;
  const playerName = request?.playerName;
  if (!isPlayerName(playerName)) {
    throw new PlayersProblem("invalid-player-name");
  }
  return playerName;
}
