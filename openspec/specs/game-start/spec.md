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

Once a Challenge is accepted, its Game start SHALL be announced at least once. If it still cannot be sent after 20 hours, the Game is called off and the owner is told.

#### Scenario: Event bus unavailable

- **WHEN** a Challenge is accepted while the event bus cannot be reached
- **THEN** the acceptance still succeeds, and the event is sent once the bus recovers

#### Scenario: Event that cannot be sent

- **WHEN** sending a Game's start has failed for 15 minutes
- **THEN** the owner is told, and it is tried again until 20 hours have passed

#### Scenario: Event that cannot be sent within 20 hours

- **WHEN** sending a Game's start still fails after 20 hours
- **THEN** the owner is told, the event is kept for 14 days so that the cause can be found, and later Game starts are still announced

### Requirement: Say whether a Game can still be created

Either Player of a Game SHALL be able to read when its Challenge was accepted, and whether the Game can still be created.

#### Scenario: Within 20 hours

- **WHEN** a Player of the Game reads it within 20 hours of the Challenge being accepted
- **THEN** the response says that the Game can still be created

#### Scenario: After 20 hours

- **WHEN** a Player of the Game reads it 20 hours or more after the Challenge was accepted
- **THEN** the response says that the Game can't be created any more

#### Scenario: Anyone else, or an unknown Game

- **WHEN** someone else reads it, or no accepted Challenge led to the Game
- **THEN** the request is rejected

### Requirement: Publish where to subscribe

The service SHALL publish the addresses of its event bus, API and user pool where other services' deployments can read them.

#### Scenario: Another service deploys

- **WHEN** another service's deployment looks up the event bus and user pool
- **THEN** it finds them without this repo's code being consulted
