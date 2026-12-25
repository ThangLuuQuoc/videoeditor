/** A strip across the layer, drawn moved sideways. Sizes are 0–1 of the layer. */
export type LayerBand = {
  top: number
  height: number
  /** How far it's moved to the right. */
  shift: number
  /** Sideways blur. */
  blur?: number
  /** What leaves one side comes back on the other. */
  wrap?: boolean
}

/** How a transition draws one of its two layers at a moment. */
export type LayerLook = {
  transform?: string
  opacity?: number
  clipPath?: string
  blur?: number
  whipBlur?: number
  /** × the layer's own light (1 = as it is, 0 = black). */
  brightness?: number
  /** Drawn as these strips only; the rest is see-through. */
  bands?: LayerBand[]
  /** Red and blue pulled apart by this much of the width. */
  split?: number
  /** Shown only inside this SVG path (coordinates 0–1 of the layer). */
  clip?: string
}

const hasWhip = (look: LayerLook) => (look.whipBlur ?? 0) > 0.1
const hasSvgFilter = (look: LayerLook) =>
  hasWhip(look) || look.bands !== undefined || look.split !== undefined

/**
 * The look as CSS, the same in the render, the preview and the transition
 * thumbnails. What CSS can't draw is in <LookDefs>, which must be on the
 * page with the same `id`.
 */
export function lookCss(look: LayerLook, id: string) {
  const filters = [
    hasSvgFilter(look) ? `url(#${id})` : "",
    look.blur ? `blur(${look.blur.toFixed(2)}px)` : "",
    look.brightness !== undefined && look.brightness < 1
      ? `brightness(${look.brightness.toFixed(3)})`
      : "",
  ].filter(Boolean)
  return {
    transform: look.transform,
    opacity: look.opacity,
    clipPath: look.clip !== undefined ? `url(#${id}-clip)` : look.clipPath,
    filter: filters.length > 0 ? filters.join(" ") : undefined,
  } satisfies React.CSSProperties
}

/** The SVG filter and clip a look needs (nothing for most looks). */
export function LookDefs({ look, id }: { look: LayerLook; id: string }) {
  if (!hasSvgFilter(look) && look.clip === undefined) return null
  return (
    <svg width="0" height="0" style={{ position: "absolute" }}>
      {look.clip !== undefined && (
        <clipPath id={`${id}-clip`} clipPathUnits="objectBoundingBox">
          <path d={look.clip} />
        </clipPath>
      )}
      {hasWhip(look) ? (
        // A horizontal-only blur: CSS blur() can't blur in one direction.
        <filter id={id}>
          <feGaussianBlur stdDeviation={`${look.whipBlur!.toFixed(2)} 0`} />
        </filter>
      ) : (
        hasSvgFilter(look) && (
          <filter
            id={id}
            x="0"
            y="0"
            width="1"
            height="1"
            primitiveUnits="objectBoundingBox"
            colorInterpolationFilters="sRGB"
          >
            {look.bands && <Bands bands={look.bands} />}
            {look.split !== undefined && (
              <Split
                from={look.bands ? "bands" : "SourceGraphic"}
                by={look.split}
              />
            )}
          </filter>
        )
      )}
    </svg>
  )
}

const n = (value: number) => value.toFixed(4)

function Bands({ bands }: { bands: LayerBand[] }) {
  // Each strip, and the copy that fills the side it left when it wraps.
  const pieces = bands.flatMap((band) =>
    band.wrap && band.shift !== 0
      ? [band, { ...band, shift: band.shift - Math.sign(band.shift) }]
      : [band]
  )
  return (
    <>
      {pieces.map((band, i) => {
        // A hair taller, so no line shows between two strips.
        const area = {
          x: 0,
          y: n(band.top),
          width: 1,
          height: n(band.height + 0.001),
        }
        return [
          <feOffset
            key={`o${i}`}
            in="SourceGraphic"
            dx={n(band.shift)}
            dy={0}
            {...area}
            result={band.blur ? `moved${i}` : `band${i}`}
          />,
          band.blur ? (
            <feGaussianBlur
              key={`b${i}`}
              in={`moved${i}`}
              stdDeviation={`${n(band.blur)} 0`}
              {...area}
              result={`band${i}`}
            />
          ) : null,
        ]
      })}
      <feMerge result="bands">
        {pieces.map((_, i) => (
          <feMergeNode key={i} in={`band${i}`} />
        ))}
      </feMerge>
    </>
  )
}

/** Keeps one colour channel (and the layer's alpha). */
const channel = (row: 0 | 1 | 2) =>
  [0, 1, 2, 3]
    .map((r) =>
      [0, 1, 2, 3, 4].map((c) => +(r === c && (r === row || r === 3)))
    )
    .flat()
    .join(" ")

function Split({ from, by }: { from: string; by: number }) {
  return (
    <>
      <feColorMatrix in={from} values={channel(0)} result="r" />
      <feOffset in="r" dx={n(-by)} dy={0} result="red" />
      <feColorMatrix in={from} values={channel(1)} result="green" />
      <feColorMatrix in={from} values={channel(2)} result="b" />
      <feOffset in="b" dx={n(by)} dy={0} result="blue" />
      <feComposite
        in="red"
        in2="green"
        operator="arithmetic"
        k2={1}
        k3={1}
        result="redGreen"
      />
      <feComposite
        in="redGreen"
        in2="blue"
        operator="arithmetic"
        k2={1}
        k3={1}
      />
    </>
  )
}
