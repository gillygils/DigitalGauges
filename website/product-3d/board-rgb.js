// The words, parts and camera for the RGB controller. A gauge gets a file like this one.
// `parts` groups the board's own part numbers. A part in no group belongs to the small ones around it.
export const groups = {
  power: { name: 'Power in', about: 'Connector, main fuse, spike clamp and reverse protection.', parts: 'CN1 FH1 D1 Q1 U2 C1 C3 C4 C5 C7' },
  supply: { name: '3.3 volt supply', about: 'Steps the power down for the processor.', parts: 'U3 L1 C6 C8 C9 C10 C11 C12 C13 C14 C15' },
  signals: { name: 'Car signals', about: 'Brake, turn signals, reverse, daytime lights and two spares. Light carries each one across to the processor.',
    parts: 'CN7 U8 U9 D2 D3 D4 D5 D6 D7 D8 D9 R1 R2 R3 R4 R5 R6 R7 R8 R9 R10 R11 R12 R13 R14 R15 R16 C16 C17 C18 C19 C20 C21 C22 C23' },
  brain: { name: 'Processor', about: 'An ESP32-S3 with Bluetooth. It runs the scenes and decides what each light does.', parts: 'U1 SW1 SW2 LED1 C24 C25 C26 R20 R22 U4 C31 C32' },
  usb: { name: 'USB-C', about: 'For setup from a computer, and for updates.', parts: 'USB1 D10 D11 R17 R18 R19 C33' },
  boost: { name: 'Signal boosters', about: 'Two chips that raise the light signals from 3.3 to 5 volts.', parts: 'U6 U7 U10 C27 C28 C29 C30 R21 R23 R24 R25 R26 R27 R28 R29 R30' },
  outputs: { name: 'Outputs', about: 'Eight outputs on four connectors, each with its own fuse.', parts: 'F1 F2 F3 F4 F5 F6 F7 F8 CN3 CN4 CN5 CN6 C2' },
}
/** Parts that move on their own. The rest of a group moves as one. */
export const solo = 'CN1 FH1 D1 Q1 U2 C1 U3 L1 CN7 U8 U9 U1 SW1 SW2 LED1 USB1 U6 U7 U10 F1 F2 F3 F4 F5 F6 F7 F8 CN3 CN4 CN5 CN6 C2'.split(' ')

const POWER = 0xffb547, SIGNAL = 0x4be3a0, DATA = 0x2ccbff
const OUT = ['U6 CN3', 'U6 CN4', 'U7 CN5', 'U7 CN6']

