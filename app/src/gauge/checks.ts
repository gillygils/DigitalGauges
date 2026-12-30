// Readability warnings. They advise, and never block a design.
import { charWidth, textWidth } from './fonts.ts'
import { contrast, hexToRgb, luminance } from './color.ts'
import { placementProblems } from './edit.ts'
import { NEEDLE_LOOKS, SIZE, buildLayout, polar, type Layout, type Point, type StaticPart } from './layout.ts'
import { digitHeight, drawFace, newCanvas } from './render.ts'
import { sourceOf, nameInText } from './sources.ts'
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
  const custom = scene.kind === 'custom' ? scene.custom : null
  const nameOf = (i: number) => nameInText(sourceOf(readings[i]))

  for (const p of layout.live) {
    if (p.type === 'number' && digitHeight(ctx, p.font, p.size) < MIN_DIGIT_PX)
      out.push(custom ? `The ${nameOf(p.reading)} number is small for a quick glance. Make it larger.`
        : `The ${nameOf(p.reading)} number is small for a quick glance. Try fewer decimals${
        p.font === 'Barlow Condensed' ? '' : ' or the Condensed lettering'}, or the digital style.`)
  }
  const small = (p: StaticPart) => p.type === 'text' && digitHeight(ctx, p.font, p.size) < MIN_LABEL_PX
  if (layout.statics.some((p) => p.type === 'text' && p.id.startsWith('label ') && small(p)))
    out.push(custom ? 'Some dial labels are small. Make the labels larger.'
      : quad ? 'The dial labels are small. The Condensed lettering is larger here.' : 'The dial labels are small. Use a larger label spacing.')
  for (const p of layout.statics) {
    if (p.type !== 'text' || !small(p)) continue
    if (custom ? !p.id.startsWith('label ') : quad && p.id.startsWith('name'))
      out.push(custom ? `The words "${p.text}" are small. Make them larger.` : `The name "${p.text}" is small. Use a shorter name.`)
  }
  for (const r of readings) if ((r.bands?.needle ? r.bands.list.length : 0) + (r.warnHigh !== null ? 1 : 0) + (r.warnLow !== null ? 1 : 0) > NEEDLE_LOOKS && layout.live.some((p) => p.type === 'pointer' && p.length))
    out.push('A needle that is a picture can change to only three other colors. Use fewer color ranges, or the plain needle.')
  for (const c of layout.clips ?? []) for (const p of layout.live) {
    const [w, h] = [c.art.w * c.art.scale, c.art.h * c.art.scale]
    if (p.type === 'number' && !p.outline && p.x > c.x - 30 && p.x < c.x + w + 30 && p.y > c.y - 20 && p.y < c.y + h + 20)
      out.push(`Your animation is behind the ${nameOf(p.reading)} number. Turn on the outline, so it can be read at all times.`)
  }
  if (labelsOverlap(layout)) out.push('Some dial labels overlap. Use a larger label spacing.')
  if (custom) out.push(...placementProblems(custom, layout))

  for (const theme of ['day', 'night'] as const) {
    drawFace(ctx, scene, theme, image)
    const px = ctx.getImageData(0, 0, SIZE, SIZE).data
    const lum = (x: number, y: number) => {
      // Parts placed freely can pass the edge, where the nearest pixel stands in.
      ;[x, y] = [x, y].map((v) => Math.min(SIZE - 1, Math.max(0, v)))
      const i = (Math.round(y) * SIZE + Math.round(x)) * 4
      return luminance([px[i], px[i + 1], px[i + 2]])
    }
    const p = scene.colors[theme]
    const min = MIN_CONTRAST[theme]
    // Pictures vary, so judge the worst tenth of the area behind each part.
    const weak = (hex: string, behind: number[]) => {
      if (!behind.length) return false
      const own = luminance(hexToRgb(hex))
      const sorted = behind.map((b) => contrast(own, b)).sort((a, b) => a - b)
      return sorted[Math.floor(sorted.length / 10)] < min
    }
    const ring = (r: number, start: number, sweep: number, center: Point) =>
      Array.from({ length: 91 }, (_, i) => lum(...polar(start + (sweep * i) / 90, r, center)))
    const box = (x: number, y: number, w: number, h: number) => {
      const v: number[] = []
      for (let dy = -h / 2; dy <= h / 2; dy += 6) for (let dx = -w / 2; dx <= w / 2; dx += 6) v.push(lum(x + dx, y + dy))
      return v
    }
    const bad = new Set<string>()
    // Behind the scene's own colors together, and behind each part with its own color.
    const marks: number[] = []
    for (const part of layout.statics) {
      const behind = part.type === 'text' ? part.outline ? [luminance(hexToRgb(part.edge![theme]))] : box(part.x, part.y, part.size, part.size * 0.7)
        : part.type === 'tick' ? [lum(...polar(part.angle, (part.r0 + part.r1) / 2, part.center))]
        : part.type === 'line' && part.own ? [0, 0.25, 0.5, 0.75, 1].map((k) => lum(part.x0 + (part.x1 - part.x0) * k, part.y0 + (part.y1 - part.y0) * k)) : []
      if ('own' in part && part.own) { if (weak(part.own[theme], behind)) bad.add(part.type === 'text' ? `the words "${part.text}"` : 'line') }
      else marks.push(...behind)
    }
    if (weak(p.marks, marks)) bad.add('markings')
    const alerts: number[] = []
    // A color range is judged where the part that wears it can be.
    const around = (part: { x: number; y: number; size: number; outline?: number; edge?: Record<Theme, string> }, w: number) =>
      // With an outline, that is what surrounds it.
      part.outline && part.edge ? [luminance(hexToRgb(part.edge[theme]))] : box(part.x, part.y, w, part.size * 0.7)
    const behindOf = (part: (typeof layout.live)[number]) => part.type === 'needle' || (part.type === 'pointer' && part.length) ? ring(part.length! * 0.7, part.start, part.sweep, part.center)
      : part.type === 'arc' ? ring((part.rInner + part.rOuter) / 2, part.start, part.sweep, part.center)
      : part.type === 'number' ? around(part, charWidth('0', part.size, part.font) * part.maxChars) : []
    for (const part of layout.live) if (part.ranges?.some((x) => weak(x.color[theme], behindOf(part)))) bad.add('a color range')
    for (const part of layout.live) {
      const own = part.own?.[theme]
      if ((part.type === 'needle' || (part.type === 'pointer' && part.length)) && weak(own ?? p.live, [0.45, 0.7, 0.93].flatMap((k) => ring(part.length! * k, part.start, part.sweep, part.center)))) bad.add('needle')
      if (part.type === 'arc') {
        const behind = ring((part.rInner + part.rOuter) / 2, part.start, part.sweep, part.center)
        if (weak(own ?? p.live, behind)) bad.add('bar')
      }
      if (part.type === 'number' && weak(own ?? p.number, around(part, charWidth('0', part.size, part.font) * part.maxChars)))
        bad.add('number')
      if (part.type === 'alert') alerts.push(...around(part, part.size * 2))
    }
    for (const part of layout.statics) if (part.type === 'arc' && part.color === 'warn') alerts.push(...ring((part.r0 + part.r1) / 2, part.from, part.to - part.from, part.center ?? [SIZE / 2, SIZE / 2]))
    if (weak(p.warn, alerts)) bad.add('warning')
    if (bad.size) out.push(`Hard to see in the ${theme} colors: ${[...bad].join(', ')}. Use a color further from the face, or darken the picture.`)
  }
  return [...new Set(out)]
}
