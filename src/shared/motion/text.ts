import { z } from "zod"

/**
 * Text on the ad (§7.4b E). Each text item appears at a time in the
 * footage (so cuts and speed changes keep it with its moment) and stays
 * for a length of ad time. Every item animates in with the video's text
 * style unless it picks its own: one style per video reads as designed.
 */
export const textAnimations = [
  "word-rise",
  "mask-reveal",
  "blur-resolve",
  "marker-sweep",
  "keyword-swap",
  "typewriter",
  "number-ticker",
  "tracking-in",
  "ink-line",
  "blur-sweep",
  "scramble",
] as const
export type TextAnimation = (typeof textAnimations)[number]

export const textAnimationLabels: Record<
  TextAnimation,
  { label: string; hint: string }
> = {
  "word-rise": { label: "Word rise", hint: "Words rise in one after another." },
  "mask-reveal": {
    label: "Mask reveal",
    hint: "Words slide up from behind a line.",
  },
  "blur-resolve": {
    label: "Blur resolve",
    hint: "Comes into focus. Calm and premium.",
  },
  "marker-sweep": {
    label: "Marker sweep",
    hint: "A highlighter sweeps under the key words.",
  },
  "keyword-swap": {
    label: "Keyword swap",
    hint: "Rolls through words: Ship {faster|safer|together}.",
  },
  typewriter: { label: "Typewriter", hint: "Types itself, with a cursor." },
  "number-ticker": {
    label: "Number ticker",
    hint: "Numbers count up to their value.",
  },
  "tracking-in": {
    label: "Tracking in",
    hint: "Letters draw together. Bold titles.",
  },
  "ink-line": {
    label: "Ink line",
    hint: "Words land one by one and ink in as the line re-centers.",
  },
  "blur-sweep": {
    label: "Blur sweep",
    hint: "Letters come into focus from left to right. Calm, for a quote.",
  },
  scramble: {
    label: "Scramble",
    hint: "Random characters lock into the words. Techy, for short labels.",
  },
}

export const textRoles = ["headline", "kicker", "label", "caption"] as const
export type TextRole = (typeof textRoles)[number]

export const textRoleLabels: Record<TextRole, string> = {
  headline: "Headline",
  kicker: "Kicker",
  label: "Label",
  caption: "Caption",
}

export const textLimits = { items: 30, text: 140, emphasis: 60 } as const

/** A #rrggbb colour (stored lower-case). */
export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i)
  .transform((value) => value.toLowerCase())

/** Text size, as a multiple of each kind's designed size. */
export const textSizeRange = { min: 0.5, max: 2.5 } as const

const unit = z.number().min(0).max(1)

export const textItemSchema = z.object({
  id: z.string().min(1).max(40),
  /** When it appears, in footage time. */
  atMs: z.number().int().min(0),
  /** How long it stays, in ad time. */
  durationMs: z.number().int().min(600).max(15_000),
  text: z.string().trim().min(1).max(textLimits.text),
  role: z.enum(textRoles),
  /** Its own animation; null = the video's text style. */
  animation: z.enum(textAnimations).nullable().default(null),
  /** Anchor point on the stage (0–1), and how lines align to it. */
  x: unit,
  y: unit,
  align: z.enum(["left", "center", "right"]),
  /** Words to highlight (in the text), e.g. the benefit. */
  emphasis: z.string().max(textLimits.emphasis).default(""),
  /** Layer: higher tracks draw over lower ones (0 sits on the video). */
  track: z.number().int().min(0).max(9).default(0),
  /** Size, × the role's own (1 = as designed). */
  size: z.number().min(textSizeRange.min).max(textSizeRange.max).default(1),
  /** Its colour and its highlighted words' colour; null = automatic. */
  color: hexColorSchema.nullable().default(null),
  highlightColor: hexColorSchema.nullable().default(null),
  /** A box behind the text (labels and captions: their own); null = none. */
  background: hexColorSchema.nullable().default(null),
})
export type TextItem = z.output<typeof textItemSchema>

