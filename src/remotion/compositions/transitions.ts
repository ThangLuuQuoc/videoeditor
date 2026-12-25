import type { Transition } from "@/shared/motion"

import type { LayerBand, LayerLook } from "../components/layer-look"

/** What a look depends on besides the transition. */
export type LookScene = {
  /** Where the camera is looking (0–1). */
  irisAt: { x: number; y: number }
  /** 1% of the stage's width, in px. */
  unit: number
  /** The layer's width ÷ its height. */
  aspect: number
}

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
const easeOutCubic = (t: number) => 1 - (1 - clamp01(t)) ** 3
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
/** Expo out: most of the way there in the first few frames. */
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t))
const easeInOutQuart = (t: number) =>
  t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2

/** How far into a cross fall the old part is gone (5 of its 12 frames). */
const fallHold = 5 / 12

const pushOffset = (direction: Transition["direction"], amount: number) =>
  direction === "left"
    ? `translateX(${amount}%)`
    : direction === "right"
      ? `translateX(${-amount}%)`
      : direction === "up"
        ? `translateY(${amount}%)`
        : `translateY(${-amount}%)`

const box = (x: number, y: number, w: number, h: number) =>
  `M${x.toFixed(4)} ${y.toFixed(4)}h${w.toFixed(4)}v${h.toFixed(4)}h${(-w).toFixed(4)}Z`

/** 0–1, the same every time for the same `seed`. */
const random = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

// The transitions below, and "fall", are after cinetic's Shove,
// VelocityCut, TileFlood, GlitchCut and CrossFall (MIT, see
// THIRD_PARTY_NOTICES.md), rewritten as looks for a layer of video.

/** Shove: four strips leave one after another, each faster and faster. */
const shoveStrips = (t: number) =>
  Array.from({ length: 4 }, (_, k) => {
    const own = clamp01((t - k * 0.1) / 0.7)
    return {
      top: k / 4,
      height: 1 / 4,
      /** How much of the layer's width it has moved. */
      gone: own === 0 ? 0 : 2 ** (10 * (own - 1)),
    }
  })

/** Speed cut: where the cut is (5 frames of 11 in, on the fastest one). */
const speedCut = 5 / 11
/** Moved by `amount` % and grown just enough that no edge shows. */
const carried = (direction: Transition["direction"], amount: number) => ({
  transform: `${pushOffset(direction, Number(amount.toFixed(3)))} scale(${(1 + Math.abs(amount) / 50).toFixed(4)})`,
})

/**
 * Tile flood: the diamonds of an isometric floor that have turned to the
 * new part. They spawn from the bottom left, then from the top right, a
 * few always landing ahead of the rest.
 */
export function tilesPath(t: number, aspect: number) {
  const clock = t ** 1.6
  // In heights of the layer, 12 tiles along its longer side.
  const w = Math.max(aspect, 1) / 12
  const h = w * 0.58
  const diagonal = Math.hypot(aspect, 1)
  let path = ""
  for (let row = 0; row <= Math.ceil(2 / h); row++) {
    const y = (row * h) / 2
    for (let col = 0; col <= Math.ceil(aspect / w); col++) {
      const x = (col + (row % 2) / 2) * w
      const near = Math.min(
        Math.hypot(x, 1 - y) / diagonal,
        0.15 + 0.85 * (Math.hypot(aspect - x, y) / diagonal)
      )
      // The farthest tile is about 0.75 away: it lands at the very end.
      const lands =
        0.62 * Math.min(1, near / 0.75) + 0.38 * random(col * 13.7 + row * 5.3)
      if (lands >= clock) continue
      // A hair larger, so no line shows between tiles.
      const [dx, dy] = [(w / 2 + 0.0006) / aspect, h / 2 + 0.0006]
      const cx = x / aspect
      path += `M${cx.toFixed(4)} ${(y - dy).toFixed(4)}L${(cx + dx).toFixed(4)} ${y.toFixed(4)}L${cx.toFixed(4)} ${(y + dy).toFixed(4)}L${(cx - dx).toFixed(4)} ${y.toFixed(4)}Z`
    }
  }
  return path || "M0 0Z"
}

/** Glitch: one broken state after another, cut hard. */
const glitchStates = [
  "slice",
  "old",
  "slice",
  "split",
  "scan",
  "slice",
  "new",
  "split",
] as const
// Frames fall just short of a state's start when the length isn't exact.
const glitchState = (t: number) =>
  Math.min(glitchStates.length - 1, Math.floor(t * glitchStates.length + 0.05))
/** The colour split, a touch larger so its edges stay covered. */
const split: LayerLook = { split: 0.0055, transform: "scale(1.02)" }
/** Strips of uneven height, most of them out of place. */
function glitchBands(seed: number, blur?: number) {
  const bands: LayerBand[] = []
  for (let top = 0, i = 0; top < 1; i++) {
    const at = seed * 17.3 + i
    const height = Math.min(1 - top, 0.03 + 0.11 * random(at * 3.3))
    const still = random(at * 5.7) < 0.3
    const shift = still ? 0 : (random(at * 1.9) - 0.5) * 0.136
    bands.push({ top, height, shift, blur, wrap: true })
    top += height
  }
  return bands
}

