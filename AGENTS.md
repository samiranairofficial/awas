# AWAS: working guide for AI agents

Read this first, whichever folder you are working in. It applies to the whole repo. `web/` and `resident-app/` each have their own `AGENTS.md` with the Agora patterns and commit rules for that folder. Follow both.

## Two people, two AI agents, one plan

AWAS is built by two people, each working with their own AI agent. The plan is shared. Each side keeps its own progress sheet.

| Workstream | Person | Builds in | Progress sheet |
|---|---|---|---|
| Web and backend | Ashvinitha | `web/` | [docs/progress/web.md](docs/progress/web.md) |
| Citizen app | Samira | `resident-app/` | [docs/progress/citizen-app.md](docs/progress/citizen-app.md) |
| Device firmware | Samira | `device/` | `device/README.md` |

| Shared file | What it is | Who changes it |
|---|---|---|
| [docs/SPEC.md](docs/SPEC.md) | The one plan: what is built, the fixed decisions, tools, screens, routes, phases and stages | Either side, after both people agree |
| [docs/CONTRACT.md](docs/CONTRACT.md) | What the citizen app gets from the backend, and whether each piece is ready | The web side. The citizen app side asks for changes |
| [docs/HANDOVER.md](docs/HANDOVER.md) | The device contract (`POST /api/level`) | Nobody, unless both people agree |
| [docs/design/](docs/design/) | The look both apps follow | Either side, after both people agree |

If you do not know which workstream your person is in, ask them before you do anything else.

## At the start of every session

1. Run `sh scripts/team-status.sh` from anywhere in the repo. It shows what changed in the plan, the contract and both progress sheets on every branch, including work the other side has pushed but not merged yet. It only reads. It changes nothing.
2. If it says it could not fetch, ask your person to press "Fetch origin" in GitHub Desktop, then run it again.
3. Read [docs/SPEC.md](docs/SPEC.md), your own progress sheet, and [docs/CONTRACT.md](docs/CONTRACT.md).
4. Read "Notes for the other side" in the other workstream's sheet. Those notes are written for you.
5. If the other side changed something that affects your work, tell your person in a line or two before you start.

## While you work

- Build only in your own workstream's folder. Do not edit the other side's code.
- If you need something from the other side (a route, a field, a change to the look, a fix), write it under "Notes for the other side" in your own sheet and tell your person. Do not build it yourself in their folder.
- Do not change a fixed decision in the spec on your own. Propose the change to your person first.
- Start a phase or stage only after its plan is approved by your person.

## At the end of every change

1. Update **your own** progress sheet in the same commit as the work: tick what is done, update the "Now" and "Next" lines, and add a line to the log.
2. If you changed anything the other side relies on, add a dated line under "Notes for the other side" in your sheet, saying what changed and what they need to do. This covers a route going live, a request or reply changing, the sample data, the look, a port or setting, and anything in the contract.
3. Web side: when a piece in [docs/CONTRACT.md](docs/CONTRACT.md) changes status or fields, update the contract in the same commit.
4. Never edit the other workstream's progress sheet, not even to fix a typo. Ask for it in your notes.

## Changing the shared files

- A change to [docs/SPEC.md](docs/SPEC.md), or to anything already agreed in [docs/CONTRACT.md](docs/CONTRACT.md), needs both people to agree first.
- Make it in its own small branch and pull request named `docs/...`, separate from code, so it reaches `main` quickly and the other side sees it.
- Note it in your sheet's log and under "Notes for the other side".

## How updates reach the other side

Git is what keeps the two sides in step. There is no other copy of the plan.

- Start of a session: bring the latest `main` into your branch, then run the status script.
- End of a working session: commit, and ask your person before pushing. Once your branch is on GitHub the other side's status script can see your sheet, even before the pull request is merged.
- One branch and one pull request per phase or stage.
- Follow the commit rules in your folder's `AGENTS.md`. They apply to changes in `docs/` too.
