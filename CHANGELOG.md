# Changelog

All notable changes to this project are documented here.

## [0.20.0] - 2026-12-20

### Added

- Sus chords: Sus2 and Sus4 options beside Triads, 7ths and 9ths, each showing the five sus chords of that kind the key really has (with a perfect 5th and the 2nd or 4th inside the scale). In progressions each chord is suspended where the key has that sus chord on its degree, and otherwise stays the plain triad (with Sus4 in C major, I – IV – V is Csus4 – F – Gsus4, since Fsus4 needs B♭). Links use `chords=sus2` and `chords=sus4`.
- The suspended 2nd or 4th is shown in the third's colour, named in the Selected chord card and the neck's legend, and Broken 1-5-3-5 plays it in the third's place (1-5-4-5 on a sus4).

### Changed

- Switching between Triads, 7ths, 9ths, Sus2 and Sus4 keeps the chord on the same root when the new set has one.
- On phones, a card heading that doesn't fit on one row puts its switch under the title, with tighter buttons.

## [0.19.1] - 2026-12-20

### Fixed

- The sound could clip with the delay on: the echoes were added after the compressor, straight to the speakers, and together with a loud pattern they passed full scale. The plain sound and the echoes now meet at a limiter, with headroom to spare.

## [0.19.0] - 2026-12-20

### Changed

- While playing, choosing another chord, box, note or pattern lets the pattern under way finish before the new one starts (in a progression, the chord sounding finishes). Before, the change cut in on the next beat. A tempo change still takes hold on the next beat.

### Fixed

- The keyboard skipped chord tones that the neck's box happens not to reach: at frets 6–9 for C major it played C3, E3, E4, G4, C5, missing G3 and C4. It now plays every chord tone across the box's range. Two-thirds of boxes had such gaps.

## [0.18.0] - 2026-12-20

### Changed

- Two colour themes instead of six, switched with one sun/moon toggle in the header: Light (white and green) and Dark (the former Slate blue), which is the default. A saved choice or a link naming one of the removed themes, all of them dark, opens in Dark.

### Fixed

- Overdrive and Distortion no longer blur into a mush: each note is muted as it ends, as a player mutes the string, instead of ringing on under the next ones.

## [0.17.0] - 2026-12-20

### Changed

- The guitar sounds are recorded guitars instead of a synthesised pluck: Clean, Muted, Overdrive and Distortion each play FluidR3's matching electric guitar (CC BY 3.0, credited in the footer and `licenses/samples.md`). Each set is 17 notes (about 0.3–0.5 MB), fetched the first time the sound is chosen; the clean guitar starts loading with the page. The old synth stands in until they have loaded.

## [0.16.0] - 2026-12-20

### Added

- A Synth sound for the keyboard, in the settings popover: a bright, buzzy analog-style synth with vibrato, which holds each note at full level and lets it blur into the next, unlike a plucked string.

### Changed

- The keyboard and the neck share one position: the keyboard plays exactly the notes of the neck's box (in a progression, of each chord's box), so a C4 on one is a C4 on the other, and switching instruments keeps the position both ways, as does a shared link. The keyboard now reaches down to C2 to hold every note on the neck, with recordings for the new low keys.
- The organ is louder.
- The keyboard's staff is written an octave above where it sounds, as for guitar, so low positions stay near the staff.

### Removed

- The Felt piano. It was the Grand's recordings with a filter and sounded too close to it. A link with `sound=felt` now opens with the Grand.

## [0.15.0] - 2026-12-20

### Changed

- The keyboard's sounds are recorded instruments instead of synths: Grand is the Salamander Grand Piano, Felt is the same piano darkened, and Organ is a recorded drawbar organ. Each set is 17 notes, fetched (about 1 MB for the piano, 0.5 MB for the organ) the first time the sound is chosen. Piano notes ring and then are damped after a few seconds. The synths stand in until the recordings have loaded. Credits are in the footer and `licenses/samples.md` (both CC BY 3.0).
- In a progression each chord now gets as many whole bars as its pattern needs, so the pattern plays to the end: up and down comes back down, and 9th chords reach their top notes. Before, every chord was cut to one bar.

