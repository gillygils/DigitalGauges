# Design studio plan

Status: step 1 of the build order, the four-reading scene and Build your own are done (see [README.md](README.md)). The file format below is a **draft** until
the firmware side has agreed to it.

## Recommendation in short

- A web app on your PC first, in Chrome or Edge, working offline. The same code
  becomes the iOS and Android apps later.
- You start from a ready-made scene and customize it, or build one from scratch.
- You preview it with simulated values, and click **Send to gauge**.
  That uses USB on the PC now, and Wi-Fi from phones later.
- The app turns everything that never moves into one background picture. The
  gauge draws only what changes: needles, bars, numbers and warnings.

## Choices

| # | Choice | Status |
| --- | --- | --- |
| 1 | App type | **Decided:** web app now, iOS and Android later |
| 2 | Styles | **Decided:** analog, digital or a combo, chosen per gauge |
| 3 | Readings per scene | **Decided:** one dedicated gauge up to about four readings |
| 4 | Drawing library on the gauge | **Decided:** LVGL. Version and settings are for the firmware chat |
| 5 | Transfer | **Decided:** Bluetooth from phones, USB from a PC |

## Scenes

A scene is everything on the screen at once. There are three ways to make one,
all using the same editor and the same file, so the gauge treats them alike.

1. **Pick** a ready-made scene and send it as it is.
2. **Customize** it: swap readings, choose analog, digital or combo, and change
   colors, ranges, warning limits, units and the dial face, including your own
   image. The layout stays put, so it is hard to make something unreadable.
3. **Build your own:** unlock the layout and place every part freely, or start
   from an empty screen. Any scene can be unlocked.

First ready-made scenes:

| Scene | Readings |
| --- | --- |
| Single gauge | One reading, starting as boost. Analog, digital and combo versions |
| Four-up | Speed, RPM, boost, oil pressure |
| Tach and speed | RPM as a dial or arc, speed as a large number |

Four readings share a circle about 53 mm across, so the four-up scene uses
large numbers near the center by default, with a bar on each quarter of the rim. Each
quarter can also be a small analog or combo dial, about 21 mm across.
Check all of these on the real screen.

## What version 1 does

**Scenes.** The ready-made scenes above, in Customize and Build your own modes.

**Canvas.** 480x480 with everything outside the circle masked. Drag, resize,
snap to center, set exact numbers, undo and redo. An actual-size view (the
visible circle is about 53 mm across) shows whether text is really readable.

**Things you can place**

| Item | Drawn by | Notes |
| --- | --- | --- |
| Background | App, into the picture | Solid color, gradient or imported image |
| Dial | App, into the picture | Range, start angle, sweep, ticks, labels |
| Zone | App, into the picture | Colored band on a dial, such as red above 22 psi |
| Text | App, into the picture | Names and units, such as BOOST and PSI |
| Needle | Gauge, live | Length, tail, width, color, center cap |
| Arc bar | Gauge, live | Fills along the dial instead of a needle |
| Number | Gauge, live | Font, size, decimals, alignment |
| Alert | Gauge, live | Symbol or word that appears when a limit is passed |

**Data.** Needles, bars, numbers and alerts each bind to one source, with a
display unit. Zones can also recolor the needle, bar or number.

**Preview.** A slider per source, an automatic sweep, and a "no data" switch.
Colors are reduced to the screen's 16-bit range, so gradient banding shows up
here first. The preview shows appearance, not the gauge's real drawing speed,
which has not been measured.

**Day and night.** Each face can have a second set of colors. How the gauge
decides it is night is a firmware and wiring decision.

**Readability checks.** Warnings, not blocks, for:

- live digits under 40 px high (about 4.4 mm), a starting value to correct on the real screen
- low contrast between live items and what is behind them
- a warning shown by color alone
- anything outside the visible circle

**Saving.** Two files: an editable project (`.dgproj`, done) and the finished face for
the gauge (`.dgf`). A `.dgproj` file is JSON with one or more named designs, pictures included.

**Left out of version 1:** image needles, animations, peak hold, live car data in
the app, accounts, cloud storage and a face-sharing library.

## Sensor setup

