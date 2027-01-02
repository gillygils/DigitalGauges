# Board spec, draft 1

Status: a paper design from datasheets. The screen and dev board wiring has run on hardware
(measured by the Firmware chat). Nothing else here has been built or tested.
**[OPEN]** means not confirmed. Bench wiring for the first picture stays in [WIRING.md](WIRING.md).

## 1. The design in one picture

```
ADD-ON BOARD (car side)
Ign 12 V -> fuse -> spike clamp -> reverse protection -+-> 5 V buck -> link
                                                       +-> protected 5 V supply -> external sensors
Sensors, battery -> dividers -> 3x ADS1115 -> I2C -> link
OBD2 pins 6 / 14 -> CAN High / Low -> link

MAIN BOARD (behind the screen)
5 V from link or USB-C -> source select -+-> 3.2 V buck -> ESP32, screen VDD, CAN chip, link (ADCs)
                                         +-> backlight boost -> LED_A / LED_K
CAN High / Low -> CAN transceiver -> ESP32 GPIO 40 / 41
I2C -> ESP32 GPIO 39 / 47, light sensor, board temperature sensor
```

### Two boards

Car voltage, its heat and all car wiring stay on the add-on board. The main board only sees
5 V, so it also runs alone from USB-C on a desk.

**Link (decided):** the boards clip together with mezzanine connectors, with no cable. It carries
eight signals: 5 V, 3.2 V (for the ADCs), GND x2, CAN High, CAN Low, I2C SDA and I2C SCL.

- **[OPEN] Size and connector:** the owner wants a 50 mm round main board and a smaller second board, and
  finds the 40-pin BergStak pair too big. Proposed instead: a 1.27 mm pitch, 14-pin (2x7) header and socket.
  That fits the eight signals above plus K_TX, K_RX and L_EN, with three spare for more 5 V and ground. The pin order and the
  gap between boards are on hold until this is settled.
- Hold the boards with spacers and screws. The connector must not carry vibration.
- **Heat:** stacking puts the 5 V buck close to the ESP32 module and its 65 C limit. Place them at
  opposite edges and leave air gaps. **[OPEN]** Measure the temperature on the first boards.
- **Room on the back of the main board:** the link, ESP32, USB-C and perhaps the screen socket all
  share it. The ribbon, USB cable and antenna plug must fit within the board gap or at the edge.

### Building it

The owner buys the parts and solders the boards on a hot plate. For the layout:

- Put all surface-mount parts on **one side** of each board, the side facing the other board, so
  each board needs one pass. Order a solder paste stencil with each.
- Through-hole parts, such as the car wiring connector, can go on the outer side and are soldered
  by hand afterwards. The USB-C socket's metal tabs may need this too.
- **One PCB, three boards:** the main, add-on and light sensor boards are drawn on one sheet and made
  as one PCB, joined by small bridges that are cut off. Use separate net names for the add-on (A_GND, A_5V, A_3V2, A_SDA and so on), and
  run no copper across the bridges.
- With both boards' parts on the same face of that PCB, one hot plate pass does everything. One
  board is then **flipped over** onto the other, which mirrors it. Check that connector pins, screw
  holes and outline still line up, using a 1:1 paper print cut out and folded face to face.
- Use small break-off tabs (rows of tiny holes) for curved edges. Keep ceramic capacitors and
  connectors at least 5 mm from them, since bending can crack capacitors.
- **[OPEN]** Ask the PCB maker for the price first. Some charge extra for several designs on one PCB.
- Fit the two I2C pull-up resistors once, on the main board.
- Facing parts must fit together in the gap between the boards.
- The BOOT and RESET buttons, USB-C and rescue pads end up between the boards. Put USB-C at the edge.
  Make the buttons reachable from the edge too, or accept unclipping the boards to press them.
- Test each board alone before clipping them together: check 5 V on the add-on and 3.2 V on the
  main board before connecting the screen.

**Source select:** USB-C and the add-on both supply 5 V, so the main board needs a power
switch chip to stop one feeding the other. Suggested: TPS2116, with the car supply first. Its
divider (33k over 15k) keeps the car supply selected down to about 3.2 V, so a cranking dip does
not switch the gauge off.

### USB-C (decided)

The main board's USB-C data lines go straight to the ESP32-S3's own USB, with no USB-to-serial chip.

