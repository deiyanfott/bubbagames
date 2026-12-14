# 0003 No personal data, browser storage only

Status: accepted (2026-12-13)

## Decision

The game stores only progress and key bindings, in the player's own browser, and makes no network
requests. No accounts, analytics, ads or tracking. The inventory is in docs/spec/privacy.md.

## Options considered

| Option                     | For                                                                                | Against                                                       |
| -------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| localStorage only (chosen) | Nothing personal leaves the device, no server, no privacy notice or consent needed | Progress doesn't follow the player to another device          |
| Accounts and cloud saves   | Progress on every device                                                           | Personal data, a backend, security work, consent for children |
| Analytics for playtesting  | Data on where players get stuck                                                    | Tracking, consent, a third party in the page                  |

## Consequences

A hook blocks analytics, ads and tracking SDKs. The CSP blocks other origins. Any feature that
needs data to leave the device starts with a user decision and a new ADR.
