# player-identity Specification

## Purpose

Establishes who a Player is, so that every service recognizes the same Player without knowing how they sign in.

## Requirements

### Requirement: Create an account

Anyone SHALL be able to create an account with an email address they can receive mail at, and a password.

#### Scenario: Email address confirmed

- **WHEN** someone signs up and enters the code sent to their email address
- **THEN** they can sign in

#### Scenario: Email address not confirmed

- **WHEN** someone signs up but has not entered the code
- **THEN** they cannot sign in

### Requirement: Give each account one Player id

Every identity token SHALL carry a Player id that is unique to the account, never changes and differs from the identity service's own id for it.

#### Scenario: First sign-in

- **WHEN** someone signs in for the first time
- **THEN** their identity token carries a new Player id

#### Scenario: Later sign-in

- **WHEN** the same person signs in again
- **THEN** their identity token carries the same Player id

#### Scenario: Two first sign-ins at once

- **WHEN** a new account signs in from two devices at the same moment
- **THEN** both identity tokens carry the same Player id

### Requirement: Require a valid identity token

Every request SHALL be rejected as unauthenticated unless it carries a current identity token issued by this service's user pool.

#### Scenario: No token

- **WHEN** a request carries no token
- **THEN** it is rejected with status 401

#### Scenario: Token from elsewhere

- **WHEN** a request carries a token that this service's user pool did not issue
- **THEN** it is rejected with status 401

#### Scenario: Token without a Player id

- **WHEN** a request carries one of the user pool's access tokens, which have no Player id
- **THEN** it is rejected with status 401 and the code `unauthenticated`
