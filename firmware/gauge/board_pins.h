// Pin map: ESP32-S3 N16R8 dev board -> NHD-2.1-480480AF-ASXP.
// "FFC n" is the pin number on the display's ribbon, NOT the adapter hole order.
#pragma once

// Never use on an N16R8: GPIO 26-32 (flash) and 33-37 (octal PSRAM).
// Left alone here: 19/20 (USB), 43/44 (serial), 0 (BOOT button).

// Sync and clock
#define PIN_VS     4   // FFC 11
#define PIN_HS     5   // FFC 12
#define PIN_PCLK   6   // FFC 13
#define PIN_DE     7   // FFC 14

// Blue. B0 (FFC 15) goes to GND.
#define PIN_B1    15   // FFC 16
#define PIN_B2    16   // FFC 17
#define PIN_B3    17   // FFC 18
#define PIN_B4    18   // FFC 19
#define PIN_B5     8   // FFC 20

// Green
#define PIN_G0     3   // FFC 21
#define PIN_G1    46   // FFC 22
#define PIN_G2     9   // FFC 23
#define PIN_G3    10   // FFC 24
#define PIN_G4    11   // FFC 25
#define PIN_G5    12   // FFC 26

// Red. R0 (FFC 27) goes to GND.
#define PIN_R1    13   // FFC 28
#define PIN_R2    14   // FFC 29
#define PIN_R3     1   // FFC 30
#define PIN_R4     2   // FFC 31, also wired to FFC 35 (SCL)
#define PIN_R5    42   // FFC 32, also wired to FFC 37 (SDA)

// Panel control. SCL/SDA are only used at startup, so
// they share two of the red wires. The panel ignores them while CS is high.
#define PIN_RESET 48   // FFC 33
#define PIN_CS    38   // FFC 34
#define PIN_SCL   PIN_R4
#define PIN_SDA   PIN_R5

// Reserved for later stages. Not driven by this test.
#define PIN_CAN_TX    41
#define PIN_CAN_RX    40
#define PIN_I2C_SDA   39   // external ADC for analog sensors
#define PIN_I2C_SCL   47
#define PIN_BACKLIGHT 21   // PWM dimming input of a backlight driver
#define PIN_KLINE_TX  44   // K-line for older cars, on the custom board.
#define PIN_KLINE_RX  43   // On the dev board these are the UART port, so K-line borrows the CAN pins.
#define PIN_LLINE_EN  45   // Reserved: wakes an optional second K-line chip. Must be low at reset.