### Fixed

- Keys on the keyboard could not be clicked in the browser: a style meant for the guitar neck switched the pointer off for them. Keys now sound the moment they are pressed, light up while held, and also sound while a loop is playing, so you can play along.

## [0.14.0] - 2026-12-20

### Added

- Keyboard: a Guitar | Keyboard switch in the neck card's heading swaps the neck for a piano keyboard (C3 to B6) with the chord tones in their colours over a two-octave range around middle C. Keys light up as they sound, and clicking a key plays it.
- The patterns that suit a keyboard (ascending, descending, up and down, groups of three, Broken 1-5-3-5) play on it, in single chord and progression views. The Tab card becomes Notes, a strip of note names with octaves that scrolls with the music, and the staff is written where it sounds. In a progression the Selected chord card shows each chord's range.
- Keyboard sounds: Grand and Felt pianos and an Organ, in the settings popover. Each instrument remembers its own sound. The organ holds each note for its length and lets go with a short release.
- `instrument=keyboard` in a link opens the keyboard.

### Changed

- Notes now carry their length to the audio engine, so a held sound knows when to stop; plucked and struck sounds ring on as before.

## [0.13.0] - 2026-12-20

### Added

- 9ths: a third option beside Triads and 7ths in the chord palette and the progression panel. They are the diatonic ninth chords of the key (Cmaj9 Dm9 Em7♭9 Fmaj9 G9 Am9 Bm7♭5♭9 in C major), built by stacking a third on the sevenths. Where the scale puts the ninth a half step over the root the chord carries a ♭9, so Em7♭9 and Bm7♭5♭9 are spelled as they really are. The harmonic-minor progressions use a V7♭9.
- The ninth is a fifth chord tone on the neck, with its own colour (purple), legend entry, "9" label, and a row in the Selected chord card that you can click to hear. The card now keeps five rows for every chord so it does not change height between Triads, 7ths and 9ths. `chords=ninths` in a link opens the 9ths.
- Long chord names such as Bm7♭5♭9 are set smaller in the palette so seven still fit across.

### Changed

- Patterns count chord tones in pitch order, so in a ninth chord (where the ninth sits just over the root) ascending, descending, up and down and groups of three still climb in pitch, and Broken 1-5-3-5 still plays the root, fifth, third and fifth.

## [0.12.0] - 2026-12-20

### Added

- The space bar plays and pauses, like the Play button. It is ignored while typing in a field or using a select, and a button or link reached with the keyboard keeps Space for itself. The Play button now announces the shortcut.

## [0.11.1] - 2026-12-20

### Changed

- While a loop is playing, the chord, key and tone buttons no longer sound notes over it. They still select, and the loop follows the change. Once the loop is stopped they sound again.

## [0.11.0] - 2026-12-09

### Added

- The tone rows in the Selected chord card (root, 3rd, 5th and 7th) are buttons: clicking one sounds that note, in the box the chord is played in. It uses the current guitar sound and delay, and shows the same message as Play if the browser will not play audio.

## [0.10.1] - 2026-12-09

### Fixed

- Key and chord buttons could be silent in Safari after the page had been idle. A click now starts a fresh audio context when the running one has gone five seconds without a note, since Safari can leave an idle context silent while its clock keeps running. Notes played, including a running loop, count as use.
- A click that cannot play audio now shows the same message as Play instead of staying silent, and a later successful click clears it.

## [0.10.0] - 2026-12-09

### Added

- Clicking a chord button sounds the chord, strummed from the low note to the high in the box it is played in, and clicking a key button sounds the key's tonic. It uses the guitar sound and delay you have set, and it adds to a loop that is playing without interrupting it. The neck stays silent, because clicking it chooses a box.

## [0.9.1] - 2026-12-09

### Changed

