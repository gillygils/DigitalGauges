# Firmware

| Folder | What it is |
| --- | --- |
| [gauge](gauge) | The gauge program. Shows faces from the design app, with readings from sensors and CAN |
| [faces](faces) | Sample faces, made with the app's own drawing code |
| [tools](tools) | `gauge_tool.html` sends faces, sets up sensors and CAN, and shows live readings, over USB or Wi-Fi. The design app connects over Bluetooth. `export_face.ts` turns an app scene into a face file |
| [changelog.json](changelog.json) | What changed in each version, for people using the gauge. The app can show it |
| [test](test) | Checks that run on a PC, without the gauge |
| [display_test](display_test) | First test of the screen and its wiring |
| [lvgl_test](lvgl_test) | Speed test that compared LVGL with our own drawing |

## Put the gauge program on the board

1. Open `gauge/gauge.ino` in Arduino IDE (ESP32 core 3.3.13). It needs no libraries.
2. Under Tools set Board **ESP32S3 Dev Module**, Flash Mode **QIO 80MHz**, Flash Size **16MB**,
   PSRAM **OPI PSRAM**, Partition Scheme **16M Flash (3MB APP/9.9MB FATFS)**, USB CDC On Boot **Disabled**.
3. Upload through the board's **UART** port.
4. Open `tools/gauge_tool.html` in Chrome or Edge, click **Connect** and pick a file from `faces`.

Keep the project in a short folder such as `C:\Gauges`. Brackets in the folder name, as in
`Downloads\something (1)`, stop the build on Windows.

## Versions

`gauge/version.h` holds the version, which the gauge reports in `@GAUGE`. `changelog.json` has plain notes for each version,
newest first. Change both together; a test checks it. A gauge that reports no `version` is older than 1.1.0. `link` is a
separate number for the messages themselves.

## Measured on the hardware

At the 16 MHz screen clock the screen refreshes 52.7 times a second, so each frame has 19 ms.
18 MHz glitched on jumper wires.

| Face | LVGL 9.6 | Our own drawing |
| --- | --- | --- |
| 1 needle | 10.5 ms | 1.4 ms |
| Needle and number | 14.6 ms, frames missed | 2.2 ms |
| 4 needles and 4 numbers | 32.3 ms, 24.9 fps | 3.4 ms, 52.7 fps |

So the gauge draws faces itself and does not use LVGL. The gauge program has not been measured yet.
It reports its speed every 5 seconds, and `gauge_tool.html` shows it.

## Face files

The gauge reads format 1 as drafted in [app/PLAN.md](../app/PLAN.md), JSON included, with these additions:

- **Cap ring:** a needle's `cap` can have `"inner": { "r", "color" }`, drawn on top of the cap. The app's
  needles need it.
- **No-data mark:** `{ "type": "nodata", "channel", "x", "y", "image", "color" }` shows an `a4` picture
  while there is no reading. Every channel needs a `number` or a `nodata`, or the gauge refuses the face.
- **Positions:** `cx` and `cy` count as on a web canvas, where 240 is the line between two pixels.
- **Marker bars:** the file gives the marker's real `rInner` and `rOuter`. The app draws it 5 px further in
  and 3 px further out than the track, so the exporter adds that.
- **Segments:** each piece is `sweepDeg / segments` wide, with half the gap taken from each side.
- **Warning style:** a bar can have `"warn"`, which says how it shows its zone colors. Older firmware ignores it.
  - `"whole"`, or nothing: the whole bar changes at once.
  - `"past"`: only the part of the bar inside the zone has the zone's color. A bar with `segments` never splits a piece. The
    piece takes the zone color if its middle is in the zone. A zone that starts at or below `min` is a low warning, and still
    colors the whole bar while the reading is in it. A bar with a `marker` acts as `"whole"`.
  - `"fade"`: the whole bar changes over a quarter of a second, in 5 equal steps.
  - `"bands"`: like `"past"`, but every zone shows in its own place, including one that starts at the bottom. This is for
    color ranges, such as rich, good and lean AFR. Values between zones keep the bar's normal color.
  Numbers and needles always take the color of the first zone their reading is in, at once. `@GAUGE` lists what the gauge knows in
  `warnStyles`.
