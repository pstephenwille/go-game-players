# Tasks

Each behavior is built test first.

## 1. Contract

- [x] 1.1 In `go-game-domain`, add Player Name to the glossary, add both requests to the Players contract, publish 0.7.0
- [x] 1.2 Upgrade to 0.7.0 here; the existing tests pass

## 2. Player Names

- [x] 2.1 Choose and read a name; tests cover each scenario
- [x] 2.2 Reject unusable names; tests cover each scenario

## 3. Deploy

- [x] 3.1 Add the table and the `PUT` route; a deployed test chooses a name and reads it as another Player
- [x] 3.2 Run `pnpm check` and `pnpm test`; both pass

## Workflow follow-up

- Each pull request gets its own ticket, closed when merged.
- Merge, and confirm the deployed tests pass.