/** The incoming part at progress `t` (0 → 1). */
export function enterStyle(
  transition: Transition,
  t: number,
  { irisAt, unit, aspect }: LookScene
): LayerLook {
  switch (transition.kind) {
    case "push": {
      const e = easeInOutCubic(t)
      return { transform: pushOffset(transition.direction, (1 - e) * 100) }
    }
    case "whip": {
      const e = easeInOutQuart(t)
      return {
        transform: pushOffset(transition.direction, (1 - e) * 100),
        whipBlur: Math.sin(Math.PI * e) * 2.4 * unit,
      }
    }
    case "zoom": {
      const e = easeInOutCubic(t)
      return {
        transform: `scale(${0.88 + 0.12 * e})`,
        opacity: e,
        blur: (1 - e) * 0.4 * unit,
      }
    }
    case "blur": {
      const e = easeInOutCubic(t)
      return { opacity: e, blur: Math.sin(Math.PI * e) * 0.5 * unit }
    }
    case "iris": {
      // A circle opening from where the camera is looking.
      const e = easeInOutCubic(t)
      return {
        clipPath: `circle(${(e * 150).toFixed(2)}% at ${(irisAt.x * 100).toFixed(1)}% ${(irisAt.y * 100).toFixed(1)}%)`,
      }
    }
    case "fall": {
      // Falls in over the old part: big, soft and dark, drifting in from
      // the left, then settles to size, focus and full light.
      const e = 1 - (1 - t) ** 2.2
      return {
        transform: `translateX(${(-6 * (1 - e)).toFixed(3)}%) scale(${(1.5 - 0.5 * e).toFixed(4)})`,
        opacity: Math.min(1, 0.4 + e),
        blur: (1 - e) * 1.15 * unit,
        brightness: 0.3 + 0.7 * e,
      }
    }
    case "shove": {
      // Shows where the old part's strips have been shoved away, drawing
      // back to its size as the last of them go.
      const scale = 1.12 - 0.12 * easeOutCubic((t - 0.5) / 0.5)
      return {
        transform: `scale(${scale.toFixed(4)})`,
        clip: shoveStrips(t)
          .map(({ top, height, gone }) => {
            const x = transition.direction === "right" ? 0 : 1 - gone
            // Undo the layer's own scale: the strips stay where they are.
            const at = (value: number) => 0.5 + (value - 0.5) / scale
            return box(at(x), at(top), gone / scale, height / scale)
          })
          .join(""),
      }
    }
    case "speed": {
      // Cuts in on the fastest frame, already moving, and brakes.
      if (t < speedCut) return { opacity: 0 }
      const left = 0.3 ** ((t - speedCut) * 11)
      return carried(transition.direction, 8 * left)
    }
    case "tiles":
      return { clip: tilesPath(t, aspect) }
    case "glitch": {
      const state = glitchState(t)
      switch (glitchStates[state]) {
        case "slice":
          return {
            bands: glitchBands(state).filter(
              (_, i) => random(state * 31 + i * 7.1) < 0.55
            ),
          }
        case "old":
          return { opacity: 0 }
        case "scan":
          return { bands: glitchBands(state, 0.03) }
        case "split":
          return split
        default:
          return {}
      }
    }
    default:
      return {}
  }
}

/** The outgoing part at progress `t` (0 → 1) of the next part's entry. */
export function exitStyle(
  transition: Transition,
  t: number,
  { unit }: LookScene
): LayerLook {
  switch (transition.kind) {
    case "push": {
      const e = easeInOutCubic(t)
      return { transform: pushOffset(transition.direction, -e * 100) }
    }
    case "whip": {
      const e = easeInOutQuart(t)
      return {
        transform: pushOffset(transition.direction, -e * 100),
        whipBlur: Math.sin(Math.PI * e) * 2.4 * unit,
      }
    }
    case "zoom": {
      const e = easeInOutCubic(t)
      return {
        transform: `scale(${1 + 0.35 * e})`,
        blur: e * 0.4 * unit,
      }
    }
    case "blur": {
      const e = easeInOutCubic(t)
      return { blur: Math.sin(Math.PI * e) * 0.5 * unit }
    }
    case "fall": {
      // Dims and steps back in place, gone while the new part is soft.
      if (t >= fallHold) return { opacity: 0 }
      const e = easeOutExpo(t / 0.25)
      return {
        transform: `scale(${(1 - 0.06 * e).toFixed(4)})`,
        opacity: 1 - 0.88 * e,
        blur: e * 0.13 * unit,
      }
    }
    case "shove":
      return {
        bands: shoveStrips(t).map(({ top, height, gone }) => ({
          top,
          height,
          shift: transition.direction === "right" ? gone : -gone,
          // Smeared on its fastest frames.
          blur: Math.min(0.0146, gone * 0.14),
        })),
      }
    case "speed": {
      // Creeps, then doubles its speed again and again until the cut.
      const e = (2 ** (5 * Math.min(1, t / speedCut)) - 1) / 31
      return carried(transition.direction, -14 * e)
    }
    case "glitch": {
      const state = glitchState(t)
      switch (glitchStates[state]) {
        case "slice":
          return { bands: glitchBands(state + 50) }
        case "old":
          return split
        default:
          return {}
      }
    }
    default:
      return {}
  }
}

/** A part's transition look at `localMs` into it (enter and exit). */
export function partLook(
  part: {
    outStartMs: number
    outEndMs: number
    enter: Transition | null
    exit: Transition | null
  },
  localMs: number,
  scene: LookScene
): LayerLook {
  const lengthMs = part.outEndMs - part.outStartMs
  const { enter, exit } = part
  const inT =
    enter && enter.durationMs > 0 ? clamp01(localMs / enter.durationMs) : 1
  const outT =
    exit && exit.durationMs > 0
      ? clamp01((localMs - (lengthMs - exit.durationMs)) / exit.durationMs)
      : 0
  return {
    ...(enter && inT < 1 ? enterStyle(enter, inT, scene) : {}),
    ...(exit && outT > 0 ? exitStyle(exit, outT, scene) : {}),
  }
}