The screen is built, with a simulated voltage and without the live voltages of step 3.
It uses the firmware's "Car setup" format (firmware README), so both do the same sum.

CAN and OBD2 values arrive as numbers with known meanings.
An added sensor only sends a voltage, so the gauge must be told what it means.

Setup belongs to the car, not to a face: it is a separate file on the gauge, so
changing the design never changes a calibration.

For each input (the board spec has four 0-5 V inputs), the app asks:

1. **What it measures**, such as boost or oil pressure.
2. **How volts become a value**, one of:
   - Pick a known sensor from a list, filled in from its datasheet.
   - Enter two points, such as 0.5 V = 0 psi and 4.5 V = 100 psi.
   - Enter a table, for sensors that are not a straight line.
3. **Learn from the real sensor:** the app shows the live voltage. Apply a known
   pressure, type what a trusted gauge reads, and save the point. Two or more
   points make the curve.
4. **Zero:** with the engine off and pressure released, save the resting value.
   This corrects a small offset only. A large one means the wrong sensor or wiring.
5. **Healthy voltage range:** outside it, the gauge shows no data, never a number.
6. **Smoothing:** how much to steady the reading. Warnings must not wait for it.

**First sensor ordered:** a generic 3-wire electronic boost and vacuum sensor
(AliExpress item 3256807564547543), due around January 2027. The listing gives no
supply voltage, output voltage, pressure range or pinout. The photos show red, black
and green wires, a 3-pin plug and a small hose barb. It must be measured and then
learned with step 3. Do not assume 5 V, 0-5 V output or wire colors until then.

Things to get right:

- **Boost** sensors may read absolute pressure, which is about 14.7 psi at sea
  level with the engine off. The setup must ask, then subtract outside air pressure.
- **5 V supply:** many sensors scale with their supply. The board measures it, so
  the firmware can correct for it.
- **AFR** comes from a wideband controller, and its manual gives the volts-to-AFR
  points. They cannot be learned from a pressure gauge.
- **Two-wire resistance senders** do not fit the current input circuit (board spec).
- **Testing:** the app previews a setup with a simulated voltage before any
  hardware exists. Learning needs a live link to the gauge.

## App type

Decided: a web app for now, which must be able to ship on iOS and Android once
the design is settled.

Build: TypeScript, React and Vite on the installed Node 24, later wrapped for
phones with Capacitor, which runs a web app inside a normal store app. The
preview starts with our own drawing code. Once the firmware picks an LVGL version,
try running that same version in the browser (LVGL can be compiled to
WebAssembly), so the preview and the gauge share one renderer.

What this means from day one:

- **Touch:** every action works with a finger. Nothing depends on hover, right
  click or a keyboard, though shortcuts can exist on the PC.
- **Small screens:** the canvas stays visible, and settings move to a panel below it.
- **Separate device code:** sending and file saving sit behind small interfaces,
  so phones swap in their own versions without changing the editor.
- **Offline:** no server is needed, because the car may have no signal.

What the phone apps will need later:

- A Mac or a cloud build service for the iOS build, since Xcode does not run on Windows.
- Apple and Google developer accounts to publish, which cost money.
- Testing on a real iPhone and a real Android phone.

## LVGL and smoothness

LVGL suits this: it has round scales, needles, arcs and text, and redraws only
the areas that changed. In LVGL 9 the old meter widget is gone and
`lv_scale` replaces it, so meter examples for version 8 will not compile there.

LVGL does not guarantee 60 fps by itself. The limits are:

- **The screen:** the display test's 16 MHz clock gives 52.7 refreshes a second.
  At the datasheet's typical 18 MHz it is 59.3. Anything drawn faster is never seen.
- **Memory:** the screen refresh and the drawing share PSRAM. Espressif's own
  LVGL 9 benchmark on an ESP32-S3 with a larger 800x480 screen averaged only 9 to
  11 fps. That test is much heavier than a gauge, but it shows that full-screen
  redraws are too slow and the layout matters.
- **The data:** a smooth needle is not a fast reading. OBD2 answers requests one
  at a time, so values may arrive far less often than the screen refreshes.

