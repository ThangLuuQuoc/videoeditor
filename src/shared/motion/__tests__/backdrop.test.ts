import { describe, expect, it } from "vitest"

import { backdropPatterns, backdropStyle } from "../backdrop"
import { defaultPresentation, presentationSchema } from "../index"

const dark = { kind: "solid", from: "#15171c", to: "#15171c" } as const
const paper = { kind: "solid", from: "#f5f5f4", to: "#f5f5f4" } as const
const scene = { frame: 0, width: 1920, height: 1080, accent: "#22c55e" }

describe("background patterns", () => {
  it("are off in styles saved before they existed", () => {
    const { backdropPattern: _, ...older } = defaultPresentation
    expect(presentationSchema.parse(older).backdropPattern).toBe("none")
    expect(backdropStyle({ background: dark, pattern: "none" }, scene)).toBe(
      "#15171c"
    )
  })

  it("draw over the stage's colours, light on dark and dark on light", () => {
    for (const pattern of backdropPatterns.slice(1)) {
      const onDark = backdropStyle({ background: dark, pattern }, scene)
      expect(onDark.endsWith(", #15171c")).toBe(true)
      expect(onDark).toContain("rgb(255 255 255 /")
      const onPaper = backdropStyle({ background: paper, pattern }, scene)
      expect(onPaper).toContain("rgb(0 0 0 /")
      expect(onPaper).not.toContain("rgb(255 255 255 /")
    }
  })

  it("move by whole pixels, or not at all", () => {
    const at = (pattern: "grid" | "blueprint" | "orbits", frame: number) =>
      backdropStyle({ background: dark, pattern }, { ...scene, frame })
    expect(at("blueprint", 90)).toBe(at("blueprint", 0))
    expect(at("grid", 1)).not.toBe(at("grid", 0))
    // Back where it started after one cell (140px).
    expect(at("grid", 140)).toBe(at("grid", 0))
    // Positions and sizes only: the dots' soft edge may be a fraction.
    for (const [, x, y] of at("grid", 7).matchAll(/\) (\S+) (\S+) \//g)) {
      expect(parseFloat(x!) % 1).toBe(0)
      expect(parseFloat(y!) % 1).toBe(0)
    }
    expect(at("orbits", 300)).not.toBe(at("orbits", 299))
  })
})
