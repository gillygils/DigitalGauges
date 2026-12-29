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

- One gauge, as analog, digital or combo, for any of the eight readings
- Four readings at once, starting as speed, RPM, boost and oil pressure. Tap a quarter to edit it.
  Each quarter can be analog, digital or combo
- Six bar looks for digital gauges, including segments and no bar, and seven kinds of
  lettering, chosen for each gauge
- Build your own: tap a part to select it, drag to move it, drag its dot to resize it. It starts
  as a copy of the scene on screen, or from an empty one. Parts are numbers, dials, bars, words,
  warning words and lines, for one to four readings
- Range, units, warning limits, colors for day and night, face picture
- Sensors page: what is wired to the gauge and what each voltage means, with ready-made sensors,
  your own points or formula, a simulated voltage, and which readings come from OBD2.
  It saves the car setup file that the gauge firmware reads
- Gauge page: connect by Bluetooth or USB, send the design and the sensor setup, and choose what the
  gauge shows. Bluetooth asks for the code on the gauge's screen. Not yet tried on a real gauge
- Simulated values, automatic sweep, lost sensor, and an actual-size view
- Readability warnings, undo and redo, automatic saving in the browser
- Several named designs. Save one or all to a `.dgproj` file, and open it on another device

## Not built yet

- The tach and speed scene
- Reading live voltages from the gauge
- iOS and Android apps

## Code

| Folder | What it does |
| --- | --- |
| `src/gauge` | Readings, scene settings, parts, design files, layout, drawing and checks. No interface code |
| `src/sensors` | Sensor setup: ready-made sensors, volts to values, the setup file |
| `src/link` | Talking to the gauge over Bluetooth and USB |
| `src/ui` | The editor screens |
| `test` | Tests for `src/gauge` and for saving |

The look follows the RGB controller app: black page, white Instrument Sans, and color
only from the gauge. The other fonts are Barlow Condensed, Oxanium, B612, Chakra Petch,
Orbitron, Racing Sans One and DSEG7. All use the SIL Open Font License.
