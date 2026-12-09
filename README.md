# Arpeggio Atlas

Sister app to Chord Atlas: explore guitar arpeggios as paths across the fretboard, with patterns, rhythm, and playback.

**Live:** https://mtmangum.github.io/arpeggios/

## Status

A working single-chord explorer: pick a key, mode, and chord, see its tones across the whole fretboard, choose a fret-range position to get one arpeggio box, pick a pattern and rhythm, and play it as a plucked string with the sounding note lit up. The instrument-independent theory module (`src/theory`) comes from Chord Atlas and is guarded by a boundary test. See `docs/project.md` for the architecture, decisions, and next steps (progression mode, more patterns, practice tools).

```sh
npm install
npm run dev     # dev server at http://127.0.0.1:5173
npm run check   # format check, tests, build
```
