const PROBLEMS = {
  "invalid-player-name": { status: 400, title: "Not a usable Player Name" },
  "invalid-board-size": {
    status: 400,
    title: "Choose a Board Size of 9, 13 or 19",
  },
  unauthenticated: { status: 401, title: "Sign in as a Player" },
  "not-your-challenge": {
    status: 403,
    title: "This Challenge is not yours",
  },
  "not-your-game": {
    status: 403,
    title: "You are not one of this Game's Players",
  },
  "game-not-found": { status: 404, title: "No such Game" },
  "challenge-not-found": { status: 404, title: "No such Challenge" },
  "challenge-already-accepted": {
    status: 409,
    title: "This Challenge was already accepted",
  },
  "own-challenge": {
    status: 409,
    title: "You cannot answer your own Challenge",
  },
} as const;

export type ProblemCode = keyof typeof PROBLEMS;

export class PlayersProblem extends Error {
  readonly code: ProblemCode;

  constructor(code: ProblemCode) {
    super(PROBLEMS[code].title);
    this.code = code;
  }

  get status() {
    return PROBLEMS[this.code].status;
  }
}
