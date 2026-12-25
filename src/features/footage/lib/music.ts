import "server-only"

import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { AppError } from "@/shared/lib/errors"
import { MediaToolError, probeAudioMs, runFfmpeg } from "@/shared/media"
import { musicRules, type Music } from "@/shared/motion"
import {
  deleteFile,
  downloadToFile,
  fileSize,
  signedFileUrl,
  uploadFromFile,
} from "@/shared/storage"

import { footageMusicKey } from "./keys"

/**
 * Music a clip's owner uploads (V3 M9). The browser sends the file straight
 * to storage; then `storeMusic` turns it into an MP3 at the loudness of the
 * app's own tracks, so one volume means the same for every track, and drops
 * the original. It lives in the clip's folder and is deleted with it.
 */
type Clip = { workspaceId: string; kitId: string; footageId: string }

/** Where an upload waits until it's checked. */
export const musicUploadKey = (clip: Clip, uploadId: string) =>
  footageMusicKey(
    clip.workspaceId,
    clip.kitId,
    clip.footageId,
    `${uploadId}.upload`
  )

const unreadable = () =>
  new AppError(
    "VALIDATION",
    "We couldn’t read that file as music. Use an MP3, WAV, M4A, OGG or FLAC."
  )

/**
 * Writes `input` as an MP3 at `musicRules.loudness` and returns its length.
 * The level is one gain for the whole track (its own dynamics stay), kept
 * from clipping by a limiter.
 */
export async function levelMusic(input: string, output: string) {
  const lengthMs = await probeAudioMs(input)
  if (!lengthMs) throw unreadable()
  if (lengthMs > musicRules.maxDurationMs) {
    throw new AppError(
      "VALIDATION",
      `That track is longer than ${musicRules.maxDurationMs / 60_000} minutes. Use a shorter one.`
    )
  }
  if (lengthMs < musicRules.minDurationMs) {
    throw new AppError("VALIDATION", "That track is shorter than a second.")
  }
  try {
    const { stderr } = await runFfmpeg(
      [
        ...["-i", input, "-map", "0:a:0", "-af", "loudnorm=print_format=json"],
        ...["-f", "null", "-"],
      ],
      { timeoutMs: 60_000 }
    )
    const loudness = Number(/"input_i"\s*:\s*"([^"]+)"/.exec(stderr)?.[1])
    if (!Number.isFinite(loudness)) {
      throw new AppError("VALIDATION", "That track is silent.")
    }
    const gain = musicRules.loudness - loudness
    await runFfmpeg(
      [
        ...["-i", input, "-map", "0:a:0", "-map_metadata", "-1"],
        "-af",
        `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:level=disabled:latency=1`,
        ...["-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k"],
        output,
      ],
      { timeoutMs: 120_000 }
    )
  } catch (error) {
    if (error instanceof MediaToolError) throw unreadable()
    throw error
  }
  const durationMs = await probeAudioMs(output)
  if (!durationMs) throw unreadable()
  return Math.min(durationMs, musicRules.maxDurationMs)
}

/** Checks and stores a finished upload; returns the clip's new source. */
export async function storeMusic(
  clip: Clip,
  upload: { uploadId: string; name: string }
): Promise<{ source: Music["source"] & { kind: "upload" }; url: string }> {
  const uploaded = musicUploadKey(clip, upload.uploadId)
  const size = await fileSize(uploaded)
  if (!size) {
    throw new AppError(
      "VALIDATION",
      "The upload didn’t finish. Choose the track again."
    )
  }
  const dir = await mkdtemp(join(tmpdir(), "reelpilot-music-"))
  try {
    const input = join(dir, "upload")
    const output = join(dir, "music.mp3")
    await downloadToFile(uploaded, input)
    const durationMs = await levelMusic(input, output)
    const key = footageMusicKey(
      clip.workspaceId,
      clip.kitId,
      clip.footageId,
      `${upload.uploadId}.mp3`
    )
    await uploadFromFile(key, output, "audio/mpeg")
    return {
      source: { kind: "upload", key, name: upload.name, durationMs },
      url: await signedFileUrl(key, 3600),
    }
  } finally {
    await deleteFile(uploaded)
    await rm(dir, { recursive: true, force: true })
  }
}
