// The gauge over Bluetooth, for Bluefy on an iPhone and Chrome elsewhere.
// It uses the common Nordic UART service, which carries plain bytes both ways.
import { demo } from '../demo/demo.ts'
import type { Pipe } from './link.ts'

export const SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e'
const TO_GAUGE = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'
const FROM_GAUGE = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'

/** iPhones carry about 182 bytes at once. */
const PIECE = 180
/** Every so many pieces, wait for the gauge to confirm, so a phone cannot run ahead and drop some. */
const CONFIRM_EVERY = 12

// The browser types do not include Bluetooth.
interface Characteristic extends EventTarget {
  value?: DataView
  properties: { write: boolean; writeWithoutResponse: boolean }
  startNotifications(): Promise<unknown>
  writeValue?(b: BufferSource): Promise<void>
  writeValueWithResponse?(b: BufferSource): Promise<void>
  writeValueWithoutResponse?(b: BufferSource): Promise<void>
}
interface Device extends EventTarget {
  id: string
  name?: string
  gatt: { connected: boolean; disconnect(): void; connect(): Promise<{ getPrimaryService(id: string): Promise<{ getCharacteristic(id: string): Promise<Characteristic> }> }> }
}
type Bluetooth = { requestDevice(o: { filters: { services: string[] }[] }): Promise<Device> }

const radio = (): Bluetooth | undefined => (navigator as unknown as { bluetooth?: Bluetooth }).bluetooth
export const hasBluetooth = (): boolean => !!demo || !!radio()

/** Gauges used since the page opened, which need no choosing the next time. */
const known = new Map<string, Device>()

/** Connects to a gauge used earlier, or shows the phone's list to choose from. */
export async function openBluetooth(key?: string): Promise<Pipe> {
  if (demo) return demo.open(key)
  const before = key ? known.get(key) : undefined
  if (before) known.delete(key!)
  const device = before ?? await radio()!.requestDevice({ filters: [{ services: [SERVICE] }] })
  const pipe: Pipe = { onData: () => {}, onClose: () => {}, write: async () => {}, close: async () => device.gatt.disconnect() }
  // A gauge that was never renamed is called Gauge- and four digits of its own.
  pipe.key = /^Gauge-[0-9A-F]{4}$/.test(device.name ?? '') ? device.name! : `bt-${device.id}`
  let write: Characteristic
  try {
    const service = await (await device.gatt.connect()).getPrimaryService(SERVICE)
    write = await service.getCharacteristic(TO_GAUGE)
    const read = await service.getCharacteristic(FROM_GAUGE)
    read.addEventListener('characteristicvaluechanged', () => {
      const v = read.value
      if (v) pipe.onData(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)))
    })
    await read.startNotifications()
  } catch {
    device.gatt.disconnect()
    throw new Error('Could not connect to the gauge. Move closer, and check that nothing else is connected to it.')
  }
  known.set(pipe.key, device)
  device.addEventListener('gattserverdisconnected', () => pipe.onClose(), { once: true })

  let confirmAll = !write.properties.writeWithoutResponse || !write.writeValueWithoutResponse
  const canConfirm = write.properties.write
  const confirmed = (b: Uint8Array) => (write.writeValueWithResponse ? write.writeValueWithResponse(b as BufferSource) : write.writeValue!(b as BufferSource))
  let count = 0
  pipe.write = async (bytes) => {
    for (let i = 0; i < bytes.length; i += PIECE) {
      const piece = bytes.slice(i, i + PIECE)
      const confirm = canConfirm && (confirmAll || ++count % CONFIRM_EVERY === 0 || i + PIECE >= bytes.length)
      try {
        await (confirm || !write.writeValueWithoutResponse ? confirmed(piece) : write.writeValueWithoutResponse(piece as BufferSource))
      } catch {
        throw new Error('Bluetooth stopped while sending. Move closer to the gauge and try again.')
      }
    }
  }
  pipe.careful = () => { confirmAll = canConfirm }
  return pipe
}
