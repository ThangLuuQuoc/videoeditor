import { TimerIcon } from "lucide-react"

import { versionLanguageNames, type ReadingIssue } from "@/shared/motion"
import { Button } from "@/shared/ui/button"

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`

/** Marks a text or graphic, in a list, that goes by too quickly to read. */
export function TooQuickMark() {
  return (
    <span className="shrink-0 text-destructive" title="Too quick to read">
      <TimerIcon aria-hidden className="size-4" />
      <span className="sr-only">Too quick to read</span>
    </span>
  )
}

/**
 * Under "On screen for": the words go by too quickly to read, and the
 * length that gives enough time, one click away (when there is one).
 */
export function ReadingHint({
  issue,
  onKeep,
}: {
  issue: ReadingIssue | undefined
  onKeep: (durationMs: number) => void
}) {
  // Always there, so a screen reader hears the hint when it appears.
  return (
    <div role="status" className="-mt-2 empty:hidden">
      {issue && (
        <div
          data-reading-hint={issue.id}
          className="flex scroll-my-4 flex-col items-start gap-2"
        >
          <p className="text-sm text-destructive">
            {issue.shownMs === 0
              ? "These words never show"
              : `Too quick to read: ${seconds(issue.shownMs)} in view`}
            , and they need about {seconds(issue.needMs)}
            {issue.language && ` in ${versionLanguageNames[issue.language]}`}.
            {issue.keepMs === null &&
              " Start them earlier, clear of slides and the end card, or use fewer words."}
          </p>
          {issue.keepMs !== null && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onKeep(issue.keepMs!)}
            >
              <TimerIcon data-icon="inline-start" />
              Keep on screen for {seconds(issue.keepMs)}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