- D- to GPIO 19, D+ to GPIO 20, with static (ESD) protection.
- A separate 5.1k resistor from each of CC1 and CC2 to ground, so USB-C chargers supply 5 V.
- BOOT button (GPIO 0) and RESET button (EN). A crashing program may need BOOT held to upload.
- Test pads for GPIO 43 (TX), 44 (RX), 0, EN, 3.2 V and GND, so a USB-to-serial adapter with
  3.3 V signals can rescue the board.
- Firmware must be built with USB CDC On Boot enabled.
- **[OPEN]** Prove it before ordering: on the dev board's native USB port, upload several times,
  send a face, and reconnect after RESET. If it is unreliable, use a USB-to-serial chip instead.

### Screen ribbon socket

**[OPEN]** Which side it goes on. From the drawings, the ribbon's contacts are on the picture side
and the Molex 54104 is a top-contact socket. Once the ribbon folds behind the screen, that puts the
socket on the **back** of the main board, or needs a bottom-contact socket instead. Pin 1 may also
swap ends. Check with the real ribbon and a paper cut-out before drawing the board.

Three things to know first:

1. **Heat may be the hardest limit.** The N16R8 module is rated to only **65 C** ambient,
   lower than the screen's 70 C [1][2]. A dash in the sun could exceed both. Espressif
   allows 85 C if PSRAM error correction (ECC) is on, at the cost of 1/16 of the PSRAM.
   The screen's limit has no such workaround.
2. **3.3 V is the screen's maximum, not its target** [1]. A normal 3.3 V regulator can
   drift above it, so a custom board should run the shared rail at 3.2 V.
3. **The backlight negative wire changes in the car version.** On the bench LED_K goes to
   ground. With the driver below, it must go only to the driver.

## 2. Power

### Input protection

| Stage | Part | Why |
| --- | --- | --- |
| Fuse | 2 A, close to the 12 V source | Protects the car's wiring |
| Spike clamp | SMBJ33CA (two-way) | Ignores up to 33 V, limits short spikes to about 53 V [3] |
| Reverse polarity | SS2H10 diode, 100 V 2 A | Blocks a backwards battery, costs about 0.65 V [4] |

If the battery disconnects while the engine is charging ("load dump"), voltage jumps. TI
says alternator clamps typically hold it to 30 to 40 V, but 79 to 101 V without a clamp
[5]. This design targets the **clamped** case. Near 40 V the SMBJ33CA can start conducting,
so its energy rating needs checking. **[OPEN]** An older car, or one with a replacement
alternator, may need a cutoff circuit.

**[OPEN] Other people's cars:** if the gauge goes into cars we have not checked, assume some have no clamp
in the alternator. The input protection should then handle the unclamped case too.

### Regulators

| Rail | Part | Key facts | Estimated load |
| --- | --- | --- | --- |
| 5 V | LMR36015FSCQRNXRQ1, adjustable, 2.1 MHz | 4.2 to 60 V in, 66 V absolute max, 1.5 A, automotive grade [6] | 0.65 A peak |
| 3.2 V | TLV62569 | 2.5 to 5.5 V in, 2 A [7] | 0.7 A peak |
| 5 V sensors | TPS7B4250-Q1 | Made for off-board sensors, survives output shorts to battery or ground, 50 mA [8] | 30 mA limit |

- **5 V buck circuit:** based on the owner's RGB controller board, which uses the fixed 3.3 V
  version, LMR36015FSC3RNXRQ1. The adjustable one has the same pins. Set it to 5.0 V with 100k
  from output to FB and 24.9k from FB to ground. TI lists 2.2 uH, 2x 22 uF out, and 4.7 uF plus
  2x 220 nF in [6]. The coil should handle 2.8 A without saturating, and the
  input capacitors should be 100 V, X7R [6]. It is not known whether the RGB board has been tested.
- **5 V buck stock:** the version ending in RNXTQ1 is the same chip on a smaller reel. The RNXRQ1
  one was out of stock at JLCPCB and LCSC on 2026-12-30.
- **Do not use the fixed 3.3 V version for the screen.** It can reach 3.37 V [6], and the
  screen's limit is 3.3 V.
- **Reverse protection option:** the RGB board uses an LM74700-Q1, which wastes less power than
  the SS2H10 diode. **[OPEN]** Review that circuit before choosing.
