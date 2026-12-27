# Digital Gauges

ESP32-S3 digital car gauges on a round 480x480 screen, with OBD2/CAN data,
analog sensor inputs and a design studio for making gauge faces.

| Folder | What goes there |
| --- | --- |
| [firmware](firmware) | ESP32-S3 code: display, CAN/OBD2, sensors, gauge drawing |
| [board](board) | Wiring, pin assignments, power, sensor inputs, board spec |
| [app](app) | Design studio for creating gauge faces |

## Hardware

- Screen: Newhaven NHD-2.1-480480AF-ASXP (non-touch, ST7701S, RGB interface)
- Screen adapter: Newhaven NHD-FFC40
- Controller: ESP32-S3 N16R8 dev board (16 MB flash, 8 MB PSRAM)

## Status

- The display test compiles (Arduino ESP32 core 3.3.13). It has not run on hardware yet.
- Next step: find the adapter's pin 1 and wire the screen, using [board/WIRING.md](board/WIRING.md).

## Shared decisions

- Pin assignments live in [board_pins.h](firmware/display_test/board_pins.h) and
  [WIRING.md](board/WIRING.md). Change both together.
- Screen pixels are 16-bit RGB565, 480x480, and only the inscribed circle is visible.
- The gauge face file format is not decided yet. The firmware and app must agree on it.