So the target is **one new frame per screen refresh, about 53 to 59 fps, measured
on the hardware**. To help reach it:

- Dials, ticks and labels stay in the background picture. An LVGL scale would
  redraw its ticks whenever the needle passes over them.
- Only changed areas are redrawn. The app warns when a scene has a lot moving at
  once, with limits set from real measurements.
- Needles glide briefly between readings, but warnings act on the newest reading
  immediately. Old data shows as missing, never as a frozen value.

## Getting a design onto the gauge

| Method | Good | Bad |
| --- | --- | --- |
| **USB cable** (PC, first) | No passwords or network, same cable as uploading firmware | Not practical from an iPhone |
| **Wi-Fi** (phones, later) | Works from iOS and Android, no cable in the car | Setup, security and extra firmware |
| Bluetooth LE | Easy pairing, works from iOS and Android | Slow for a file near 1 MB. The ESP32-S3 has no classic Bluetooth |
| Built into firmware | Simplest firmware | Every change means recompiling and uploading |
| SD card | | Not practical: only GPIO 45 is spare |

The likely phone setup is that the gauge makes its own Wi-Fi network and the phone
joins it to send a face. The network needs a password and should be on only while
sending, so nobody nearby can change the gauge.

The steps are the same over USB and Wi-Fi, so the firmware needs one receiver
with two ways in:

1. The app connects and asks the gauge for its screen size, format version,
   supported sources and free space.
2. It sends the face in checked blocks.
3. The gauge stores it beside the current face, verifies the checksum, then
   switches. A failed or interrupted transfer leaves the old face working.

A face with day and night backgrounds is about 0.93 MB uncompressed. At the
serial monitor's 115200 baud that takes at least 80 seconds, and at 921600 at
least 10. The board's native USB port should be faster, but is untested here.
Compression can be added later if this is annoying.

The firmware has no receiver yet. Until it does, the app saves the `.dgf` file only.

### Bluetooth, as the app has built it

The web page cannot reach a gauge over Wi-Fi: browsers block an `https` page from talking to a plain
`http` device. Bluetooth works from the page, in Bluefy on an iPhone and Chrome elsewhere. The app side is
done and tested against the firmware's own link code. The firmware side is built, not yet tried on hardware
(firmware README, "Wireless"):

- **Service:** Nordic UART, `6e400001-b5a3-f393-e0a9-e50e24dcca9e`, and its id in the advertisement, because the
  app looks for it. The app writes to `6e400002-...` (allow write and write without response) and gets
  notifications from `6e400003-...`.
- **Bytes:** the same messages as USB, as a plain stream with no extra framing. Writes are up to 180 bytes, so
  the connection must allow packets of at least 183. Answers may be cut anywhere.
- **Pace:** every 12th write and the last of a block ask for confirmation. After a `@RETRY` all of them do.
- **Packed faces:** if `@GAUGE` has `"deflate": true`, the app sends `@SENDZ <packed bytes> <crc32 of packed, hex>
  <unpacked bytes>` instead of `@SEND`. The data is raw deflate, with the same blocks and answers. A face of
  about 940 kB packs to 16 to 34 kB.
- **Safety:** each new Bluetooth connection is locked until the user types the 6-digit code on the gauge's
  screen. `@HELLO` answers `@LOCKED`, and the app sends `@CODE <digits>`. The radio link itself is not encrypted.

### Names, in firmware 1.2.0

`@GAUGE` has `id`, which never changes for a board, and `name`. `@NAME <1 to 24 bytes>` renames it and answers
`@DONE`, and the Bluetooth list then shows the new name. With older firmware, the app keeps the name itself and
tells gauges apart by their default Bluetooth name, `Gauge-XXXX`.

### Disclaimer

The wording in `src/ui/Terms.tsx` is a draft. **A lawyer should review it before gauges are sold.** Raise `VERSION` there
when it changes, so that everyone is asked again.

## Face file, draft 1

One `.dgf` file: a 32-byte header, a JSON layout, then raw picture data. It does
not depend on LVGL or any other graphics library. All numbers in the header are
little-endian.

