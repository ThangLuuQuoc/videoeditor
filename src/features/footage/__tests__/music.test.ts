import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import ffmpegPath from "ffmpeg-static"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { fillPlaceholderEnv } from "@/shared/testing/placeholder-env"

let levelMusic: typeof import("../lib/music").levelMusic
let dir: string
// The first import is slow when the whole suite is loading at once.
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "reelpilot-music-test-"))
  fillPlaceholderEnv()
  ;({ levelMusic } = await import("../lib/music"))
}, 60_000)
afterAll(() => rmSync(dir, { recursive: true, force: true }))

function tone(name: string, seconds: number, volume: number) {
  const file = join(dir, name)
  execFileSync(ffmpegPath!, [
    ...["-loglevel", "error", "-y", "-f", "lavfi", "-i"],
    `sine=frequency=330:sample_rate=44100:duration=${seconds}`,
    ...["-af", `volume=${volume}`, "-f", "wav", file],
  ])
  return file
}

describe("levelMusic", () => {
  it("brings a quiet track to the library's loudness, whatever its name", async () => {
    const { runFfmpeg } = await import("@/shared/media")
    const output = join(dir, "out.mp3")
    const durationMs = await levelMusic(tone("a.upload", 4, 0.1), output)
    expect(Math.abs(durationMs - 4000)).toBeLessThan(80)
    const { stderr } = await runFfmpeg(
      ["-i", output, "-af", "loudnorm=print_format=json", "-f", "null", "-"],
      { timeoutMs: 30_000 }
    )
    const loudness = Number(/"input_i"\s*:\s*"([^"]+)"/.exec(stderr)?.[1])
    expect(Math.abs(loudness + 16)).toBeLessThan(1)
  })

  it("says what's wrong with a file it can't use", async () => {
    const text = join(dir, "not-music.mp3")
    writeFileSync(text, "hello")
    const output = join(dir, "no.mp3")
    await expect(levelMusic(text, output)).rejects.toThrow(/couldn’t read/)
    await expect(levelMusic(tone("short", 0.5, 1), output)).rejects.toThrow(
      /shorter than a second/
    )
    await expect(levelMusic(tone("silent", 2, 0), output)).rejects.toThrow(
      /silent/
    )
  })
})
