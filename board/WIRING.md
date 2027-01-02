# First picture: NHD-2.1-480480AF-ASXP + NHD-FFC40 + ESP32-S3 N16R8

## 1. Before wiring

**Check the module.** The metal can must say **ESP32-S3**-WROOM-1 N16R8. A plain
ESP32 (WROVER) also comes as N16R8, but it cannot drive this screen.

**Seat the ribbon.** The adapter's connector is *bottom contact*: the ribbon's
bare metal contacts face **down, toward the green board**. Lift the black latch,
slide the ribbon in straight, and close the latch.

**Find pin 1.** The adapter has no pin 1 mark, and its traces alternate between
the two rows of holes. Hold it with the holes at the top and the black connector
at the bottom, facing you. "Top 1" is the top-left hole, "bottom 1" is below it.

With the ribbon seated and **all power off**, use a multimeter on continuity.
Display pins 4, 7 and 10 are all ground, so they beep together:

| These three beep together | Your adapter is |
| --- | --- |
| bottom 2, top 4, bottom 5 | **Layout A** (pin 1 on the left) |
| top 19, bottom 17, top 16 | **Layout B** (pin 1 on the right) |

If neither set beeps, the ribbon is upside down or not seated. Do not apply power.

## 2. Connections

Use the column for your layout. T = top row, B = bottom row, counted from the left.

| Display pin | Signal | Layout A | Layout B | Connect to |
| --- | --- | --- | --- | --- |
| 1 | LED_K | T1 | B20 | Backlight supply negative **and** ESP32 GND. With a driver board, only its LED- (section 3) |
| 2 | LED_A | B1 | T20 | Backlight supply positive (section 3) |
| 3 | VDD | T2 | B19 | ESP32 3V3 |
| 4 | GND | B2 | T19 | GND |
| 5 | DN0 | T3 | B18 | nothing |
| 6 | DP0 | B3 | T18 | nothing |
| 7 | GND | T4 | B17 | GND |
| 8 | CN | B4 | T17 | nothing |
| 9 | CP | T5 | B16 | nothing |
| 10 | GND | B5 | T16 | GND |
| 11 | VS | T6 | B15 | GPIO 4 |
| 12 | HS | B6 | T15 | GPIO 5 |
| 13 | PCLK | T7 | B14 | GPIO 6 |
| 14 | DE | B7 | T14 | GPIO 7 |
| 15 | B0 | T8 | B13 | GND |
| 16 | B1 | B8 | T13 | GPIO 15 |
| 17 | B2 | T9 | B12 | GPIO 16 |
| 18 | B3 | B9 | T12 | GPIO 17 |
| 19 | B4 | T10 | B11 | GPIO 18 |
| 20 | B5 | B10 | T11 | GPIO 8 |
| 21 | G0 | T11 | B10 | GPIO 3 |
| 22 | G1 | B11 | T10 | GPIO 46 |
| 23 | G2 | T12 | B9 | GPIO 9 |
| 24 | G3 | B12 | T9 | GPIO 10 |
| 25 | G4 | T13 | B8 | GPIO 11 |
| 26 | G5 | B13 | T8 | GPIO 12 |
| 27 | R0 | T14 | B7 | GND |
| 28 | R1 | B14 | T7 | GPIO 13 |
| 29 | R2 | T15 | B6 | GPIO 14 |
| 30 | R3 | B15 | T6 | GPIO 1 |
| 31 | R4 | T16 | B5 | GPIO 2 |
| 32 | R5 | B16 | T5 | GPIO 42 |
| 33 | RESET | T17 | B4 | GPIO 48 |
| 34 | CS | B17 | T4 | GPIO 38 |
| 35 | SCL | T18 | B3 | GPIO 2 (shared with R4) |
| 36 | DCX | B18 | T3 | GND |
| 37 | SDA | T19 | B2 | GPIO 42 (shared with R5) |
| 38 | IM0 | B19 | T2 | **GND** |
| 39 | IM1 | T20 | B1 | **3V3** |
| 40 | IM2 | B20 | T1 | **GND** |

IM0/IM1/IM2 choose how the screen listens. If they are floating or wrong, it
ignores every startup command and stays black.

Keep wires under about 10 cm if you can, PCLK shortest. Connect all the grounds.

**VDD is 3.3 V maximum.** Measure the board's 3V3 pin before connecting the
screen. Never connect 5 V or the 6 V backlight supply to it.

## 3. Backlight