| Byte | Type | Meaning |
| --- | --- | --- |
| 0 | 4 chars | `DGF1` |
| 4 | u16 | Format version, 1 |
| 6 | u16 | Header size, 32 |
| 8 | u32 | Total file size |
| 12 | u32 | CRC-32 (the zip/PNG kind) of everything after the header |
| 16 | u32 | Layout offset |
| 20 | u32 | Layout length |
| 24 | u32 | Asset block offset, a multiple of 4 |
| 28 | u32 | Asset block length |

### Layout example

A boost gauge with a needle, a number and a warning:

```json
{
  "name": "Boost Classic",
  "screen": { "w": 480, "h": 480 },
  "background": { "day": "bgDay", "night": "bgNight" },
  "channels": {
    "boost": { "source": "boost", "scale": 0.145038, "offset": 0 }
  },
  "elements": [
    {
      "type": "needle", "channel": "boost",
      "cx": 240, "cy": 240, "min": -15, "max": 30,
      "startDeg": 135, "sweepDeg": 270,
      "tail": 35, "length": 180, "baseWidth": 10, "tipWidth": 3,
      "color": { "day": "#FF6E00", "night": "#C83200" },
      "cap": { "r": 22, "color": { "day": "#202020", "night": "#101010" } },
      "zones": [{ "from": 22, "to": 30, "color": { "day": "#FF281E", "night": "#FF281E" } }]
    },
    {
      "type": "number", "channel": "boost",
      "x": 240, "y": 350, "align": "center", "font": "digits64",
      "decimals": 1, "maxChars": 5,
      "color": { "day": "#FFFFFF", "night": "#C83200" },
      "zones": []
    },
    {
      "type": "alert", "channel": "boost", "above": 22, "clearBelow": 21,
      "x": 192, "y": 405, "image": "highBoost",
      "color": { "day": "#FF281E", "night": "#FF281E" }
    }
  ],
  "assets": {
    "bgDay": { "format": "rgb565", "w": 480, "h": 480, "offset": 0, "length": 460800 },
    "bgNight": { "format": "rgb565", "w": 480, "h": 480, "offset": 460800, "length": 460800 },
    "digits64": {
      "format": "a4", "w": 300, "h": 64, "offset": 921600, "length": 9600,
      "glyphs": {
        "0": [0, 26], "1": [26, 26], "2": [52, 26], "3": [78, 26], "4": [104, 26],
        "5": [130, 26], "6": [156, 26], "7": [182, 26], "8": [208, 26], "9": [234, 26],
        "-": [260, 24], ".": [284, 16]
      }
    },
    "highBoost": { "format": "a4", "w": 96, "h": 24, "offset": 931200, "length": 1152 }
  }
}
```

### Rules

- **Position:** pixels from the top left. For numbers, `y` is the top of the
  digits and `x` is the left, center or right according to `align`. For alerts,
  `x` and `y` are the image's top left.
- **Angles:** 0 degrees points right and increases clockwise, as in the display
  test. 135 with a 270 sweep is the usual lower-left to lower-right dial.
- **Values:** `shown = source value * scale + offset`. All ranges, zones and
  limits use the shown value. Needles and bars stop at `min` and `max`; numbers do not.
- **Arc bar:** `"type": "arc"`, with the needle's `cx`, `cy`, `min`, `max`,
  `startDeg`, `sweepDeg`, `color` and `zones`, plus `rInner` and `rOuter`. A
  negative `sweepDeg` fills counterclockwise, which the four-reading scene needs. An optional `look` changes
  the bar: `segments` and `gap` (degrees) split it into equal pieces, lit up to the
  nearest whole piece, and `marker` (degrees) shows only a short piece at the value.
  An optional `warn` is `whole`, `past`, `fade` or `bands`, as the firmware README describes. Color ranges are
  `zones` like the warnings, up to 8 a part, and come first in the list so that they win.
- **Order:** elements are drawn in list order, over the background.
- **Colors:** written as `#RRGGBB` and cut to RGB565 by dropping low bits, as
  the display test's `rgb()` does.