- **An owner's own readings:** from firmware 1.4.0, a channel's `source` can be an id the app made: `x_` and 1 to 13 small letters
  or digits. The gauge finds it by that id in the car setup, and shows no data if the setup does not have it. `scale` is 1 and
  `offset` 0, because the setup already gives the unit on the face. `"demo": [low, high]` is the range for made-up readings. An
  id stands for one reading in one unit, so the app makes a new one when the unit changes. `@GAUGE` lists `custom` in
  `extras`. An older gauge refuses such a face or setup, and the app says so before sending.
- **Limits:** 1.25 MB a file, 8 channels, 24 moving parts, 8 zones a part, 16 characters a font. Fonts need all
  ten digits and `-`.

### Animated faces

Added in firmware 1.3.0. `@GAUGE` lists `parts`, `sources` and `extras`, so check those before sending such a face. An older
gauge refuses it.

- **`i4` pictures:** 4 bits a pixel, left pixel in the high half, each row rounded up to a whole byte. `"colors": { "day": [...],
  "night": [...] }` has 1 to 16 colors, `null` for clear (in `day`), and `night` is optional. `"frames"` (up to 63) are stacked
  below each other, and `h` is the height of one.
- **`show`** on any part: `{ "from", "to", "gap" }`. It is there while `from` <= reading < `to`. Leave out `from` or `to` for no
  limit. With no data it is not there. To stop flicker at a limit, a rising reading only counts once it is `gap` past it, and
  a falling one counts at once. Parts that hand over to each other use the same number: `to` 4 in the lower and `from` 4 in
  the upper, both with `gap` 0.5, change at 4.5 going up and just below 4 going down. Exactly one is always there. The largest
  `gap` on a channel is used for all its parts and backgrounds. Firmware 1.3.0 to 1.4.0 worked differently and was never
  released, so send these faces only to 1.4.1 or newer.
- **`backgrounds`** at the top level: `[{ "channel", "image", "show" }]`, up to 4. The first that is there replaces the usual
  background. The picture is a 480x480 `i4` with no clear color.
- **`sprite`:** `channel`, `image`, `x`, `y` (top left), `scale` 1, 2 or 4, and `fps` up to 30. Instead of `fps`,
  `"frameBy": { "from", "to" }` picks the frame by the reading, for things like melting. `"travel": { "x", "y", "seconds" }` moves it
  there from `x`, `y`, over and over.
- **`fill`:** a liquid across the screen. `min`, `max`, `top`, `bottom` (heights at `max` and `min`), `wave` (0 to 20 pixels), `color`,
  `zones`, and `bubbles` (how many, up to 48). The rear wave and bubbles take their colors from it. One a face.
- **`particles`:** `motion` is `"fall"` (snow), `"burst"` (sparks from `cx`, `cy`, as far as `reach`, normally 300), `"rain"` (slanted
  streaks) or `"ripple"` (growing rings), with `count` up to 48 and `color`. At most 3 groups a face, counting a fill's
  bubbles. Ripples cost the most to draw, so use about 10. Parts later in the list cover them, so rain can fall behind.
- **`pointer`** (1.5.0): a picture that turns with the reading. `image` is an `i4` drawn pointing up, `pivot` `{ "x", "y" }` is the point in it
  that stays at `cx`, `cy`, and `min`, `max`, `startDeg`, `sweepDeg` work as in a needle. `scale` is 1 or 2. Edges are softened. With
  no data it is not there. It turns in quarter degrees, so a steady reading costs nothing.
- **`reveal`** on a pointer (1.5.0): `{ "image", "x", "y" }`, an `i4` that stays still and shows only where the pointer covers it.
- **`looks`** (1.5.0): other colors for a picture while the reading is in a range: `[{ "from", "to", "gap", "colors": { "day", "night" } }]`, in the
  same order and number as its own colors. The first that fits is used. For a `sprite`, `pointer`, `reveal`, one of `backgrounds`, or
  the main background. Up to 3 a picture and 16 a face.
- **`i4` main background** (1.5.0): `background.day` can name a 480x480 `i4` with no clear color, which saves 345,600 bytes or more. Leave
  out `night`, since the picture has its own night colors. With `looks` it also needs `channel`.
