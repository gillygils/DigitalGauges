# Firmware

| Folder | What it is |
| --- | --- |
| [gauge](gauge) | The gauge program. Shows faces from the design app, with simulated readings for now |
| [faces](faces) | Sample faces, made with the app's own drawing code |
| [tools](tools) | `send_face.html` sends a face over USB. `export_face.ts` turns an app scene into a face file |
| [test](test) | Checks that run on a PC, without the gauge |
| [display_test](display_test) | First test of the screen and its wiring |
| [lvgl_test](lvgl_test) | Speed test that compared LVGL with our own drawing |

## Put the gauge program on the board

1. Open `gauge/gauge.ino` in Arduino IDE (ESP32 core 3.3.13). It needs no libraries.
2. Under Tools set Board **ESP32S3 Dev Module**, Flash Mode **QIO 80MHz**, Flash Size **16MB**,
   PSRAM **OPI PSRAM**, USB CDC On Boot **Disabled**.
3. Upload through the board's **UART** port.
4. Open `tools/send_face.html` in Chrome or Edge, click **Connect** and pick a file from `faces`.

Keep the project in a short folder such as `C:\Gauges`. Brackets in the folder name, as in
`Downloads\something (1)`, stop the build on Windows.

## Measured on the hardware

At the 16 MHz screen clock the screen refreshes 52.7 times a second, so each frame has 19 ms.
18 MHz glitched on jumper wires.

| Face | LVGL 9.6 | Our own drawing |
| --- | --- | --- |
| 1 needle | 10.5 ms | 1.4 ms |
| Needle and number | 14.6 ms, frames missed | 2.2 ms |
| 4 needles and 4 numbers | 32.3 ms, 24.9 fps | 3.4 ms, 52.7 fps |

So the gauge draws faces itself and does not use LVGL. The gauge program has not been measured yet.
It reports its speed every 5 seconds, and `send_face.html` shows it.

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
- **Limits:** 1.25 MB a file, 8 channels, 20 moving parts, 4 zones a part, 16 characters a font. Fonts need all
  ten digits and `-`.

Zone colors have no hysteresis; only alerts do.

`tools/export_face.ts` writes these files from the app's scenes. The tests check that the gauge draws them
the same as the app's preview.

## Answers for the app

1. **Format:** accepted, with the additions above.
2. **Storage:** 8 slots of 1.25 MB in their own part of flash (`gauge/partitions.csv`). A new face goes into a
   free slot, so one must be free. A face with the same name replaces the old one after the new one is saved.
3. **Messages:** below. They work over any byte stream, so Wi-Fi can carry them later.
4. **Writing flash** stops the picture memory from being read, so the screen goes dark while saving.
5. **Switching faces:** by message for now. A button is undecided.
6. **Night colors:** by message for now. Backlight brightness is undecided.
7. **Missing data:** the `nodata` mark above.
8. **Sensor setup:** not designed yet. 896 KB of flash is set aside for settings.
9. **LVGL:** not used for faces, so the app's preview does not need it.

## Messages

Lines of text ending in a newline, at 921600 baud. The gauge's messages start with `@`. Ignore other lines.

| To the gauge | Answer |
| --- | --- |
| `@HELLO` | `@GAUGE {...}` with `link`, `format`, `screen`, `maxBytes`, `slots`, `current`, `night`, `faces` |
| `@SEND <bytes> <crc32 in hex>` | `@READY <block size>`, then see below |
| `@SHOW <slot>`, `@DELETE <slot>` | `@DONE` |
| `@NIGHT 0` or `1` | `@DONE` |
| `@LOST 0` or `1`, pretends the sensors are gone | `@DONE` |

After `@READY`, send the file in blocks, each followed by its own CRC-32 (4 bytes, low byte first). Wait
for `@OK <block>` before sending the next, or send the same block again after `@RETRY <block>`. The gauge asks
again after 3 seconds of silence. After the last block it answers `@SAVING`, then `@SAVED <slot>`.

Any request can get `@ERROR <reason>` instead. The old face then stays. `@FPS <frames a second> <slowest ms>`
arrives every 5 seconds.

## Tests

`test/face_test.cpp` and `test/link_test.mjs` say at the top how to run them.
`tools/make_samples.mjs` rebuilds the sample faces.