- The Selected chord card no longer repeats the guide tones in progression view (they are listed in the progression panel), which also makes the card shorter. It keeps the chord's place in the loop and its box with how the hand moved to it.

## [0.9.0] - 2026-12-09

### Added

- The colour theme is part of a share link (`theme=`). A link's theme applies to that visit only, without replacing the theme saved in the visitor's browser, and a link without one leaves the visitor's own.
- A toggle on the tab and on the notation makes that card fill the whole row, with the other stepping aside, so a long pattern needs less scrolling. Press it again to bring both back. On narrow screens, where the cards already stack at full width, the toggle is hidden.

- In progression view, the Selected chord card shows where the chord sits in the loop (a strip of the chords with this one marked), which box it is in and how far the hand moved from the previous chord's box, and the guide tones leading into and out of it. Its height stays the same as the progression plays.

### Changed

- The Copy link button moved to the top of the page, beside the colour theme, since the link covers every setting.

## [0.8.1] - 2026-12-09

### Changed

- While playing, the tab and the notation scroll sideways to keep the sounding note in view, turning the page when it nears the edge and going back when the loop restarts. A card you scroll yourself is left alone for three seconds, and people who prefer less motion get an instant jump.

## [0.8.0] - 2026-12-09

### Added

- A Copy link button beside the settings gear copies a link to the page as it is now (a phone has no easy way to copy the address bar). A short message says it was copied, or that the browser would not allow it.

## [0.7.0] - 2026-12-09

### Added

- Share links: the address bar follows the page, so its link opens the same key, mode, view, chord, box or area, progression, pattern, rhythm, tempo, guitar sound and delay (including its time, repeats and mix). It needs no server, and a link that is partly wrong keeps the parts that are right.
- `play=yes` in a link starts playback at the first tap or key press (browsers do not allow audio before one), and the address carries it while the page is playing.

## [0.6.0] - 2026-12-09

### Added

- Standard notation beside the tab: a treble staff with a key signature, accidentals that carry through the bar, 4/4, beamed eighths, sixteenths and triplets, and a closing repeat sign. The sounding note is highlighted while playing, and the chord names of a progression sit above their bars. Guitar music is written an octave above where it sounds, and a note under the staff says so.
- The glyphs come from the Bravura music font (SIL Open Font License); the licence is in `licenses/`, and `scripts/extract-notation-glyphs.py` regenerates them.

### Changed

- The tab and the staff are cards of the same style and the same height (158 px, content centred), side by side; below 900 px they stack. A long pattern scrolls the staff sideways instead of squeezing it.

## [0.5.3] - 2026-12-08

### Changed

- Switching the delay off now winds it down instead of cutting it: the delay closes over about four echoes (0.4 to 2 seconds), so the next few notes still echo a little quieter each time, and the echoes already out keep repeating and fade away.

### Fixed

- On phones the Major / Natural minor switch wrapped onto a line of its own. The two switches now share a line down to about 360 px wide, with the button reading "Minor" on narrow screens (screen readers still hear "Natural minor"). Between 441 and 1000 px they also share a line whenever they fit.

## [0.5.2] - 2026-12-08

### Fixed

- The tempo field on phones. It clamped on every keystroke, so typing "120" jumped to 40 after the first digit, an empty field snapped back to 100, and the tiny spinner was hard to hit. Typing now works digit by digit (a tempo inside the range applies as you type, and anything else settles into range when you leave the field or press Enter), and there are large Slower and Faster buttons that step by 5.
- iOS no longer zooms the page when a select or number field is tapped, because those fields use 16 px text on touch screens.

## [0.5.1] - 2026-12-08

### Fixed

- Playback that went silent in Safari while the Stop button and the highlight carried on as if nothing was wrong. The player now listens to the output after each note; if several notes in a row come out silent it resets the audio, stops, and shows "The browser stopped the audio. Press Play to start it again." The root cause in Safari is not confirmed, so this makes the failure visible and recoverable rather than preventing it.

