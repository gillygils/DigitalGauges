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

const rgbToHex = (rgb: number[]): string => '#' + rgb.map((v) => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()

/** OKLab, where equal steps look equal: lightness from 0 to 1, and two color axes. */
function toLab(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7821217994 * m - 0.808675766 * s]
}
function fromLab([L, a, b]: [number, number, number]): string {
  const [l, m, s] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3)
  return rgbToHex([4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)))
}

/** The shade that is to `now` what `shade` is to `was`: as much darker or lighter, and as far away in hue. */
export function shadeOf(shade: string, was: string, now: string): string {
  if (was.toUpperCase() === now.toUpperCase()) return shade.toUpperCase()
  if (shade.toUpperCase() === was.toUpperCase()) return now.toUpperCase()
  const [S, W, N] = [shade, was, now].map(toLab)
  const L = S[0] <= W[0] ? N[0] * (S[0] / Math.max(W[0], 0.01)) : 1 - (1 - N[0]) * ((1 - S[0]) / Math.max(1 - W[0], 0.01))
  const strength = Math.hypot(W[1], W[2])
  // A gray has no hue to turn from, so its shades take the new color as it is.
  if (strength < 0.03) return fromLab([L, N[1], N[2]])
  const [c, s] = [(W[1] * N[1] + W[2] * N[2]) / strength ** 2, (W[1] * N[2] - W[2] * N[1]) / strength ** 2]
  return fromLab([L, S[1] * c - S[2] * s, S[1] * s + S[2] * c])
}

export const between = (a: string, b: string): string => {
  const [x, y] = [toLab(a), toLab(b)]
  return fromLab([(x[0] + y[0]) / 2, (x[1] + y[1]) / 2, (x[2] + y[2]) / 2])
}

/** `ink` if it reads well on a color, or else nearly black or white. */
export function readable(ink: string, on: string): string {
  const back = luminance(hexToRgb(on))
  if (contrast(luminance(hexToRgb(ink)), back) >= 4.5) return ink.toUpperCase()
  return contrast(luminance(hexToRgb('#101014')), back) > contrast(1, back) ? '#101014' : '#FFFFFF'
}
