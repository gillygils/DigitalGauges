// Readability warnings. They advise, and never block a design.
import { charWidth, textWidth } from './fonts.ts'
import { contrast, hexToRgb, luminance } from './color.ts'
import { SIZE, START, SWEEP, buildLayout, polar, type Layout, type Point } from './layout.ts'
import { digitHeight, drawFace, newCanvas } from './render.ts'
import { getSource } from './sources.ts'
import { activeReadings, type Scene, type Theme } from './scene.ts'

/** Starting values. Correct them once a face has been seen on the real screen. */
const MIN_DIGIT_PX = 40
const MIN_LABEL_PX = 16
const MIN_CONTRAST: Record<Theme, number> = { day: 4.5, night: 3 }

export function labelsOverlap(layout: Layout): boolean {
  const labels = layout.statics.filter((p) => p.type === 'text' && p.id.startsWith('label '))
  for (let i = 1; i < labels.length; i++) {
    const a = labels[i - 1], b = labels[i]
    if (a.type !== 'text' || b.type !== 'text') continue
    const w = (textWidth(a.text, a.size, a.font) + textWidth(b.text, b.size, b.font)) / 2
    if (Math.abs(a.x - b.x) < w && Math.abs(a.y - b.y) < a.size * 0.75) return true
  }
  return false
}

export function checkScene(scene: Scene, image: CanvasImageSource | null): string[] {
  const out: string[] = []
  const layout = buildLayout(scene)
  const [, ctx] = newCanvas()
  const readings = activeReadings(scene)
  const quad = scene.kind === 'quad'
  const nameOf = (i: number) => getSource(readings[i].source).name.toLowerCase()

  for (const p of layout.live) {
    if (p.type === 'number' && digitHeight(ctx, p.font, p.size) < MIN_DIGIT_PX)
      out.push(`The ${nameOf(p.reading)} number is small for a quick glance. Try fewer decimals${
        p.font === 'Barlow Condensed' ? '' : ' or the Condensed lettering'}, or the digital style.`)
  }
  const dial = layout.statics.find((p) => p.type === 'text' && p.id.startsWith('label '))
  if (dial?.type === 'text' && digitHeight(ctx, dial.font, dial.size) < MIN_LABEL_PX)
    out.push(quad ? 'The dial labels are small. The Condensed lettering is larger here.' : 'The dial labels are small. Use a larger label spacing.')
  for (const p of layout.statics) {
    if (quad && p.type === 'text' && p.id.startsWith('name') && digitHeight(ctx, p.font, p.size) < MIN_LABEL_PX)
      out.push(`The name "${p.text}" is small. Use a shorter name.`)
  }
  if (labelsOverlap(layout)) out.push('Some dial labels overlap. Use a larger label spacing.')

  for (const theme of ['day', 'night'] as const) {
    drawFace(ctx, scene, theme, image)
    const px = ctx.getImageData(0, 0, SIZE, SIZE).data
    const lum = (x: number, y: number) => {
      const i = (Math.round(y) * SIZE + Math.round(x)) * 4
      return luminance([px[i], px[i + 1], px[i + 2]])
    }
    const p = scene.colors[theme]
    const min = MIN_CONTRAST[theme]
    // Pictures vary, so judge the worst tenth of the area behind each part.
    const weak = (hex: string, behind: number[]) => {
      const own = luminance(hexToRgb(hex))
      const sorted = behind.map((b) => contrast(own, b)).sort((a, b) => a - b)
      return sorted[Math.floor(sorted.length / 10)] < min
    }
    const ring = (r: number, start = START, sweep = SWEEP, center?: Point) =>
      Array.from({ length: 91 }, (_, i) => lum(...polar(start + (sweep * i) / 90, r, center)))
    const box = (x: number, y: number, w: number, h: number) => {
      const v: number[] = []
      for (let dy = -h / 2; dy <= h / 2; dy += 6) for (let dx = -w / 2; dx <= w / 2; dx += 6) v.push(lum(x + dx, y + dy))
      return v
    }
    const bad = new Set<string>()
    const texts = layout.statics.flatMap((t) => (t.type === 'text' ? box(t.x, t.y, t.size, t.size * 0.7) : []))
    if (weak(p.marks, quad ? texts : [...ring(205), ...texts])) bad.add('markings')
    for (const part of layout.live) {
      if (part.type === 'needle' && weak(p.live, [0.45, 0.7, 0.93].flatMap((k) => ring(part.length * k, START, SWEEP, part.center)))) bad.add('needle')
      if (part.type === 'arc' && weak(p.live, ring((part.rInner + part.rOuter) / 2, part.start, part.sweep))) bad.add('bar')
      if (part.type === 'number' && weak(p.number, box(part.x, part.y, charWidth('0', part.size, part.font) * part.maxChars, part.size * 0.7)))
        bad.add('number')
    }
    const alerts = layout.live.flatMap((a) => (a.type === 'alert' ? box(a.x, a.y, a.size * 2, a.size * 0.7) : []))
    if (alerts.length && weak(p.warn, [...ring(207), ...alerts])) bad.add('warning')
    if (bad.size) out.push(`Hard to see in the ${theme} colors: ${[...bad].join(', ')}. Use a color further from the face, or darken the picture.`)
  }
  return out
}
