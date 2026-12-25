import { outputDuration, toOutputNearest } from "./edit"
import { isScreenGraphic, type GraphicItem, type GraphicKind } from "./graphics"
import type { Presentation } from "./schema"
import {
  letters,
  parseSwap,
  plainText,
  scrambleFrames,
  swapHoldFrames,
  swapLeadFrames,
  type TextAnimation,
} from "./text"
import { withVersion, type VersionLanguage } from "./versions"

/**
 * Whether the words on an ad stay up long enough to read. The rule and its
 * reading speeds are after `core/render/readcheck.mjs` in Lemo-Opuscar (MIT,
 * see THIRD_PARTY_NOTICES.md); times here are worked out from the edit
 * instead of measured on the rendered page.
 */
export const readingRules = {
  /** Characters read per second, spaces not counted. */
  charsPerSecond: 15,
  /** Chinese, Japanese and Korean: one character says far more. */
  cjkPerSecond: 4.5,
  /** Noticing the words, and their way in and out. */
  settleMs: 1000,
  /** The last word of a keyword swap: the shortest it may show. */
  lastSwapMs: 700,
  /** Being short by less than this isn't worth a warning. */
  toleranceMs: 100,
  /** The longest a text or graphic can stay (their schemas). */
  longestMs: 15_000,
} as const

const cjk =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
const frameMs = 1000 / 30

/** How long these words must be up to be read once; 0 for no words. */
export function readingMs(...words: string[]) {
  let few = 0
  let many = 0
  for (const letter of letters(words.join(" "))) {
    if (!letter.trim()) continue
    if (cjk.test(letter)) few += 1
    else many += 1
  }
  if (few + many === 0) return 0
  const { charsPerSecond, cjkPerSecond, settleMs } = readingRules
  return Math.round(
    settleMs + 1000 * (many / charsPerSecond + few / cjkPerSecond)
  )
}

/** The same for a text item, whose animation can hold its words back. */
export function textReadingMs(text: string, animation: TextAnimation) {
  const reading = readingMs(plainText(text))
  if (animation === "keyword-swap") {
    const words = parseSwap(text)?.words.length ?? 1
    const lastAt = (swapLeadFrames + swapHoldFrames * (words - 1)) * frameMs
    return words > 1
      ? Math.round(Math.max(reading, lastAt + readingRules.lastSwapMs))
      : reading
  }
  if (animation === "scramble" && reading > 0) {
    // Nothing to read until its letters have locked in.
    const count = plainText(text).replace(/\s/g, "").length
    return Math.round(reading + scrambleFrames(count) * frameMs)
  }
  return reading
}

/** Graphics whose words are only glanced at: chapter names along the bar. */
const glanced: readonly GraphicKind[] = ["progress"]
const graphicReadingMs = (item: GraphicItem) =>
  glanced.includes(item.kind) ? 0 : readingMs(item.text, item.secondary)

export type ReadingIssue = {
  id: string
  type: "text" | "graphic"
  /** How long its words can be read for, and how long they need. */
  shownMs: number
  needMs: number
  /**
   * The length to give it so there's enough time; null when no length
   * does (the ad ends, or a card covers it): it has to start earlier or
   * say less.
   */
  keepMs: number | null
  /** The version whose words need the longest; null = the clip's own. */
  language: VersionLanguage | null
}

type Span = { startMs: number; endMs: number }

/** What's left of `span` outside `covers`, in order. */
function uncovered(span: Span, covers: Span[]) {
  const left: Span[] = []
  let at = span.startMs
  for (const cover of [...covers].sort((a, b) => a.startMs - b.startMs)) {
    if (cover.endMs <= at || cover.startMs >= span.endMs) continue
    if (cover.startMs > at) left.push({ startMs: at, endMs: cover.startMs })
    at = Math.max(at, cover.endMs)
  }
  if (at < span.endMs) left.push({ startMs: at, endMs: span.endMs })
  return left
}

/**
 * The texts and graphics that go by too quickly to read, first on the ad
 * first. Counts the longest stretch each is up without a break: not after
 * the ad's end, nor under a slide or an end card drawn over it. Words
 * the voiceover says at the same time as they show (a recipe read aloud)
 * are heard, so they're left out. A clip in more languages must give each
 * text the time its longest version needs.
 */
