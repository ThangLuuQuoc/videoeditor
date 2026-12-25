import {
  burst,
  glide,
  layer,
  midiHz,
  mix,
  noiseSource,
  place,
  rate,
  room,
  stereo,
  tone,
  type Stereo,
} from "./synth"

// The app's own background music: four 16-bar loops, written here and
// synthesised, so an ad that uses them owes nobody a licence or a credit.
// They leave room for a narrator: little between 1 and 4 kHz, no melody
// that asks for attention, and a second half that adds a part to the first.

type Song = { bpm: number; build: (at: Clock) => Stereo }

type Clock = {
  /** Seconds of one beat, and of the whole loop. */
  beat: number
  seconds: number
  /** Start of beat `beat` (0–3.99) in bar `bar`. */
  at: (bar: number, beat: number) => number
}

const bars = 16

function clock(bpm: number): Clock {
  const beat = 60 / bpm
  return {
    beat,
    seconds: beat * 4 * bars,
    at: (bar, at) => (bar * 4 + at) * beat,
  }
}

const each = (count: number, make: (index: number) => void) => {
  for (let i = 0; i < count; i++) make(i)
}

/** Chords held two voices wide, each note slightly apart left and right. */
function pad(
  { seconds, at, beat }: Clock,
  chords: number[][],
  barsEach: number,
  cutoff: number
) {
  const bus = stereo(seconds)
  each(bars / barsEach, (i) => {
    for (const note of chords[i % chords.length]!) {
      for (const [cents, side] of [
        [-5, -0.7],
        [5, 0.7],
      ] as const) {
        const sound = tone({
          hz: midiHz(note + cents / 100),
          seconds: beat * 4 * barsEach - 0.3,
          cutoff,
          attack: 0.7,
          release: 1.1,
        })
        place(bus, sound, at(i * barsEach, 0), 0.1, side)
      }
    }
  })
  return bus
}

const kick = layer(
  [glide({ seconds: 0.32, from: 150, to: 54, bend: 0.028, decay: 0.11 }), 1],
  [burst({ seconds: 0.02, decay: 0.003, kind: "low", hz: 3000, seed: 3 }), 0.25]
)
const softKick = glide({
  seconds: 0.3,
  from: 95,
  to: 50,
  bend: 0.03,
  decay: 0.09,
})
const hat = burst({
  seconds: 0.07,
  decay: 0.014,
  kind: "high",
  hz: 7500,
  seed: 4,
})
const openHat = burst({
  seconds: 0.25,
  decay: 0.06,
  kind: "high",
  hz: 7000,
  seed: 5,
})
const clap = layer(
  [
    burst({
      seconds: 0.22,
      decay: 0.045,
      kind: "band",
      hz: 1500,
      q: 0.9,
      seed: 6,
    }),
    1,
  ],
  [
    burst({
      seconds: 0.03,
      decay: 0.006,
      kind: "band",
      hz: 1900,
      q: 0.9,
      seed: 7,
    }),
    0.8,
  ]
)
const rim = layer(
  [
    burst({
      seconds: 0.05,
      decay: 0.008,
      kind: "band",
      hz: 1700,
      q: 2,
      seed: 8,
    }),
    1,
  ],
  [glide({ seconds: 0.05, from: 420, to: 420, bend: 0, decay: 0.012 }), 0.5]
)

/** A bus that dips on every beat, as if the kick pushed it down. */
function pump(bus: Stereo, beat: number, depth: number): Stereo {
  return bus.map((side) =>
    side.map((x, i) => {
      const since = (i / rate) % beat
      return x * (1 - depth * Math.exp(-since / (beat * 0.28)))
    })
  ) as Stereo
}

/** Small, repeatable differences in level, so parts don't sound typed in. */
const human = (seed: number, amount: number) => {
  const noise = noiseSource(seed)
  return () => 1 + noise() * amount
}

