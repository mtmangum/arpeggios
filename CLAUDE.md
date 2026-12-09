# Arpeggio Atlas

Sister app to Chord Atlas (`~/Projects/chord-progressions`): explore guitar arpeggios as paths across the fretboard, with patterns, rhythm, and playback. Read `docs/project.md` first; it holds the concept, decisions, current state, and next steps.

## Commands

- `npm run dev` starts the Vite dev server at http://127.0.0.1:5173.
- `npm run check` runs format check, tests, and build (which typechecks). Run it before committing.
- `npm test`, `npm run typecheck`, `npm run build`, `npm run format` do what they say.
- Node 22.12+ (`.nvmrc`). The UI is a placeholder so far.

## Conventions

- `src/theory` is instrument-independent and must import nothing outside itself (`tests/theory-boundary.test.ts` enforces this). Guitar, audio, and React code go elsewhere.
- Keep the Chord Atlas style: domain classes with readonly properties, derived values as getters, notes spelled correctly (enharmonics stay distinct, double accidentals supported).
- Theory changes need tests across all 12 keys in both modes.
- Keep `src/theory/music.ts` close to Chord Atlas's copy, since the two are meant to converge (see docs/project.md, "Relationship to Chord Atlas").
- Commit only when asked. Git repository on `main`, remote `origin` is github.com/mtmangum/arpeggios.
