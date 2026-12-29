# Website

Design concepts for the product website. Nothing here is published.

| Path | What it is |
| --- | --- |
| `concepts/a-black.html` | Follows the app: black page, Instrument Sans, color only from the gauges |
| `concepts/b-color.html` | Large blocks of the gauges' own colors, racing lettering |
| `concepts/c-manual.html` | White, like an instruction manual, with parts pointed out |
| `concepts/faces` | Renders of real faces, made by `tools/render-faces.mjs` with the app's drawing code |
| `concepts/app` | Screenshots of the app's editor |
| `concepts/fonts` | SIL Open Font License, texts included |

Open a concept in a browser to see it. To redo the faces, run `npm run dev -- --port 5199` in `app/`, then
`node website/tools/render-faces.mjs` (needs Playwright).