export const songs: Record<string, Song> = {
  // Warm and rising: pads, a slow harp-like line, a heartbeat kick.
  glow: {
    bpm: 84,
    build: (time) => {
      const chords = [
        [48, 55, 59, 64, 67],
        [45, 52, 55, 60, 67],
        [41, 53, 57, 60, 64],
        [43, 50, 55, 59, 62],
      ]
      const line = stereo(time.seconds)
      const bass = stereo(time.seconds)
      const drums = stereo(time.seconds)
      const touch = human(51, 0.18)
      const order = [0, 2, 3, 4, 3, 2, 4, 3]
      each(bars, (bar) => {
        const chord = chords[Math.floor(bar / 2) % 4]!
        each(8, (i) => {
          if (bar < 8 && i % 2 === 1) return
          const note = chord[order[i]!]! + 12
          const sound = tone({
            hz: midiHz(note),
            seconds: 1.1,
            cutoff: 1500,
            attack: 0.004,
            release: 0.5,
            decay: 0.42,
          })
          place(
            line,
            sound,
            time.at(bar, i / 2),
            0.17 * touch(),
            i % 2 ? 0.4 : -0.35
          )
        })
        if (bar % 2 === 0) {
          const root = tone({
            hz: midiHz(chord[0]! - (chord[0]! > 44 ? 12 : 0)),
            seconds: time.beat * 7.5,
            cutoff: 260,
            attack: 0.05,
            release: 0.4,
            harmonics: 5,
          })
          place(bass, root, time.at(bar, 0), 0.24)
        }
        if (bar >= 8) {
          place(drums, softKick, time.at(bar, 0), 0.42)
          place(drums, softKick, time.at(bar, 2.5), 0.24)
          each(4, (i) =>
            place(drums, hat, time.at(bar, i + 0.5), 0.035 * touch(), 0.3)
          )
        }
      })
      const held = pad(time, chords, 2, 900)
      const wet = room(mix([line, 1], [held, 0.6]), 2.6, 0.35)
      return mix([held, 1], [line, 0.85], [bass, 1], [drums, 1], [wet, 0.42])
    },
  },

  // Four on the floor for quick cuts: pumping chords, off-beat bass, claps.
  drive: {
    bpm: 120,
    build: (time) => {
      const chords = [
        [57, 60, 64, 69],
        [53, 57, 60, 65],
        [48, 55, 60, 64],
        [55, 59, 62, 67],
      ]
      const stabs = stereo(time.seconds)
      const bass = stereo(time.seconds)
      const drums = stereo(time.seconds)
      const touch = human(52, 0.12)
      const hits = [0, 0.75, 1.5, 2.5, 3.25]
      each(bars, (bar) => {
        const chord = chords[bar % 4]!
        for (const hit of hits) {
          for (const [i, note] of chord.entries()) {
            const sound = tone({
              hz: midiHz(note + 12),
              seconds: 0.16,
              cutoff: bar < 8 ? 1100 : 1700,
              attack: 0.003,
              release: 0.12,
              decay: 0.13,
            })
            place(
              stabs,
              sound,
              time.at(bar, hit),
              0.13 * touch(),
              i % 2 ? 0.45 : -0.45
            )
          }
        }
        each(8, (i) => {
          const root = tone({
            hz: midiHz(chord[0]! - 12),
            seconds: time.beat * 0.36,
            cutoff: 420,
            attack: 0.004,
            release: 0.05,
            harmonics: 7,
          })
          place(bass, root, time.at(bar, i / 2), i % 2 ? 0.34 : 0.14)
        })
        each(4, (i) => {
          place(drums, kick, time.at(bar, i), 0.62)
          place(drums, openHat, time.at(bar, i + 0.5), 0.085 * touch(), 0.15)
        })
        place(drums, clap, time.at(bar, 1), 0.26)
        place(drums, clap, time.at(bar, 3), 0.26)
        if (bar >= 8) {
          each(16, (i) =>
            place(
              drums,
              hat,
              time.at(bar, i / 4),
              (i % 2 ? 0.05 : 0.03) * touch(),
              -0.3
            )
          )
        }
      })
      const held = pump(pad(time, chords, 1, 1000), time.beat, 0.7)
      const wet = room(mix([stabs, 1], [drums, 0.12]), 1.3, 0.4)
      return mix([held, 0.65], [stabs, 1], [bass, 1], [drums, 1], [wet, 0.3])
    },
  },

  // Light and friendly: soft keys, a walking bass, rim clicks.
  breeze: {
    bpm: 100,
    build: (time) => {
      const chords = [
        [53, 57, 60, 64],
        [52, 55, 59, 62],
        [50, 53, 57, 60],
        [48, 55, 58, 64],
      ]
      const keys = stereo(time.seconds)
      const bass = stereo(time.seconds)
      const drums = stereo(time.seconds)
      const touch = human(53, 0.2)
      each(bars, (bar) => {
        const chord = chords[bar % 4]!
        const hits = bar % 2 ? [0, 1.5, 2.5] : [0, 1.5, 3]
        for (const hit of hits) {
          for (const [i, note] of chord.entries()) {
            const sound = tone({
              hz: midiHz(note + 12),
              seconds: hit === 0 ? 0.8 : 0.35,
              cutoff: 1000,
              attack: 0.005,
              release: 0.25,
              decay: 0.5,
              harmonics: 6,
            })
            // The notes of a chord land a few ms apart, as fingers do.
            place(
              keys,
              sound,
              time.at(bar, hit) + i * 0.008,
              0.13 * touch(),
              i * 0.3 - 0.45
            )
          }
        }
        for (const [hit, step] of [
          [0, 0],
          [1.5, 7],
          [2.5, 12],
        ] as const) {
          const root = tone({
            hz: midiHz(chord[0]! - 12 - (chord[0]! >= 52 ? 12 : 0) + step),
            seconds: time.beat * 0.8,
            cutoff: 340,
            attack: 0.008,
            release: 0.1,
            harmonics: 5,
          })
          place(bass, root, time.at(bar, hit), 0.26)
        }
        place(drums, softKick, time.at(bar, 0), 0.5)
        place(drums, softKick, time.at(bar, 2), 0.42)
        place(drums, rim, time.at(bar, 1), 0.16)
        place(drums, rim, time.at(bar, 3), 0.16)
        each(8, (i) =>
          place(
            drums,
            hat,
            time.at(bar, i / 2),
            (i % 2 ? 0.055 : 0.03) * touch(),
            0.35
          )
        )
        if (bar >= 8) {
          // A small answer above the chords in the second half.
          const top = [chord[2]! + 24, chord[3]! + 24, chord[1]! + 24]
          top.forEach((note, i) => {
            const sound = tone({
              hz: midiHz(note),
              seconds: 0.4,
              cutoff: 1800,
              attack: 0.003,
              release: 0.4,
              decay: 0.25,
              harmonics: 4,
            })
            place(keys, sound, time.at(bar, 2 + i * 0.5), 0.08 * touch(), 0.3)
          })
        }
      })
      const wet = room(mix([keys, 1], [drums, 0.15]), 1.5, 0.4)
      return mix([keys, 1], [bass, 1], [drums, 1], [wet, 0.32])
    },
  },

  // Almost nothing: slow chords and a bell now and then, no drums.
  focus: {
    bpm: 72,
    build: (time) => {
      const chords = [
        [50, 57, 61, 66],
        [47, 54, 57, 62],
        [43, 55, 59, 62],
        [45, 52, 57, 61],
      ]
      const bells = stereo(time.seconds)
      const bass = stereo(time.seconds)
      const touch = human(54, 0.15)
      const plan = [
        [0, 2],
        [2.5, 3],
        [1, 1],
        [3, 2],
      ] as const
      each(bars, (bar) => {
        const chord = chords[Math.floor(bar / 2) % 4]!
        const [hit, voice] = plan[bar % 4]!
        const notes =
          bar < 8
            ? [[hit, voice] as const]
            : [[hit, voice] as const, [(hit + 1.5) % 4, 3] as const]
        for (const [when, which] of notes) {
          const sound = tone({
            hz: midiHz(chord[which]! + 12),
            seconds: 2,
            cutoff: 1300,
            attack: 0.006,
            release: 1,
            decay: 0.8,
            harmonics: 4,
          })
          place(
            bells,
            sound,
            time.at(bar, when),
            0.2 * touch(),
            bar % 2 ? 0.4 : -0.4
          )
        }
        if (bar % 2 === 0) {
          const root = tone({
            hz: midiHz(chord[0]! - (chord[0]! > 45 ? 12 : 0)),
            seconds: time.beat * 7,
            cutoff: 240,
            attack: 0.3,
            release: 0.9,
            harmonics: 5,
          })
          place(bass, root, time.at(bar, 0), 0.17)
        }
      })
      const held = pad(time, chords, 2, 750)
      const wet = room(mix([bells, 1], [held, 0.7]), 3.2, 0.4)
      return mix([held, 1], [bells, 0.8], [bass, 1], [wet, 0.5])
    },
  },
}

export function renderSong(song: Song) {
  const time = clock(song.bpm)
  return { samples: song.build(time), seconds: time.seconds }
}
