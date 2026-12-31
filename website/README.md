# Website

The product website, and the design concepts it came from.

## Logo

`logo` has the draft Gilwerks logo as shapes, and `make.py`, which draws it and puts it in the pages of `home`.

## Server

`server` sends the pages of `home` as gilwerks.com and keeps the waitlist. `server/SETUP.md` has the steps. Test it with `node --test server/server.test.mjs`.

## Home page

`home` is the chosen look with live gauges that move as the page scrolls. See its README.

## Product in 3D

`product-3d` is a page that scrolls through a circuit board, takes it apart and shows how the parts talk to each other.
It uses the RGB controller for now. The gauge gets its own words and parts file, like `board-rgb.js`, once its board is designed.

The board's 3D file is not in this public repo. To build the page:

```
cd website/product-3d
npm install
python tools/convert.py board.step board.bin
npm run build
```

That makes `dist/index.html`, one file that works anywhere, with the 3D shape inside it.

## Home page concepts

| Path | What it is |
| --- | --- |
| `concepts/a-black.html` | Follows the app: black page, Instrument Sans, color only from the gauges |
| `concepts/b-color.html` | Large blocks of the gauges' own colors, racing lettering |
| `concepts/c-manual.html` | White, like an instruction manual, with parts pointed out |
| `concepts/faces` | Renders of real faces, made by `tools/render-faces.mjs` with the app's drawing code |
| `concepts/app` | Screenshots of the app's editor |
| `concepts/fonts` | SIL Open Font License, texts included |

`concepts/index.html` switches between the three. It needs a web server, such as `python3 -m http.server` in that folder. Each concept also opens on its own. To redo the faces, run `npm run dev -- --port 5199` in `app/`, then
`node website/tools/render-faces.mjs` (needs Playwright).
