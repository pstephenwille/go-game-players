# Proposal

## Why

A Player has only a sign-in email, so opponents cannot recognize each other. Tracked as go-game-domain#21.

## What Changes

- A Player can choose a Player Name, and change it later.
- Any Player can read another's Player Name, by Player id.

Out of scope: unique names, removing a name, and filtering offensive names.

## Capabilities

### New Capabilities

- `player-names`: stores Player Names and tells Players each other's

### Modified Capabilities

None.

## Impact

- A new table, `PlayerNames`, and a new HTTP method, `PUT`. The deploy role already allows both.
- `go-game-domain` 0.7.0, which adds these requests to the Players contract and Player Name to the glossary. Existing requests do not change.