export const textStyleSchema = z.object({
  animation: z.enum(textAnimations).default("word-rise"),
})

// ── Pure helpers used by the stage ─────────────────────────────────────────

/**
 * "Ship {faster|safer|together}" → prefix "Ship ", words and the rest.
 * Null when there's no {a|b} group (or only one word in it).
 */
export function parseSwap(text: string) {
  const match = /^(.*?)\{([^{}]+)\}(.*)$/.exec(text)
  if (!match) return null
  const words = match[2]!
    .split("|")
    .map((word) => word.trim())
    .filter(Boolean)
  if (words.length < 2) return null
  return { before: match[1]!, words, after: match[3]! }
}

/** A keyword swap's frames: its way in, then how long each word holds. */
export const swapLeadFrames = 12
export const swapHoldFrames = 36

/** Plain text, with any {a|b} group shown as its first word. */
export function plainText(text: string) {
  const swap = parseSwap(text)
  return swap ? `${swap.before}${swap.words[0]}${swap.after}` : text
}

/**
 * The text with numbers counted `t` (0–1) of the way to their value,
 * keeping their format: "$4,200" → "$2,100" halfway; "98.5%" keeps one
 * decimal. Null when the text has no numbers.
 */
export function countNumbers(text: string, t: number) {
  let found = false
  const counted = text.replace(/\d[\d,]*(?:\.\d+)?/g, (raw) => {
    found = true
    const value = Number(raw.replace(/,/g, ""))
    const decimals = raw.includes(".") ? (raw.split(".")[1]?.length ?? 0) : 0
    const now = value * Math.min(1, Math.max(0, t))
    const fixed = now.toFixed(decimals)
    if (!raw.includes(",")) return fixed
    const [whole, fraction] = fixed.split(".")
    const grouped = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
    return fraction ? `${grouped}.${fraction}` : grouped
  })
  return found ? counted : null
}

// Ink line, after InkLine in cinetic (MIT, see THIRD_PARTY_NOTICES.md): the
// line as set in its final place, each word drawn where the line would be
// with only the words said so far.

/** Frames from a word landing to its full ink, and until the line rests. */
export const inkSettleFrames = 4
export const inkRestFrames = 10

/**
 * Frames between words: a spoken pace, quicker when a long text would
 * take over 1.5 s to say.
 */
export const inkGap = (words: number) =>
  Math.min(6, 45 / Math.max(1, words - 1))

/** What's left of a glide `frames` after it starts from rest (1 → 0). */
const glideLeft = (frames: number) => {
  if (frames <= 0) return 1
  const x = frames / 2
  return (1 + x) * Math.exp(-x)
}

/**
 * How far each word sits from its final place at `frame`, in the units of
 * `words` (their final left edges and widths, and which line they're on).
 * Every word lands close to the word before it, its space opening by a
 * glide from rest. With `recenter` the line also stays centred on the
 * words said so far: a new word lands past the line's end and the line
 * glides back around it. Without, words land in their final place.
 */
export function inkLineShifts(
  words: { line: number; left: number; width: number }[],
  frame: number,
  recenter: boolean
) {
  const gap = inkGap(words.length)
  const left = words.map((_, i) => glideLeft(frame - i * gap))
  const space = (i: number) => {
    const before = words[i - 1]
    return before && before.line === words[i]!.line
      ? words[i]!.left - before.left - before.width
      : 0
  }
  return words.map((word, i) => {
    let shift = 0
    words.forEach((other, k) => {
      if (other.line !== word.line || words[k - 1]?.line !== other.line) return
      // Room still to be made for a word after the line's first…
      if (recenter) shift += 0.5 * (space(k) + other.width) * left[k]!
      // …and the part of its space still to open.
      if (k <= i) shift -= 0.6 * space(k) * left[k]!
    })
    return shift
  })
}

