import {
  graphicInfo,
  outputDuration,
  readingMs,
  toSource,
  updateRange,
  type ClipEdit,
  type GraphicItem,
  type Presentation,
  type Shot,
  type TextItem,
} from "@/shared/motion"

import type { Aim } from "./aim"
import type { EditPlan, EditScope } from "./direct-edit"
import {
  boxFor,
  buildTemplate,
  newGraphic,
  newItemId,
} from "./graphic-templates"
import type { MomentInsight } from "./insight"
import { lensLooks } from "./lens-looks"
import { applyLook, looks } from "./looks"

type Motion = { shots: Record<string, Shot | null>; presentation: Presentation }

export type PlanMoment = {
  id: string
  atMs: number
  aim: Aim | null
  insight: MomentInsight | null
}

const textSpots = {
  headline: { x: 0.5, y: 0.14 },
  kicker: { x: 0.5, y: 0.1 },
  label: { x: 0.5, y: 0.86 },
} as const

/**
 * Still parts (the analysis's idle ranges, 150ms in from each end): kept,
 * sped up 4×, or cut. Shared by the AI's plan and templates.
 */
export function applyStillParts(
  edit: ClipEdit,
  durationMs: number,
  idle: { startMs: number; endMs: number }[],
  mode: "keep" | "speed" | "cut"
): ClipEdit {
  if (mode === "keep") return edit
  let next = edit
  for (const range of idle) {
    next = updateRange(
      next,
      durationMs,
      range.startMs + 150,
      range.endMs - 150,
      mode === "speed" ? { speed: 4 } : { removed: true }
    )
  }
  return next
}

/**
 * Turns the AI's plan into an edit with the deterministic engines (camera
 * rules, cuts, text, graphics, lens), changing only what `scope` allows.
 * Text and graphics in scope are replaced (undo brings the old ones back).
 */
export function applyPlan(
  plan: EditPlan,
  input: {
    moments: PlanMoment[]
    current: Motion
    durationMs: number
    idle: { startMs: number; endMs: number }[]
    scope: EditScope
  }
): Motion {
  const { moments, durationMs, scope } = input
  let { shots, presentation } = input.current

  if (scope.camera && looks.some((look) => look.id === plan.look)) {
    const looked = applyLook(
      plan.look,
      moments,
      { shots, presentation },
      { take: plan.take }
    )
    shots = looked.shots
    presentation = looked.presentation
  }

  if (scope.cuts && plan.stillParts !== "keep") {
    presentation = {
      ...presentation,
      edit: applyStillParts(
        presentation.edit,
        durationMs,
        input.idle,
        plan.stillParts
      ),
    }
  }

  const byId = new Map(moments.map((m) => [m.id, m]))
  const ordered = [...moments].sort((a, b) => a.atMs - b.atMs)
  const nextAfter = (atMs: number) =>
    ordered.find((m) => m.atMs > atMs + 50)?.atMs

  if (scope.text) {
    const texts: TextItem[] = plan.texts.flatMap((t) => {
      const moment = byId.get(t.markerId)
      if (!moment) return []
      // Stays until just before the next moment (1.2–3s).
      const next = nextAfter(moment.atMs)
      const durationMs = Math.round(
        Math.min(
          3000,
          Math.max(1200, (next ?? moment.atMs + 3000) - moment.atMs - 200)
        )
      )
      return [
        {
          id: newItemId("t"),
          atMs: moment.atMs,
          durationMs,
          text: t.text,
          role: t.role,
          animation: null,
          ...textSpots[t.role],
          align: "center" as const,
          // Text sits over the graphics; the end card over everything.
          track: 1,
          size: 1,
          color: null,
          highlightColor: null,
          background: null,
          emphasis: t.text.toLowerCase().includes(t.emphasis.toLowerCase())
            ? t.emphasis
            : "",
        },
      ]
    })
    presentation = {
      ...presentation,
      textStyle: { animation: plan.textStyle },
      texts,
    }
  }

  if (scope.graphics) {
    const graphics: GraphicItem[] = plan.graphics.flatMap((g) => {
      const moment = byId.get(g.markerId)
      if (!moment) return []
      return buildTemplate(g.template, {
        atMs: moment.atMs,
        box: boxFor(moment.aim, moment.insight),
        insight: moment.insight,
        label: g.label,
      })
    })
    if (plan.endCard) {
      // The last 3 seconds of the ad (longer for more words), placed in
      // footage time.
      const adEnd = outputDuration(presentation.edit, durationMs)
      const endCardMs = Math.max(
        graphicInfo["end-card"].durationMs,
        readingMs(plan.endCard.headline, plan.endCard.cta)
      )
      const atMs = Math.round(
        toSource(presentation.edit, durationMs, Math.max(0, adEnd - endCardMs))
      )
      graphics.push(
        newGraphic("end-card", {
          atMs,
          durationMs: endCardMs,
          text: plan.endCard.headline,
          secondary: plan.endCard.cta,
          track: 2,
        })
      )
    }
    presentation = { ...presentation, graphics }
  }

  if (scope.lens) {
    const lens = lensLooks.find((look) => look.id === plan.lens)
    if (lens) presentation = { ...presentation, lens: lens.lens }
  }

  return { shots, presentation }
}

/** "Product launch look, take 2 · still parts sped up · 3 headlines…" */
export function planSummary(plan: EditPlan, scope: EditScope) {
  const parts: string[] = []
  if (scope.camera) {
    const look = looks.find((l) => l.id === plan.look)
    if (look)
      parts.push(
        `${look.title} look${plan.take ? `, take ${plan.take + 1}` : ""}`
      )
  }
  if (scope.cuts && plan.stillParts !== "keep") {
    parts.push(
      plan.stillParts === "speed" ? "still parts sped up" : "still parts cut"
    )
  }
  if (scope.text && plan.texts.length) {
    parts.push(
      `${plan.texts.length} ${plan.texts.length === 1 ? "line" : "lines"} of text`
    )
  }
  if (scope.graphics && plan.graphics.length) {
    parts.push(
      `${plan.graphics.length} ${plan.graphics.length === 1 ? "graphic" : "graphics"}`
    )
  }
  if (scope.graphics && plan.endCard) parts.push("an end card")
  if (scope.lens) {
    const lens = lensLooks.find((l) => l.id === plan.lens)
    if (lens) parts.push(`${lens.title.toLowerCase()} lens`)
  }
  return parts.join(" · ")
}
