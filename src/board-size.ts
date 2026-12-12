import { PlayersProblem } from "./players-problem.ts";

const BOARD_SIZES = [9, 13, 19] as const;

export type BoardSize = (typeof BOARD_SIZES)[number];

function isBoardSize(value: unknown): value is BoardSize {
  return BOARD_SIZES.some((boardSize) => boardSize === value);
}

function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    throw new PlayersProblem("invalid-board-size");
  }
}

export function readBoardSize(requestBody: string): BoardSize {
  const request = parse(requestBody) as { boardSize?: unknown } | null;
  const boardSize = request?.boardSize;
  if (!isBoardSize(boardSize)) throw new PlayersProblem("invalid-board-size");
  return boardSize;
}
