import { describe, expect, it } from "vitest"

import { defaultPresentation, presentationSchema } from "../index"
import {
  countNumbers,
  inkGap,
  inkLineShifts,
  letters,
  luminance,
  parseSwap,
  plainText,
  readableOn,
  scrambleAt,
  scrambleFrames,
  sweepFocus,
  sweepFrames,
  textItemSchema,
} from "../text"

describe("keyword swaps", () => {
  it("reads the words to roll through", () => {
    expect(parseSwap("Ship {faster|safer | together}!")).toEqual({
      before: "Ship ",
      words: ["faster", "safer", "together"],
      after: "!",
    })
    expect(parseSwap("Ship faster")).toBeNull()
    expect(parseSwap("Ship {faster}")).toBeNull()
    expect(plainText("Ship {faster|safer}")).toBe("Ship faster")
  })
})

describe("number ticker", () => {
  it("counts numbers up, keeping their format", () => {
    expect(countNumbers("Save 12 hours", 0.5)).toBe("Save 6 hours")
    expect(countNumbers("$4,200 recovered", 0.5)).toBe("$2,100 recovered")
    expect(countNumbers("98.5% uptime", 1)).toBe("98.5% uptime")
    expect(countNumbers("1,234,567 rows", 1)).toBe("1,234,567 rows")
    expect(countNumbers("No numbers", 0.5)).toBeNull()
  })
})

describe("ink line", () => {
  // "Ship it today" at 10 per letter, with spaces of 5; "now" on line 2.
  const words = [
    { line: 0, left: 0, width: 40 },
    { line: 0, left: 45, width: 20 },
    { line: 0, left: 70, width: 50 },
    { line: 1, left: 45, width: 30 },
  ]

  it("starts each line with its first word alone in the middle", () => {
    const shifts = inkLineShifts(words, 0, true)
    // Line 1 is 0–120, so its middle is 60; "Ship" is 40 wide.
    expect(words[0]!.left + shifts[0]!).toBeCloseTo(40)
    // A word alone on its line is in place from the start.
    expect(shifts[3]).toBeCloseTo(0)
  })

  it("keeps every word inside the line when it doesn't re-center", () => {
    for (let frame = 0; frame < 60; frame++) {
      inkLineShifts(words, frame, false).forEach((shift, i) => {
        expect(shift).toBeLessThanOrEqual(0)
        expect(words[i]!.left + shift).toBeGreaterThanOrEqual(0)
      })
    }
  })

  it("glides from rest and ends in place", () => {
    const at = (frame: number) => inkLineShifts(words, frame, true)[0]!
    const land = inkGap(words.length) // the second word lands
    expect(at(land) - at(land + 0.1)).toBeLessThan(0.1)
    for (let frame = 0; frame < 60; frame++) {
      expect(at(frame + 1)).toBeLessThanOrEqual(at(frame))
    }
    for (const recenter of [true, false]) {
      for (const shift of inkLineShifts(words, 90, recenter)) {
        expect(Math.abs(shift)).toBeLessThan(0.01)
      }
    }
  })

  it("lands a word close to the one before, then opens its space", () => {
    const land = inkGap(words.length)
    const [first, second] = inkLineShifts(words, land, false)
    expect(45 + second! - (40 + first!)).toBeCloseTo(2) // 40% of 5
  })

  it("speaks long texts faster, so they're said in 1.5 s", () => {
    expect(inkGap(1)).toBe(6)
    expect(inkGap(5)).toBe(6)
    expect(inkGap(25) * 24).toBeCloseTo(45)
  })
})

describe("letter styles", () => {
  it("keep accents and emoji in one piece", () => {
    expect(letters("Tiếng")).toHaveLength(5)
    expect(letters("Tiếng".normalize("NFD"))).toHaveLength(5)
    expect(letters("a👨‍👩‍👧b")).toHaveLength(3)
  })

  it("sweeps into focus from the left, in 1.5 s at most", () => {
    expect(sweepFocus(0, 20, 0)).toBe(0)
    expect(sweepFocus(0, 20, 6)).toBeGreaterThan(sweepFocus(4, 20, 6))
    for (const count of [1, 20, 140]) {
      expect(sweepFrames(count)).toBeLessThanOrEqual(46)
      expect(sweepFocus(count - 1, count, sweepFrames(count))).toBe(1)
    }
  })

  it("scrambles every letter but no space, then locks them all", () => {
    const chars = letters("Ship it today")
    const start = scrambleAt(chars, 0)
    expect(start.map((wrong) => wrong === null)).toEqual(
      chars.map((char) => char === " ")
    )
    expect(scrambleAt(chars, 2)).toEqual(start)
    expect(scrambleAt(chars, 3)).not.toEqual(start)
    // A letter that's right stays right.
    let before = start
    for (let frame = 1; frame <= scrambleFrames(11); frame++) {
      const now = scrambleAt(chars, frame)
      now.forEach((wrong, i) => {
        if (before[i] === null) expect(wrong).toBeNull()
      })
      before = now
    }
    expect(before.every((wrong) => wrong === null)).toBe(true)
    expect(scrambleFrames(140)).toBeLessThanOrEqual(46)
  })
})