- **Pictures:** `rgb565` is two bytes per pixel, low byte first. `a4` is a 4-bit
  opacity mask, two pixels per byte, left pixel in the high half, each row
  rounded up to a whole byte. Offsets count from the start of the asset block.
- **Fonts:** the app draws the digits into a picture, so the gauge needs no font
  software. Each glyph is `[x, width]`, and the width is also the spacing.
- **Zones:** first match wins, including both ends. An empty list means none.
- **Alerts:** use `above` with `clearBelow`, or `below` with `clearAbove`. The
  gap stops flicker near the limit.
- **Night is optional:** if `night` is missing, use `day`.
- **No data:** a number shows `--`, a needle rests at `min`, a bar is empty and an
  alert is hidden. A face must have at least one number or a separate "no data"
  mark from the firmware, so a failed oil sensor cannot pass for a real zero.
- **Bad files:** the gauge refuses a wrong checksum, newer format version, or
  unknown element or source, and keeps the old face. Unknown extra fields are ignored.

### Data source names

The face names a source; the firmware decides where it comes from and calibrates
it. Units are fixed so faces do not depend on particular sensors.

| Source | Unit sent by firmware |
| --- | --- |
| `speed` | km/h |
| `rpm` | rpm |
| `coolant_temp` | °C |
| `boost` | kPa relative to outside air, negative is vacuum |
| `lambda` | lambda (AFR is lambda x 14.7 for gasoline) |
| `fuel_pressure` | kPa, gauge pressure |
| `oil_pressure` | kPa, gauge pressure |
| `battery` | volts |
| `fuel_level` | percent, firmware 1.3.0 |
| `oil_temp`, `intake_temp` | °C, firmware 1.4.0 |
| `x_` and up to 13 small letters or digits | the reading's own unit, firmware 1.4.0 |

### Your own readings, in firmware 1.4.0

The app makes the `x_` id at random. It stands for one reading in one unit, on every device:

- **The name, unit, range and warnings** travel inside each face and each car setup that uses it, so a file from another
  phone explains itself. The gauge only uses the id.
- **Where it comes from** is in the car setup of each gauge: a sensor input, or a place in the car's own messages.
- **Another unit makes a new id.** A face that still says °F then shows no data on a gauge that gives °C, never a wrong number.
- **Older gauges:** the app compares a face or setup with `sources` and `extras` in `@GAUGE`, and says which version is needed.

### Memory

The two screen buffers use 921,600 bytes. Day and night backgrounds held in PSRAM
use another 921,600. Together that is about 1.8 MB of the 8 MB.

## To settle with the firmware chat

1. Is this file format acceptable, including JSON for the layout?
2. Flash space for stored faces, and how many. The partition layout is not chosen.
3. One message format that works over USB now and Wi-Fi later. The USB port may
   also carry log text. Wi-Fi also needs memory and may affect the picture, so
   leave room for it and test it with the screen running.
4. Whether writing to flash disturbs the picture. If so, show a "receiving" screen.
5. How to switch between stored scenes. There is no touch, and the board spec says
   there is effectively no spare pin for a button.
6. What triggers night colors, and who controls backlight brightness.
7. How the gauge shows missing data on a face with no number.
8. Sensor setup: storage, the formula or table format, live voltages over USB, supply
   correction and fault limits.
9. LVGL version, and whether drawing the example layout with it keeps up with the
   screen refresh. Measure one needle, then the four-up scene.

## Build order after the choices are made

1. **Done:** touch-friendly canvas and simulated values, with the single gauge scene in
   analog, digital and combo.
2. Sensor setup screen **(done)**, four-reading scene **(done)**, Build your own **(done)**, day and night **(done)**,
   readability checks **(done)**, project saving **(done)**, tach and speed scene **(done, in the gallery)**, gradient backgrounds.
3. `.dgf` export **(done)**. The firmware's own reader and drawing code were used to check it.
4. USB sending **(done)**, and Bluetooth sending **(built, not tried on hardware)**.
5. The iOS and Android apps.

Test the first exported face on the real screen before adding more styles.
Daylight readability and drawing speed can only be judged there.

This repo is public, so bundled fonts must be openly licensed, and imported
images should stay out of it unless you have the rights to publish them.
