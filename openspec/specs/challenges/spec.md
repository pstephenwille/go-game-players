# challenges Specification

## Purpose

Lets one Player start a Game with a friend by sharing a Challenge. Requests, responses and problem codes are those of the Players contract in `@pstephenwille/go-game-domain` 0.3.

## Requirements

### Requirement: Conform to the Players contract

Every response this service sends SHALL match the Players contract in the installed domain package.

#### Scenario: Each response

- **WHEN** any scenario in this spec produces a response
- **THEN** its status, media type and body match the contract

### Requirement: Create a Challenge

A Player SHALL be able to create any number of Challenges, each with an id that cannot be guessed.

#### Scenario: Challenge created

- **WHEN** a Player creates a Challenge
- **THEN** the response has status 201, the Challenge's id and a status of pending

### Requirement: Read a Challenge

Only a Challenge's own Players SHALL be able to read it. Before it is accepted, that is only the Player who created it.

#### Scenario: Pending Challenge

- **WHEN** the Player who created a pending Challenge reads it
- **THEN** the response has a status of pending

#### Scenario: Accepted Challenge

- **WHEN** each Player of an accepted Challenge reads it
- **THEN** both see the same Game id, and each sees their own Color

#### Scenario: Someone else's Challenge

- **WHEN** any other Player reads it
- **THEN** it is rejected as `not-your-challenge`

#### Scenario: Unknown Challenge

- **WHEN** a Player reads a Challenge that does not exist
- **THEN** it is rejected as `challenge-not-found`

#### Scenario: Id that is not a UUID

- **WHEN** a Player reads or accepts a Challenge with an id that is not a UUID
- **THEN** it is rejected as `challenge-not-found`

### Requirement: Accept a Challenge

The first other Player to accept a Challenge SHALL join its Game, and no one SHALL be able to accept it after that.

#### Scenario: First acceptance

- **WHEN** a Player accepts another Player's pending Challenge
- **THEN** the response has a status of accepted, a new Game id and the accepting Player's Color

#### Scenario: Repeated acceptance

- **WHEN** the Player who accepted a Challenge accepts it again
- **THEN** the response has the same Game id and Color as before

#### Scenario: Two Players accept at once

- **WHEN** two Players accept the same pending Challenge at the same moment
- **THEN** one joins the Game and the other is rejected as `challenge-already-accepted`

#### Scenario: Already accepted

- **WHEN** a third Player accepts an accepted Challenge
- **THEN** it is rejected as `challenge-already-accepted`

#### Scenario: Own Challenge

- **WHEN** a Player accepts their own Challenge, whether or not it has been accepted
- **THEN** it is rejected as `own-challenge`

#### Scenario: Unknown Challenge

- **WHEN** a Player accepts a Challenge that does not exist
- **THEN** it is rejected as `challenge-not-found`

### Requirement: Assign Colors at random

When a Challenge is accepted, its two Players SHALL be given opposite Colors, with each Player equally likely to play Black.

#### Scenario: Creator plays Black

- **WHEN** the random choice gives Black to the Player who created the Challenge
- **THEN** the accepting Player plays White

#### Scenario: Creator plays White

- **WHEN** the random choice gives White to the Player who created the Challenge
- **THEN** the accepting Player plays Black
