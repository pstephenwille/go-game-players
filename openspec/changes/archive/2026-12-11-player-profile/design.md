# Design

## Context

The `Players` table is keyed by the identity service's id, which is written at sign-in. A Game Record identifies its Players by Player id.

## Decisions

**Two requests: `GET /players/{playerId}` and `PUT /player-name`.** The second always changes the caller's own name, so no one can ask to change another's.

**Store names in their own table, keyed by Player id.** An index on `Players` would also work, but the API would then have access to the identity service's ids.

**Answer an unknown Player id like a Player without a name.** Telling them apart has no use, and would need a second lookup.

**A name follows [Google's username rules](https://support.google.com/mail/answer/9211434).** Letters are kept in the case they were typed. Unlike a Google username, it need not be unique.

**The service never receives or stores an email for this.** The site reads the Player's own from their identity token.

## Risks / Trade-offs

- [Two Players may have the same name] → accepted; friends know whom they challenged.
- [A name may be offensive] → accepted while Games are between friends.
