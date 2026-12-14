# challenges Specification

## Purpose

Lets one Player start a Game with a friend by sharing a Challenge. Requests, responses and problem codes are those of the Players contract in `@pstephenwille/go-game-domain` 0.16.

## Requirements

### Requirement: Conform to the Players contract

Every response this service sends SHALL match the Players contract in the installed domain package.

#### Scenario: Each response

- **WHEN** any scenario in this spec produces a response
- **THEN** its status, media type and body match the contract

### Requirement: Create a Challenge

A Player SHALL be able to create any number of Challenges, each with an id that cannot be guessed and the Board Size they choose: 9, 13 or 19.

#### Scenario: Challenge created

- **WHEN** a Player creates a Challenge on Board Size 13
- **THEN** the response has status 201, the Challenge's id, a status of pending, Board Size 13, that Player as its creator and the time it was created

#### Scenario: No usable Board Size

- **WHEN** a Player creates a Challenge with no Board Size, one other than 9, 13 or 19, or a body that is not JSON
- **THEN** it is rejected as `invalid-board-size`

### Requirement: Read a Challenge

Any signed-in Player SHALL be able to read a pending Challenge, so a friend with its link sees its Board Size before accepting. Only its two Players SHALL be able to read an accepted Challenge.

#### Scenario: Pending Challenge

- **WHEN** any Player reads a pending Challenge
- **THEN** the response has a status of pending, its Board Size, the Player who created it and the time it was created, the same time creating it returned

#### Scenario: Accepted Challenge

- **WHEN** each Player of an accepted Challenge reads it
- **THEN** both see the same Board Size and Game id, and each sees their own Color

#### Scenario: Someone else's accepted Challenge

- **WHEN** any other Player reads an accepted Challenge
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

### Requirement: List Pending Challenges

A signed-in Player SHALL be able to list the Pending Challenges they created, newest first, each as reading it returns.

#### Scenario: Newest first

- **WHEN** a Player who created three Challenges lists their Pending Challenges
- **THEN** the response has status 200 and all three, the most recently created first

#### Scenario: Accepted Challenge left out

- **WHEN** a Player lists their Pending Challenges after a friend accepted one of them
- **THEN** that Challenge is not in the list and the others are

#### Scenario: Other Players' Challenges left out

- **WHEN** a Player lists their Pending Challenges while another Player has Pending Challenges of their own
- **THEN** none of the other Player's Challenges is in the list

#### Scenario: None pending

- **WHEN** a Player who has created no Challenge, or whose Challenges were all accepted, lists their Pending Challenges
- **THEN** the response has status 200 and an empty list
