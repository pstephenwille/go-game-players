# go-game-players

The Players context: who a Player is, and how one challenges another to a Game. A service on AWS, built with SST, Hono and DynamoDB.

## Setup

- Once per clone: `claude plugin install core@go-game-org-ai --scope project`
- `pnpm install`. GitHub Packages needs a classic token with `read:packages` in `~/.npmrc`.
- `pnpm sst install --stage dev` downloads the types `pnpm check` needs.
- Docker must be running for the tests, which use DynamoDB Local.

## Commands

- Lint and typecheck: `pnpm check`
- Test: `pnpm test`
- Deploy: merging to `main` deploys the shared `dev` stage, then runs `pnpm test:deployed` against it. It ends with go-game-fe's two-player test, which plays on the deployed site.

## Domain

Terms, decisions and contracts come from `@pstephenwille/go-game-domain`. For a term, use the `domain` MCP server; read decisions in `node_modules/@pstephenwille/go-game-domain/docs/adr/`.

## Boundaries

- Requests, responses and events follow the contracts in `node_modules/@pstephenwille/go-game-domain/contracts/players/`. A contract change goes through a pull request to `go-game-domain`. Publishing it starts the upgrade here: `upgrade-shared-packages.yml` merges and deploys it if the checks pass, and opens an issue if they don't.
- Players knows nothing about Moves or the Board. It announces that a Game started, and Gameplay does the rest (ADR 0005).
