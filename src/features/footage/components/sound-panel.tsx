"use client"

import { Trash2Icon, UploadIcon } from "lucide-react"
import { useRef } from "react"

import {
  defaultSounds,
  libraryMusic,
  musicFileTypes,
  musicTrackIds,
  musicTracks,
  type Music,
  type MusicTrackId,
  type Sounds,
} from "@/shared/motion"
import { Button } from "@/shared/ui/button"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/shared/ui/field"
import { Spinner } from "@/shared/ui/spinner"
import { Switch } from "@/shared/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/shared/ui/toggle-group"

import { PanelHeading, SliderField } from "./editor-panels"

const percent = (value: number) => `${Math.round(value * 100)}%`

/**
 * Background music and sound effects (V3 M9): one of the app's own tracks
 * or an uploaded one, and effects that follow transitions and graphics.
 */
export function SoundPanel({
  music,
  sounds,
  hasVoice,
  isUploading,
  onMusic,
  onSounds,
  onUpload,
}: {
  music: Music | null
  sounds: Sounds | null
  /** Whether there's a narrator to turn the music down for. */
  hasVoice: boolean
  isUploading: boolean
  onMusic: (music: Music | null, control: string) => void
  onSounds: (sounds: Sounds | null, control: string) => void
  onUpload: (file: File) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const source = music?.source
  const track = source?.kind === "library" ? source.track : null

  return (
    <div className="flex flex-col gap-6">
      <PanelHeading
        title="Sound"
        description="Music under the whole video, and effects on its transitions and graphics. Press play to hear them."
      />
      <Field>
        <span className="text-sm font-medium" id="music-label">
          Background music
        </span>
        <ToggleGroup
          aria-labelledby="music-label"
          variant="outline"
          className="flex flex-wrap gap-1"
          value={track ? [track] : []}
          onValueChange={(values) => {
            const next = values[0] as MusicTrackId | undefined
            if (!next) return onMusic(null, `track:${Math.random()}`)
            const chosen = libraryMusic(next)
            onMusic(
              music ? { ...music, source: chosen.source } : chosen,
              `track:${Math.random()}`
            )
          }}
        >
          {musicTrackIds.map((id) => (
            <ToggleGroupItem key={id} value={id} className="text-xs">
              {musicTracks[id].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <FieldDescription>
          {source?.kind === "upload"
            ? `Playing your track: ${source.name}`
            : track
              ? `${musicTracks[track].hint}. Free to use anywhere, no credit needed.`
              : "Our own tracks: free to use anywhere, no credit needed."}
        </FieldDescription>
      </Field>
      <Field>
        <input
          ref={fileInput}
          type="file"
          accept={musicFileTypes.join(",")}
          className="sr-only"
          aria-label="Music file"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0]
            // The same file can be chosen again after an error.
            event.target.value = ""
            if (file) onUpload(file)
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={isUploading}
            onClick={() => fileInput.current?.click()}
          >
            {isUploading ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <UploadIcon data-icon="inline-start" />
            )}
            {isUploading ? "Uploading…" : "Upload your own"}
          </Button>
          {music && (
            <Button
              type="button"
              variant="outline"
              disabled={isUploading}
              onClick={() => onMusic(null, `remove:${Math.random()}`)}
            >
              <Trash2Icon data-icon="inline-start" />
              Remove music
            </Button>
          )}
        </div>
        <FieldDescription>
          Up to 20 MB and 10 minutes. Use only music you have the rights to.
        </FieldDescription>
      </Field>
      {music && (
        <>
          <SliderField
            label="Music volume"
            value={music.volume}
            min={0}
            max={1}
            step={0.05}
            format={percent}
            onChange={(volume) => onMusic({ ...music, volume }, "volume")}
          />
          <Field orientation="horizontal">
            <Switch
              id="music-duck"
              checked={music.duck}
              onCheckedChange={(duck) => onMusic({ ...music, duck }, "duck")}
            />
            <FieldContent>
              <FieldLabel htmlFor="music-duck">
                Lower under the voice
              </FieldLabel>
              <FieldDescription>
                {hasVoice
                  ? "The music steps back while the narrator speaks."
                  : "Works once the clip has a voiceover."}
              </FieldDescription>
            </FieldContent>
          </Field>
        </>
      )}
      <Field orientation="horizontal">
        <Switch
          id="sound-effects"
          checked={sounds !== null}
          onCheckedChange={(on) =>
            onSounds(on ? defaultSounds : null, "effects")
          }
        />
        <FieldContent>
          <FieldLabel htmlFor="sound-effects">Sound effects</FieldLabel>
          <FieldDescription>
            Whooshes on transitions, clicks and pops as graphics appear.
          </FieldDescription>
        </FieldContent>
      </Field>
      {sounds && (
        <SliderField
          label="Effects volume"
          value={sounds.volume}
          min={0}
          max={1}
          step={0.05}
          format={percent}
          onChange={(volume) => onSounds({ volume }, "effects-volume")}
        />
      )}
    </div>
  )
}