- **`flash`** on an alert, sprite or other part: times a second, at most 2. Numbers, needles and bars ignore it.
- **`outline`:** `{ "font" or "image", "pad", "color" }` on a number, alert or nodata. Its picture has the same shapes drawn thicker,
  and is `pad` larger on every side. In an outline font each digit is `2 * pad` wider.
- A channel still needs a `nodata`, or a `number` without `show`.

A large sprite or background changes over a few frames, from the top down, so the number stays quick. Each picture finishes
before the next one starts, so if `fps` is more than the gauge can manage, it shows fewer. It uses the time it has to spare. Parts are drawn in list
order. `tools/make_animated_test.mjs` builds working examples, the `faces/test_*.dgf` files.

**Not measured on the hardware:** how a full-screen sprite or a large pointer affects the frame rate.

A part with an empty or missing `zones` list always keeps its own color. That is how a number, needle or bar is given a
fixed color.

Zone colors have no hysteresis; only alerts do.

`tools/export_face.ts` writes these files from the app's scenes. The tests check that the gauge draws them
the same as the app's preview.

## Answers for the app

1. **Format:** accepted, with the additions above.
2. **Storage:** 8 slots of 1.25 MB in their own part of flash (`gauge/partitions.csv`). A new face goes into a
   free slot, so one must be free. A face with the same name replaces the old one after the new one is saved.
3. **Messages:** below. USB, Wi-Fi and Bluetooth carry the same ones.
4. **Writing flash** stops the picture memory from being read, so the screen goes dark while saving.
5. **Switching faces:** by message for now. A button is undecided.
6. **Night colors:** by message for now. Backlight brightness is undecided.
7. **Missing data:** the `nodata` mark above.
8. **Sensor setup:** built, see below.
9. **LVGL:** not used for faces, so the app's preview does not need it.

## Readings

| Source | From a sensor | From standard OBD2 |
| --- | --- | --- |
| Boost | Any 0-5 V sensor | Manifold pressure minus outside air. Tops out near 22 psi, because one byte cannot count higher |
| AFR (`lambda`) | A wideband gauge's 0-5 V output | Only if the car has a wideband sensor and reports it |
| Speed, RPM, coolant, battery | Battery through its own divider | Yes, if the car offers it |
| Fuel pressure | 0-5 V sensor | Few cars |
| Fuel level (`fuel_level`, percent) | 0-5 V sensor | Many cars. Smoothed over about 10 seconds |
| Oil pressure | 0-5 V sensor | No standard reading. It may be in the car's own messages |
| Oil temperature (`oil_temp`, °C) | 0-5 V sensor | Some cars |
| Intake temperature (`intake_temp`, °C) | 0-5 V sensor | Most cars |
| Up to 8 of the owner's own | 0-5 V sensor | Only from the car's own messages |

- A sensor wins over the car's own messages, which win over OBD2, which wins over K-line.
- A reading that is missing, too old or outside its healthy voltage shows as no data, never as a number.
- A new gauge shows made-up readings until a setup is saved. Real and made-up ones are never mixed.
- Sensor inputs are read about 60 times a second. OBD2 answers one question at a time, so it asks only for
  what the face shows.

**CAN is off until you turn it on.** It first listens silently for the car's speed (500 or 250 kbit/s). If it hears
something it cannot understand, it never sends. In OBD2 mode it only sends requests to read current data
(service 01). It cannot clear codes or change anything. Listen mode never sends at all.

**Tested in the car:** AFR, from the owner's wideband gauge through one ADS1115 board and a divider of 10k over 14.7k. It
stayed within 0.2 AFR of that gauge's own display, using 0-5 V for 10-20 AFR.

**Not tested on hardware:** the CAN transceiver, OBD2 with a real car, K-line, and the boost sensor.

## Car setup

JSON of up to 3900 bytes. It belongs to the car, not to a face. All values are in the draft contract's base units (kPa, lambda, °C, km/h).
An owner's own reading (`x_...`) is in its own unit. The app keeps its name, unit and range under `app` in the same entry, which the gauge ignores.

