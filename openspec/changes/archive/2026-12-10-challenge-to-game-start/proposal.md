# Proposal

## Why

Two Players need a way to start a Game together. This change builds the Players side of the walking skeleton: sign in, create and accept a Challenge, and tell Gameplay that a Game has started.

## What Changes

- Add sign-up and sign-in, with every account given its own Player id.
- Serve the Players contract's three Challenge requests: create, read and accept.
- Assign Colors at random when a Challenge is accepted.
- Announce each Game start on an event bus that Gameplay can subscribe to.
- Deploy to the shared `dev` stage on merge to `main`, and publish the addresses other repos need.

## Capabilities

### New Capabilities

- `player-identity`: who a Player is, and how a request proves it.
- `challenges`: creating, reading and accepting a Challenge, including Color Assignment.
- `game-start`: announcing to other services that a Game has started.

### Modified Capabilities

None.

## Impact

- `go-game-players`: the first code in the repo, with its infrastructure, tests, CI and deploy.
- `go-game-domain`: version 0.3.0, which makes every id a UUID and documents two things other services rely on: the Player id in the identity token, and the event bus's addressing.
- `go-game-gameplay` (slice 6) and `go-game-fe` (slice 7) will use the user pool and the event. Neither changes now.
- AWS: a new deploy role, because the existing `github-go-game` role does not trust this repo. The user creates it.
