# Changelog

All notable changes to this project are documented here.

## [0.1.0] - 2026-12-08

### Added

- React and TypeScript application powered by Vite, sharing Chord Atlas's layout, themes, and styles.
- Instrument-independent theory module (`src/theory`) extracted from Chord Atlas, with diatonic seventh chords (maj7, m7, 7, m7♭5, dim7) and a boundary test that keeps it free of outside imports.
- Fretboard model: standard tuning, 22 frets, and every place a chord tone sounds, with its spelled note and role (root, 3rd, 5th, 7th).
- Full-neck fretboard view with tones colored by role.
- Arpeggio boxes: four-fret position windows that tile the whole neck, with preset ranges (0–4 through 19–22). Click any fret to start a box there, and hover to preview it. Notes outside the box are dimmed.
- Pattern engine: patterns as data (ascending, descending, up and down, broken 1-5-3-5, groups of three), quarter, 8th, triplet, and 16th rhythms, timed note events, and ASCII tab.
- Plucked-string audio: a Karplus-Strong synthesizer, a Web Audio engine, and a cancellable sequencer that schedules notes on the audio clock. The sounding note lights up on the fretboard.
- Selected-chord card with the chord's tones, roles, and intervals.
- Arpeggio Atlas logo and favicon.
- GitHub Pages deployment, a footer link to the repository, README, and project documentation.
- Automated tests for all 12 keys in both modes, chord and fretboard mapping, every arpeggio box, patterns, tab output, synth tuning, the audio engine, sequencer cancellation, and clicking through the interface.

### Changed

- Audio is unlocked inside the click that starts it, falls back to the older prefixed Web Audio constructor, and reports blocked audio on screen, so playback works in Safari.