// look: [x, y, z] in mm from the board's middle, az and el in degrees, dist in mm.
export const chapters = [
  { id: 'top', tall: 1, title: 'One board runs every light.', text: 'It takes power and signals from the car, and drives eight sets of color-changing LEDs. Scroll to take it apart.',
    look: [0, 2, 0], az: -32, el: 34, dist: 275, spin: true },
  { id: 'apart', tall: 1.5, title: 'This is everything on it.', text: '{parts} parts on a board of 80 by 100 mm. The thin sheets above and below the board are the copper paths that join them.',
    look: [0, 16, 0], az: -38, el: 20, dist: 330, apart: 1 },
  { id: 'power', title: 'Power comes in, trouble stays out.', text: 'A main fuse guards the wiring. Behind it, one part soaks up voltage spikes, and another blocks the power if the wires are swapped.',
    focus: ['power'], look: [22, 8, -24], az: 24, el: 38, dist: 125, flow: [[POWER, 'CN1 FH1 D1 Q1 C1']],
    tags: { CN1: 'Power in', FH1: 'Main fuse', D1: 'Spike clamp', Q1: ['Reverse protection', 74] } },
  { id: 'supply', title: 'Then it drops to 3.3 volts.', text: 'That is what the processor runs on. This small converter does it by switching very fast, which wastes little as heat.',
    focus: ['supply'], look: [2, 6, -10], az: -14, el: 42, dist: 105, flow: [[POWER, 'C1 U3 L1 U1']],
    tags: { U3: 'Converter', L1: ['Coil', 58] } },
  { id: 'signals', title: 'It listens to the car.', text: 'Brake, turn signals, reverse and daytime lights each have an input. The car’s wires never touch the processor: inside these two chips, every signal crosses a gap as light.',
    focus: ['signals'], look: [-23, 6, -8], az: -34, el: 40, dist: 130, flow: [[SIGNAL, 'CN7 U8 U1'], [SIGNAL, 'CN7 U9 U1']],
    tags: { CN7: 'Car signals in', U8: 'Isolator', U9: 'Isolator' } },
  { id: 'brain', title: 'One chip makes every decision.', text: 'It knows which light does what, and the turn signals and brakes always come first. It can run up to 800 LEDs.',
    focus: ['brain'], look: [-17, 6, -33], az: -20, el: 44, dist: 105, tags: { U1: 'Processor', LED1: 'Status light' } },
  { id: 'phone', title: 'You talk to it from your phone.', text: 'Pick scenes and set up each light in the app, over Bluetooth. A USB-C cable works too.',
    focus: ['usb', 'brain'], radio: 'U1', look: [-8, 10, -40], az: -150, el: 26, dist: 150, flow: [[DATA, 'USB1 U1']], tags: { U1: 'Bluetooth', USB1: 'USB-C' } },
  { id: 'boost', title: 'The signals get stronger.', text: 'The processor speaks at 3.3 volts, and many LEDs want 5. Two chips raise all eight light signals before they leave the board.',
    focus: ['boost'], look: [-24, 5, 28], az: -30, el: 42, dist: 105, flow: [[DATA, 'U1 U6'], [DATA, 'U1 U7']], tags: { U6: 'Boosters' } },
  { id: 'outputs', title: 'Eight outputs, eight fuses.', text: 'Each output has a fuse of its own, so a fault in one light should not take the others with it.',
    focus: ['outputs'], look: [14, 8, 20], az: 36, el: 34, dist: 188, flow: OUT.map((x) => [DATA, x]),
    tags: { F2: 'Fuses', CN3: 'Outputs 1, 2', CN4: 'Outputs 3, 4', CN6: 'Outputs 5, 6', CN5: 'Outputs 7, 8' } },
  { id: 'play', tall: 1.5, title: 'Now press the brake.', text: 'Send a signal from the car and watch it cross the board. This is an example: you choose what each output does.',
    look: [28, 0, 22], az: 0, el: 50, dist: 445, lights: true, play: true },
  { id: 'explore', tall: 1.2, title: 'Take it apart yourself.', text: 'Drag to turn it, and tap a part to see what it does.', look: [0, 10, 0], az: -30, el: 30, dist: 270, explore: true },
]

/** An example of what is on each output, and where its light sits on the page, in mm. */
export const lights = [
  { name: '1 Front left', at: [68, -40], from: 'CN3' }, { name: '2 Front right', at: [68, -17], from: 'CN3' },
  { name: '3 Rear left', at: [68, 12], from: 'CN4' }, { name: '4 Rear right', at: [68, 35], from: 'CN4' },
  { name: '5 Underglow', at: [36, 84], from: 'CN6' }, { name: '6 Underglow', at: [36, 108], from: 'CN6' },
  { name: '7 Underglow', at: [-54, 84], from: 'CN5' }, { name: '8 Underglow', at: [-54, 108], from: 'CN5' },
]
/** What each button does: the lights it turns on, their color, and the way through the board. */
export const signals = [
  { id: 'brake', name: 'Brake', on: [2, 3], color: 0xff1408, way: ['CN7 U8 U1', 'U1 U6', 'U6 CN4'] },
  { id: 'left', name: 'Left turn', on: [0, 2], color: 0xff8800, blink: true, way: ['CN7 U8 U1', 'U1 U6', 'U6 CN3', 'U6 CN4'] },
  { id: 'right', name: 'Right turn', on: [1, 3], color: 0xff8800, blink: true, way: ['CN7 U8 U1', 'U1 U6', 'U6 CN3', 'U6 CN4'] },
  { id: 'reverse', name: 'Reverse', on: [2, 3], color: 0xffffff, way: ['CN7 U9 U1', 'U1 U6', 'U6 CN4'] },
  { id: 'scene', name: 'Scene from the app', on: [4, 5, 6, 7], scene: true, color: 0x2ccbff, way: ['U1 U7', 'U7 CN5', 'U7 CN6'] },
]
export const note = 'A 3D view of the design, version 1.0. It has not been tested as a finished board yet.'
