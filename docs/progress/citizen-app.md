# AWAS progress: citizen app (Samira)

Last updated: 2026-11-28. The plan is in [../SPEC.md](../SPEC.md). What the backend provides is in [../CONTRACT.md](../CONTRACT.md). The other workstream's sheet is [web.md](web.md).

**Only the citizen app side edits this sheet.** The web side reads it.

**Now:** first draft of the stages, written from the web plan. Waiting for Samira to review and change it.
**Next:** stage C0, set up and agree.

## Stages

| # | Stage | Status |
|---|---|---|
| C0 | Set up and agree | Not started |
| C1 | App shell and status | Not started |
| C2 | Reporting | Not started |
| C3 | Warnings in the app | Not started |
| C4 | Accounts, following and phone notifications | Not started |
| C5 | Feeds | Not started |

## Notes for the other side

Newest first. Write here anything the web and backend side needs to know or do: a route you need, a field that is missing, a contract change you want, something of theirs that broke your side.

- Nothing yet.

## Stage C0: set up and agree

- [ ] Pull `main` and read [../../AGENTS.md](../../AGENTS.md), [../SPEC.md](../SPEC.md) and [../CONTRACT.md](../CONTRACT.md)
- [ ] Review the stages below and change anything that does not fit
- [ ] Agree with Ashvinitha how the two apps connect ("How the two apps connect" in the contract)
- [ ] Agree which port each app uses while developing
- [ ] List what the citizen app needs that the contract marks "To agree"
- [ ] Stages approved by Samira

## Stage C1: app shell and status

Needs from the backend: the connection, areas and levels (web phase 1), live updates (web phase 2).

- [ ] Decide what in `resident-app/` stays (the resident pages) and what is now served by `web/` (kiosk, village contact, sensor page, level logic)
- [ ] Phone-first home screen grown from the `/resident` page
- [ ] Area status shown as colour, word and icon
- [ ] BM, 中文, தமிழ் and English, with large text
- [ ] Colours and type from the design mock in [../design/](../design/)
- [ ] Loading, empty, error and offline states
- [ ] Installable on a phone
- [ ] Reads areas and levels from the backend once those pieces are live. Sample data until then, labelled as sample data
- [ ] Status updates without refreshing
- [ ] Checks pass and tried on a phone

## Stage C2: reporting

Needs from the backend: `POST /api/reports` (web phase 3).

- [ ] Report screen in three taps: what, where, send
- [ ] Location filled in, with a way to correct it
- [ ] Optional photo and note
- [ ] Works with and without an account
- [ ] The person sees that the report was received and that it is waiting to be checked
- [ ] Tried end to end: the operator sees the report as unverified

## Stage C3: warnings in the app

Needs from the backend: live updates and verify (web phases 2 and 3), site plans.

- [ ] A verified incident in a followed area shows as a warning at once
- [ ] The warning says what to do and where to go, from the site's plan
- [ ] A widened or cancelled warning updates in the app
- [ ] Warning history

## Stage C4: accounts, following and phone notifications

Needs from the backend: sign-in (web phase 6), follow routes and notification sending (to agree).

- [ ] Sign up and sign in with email and password
- [ ] Follow own area and family members' areas
- [ ] Phone notifications for followed areas, with the app closed
- [ ] The person can turn notifications off

## Stage C5: feeds

Needs from the backend: feeds (web phase 4), access approval (web phase 6).

- [ ] Still picture of a followed common area when calm
- [ ] Live feed during an incident
- [ ] Access request for a private site, and its result shown

## Blocked or waiting

- Samira's review of this draft.

## Not verified yet

- Nothing yet.

## Log

- 2026-11-28: Sheet created as a first draft from the web plan, after Ashvinitha and Samira split the work: the citizen app is built by Samira in `resident-app/`.
