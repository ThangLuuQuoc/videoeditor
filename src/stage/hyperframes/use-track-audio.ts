"use client"

import { useCallback, useEffect, useRef } from "react"

import { gainAt, type AudioTrack } from "../audio-tracks"

/** How far an element may drift from the clock before it's re-seeked (s). */
const maxDrift = 0.25

/**
 * The preview's sound: one <audio> per track (a voiced line, music, an
 * effect), started, stopped, re-seeked and levelled from the player's clock. Sound plays only forward
 * at 1× (shuttling and frame steps are silent, as in editors). Returns the
 * function the player calls on every frame and on play/pause/seek.
 */
export function useTrackAudio(tracks: AudioTrack[] | undefined) {
  const elements = useRef(new Map<string, HTMLAudioElement>())
  const current = useRef<AudioTrack[]>([])

  useEffect(() => {
    const list = tracks ?? []
    current.current = list
    const map = elements.current
    const wanted = new Map(list.map((track) => [track.id, track]))
    for (const [id, element] of map) {
      const track = wanted.get(id)
      if (!track || element.dataset.src !== track.src) {
        element.pause()
        element.removeAttribute("src")
        map.delete(id)
      }
    }
    for (const track of list) {
      let element = map.get(track.id)
      if (!element) {
        element = new Audio()
        element.preload = "auto"
        element.src = track.src
        element.dataset.src = track.src
        map.set(track.id, element)
      }
      element.loop = track.loopMs !== undefined
    }
  }, [tracks])

  useEffect(() => {
    const map = elements.current
    return () => {
      for (const element of map.values()) element.pause()
    }
  }, [])

  return useCallback((timeMs: number, audible: boolean) => {
    for (const track of current.current) {
      const element = elements.current.get(track.id)
      if (!element) continue
      const sinceMs = timeMs - track.startMs
      const inside = sinceMs >= 0 && sinceMs < track.durationMs
      if (!audible || !inside) {
        if (!element.paused) element.pause()
        continue
      }
      const loop = (track.loopMs ?? Infinity) / 1000
      const into = (sinceMs / 1000) % loop
      element.volume = track.volume * gainAt(track.gain, timeMs)
      const apart = Math.abs(element.currentTime - into)
      if (element.paused) {
        element.currentTime = into
        void element.play().catch(() => {
          // Autoplay rules or a quick pause: the next frame tries again.
        })
      } else if (Math.min(apart, loop - apart) > maxDrift) {
        element.currentTime = into
      }
    }
  }, [])
}
