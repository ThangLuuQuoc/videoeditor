import { describe, expect, it } from "vitest"

import { transitionDefaults, transitionKinds } from "@/shared/motion"

import { lookCss } from "../components/layer-look"
import { enterStyle, exitStyle, tilesPath } from "../compositions/transitions"

const scene = { irisAt: { x: 0.5, y: 0.5 }, unit: 19.2, aspect: 16 / 9 }
type Kind = (typeof transitionKinds)[number]
const of = (kind: Kind, direction: "left" | "right" | "up" = "left") => ({
  kind,
  durationMs: transitionDefaults[kind].durationMs,
  direction,
})
const scaleOf = (transform = "") =>
  Number(/scale\(([\d.]+)\)/.exec(transform)?.[1] ?? 1)
const shiftOf = (transform = "") =>
  Number(/translate[XY]\((-?[\d.]+)%\)/.exec(transform)?.[1] ?? 0)
/** The transition's moments at 30fps. */
const moments = (kind: Kind) => {
  const frames = Math.round((transitionDefaults[kind].durationMs * 30) / 1000)
  return Array.from({ length: frames }, (_, i) => i / frames)
}

describe("cross fall", () => {
  const fall = of("fall")

  it("falls in big, soft and dark, and settles as the part is", () => {
    const start = enterStyle(fall, 0, scene)
    expect(scaleOf(start.transform)).toBeCloseTo(1.5)
    expect(start.blur).toBeGreaterThan(20)
    expect(start.brightness).toBeCloseTo(0.3)
    const end = enterStyle(fall, 1, scene)
    expect(scaleOf(end.transform)).toBeCloseTo(1)
    expect(shiftOf(end.transform)).toBeCloseTo(0)
    expect(end).toMatchObject({ opacity: 1, blur: 0, brightness: 1 })
  })

  it("covers the frame before the old part goes", () => {
    for (let t = 0; t <= 1; t += 0.01) {
      if (exitStyle(fall, t, scene).opacity === 0) {
        expect(enterStyle(fall, t, scene).opacity).toBe(1)
      }
    }
  })
})

describe("moves that must not show an edge", () => {
  it.each(["fall", "speed"] as const)(
    "%s stays grown past its shift",
    (kind) => {
      for (const direction of ["left", "right", "up"] as const) {
        for (const t of moments(kind)) {
          for (const look of [enterStyle, exitStyle]) {
            // Only the incoming side of a cross fall moves sideways.
            const { transform } = look(of(kind, direction), t, scene)
            const reach = (scaleOf(transform) - 1) * 50
            if (shiftOf(transform) === 0) continue
            expect(reach).toBeGreaterThanOrEqual(
              Math.abs(shiftOf(transform)) - 0.01
            )
          }
        }
      }
    }
  )
})

describe("speed cut", () => {
  it("cuts once, both parts moving the same way", () => {
    const shown = moments("speed").map(
      (t) => enterStyle(of("speed"), t, scene).opacity !== 0
    )
    expect(shown[0]).toBe(false)
    expect(shown.at(-1)).toBe(true)
    expect(shown.lastIndexOf(false)).toBe(shown.indexOf(true) - 1)
    // Toward the left: the old part leaves left, the new one is still right.
    expect(shiftOf(exitStyle(of("speed"), 0.4, scene).transform)).toBeLessThan(
      0
    )
    expect(
      shiftOf(enterStyle(of("speed"), 0.5, scene).transform)
    ).toBeGreaterThan(0)
  })
})

describe("strip shove", () => {
  it("shows the new part exactly where the old strips have gone", () => {
    for (const direction of ["left", "right"] as const) {
      for (const t of [0.3, 0.6, 0.9]) {
        const old = exitStyle(of("shove", direction), t, scene).bands!
        const now = enterStyle(of("shove", direction), t, scene)
        const scale = scaleOf(now.transform)
        const boxes = [...now.clip!.matchAll(/M(\S+) (\S+)h(\S+)v(\S+)h/g)].map(
          (match) => match.slice(1).map(Number)
        )
        expect(boxes).toHaveLength(old.length)
        boxes.forEach(([x, , width], i) => {
          const left = 0.5 + (x! - 0.5) * scale
          const gone = Math.abs(old[i]!.shift)
          expect(width! * scale).toBeCloseTo(gone, 2)
          expect(left).toBeCloseTo(direction === "left" ? 1 - gone : 0, 2)
        })
      }
    }
  })
})

describe("tile flood", () => {
  const tiles = (t: number, aspect: number) =>
    tilesPath(t, aspect).split("Z").length - 1

  it("only adds tiles, in any shape, until almost all have turned", () => {
    for (const aspect of [16 / 9, 1, 9 / 16]) {
      const counts = [0.2, 0.4, 0.6, 0.8, 0.9999].map((t) => tiles(t, aspect))
      expect([...counts].sort((a, b) => a - b)).toEqual(counts)
      expect(tiles(0, aspect)).toBe(1) // the empty path
      expect(counts[0]).toBeLessThan(counts[4]! * 0.2)
      expect(tilesPath(0.5, aspect)).toBe(tilesPath(0.5, aspect))
    }
  })
})

describe("glitch", () => {
  it("shows one state a frame, its strips filling the layer", () => {
    const states = moments("glitch").map((t) =>
      JSON.stringify([
        enterStyle(of("glitch"), t, scene),
        exitStyle(of("glitch"), t, scene),
      ])
    )
    states.forEach((state, i) => expect(state).not.toBe(states[i + 1]))
    const bands = exitStyle(of("glitch"), 0, scene).bands!
    expect(bands.reduce((sum, band) => sum + band.height, 0)).toBeCloseTo(1)
  })
})

describe("every transition", () => {
  it("starts with the old part and ends with the new one", () => {
    for (const kind of transitionKinds) {
      expect(exitStyle(of(kind), 0, scene).opacity ?? 1).toBe(1)
      expect(enterStyle(of(kind), 0.999, scene).opacity ?? 1).toBeCloseTo(1, 1)
    }
  })
})

describe("a look as CSS", () => {
  it("combines what it asks for, and is off when it asks nothing", () => {
    expect(lookCss({}, "id").filter).toBeUndefined()
    expect(lookCss({ blur: 0, brightness: 1 }, "id").filter).toBeUndefined()
    expect(lookCss({ blur: 4, brightness: 0.5 }, "id").filter).toBe(
      "blur(4.00px) brightness(0.500)"
    )
    expect(lookCss({ whipBlur: 3 }, "id").filter).toBe("url(#id)")
    expect(lookCss({ whipBlur: 0.05, blur: 2 }, "id").filter).toBe(
      "blur(2.00px)"
    )
    expect(lookCss({ split: 0.005 }, "id").filter).toBe("url(#id)")
    expect(lookCss({ clip: "M0 0Z" }, "id").clipPath).toBe("url(#id-clip)")
  })
})
