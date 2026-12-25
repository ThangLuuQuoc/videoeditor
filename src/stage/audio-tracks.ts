import {
  graphicSounds,
  musicFile,
  musicTracks,
  outputLayout,
  soundEffects,
  soundFile,
  toOutputNearest,
  transitionSounds,
  type Music,
  type SoundEffect,
} from "@/shared/motion"

import {
  projectSlots,
  type ProjectStageClip,
} from "./compositions/ProjectStage"

/** A level at a moment of the video; between two, it moves in a line. */
export type GainPoint = { atMs: number; gain: number }

/** One sound on the video's timeline: a voiced line, music or an effect. */
export type AudioTrack = {
  id: string
  kind: "voice" | "music" | "effect"
  /** A link, or a file of the app's own ("/audio/…", in `public`). */
  src: string
  /** When it starts and how long it plays, in the video's time (ms). */
  startMs: number
  durationMs: number
  /** 0–1. */
  volume: number
  /** Changes in level over the video (× volume), in order of time. */
  gain?: GainPoint[]
  /** The file repeats every this many ms while the track plays. */
  loopMs?: number
}

export const soundMix = {
  /** Music under a voice, × its own level (about −9 dB). */
  duckGain: 0.35,
  /** The music makes way before a line, and comes back after it. */
  duckInMs: 250,
  duckOutMs: 500,
  /** Pauses shorter than this stay ducked: no pumping between sentences. */
  duckHoldMs: 900,
  fadeInMs: 250,
  fadeOutMs: 1500,
  /** Between two clips with different music. */
  changeMs: 500,
  /** The same effect twice within this plays once. */
  repeatMs: 150,
  /** Effects in one video; more is noise. */
  effects: 60,
} as const

/** The level a list of points gives at `atMs` (flat before and after). */
export function gainAt(points: GainPoint[] | undefined, atMs: number) {
  if (!points || points.length === 0) return 1
  const next = points.findIndex((point) => point.atMs > atMs)
  if (next === 0) return points[0]!.gain
  if (next === -1) return points.at(-1)!.gain
  const from = points[next - 1]!
  const to = points[next]!
  const way = (atMs - from.atMs) / (to.atMs - from.atMs)
  return from.gain + (to.gain - from.gain) * way
}

type Slots = ReturnType<typeof projectSlots>["slots"]

function voiceTracks(clips: ProjectStageClip[], slots: Slots): AudioTrack[] {
  return clips.flatMap((clip, index) => {
    const voice = clip.presentation.voice
    const slot = slots[index]
    if (!voice || !slot) return []
    return voice.lines.flatMap((line) => {
      const src = clip.audioUrls?.[line.audioKey]
      const startMs = slot.startMs + line.atMs
      if (!src || startMs >= slot.endMs) return []
      return [
        {
          id: `${clip.id}-${index}-${line.id}`,
          kind: "voice" as const,
          src,
          startMs,
          durationMs: Math.min(line.durationMs, slot.endMs - startMs),
          volume: voice.volume,
        },
      ]
    })
  })
}

/** When someone speaks, with short pauses closed. */
function spoken(voices: AudioTrack[]) {
  const spans: { startMs: number; endMs: number }[] = []
  const audible = voices
    .filter((voice) => voice.volume > 0)
    .sort((a, b) => a.startMs - b.startMs)
  for (const { startMs, durationMs } of audible) {
    const last = spans.at(-1)
    if (last && startMs - last.endMs < soundMix.duckHoldMs) {
      last.endMs = Math.max(last.endMs, startMs + durationMs)
    } else spans.push({ startMs, endMs: startMs + durationMs })
  }
  return spans
}

const sourceId = ({ source }: Music) =>
  source.kind === "library" ? source.track : source.key

/**
 * The music. Clips next to each other with the same track share it: it
 * plays on across the cut instead of starting again.
 */
