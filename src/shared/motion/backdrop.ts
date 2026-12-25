import { z } from "zod"

import type { Presentation } from "./schema"
import { luminance } from "./text"

/**
 * A quiet pattern of lines on the stage's background: around the frame,
 * and all over a slide or an end card. After HairlineGrid, TechGrid and
 * OrbitLines in cinetic (MIT, see THIRD_PARTY_NOTICES.md).
 */
export const backdropPatterns = ["none", "grid", "blueprint", "orbits"] as const
export type BackdropPattern = (typeof backdropPatterns)[number]
export const backdropPatternSchema = z.enum(backdropPatterns).default("none")

export const backdropPatternLabels: Record<
  BackdropPattern,
  { label: string; hint: string }
> = {
  none: { label: "None", hint: "Just the colours." },
  grid: { label: "Grid", hint: "Fine lines that drift slowly." },
  blueprint: {
    label: "Blueprint",
    hint: "A drafting table, with a few points in your accent colour.",
  },
  orbits: { label: "Orbits", hint: "Two large rings that keep turning." },
}

/** CSS background for the stage's colours. */
export function backgroundStyle(background: Presentation["background"]) {
  return background.kind === "gradient"
    ? `linear-gradient(135deg, ${background.from}, ${background.to})`
    : background.from
}

type Scene = {
  frame: number
  width: number
  height: number
  /** For the blueprint's points. */
  accent: string
}

/**
 * The stage's whole background as one CSS value, pattern included, so
 * whatever covers the stage with it (a slide, an end card) lines up with
 * the stage below. Lines are dark on a light background, light on a dark
 * one, and faint: the video is the subject.
 */
export function backdropStyle(
  {
    background,
    pattern,
  }: Pick<Presentation, "background"> & {
    pattern: BackdropPattern
  },
  scene: Scene
) {
  const base = backgroundStyle(background)
  if (pattern === "none") return base
  // The middle of a gradient stands for the whole, as for text on it.
  const light = luminance(background.from) / 2 + luminance(background.to) / 2
  const ink = (alpha: number) =>
    light > 0.4 ? `rgb(0 0 0 / ${alpha})` : `rgb(255 255 255 / ${alpha})`
  return [...layers[pattern](scene, ink), base].join(", ")
}

type Ink = (alpha: number) => string
const px = (value: number) => `${Number(value.toFixed(2))}px`

/** A thin line's width: 2px on a 1080p stage. */
const lineWidth = (short: number) => Math.max(1, Math.round((short * 2) / 1080))

/**
 * Lines every `cell` px both ways, one of each crossing at `x`, `y`. Whole
 * pixels only: a line between two pixels would flicker as it moves.
 */
function ruled(
  cell: number,
  x: number,
  y: number,
  line: number,
  color: string
) {
  const at = (value: number) => px(Math.round(value - line / 2) % cell)
  const image = (angle: string) =>
    `linear-gradient(${angle}, ${color} ${px(line)}, transparent ${px(line)})`
  return [
    `${image("90deg")} ${at(x)} 0 / ${px(cell)} ${px(cell)}`,
    `${image("180deg")} 0 ${at(y)} / ${px(cell)} ${px(cell)}`,
  ]
}

/** A dot of radius `r` at `x`, `y` and every `w` × `h` px from there. */
function dots(
  w: number,
  h: number,
  x: number,
  y: number,
  r: number,
  color: string
) {
  return `radial-gradient(circle at 50% 50%, ${color} ${px(r)}, transparent ${px(r + 0.8)}) ${px(Math.round(x - w / 2) % w)} ${px(Math.round(y - h / 2) % h)} / ${px(w)} ${px(h)}`
}

const layers: Record<
  Exclude<BackdropPattern, "none">,
  (scene: Scene, ink: Ink) => string[]
> = {
  grid({ frame, width, height }, ink) {
    const short = Math.min(width, height)
    const line = lineWidth(short)
    const cell = Math.round(short * 0.13)
    // One pixel a frame on a 1080p stage, along the diagonal.
    const drift = Math.round((frame * short) / 1080)
    const [x, y] = [width / 2 + drift, height / 2 + drift]
    return [
      dots(cell, cell, x, y, line * 1.6, ink(0.22)),
      ...ruled(cell, x, y, line, ink(0.1)),
    ]
  },

  blueprint({ width, height, accent }, ink) {
    const short = Math.min(width, height)
    const line = lineWidth(short)
    // Four small cells to a large one, so their lines meet.
    const small = Math.round((short * 0.22) / 4)
    const cell = small * 4
    const [x, y] = [width / 2, height / 2]
    return [
      // One crossing in six carries the accent.
      dots(cell * 3, cell * 2, x + cell, y + cell, line * 2.5, accent),
      dots(cell, cell, x, y, line * 1.8, ink(0.35)),
      ...ruled(cell, x, y, line, ink(0.14)),
      ...ruled(small, x, y, line, ink(0.05)),
    ]
  },

  orbits({ frame, width, height }, ink) {
    const line = lineWidth(Math.min(width, height))
    const long = Math.max(width, height)
    const r = long * 0.32
    // The pair turns into place in the first second, then keeps drifting.
    const settle = 1 - (1 - Math.min(1, frame / 30)) ** 4
    const angle = ((30 + 60 * settle + 0.15 * frame) * Math.PI) / 180
    const apart = long * 0.2
    return [1, -1].map((side) => {
      const x = width / 2 + side * Math.cos(angle) * apart
      const y = height / 2 + side * Math.sin(angle) * apart
      const color = ink(0.18)
      return `radial-gradient(circle at ${px(x)} ${px(y)}, transparent ${px(r - 0.8)}, ${color} ${px(r)}, ${color} ${px(r + line)}, transparent ${px(r + line + 0.8)})`
    })
  },
}
