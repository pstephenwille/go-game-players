# player-names Specification

## Purpose

Lets Players recognize each other by a name they choose, without seeing each other's email.

## Requirements

### Requirement: Choose a Player Name

A Player SHALL be able to set their own Player Name, and no one else's.

#### Scenario: First name

- **WHEN** a Player without a Player Name chooses one
- **THEN** it becomes their Player Name

#### Scenario: Changed name

- **WHEN** a Player with a Player Name chooses another
- **THEN** the new one replaces it

#### Scenario: Same name as another Player

- **WHEN** a Player chooses a Player Name that another Player has
- **THEN** both have it

### Requirement: Reject unusable names

A Player Name SHALL be 6 to 30 letters (a-z, in either case), numbers and periods, and SHALL NOT begin or end with a period or have two in a row.

#### Scenario: Usable name

- **WHEN** a Player chooses "Ada.Lovelace"
- **THEN** it becomes their Player Name, in the same case

#### Scenario: Unusable name

- **WHEN** a Player chooses a name that breaks any of these rules
- **THEN** it is rejected with status 400 and the code `invalid-player-name`, and their Player Name does not change

### Requirement: Read a Player Name

A signed-in Player SHALL be able to read any Player's name by Player id, and SHALL NOT learn anything else about them.

#### Scenario: Player with a name

- **WHEN** a Player reads another Player who has a Player Name
- **THEN** the reply holds that Player's id and name, and nothing else

#### Scenario: Player without a name

- **WHEN** a Player reads a Player who has no Player Name, or an id that belongs to no one
- **THEN** the reply holds only the id

#### Scenario: Not signed in

- **WHEN** the request carries no valid identity token
- **THEN** it is rejected with status 401