function musicTracksOf(
  clips: ProjectStageClip[],
  slots: Slots,
  voices: AudioTrack[]
): AudioTrack[] {
  type Run = {
    music: Music
    src: string
    startMs: number
    endMs: number
    clips: { music: Music; startMs: number; endMs: number; inMs: number }[]
  }
  const runs: Run[] = []
  let open: Run | null = null
  for (const [index, clip] of clips.entries()) {
    const { music } = clip.presentation
    const slot = slots[index]
    const src =
      music?.source.kind === "library"
        ? musicFile(music.source.track)
        : music && clip.audioUrls?.[music.source.key]
    if (!music || !src || !slot) {
      open = null
      continue
    }
    const { startMs, endMs, inMs } = slot
    if (open && sourceId(open.music) === sourceId(music)) {
      open.endMs = endMs
      open.clips.push({ music, startMs, endMs, inMs })
    } else {
      const first = { music, startMs, endMs, inMs }
      open = { music, src, startMs, endMs, clips: [first] }
      runs.push(open)
    }
  }

  const videoEndMs = slots.at(-1)?.endMs ?? 0
  const spans = spoken(voices)
  return runs.map((run, index) => {
    const length = run.endMs - run.startMs
    const fadeIn = Math.min(
      run.startMs === 0 ? soundMix.fadeInMs : soundMix.changeMs,
      length / 3
    )
    const fadeOut = Math.min(
      run.endMs >= videoEndMs ? soundMix.fadeOutMs : soundMix.changeMs,
      length / 3
    )
    const edges: GainPoint[] = [
      { atMs: run.startMs, gain: 0 },
      { atMs: run.startMs + fadeIn, gain: 1 },
      { atMs: run.endMs - fadeOut, gain: 1 },
      { atMs: run.endMs, gain: 0 },
    ]
    // Each clip keeps its own volume; the change slides over the join.
    const levels: GainPoint[] = run.clips.flatMap((clip, i) => {
      const slide = Math.max(
        clip.inMs,
        Math.min(200, (clip.endMs - clip.startMs) / 3)
      )
      return [
        {
          atMs: clip.startMs + (i === 0 ? 0 : slide),
          gain: clip.music.volume,
        },
        {
          atMs: run.clips[i + 1]?.startMs ?? clip.endMs,
          gain: clip.music.volume,
        },
      ]
    })
    const ducks: GainPoint[] = spans
      .filter((span) =>
        run.clips.some(
          ({ music, startMs, endMs }) =>
            music.duck && span.startMs < endMs && span.endMs > startMs
        )
      )
      .flatMap(({ startMs, endMs }) => [
        { atMs: startMs - soundMix.duckInMs, gain: 1 },
        { atMs: startMs, gain: soundMix.duckGain },
        { atMs: endMs, gain: soundMix.duckGain },
        { atMs: endMs + soundMix.duckOutMs, gain: 1 },
      ])
    const times = [...edges, ...levels, ...ducks]
      .map((point) => Math.round(point.atMs))
      .filter((atMs) => atMs >= run.startMs && atMs <= run.endMs)
    const gain = [...new Set(times)]
      .sort((a, b) => a - b)
      .map((atMs) => ({
        atMs,
        gain:
          gainAt(edges, atMs) *
          gainAt(levels, atMs) *
          (ducks.length ? gainAt(ducks, atMs) : 1),
      }))
    const { source } = run.music
    return {
      id: `music-${index}-${sourceId(run.music)}`,
      kind: "music" as const,
      src: run.src,
      startMs: run.startMs,
      durationMs: length,
      volume: 1,
      gain,
      loopMs:
        source.kind === "library"
          ? musicTracks[source.track].durationMs
          : source.durationMs,
    }
  })
}

/** An effect for every move the viewer sees: transitions and graphics. */
function effectTracks(clips: ProjectStageClip[], slots: Slots): AudioTrack[] {
  const videoEndMs = slots.at(-1)?.endMs ?? 0
  const heard: { effect: SoundEffect; atMs: number; volume: number }[] = []
  clips.forEach((clip, index) => {
    const slot = slots[index]
    const { sounds, edit, graphics } = clip.presentation
    if (!sounds || sounds.volume === 0 || !slot) return
    const add = (effect: SoundEffect | undefined, atMs: number) => {
      if (!effect || atMs < slot.startMs || atMs >= slot.endMs) return
      heard.push({ effect, atMs, volume: sounds.volume })
    }
    if (slot.inMs > 0) {
      add(transitionSounds[clip.transition.kind], slot.startMs + slot.inMs / 2)
    }
    for (const part of outputLayout(edit, clip.durationMs)) {
      if (part.inMs === 0) continue
      add(
        transitionSounds[part.transition.kind],
        slot.startMs + part.outStartMs + part.inMs / 2
      )
    }
    for (const graphic of graphics) {
      add(
        graphicSounds[graphic.kind],
        slot.startMs + toOutputNearest(edit, clip.durationMs, graphic.atMs)
      )
    }
  })
  const last = new Map<SoundEffect, number>()
  return heard
    .sort((a, b) => a.atMs - b.atMs)
    .filter(({ effect, atMs }) => {
      const since = atMs - (last.get(effect) ?? -Infinity)
      if (since < soundMix.repeatMs) return false
      last.set(effect, atMs)
      return true
    })
    .slice(0, soundMix.effects)
    .map(({ effect, atMs, volume }, index) => {
      const { durationMs, hitMs } = soundEffects[effect]
      const startMs = Math.max(0, Math.round(atMs - hitMs))
      return {
        id: `effect-${index}-${effect}`,
        kind: "effect" as const,
        src: soundFile(effect),
        startMs,
        durationMs: Math.min(durationMs, videoEndMs - startMs),
        volume,
      }
    })
}

/**
 * Everything a video plays, on its timeline: each clip's voiced lines
 * (moved to where the clip plays, cut at its end), the music under them
 * and the sound effects. The editor's StagePlayer plays this list and the
 * export mixes it, so they match. Files without a signed link are skipped.
 */
export function soundtrack(clips: ProjectStageClip[]): AudioTrack[] {
  const { slots } = projectSlots(clips)
  const voices = voiceTracks(clips, slots)
  return [
    ...voices,
    ...musicTracksOf(clips, slots, voices),
    ...effectTracks(clips, slots),
  ]
}
