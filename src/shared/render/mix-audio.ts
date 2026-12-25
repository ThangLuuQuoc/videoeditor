// Mixes what a video plays into one file, for the render process (a plain
// Node child: no "server-only" here). The browser preview plays the same
// tracks one by one (src/stage/hyperframes/use-track-audio.ts).
import { execFile } from "node:child_process"
import { copyFile, mkdir, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { promisify } from "node:util"

import ffmpegPath from "ffmpeg-static"

import { gainAt, type AudioTrack } from "@/stage/audio-tracks"

const rate = 48_000
/** Samples a second of a level curve; it only ever moves in slow lines. */
const curveRate = 8000

/**
 * A video with a voiceover is brought to the loudness social platforms play
 * at; one without keeps the level its owner set (music alone at −14 LUFS
 * would undo a volume of 30%).
 */
const spokenLoudness = -14
/** Below 0 dBFS so AAC's own overshoot stays under −1 dB. */
const ceiling = 10 ** (-1.6 / 20)

const run = promisify(execFile)
const ffmpeg = (args: string[], cwd: string) =>
  run(ffmpegPath ?? "ffmpeg", ["-hide_banner", "-nostdin", "-y", ...args], {
    cwd,
    timeout: 5 * 60_000,
    maxBuffer: 16 * 1024 * 1024,
  })

/** The files the tracks play, on disk; one download for a repeated file. */
async function fetchSources(tracks: AudioTrack[], dir: string) {
  const files = new Map<string, string>()
  for (const { src } of tracks) {
    if (!files.has(src)) files.set(src, `source-${files.size}`)
  }
  await Promise.all(
    [...files].map(async ([src, name]) => {
      // The app's own sounds; only `soundtrack` makes these paths.
      if (src.startsWith("/audio/")) {
        await copyFile(resolve(process.cwd(), `public${src}`), join(dir, name))
        return
      }
      const response = await fetch(src, { signal: AbortSignal.timeout(60_000) })
      if (!response.ok) {
        throw new Error(
          `Couldn't fetch ${name} of the sound (HTTP ${response.status}).`
        )
      }
      await writeFile(
        join(dir, name),
        Buffer.from(await response.arrayBuffer())
      )
    })
  )
  return files
}

/** A track's level over its length as sound: what it's multiplied by. */
function curveWav(track: AudioTrack) {
  const frames = Math.ceil((track.durationMs / 1000) * curveRate) + 1
  const bytes = Buffer.alloc(44 + frames * 2)
  bytes.write("RIFF", 0)
  bytes.writeUInt32LE(36 + frames * 2, 4)
  bytes.write("WAVEfmt ", 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(curveRate, 24)
  bytes.writeUInt32LE(curveRate * 2, 28)
  bytes.writeUInt16LE(2, 32)
  bytes.writeUInt16LE(16, 34)
  bytes.write("data", 36)
  bytes.writeUInt32LE(frames * 2, 40)
  for (let i = 0; i < frames; i++) {
    const level = gainAt(track.gain, track.startMs + (i / curveRate) * 1000)
    bytes.writeInt16LE(Math.round(level * 32_767), 44 + i * 2)
  }
  return bytes
}

/** The mix's loudness (LUFS), or null when it's silent. */
async function measure(file: string, dir: string) {
  const { stderr } = await ffmpeg(
    ["-i", file, "-af", "loudnorm=print_format=json", "-f", "null", "-"],
    dir
  )
  const value = Number(/"input_i"\s*:\s*"([^"]+)"/.exec(stderr)?.[1])
  return Number.isFinite(value) ? value : null
}

/**
 * Writes `sound.wav` into `dir`, `seconds` long, and returns its name; null
 * when the video plays nothing. A file that can't be fetched fails the
 * render: a silent video would look done.
 */
export async function mixAudio(
  tracks: AudioTrack[],
  { dir, seconds }: { dir: string; seconds: number }
): Promise<string | null> {
  const heard = tracks.filter((t) => t.volume > 0 && t.durationMs > 0)
  if (heard.length === 0) return null
  const work = join(dir, "sound-parts")
  await mkdir(work, { recursive: true })
  const files = await fetchSources(heard, work)

  const inputs: string[] = []
  const chains: string[] = []
  const format = `aresample=${rate},aformat=sample_fmts=fltp:channel_layouts=stereo`
  let next = 0
  for (const [index, track] of heard.entries()) {
    let source = files.get(track.src)!
    if (track.loopMs && track.durationMs > track.loopMs) {
      // Decoded first: a compressed file repeats with a gap at the seam.
      const plain = `loop-${index}.wav`
      await ffmpeg(
        ["-i", source, "-map", "0:a:0", "-ar", `${rate}`, plain],
        work
      )
      source = plain
      inputs.push("-stream_loop", "-1")
    }
    inputs.push("-i", source)
    const steps = [
      format,
      `atrim=end=${(track.durationMs / 1000).toFixed(3)}`,
      `volume=${track.volume.toFixed(3)}`,
    ]
    let chain = `[${next++}:a:0]${steps.join(",")}`
    if (track.gain) {
      const curve = `curve-${index}.wav`
      await writeFile(join(work, curve), curveWav(track))
      inputs.push("-i", curve)
      chain += `[p${index}];[${next++}:a:0]${format}[c${index}];[p${index}][c${index}]amultiply`
    }
    chains.push(`${chain},adelay=${Math.round(track.startMs)}:all=1[t${index}]`)
  }
  const all = heard.map((_, index) => `[t${index}]`).join("")
  await ffmpeg(
    [
      ...inputs,
      "-filter_complex",
      `${chains.join(";")};${all}amix=inputs=${heard.length}:duration=longest:normalize=0,` +
        `apad=whole_dur=${seconds.toFixed(6)},atrim=end=${seconds.toFixed(6)}[out]`,
      "-map",
      "[out]",
      "-c:a",
      "pcm_f32le",
      "mix.wav",
    ],
    work
  )

  // The limiter runs at 4× the rate, so it sees peaks between samples, and
  // `latency` takes back its look-ahead, so nothing moves off its frame.
  const master = (gain: number) =>
    ffmpeg(
      [
        "-i",
        "mix.wav",
        "-af",
        `volume=${gain.toFixed(2)}dB,aresample=${rate * 4},` +
          `alimiter=limit=${ceiling.toFixed(4)}:attack=10:release=200:level=disabled:latency=1,` +
          `aresample=${rate}`,
        "-c:a",
        "pcm_s16le",
        join("..", "sound.wav"),
      ],
      work
    )
  const spoken = heard.some((track) => track.kind === "voice")
  const loudness = spoken ? await measure("mix.wav", work) : null
  if (loudness === null) {
    await master(0)
    return "sound.wav"
  }
  const gain = spokenLoudness - loudness
  await master(gain)
  // A peaky voice loses some of that to the limiter: make it up once.
  const reached = await measure(join("..", "sound.wav"), work)
  if (reached !== null && spokenLoudness - reached > 0.5) {
    await master(gain + (spokenLoudness - reached))
  }
  return "sound.wav"
}
