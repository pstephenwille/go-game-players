# game-start Specification

## Purpose

Tells other services that a Game has started, so Gameplay can create it without calling Players. The event is `GameStarted` in the Players contract of `@pstephenwille/go-game-domain` 0.3.

## Requirements

### Requirement: Announce every Game start

Accepting a Challenge SHALL cause a `GameStarted` event that matches the Players contract.

#### Scenario: Challenge accepted

- **WHEN** a Challenge is accepted
- **THEN** a subscriber receives an event with the Game id, the Player id for each Color and the Challenge's Board Size

#### Scenario: Player Names

- **WHEN** a Challenge is accepted
- **THEN** the event carries the Player Name of each Player who has one, and none for a Player who doesn't

#### Scenario: Nothing to announce

- **WHEN** a Challenge is created, its acceptance is repeated or an acceptance is rejected
- **THEN** no new Game is announced

### Requirement: Never lose a Game start

Once a Challenge is accepted, its Game start SHALL be announced at least once, or be kept for a person to act on if it still cannot be sent.

#### Scenario: Event bus unavailable

- **WHEN** a Challenge is accepted while the event bus cannot be reached
- **THEN** the acceptance still succeeds, and the event is sent once the bus recovers

#### Scenario: Event that cannot be sent

- **WHEN** sending an event keeps failing until the retries run out
- **THEN** it is kept where a person can find it, and later Game starts are still announced

### Requirement: Publish where to subscribe

The service SHALL publish the addresses of its event bus, API and user pool where other services' deployments can read them.

#### Scenario: Another service deploys

- **WHEN** another service's deployment looks up the event bus and user pool
- **THEN** it finds them without this repo's code being consulted