```json
{
  "version": 1,
  "demo": false,
  "inputs": [
    { "chip": 0, "pin": 1, "source": "lambda", "divider": 1.666667,
      "points": [[0, 0.680272], [5, 1.360544]], "zero": 0,
      "minVolts": 0.05, "maxVolts": 5.2, "smoothMs": 50, "ratiometric": false }
  ],
  "can": {
    "mode": "obd",
    "signals": [
      { "source": "oil_pressure", "id": 496, "extended": false, "byte": 4, "bytes": 2,
        "little": false, "signed": false, "scale": 0.05, "offset": 0, "timeoutMs": 1000 }
    ]
  }
}
```

- **Inputs:** `chip` 0 to 2 are the ADS1115 boards at 0x48, 0x49 and 0x4A. Volts are at the sensor, before the
  divider. `points` are 2 to 16 pairs of volts and value, with rising volts. `zero` is taken off the value.
- **Absolute pressure sensors** need `zero` set to the engine-off reading, which the tool's zero button does.
- **`"source": "supply"`** measures the sensors' 5 V. Sensors marked `ratiometric` are corrected with it.
- **CAN:** `mode` is `off`, `listen` or `obd`. `kbps` (1.6.0) sets the speed: 500, 250, 125, 100, 1000, 83 (83.3), 50 or 33 (33.3). Left
  out, or 0, the gauge finds it. It only ever sends at 500 and 250, the OBD2 speeds.
- **Bits** (1.6.0): a signal can use part of its bytes. `shift` skips that many low bits, and `bits` is how many to use after them. Together
  with `byte`, `bytes` and `little` that covers most published signal lists (DBC files).

### Listening to a car's own network

For values that never reach the OBD2 port, connect to the network's two wires where they run, usually behind the instrument
cluster or radio, and use `listen` mode. The gauge then never sends, and does not even acknowledge messages.

- The network needs two other devices awake on it, so switch the ignition on.
- Connect **no** 120 ohm resistor. Keep the tap wires short and twisted.
- High-speed networks (usually 500 kbit/s) work with the SN65HVD230. Some slower comfort networks use different voltages
  (fault-tolerant or single-wire CAN) and need another transceiver, whatever the speed setting.
- Cars before about 2008 often have no CAN at the OBD2 port at all, even with CAN inside. Use K-line there, below.

### K-line, for older cars (1.7.0)

One wire, on OBD2 pin 7, through a TLIN1027DRQ1 chip (wiring in `board/`). Its transmit and receive wires go to GPIO 41 and 40 on the
dev board, in place of the CAN board, and to 44 and 43 on the custom board.

```json
"kline": { "mode": "vw", "address": 23,
  "values": [{ "source": "fuel_level", "group": 2, "field": 2, "scale": 1.818182, "offset": 0 }] }
```

- **`mode`:** `off`, `obd` (ISO 9141-2 and KWP2000, by slow and fast start) or `vw` (KWP1281). One at a time, as it is one wire.
- **`address`** is the VW computer: 23 (17 in hex) is the instrument cluster, 1 the engine. 23 if left out.
- **`values`** pick one of the four values (`field`) of a group (1 to 60). Value = number x scale + offset.
- **`pins`** can be left out. `can` borrows the CAN pins, so `can.mode` must be `off`. `own` needs a build with USB CDC On Boot enabled.
- **It only reads.** OBD2 service 01, and KWP1281 acknowledge (09) and group reading (29). It never logs in, codes, adapts or clears,
  because on many VWs the cluster is also the immobilizer.
- It starts only on a wire that was quiet, and stops if it hears anyone else. Unplug scan tools.
- The ISO 9141-2 timings match the published standard (1994). That standard also lets a car take the slow start on a second wire, the L
  line on OBD2 pin 15. The gauge does not drive that wire, so a car that listens only there would not answer.
- Connecting takes 4 to 10 seconds. Then expect 5 to 8 OBD2 readings a second in total, or about 10 VW groups.

**Unconfirmed until a real car answers:** that the 2002 GTI's cluster speaks KWP1281, and that its fuel level is group 2, value 2 in liters.
Owners report the fuel sender's ohms and the outside temperature as values 3 and 4 of that group. What each VW value kind means is
from common knowledge of the protocol, so compare with the dash. Kinds the page does not know are shown raw.