The backlight is an LED string: about **6.0 V at 100 mA, 125 mA maximum**. Control
the current, not just the voltage.

- **Bench supply:** limit the current to 100 mA first, then set 6.0 V.
- **Fixed 12 V supply:** put a **62 ohm, 1 W or larger** resistor in series with LED_A.
- **Everything from one USB-C cable:** use the driver board below.
- **In the car:** use a constant-current LED driver. Car voltage moves too much
  for a resistor. LED_K then goes to the driver, not to ground. See [SPEC.md](SPEC.md).

### Backlight from USB: Adafruit 6354 (TPS61169 board)

This is the same driver chip as the board spec. The whole test then runs from the dev board's
USB port, on a desk or from a car USB port.

| Adafruit 6354 | Connect to |
| --- | --- |
| IN | Dev board 5V pin |
| GND | Dev board GND |
| L+ | LED_A (display pin 2) |
| LED- | LED_K (display pin 1). **Do not also connect LED_K to GND** |
| PWM | GPIO 21 later. The display test does not drive it, so if the backlight stays off, connect it to 3V3 |

1. With the power off, set the current switches: **25 and 50 on, 100 and 200 off**. The board
   adds these to a fixed 25 mA, which makes 100 mA. Never turn on 100 or 200.
2. Plug in USB with the Adafruit board disconnected. Check that the 5V pin reads about 4.5 to
   5.25 V. Some dev boards need a solder pad (often marked IN-OUT) bridged before USB power
   reaches that pin.
3. Unplug USB before connecting or disconnecting the screen. With no screen attached, this
   driver's output can climb to about 39 V.

Do not feed a separate 3.2 V or 3.3 V supply into the dev board's 3V3 pin while USB is
connected. The dev board already makes that voltage.

The backlight works on its own. This is a normally black screen, so with the
backlight on and no data it looks very dark, with a faint glow in a dark room.

## 4. Upload

