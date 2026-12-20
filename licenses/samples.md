# Instrument recordings

The keyboard's piano and organ sounds play recorded notes from `public/samples`. Both sets are
used under the Creative Commons Attribution 3.0 licence (https://creativecommons.org/licenses/by/3.0/).

## Piano: `public/samples/piano`

Salamander Grand Piano by Alexander Holm, a Yamaha C5 grand recorded note by note. Licensed
CC BY 3.0. These are the MP3 renderings published with Tone.js
(https://tonejs.github.io/audio/salamander/), 21 notes from C2 to C7, every minor third.
They are used as published; the app shortens each note with a damper fade and pitch-shifts
by up to a semitone and a half to reach the notes in between.

## Organ: `public/samples/organ`

The Drawbar Organ from the FluidR3_GM SoundFont by Frank Wen, as rendered to MP3 by Benjamin
Gleitzman's midi-js-soundfonts (https://github.com/gleitz/midi-js-soundfonts), which publishes
it under CC BY 3.0. 21 notes, used as published. Their file names sit an octave above the
pitch they sound (the file named C5 sounds C4 with its 16-foot an octave under), so the app
plays each file for the note an octave below its name; the files kept are C3 to C8.

## Guitars: `public/samples/guitar-*`

The Electric Guitar (clean), Electric Guitar (muted), Overdriven Guitar and Distortion Guitar
from the same FluidR3_GM SoundFont by Frank Wen, rendered to MP3 by midi-js-soundfonts
(CC BY 3.0), for the Clean, Muted, Overdrive and Distortion sounds. 17 notes each, D♯2 to D♯6
every minor third, used as published and named at the pitch they sound; the app pitch-shifts
by up to a semitone and a half to reach the notes in between.
