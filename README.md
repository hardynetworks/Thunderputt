# Thunderputt

3D mini golf for the family launcher: nine maps with 18 holes each, from an old windmill course to the moon. One to six
players, with cameras standing round the green.

* **Rules**: fewest strokes wins. Everyone tees off, then the ball farthest from the cup putts next. Not in after six
  strokes? Take a 7. Water, lava or over the edge costs a stroke. Tied for first goes to sudden death from hole 1.
* **Ranked**: 9 or 18 holes on any map, taking turns, with the penalty stroke. One ladder: Tour.
* **Casual**: everyone putts at once, three quick holes, no penalty, or finish your hole before the next player goes.
* **Course book**: look at all 162 holes from above and practice any of them alone.
* **On the TV**: the TV shows the course and each phone is a putter. On your own screen, pull back from the ball and let go.
* Computers at four levels fill empty seats. Lobby, quick match, spectators, chat, voice and cameras (LiveKit). A dropped
  player's seat is saved for 5 minutes before a computer plays for them.

## Layout

| Package | What |
| --- | --- |
| `packages/rules` | Pure TypeScript: the ball physics, the 162 holes, the rules and the computer players (tests in `test/`). |
| `packages/server` | Colyseus server: lobby, tables, signed results to the launcher, voice tokens. Also serves the built client. |
| `packages/client` | Vite and plain TypeScript. `course/` draws the 3D holes (three.js), `playback.ts` plays putts back, `pad.ts` is the phone putter. |
| `packages/launcher-mock` | A small dev launcher (sign-in, settings, ratings) for playing locally. |

**How a putt works.** The server rolls the whole putt the moment it is hit and sends it out as a recording: where the ball
is 60 times a second, and what it bumped into. Screens play the recording back, so every screen sees the same thing. Your
own putt starts at once on your screen, using the same physics, and switches to the recording when it arrives. Windmills
and other moving parts follow the time since the hole began.

**Holes** are one line of text each in `packages/rules/src/courses.ts`. After changing one, run
`npm run build -w @thunderputt/rules && node tools/check-holes.mjs mill6` to have the computers play it.

### Names in the code

| In the game | In the code |
| --- | --- |
| Old Mill Classic | `mill` |
| Skyline Rooftops | `sky` |
| Neon Circuit | `neon` |
| Cutlass Cove | `cove` |
| Frostbite Peak | `frost` |
| Magma Works | `magma` |
| Hollow Manor | `manor` |
| Sunken Temple | `temple` |
| Moonbase 18 | `moon` |

The launcher contract is in [`docs/launcher-sync.md`](docs/launcher-sync.md). In production the game runs as its own
container behind the launcher at `/play/thunderputt/` (see the launcher repo's `games/thunderputt/`).

## Develop

```bash
npm install
npm run dev      # dev launcher :4000, game server :2567, client :5173 (dev name sign-in)
npm test         # rules and server tests
npm run build
```

Docker: `docker build -f deploy/Dockerfile --build-arg VITE_BASE=/play/thunderputt/ .`
