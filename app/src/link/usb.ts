// The gauge on a USB cable, in Chrome or Edge on a computer.
import { demo } from '../demo/demo.ts'
import type { Pipe } from './link.ts'

const BAUD = 921600

interface Port {
  open(o: { baudRate: number; bufferSize: number }): Promise<void>
  close(): Promise<void>
  setSignals(s: { dataTerminalReady: boolean; requestToSend: boolean }): Promise<void>
  readable: ReadableStream<Uint8Array>
  writable: WritableStream<Uint8Array>
}
type Serial = { requestPort(): Promise<Port> }

const serial = (): Serial | undefined => (navigator as unknown as { serial?: Serial }).serial
export const hasUsb = (): boolean => !demo && !!serial()

export async function openUsb(): Promise<Pipe> {
  const port = await serial()!.requestPort()
  try {
    await port.open({ baudRate: BAUD, bufferSize: 16384 })
  } catch {
    throw new Error('Could not open the port. Close the Serial Monitor in Arduino IDE and any other gauge page, then try again.')
  }
  await port.setSignals({ dataTerminalReady: false, requestToSend: false }).catch(() => {})
  const writer = port.writable.getWriter()
  const reader = port.readable.getReader()
  const pipe: Pipe = {
    onData: () => {}, onClose: () => {}, key: 'usb',
    write: (b) => writer.write(b),
    async close() {
      await reader.cancel().catch(() => {})
      await writer.close().catch(() => {})
      await port.close().catch(() => {})
    },
  }
  const read = async () => {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return
      pipe.onData(value)
    }
  }
  read().catch(() => {}).finally(() => { reader.releaseLock(); pipe.onClose() })
  return pipe
}