describe("readable colours", () => {
  it("picks dark text on light colours and white on dark", () => {
    expect(luminance("#ffffff")).toBeCloseTo(1)
    expect(luminance("#000000")).toBe(0)
    expect(readableOn("#f5f5f4")).toBe("#15171c")
    expect(readableOn("#15171c")).toBe("#ffffff")
    expect(readableOn("#22c55e")).toBe("#15171c")
  })
})

describe("text items", () => {
  const item = {
    id: "t1",
    atMs: 1200,
    durationMs: 2500,
    text: "Export in one click",
    role: "headline",
    x: 0.5,
    y: 0.14,
    align: "center",
  }

  it("fill in the video's style and no highlight by default", () => {
    expect(textItemSchema.parse(item)).toMatchObject({
      animation: null,
      emphasis: "",
    })
  })

  it("refuse empty text and off-stage positions", () => {
    expect(textItemSchema.safeParse({ ...item, text: "  " }).success).toBe(
      false
    )
    expect(textItemSchema.safeParse({ ...item, x: 1.2 }).success).toBe(false)
    expect(textItemSchema.safeParse({ ...item, durationMs: 100 }).success).toBe(
      false
    )
  })

  it("old styles read with no text and word rise", () => {
    const {
      texts: _texts,
      textStyle: _textStyle,
      edit: _edit,
      ...old
    } = defaultPresentation
    expect(presentationSchema.parse(old)).toMatchObject({
      texts: [],
      textStyle: { animation: "word-rise" },
      edit: { parts: [] },
    })
  })
})

describe("text sizes", () => {
  it("read as the designed size on items saved before sizes existed", () => {
    const parsed = presentationSchema.parse({
      ...defaultPresentation,
      texts: [
        {
          id: "t",
          atMs: 0,
          durationMs: 2000,
          text: "Hello",
          role: "headline",
          x: 0.5,
          y: 0.5,
          align: "center",
        },
      ],
      graphics: [{ id: "g", kind: "stat", atMs: 0, durationMs: 2000 }],
    })
    expect(parsed.texts[0]!.size).toBe(1)
    expect(parsed.graphics[0]!.textSize).toBe(1)
    expect(parsed.graphics[0]!.secondarySize).toBe(1)
  })

  it("stay within 50%–250%", () => {
    const text = (size: number) =>
      presentationSchema.safeParse({
        ...defaultPresentation,
        texts: [
          {
            id: "t",
            atMs: 0,
            durationMs: 2000,
            text: "Hello",
            role: "headline",
            x: 0.5,
            y: 0.5,
            align: "center",
            size,
          },
        ],
      }).success
    expect(text(2.5)).toBe(true)
    expect(text(3)).toBe(false)
    expect(text(0.4)).toBe(false)
  })
})

describe("text colours", () => {
  const base = {
    id: "t",
    atMs: 0,
    durationMs: 2000,
    text: "Hello",
    role: "headline",
    x: 0.5,
    y: 0.5,
    align: "center",
  }
  it("are automatic unless set, and stored lower-case", () => {
    const parsed = presentationSchema.parse({
      ...defaultPresentation,
      texts: [
        base,
        { ...base, id: "u", color: "#FDE047", background: "#111827" },
      ],
      graphics: [{ id: "g", kind: "slide", atMs: 0, durationMs: 2000 }],
    })
    expect(parsed.texts[0]).toMatchObject({
      color: null,
      highlightColor: null,
      background: null,
    })
    expect(parsed.texts[1]!.color).toBe("#fde047")
    expect(parsed.graphics[0]).toMatchObject({
      textColor: null,
      secondaryColor: null,
      backgroundColor: null,
    })
  })

  it("must be #rrggbb", () => {
    const withColor = (color: string) =>
      presentationSchema.safeParse({
        ...defaultPresentation,
        texts: [{ ...base, color }],
      }).success
    expect(withColor("#12abef")).toBe(true)
    expect(withColor("red")).toBe(false)
    expect(withColor("#fff")).toBe(false)
  })
})