- **3.2 V load:** Espressif asks for a supply of at least 0.5 A [2]. Add 36 mA for the
  screen and 60 mA for CAN [1][9], then margin.
- **Setting 3.2 V:** the TLV62569 reference is 2% accurate. With 0.1% resistors the rail
  stays at about 3.13 to 3.27 V, which suits the screen, ESP32, CAN chip and ADCs.
- **Sensor supply reference:** the TPS7B4250 copies whatever voltage is on its ADJ/EN pin [8].
  Connect that pin to the 5 V buck's output, so the sensors get the same 5 V.
- **Sensor supply heat:** dropping 14.4 V to 5 V at 50 mA would heat this small part by
  about 80 C, so plan for 30 mA. Its input limit is 45 V, below the clamp's 53 V. Put
  22 ohm and 10 uF ahead of it to soften short spikes. **[OPEN]** Simulate or test this.
- **Engine cranking:** 5 V holds down to roughly 6 V at the input. Deeper dips may dim the
  backlight or reset the gauge. **[OPEN]** Test on the car.

**Dev board version:** feed the dev board's 5V pin from a protected 12 V to 5 V automotive
module. The board makes its own 3.3 V, so measure that before connecting the screen. Do not
connect USB and external 5 V together until the board's schematic shows that is safe. **[OPEN]**

### Ignition power (decided)

The gauge runs from a **fused, ignition-switched 12 V wire**, so it is fully off when the
car is off. OBD2 carries data only, and its pin 16 (always live) stays unconnected. No sleep
mode is needed.

- **Seen on the test car:** the prototype restarted 2 or 3 times while cranking. It was powered
  from the car's USB port, which probably loses power while cranking. **[OPEN]** Confirm with OBD2 power.
- **On VWs,** terminal 15 is ignition power, while terminal 75 or X is switched off during cranking. Use 15.
- **Choosing the wire:** it must be live with the key on **and while cranking**. Many
  accessory circuits switch off during cranking, which would restart the gauge. Check with
  a multimeter. **[OPEN]** Depends on the vehicle.
- **Power disappears without warning** at key-off. Firmware should save settings when they
  change, not at shutdown.
- **CAN while unpowered:** the gauge stays connected to the car's CAN wires when off. The
  TCAN3413 is designed for this and draws at most 5 uA from each wire [9]. Not checked for the
  SN65HVD230 bench board.

## 3. Backlight driver

This supply is only for the LEDs, ribbon pins 1 and 2. The screen's electronics (pin 3, VDD)
use the 3.2 V rail and must never see 6 V.

The LEDs need 5.5 to 6.5 V at 100 mA, 75 to 125 mA allowed [1]. **TPS61169** boosts the
clean 5 V rail and controls the current directly, so car voltage changes do not reach
the backlight [10].

- Current = 0.204 V / sense resistor. **2.0 ohm, 1%** gives about 102 mA (93 to 111 mA
  across tolerances).
