import { describe, expect, it } from "vitest"

import {
  defaultPresentation,
  giveReadingTime,
  graphicItemSchema,
  readingIssues,
  readingMs,
  textItemSchema,
  textReadingMs,
  type Presentation,
} from ".."

const text = (id: string, patch: object = {}) =>
  textItemSchema.parse({
    id,
    atMs: 0,
    durationMs: 2500,
    text: "Send invoices in one click", // 22 letters: 1 s + 1.47 s
    role: "headline",
    x: 0.5,
    y: 0.1,
    align: "center",
    track: 1,
    ...patch,
  })
const graphic = (id: string, kind: string, patch: object = {}) =>
  graphicItemSchema.parse({ id, kind, atMs: 0, durationMs: 3000, ...patch })
const ad = (patch: Partial<Presentation>): Presentation => ({
  ...defaultPresentation,
  ...patch,
})

describe("readingMs", () => {
  it("counts letters without spaces, whichever way accents are written", () => {
    expect(readingMs("abcde abcde abcde")).toBe(2000)
    expect(readingMs("")).toBe(0)
    expect(readingMs(" \n ")).toBe(0)
    const vietnamese = "Gửi hoá đơn chỉ với một chạm"
    expect(readingMs(vietnamese.normalize("NFD"))).toBe(
      readingMs(vietnamese.normalize("NFC"))
    )
  })

  it("gives Chinese, Japanese and Korean more time a character", () => {
    expect(readingMs("発売開始です今日から")).toBe(3222)
  })
})

describe("textReadingMs", () => {
  it("waits for a keyword swap's last word", () => {
    const swap = "Ship {faster|safer|together}"
    // In (0.4 s), two words of 1.2 s, and 0.7 s of the last.
    expect(textReadingMs(swap, "keyword-swap")).toBe(3500)
    // Any other style only ever shows the first word.
    expect(textReadingMs(swap, "word-rise")).toBe(readingMs("Ship faster"))
  })

  it("waits for a scramble to lock in", () => {
    expect(textReadingMs("Beta", "scramble")).toBeGreaterThan(readingMs("Beta"))
  })
})

describe("readingIssues", () => {
  it("passes words with enough time and names those without", () => {
    const presentation = ad({
      texts: [text("ok"), text("fast", { atMs: 5000, durationMs: 1200 })],
      graphics: [graphic("ring", "ripple", { durationMs: 900 })],
    })
    expect(readingIssues(presentation, 10_000)).toEqual([
      {
        id: "fast",
        type: "text",
        shownMs: 1200,
        needMs: 2467,
        keepMs: 2500,
        language: null,
      },
    ])
  })

  it("knows when no length helps: the ad ends first", () => {
    const presentation = ad({ texts: [text("late", { atMs: 9000 })] })
    expect(readingIssues(presentation, 10_000)).toMatchObject([
      { id: "late", shownMs: 1000, keepMs: null },
    ])
  })

  it("doesn't count time under a slide on a higher layer", () => {
    const slide = graphic("slide", "slide", { text: "Acme", track: 2 })
    const under = ad({
      texts: [text("t", { atMs: 1000, durationMs: 3000 })],
      graphics: [slide],
    })
    // Clear of the slide from 3 s; up since 1 s: 2 s + 2.47 s.
    expect(readingIssues(under, 10_000)).toMatchObject([
      { id: "t", shownMs: 1000, keepMs: 4500 },
    ])
    const over = ad({
      texts: [text("t", { atMs: 1000, durationMs: 3000, track: 2 })],
      graphics: [slide],
    })
    expect(readingIssues(over, 10_000)).toEqual([])
  })

  it("knows a callout is pinned under every slide, whatever its layer", () => {
    const callout = graphic("c", "callout", { text: "Invite", track: 5 })
    const presentation = ad({
      graphics: [callout, graphic("slide", "slide", { track: 0 })],
    })
    expect(readingIssues(presentation, 10_000)).toMatchObject([
      { id: "c", shownMs: 0, keepMs: 4400 },
    ])
  })

  it("measures in the ad's time, after cuts", () => {
    const cut = { kind: "cut", durationMs: 0, direction: "left" } as const
    const part = { removed: false, speed: 1, transition: cut } as const
    const presentation = ad({
      edit: {
        parts: [
          { ...part, startMs: 0 },
          { ...part, startMs: 4000, removed: true },
        ],
      },
      texts: [text("t", { atMs: 3000 })],
    })
    expect(readingIssues(presentation, 10_000)).toMatchObject([
      { id: "t", shownMs: 1000, keepMs: null },
    ])
  })

  it("leaves out words the voiceover reads aloud", () => {
    const step = graphic("s", "step", {
      durationMs: 1500,
      text: "Whisk the eggs with the sugar until pale",
      secondary: "Step 1/3",
    })
    const silent = ad({ graphics: [step] })
    expect(readingIssues(silent, 10_000)).toHaveLength(1)
    const voiced = ad({
      graphics: [step],
      voice: {
        script: step.text,
        language: "en",
        lines: [
          {
            id: "l",
            text: step.text,
            atMs: 0,
            durationMs: 1400,
            audioKey: "k",
          },
        ],
        captions: false,
        captionStyle: "bold",
        volume: 1,
      },
    })
    expect(readingIssues(voiced, 10_000)).toEqual([])
  })

  it("gives a text the time its longest language needs", () => {
    const presentation = ad({
      texts: [text("t")],
      versions: [
        {
          language: "vi",
          graphics: {},
          texts: {
            t: {
              text: "Gửi hoá đơn cho khách hàng chỉ với một lần chạm",
              emphasis: "",
            },
          },
          voice: null,
          source: "",
        },
      ],
    })
    expect(readingIssues(presentation, 10_000)).toMatchObject([
      { id: "t", language: "vi" },
    ])
  })
})

describe("giveReadingTime", () => {
  it("lengthens what was added, up to the next on its layer, never the owner's", () => {
    const own = text("own", { atMs: 8000, durationMs: 1000, track: 3 })
    const presentation = ad({
      texts: [
        text("a", { durationMs: 1200 }),
        text("b", { atMs: 2000, durationMs: 1200 }),
        own,
      ],
    })
    const next = giveReadingTime(presentation, 12_000, ad({ texts: [own] }))
    expect(next.texts.map((t) => t.durationMs)).toEqual([2000, 2500, 1000])
  })

  it("changes nothing when everything can be read", () => {
    const presentation = ad({ texts: [text("a")] })
    expect(giveReadingTime(presentation, 12_000, ad({}))).toBe(presentation)
  })
})
