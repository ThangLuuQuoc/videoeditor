import { z } from "zod"

import type { TransitionKind } from "./edit"
import type { GraphicKind } from "./graphics"

/**
 * Background music and sound effects (§7 V3 M9). The app's own loops and
 * effects are files in `public/audio`, synthesised by `scripts/make-sounds.ts`:
 * nobody else holds rights in them, so an ad needs no licence or credit.
 * A clip can use a track its owner uploaded instead.
 */
export const musicTrackIds = ["glow", "drive", "breeze", "focus"] as const
export type MusicTrackId = (typeof musicTrackIds)[number]

export const musicTracks: Record<
  MusicTrackId,
  { label: string; hint: string; durationMs: number }
> = {
  glow: { label: "Glow", hint: "Warm and rising", durationMs: 45_714 },
  drive: { label: "Drive", hint: "Upbeat, for quick cuts", durationMs: 32_000 },
  breeze: { label: "Breeze", hint: "Light and friendly", durationMs: 38_400 },
  focus: { label: "Focus", hint: "Calm, no drums", durationMs: 53_333 },
}

export const musicRules = {
  maxBytes: 20 * 1024 * 1024,
  maxDurationMs: 10 * 60_000,
  minDurationMs: 1000,
  /** Every track, ours or uploaded, is stored at this loudness (LUFS). */
  loudness: -16,
} as const

/** Types a browser gives for the files we take; ffmpeg reads the real one. */
export const musicFileTypes = [
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
  "audio/ogg",
  "audio/flac",
  "audio/x-flac",
] as const

export const musicSourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("library"), track: z.enum(musicTrackIds) }),
  z.object({
    kind: z.literal("upload"),
    /** Its file in storage (signed when played). */
    key: z.string().min(1).max(400),
    name: z.string().min(1).max(120),
    durationMs: z
      .number()
      .int()
      .min(musicRules.minDurationMs)
      .max(musicRules.maxDurationMs),
  }),
])
export type MusicSource = z.output<typeof musicSourceSchema>

export const musicSchema = z.object({
  source: musicSourceSchema,
  /** 0–1. */
  volume: z.number().min(0).max(1).default(0.5),
  /** Turn it down while the narrator speaks. */
  duck: z.boolean().default(true),
})
export type Music = z.output<typeof musicSchema>

export const soundsSchema = z.object({
  /** 0–1. */
  volume: z.number().min(0).max(1).default(0.6),
})
export type Sounds = z.output<typeof soundsSchema>

export const libraryMusic = (track: MusicTrackId): Music =>
  musicSchema.parse({ source: { kind: "library", track } })
export const defaultSounds: Sounds = soundsSchema.parse({})

export const musicFile = (track: MusicTrackId) => `/audio/music/${track}.mp3`

/**
 * The effects: how long each is, and where in it the moment falls that
 * belongs on the picture's (a whoosh is loudest halfway through).
 */
export const soundEffects = {
  whoosh: { durationMs: 600, hitMs: 300 },
  swoosh: { durationMs: 300, hitMs: 150 },
  glitch: { durationMs: 240, hitMs: 120 },
  click: { durationMs: 60, hitMs: 0 },
  key: { durationMs: 90, hitMs: 0 },
  pop: { durationMs: 180, hitMs: 0 },
  chime: { durationMs: 1590, hitMs: 0 },
} as const
export type SoundEffect = keyof typeof soundEffects

export const soundFile = (effect: SoundEffect) => `/audio/effects/${effect}.wav`

/** What a transition sounds like; the soft ones stay silent. */
export const transitionSounds: Partial<Record<TransitionKind, SoundEffect>> = {
  push: "whoosh",
  whip: "swoosh",
  zoom: "whoosh",
  shove: "whoosh",
  speed: "swoosh",
  tiles: "whoosh",
  glitch: "glitch",
}

/** What a graphic sounds like as it appears; the rest are silent. */
export const graphicSounds: Partial<Record<GraphicKind, SoundEffect>> = {
  ripple: "click",
  keys: "key",
  magnifier: "pop",
  callout: "pop",
  stat: "pop",
  "lower-third": "pop",
  list: "pop",
  step: "pop",
  milestone: "chime",
  "end-card": "chime",
}

/** The stored file the music plays, if it was uploaded (to sign a link for). */
export const musicKeys = (music: Music | null) =>
  music?.source.kind === "upload" ? [music.source.key] : []
