import { describe, expect, it } from "vitest"

import {
  defaultPresentation,
  graphicItemSchema,
  libraryMusic,
  placeLines,
  type Presentation,
  type Transition,
} from "@/shared/motion"

import { wordIndexAt } from "../components/VoiceCaptions"
import type { ProjectStageClip } from "../compositions/ProjectStage"
import { gainAt, soundMix, soundtrack } from "../audio-tracks"

const cut: Transition = { kind: "cut", durationMs: 0, direction: "left" }

function clip(
  id: string,
  durationMs: number,
  lines: { text: string; durationMs: number }[],
  urls = true
): ProjectStageClip {
  const placed = placeLines(
    lines.map((line, i) => ({
      ...line,
      id: `${id}${i}`,
      audioKey: `${id}/${i}.wav`,
    }))
  )
  const presentation: Presentation = {
    ...defaultPresentation,
    voice: lines.length
      ? {
          script: "",
          language: "vi",
          lines: placed,
          captions: true,
          captionStyle: "bold",
          volume: 0.8,
        }
      : null,
  }
  return {
    id,
    videoUrl: "",
    videoWidth: 1920,
    videoHeight: 1080,
    presentation,
    shots: [],
    durationMs,
    transition: cut,
    audioUrls: urls
      ? Object.fromEntries(
          placed.map((line) => [line.audioKey, `https://x/${line.audioKey}`])
        )
      : {},
  }
}

describe("soundtrack", () => {
  it("puts each clip's lines where the clip plays, at its volume", () => {
    const tracks = soundtrack([
      clip("a", 3000, [{ text: "One.", durationMs: 1000 }]),
      clip("b", 4000, [{ text: "Two.", durationMs: 800 }]),
    ])
    expect(tracks).toEqual([
      expect.objectContaining({
        src: "https://x/a/0.wav",
        startMs: 400,
        durationMs: 1000,
        volume: 0.8,
      }),
      expect.objectContaining({
        src: "https://x/b/0.wav",
        startMs: 3400,
        durationMs: 800,
      }),
    ])
  })

  it("cuts a line at its clip's end and drops lines that start after it", () => {
    const tracks = soundtrack([
      clip("a", 2000, [
        { text: "Long.", durationMs: 3000 },
        { text: "Too late.", durationMs: 500 },
      ]),
    ])
    expect(tracks).toHaveLength(1)
    expect(tracks[0]).toMatchObject({ startMs: 400, durationMs: 1600 })
  })

  it("skips lines without a signed link, and clips without a voiceover", () => {
    expect(
      soundtrack([clip("a", 3000, [{ text: "x", durationMs: 500 }], false)])
    ).toEqual([])
    expect(soundtrack([clip("a", 3000, [])])).toEqual([])
  })
})

const withSound = (
  base: ProjectStageClip,
  presentation: Partial<Presentation>
): ProjectStageClip => ({
  ...base,
  presentation: { ...base.presentation, ...presentation },
})
const push = (durationMs: number): Transition => ({
  kind: "push",
  durationMs,
  direction: "left",
})

