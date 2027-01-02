# Main parts list, draft 1

For the two custom boards in [SPEC.md](SPEC.md). It is a shopping draft from datasheets.
Nothing here has been bought, built or tested.

- **Chosen:** decided in SPEC.md.
- **Suggested:** picked here because a datasheet supports it. Please confirm.
- **Open:** cannot be picked yet.

**Buying and building:** the owner will buy from Mouser and solder the boards by hand.
**Mouser stock is not checked**, because its site blocks automated visitors.

**Stock and price** below are from JLCPCB, one piece, in US dollars, seen 2026-12-30 or
2026-12-31. Use them only as a rough guide.

## Check these first at Mouser

| Part | Why |
| --- | --- |
| LMR36015FSCQRNXRQ1, 5 V converter | JLCPCB and LCSC had none. LMR36015FSCQRNXTQ1 is the same chip on a smaller reel [1] |
| TPS7B4250QDBVRQ1, sensor supply | JLCPCB had only 3 |

## Building the boards

The owner has a hot plate and can do full surface-mount soldering, so no part needs swapping for an
easier one. Order a solder paste stencil with each board.

- **Keep the surface-mount parts on one side of each board**, so each needs only one pass on the hot
  plate. On both boards that is the side facing the other board, where the mezzanine pair must be.
  The screen socket already belongs on that side of the main board.
- Check the combined height of parts that face each other against the 8 mm gap.
- Check for solder bridges on the screen socket, mezzanine pair, USB-C and TPS2116.

## Main board (behind the screen)

### Main parts

