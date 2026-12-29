import { randomUUID } from "node:crypto";
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { type Context, Hono } from "hono";
import { acceptChallenge } from "./accept-challenge.ts";
import { acceptRematch } from "./accept-rematch.ts";
import { readBoardSize } from "./board-size.ts";
import { cancelChallenge } from "./cancel-challenge.ts";
import { cancelRematch } from "./cancel-rematch.ts";
import type {
  AcceptedChallenge,
  Challenge,
  Color,
  PendingChallenge,
} from "./challenge.ts";
import type { ChallengeStore } from "./challenge-store.ts";
import { declineRematch } from "./decline-rematch.ts";
import { findEndedGame } from "./ended-game.ts";
import { findGame } from "./find-game.ts";
import { describeGameStart } from "./game-start.ts";
import { offerRematch } from "./offer-rematch.ts";
import { readPlayerName } from "./player-name.ts";
import type { PlayerNameStore } from "./player-name-store.ts";
import { PlayersProblem } from "./players-problem.ts";
import type { Rematch } from "./rematch.ts";
import type { RematchStore } from "./rematch-store.ts";

interface Environment {
  Bindings: { event: APIGatewayProxyEventV2WithJWTAuthorizer };
  Variables: { playerId: string };
}

/** A pending Challenge is open to whoever has its link, so a friend can see it before accepting. */
function mayRead(challenge: Challenge, playerId: string): boolean {
  return (
    challenge.status === "pending" ||
    playerId === challenge.creatorPlayerId ||
    playerId === challenge.acceptorPlayerId
  );
}

function colorOf(accepted: AcceptedChallenge, playerId: string): Color {
  return playerId === accepted.blackPlayerId ? "black" : "white";
}

function describeChallenge(challenge: Challenge, playerId: string) {
  const { challengeId, status, boardSize } = challenge;
  if (status === "pending") {
    const { creatorPlayerId, createdAt } = challenge;
    return { challengeId, status, boardSize, creatorPlayerId, createdAt };
  }
  const { gameId } = challenge;
  const color = colorOf(challenge, playerId);
  return { challengeId, status, boardSize, gameId, color };
}

function describeRematch(rematch: Rematch, playerId: string) {
  const { status, endedGameId, boardSize } = rematch;
  if (status === "accepted") {
    const { gameId } = rematch;
    const color = colorOf(rematch, playerId);
    return { status, endedGameId, boardSize, gameId, color };
  }
  const { creatorPlayerId, opponentPlayerId, createdAt } = rematch;
  return {
    status,
    endedGameId,
    boardSize,
    creatorPlayerId,
    opponentPlayerId,
    createdAt,
  };
}

export function createApp(
  challenges: ChallengeStore,
  rematches: RematchStore,
  playerNames: PlayerNameStore,
  chooseCreatorColor: () => Color,
  now: () => Date,
) {
  const app = new Hono<Environment>();

  function endedGameIn(
    context: Context<Environment, "/games/:endedGameId/rematch">,
  ) {
    return findEndedGame(
      challenges,
      context.req.param("endedGameId"),
      context.get("playerId"),
    );
  }

  app.use(async (context, next) => {
    const { claims } = context.env.event.requestContext.authorizer.jwt;
    if (!claims.playerId) throw new PlayersProblem("unauthenticated");
    context.set("playerId", String(claims.playerId));
    await next();
  });

  app.post("/challenges", async (context) => {
    const playerId = context.get("playerId");
    const challenge: PendingChallenge = {
      challengeId: randomUUID(),
      status: "pending",
      creatorPlayerId: playerId,
      boardSize: readBoardSize(await context.req.text()),
      createdAt: now().toISOString(),
    };
    await challenges.add(challenge);
    return context.json(describeChallenge(challenge, playerId), 201);
  });

  app.get("/challenges", async (context) => {
    const playerId = context.get("playerId");
    const pending = await challenges.listPending(playerId);
    return context.json({
      challenges: pending.map((challenge) =>
        describeChallenge(challenge, playerId),
      ),
    });
  });

  app.get("/challenges/:challengeId", async (context) => {
    const playerId = context.get("playerId");
    const challenge = await challenges.find(context.req.param("challengeId"));
    if (!challenge) throw new PlayersProblem("challenge-not-found");
    if (!mayRead(challenge, playerId)) {
      throw new PlayersProblem("not-your-challenge");
    }
    return context.json(describeChallenge(challenge, playerId));
  });

  app.delete("/challenges/:challengeId", async (context) => {
    await cancelChallenge(
      challenges,
      context.req.param("challengeId"),
      context.get("playerId"),
    );
    return context.body(null, 204);
  });

  app.post("/challenges/:challengeId/acceptance", async (context) => {
    const playerId = context.get("playerId");
    const accepted = await acceptChallenge(
      challenges,
      context.req.param("challengeId"),
      playerId,
      chooseCreatorColor,
      now,
    );
    return context.json(describeChallenge(accepted, playerId));
  });

  app.get("/rematches", async (context) => {
    const playerId = context.get("playerId");
    const pending = await rematches.listPending(playerId);
    return context.json({
      rematches: pending.map((rematch) => describeRematch(rematch, playerId)),
    });
  });

  app.get("/games/:gameId/start", async (context) => {
    const game = await findGame(
      challenges,
      context.req.param("gameId"),
      context.get("playerId"),
    );
    return context.json(describeGameStart(game, now()));
  });

  app.get("/games/:endedGameId/rematch", async (context) => {
    const playerId = context.get("playerId");
    const { endedGameId } = await endedGameIn(context);
    const latest = await rematches.findLatest(endedGameId);
    return context.json({
      rematch: latest && describeRematch(latest, playerId),
    });
  });

  app.post("/games/:endedGameId/rematch", async (context) => {
    const playerId = context.get("playerId");
    const endedGame = await endedGameIn(context);
    const { rematch, isNew } = await offerRematch(
      rematches,
      endedGame,
      playerId,
      chooseCreatorColor,
      now,
    );
    return context.json(describeRematch(rematch, playerId), isNew ? 201 : 200);
  });

  app.post("/games/:endedGameId/rematch/acceptance", async (context) => {
    const playerId = context.get("playerId");
    const { endedGameId } = await endedGameIn(context);
    const accepted = await acceptRematch(
      rematches,
      endedGameId,
      playerId,
      chooseCreatorColor,
      now,
    );
    return context.json(describeRematch(accepted, playerId));
  });

  app.post("/games/:endedGameId/rematch/decline", async (context) => {
    const playerId = context.get("playerId");
    const { endedGameId } = await endedGameIn(context);
    const declined = await declineRematch(rematches, endedGameId, playerId);
    return context.json(describeRematch(declined, playerId));
  });

  app.delete("/games/:endedGameId/rematch", async (context) => {
    const playerId = context.get("playerId");
    const { endedGameId } = await endedGameIn(context);
    await cancelRematch(rematches, endedGameId, playerId);
    return context.body(null, 204);
  });

  app.get("/players/:playerId", async (context) => {
    const playerId = context.req.param("playerId");
    const playerName = await playerNames.find(playerId);
    return context.json({ playerId, playerName });
  });

  app.put("/player-name", async (context) => {
    const playerId = context.get("playerId");
    const playerName = readPlayerName(await context.req.text());
    await playerNames.set(playerId, playerName);
    return context.json({ playerId, playerName });
  });

  app.onError((error, context) => {
    if (!(error instanceof PlayersProblem)) throw error;
    const { status, code, message } = error;
    return context.json({ title: message, status, code }, status, {
      "content-type": "application/problem+json",
    });
  });

  return app;
}
