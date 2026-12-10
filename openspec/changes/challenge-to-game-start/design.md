# Design

## Context

See proposal.md for motivation. ADR 0005 in `go-game-domain` keeps Players and Gameplay from calling each other and requires a failed Game start to be retried or reported. Two choices the skeleton plan left open are now made: EventBridge carries the event, and this repo owns the Cognito user pool.

## Goals / Non-Goals

**Goals:**

- Accepting a Challenge is safe against races, repeats and outages.
- Gameplay can be built in slice 6 from published contracts alone.

**Non-Goals:**

- Sign-up and sign-in screens, which belong in slice 7.
- Canceling, expiring or listing Challenges.
- Profiles, Google sign-in and stages other than `dev`.

## Decisions

### One table item per Challenge, accepted with one conditional write

Accepting updates the Challenge only if it is still pending and the caller did not create it. DynamoDB decides the winner, so two Players can never both join. The same write stores the Game id and both Colors. When the condition fails, the stored item says which answer to give: own Challenge, already accepted, unknown, or a repeat.

Challenge and Game ids are random UUIDs.

### The event is sent from the table's stream

A second function reads the table's stream and sends `GameStarted` whenever a Challenge becomes accepted. Saving and announcing therefore cannot come apart: if the save succeeds, the stream carries it until it is sent. After 15 minutes of failures the record is saved to an S3 bucket, so one bad record can't block the rest. A queue would keep only a pointer to the record, which the stream forgets after a day.

Alternative rejected: sending the event inside the accept request. A crash between the save and the send would lose the Game.

EventBridge may deliver an event twice. The contract already says the Game id identifies repeats.

### Player id as a claim in the identity token

When Cognito issues a token, a pre-token-generation function looks up the account's Player id, creating one on first sign-in, and adds it as the `playerId` claim. Any service can then identify the Player from the token alone, and Gameplay never handles Cognito ids. A conditional write settles two first sign-ins at once.

Alternative rejected: using Cognito's id as the Player id. It needs no function, but replacing Cognito would change every Player id stored in a Game Record.

### API Gateway checks tokens

An HTTP API with a JWT authorizer rejects invalid tokens before any code runs. It also accepts Cognito access tokens, which have no `playerId`, so the service rejects those itself.

### Addresses are published as SSM parameters

Parameters under `/go-game/dev/players/` hold the event bus ARN, API URL, user pool id and web client id. None is secret. Gameplay and the frontend read them when they deploy.

### What changes in the domain package

Version 0.3.0 documents the `playerId` claim, and the EventBridge source (`go-game.players`) and detail type (`GameStarted`). The event's fields do not change, but their ids become UUIDs. The skeleton plan's two open decisions are marked as made.

### How it is tested

- **Unit:** Color Assignment and the event mapping.
- **Integration:** the Hono app against DynamoDB Local in Docker, covering every Challenge scenario, with each response checked against the contract's schemas.
- **Deployed:** after each deploy, a test creates two temporary Cognito users, plays through a Challenge over HTTPS, and receives the event from a `dev`-only queue subscribed to the bus. It then deletes the users.

### Tooling

SST 4, Hono 4 and Node 24 on arm64 in `us-east-1`, as in `backend-poker-timer`. Biome and TypeScript for static analysis, and Vitest for tests.

## Risks / Trade-offs

- [A failure in the token function blocks sign-in] → It makes one or two table requests, and the deployed test exercises it on every deploy.
- [Failed events can pile up unnoticed] → Acceptable without users. Add an alarm before there are any.
- [Cognito's built-in email sends about 50 messages a day] → Enough for `dev`. The tests confirm their users directly.
- [Tests leave Challenges behind in `dev`] → They are small and no one can list them.

## Migration Plan

1. The user creates a deploy role that trusts this repo's `dev` environment. This repo holds the role's policy files and the commands.
2. Merging to `main` deploys.

To roll back, revert the commit and merge. The table and user pool are kept if the app is removed.
