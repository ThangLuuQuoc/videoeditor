// Small offline synthesiser for the app's own music and sound effects
// (scripts/make-sounds.ts). Plain sample loops, no dependencies, and seeded
// noise, so the same code always makes the same files.

export const rate = 48_000

/** Left and right. Music buses are loops: whatever runs past the end wraps. */
export type Stereo = [Float32Array, Float32Array]

export const stereo = (seconds: number): Stereo => {
  const length = Math.round(seconds * rate)
  return [new Float32Array(length), new Float32Array(length)]
}

/** Seeded noise in −1…1 (mulberry32). */
export function noiseSource(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2_147_483_648 - 1
  }
}

type FilterKind = "low" | "high" | "band"

/** One RBJ biquad, sample by sample; `tune` moves it while it runs. */
export function biquad(kind: FilterKind, hz: number, q = 0.707) {
  let b0 = 0
  let b1 = 0
  let b2 = 0
  let a1 = 0
  let a2 = 0
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  const tune = (nextHz: number) => {
    const w = (2 * Math.PI * Math.min(nextHz, rate * 0.45)) / rate
    const cos = Math.cos(w)
    const alpha = Math.sin(w) / (2 * q)
    const a0 = 1 + alpha
    if (kind === "band") {
      b0 = alpha / a0
      b1 = 0
      b2 = -alpha / a0
    } else {
      const edge = kind === "low" ? 1 - cos : 1 + cos
      b0 = edge / 2 / a0
      b1 = (kind === "low" ? edge : -edge) / a0
      b2 = b0
    }
    a1 = (-2 * cos) / a0
    a2 = (1 - alpha) / a0
  }
  tune(hz)
  const run = (x: number) => {
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
    return y
  }
  return { run, tune }
}

/** Adds a mono sound to a loop at `atS`, panned −1…1. */
export function place(
  bus: Stereo,
  sound: Float32Array,
  atS: number,
  gain: number,
  pan = 0
) {
  const [left, right] = bus
  const start = Math.round(atS * rate)
  const l = Math.cos(((pan + 1) * Math.PI) / 4) * gain * Math.SQRT2
  const r = Math.sin(((pan + 1) * Math.PI) / 4) * gain * Math.SQRT2
  for (let i = 0; i < sound.length; i++) {
    const at = (start + i) % left.length
    left[at]! += sound[i]! * l
    right[at]! += sound[i]! * r
  }
}

export const midiHz = (note: number) => 440 * 2 ** ((note - 69) / 12)

/**
 * One held note: harmonics falling off as 1/n and through a soft low-pass
 * at `cutoff`, so nothing aliases. `decay` 0 holds the level (pads);
 * otherwise it's the time constant of the fade (plucks, bells).
 */
export function tone(options: {
  hz: number
  seconds: number
  cutoff: number
  attack: number
  release: number
  decay?: number
  harmonics?: number
}) {
  const { hz, seconds, cutoff, attack, release, decay = 0 } = options
  const out = new Float32Array(Math.round((seconds + release) * rate))
  const count = Math.min(options.harmonics ?? 12, Math.floor(16_000 / hz))
  for (let n = 1; n <= count; n++) {
    const f = hz * n
    const level = 1 / n / (1 + (f / cutoff) ** 2)
    if (level < 0.0005) continue
    const step = (2 * Math.PI * f) / rate
    // High harmonics of a plucked note die first.
    const fade = decay > 0 ? Math.exp(-(0.6 + 0.4 * n) / (decay * rate)) : 1
    // sin(step × i) by recurrence, the fade folded in: far cheaper than sin().
    const turn = 2 * Math.cos(step) * fade
    const back = fade * fade
    let before = -Math.sin(step) * (level / fade)
    let now = 0
    for (let i = 0; i < out.length; i++) {
      out[i]! += now
      const next = turn * now - back * before
      before = now
      now = next
    }
  }
  const attackN = Math.max(1, attack * rate)
  const heldN = seconds * rate
  const releaseN = Math.max(1, release * rate)
  for (let i = 0; i < out.length; i++) {
    const rise = Math.min(1, i / attackN)
    const fall = i < heldN ? 1 : Math.max(0, 1 - (i - heldN) / releaseN)
    out[i]! *= rise * rise * (3 - 2 * rise) * fall * fall
  }
  return out
}