| What it does | Part number | Qty | Package | Status | Stock, price |
| --- | --- | --- | --- | --- | --- |
| The computer, with Wi-Fi and Bluetooth | ESP32-S3-WROOM-1U-N16R8 | 1 | Module, 18 x 19.2 mm | Chosen | 16,654, $5.84 |
| Makes 3.2 V from 5 V | TLV62569DBVR | 1 | SOT-23-5 | Chosen (suffix suggested) | 456,209, $0.08 |
| Powers the screen's LEDs only | TPS61169DCKR | 1 | SC-70-5 | Chosen | 987, $0.35 (LCSC only 5) |
| Talks to the car's CAN wires | TCAN3413DRBR (the version on the owner's schematic) | 1 | VSON-8 with a ground pad, 3 x 3 mm | Chosen | 6,587, $1.56 |
| Picks 5 V from the add-on board or USB | TPS2116DRLR | 1 | SOT-583, 8 pins | Suggested | 19,471, $0.38 |
| Screen ribbon socket | Molex 54104-4031 (0541044031) | 1 | 40 pins, 0.5 mm, 2 mm tall | Suggested | 4,890, $1.13 |
| USB-C socket | GCT USB4105-GF-A (same as the RGB board) | 1 | USB 2.0, surface mount | Chosen | 1,542, $1.12 |
| Protects USB from static | USBLC6-2SC6 (ST) | 1 | SOT-23-6 | Suggested | 44,786, $0.17 |
| Measures board temperature | TMP1075DGKR | 1 | VSSOP-8 | Suggested | 25,942, $0.38 |
| Socket for the light sensor's cable, or a ring sensor later | JST SM04B-SRSS-TB(LF)(SN) | 1 | 4 pins, 1 mm, side entry | Chosen | 50,991, $0.23 |
| Clips to the add-on board | Amphenol BergStak plug, 61083-044402LF | 1 | 40 pins, 0.8 mm, 21.8 x 6 mm | **On hold:** too big for a 50 mm board. A 12-pin, 1.27 mm header and socket is proposed | 2,256, $1.44 |
| BOOT and RESET buttons | XKB TS-1187A-B-A-B (on the owner's schematic) | 2 | 5.1 x 5.1 mm | Chosen | 1,058,059, $0.02 |
| Rescue pads: TX, RX, GPIO 0, EN, 3.2 V, GND | Bare copper, nothing to buy | 6 | - | Chosen | - |

### Supporting parts

| What it does | Value and part number | Qty | Package | Status | Stock, price |
| --- | --- | --- | --- | --- | --- |
| Coil for 3.2 V | 2.2 uH, Coilcraft XAL4020-222MEC | 1 | 4 x 4 mm | Suggested, used in TI's example [2] | 8,276, $1.48 |
| Coil for the backlight | 4.7 uH, Coilcraft LPS4018-472MRC | 1 | 4 x 4 mm | Suggested, on TI's list [3] | 5,398, $0.76 |
| Backlight diode | 40 V 0.5 A, MBR0540T1G | 1 | SOD-123 | Suggested | 208,103, $0.05 |
| Sets backlight to about 102 mA | 2.0 ohm 1%, KOA RK73H1JTTD2R00F | 1 | 0603 | Chosen | **0** at JLCPCB |
| Sets 3.2 V, top | 130k 0.1%, ERA-3AEB134V | 1 | 0603 | Chosen | 2,081, $0.12 |
| Sets 3.2 V, bottom | 30k 0.1%, ERA-3AEB303V | 1 | 0603 | Chosen | 4,147, $0.11 |
| Capacitors: 1 for the 3.2 V converter's input, 2 for the backlight driver (input and output) | 4.7 uF 50 V X7R, Murata GRM31CR71H475KA12L | 3 | 1206 | Suggested | 992,781, $0.08 |
| Capacitor: 3.2 V out | 22 uF 25 V X5R, Murata GRM21BR61E226ME44L | 1 | 0805 | Chosen | 53,253, $0.09 |
| Tells USB-C chargers to supply 5 V | 5.1k 0.5%, Susumu RR0816P-512-D (same as the RGB board) | 2 | 0603 | Chosen | 0, listed at $0.04 |
| Clean start-up for the ESP32 | 10k ERA-3ARB103V and 1 uF 25 V X7R GCM188R71E105KA64D, on EN [4] | 1 each | 0603 | Chosen | 741, $0.17 and 206,245, $0.03 |
| Steady power at the ESP32's 3V3 pin [4] | 22 uF GRM21BR61E226ME44L and 100 nF GRM188R72A104KA35D | 1 each | 0805, 0603 | Values from Espressif | 53,253, $0.09 and 193,944, $0.03 |
| Steady power beside the other chips | 100 nF GRM188R72A104KA35D: CAN chip 2, temperature sensor 1, screen VDD 1 | 4 | 0603 | Suggested, from their datasheets | 193,944, $0.03 |
| 5 V selector inputs, one each [6] | 1 uF 16 V X7R, KEMET C0603C105K4RACTU | 2 | 0603 | Chosen | 1,187, $0.09 |
| 5 V selector output | About 100 uF, Murata GRM32ER61A107ME20L (10 V) | 1 | 1210 | Suggested | 28,268, $0.44 |
| Pull-ups for the I2C wires, SDA and SCL | 4.7k 0.1%, ERA-3AEB472V | 2 | 0603 | Suggested | 4,463, $0.09 |
| Sets when the 5 V selector switches, about 3.2 V | 33k ERA-3AEB333V over **15k ERA-3AEB153V**, 0.1%, 0.1 W | 1 each | 0603 | 33k chosen, 15k suggested in place of 10k | 1,962, $0.09 and 13,578, $0.07 |

## Add-on board (car side)

### Main parts

| What it does | Part number | Qty | Package | Status | Stock, price |
| --- | --- | --- | --- | --- | --- |
| Absorbs voltage spikes | SMBJ33CA (Littelfuse) | 1 | SMB | Chosen, recheck once vehicle is known | 18,060, $0.24 |
| Blocks a backwards battery | SS2H10-E3/52T (Vishay) | 1 | SMB | **Open:** this or the RGB board's LM74700 circuit | 3,069, $0.20 |
| Makes 5 V from car 12 V | LMR36015FSCQRNXRQ1 | 1 | VQFN-12, 2 x 3 mm | Chosen | **0**, listed at $5.62 |
| Protected 5 V for sensors | TPS7B4250QDBVRQ1 | 1 | SOT-23-5 | Chosen | **3**, $1.28 |
| Reads the sensors, 4 inputs each | ADS1115IDGSR | 3 | VSSOP-10 | Chosen | 27,355, $1.18 |
| Protects the CAN wires from spikes | ESDCAN24-2BLY (ST) | 1 | SOT-23 | Suggested, vehicle unknown | 14,688, $0.18 |
| Clips to the main board | Amphenol BergStak socket, 61082-041402LF | 1 | 40 pins, 0.8 mm, 21.8 x 6 mm | **On hold:** too big for a 50 mm board. A 12-pin, 1.27 mm header and socket is proposed | 921, $1.26 |
| Main car connector: 12 V, ground, CAN High, CAN Low, K-line, spare | Molex Micro-Fit 3.0, 43650-0600 | 1 | 6 pins, 3 mm, 21.65 mm wide, side entry, through-hole | Chosen type, 6 pins needed for K-line | 237, $1.00 |
| Talks to older cars over K-line | TLIN1027DRQ1 (TI) | 1 | SO-8 | Chosen | 162, $1.20 |
| Sensor connectors: 5 V, ground, signal | JST PA, S03B-PASK-2(LF)(SN) | One per sensor | 3 pins, 2 mm, side entry, through-hole | Suggested, count **open** | 11,063, $0.17 |
| Extra clamps on sensor inputs | BAV199 is a candidate | - | SOT-23 | **Open:** see SPEC.md | 67,560 (Nexperia), $0.03 |

### Supporting parts

| What it does | Value and part number | Qty | Package | Status | Stock, price |
| --- | --- | --- | --- | --- | --- |
| Coil for 5 V | 2.2 uH, Coilcraft XAL4020-222MEC (same as main board) | 1 | 4 x 4 mm | Suggested | 8,276, $1.48 |
| 5 V converter input | 4.7 uF 100 V X7R, 12101C475K4T2A | 1 | 1210 | Chosen | 499, $1.13 |
| 5 V converter input, close to chip | 220 nF 100 V X7R, Murata GRM21AR72A224KAC5L | 2 | 0805 | Suggested | 848, $0.13 |
| 5 V converter output | 22 uF 25 V X5R, Murata GRM21BR61E226ME44L | **3** | 0805 | Part chosen, third one suggested | 53,253, $0.09 |
| Sets 5.0 V | 100k RK73H1JTTD1003F over 24.9k RK73H1JTTD2492F, 1% | 1 each | 0603 | Values chosen, parts suggested | 27,686 and 0, $0.01 |
| Small capacitors the 5 V converter needs [1] | 1 uF GCM188R71E105KA64D, 100 nF GRM188R72A104KA35D, 20 pF GRM1885C1H200JA01D | 1 each | 0603 | Values from TI, parts suggested | In stock, $0.03 or less |
| Softens spikes into the sensor supply | 22 ohm (part and rating open) and 10 uF 50 V X7R, Murata GRM32ER71H106KA12L | 1 each | Resistor open, capacitor 1210 | Values chosen, still to be tested | Capacitor 105,327, $0.22 |
| Sensor supply output | 2.2 uF 25 V X7R, Murata GRM21BR71E225KA73L, 1 to 50 uF allowed [5] | 1 | 0805 | Suggested | 0, listed at $0.08 |
| Sensor dividers, 10k | 0.1%, ERA-3AEB103V | 10 | 0603 | Chosen (part suggested) | 55,092, $0.12 |
| Sensor dividers, 15k | 0.1%, ERA-3AEB153V | 9 | 0603 | Chosen (part suggested) | 13,578, $0.07 |
| Battery divider, 47k | 0.1%, ERA-3AEB473V | 1 | 0603 | Chosen (part suggested) | 3,902, $0.10 |
| Smooths each sensor input | 100 nF 100 V X7R, Murata GRM188R72A104KA35D | 12 | 0603 | Chosen (part suggested) | 193,944, $0.03 |
| K-line pull-ups on the chip's RXD, TXD and EN | 4.7k 0.1%, ERA-3AEB472V | 3 | 0603 | Chosen value | 4,463, $0.09 |
| In series with the K-line chip's TXD | 100 ohm, RK73H1JTTD1000F | 1 | 0603 | Chosen value | 120,178, under $0.01 |
| Filters the K-line wire | 220 pF 100 V C0G, GRM1885C2A221JA01D | 1 | 0603 | Chosen value | 0. CC0603JRNPO0BN221 matches, 7,894, $0.01 |
| K-line pull-up to protected 12 V | 510 ohm 0.66 W, ERJ-P08F5100V | 1 | 1206 | Suggested. It can reach about 0.4 W | 0 |
| Stops the gauge loading the K-line when off | 100 V diode, 1N4148W-7-F, in series with the 510 ohm | 1 | SOD-123 | Suggested | 84,628, $0.03 |
| Steady power at the K-line chip | 100 nF 100 V, GRM188R72A104KA35D, and 1 uF 100 V X7R, CC1206KKX7R0BB105 | 1 each | 0603, 1206 | Chosen values | 193,944, $0.03 and 115,570, $0.07 |
| Spike protection for the K-line chip and wire | - | - | - | **Open:** must stay below the chip's 45 V limit | - |

**L-line, optional:** proposed room for a second TLIN1027DRQ1, left unfitted unless a car needs it. It uses
the same small parts again, except the 100 ohm, plus a 10k pull-down. None are in the Mouser file.

Divider quantities cover four 0-5 V inputs, the sensor supply check, the battery and four spares.
The two temperature inputs need resistors matched to their sensors, so those are open.

## Light sensor board (small, on a cable)

Decided by the owner: the light sensor gets its own small board, placed where it can see the cabin. It
is made on the same PCB as the other two and cut off.

| What it does | Part number | Qty | Package | Status | Stock, price |
| --- | --- | --- | --- | --- | --- |
| Measures light from straight above the board | VEML7700-TT, the top view version [10] | 1 | 6.8 mm long, top view footprint | Chosen: the board sits flat, facing the cabin | 2,391, $1.20 |
| Steady power | 100 nF GRM188R72A104KA35D | 1 | 0603 | Chosen | 193,944, $0.03 |
| Cable socket | JST SM04B-SRSS-TB(LF)(SN) | 1 | 4 pins, 1 mm, side entry | Chosen | 50,991, $0.23 |

## Off the boards

| What it does | Part number | Qty | Status | Stock, price |
| --- | --- | --- | --- | --- |
| Screen | Newhaven NHD-2.1-480480AF-ASXP | 1 | Chosen | Not at JLCPCB. Others not checked |
| Wi-Fi antenna: 2.4 GHz **monopole**, 2.33 dBi or less, U.FL or MHF I plug | - | 1 | **Open**, see the antenna section | - |
| Fuse | 2 A MINI blade, Littelfuse 0297002.WXNV | 1 | Rating chosen, part suggested | 1,546, $0.11 |
| Fuse holder, in-line, for a MINI blade fuse | - | 1 | Open | Not checked |
| Spacers and screws to hold the boards together | 8 mm tall spacers | 3 or 4 | Suggested, screw size open | Not checked |
| Cable from the main board to the light sensor | 4-wire JST SH, 1 mm, plug on both ends, pin 1 to pin 1 (sold as Qwiic or STEMMA QT) | 1 | Suggested, length depends on the case | Not checked |
| Plug for the main car connector | Molex 43645-0600, with 5 crimp pins, 43030-0007 for 20 to 24 AWG wire | 1 | Chosen type | 1,912, $0.19 for the plug |
| OBD2 cable, for data only | 16-pin male plug to loose wires. Uses pins 4, 5, 6 and 14 | 1 | Open: length and plug shape depend on the car | Not checked |
| AFR | Existing gauge | - | Already owned | - |
| Boost sensor | On order, details unknown | 1 | **Open. Do not connect it to 12 V** | - |
| Fuel and oil pressure sensors | 0-5 V types fit this design | - | Open | - |
| Oil and coolant temperature sensors | - | - | Open | - |

## Why these were suggested

- **5 V source select, TPS2116:** it switches between two supplies, blocks current flowing back
  when the output is higher, and carries 2.5 A, against under 1 A here [6]. A diode would waste
  more voltage. Add-on 5 V goes to VIN1 and USB to VIN2, so the car supply wins when both are
  present. TI suggests about 100 uF on its output if back-flow is expected.
- **USB-C socket:** the owner's choice, to match the RGB board. It carries USB 2.0 data, which is
  all the ESP32-S3 has, and JLCPCB lists it for -40 to +85 C.
- **3.2 V output capacitor:** TI allows 10 to 47 uF here and marks 22 uF as the standard value with a
  2.2 uH coil [2]. The 4.7 uF and 220 nF pair in TI's LMR36015 circuit is for that chip's **input** [1].
- **5 V output capacitors:** TI's table asks for 2x 22 uF and prefers X7R [1]. The chosen part is a small
  X5R, and small X5R parts lose capacity at 5 V, so a third one is suggested.
- **USB static protection, USBLC6-2SC6:** one part covers both data wires and the 5 V pin [7].
- **CAN protection, ESDCAN24-2BLY:** it goes on the add-on board, next to the car connector,
  because TI says to stop spikes where the wires enter [9]. It is automotive grade. It ignores up
  to 24 V and limits spikes to about 43 V, below the CAN chip's 58 V limit [8][9]. A 24 V truck would need another look.
- **Board link, BergStak mezzanine pair:** this pair holds the boards **8 mm** apart [13]. The
  tallest known part is the ESP32 module at 3.1 mm, plus its antenna plug. Its housing stops it
  being plugged in backwards, and it is rated 0.8 A per pin from -40 to +125 C [14].
  Only 8 signals are needed, so share 5 V, 3.2 V and ground across several pins each.
  - Do not rely on the connector to hold the boards. Use spacers and screws against vibration.
  - If 8 mm is too tight, socket 61082-042402LF with the same plug gives 12 mm (1,906 in stock,
    $1.41). Decide before the boards are drawn.
  - Stacking puts the 5 V converter's heat close to the ESP32, which is limited to 65 C. Keep the
    two well apart and let air through.
- **Light sensor, VEML7700:** works at 3.2 V and from -25 to +85 C [10]. It uses the existing I2C
  pins. **It cannot see cabin light from behind the screen**, so it needs a hole or light guide in
  the case, or its own small board.
- **Temperature sensor, TMP1075:** accurate to 1 C from -40 to 110 C [11]. Its default address
  clashes with the first ADS1115, so set A2 low, A1 high, A0 high for address 0x4B.
- **Coils:** the 5 V converter's peak limit is up to 2.8 A [1], and JLCPCB lists the XAL4020 coil at
  5.6 A saturation, so one coil type serves both converters.
- **Setting 3.2 V:** 0.6 V x (1 + 130k / 30k) = 3.20 V.

### Antenna connector (confirmed)

Espressif says the 1U module has a **first generation** small coax connector that fits these
three plugs [4]: **Hirose U.FL, I-PEX MHF I, or Amphenol AMC**. Shops often call it "IPEX1".
Do not buy IPEX3, IPEX4, MHF III or MHF 4 plugs, which are smaller.

**Choosing the antenna (open).** Espressif certified this module with a monopole antenna, material code
TFPD05H08750011, at 2.33 dBi [4]. The Testing and Selling Rules chat says a replacement in units for sale
should be the same type with equal or lower gain. Checked on 2027-01-02:

| Candidate | Type | Gain | Result |
| --- | --- | --- | --- |
| Molex 146153-0200, suggested earlier | Dipole | 2.6 dBi listed | Not for units to be sold |
| Kinghelm KH-FPC2.4G-1.13IPEX1-120mm-F078 | Not stated in the text read | 2 +/- 1 dBi in its datasheet | No, it can reach 3 dBi |
| TE / Linx ANT-2.4-WRT-MON-UFL, panel mount, 216 mm cable | Monopole | 0.8 dBi in one datasheet copy, 2.7 dBi at two shops | Promising, **gain must be confirmed** in TE's current datasheet. Needs a ground plane |
| The certified antenna itself | Monopole | 2.33 dBi | Best answer. No shop found, so ask Espressif who supplies it |

The TE figures come from a search summary, because TE's site is not open to this workspace. For one
gauge for the owner's own bench testing, any antenna with the right plug will show whether Wi-Fi works.

### Screen connector: which side the contacts are on

- The screen's drawing shows the ribbon's metal contacts on the **same side as the picture** [12].
- The Molex 54104 is a **top contact** socket: the ribbon's contacts face away from the board.
- When the ribbon folds back behind the screen, its contacts end up facing the **back**.

So the 54104 fits if it is on the **back of the main board**, facing away from the screen. If
it must go on the side facing the screen, a **bottom contact** socket is needed instead. This is
worked out from the drawing, so try it with the real ribbon or a paper cut-out before ordering.
Pin 1 can also end up at the opposite end, so check it at the same time.

Newhaven names two versions, 54104-4031 and 54104-4096. The first has gold contacts.

## Idea: a version with a turning ring

Not decided. A ring around the screen would change the face. No bare ring part that fits
around this screen was found, so the ring itself would be custom or 3D printed.

| Way to sense the ring | Part | Extra GPIO | Stock, price | Notes |
| --- | --- | --- | --- | --- |
| **Suggested:** magnets in the ring, one sensor on the main board | TMAG5273A1QDBVR, SOT-23-6 | **0**, uses the I2C pins | 19,327, $3.00 | Nothing touches, so nothing wears out. Clicks need extra magnets or a spring |
| Ready-made ring encoder behind the screen | Alps EC50A0920404 | 2, or 0 with an I2C expander chip | 119, $4.96 | Has 18 real clicks. Its hole is 37 mm, so the ring must wrap around from behind |

- **Sensor fit:** it runs from 1.7 to 3.6 V and -40 to +125 C, and its address is 0x35, which clashes
  with nothing here [15]. With magnets alternating north and south, it can tell direction as well as
  movement. TI covers sensing from beside a magnet. A ring of many magnets still has to be tested.
- **Ring size:** the screen is 58.2 mm wide, but the corners by its ribbon reach about 35.8 mm from
  the centre of the picture. A ring turning around the whole screen needs a hole of **at least 73 mm**.
  A ring sitting in front of the screen can be smaller. Calculated from the drawing [12].
- **One board for both versions:** put the sensor near the edge of the main board, or add a 4-pin I2C
  socket, and leave it unfitted when there is no ring.

## Main board wiring

Draft net list for the schematic, from datasheets and
[board_pins.h](../firmware/display_test/board_pins.h). Not built or tested. Nets with the same
name connect. Part labels such as U5 and R7 are from the owner's schematic. "-" means leave it unconnected.

### Power

| Part | Pin | Net |
| --- | --- | --- |
| **U5** TPS2116 | 1 GND | GND |
| | 2 and 7 VOUT | 5V, with 100 uF to GND |
| | 3 VIN1 | CAR_5V, with 1 uF to GND |
| | 4 PR1 | PR1: R6 (33k) to CAR_5V, R7 (**15k**) to GND |
| | 5 MODE | CAR_5V |
| | 6 VIN2 | USB_5V, with 1 uF to GND |
| | 8 ST | - |
| **U2** TLV62569 | 1 EN and 4 VIN | 5V, with 4.7 uF to GND |
| | 2 GND | GND |
| | 3 SW | One end of the 2.2 uH coil. Its other end is 3.2V, with 22 uF to GND |
| | 5 FB | FB_3V2: R2 (130k) to 3.2V, R3 (30k) to GND |
| **U3** TPS61169 | 1 SW | BL_SW: L1 (4.7 uH) to 5V, and D3's anode |
| | 2 GND | GND |
| | 3 FB | LED_K, with R1 (2 ohm) to GND |
| | 4 CTRL | BL_PWM |
| | 5 VIN | 5V, with 4.7 uF to GND |
| **D3** MBR0540 | Cathode (the bar) | LED_A, with 4.7 uF 50 V to GND |

R7 changed from 10k to 15k. With 10k the selector dropped the car's 5 V below about 4.3 V, so a dip
while cranking could switch the gauge off with no USB connected. With 15k it holds on to about 3.2 V.

### USB

| Part | Pin | Net |
| --- | --- | --- |
| **USB1** | A4, A9, B4, B9 VBUS | USB_5V |
| | A1, A12, B1, B12 GND and the EH shell pins | GND |
| | A5 CC1 | R4 (5.1k) to GND |
| | B5 CC2 | R5 (5.1k) to GND. Keep it separate from CC1 |
| | A6 DP1 and B6 DP2 | USB_DP |
| | A7 DN1 and B7 DN2 | USB_DN |
| | A8 and B8 SBU | - |
| **D1** USBLC6 | 1 and 6 | USB_DP |
| | 3 and 4 | USB_DN |
| | 2 | GND |
| | 5 | USB_5V |

### ESP32 (U1)

| Pin | Net | Pin | Net |
| --- | --- | --- | --- |
| 1, 40, 41 GND | GND | 21 IO13 | R1_LCD |
| 2 3V3 | 3.2V, with 22 uF and 100 nF to GND | 22 IO14 | R2_LCD |
| 3 EN | EN: R8 to 3.2V, C5 to GND, RESET button | 23 IO21 | BL_PWM |
| 4 IO4 | LCD_VS | 24 IO47 | SCL |
| 5 IO5 | LCD_HS | 25 IO48 | LCD_RST |
| 6 IO6 | LCD_PCLK | 26 IO45 | - |
| 7 IO7 | LCD_DE | 27 IO0 | BOOT |
| 8 IO15 | B1_LCD | 28, 29, 30 IO35 to IO37 | - |
| 9 IO16 | B2_LCD | 31 IO38 | LCD_CS |
| 10 IO17 | B3_LCD | 32 IO39 | SDA |
| 11 IO18 | B4_LCD | 33 IO40 | CAN_RX |
| 12 IO8 | B5_LCD | 34 IO41 | CAN_TX |
| 13 IO19 | USB_DN | 35 IO42 | R5_LCD |
| 14 IO20 | USB_DP | 36 RXD0 | K_TX, and the RX test pad |
| 15 IO3 | G0_LCD | 37 TXD0 | 1k (RK73H1JTTD1001F) to K_RX, and the TX test pad on the ESP32 side |
| 16 IO46 | G1_LCD | 38 IO2 | R4_LCD |
| 17 IO9 | G2_LCD | 39 IO1 | R3_LCD |
| 18 IO10 | G3_LCD | | |
| 19 IO11 | G4_LCD | | |
| 20 IO12 | G5_LCD | | |

- **BOOT button (SW1):** one side to BOOT, the other to GND.
- **RESET button (SW2):** one side to EN, the other to GND.
- On the TS-1187A, use the diagonal pins: **1 for the signal, 4 for GND**. Its drawing shows 1 and 2
  joined inside, and 3 and 4 joined, so diagonal pins are always on opposite sides of the switch.
- **Rescue pads:** TX (pin 37), RX (pin 36), BOOT, EN, 3.2V and GND. Label each one on the board.

### Sensors and CAN

| Part | Pin | Net |
| --- | --- | --- |
| **R9, R10** (4.7k) | - | SCL to 3.2V, SDA to 3.2V |
| **Light sensor socket** | 1 | GND |
| | 2 | 3.2V |
| | 3 | SDA |
| | 4 | SCL |
| | Metal tabs | GND |
| **TMP1075** | 1 SDA, 2 SCL | SDA, SCL. No more pull-ups |
| | 3 ALERT | - |
| | 4 GND and 5 A2 | GND |
| | 6 A1, 7 A0 and 8 V+ | 3.2V, with 100 nF to GND |
| **U4** TCAN3413 | 1 TXD | CAN_TX |
| | 2 GND, 8 STB and 9 PAD | GND |
| | 3 VCC and 5 VIO | 3.2V, with 100 nF to GND at each pin |
| | 4 RXD | CAN_RX |
| | 6 CANL, 7 CANH | CANL, CANH |

### Light sensor board

Its nets have their own names, so this board stays separate from the main board on the shared schematic.

| Part | Pin | Net |
| --- | --- | --- |
| **Socket** | 1 and the metal tabs | L_GND |
| | 2 | L_3V2 |
| | 3 | L_SDA |
| | 4 | L_SCL |
| **LED1** VEML7700 | 1 SCL | L_SCL |
| | 2 VDD | L_3V2, with C14 (100 nF) to L_GND |
| | 3 GND | L_GND |
| | 4 SDA | L_SDA |

The cable must join pin 1 to pin 1. Check it with a multimeter before connecting power.

### Screen socket (FPC1)

These are the **ribbon's** pin numbers. Check them against the socket first, as explained below.

| Ribbon pin | Net | Ribbon pin | Net |
| --- | --- | --- | --- |
| 1 LED_K | LED_K, **not GND** | 21 G0 | G0_LCD |
| 2 LED_A | LED_A | 22 G1 | G1_LCD |
| 3 VDD | 3.2V, with 100 nF to GND | 23 G2 | G2_LCD |
| 4, 7, 10 GND | GND | 24 G3 | G3_LCD |
| 5, 6, 8, 9 | - | 25 G4 | G4_LCD |
| 11 VS | LCD_VS | 26 G5 | G5_LCD |
| 12 HS | LCD_HS | 27 R0 | GND |
| 13 PCLK | LCD_PCLK | 28 R1 | R1_LCD |
| 14 DE | LCD_DE | 29 R2 | R2_LCD |
| 15 B0 | GND | 30 R3 | R3_LCD |
| 16 B1 | B1_LCD | 31 R4 and 35 SCL | R4_LCD |
| 17 B2 | B2_LCD | 32 R5 and 37 SDA | R5_LCD |
| 18 B3 | B3_LCD | 33 RESET | LCD_RST |
| 19 B4 | B4_LCD | 34 CS | LCD_CS |
| 20 B5 | B5_LCD | 36 DCX, 38 IM0, 40 IM2 | GND |
| Socket tabs 41, 42 | GND | 39 IM1 | 3.2V |

**Pin 1 check, before the board is ordered.** Look at the back of the main board, with the socket's
opening facing down and the ribbon folded up behind the screen. Ribbon pin 1 should then be on the
**right**. If the footprint's pin 1 is on the left, the order is reversed: ribbon pin 1 goes to socket
pin 40, 2 to 39, and so on. This is worked out from the screen's drawing [12], so confirm it with the
real ribbon.

### Optional parts against radio noise

Requested in SPEC.md section 6. Draw the places now. Fit the filter parts only if tests show a need.

| Where | What to draw | Fit at first |
| --- | --- | --- |
| Screen wires, close to the ESP32 | A resistor in line with PCLK, and ideally VS, HS, DE and all 16 colour wires | 0 to 33 ohm. Start with 22 ohm, and check the picture |
| 12 V input, after the fuse wire | A coil in line, with a capacitor to A_GND on each side | 0 ohm link in place of the coil, no capacitors |
| CAN, between the car plug and the link | A common-mode choke across A_CANH and A_CANL | Two 0 ohm links |
| K-line, L-line and each sensor signal | A filter bead in line, beside the plug | 0 ohm link |
| USB data, between the socket and D1 | A common-mode choke across USB_DP and USB_DN | Two 0 ohm links |

A part in line splits a net in two, so each side needs its own name. For PCLK, use LCD_PCLK_ESP from
ESP32 pin 6 to the resistor, and LCD_PCLK from the resistor to the screen. Filter part numbers are open.
The 20 screen wires fit in five 4-resistor packs, such as Yageo YC124-JR-0722RL (22 ohm, 0402 x4; 27,605 in
stock, $0.01), which take far less room than 20 single resistors.

### Main car connector (add-on board)

| Pin | Net |
| --- | --- |
| 1 | A_12V_IN, the ignition wire after its fuse |
| 2 | A_GND |
| 3 | A_CANH, with the spike protection D2 right beside the connector |
| 4 | A_CANL, same |
| 5 | A_KLINE, OBD2 pin 7 |
| 6 | Spare, or A_LLINE if the optional L-line chip is included |

### K-line chip (add-on board)

Pins checked against TI's datasheet [16].

| TLIN1027 pin | Net |
| --- | --- |
| 1 RXD | A_K_RX, with 4.7k to A_3V2 |
| 2 EN | 4.7k to A_3V2, not straight to it |
| 4 TXD | 4.7k to A_3V2 at the pin, then 100 ohm to A_K_TX. The 4.7k is needed, or the chip holds the car's K-line low |
| 5 GND | A_GND |
| 6 LIN | A_KLINE, with 220 pF to A_GND. Also the bar end of the diode, whose other end goes through 510 ohm to VSUP |
| 7 VSUP | Protected 12 V, below 45 V, with 100 nF and 1 uF to A_GND. **Protection open** |
| 3, 8 | No connect |

TI's layout picture labels TXD as pin 5. Its pin table says pin 4, and pin 5 is ground.

**Optional L-line chip, proposed and not fitted:** wire a second TLIN1027 the same way, except TXD goes to
the first chip's TXD net, RXD has only its 4.7k, EN goes to A_L_EN with 10k to A_GND and no pull-up, and LIN goes
to A_LLINE on car plug pin 6 (OBD2 pin 15). L_EN comes from ESP32 pin 26 (IO45). Nothing may pull IO45 high.

It is a different type from every other connector, so nobody can plug 12 V into a sensor or I2C socket
by mistake. Listings put it about 5.6 mm tall, so keep tall main board parts away from it. Check
Molex's drawing before layout.

### Mezzanine connector (FPC2): on hold, do not draw

The owner wants a smaller connector, and K_TX, K_RX and perhaps L_EN
must be added. 14 pins would leave enough grounds. This table will be replaced.

A suggested order. Amphenol's drawings show pin 1 meeting pin 1 [13], but confirm it on the real pair.

| Pins | Main board net | Add-on board net |
| --- | --- | --- |
| 1 to 6 | CAR_5V | A_5V |
| 7, 8 | - | - |
| 9 to 14 | GND | A_GND |
| 15 to 18 | 3.2V | A_3V2 |
| 19 to 22 | GND | A_GND |
| 23 | SDA | A_SDA |
| 24, 25 | GND | A_GND |
| 26 | SCL | A_SCL |
| 27 to 30 | GND | A_GND |
| 31 | CANH | A_CANH |
| 32 | GND | A_GND |
| 33 | CANL | A_CANL |
| 34 to 40 | GND | A_GND |

## Left out on purpose

These wait for the schematic: the small capacitors beside the add-on board's ADCs, the CAN filter, and any ferrite beads, indicator lights and mounting hardware.

## Sources

1. [TI LMR36015-Q1](https://www.ti.com/lit/ds/symlink/lmr36015-q1.pdf)
2. [TI TLV62569](https://www.ti.com/lit/ds/symlink/tlv62569.pdf)
3. [TI TPS61169](https://www.ti.com/lit/ds/symlink/tps61169.pdf)
4. [ESP32-S3-WROOM-1U, version 1.8](https://documentation.espressif.com/esp32-s3-wroom-1_wroom-1u_datasheet_en.pdf), chapter 10 (antenna) and the peripheral schematic notes (EN)
5. [TI TPS7B4250-Q1](https://www.ti.com/lit/ds/symlink/tps7b4250-q1.pdf)
6. [TI TPS2116](https://www.ti.com/lit/ds/symlink/tps2116.pdf)
7. [ST USBLC6-2](https://www.lcsc.com/product-detail/C7519.html) (LCSC copy)
8. [ST ESDCAN24-2BLY](https://www.lcsc.com/product-detail/C246766.html) (LCSC copy)
9. [TI TCAN3413](https://www.ti.com/lit/ds/symlink/tcan3413.pdf)
10. [Vishay VEML7700](https://www.lcsc.com/product-detail/C504893.html) (LCSC copy)
11. [TI TMP1075](https://www.ti.com/lit/ds/symlink/tmp1075.pdf)
12. [Newhaven NHD-2.1-480480AF-ASXP](https://newhavendisplay.com/content/specs/NHD-2.1-480480AF-ASXP.pdf), mechanical drawing
13. [Amphenol 61082 socket drawing](https://www.lcsc.com/product-detail/C464607.html), mated height table (LCSC copy)
14. [Amphenol BergStak 0.8 mm](https://www.lcsc.com/product-detail/C254694.html) (LCSC copy)
15. [TI TMAG5273](https://www.ti.com/lit/ds/symlink/tmag5273.pdf)
16. [TI TLIN1027-Q1](https://www.ti.com/lit/ds/symlink/tlin1027-q1.pdf)

The Alps encoder's hole size and clicks come from a search summary of Alps' site and shop listings.
Ratings for the Molex 54104, USB-C socket, coils and antenna come from shop listings.
Their makers' own drawings were not read, and should be before the board is drawn.