describe("music", () => {
  const glow = libraryMusic("glow")

  it("plays under the whole video, fading in and out", () => {
    const [music] = soundtrack([
      withSound(clip("a", 10_000, []), { music: glow }),
    ])
    expect(music).toMatchObject({
      kind: "music",
      src: "/audio/music/glow.mp3",
      startMs: 0,
      durationMs: 10_000,
      loopMs: 45_714,
    })
    expect(gainAt(music!.gain, 0)).toBe(0)
    expect(gainAt(music!.gain, 5000)).toBeCloseTo(0.5)
    expect(gainAt(music!.gain, 10_000)).toBe(0)
  })

  it("steps back for the voice, and stays back over short pauses", () => {
    // Lines at 400–1400 and 1650–2650 ms (placeLines leaves 250 ms).
    const speaking = clip("a", 8000, [
      { text: "One.", durationMs: 1000 },
      { text: "Two.", durationMs: 1000 },
    ])
    const under = (duck: boolean) =>
      soundtrack([withSound(speaking, { music: { ...glow, duck } })]).find(
        (track) => track.kind === "music"
      )!.gain
    const low = 0.5 * soundMix.duckGain
    for (const atMs of [400, 1000, 1500, 2650]) {
      expect(gainAt(under(true), atMs)).toBeCloseTo(low)
    }
    expect(gainAt(under(true), 2650 + soundMix.duckOutMs)).toBeCloseTo(0.5)
    expect(gainAt(under(false), 1000)).toBeCloseTo(0.5)
  })

  it("plays on across clips with the same track, at each one's volume", () => {
    const tracks = soundtrack([
      withSound(clip("a", 4000, []), { music: glow }),
      withSound(
        { ...clip("b", 4000, []), transition: push(1000) },
        { music: { ...glow, volume: 0.2 } }
      ),
    ])
    expect(tracks).toHaveLength(1)
    expect(tracks[0]).toMatchObject({ startMs: 0, durationMs: 7000 })
    expect(gainAt(tracks[0]!.gain, 3000)).toBeCloseTo(0.5)
    expect(gainAt(tracks[0]!.gain, 4000)).toBeCloseTo(0.2)
    const times = tracks[0]!.gain!.map((point) => point.atMs)
    expect(times).toEqual([...times].sort((a, b) => a - b))
  })

  it("changes track with the clip, and leaves out a missing upload", () => {
    const upload = {
      ...glow,
      source: {
        kind: "upload" as const,
        key: "k/m.mp3",
        name: "m",
        durationMs: 9000,
      },
    }
    const tracks = soundtrack([
      withSound(clip("a", 4000, []), { music: glow }),
      withSound(clip("b", 4000, []), { music: libraryMusic("drive") }),
      withSound(clip("c", 4000, []), { music: upload }),
    ])
    expect(tracks.map((track) => track.src)).toEqual([
      "/audio/music/glow.mp3",
      "/audio/music/drive.mp3",
    ])
  })
})

describe("sound effects", () => {
  const edited = withSound(clip("a", 10_000, []), {
    sounds: { volume: 0.6 },
    edit: {
      parts: [
        { startMs: 0, removed: false, speed: 1, transition: cut },
        { startMs: 5000, removed: false, speed: 1, transition: push(500) },
      ],
    },
    graphics: [
      graphicItemSchema.parse({
        id: "g",
        kind: "ripple",
        atMs: 1000,
        durationMs: 800,
      }),
      graphicItemSchema.parse({
        id: "h",
        kind: "ripple",
        atMs: 1100,
        durationMs: 800,
      }),
      graphicItemSchema.parse({
        id: "i",
        kind: "focus",
        atMs: 2000,
        durationMs: 800,
      }),
      graphicItemSchema.parse({
        id: "j",
        kind: "end-card",
        atMs: 8000,
        durationMs: 2000,
      }),
    ],
  })

  it("lands on what the viewer sees, once per moment", () => {
    // The push runs 4500–5000 ms on the ad's clock: loudest halfway, 4750.
    // A second click within 150 ms and the silent focus area add nothing.
    expect(
      soundtrack([edited]).map(({ src, startMs }) => [src, startMs])
    ).toEqual([
      ["/audio/effects/click.wav", 1000],
      ["/audio/effects/whoosh.wav", 4450],
      ["/audio/effects/chime.wav", 7500],
    ])
  })

  it("follows transitions between clips, and is off by default", () => {
    const second = { ...clip("b", 4000, []), transition: push(1000) }
    expect(soundtrack([clip("a", 4000, []), second])).toEqual([])
    expect(
      soundtrack([
        clip("a", 4000, []),
        withSound(second, { sounds: { volume: 1 } }),
      ])
    ).toMatchObject([{ src: "/audio/effects/whoosh.wav", startMs: 3200 }])
  })
})

describe("caption words", () => {
  it("moves through the words by their length", () => {
    const words = ["Ra", "mắt", "tính", "năng"]
    expect(wordIndexAt(words, 0)).toBe(0)
    expect(wordIndexAt(words, 0.5)).toBe(2)
    expect(wordIndexAt(words, 0.999)).toBe(3)
  })
})
