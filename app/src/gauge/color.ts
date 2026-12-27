// The screen has 16-bit colour: 5 bits red, 6 green, 5 blue.

/** Cuts 8-bit RGBA pixels to what the screen can show, in place. */
export function toScreenColors(px: Uint8ClampedArray): void {
  for (let i = 0; i < px.length; i += 4) {
    px[i] = (px[i] & 0xf8) | (px[i] >> 5)
    px[i + 1] = (px[i + 1] & 0xfc) | (px[i + 1] >> 6)
    px[i + 2] = (px[i + 2] & 0xf8) | (px[i + 2] >> 5)
  }
}

export const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}

export function luminance([r, g, b]: ArrayLike<number> & Iterable<number>): number {
  const f = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

export const contrast = (a: number, b: number): number =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