1. In Arduino IDE, open File > Preferences and add this Additional Boards Manager URL:
   `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
2. In Boards Manager, install **esp32 by Espressif Systems**, version **3.3.13**.
3. Open `firmware/display_test/display_test.ino`.
4. Set Board: **ESP32S3 Dev Module**, PSRAM: **OPI PSRAM**, Flash Size: **16MB**.
5. If you use the board's **USB** port rather than **UART/COM**, set
   USB CDC On Boot: **Enabled**.
6. Upload, then open Serial Monitor at 115200.

## 5. What you see tells us what is wrong

| Result | Look at |
| --- | --- |
| Serial says `no PSRAM` | The PSRAM setting, or the module is not an N16R8 |
| No glow at all | Backlight wiring or polarity |
| Glow, but never white in stage 1 | Pin 1 layout, VDD, RESET, CS, SCL, SDA, IM0-IM2, and VS/HS/PCLK/DE |
| White in stage 1, then black | Colour wires, DE or PCLK |
| Wrong colours | Swapped red, green or blue wires |
| Sparkles or a shifting picture | Long wires or weak grounds. Lower `PIXEL_CLOCK_HZ` to 12000000 |
| Colours, bars, then a sweeping needle | It works |

## 6. Pins kept for the car hardware

| Use | GPIO | Extra part needed |
| --- | --- | --- |
| CAN / OBD2 | 41 TX, 40 RX | 3.3 V CAN transceiver, such as SN65HVD230 |
| Analog sensors (I2C) | 39 SDA, 47 SCL | ADS1115 ADC boards, 4 inputs each |
| Backlight dimming | 21 | Driver with a PWM input |
| Spare | 45 | |

**Never connect a 5 V sensor or 12 V straight to an ESP32 or ADC pin.** Boost,
AFR, fuel and oil pressure senders usually output 0-5 V, and battery voltage
reaches 14 V or more with spikes. Each needs a voltage divider and protection.

## 7. First car test: AFR gauge into the ADS1115

Not tried yet. The wideband gauge's 0-5 V output goes through two resistors, then into input A1.

| From | To |
| --- | --- |
| ADS1115 VDD | Dev board 3V3. **Not 5V**, or its I2C lines go above the ESP32's limit |
| ADS1115 GND | Dev board GND |
| ADS1115 SDA, SCL | GPIO 39, GPIO 47 |
| ADS1115 ADDR | GND (address 0x48) |
| AFR 0-5 V wire | 10k resistor, then ADS1115 A1 |
| ADS1115 A1 | 15k resistor to GND, and 100 nF to GND |
| AFR gauge ground | ADS1115 GND |

1. Before connecting the AFR wire, measure it with the engine running. It must stay between 0 and
   5 V. Sellers list 0 V = 10 AFR and 5 V = 20 AFR, so 14.7 on the gauge should be about 2.35 V.
2. With the AFR wire connected, A1 must never read above 3.0 V.
3. The gauge program needs a saved car setup: chip 0, pin 1, `lambda`, divider 1.666667. With two
   equal resistors, such as 10k and 10k, the divider is 2.

CAN is not needed for this test.

## 8. K-line test circuit

Not tried yet. Gauge firmware 1.7.0 and later can read K-line, tested only against simulated cars. Chip: TLIN1027DRQ1 on a SOIC-8 to DIP
adapter. Do not use TJA1020 or TJA1021 "LIN" boards: they cut off K-line's slow start-up signal.

| From | To |
| --- | --- |
| OBD2 pin 16 (always 12 V) | 1 A fuse, then the plain end of a 1N4148 diode |
| Diode's striped end | Chip pin 7 (VSUP), 100 nF to GND, and one end of the 510 ohm, 0.5 W resistor |
| Other end of the 510 ohm | Chip pin 6 (LIN) and OBD2 pin 7 (K-line). 220 pF from here to GND is optional on the bench |
| OBD2 pin 4 or 5 | Dev board GND and chip pin 5 |
| Chip pin 2 (EN) | 3V3 through 4.7k |
| Chip pin 4 (TXD) | GPIO 41, with 4.7k to 3V3 |
| Chip pin 1 (RXD) | 4.7k to 3V3, and through 1k to GPIO 40 |
| Chip pins 3, 8 | nothing |

- This borrows the CAN pins, so unplug the CAN board. On this dev board GPIO 43 and 44, which the custom
  board uses for K-line, are taken by the USB-to-serial chip. The firmware uses 41 and 40 when USB CDC
  On Boot is **Disabled**, with CAN off in the setup.
- **Before connecting the ESP32 or OBD2 pin 7,** power the circuit and check that 12 V reaches only chip
  pin 7, chip pin 6, the 510 ohm resistor and the diode. Chip pins 1, 2 and 4 must never be above 3.3 V.
- There is no spike protection here. Test with the ignition on and the engine off.
- No scan tool may be connected at the same time.

If it does not connect, the gauge tool reports why:

| Message | Look at |
| --- | --- |
| `no-echo` | Chip has no 12 V or 3.3 V, or GPIO 40 and 41 are swapped or loose |
| `line-low` | K-line held low: missing 12 V to the 510 ohm, missing 4.7k on TXD, or a short |
| `busy` | Something else is talking, such as a scan tool |

## 9. Proof of concept running from the OBD2 plug

Not tried yet. The whole gauge runs from OBD2 pin 16, with no USB cable.

| From | To |
| --- | --- |
| OBD2 pin 16 | 2 A fuse close to the plug, then the 5 V module's VIN and the K-line circuit's diode |
| OBD2 pins 4 and 5 | 5 V module GND, dev board GND, K-line circuit ground |
| 5 V module VOUT | Dev board 5V pin, and IN on the Adafruit 6354 backlight board |
| OBD2 pin 7 | K-line circuit (section 8) |

- **5 V module:** Pololu D36V28F5, 5.3 to 50 V in, 5 V out. Add a 33 V two-way spike clamp, such as
  P6KE33CA, from the fused 12 V to ground.
- Set up the module alone first and check it gives 5 V.
- **Never connect USB and the 5 V module together.** Unplug OBD2 before plugging in a laptop.
- Pin 16 is always live. Unplug the gauge when you leave the car, or it will drain the battery.
- **Do not use the Adafruit Qualia ESP32-S3 board with this screen.** Its 40-pin socket has backlight
  positive on pin 1 and 3.3 V on pin 5. Ours has backlight negative on pin 1 and VDD on pin 3.

## Sources


- [Display datasheet](https://newhavendisplay.com/content/specs/NHD-2.1-480480AF-ASXP.pdf): pins, timing, voltages, interface selection
- [Adapter drawing](https://newhavendisplay.com/content/specs/Drawing-NHD-FFC40.pdf) and [product photos](https://newhavendisplay.com/40-pin-0-5mm-pitch-ffc-connector-breakout-board/): bottom contact, trace order
- [custom-gauge-firmware-21-round](https://github.com/matt448/custom-gauge-firmware-21-round): Newhaven's startup register values for this panel
