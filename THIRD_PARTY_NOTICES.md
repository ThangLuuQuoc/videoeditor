# Third-party notices

Code in this repository that is adapted from other projects.

## cinetic

- **Source:** https://github.com/Leonxlnx/cinetic, commit `3f7836b`
- **Licence:** MIT (checked 2026-12-25)
- **Used for:**
  - transitions (`src/stage/compositions/transitions.ts`): "Cross fall" after `CrossFall`, "Strip shove" after `Shove`, "Speed cut" after `VelocityCut`, "Tile flood" after `TileFlood`, "Glitch" after `GlitchCut`
  - text styles (`src/shared/motion/text.ts`, `src/stage/components/TextLayer.tsx`): "Ink line" after `InkLine`, "Blur sweep" after `BlurSweep`, "Scramble" after `ScrambleType`
  - background patterns (`src/shared/motion/backdrop.ts`): "Grid" after `HairlineGrid`, "Blueprint" after `TechGrid`, "Orbits" after `OrbitLines`

> MIT License
>
> Copyright (c) 2026 Leonxlnx
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Lemo-Opuscar

- **Source:** https://github.com/lemomo-ai/lemo-opuscar, commit `439b98a`
- **Licence:** the code (`core/`) is MIT, as its `LICENSE` says in rule 4 (checked 2026-12-25). Its Markdown files (guides, styles) are CC BY-NC 4.0: nothing is copied from them.
- **Used for:** the recipes of five sound effects (`scripts/sounds/effects.ts`, made into `public/audio/effects`): whoosh, swoosh, click, pop and chime, after `whoosh`, `click`, `pop` and `ding` in `core/audio/sfx.py`; and the reading-time rule (`src/shared/motion/reading.ts`), after `core/render/readcheck.mjs`

> MIT License
>
> Copyright (c) 2026 SecondFirst Pty Ltd, trading as LemoLab
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.
