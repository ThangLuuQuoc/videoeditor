// Makes public/audio (the app's background music and sound effects) from
// scripts/sounds. Run `npm run sounds` after changing a sound, listen, and
// commit the files with the code. A new or longer loop also changes its
// entry in src/shared/motion/sound.ts (the tests compare the two).
import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import ffmpegPath from "ffmpeg-static"

import { effects } from "./sounds/effects"
import { renderSong, songs } from "./sounds/music"
import { wav } from "./sounds/synth"

/** Every track at the same loudness, so one volume suits them all. */
const loudness = -16

const ffmpeg = ffmpegPath ?? "ffmpeg"
const out = resolve(import.meta.dirname, "../public/audio")
mkdirSync(join(out, "effects"), { recursive: true })
mkdirSync(join(out, "music"), { recursive: true })

for (const [name, samples] of Object.entries(effects)) {
  writeFileSync(join(out, "effects", `${name}.wav`), wav([samples]))
}

const temp = mkdtempSync(join(tmpdir(), "reelpilot-sounds-"))
try {
  for (const [name, song] of Object.entries(songs)) {
    const { samples, seconds } = renderSong(song)
    let peak = 0
    for (const side of samples) {
      for (const x of side) peak = Math.max(peak, Math.abs(x))
    }
    const raw = join(temp, `${name}.wav`)
    writeFileSync(
      raw,
      wav(samples.map((side) => side.map((x) => (x / peak) * 0.9)))
    )
    const { stderr } = spawnSync(
      ffmpeg,
      [
        "-hide_banner",
        "-i",
        raw,
        "-af",
        "loudnorm=print_format=json",
        "-f",
        "null",
        "-",
      ],
      { encoding: "utf8" }
    )
    const measured = Number(/"input_i"\s*:\s*"([^"]+)"/.exec(stderr)?.[1])
    if (!Number.isFinite(measured)) throw new Error(`Couldn't measure ${name}`)
    const gain = loudness - measured
    execFileSync(ffmpeg, [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      raw,
      "-af",
      `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:level=disabled:latency=1`,
      "-c:a",
      "libmp3lame",
      "-b:a",
      "160k",
      "-map_metadata",
      "-1",
      join(out, "music", `${name}.mp3`),
    ])
    console.log(
      `${name}: ${Math.round(seconds * 1000)} ms, ${measured} LUFS before`
    )
  }
} finally {
  rmSync(temp, { recursive: true, force: true })
}