export function readingIssues(
  presentation: Presentation,
  durationMs: number
): ReadingIssue[] {
  const { edit } = presentation
  const adEndMs = outputDuration(edit, durationMs)
  const startOf = (item: { atMs: number }) =>
    toOutputNearest(edit, durationMs, item.atMs)
  const cards = presentation.graphics
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.kind === "slide" || item.kind === "end-card")
    .map(({ item, index }) => ({
      id: item.id,
      track: item.track,
      index,
      startMs: startOf(item),
      endMs: startOf(item) + item.durationMs,
    }))

  type Card = (typeof cards)[number]

  // Every item with how long it needs, in the language that needs longest.
  const needs = new Map<
    string,
    { needMs: number; language: VersionLanguage | null }
  >()
  const languages = presentation.versions.map((version) => version.language)
  for (const language of [null, ...languages]) {
    const shown = withVersion(presentation, language)
    const spoken = new Set(shown.voice?.lines.map((line) => line.text.trim()))
    const need = (id: string, needMs: number) => {
      if (needMs > (needs.get(id)?.needMs ?? 0)) {
        needs.set(id, { needMs, language })
      }
    }
    for (const item of shown.texts) {
      if (spoken.has(item.text.trim())) continue
      const animation = item.animation ?? shown.textStyle.animation
      need(item.id, textReadingMs(item.text, animation))
    }
    for (const item of shown.graphics) {
      if (!spoken.has(item.text.trim())) need(item.id, graphicReadingMs(item))
    }
  }

  const items = [
    ...presentation.texts.map((item) => ({
      item,
      type: "text" as const,
      // Text sits over the cards on its own layer.
      isUnder: (card: Card) => card.track > item.track,
    })),
    ...presentation.graphics.map((item, index) => ({
      item,
      type: "graphic" as const,
      // Pinned to the recording: under every card. On the stage: the higher
      // layer is on top, and on the same one what was added last.
      isUnder: (card: Card) =>
        card.id !== item.id &&
        (isScreenGraphic(item.kind) ||
          card.track > item.track ||
          (card.track === item.track && card.index > index)),
    })),
  ]
  return items
    .map((entry) => ({ ...entry, startMs: startOf(entry.item) }))
    .sort((a, b) => a.startMs - b.startMs)
    .flatMap(({ item, type, isUnder, startMs }) => {
      const need = needs.get(item.id)
      if (!need) return []
      const covers = cards.filter(isUnder)
      const endMs = Math.min(adEndMs, startMs + item.durationMs)
      const shownMs = Math.max(
        0,
        ...uncovered({ startMs, endMs }, covers).map(
          (span) => span.endMs - span.startMs
        )
      )
      if (shownMs >= need.needMs - readingRules.toleranceMs) return []
      const room = uncovered({ startMs, endMs: adEndMs }, covers).find(
        (span) => span.endMs - span.startMs >= need.needMs
      )
      // Up to a tenth of a second, as the "On screen for" sliders go.
      const keepMs = room
        ? Math.ceil((room.startMs + need.needMs - startMs) / 100) * 100
        : null
      return [
        {
          id: item.id,
          type,
          shownMs: Math.round(shownMs),
          ...need,
          keepMs:
            keepMs !== null && keepMs <= readingRules.longestMs ? keepMs : null,
        },
      ]
    })
}

/**
 * Keeps what the AI or a template added to `before` up long enough to read,
 * as far as there's room: never into the next text or graphic on the same
 * layer. The owner's own texts and graphics keep their length.
 */
export function giveReadingTime(
  presentation: Presentation,
  durationMs: number,
  before: Presentation
): Presentation {
  const own = new Set(
    [...before.texts, ...before.graphics].map((item) => item.id)
  )
  const keep = new Map(
    readingIssues(presentation, durationMs)
      .filter((issue) => issue.keepMs !== null && !own.has(issue.id))
      .map((issue) => [issue.id, issue.keepMs!])
  )
  if (keep.size === 0) return presentation
  const startOf = (item: { atMs: number }) =>
    toOutputNearest(presentation.edit, durationMs, item.atMs)
  const all = [...presentation.texts, ...presentation.graphics]
  const lengthen = <T extends (typeof all)[number]>(item: T): T => {
    const wanted = keep.get(item.id)
    if (wanted === undefined) return item
    const startMs = startOf(item)
    const next = Math.min(
      ...all
        .filter((other) => other.id !== item.id && other.track === item.track)
        .map(startOf)
        .filter((other) => other >= startMs + item.durationMs)
    )
    const length = Math.round(Math.min(wanted, next - startMs))
    return length > item.durationMs ? { ...item, durationMs: length } : item
  }
  return {
    ...presentation,
    texts: presentation.texts.map(lengthen),
    graphics: presentation.graphics.map(lengthen),
  }
}
