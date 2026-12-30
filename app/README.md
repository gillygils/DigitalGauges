# Design studio

A web app for creating gauge faces for the 480x480 round screen.

**Use it at <https://gillygils.github.io/DigitalGauges/>** on a phone or PC. Designs stay in that
browser. Every change to `main` in this folder is tested and published there by
[pages.yml](../.github/workflows/pages.yml). It also runs on a PC without internet, as below. [PLAN.md](PLAN.md) has the full plan and the draft face file format.

## Run it

Needs Node 24. In this folder, run `npm install` once, then:

```
npm run dev
```

Open the address it prints. `npm test` runs the tests and `npm run build` makes
the finished files in `dist/`.

## Working now

The first time, a guided setup walks through switching the gauge on, a disclaimer that must be accepted, connecting,
naming the gauge, choosing what it shows, designing and uploading a first face, and setting up its sensor or OBD2. Its pictures are placeholders
until there are 3D files of the real gauge and board. The Gauges tab can show it again.

Two tabs, laid out like the Apple Watch app:

- **Faces:** My Faces, with one tap to show any of them on the gauge, and a gallery of ready-made faces. Tapping one
  opens it in the editor, and it stays in My Faces once it is changed or uploaded. The gauge keeps up to 8 faces,
  so showing one it already has takes a moment
- **Gauges:** every gauge you have, with its last face, and Connect or Settings. The settings have its name, what is on
  it, night colors, demo readings, its sensors, and its program's version and what is new

Each gauge has its own sensors: what is wired to it and what each voltage means, with ready-made sensors, your own
points or formula, a simulated voltage, values from the car's own messages, and which readings come from OBD2.

Connect by Bluetooth, with the code on the gauge's screen, or by USB. The app says when a gauge does not have
its newest sensor setup, and when it is showing made-up readings.

**Your own readings:** give one a name, unit, range, decimals and warnings, then say where each gauge gets it: a 0-5 V sensor
with its voltage points, or bytes in the car's own messages. Up to 8 a gauge. They need gauge program 1.4.0, and the app says so
if a gauge has an older one. Two-wire temperature sensors do not work yet, because their matching resistor is still open.

In the editor:

- One gauge as analog, digital or combo, four readings at once, or Build your own: tap a part to select it, drag
  to move it, drag its dot to resize it
- Six bar looks and seven kinds of lettering. In a warning, a bar can change only past the limit, all at
  once, or with a quick fade
- Range, units, warning limits, colors for day and night, face picture
- Color ranges, such as rich, good and lean AFR, on the bar, needle, number or a strip on the scale.
  The number can also keep one color always
- Simulated values, automatic sweep, lost sensor, and an actual-size view
- Readability warnings, undo and redo, automatic saving in the browser

Faces can be saved to a `.dgproj` file, one or all, and opened on another device.

## Readings on gallery faces

Tapping a gallery face first asks what it shows. Each face in `gallery.ts` and `gallery-more.ts` lists its `places`, with
the reading each one comes with, and `build` lays the face out for any list of readings. `fit.ts` has the sizes, and
`picks.ts` keeps choices between faces and stops a reading from showing twice. The tests try every reading in every place.

## Animated faces

Ready-made animations that follow one reading through stages, such as cold, warming up and too hot. `animation.ts` has
the types and the timing, which match `firmware/gauge/draw.h`. The pictures are drawing code in `gallery-animated.ts`, so
a saved face holds only the animation's name and settings, and there are no picture files. They need gauge firmware
1.5.0, and the app says so before sending. The editor changes the unit, where the stages begin, the warnings and the lettering.

## Needle shapes

A dial's needle can be a picture that turns. The shapes are drawing code in `needles.ts`, and the main part takes the needle
color of the face. They need gauge firmware 1.5.0. The gauge can swap a picture's colors for three ranges, so warnings and
color ranges beyond that are left out, and the editor says so.

People can also use a picture of their own. `ownneedle.ts` clears its background and keeps at most 15 colors, and the result
is saved in the face (`Scene.needlePicture`). It never leaves the user's devices and gauge.

## Your own animations

A GIF, a short video or some pictures play behind the dial and numbers of an ordinary face (`Scene.clips`, up to 3).
`importClip.ts` reads and shrinks them on the device, with its own GIF reader because iPhones cannot hand out frames.
`clips.ts` packs them: at most 63 frames, one list of 16 colors, and slower when they flash more than 3 times a second.
The file has the dial a second time, on top of the animation. When it gets too big, the face behind goes to 16 colors too.
They need gauge firmware 1.5.0.

## Colors and outlines

An animation lists its colors in `tints`, each with a name and a default for day and night. Pictures and parts say which one
they follow, and `tints.ts` works out the shades, so a saved face holds only the colors the user changed. An outline is one
setting for a whole face (`Scene.outline`). Gauges before firmware 1.3.0 show the live number without it.

## Finding readings in the car's messages

`Finder.tsx` guides a search for readings that never reach the OBD2 port. The gauge listens (`@WATCH`) while the user says what
the dash shows at a few moments. `finder.ts` compares that with every place in every message, and shows the best three live.
`cars.ts` has places from published lists, to try first. A fuel recording waits in the browser until after the fill-up. The
gauge never sends to the car meanwhile, and gets its old setup back if nothing is saved. Needs gauge firmware 1.6.0.

## Demo

<https://gillygils.github.io/DigitalGauges/?demo> is the whole app with two pretend gauges, starting as a new user. Nothing in it
is kept, and it never touches real faces or gauges. `src/demo/pretend.ts` answers the app's messages like the firmware
does, so change it when the messages change.

## Not built yet

- Reading live voltages from the gauge
- iOS and Android apps

## Code

| Folder | What it does |
| --- | --- |
| `src/gauge` | The gallery, readings, scene settings, parts, design files, layout, drawing and checks. No interface code |
| `src/sensors` | Sensor setup: ready-made sensors, volts to values, the setup file |
| `src/demo` | The pretend gauges |
| `src/link` | Talking to the gauge over Bluetooth and USB |
| `src/ui` | The editor screens |
| `test` | Tests for `src/gauge` and for saving |

The look follows the RGB controller app: black page, white Instrument Sans, and color
only from the gauge. The other fonts are Barlow Condensed, Oxanium, B612, Chakra Petch,
Orbitron, Racing Sans One and DSEG7. All use the SIL Open Font License.
