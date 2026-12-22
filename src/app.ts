import { randomUUID } from "node:crypto";
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { Hono } from "hono";
import { acceptChallenge } from "./accept-challenge.ts";
import { readBoardSize } from "./board-size.ts";
import { cancelChallenge } from "./cancel-challenge.ts";
import type { Challenge, Color, PendingChallenge } from "./challenge.ts";
import type { ChallengeStore } from "./challenge-store.ts";
import { readPlayerName } from "./player-name.ts";
import type { PlayerNameStore } from "./player-name-store.ts";
import { PlayersProblem } from "./players-problem.ts";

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

function describeChallenge(challenge: Challenge, playerId: string) {
  const { challengeId, status, boardSize } = challenge;
  if (status === "pending") {
    const { creatorPlayerId, createdAt } = challenge;
    return { challengeId, status, boardSize, creatorPlayerId, createdAt };
  }
  const color: Color = playerId === challenge.blackPlayerId ? "black" : "white";
  return { challengeId, status, boardSize, gameId: challenge.gameId, color };
}

export function createApp(
  challenges: ChallengeStore,
  playerNames: PlayerNameStore,
  chooseCreatorColor: () => Color,
  now: () => Date,
) {
  const app = new Hono<Environment>();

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
