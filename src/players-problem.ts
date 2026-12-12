const PROBLEMS = {
  "invalid-player-name": { status: 400, title: "Not a usable Player Name" },
  "invalid-board-size": {
    status: 400,
    title: "Choose a Board Size of 9, 13 or 19",
  },
  unauthenticated: { status: 401, title: "Sign in as a Player" },
  "not-your-challenge": {
    status: 403,
    title: "You are not one of this Challenge's Players",
  },
  "challenge-not-found": { status: 404, title: "No such Challenge" },
  "challenge-already-accepted": {
    status: 409,
    title: "Another Player already accepted this Challenge",
  },
  "own-challenge": {
    status: 409,
    title: "You cannot accept your own Challenge",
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