/** Noise through a filter with an exponential fade. */
export function burst(options: {
  seconds: number
  decay: number
  kind: FilterKind
  hz: number
  q?: number
  seed: number
}) {
  const noise = noiseSource(options.seed)
  const filter = biquad(options.kind, options.hz, options.q)
  const out = new Float32Array(Math.round(options.seconds * rate))
  for (let i = 0; i < out.length; i++) {
    out[i] = filter.run(noise()) * Math.exp(-i / (options.decay * rate))
  }
  return out
}

/** A sine that glides from one pitch to another while it fades. */
export function glide(options: {
  seconds: number
  from: number
  to: number
  /** Time constant of the glide; 0 = straight across the sound. */
  bend: number
  decay: number
}) {
  const { seconds, from, to, bend, decay } = options
  const out = new Float32Array(Math.round(seconds * rate))
  let phase = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    const way = bend > 0 ? 1 - Math.exp(-t / bend) : t / seconds
    phase += (2 * Math.PI * (from + (to - from) * way)) / rate
    out[i] = Math.sin(phase) * Math.exp(-t / decay)
  }
  return out
}

/** Sounds of the same start added together. */
export function layer(...parts: [Float32Array, number][]) {
  const out = new Float32Array(Math.max(...parts.map(([p]) => p.length)))
  for (const [part, gain] of parts) {
    for (let i = 0; i < part.length; i++) out[i]! += part[i]! * gain
  }
  return out
}

/** Scales to `peak` and fades the last 5 ms, so a sound never ends in a click. */
export function finish(sound: Float32Array, peak: number) {
  let top = 0
  for (const x of sound) top = Math.max(top, Math.abs(x))
  const tail = Math.round(0.005 * rate)
  return sound.map((x, i) => {
    const end = Math.min(1, (sound.length - 1 - i) / tail)
    return top > 0 ? (x / top) * peak * end : 0
  })
}

/**
 * A room around a loop: four combs and two all-passes a side (Schroeder).
 * It runs over the loop twice and keeps the second pass, so the tail of the
 * last bar is already ringing in the first.
 */
export function room(bus: Stereo, seconds: number, damp: number): Stereo {
  const sides = [
    { combs: [1687, 1601, 2053, 2251], passes: [241, 83] },
    { combs: [1733, 1559, 2099, 2203], passes: [251, 89] },
  ]
  return bus.map((dry, side) => {
    const { combs, passes } = sides[side]!
    const lines = combs.map((size) => ({
      data: new Float32Array(size),
      at: 0,
      low: 0,
      feedback: 10 ** ((-3 * size) / (seconds * rate)),
    }))
    const diffusers = passes.map((size) => ({
      data: new Float32Array(size),
      at: 0,
    }))
    const wet = new Float32Array(dry.length)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < dry.length; i++) {
        let sum = 0
        for (const line of lines) {
          const heard = line.data[line.at]!
          line.low = heard * (1 - damp) + line.low * damp
          line.data[line.at] = dry[i]! + line.low * line.feedback
          line.at = (line.at + 1) % line.data.length
          sum += heard
        }
        sum /= lines.length
        for (const diffuser of diffusers) {
          const heard = diffuser.data[diffuser.at]!
          const into = sum + heard * 0.5
          diffuser.data[diffuser.at] = into
          diffuser.at = (diffuser.at + 1) % diffuser.data.length
          sum = heard - into * 0.5
        }
        wet[i] = sum
      }
    }
    return wet
  }) as Stereo
}

/** Several buses into one, each at its gain. */
export function mix(...parts: [Stereo, number][]): Stereo {
  return [0, 1].map((side) =>
    layer(
      ...parts.map(
        ([bus, gain]) => [bus[side]!, gain] as [Float32Array, number]
      )
    )
  ) as Stereo
}

/** 16-bit PCM WAV, one channel or two. */
export function wav(channels: Float32Array[]) {
  const frames = channels[0]!.length
  const block = channels.length * 2
  const bytes = Buffer.alloc(44 + frames * block)
  bytes.write("RIFF", 0)
  bytes.writeUInt32LE(36 + frames * block, 4)
  bytes.write("WAVEfmt ", 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(channels.length, 22)
  bytes.writeUInt32LE(rate, 24)
  bytes.writeUInt32LE(rate * block, 28)
  bytes.writeUInt16LE(block, 32)
  bytes.writeUInt16LE(16, 34)
  bytes.write("data", 36)
  bytes.writeUInt32LE(frames * block, 40)
  for (let i = 0; i < frames; i++) {
    channels.forEach((channel, c) => {
      const x = Math.max(-1, Math.min(1, channel[i]!))
      bytes.writeInt16LE(Math.round(x * 32_767), 44 + i * block + c * 2)
    })
  }
  return bytes
}