// Blur sweep and scramble, after BlurSweep and ScrambleType in cinetic (MIT,
// see THIRD_PARTY_NOTICES.md). Both take 1.5 s at most, however long the text.

/** The letters a reader sees: an accent or an emoji stays in one piece. */
export const letters = (text: string) =>
  Array.from(
    new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
    ({ segment }) => segment
  )

/** Letters in the soft front of a blur sweep. */
const sweepFront = 7
const sweepSpeed = (count: number) => Math.max(0.8, (count + sweepFront) / 45)
/** Frames a sweep takes over `count` letters. */
export const sweepFrames = (count: number) =>
  Math.ceil((count + sweepFront) / sweepSpeed(count))
/** How sharp letter `index` of `count` is at `frame` (0–1). */
export function sweepFocus(index: number, count: number, frame: number) {
  const t = (frame * sweepSpeed(count) - index) / sweepFront
  return t <= 0 ? 0 : t >= 1 ? 1 : 1 - 2 ** (-10 * t)
}

/** Characters about as wide as the letter they stand in for. */
const scrambleGlyphs = {
  narrow: "ijlrt1!/[](){}",
  wide: "mwMW@%&",
  capital: "ABCDEGHKNPQRSUVXYZ023456789#$&",
  other: "abcdeghknopqsuvxyz023456789$?*+=<>",
}
const glyphsFor = (letter: string) => {
  // Without its accents: "ị" is as narrow as "i".
  const base = letter.normalize("NFD")[0] ?? letter
  if (/[ijlrtfI1.,:;!'’|()[\]-]/.test(base)) return scrambleGlyphs.narrow
  if (/[mwMW@%]/.test(base)) return scrambleGlyphs.wide
  return /[A-Z]/.test(base) ? scrambleGlyphs.capital : scrambleGlyphs.other
}
/** Frames a wrong character holds, and before the first letters lock. */
const scrambleHold = 3
const scrambleLockAfter = 8
const scrambleGap = (count: number) => Math.min(3, 37 / Math.max(1, count - 1))
/** Frames until every one of `count` letters is right. */
export const scrambleFrames = (count: number) =>
  Math.ceil(scrambleLockAfter + scrambleGap(count) * Math.max(0, count - 1))

/** 0–1, the same every time for the same numbers. */
const noise = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/**
 * What stands in for each of `chars` at `frame`: a wrong character, or null
 * once it's right (spaces always are). Letters lock in a scattered order
 * that's the same on every frame; `lit` marks the odd one to pick out.
 */
export function scrambleAt(chars: string[], frame: number) {
  // Two texts on screen together don't run through the same characters.
  const seed = chars.reduce(
    (sum, char) => (sum * 31 + char.codePointAt(0)!) % 997,
    7
  )
  const order = chars
    .map((char, i) => ({ i, blank: /^\s*$/.test(char), rank: noise(i, seed) }))
    .filter(({ blank }) => !blank)
    .sort((a, b) => a.rank - b.rank)
  const gap = scrambleGap(order.length)
  const step = Math.floor(Math.max(0, frame) / scrambleHold)
  const wrong = chars.map((): { glyph: string; lit: boolean } | null => null)
  order.forEach(({ i }, rank) => {
    if (frame >= scrambleLockAfter + rank * gap) return
    const glyphs = glyphsFor(chars[i]!)
    const pick = Math.floor(noise(i * 13 + step, seed + 1) * glyphs.length)
    wrong[i] = {
      glyph: glyphs[pick]!,
      lit: noise(i + step * 3, seed + 2) > 0.8,
    }
  })
  return wrong
}

/** 0 (black) … 1 (white), WCAG relative luminance of a #rrggbb colour. */
export function luminance(hex: string) {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

/** Near-white text on dark colours, near-black on light ones. */
export function readableOn(hex: string) {
  return luminance(hex) > 0.4 ? "#15171c" : "#ffffff"
}
