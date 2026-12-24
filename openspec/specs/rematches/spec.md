# rematches Specification

## Purpose

Lets either Player of an ended Game offer their Opponent another one. Requests, responses and problem codes are those of the Players contract in `@pstephenwille/go-game-domain` 0.22.

## Requirements

### Requirement: Offer a Rematch

Either Player of a Game SHALL be able to offer their Opponent a Rematch on the same Board Size, any number of times. At most one Rematch from a Game SHALL be waiting at a time. The service is never told when a Game ends, so it SHALL NOT check that it has.

#### Scenario: Offered

- **WHEN** a Player of a Game offers a Rematch and none is waiting
- **THEN** the response has status 201 and a pending Rematch, whether an earlier one was accepted, declined, canceled or never offered

#### Scenario: Own Rematch waiting

- **WHEN** a Player offers a Rematch while their own is waiting
- **THEN** the response has status 200 and the one that is waiting

#### Scenario: Opponent's Rematch waiting

- **WHEN** a Player offers a Rematch while their Opponent's is waiting
- **THEN** it accepts the Opponent's

#### Scenario: Both offer at once

- **WHEN** both Players offer a Rematch at the same moment
- **THEN** exactly one new Game starts, and both Players find it

#### Scenario: Not a Player of the Game

- **WHEN** anyone else offers, reads, accepts, declines or cancels a Rematch from the Game
- **THEN** it is rejected as `not-your-game`

#### Scenario: Unknown Game

- **WHEN** the Game does not exist
- **THEN** it is rejected as `game-not-found`

### Requirement: Accept a Rematch

Only the Opponent a Rematch was offered to SHALL be able to accept it, which assigns Colors at random and starts a Game that is announced like any other.

#### Scenario: Accepted

- **WHEN** the Opponent accepts a waiting Rematch, once or repeatedly
- **THEN** both Players find the same new Game, with opposite Colors

#### Scenario: Own Rematch

- **WHEN** the Player who offered it accepts or declines it
- **THEN** it is rejected as `own-challenge`

#### Scenario: A Game that a Rematch started

- **WHEN** either of its Players offers a Rematch from that Game, even after another from the first Game
- **THEN** it is offered like one from any other Game

### Requirement: Decline a Rematch

Only the Opponent a Rematch was offered to SHALL be able to decline it, and both Players SHALL see that it was declined until another is offered.

#### Scenario: Declined

- **WHEN** the Opponent declines a waiting Rematch
- **THEN** both Players read it as declined, and accepting, declining or canceling it is rejected as `challenge-not-found`

#### Scenario: Already accepted

- **WHEN** the Opponent declines a Rematch they accepted
- **THEN** it is rejected as `challenge-already-accepted`

### Requirement: Cancel a Rematch

Only the Player who offered a waiting Rematch SHALL be able to cancel it, which deletes it for good.

#### Scenario: Canceled

- **WHEN** the Player who offered it cancels a waiting Rematch
- **THEN** the response has status 204 and neither Player finds it any more

#### Scenario: Opponent cancels

- **WHEN** the Opponent cancels it
- **THEN** it is rejected as `not-your-challenge`

#### Scenario: Cancel and accept at once

- **WHEN** one Player cancels while the other accepts at the same moment
- **THEN** exactly one succeeds

### Requirement: List waiting Rematches

A Player SHALL be able to list every waiting Rematch they offered or were offered, newest first. Rematches SHALL NOT be listed among the Challenges they share as links.

#### Scenario: Offered and received

- **WHEN** a Player who offered one Rematch and was offered another lists them
- **THEN** both are listed, the later one first

#### Scenario: No longer waiting

- **WHEN** a Rematch is accepted, declined or canceled
- **THEN** neither Player's list has it

### Requirement: Announce offers and answers

Offering, accepting or declining a Rematch SHALL cause an event that matches the Players contract, at least once, so that Gameplay can notify the other Player without calling Players.

#### Scenario: Offer announced

- **WHEN** a Player offers a Rematch
- **THEN** a subscriber receives `RematchOffered` with the ended Game's id, both Players' ids and the creator's Player Name, if they have one

#### Scenario: Acceptance announced

- **WHEN** the Opponent accepts a Rematch
- **THEN** a subscriber receives `RematchAccepted` with the new Game's id and the Opponent's Player Name, if they have one

#### Scenario: Decline announced

- **WHEN** the Opponent declines a Rematch
- **THEN** a subscriber receives `RematchDeclined` with the Opponent's Player Name, if they have one

#### Scenario: Cancel not announced

- **WHEN** a Player cancels a Rematch
- **THEN** nothing is announced