| `state` | Meaning |
| --- | --- |
| `no-echo` | The gauge cannot hear itself: the chip has no power, or a wire to the ESP32 is wrong |
| `line-low` | The wire is held low: no 12 V, or wired wrong |
| `busy` | Something else is talking |
| `no-answer` | The wire works, but no car computer answers |
| `other-protocol` | It answered with key bytes (`keys`) this does not know |
| `connected` | Reading |

### Watching the car's messages

`@WATCH` streams what it hears. The newest data of up to 160 messages is kept, and changed ones are sent about 6 times a
second, up to 24 at a time.

## Colored dots on pictures

Photos and gradients can show green or red dots along lines where the brightness changes slightly. There, many
color wires switch at once (31 to 32 is `011111` to `100000`), and the screen reads some of them too early or too late.
Flat colors never show it. The tool's **Screen** tab shows ramps that reveal it, and changes the clock edge, signal
strength and speed while the gauge runs. Short wires and a ground wire beside the clock wire help too.

On the owner's gauge, flipping the clock edge removed the dots, on breadboard wires at 16 MHz. That is now the usual setting.
18 MHz glitched before this was found, and has not been tried since.

## Wireless

One way at a time: Bluetooth (the setting on a new gauge), Wi-Fi or off. Change it in the tool's Wireless tab, over
USB. It comes on each time the gauge starts, and goes off after 3 minutes with nobody connected. Restart the gauge to
bring it back.

Since 1.5.0 the gauge program needs Tools > Partition Scheme set to **16M Flash (3MB APP/9.9MB FATFS)** (or Custom), or Arduino IDE says it is too
big. The gauge's
own `partitions.csv` gives it 2.5 MB either way.

### Bluetooth

- The Nordic UART service, `6e400001-b5a3-f393-e0a9-e50e24dcca9e`, with that id in the advertisement. Write to `6e400002`
  (with or without response), and get notifications from `6e400003`. The bytes are the messages below, cut anywhere.
- **The code:** a new connection is locked. `@HELLO` makes the gauge show a 6-digit code and answer `@LOCKED`, followed
  by an `@ERROR` line for older apps. Send `@CODE <digits>`. The answer is `@UNLOCKED`, or `@ERROR` and the gauge hangs up.
  Then send `@HELLO` again. Everything else gets `@ERROR` while locked.
- The code is new for every connection and lasts 60 seconds. After 3 failures Bluetooth stays off until the gauge restarts.
- Nobody can connect while the car is moving, if the gauge has a speed reading, so a stranger cannot cover the face.
- **The radio link itself is not encrypted.** Someone nearby with the right equipment could listen in while a face is sent.

- **Names:** `@NAME` sets what phones see in the Bluetooth list. The gauge starts using it once nobody is connected, so
  renaming never cuts anyone off. Without one it is `Gauge-XXXX`. `id` in `@GAUGE` comes from the chip and never changes.
- A gauge with no faces stays findable until it has one, instead of stopping after 3 minutes. The code is still needed.

### Wi-Fi

The network name does not follow the gauge's name, so phones that already know the network keep working.

1. Join the network `Gauge-XXXX` with the password from the Wireless tab. Each gauge makes its own random one.
2. Open `http://192.168.4.1`. The gauge serves its own copy of `gauge_tool.html`, so phones need no app.

For the app:

- Messages go over a WebSocket at `ws://192.168.4.1/link`. Keep each WebSocket message to 4300 bytes or less, which
  fits one block and its checksum. The gauge talks to one page at a time, and the newest wins.
- It accepts pages from the gauge itself, `localhost` and `capacitor://localhost`, and refuses other websites.
- **The published web app cannot connect this way.** It is an `https` page, browsers normally block those from
  opening a plain `ws` address, and the gauge refuses its address. It can use Bluetooth instead, or save a `.dgf` file to send from
  the gauge's own page. A phone app made with Capacitor, or the app run on `localhost`, can connect directly.
- Wireless settings can only be read or changed over USB.