- Other parts: 4.7 uH coil (TI's examples are rated 1.9 A or more), 40 V Schottky diode,
  4.7 uF in, 1 to 4.7 uF out.
- **No screen connected:** the output can climb to about 39 V before the chip shuts off [10].
  Use a 50 V output capacitor, and never plug or unplug the ribbon with power on.
- GPIO 21 drives CTRL with PWM. Use 20 kHz; TI recommends 5 to 100 kHz. CTRL has its own
  pull-down, so the backlight stays off during startup.
- **LED_A** goes to the driver output. **LED_K** goes to the FB pin and sense resistor, **not
  to ground**. With the screen unpowered, check that LED_K and GND are not joined inside it. **[OPEN]**
- Check for a faint glow when "off", since a boost driver does not fully disconnect the LEDs.
  If it glows, add a switch in the 5 V feed. **[OPEN]**
- The datasheet has no brightness-versus-heat curve. Plan to dim when hot. **[OPEN]**

## 4. CAN / OBD2

| OBD2 pin | Signal | Goes to |
| --- | --- | --- |
| 4, 5 | Chassis ground, signal ground | Gauge ground, joined at one point |
| 6 | CAN High | Transceiver CANH |
| 14 | CAN Low | Transceiver CANL |
| 16 | Battery 12 V, always live | Not connected |

- **Transceiver: TCAN3413** for the car. It runs from 3.0 to 3.6 V, survives +/-58 V on the
  bus, and releases the bus if the firmware hangs while transmitting [9]. Tie its STB pin to ground.
- **SN65HVD230** is fine for the bench. Its bus pins are limited to -4 to +16 V [11], which
  leaves little margin in a car.
- **No 120 ohm resistor.** The car already has them, and the OBD standard forbids another in
  plugged-in equipment [12]. Many SN65HVD230 boards include one, so remove it.
- Keep the OBD2 cable under **5 m** [12]. The 2005 standard also calls for a small filter:
  100 ohm plus 560 pF from each CAN wire to ground. **[OPEN]** Check against the newer edition.
- US cars and light trucks from model year **2008** on must use CAN for OBD2 [13]. Older cars may need different hardware.
- The ESP32-S3 supports classic CAN only, not CAN FD [14]. Some newer cars also block or limit
  data at the port. **[OPEN]** Depends on the vehicle.
- Standard OBD2 data must be requested, so the gauge has to transmit, not just listen.

### K-line for older cars (decided)

The boards include K-line, because the owner wants fuel level from their VW (section 8) and expects
other people with older cars to use the gauge. K-line is a single 12 V wire on **OBD2 pin 7**, and the
CAN chip cannot read it. Before 2008 it was common on European, Asian and Chrysler cars. Most GM and Ford
cars of that time used J1850 instead, which this design does **not** read.

- **Chip:** TLIN1027DRQ1 (TI), on the add-on board. TI lists K-line support, and it has no timeout that
  would cut off K-line's slow start-up signal [16]. 4 to 36 V supply, 45 V absolute maximum, up to 20 kbit/s
  sending. It replaces the L9637D, whose original order codes are obsolete. **The pins are different.**

  | Pin | Connect to |
  | --- | --- |
  | 1 RXD | 4.7k pull-up to 3.2 V, then K_RX |
  | 2 EN | 4.7k to 3.2 V, as TI advises, not straight to 3.2 V |
  | 4 TXD | K_TX through 100 ohm, with a 4.7k pull-up to 3.2 V. **Needed:** without it the chip pulls the car's K-line low |
  | 5 GND | Ground |
  | 6 LIN | The K-line wire, with 220 pF, 100 V, to ground |
  | 7 VSUP | Protected 12 V, with 100 nF and 1 uF, both 100 V, to ground |
  | 3, 8 | Nothing |

  TI's layout drawing (figure 11-1) labels TXD as pin 5. That is a mistake: its pin table says pin 4.

- **Protection:** our clamp allows about 53 V, above this chip's 45 V, so its supply needs extra
  protection. **[OPEN]** Design that, and the K-line wire's spike protection.
- **Pull-up:** 510 ohm, 0.5 W or larger, from K-line to the chip's protected 12 V, through a diode so the
  gauge does not load the wire when off. **[OPEN]** Test it on a real K-line.
- **ESP32 pins (the Firmware chat agrees):** GPIO 44 to the chip's TXD, which
  rests high. GPIO 43 from its RXD through 1k. GPIO 43 prints messages at startup, so it must not be
  the pin that drives the car.
- **Rescue pads** share these pins. The chip is on the add-on board, so unclip that board before using them.
- **Link between boards:** two extra pins, K_TX and K_RX.
- **Safety rules:** off until the owner turns it on. Only read values, never log in, code, adapt or clear
  anything, because this car's cluster is also part of its immobilizer. Never use it with a scan tool connected.
- **Firmware:** needs standard OBD2 over K-line (ISO 9141-2, KWP2000) and VW's own KWP1281 for the cluster. Readings are slow, which is fine for fuel
  level but not for boost or RPM.
- **L-line (proposed option):** some cars may expect the slow start-up signal on a second wire, **L-line,
  OBD2 pin 15**. **[OPEN]** See whether the test cars have a contact there. Leave room for a second
  TLIN1027DRQ1, fitted only if a car needs it. TXD joins K_TX, RXD gets a 4.7k pull-up but goes nowhere
  else, and the bus pin goes to the car plug's spare pin 6 with its own 510 ohm and diode.
  - ISO 9141-2 wants L idle after the start-up signal (read by the Firmware chat). So **GPIO 45** drives
    the second chip's EN pin, called L_EN, with a 10k pull-down. EN low turns its sending off [16].
  - GPIO 45 must be low when the ESP32 starts. Nothing may pull it high.
  - The link between boards needs one more pin, for L_EN.
- **Test cars:** the owner reports that the 2002 GTI and a 2004 Camry both use K-line at the OBD2 plug,
  with no CAN there. So K-line is the first connection to get working. CAN stays for 2008 and newer cars.
- **Optional for the GTI: its internal CAN.** It may carry faster readings between the engine computer
  and cluster, and perhaps fuel level in message 0x320, byte 2, according to community notes for another
  VW platform. It would need a careful, short, listen-only tap. **[OPEN]** Not proven on this car.

### Car connectors on the add-on board

**Main plug:** Molex Micro-Fit 3.0. The owner chose the 4-pin 43650-0400. K-line needs a fifth wire, so
use the **6-pin** version: pins 1 to 4 as below, 5 for K-line (OBD2 pin 7), 6 spare
or L-line (OBD2 pin 15). Nothing else on the gauge uses this type, so
12 V cannot be plugged into a sensor or I2C socket by mistake.

| Pin | Wire |
| --- | --- |
| 1 | Ignition 12 V. The fuse goes in the wire, close to the 12 V source |
| 2 | Car ground |
| 3 | CAN High (from the car's internal CAN, or OBD2 pin 6 on newer cars) |
| 4 | CAN Low (from the car's internal CAN, or OBD2 pin 14 on newer cars) |

Twist the two CAN wires together. If the OBD2 ground wires are used, splice them into the pin 2 wire.

**Sensor plugs (suggested, not confirmed):** one 3-pin JST PA, S03B-PASK-2, per sensor, for 5 V, ground
and signal. The AFR gauge uses only ground and signal, so leave its 5 V pin empty. **[OPEN]** How many.

**[OPEN]** Check that the plugs fit the gap between the boards, or put them on the outer side or past the edge.

## 5. Sensor inputs

**ADC: three ADS1115 chips** on the add-on board, I2C addresses 0x48, 0x49 and 0x4A, powered
from the 3.2 V rail. That gives twelve inputs, and boards are easy to buy. Inputs must stay below the chip's supply + 0.3 V,
with fault current under 10 mA [15].

| Input | Signal | Top / bottom resistor | At the ADC |
| --- | --- | --- | --- |
| A0 | Boost, 0-5 V | 10k / 15k | 5.0 V becomes 3.00 V |
| A1 | AFR, 0-5 V | 10k / 15k | same |
| A2 | Fuel pressure, 0-5 V | 10k / 15k | same |
| A3 | Oil pressure, 0-5 V | 10k / 15k | same |
| B0 | Battery | 47k / 10k | 14.4 V becomes 2.53 V, reads to about 18 V |
| B1 | Sensor 5 V supply | 10k / 15k | Corrects sensors that scale with their supply |
| B2 | Oil temperature | Depends on sensor **[OPEN]** | |
| B3 | Coolant temperature, if OBD2 does not give it | Depends on sensor **[OPEN]** | |
| C0 to C3 | Spare | 10k / 15k | |

- **Boost sensor on order:** a generic 3-wire sensor (AliExpress 3256807564547543). Its supply
  voltage, output, range and pinout are unknown, so A0 above is not confirmed for it. Do not
  assume 5 V, and do not connect it to 12 V. **[OPEN]** Identify and measure it first.
- **AFR source:** the owner already has a 52 mm wideband gauge kit with an LSU 4.9 sensor fitted
  (sold as FHRHRY, Amazon B09N9CY37T), so no new controller is needed. Resellers list a 0-5 V
  output for 10-20 AFR, which suits A1. **[OPEN]** Find the output wire in its manual, then
  measure it against the gauge's own display before trusting the scale.
- **Temperature sensors** usually change resistance, so each needs a resistor matched to it.
- Use 0.1% resistors, and 100 nF from each ADC pin to ground. ADC range is +/-4.096 V.
- **Faults:** 16 V on a sensor wire pushes about 1 mA into the ADC pin, and 35 V about 3 mA.
  Both are under the 10 mA limit, though readings are wrong during the fault.
- **Extra clamp:** avoid the common BAT54S here. Its leakage climbs when hot and would shift
  readings. A low-leakage type such as BAV199 is a candidate. **[OPEN]** Datasheet not checked.
- Take the battery reading after the fuse but before the reverse diode. It measures the
  ignition wire, so it may read slightly below the battery itself.
- Run each sensor's ground back to the gauge. A ground picked up elsewhere, such as an AFR
  controller's, can shift the reading.
- **Two-wire resistance senders** (common for older oil gauges) do not output 0-5 V and need
  a different input circuit. **[OPEN]** Depends on your sensors.

## 6. Pins

Matches [board_pins.h](../firmware/display_test/board_pins.h). **This draft needs no pin changes.**

| Use | GPIO |
| --- | --- |
| VS, HS, PCLK, DE | 4, 5, 6, 7 |
| Blue B1 to B5 | 15, 16, 17, 18, 8 |
| Green G0 to G5 | 3, 46, 9, 10, 11, 12 |
| Red R1 to R5 | 13, 14, 1, 2, 42 |
| Screen RESET, CS | 48, 38 |
| Screen SCL, SDA (startup only) | 2, 42, shared with R4, R5 |
| CAN TX, RX | 41, 40 |
| I2C SDA, SCL | 39, 47 |
| Backlight PWM | 21 |
| L-line enable (optional) | 45, with a 10k pull-down. Must be low at power-up |
| Do not use | 26-32 flash, 33-37 PSRAM |
| USB-C data | 19 (D-), 20 (D+) |
| BOOT button | 0 |
| K-line TX, RX | 44, 43. Also the serial test pads, with the add-on board unclipped |

There is effectively **no spare pin**. Buttons or a buzzer would need an I2C expander chip.
An SD card is not practical, because an expander is too slow for it.

**Wanted extras, all on the existing I2C pins:** a light sensor for automatic dimming, which
must see cabin light but not the screen's glow (so a hole or light guide in the case, or its own
small board), and a board temperature sensor for dimming
when hot. **[OPEN]** Parts not chosen.

**Spare I2C socket on the main board:** a 4-pin socket (3.2 V, GND, SDA, SCL) near the edge. It
costs little and needs no new ESP32 pins. It lets one board serve:

- **Light sensor (decided):** a VEML7700 on its own small board, placed where it can see the cabin,
  joined by a short 4-wire JST SH cable. Both ends use the order GND, 3.2 V, SDA, SCL, so the cable
  must connect pin 1 to pin 1. Its net names are L_GND, L_3V2, L_SDA and L_SCL.
- **Idea, not decided:** a ring that turns around the screen to change faces, using magnets in the
  ring and a TMAG5273A1 magnetic sensor. **[OPEN]** Untested, and the firmware would need support.

### Antenna and radio noise

From the Testing and Selling Rules chat. Not legal advice; a test lab should confirm before any sale.

- **Antenna:** to stay within the module's FCC approval, use the same type Espressif certified (a
  monopole) with 2.33 dBi gain or less [2]. The Molex 146153-0200 suggested before is listed at 2.6 dBi, so
  **do not use it for units to be sold**. **[OPEN]** Choose a replacement, and ship it with the gauge.
- Keep the antenna outside any metal housing, or behind a plastic part. Plan for 20 cm from people.
- Leave room for a small label: model name and the module's FCC ID, on the outside of the housing.
- **Leave places on the boards, fitted only if tests show a need:** a choke and capacitors on the 12 V input,
  a choke on CAN, and filter spots on K-line, sensor wires and USB.
- **Series resistors on the screen wires,** near the ESP32: definitely on PCLK, ideally on all data lines. Start
  with 0 to 33 ohm. **[OPEN]** Check that the picture stays clean.
- Keep the loops of all three converters small, over an unbroken ground layer. The chosen 5 V buck already
  has spread spectrum, which lowers its noise peaks [6].

## 7. Parts list

Prices and stock have not been checked.

| Block | Dev board version | Custom PCB version |
| --- | --- | --- |
| Controller | Your N16R8 board | ESP32-S3-WROOM-**1U**-N16R8 (external antenna connector) |
| Antenna | On the dev board's module | 2.4 GHz monopole, 2.33 dBi or less, with a matching small coax plug (section 6) **[OPEN]** |
| Screen connection | NHD-FFC40 | 40-pin 0.5 mm connector, Molex 54104 series [1] |
| 12 V protection | Fuse, SMBJ33CA, SS2H10 | Same, or LM74700-Q1 in place of SS2H10 **[OPEN]** |
| 5 V | Automotive 12 V to 5 V module **[OPEN]** | LMR36015FSCQRNXRQ1 |
| Logic rail | Dev board's 3.3 V | TLV62569 at 3.2 V |
| Backlight | Adafruit 6354 (TPS61169 board), set to 100 mA | TPS61169, 2.0 ohm 1% |
| CAN | SN65HVD230 board, 120 ohm removed | TCAN3413 on the main board. Spike clamp (ESDCAN24-2BLY suggested) on the add-on, beside the car connector |
| ADC | 2x or 3x ADS1115 board | 3x ADS1115 |
| USB-C | On the dev board | Connector, 2x 5.1k, ESD protection **[OPEN]** |
| 5 V source select | Not needed | **[OPEN]** |
| Light and temperature sensors | **[OPEN]** | **[OPEN]** |
| Sensor 5 V | Fused 5 V, short test runs only | TPS7B4250-Q1 |
| Dividers | 0.1% 10k, 15k, 47k; 100 nF | Same |
| Car connection | OBD2 plug and cable (data), fused ignition wire (power) | Same |

Inductors, capacitors and connectors come with the schematic.

## 8. Questions that change the design

1. **Vehicle:** 2002 VW GTI 1.8T (confirmed). **[OPEN]** Whether the alternator is original.
2. **Sensors:** which do you own, with part numbers? If none yet, 0-5 V types fit this design.
3. **Build:** leaning straight to the two custom boards (section 1), ordered together with the
   owner's RGB controller board to share shipping. The screen's pin map already works on the dev board. Before ordering, also try
   the ADS1115 with the AFR gauge, and CAN on the car.
4. **Power: decided.** Ignition-switched wire, fully off with the car.

## Sources

Each was read for the values cited, except where noted. Loads, heat, tolerances and fault
currents are calculated from them.

1. [NHD-2.1-480480AF-ASXP](https://newhavendisplay.com/content/specs/NHD-2.1-480480AF-ASXP.pdf)
2. [ESP32-S3-WROOM-1 module](https://documentation.espressif.com/esp32-s3-wroom-1_wroom-1u_datasheet_en.pdf)
3. [Vishay SMBJ series](https://www.vishay.com/docs/88392/smbj.pdf)
4. [Vishay SS2H10](https://www.farnell.com/datasheets/64532.pdf) (distributor copy of an older revision)
5. [TI TIDUC41, battery input protection](https://www.ti.com/lit/ug/tiduc41/tiduc41.pdf)
6. [TI LMR36015-Q1](https://www.ti.com/lit/ds/symlink/lmr36015-q1.pdf)
7. [TI TLV62569](https://www.ti.com/lit/ds/symlink/tlv62569.pdf)
8. [TI TPS7B4250-Q1](https://www.ti.com/lit/ds/symlink/tps7b4250-q1.pdf)
9. [TI TCAN3413](https://www.ti.com/lit/ds/symlink/tcan3413.pdf)
10. [TI TPS61169](https://www.ti.com/lit/ds/symlink/tps61169.pdf)
11. [TI SN65HVD230](https://www.ti.com/lit/ds/symlink/sn65hvd230.pdf)
12. [ISO 15765-4:2005](https://law.resource.org/pub/us/cfr/ibr/inc/iso/iso.15765-4.2005.pdf), sections 8.4.2.3 and 8.4.3.1 (newer editions exist)
13. [40 CFR 86.1806-05](https://www.govinfo.gov/content/pkg/CFR-2012-title40-vol20/pdf/CFR-2012-title40-vol20-sec86-1806-05.pdf) and [California OBD II rule](https://arb.ca.gov/msprog/obdprog/1968.2_feb072006.pdf), section (g)(3.4)
14. [ESP32-S3 chip](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf)
15. [TI ADS1115](https://www.ti.com/lit/ds/symlink/ads1115.pdf)
16. [TI TLIN1027-Q1](https://www.ti.com/lit/ds/symlink/tlin1027-q1.pdf)

OBD2 pins 4, 5 and 16 come from general pinout references, not the paid SAE J1962 standard.
