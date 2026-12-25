import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import ffmpegPath from "ffmpeg-static"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  musicFile,
  musicTrackIds,
  musicTracks,
  soundEffects,
  soundFile,
  type SoundEffect,
} from "@/shared/motion"
import type { AudioTrack } from "@/stage/audio-tracks"

import { mixAudio } from "../mix-audio"

const ffmpeg = ffmpegPath!
let dir: string
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "reelpilot-mix-test-"))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** A file's left (or only) channel as samples at 48 kHz. */
function samplesOf(file: string) {
  const bytes = execFileSync(
    ffmpeg,
    [
      "-loglevel",
      "error",
      "-i",
      file,
      "-af",
      "pan=mono|c0=c0",
      "-ar",
      "48000",
      "-f",
      "f32le",
      "-",
    ],
    { maxBuffer: 256 * 1024 * 1024 }
  )
  return new Float32Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
  )
}
/** Level (RMS) between two times. */
function level(samples: Float32Array, fromMs: number, toMs: number) {
  const part = samples.subarray(fromMs * 48, toMs * 48)
  return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length)
}
/** A tone as a link the mixer can fetch. */
function toneUrl(hz: number, seconds: number) {
  const wav = execFileSync(ffmpeg, [
    ...["-loglevel", "error", "-f", "lavfi", "-i"],
    `sine=frequency=${hz}:sample_rate=48000:duration=${seconds}`,
    ...["-f", "wav", "-"],
  ])
  return `data:audio/wav;base64,${wav.toString("base64")}`
}
const track = (over: Partial<AudioTrack>): AudioTrack => ({
  id: "t",
  kind: "effect",
  src: "",
  startMs: 0,
  durationMs: 1000,
  volume: 1,
  ...over,
})
async function mixed(tracks: AudioTrack[], seconds: number) {
  const name = await mixAudio(tracks, { dir, seconds })
  return join(dir, name!)
}

describe("mixAudio", () => {
  it("makes nothing when the video is silent", async () => {
    expect(await mixAudio([], { dir, seconds: 2 })).toBeNull()
    expect(
      await mixAudio([track({ src: "x", volume: 0 })], { dir, seconds: 2 })
    ).toBeNull()
  })

  it("starts each sound on its moment, at its level, for the video's length", async () => {
    const src = toneUrl(440, 2)
    const out = samplesOf(
      await mixed(
        [
          track({ id: "a", src, startMs: 500, durationMs: 500 }),
          track({ id: "b", src, startMs: 2000, durationMs: 500, volume: 0.5 }),
        ],
        3
      )
    )
    expect(out.length).toBe(3 * 48_000)
    const first = out.findIndex((x) => Math.abs(x) > 0.005)
    expect(Math.abs(first / 48 - 500)).toBeLessThan(3)
    expect(level(out, 1100, 1900)).toBeLessThan(0.0005)
    expect(level(out, 2100, 2400) / level(out, 600, 900)).toBeCloseTo(0.5, 1)
  })

  it("follows the level curve and repeats the file without a gap", async () => {
    const out = samplesOf(
      await mixed(
        [
          track({
            kind: "music",
            src: toneUrl(480, 1), // whole cycles: the seam itself is silent
            durationMs: 4000,
            loopMs: 1000,
            gain: [
              { atMs: 0, gain: 1 },
              { atMs: 1500, gain: 1 },
              { atMs: 2000, gain: 0.25 },
              { atMs: 4000, gain: 0.25 },
            ],
          }),
        ],
        4
      )
    )
    const loud = level(out, 200, 800)
    expect(level(out, 990, 1010) / loud).toBeCloseTo(1, 1)
    expect(level(out, 2500, 3500) / loud).toBeCloseTo(0.25, 2)
  })

  it("brings a video with a voice to −14 LUFS, below −1 dB peaks", async () => {
    const file = await mixed(
      [
        track({
          kind: "voice",
          src: toneUrl(440, 5),
          durationMs: 5000,
          volume: 0.3,
        }),
      ],
      5
    )
    const { stderr } = spawnSync(
      ffmpeg,
      ["-i", file, "-af", "loudnorm=print_format=json", "-f", "null", "-"],
      { encoding: "utf8" }
    )
    const read = (key: string) =>
      Number(new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`).exec(stderr)?.[1])
    expect(Math.abs(read("input_i") + 14)).toBeLessThan(0.5)
    expect(read("input_tp")).toBeLessThan(-1)
  })

  it("fails when a sound can't be fetched", async () => {
    await expect(
      mixAudio([track({ src: "http://127.0.0.1:9/gone.mp3" })], {
        dir,
        seconds: 1,
      })
    ).rejects.toThrow()
  })
})

describe("the app's own sounds", () => {
  // `npm run sounds` makes them; the catalogue says how long each is.
  it("are in public, as long as the catalogue says", () => {
    const files = [
      ...musicTrackIds.map((id) => [musicFile(id), musicTracks[id].durationMs]),
      ...(Object.keys(soundEffects) as SoundEffect[]).map((id) => [
        soundFile(id),
        soundEffects[id].durationMs,
      ]),
    ] as [string, number][]
    for (const [path, durationMs] of files) {
      expect(existsSync(`public${path}`), path).toBe(true)
      const samples = samplesOf(`public${path}`)
      expect(Math.abs(samples.length / 48 - durationMs), path).toBeLessThan(2)
      expect(
        samples.reduce((top, x) => Math.max(top, Math.abs(x)), 0)
      ).toBeLessThan(1)
    }
  })
})