After changing `gauge_tool.html`, run `node firmware/tools/make_web_page.mjs`. The tests check that it was done.

**Not tested on hardware.** Watch for sparkles or a jumping picture while Bluetooth or Wi-Fi is on.

## Messages

Lines of text ending in a newline, at 921600 baud over USB. The gauge's messages start with `@`. Ignore other lines.

| To the gauge | Answer |
| --- | --- |
| `@HELLO` | `@GAUGE {...}` with `id`, `name`, `version`, `link`, `format`, `screen`, `maxBytes`, `slots`, `current`, `night`, `demo`, `deflate`, `warnStyles`, `parts`, `sources`, `extras`, `faces` |
| `@SEND <bytes> <crc32 in hex>` | `@READY <block size>`, then see below |
| `@SENDZ <packed bytes> <crc32 of packed, in hex> <unpacked bytes>` | Like `@SEND`, for a face packed with raw deflate |
| `@CODE <digits>`, for Bluetooth | `@UNLOCKED` |
| `@SHOW <slot>`, `@DELETE <slot>` | `@DONE` |
| `@NIGHT 0` or `1` | `@DONE` |
| `@GETSETUP` | `@CURRENT {...}`, the car setup |
| `@SETUP <bytes> <crc32 in hex>` | Like `@SEND`, for a car setup. Ends with `@SAVED 0` |
| `@LIVE 1`, repeat at least every 5 seconds | `@LIVE {...}` about 6 times a second |
| `@WATCH 1`, repeat at least every 5 seconds | `@MSG` and `@PID` lines as they change |
| `@NAME <text>`, 1 to 24 bytes of UTF-8 | `@DONE`. Kept after a restart or a new program |
| `@DEMO 0` or `1`, made-up readings until a restart | `@DONE` |
| `@GETSCREEN` | `@SCREEN {...}` with `edge`, `mhz`, `drive` |
| `@SETSCREEN <edge 0 or 1> <MHz 8 to 18> <drive 0 to 3>` | `@DONE`. Kept after a restart |
| `@PATTERN 1`, repeat at least every 5 seconds | Nothing. Shows the test ramps |
| `@GETRADIO` (USB only) | `@RADIO {...}` with `mode`, `running`, `failed`, `network`, `password`, `address`, `phones` |
| `@SETRADIO off`, `wifi` or `bluetooth`, and `@NEWPASSWORD` (USB only) | `@DONE`. The change takes a few seconds |
| `@LOST 0` or `1`, pretends the sensors are gone | `@DONE` |

After `@READY`, send the file in blocks, each followed by its own CRC-32 (4 bytes, low byte first). Wait
for `@OK <block>` before sending the next, or send the same block again after `@RETRY <block>`. The gauge asks
again after 3 seconds of silence. After the last block it answers `@SAVING`, then `@SAVED <slot>`.

`@LIVE` has `demo`, `values` and `from` (in the order speed, rpm, coolant_temp, boost, lambda, fuel_pressure, oil_pressure,
battery, fuel_level, oil_temp, intake_temp), `custom` with `id`, `value` and `from` for each of the owner's own readings in the car setup, `volts` at each of the 12 ADC pins before the divider is undone, and `can` with `state`, `kbps`, `frames` and
`pids`, the OBD2 readings the car offers. `kline` has `state`, `protocol` (`iso9141`, `kwp2000-slow`,
`kwp2000-fast`, `kwp1281`), `keys` and `pids`. `null` means no data. `from` is `demo`, `sensor`, `can`, `obd` (also for K-line) or empty.

`@MSG <id in hex> <s or l> <data in hex> <count>` is a message from the car, with a short or long id.
`@PID <code in hex> <data in hex>` is a raw OBD2 answer.
`@GROUP <VW computer in hex> <group> <data in hex>` is a raw VW group: three bytes for each value, its kind and two numbers.

Any request can get `@ERROR <reason>` instead. The old face then stays. `@FPS <frames a second> <slowest ms>`
arrives every 5 seconds.

## Tests

`test/face_test.cpp`, `test/car_test.cpp`, `test/kline_test.cpp` and `test/link_test.mjs` say at the top how to run them.
`tools/make_samples.mjs` rebuilds the sample faces.