### Changed

- The delay's echo network is only built once a delay is switched on, so with the delay off the sound path is the same as before the delay existed.

## [0.5.0] - 2026-12-08

### Added

- Delay effect. A settings gear in the neck card's heading opens a popover with a Delay on/off button, Time (1/16, 1/8, dotted 1/8, 1/4, tied to the tempo so it follows tempo changes), Repeats, and Mix. The gear fills with the accent colour while the delay is on. Changes take hold at once, while playing. Each repeat is a little darker than the last. When you press Stop the echoes die away instead of cutting off.

- Choosing an area in the progression view. Click the neck to keep every chord's box within a couple of frets of that spot; the app still picks the smoothest path inside it. The area shows as a faint band, hovering previews it, and clicking it again lets the app choose freely.

### Changed

- The selected chord card now matches the other cards: a left-aligned "Selected chord" title in the same style, with the chord name and its function on one line under it, instead of a centred stack above a left-aligned list.
- The Box select is gone: the box is chosen by clicking the neck, as it already could be. Clicking the chosen box again goes back to showing every position, and the summary line says so.

## [0.4.0] - 2026-12-08

### Added

- A Sound select, in the settings popover behind the gear in the neck card's heading, with four guitar voices: Clean (the existing plucked string), Muted (a palm-muted, dull, short note), Overdrive, and Distortion. The driven voices run each note through a distortion curve and a speaker-style low-pass. Changing the sound while playing takes hold on the next note.
- Stop now lets the notes that are sounding ring out instead of cutting them off. Only notes still waiting for their turn are cancelled. Errors, a stalled browser, and starting a new Play still cut the sound at once.

## [0.3.1] - 2026-12-08

### Fixed

- Audio that stopped working after a while in Safari, until the browser was restarted. Every Play now starts on a fresh audio context and closes the previous one, so a stuck or silent context can no longer linger.
- Playback no longer carries on silently when the browser freezes the audio. The player notices a stalled audio clock, resets the audio, stops, and says "The browser stopped the audio. Press Play to start it again."

## [0.3.0] - 2026-12-08

### Added

- String-based patterns, which care which string each note is on: Travis picking (thumb alternating the root and fifth in the bass under two treble notes), p-i-m-a fingerpicking (thumb on the root, then index, middle, and ring up the top three strings and back), and sweeps (one note on each of up to six neighbouring strings, climbing, then back down).
- The pattern select groups patterns as "Up the box" and "By string".
- Tests that check every string pattern against every box in all 12 keys, both modes, triads and sevenths, and that every chord has a box where each one fits.

### Changed

- A pattern that doesn't fit a box now says it needs notes the box doesn't have (a whole chord, or the right strings), since string patterns can fail for a different reason than ladder patterns.

## [0.2.1] - 2026-12-08

### Changed

- The separate Pattern card is gone. Pattern, rhythm, tempo, and Play now sit in the fretboard card, with the tab and notes under the neck, so playing and watching happen in one place in both views.
- The row of fret-range buttons is a single Box select (All positions, then 0–4 through 19–22). A box started by clicking the neck that is not a preset gets its own option while chosen.

## [0.2.0] - 2026-12-08

### Added

- Progression mode: a "Single chord / Progression" switch, a progression picker for the key, and one bar of the pattern per chord. A cyclic dynamic-programming search chooses the arpeggio box for each chord so the hand moves as little as possible, including from the last chord back to the first.
- Guide tones: the 7th-to-3rd resolution between chords (for example Dm7's C falling to G7's B in a ii–V–I) is listed and ringed on the fretboard, which follows the chord that is sounding.
- Play works while every position is shown, using the last box chosen.

### Changed

- Playback no longer stops when something changes. The chord, key, mode, extension, position, pattern, rhythm, tempo, and view can all be changed while it plays; the new line takes over on the next beat and the pulse never breaks. A pattern that doesn't fit the chosen box plays as rests until you change it.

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
