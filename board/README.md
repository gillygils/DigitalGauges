# Board design and spec

[WIRING.md](WIRING.md) covers connecting the screen to the dev board.
[SPEC.md](SPEC.md) is the draft design for car power, backlight, CAN and sensor inputs.

## Known requirements

- Screen logic: 3.0 V typical, 3.3 V maximum, 36 mA maximum
- Backlight: about 6.0 V at 100 mA, 125 mA maximum, constant current, dimmable
- Input: ignition-switched car 12 V, fully off with the car. It needs reverse polarity and spike protection
- CAN: 3.3 V transceiver on GPIO 41 (TX) and 40 (RX)
- Analog inputs: external ADC over I2C on GPIO 39 (SDA) and 47 (SCL)
- Inputs wanted: boost, AFR, fuel pressure, oil pressure, battery voltage

## Open questions

- Exact sensors and their output ranges
- Number of analog inputs
- First vehicle: 2002 VW GTI 1.8T. Is its alternator original?
- Build order: leaning straight to the two-board custom design
