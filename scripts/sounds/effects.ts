import {
  biquad,
  burst,
  finish,
  glide,
  layer,
  noiseSource,
  rate,
  tone,
} from "./synth"

// The app's sound effects. "whoosh", "swoosh", "click", "pop" and "chime"
// follow the recipes (frequencies, fades) of Lemo-Opuscar's core/audio/sfx.py
// (MIT, see THIRD_PARTY_NOTICES.md); "key" and "glitch" are our own.

/** Air rushing past: noise through a band that rises and falls. */
function sweep(seconds: number, low: number, reach: number, seed: number) {
  const noise = noiseSource(seed)
  const filters = [biquad("band", low, 1.4), biquad("band", low, 1.4)]
  const out = new Float32Array(Math.round(seconds * rate))
  for (let i = 0; i < out.length; i++) {
    const arc = Math.sin((Math.PI * i) / out.length)
    if (i % 64 === 0) for (const f of filters) f.tune(low + reach * arc)
    out[i] = filters[1]!.run(filters[0]!.run(noise())) * arc * arc
  }
  return out
}

/** Digital stutter: gated steps of a buzzy tone and noise. */
function stutter() {
  const noise = noiseSource(41)
  const steps = [880, 0, 220, 1760, 0, 440, 3520, 110]
  const size = Math.round(0.03 * rate)
  const out = new Float32Array(steps.length * size)
  steps.forEach((hz, step) => {
    if (hz === 0) return
    for (let i = 0; i < size; i++) {
      const edge = Math.min(1, i / 48, (size - i) / 48)
      const square = Math.tanh(6 * Math.sin((2 * Math.PI * hz * i) / rate))
      out[step * size + i] = (square * 0.5 + noise() * 0.35) * edge
    }
  })
  const soften = biquad("low", 5200)
  return out.map((x) => soften.run(x))
}

const ring = (hz: number, level: number, decay: number, seconds: number) =>
  [glide({ seconds, from: hz, to: hz, bend: 0, decay }), level] as [
    Float32Array,
    number,
  ]

function bell(hz: number, seconds: number) {
  return layer(
    ring(hz, 1, 0.5, seconds),
    ring(hz * 1.5, 0.25, 0.4, seconds),
    ring(hz * 2, 0.5, 0.3, seconds),
    ring(hz * 3, 0.3, 0.17, seconds),
    ring(hz * 4, 0.12, 0.09, seconds)
  )
}

const later = (sound: Float32Array, seconds: number) => {
  const gap = Math.round(seconds * rate)
  const out = new Float32Array(gap + sound.length)
  out.set(sound, gap)
  return out
}

/** Every effect as mono samples, already at its level against the others. */
export const effects: Record<string, Float32Array> = {
  whoosh: finish(sweep(0.6, 450, 1900, 11), 0.5),
  swoosh: finish(sweep(0.3, 900, 3600, 12), 0.4),
  glitch: finish(stutter(), 0.28),
  click: finish(
    layer(
      [
        burst({
          seconds: 0.06,
          decay: 0.0015,
          kind: "high",
          hz: 2500,
          seed: 21,
        }),
        0.8,
      ],
      ring(2900, 0.6, 0.012, 0.06),
      ring(4600, 0.4, 0.008, 0.06),
      ring(1500, 0.35, 0.018, 0.06),
      ring(190, 0.5, 0.01, 0.06)
    ),
    0.5
  ),
  key: finish(
    layer(
      [
        burst({
          seconds: 0.09,
          decay: 0.004,
          kind: "band",
          hz: 2100,
          q: 0.8,
          seed: 31,
        }),
        1,
      ],
      [
        burst({ seconds: 0.09, decay: 0.012, kind: "low", hz: 420, seed: 32 }),
        1.4,
      ],
      ring(240, 0.35, 0.014, 0.09)
    ),
    0.5
  ),
  pop: finish(
    glide({ seconds: 0.18, from: 500, to: 1900, bend: 0, decay: 0.05 }),
    0.4
  ),
  chime: finish(
    layer(
      [bell(987.77, 1.5), 0.7],
      [later(bell(1318.51, 1.5), 0.09), 1],
      [
        tone({
          hz: 329.63,
          seconds: 0.4,
          cutoff: 900,
          attack: 0.01,
          release: 0.8,
        }),
        0.25,
      ]
    ),
    0.35
  ),
}
