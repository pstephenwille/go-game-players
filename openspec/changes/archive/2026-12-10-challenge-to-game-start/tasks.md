# Tasks

Each behavior is built test-first: one failing test, then the code that passes it.

## 1. Setup

- [x] 1.1 Publish domain 0.3.0 with UUID ids, the token claim and event addressing; verify it installs here
- [x] 1.2 Scaffold the repo as a consumer of domain 0.3.0, with CLAUDE.md, Biome, TypeScript, Vitest and CI; verify CI passes

## 2. Challenges

- [x] 2.1 Run DynamoDB Local for tests, locally and in CI; verify a test writes and reads an item
- [x] 2.2 Create and read a Challenge; verify a test for each scenario under "Create a Challenge" and "Read a Challenge", with responses checked against the contract
- [x] 2.3 Accept a Challenge and assign Colors; verify a test for each scenario under "Accept a Challenge" and "Assign Colors at random", including simultaneous acceptance
- [x] 2.4 Reject a request whose token has no Player id; verify its test passes

## 3. Game start and Player id

- [x] 3.1 Turn stream records into `GameStarted` events; verify tests for both "Announce every Game start" scenarios and for a failed send being retried
- [x] 3.2 Give each account one Player id; verify a test for each scenario under "Give each account one Player id"

## 4. Deploy

- [x] 4.1 Define the infrastructure in SST, including the failed-event bucket and published parameters; verify the typecheck passes
- [x] 4.2 Write the deploy role's policy files and setup commands for the user; verify the user has created the role
- [x] 4.3 Deploy to `dev` on merge to `main`; verify the workflow succeeds
- [x] 4.4 Run the deployed test after each deploy; verify it covers "Require a valid identity token" and receives a matching `GameStarted` event, and that the parameters can be read

## Workflow follow-up

- Link this change from go-game-players issue #1, and close the issue after 4.4.
- Check "Create an account" by signing up with a real email address. Moved to slice 7 (go-game-fe issue #1), which builds the sign-up screen.
- Archive the change.
