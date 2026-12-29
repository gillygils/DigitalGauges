// The sample faces in firmware/faces. Built by make_samples.mjs.
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/oxanium/latin-600.css'
import '@fontsource/b612/latin-700.css'
import '@fontsource/chakra-petch/latin-700.css'
import { FONTS, fontSpec } from '../../app/src/gauge/fonts.ts'
import { nextAlerts } from '../../app/src/gauge/layout.ts'
import { GaugePainter, newCanvas } from '../../app/src/gauge/render.ts'
import { PRESETS, activeReadings, defaultReading, defaultScene, type Scene, type Theme } from '../../app/src/gauge/scene.ts'
import { getSource, getUnit } from '../../app/src/gauge/sources.ts'
import { exportFace } from './export_face.ts'

const colors = (id: string) => structuredClone(PRESETS.find((p) => p.id === id)!.colors)

export const SAMPLES: Record<string, { name: string; scene: Scene }> = {
  boost: { name: 'Boost', scene: defaultScene() },
  tach: { name: 'Tach', scene: { ...defaultScene(), style: 'analog', colors: colors('cream'),
    single: { ...defaultReading('rpm'), font: 'B612' } } },
  speed: { name: 'Speed', scene: { ...defaultScene(), style: 'digital', colors: colors('blue'),
    single: { ...defaultReading('speed'), font: 'Oxanium', bar: 'segments' } } },
  four: { name: 'Four readings', scene: { ...defaultScene(), kind: 'quad' } },
  mixed: { name: 'Four mixed', scene: { ...defaultScene(), kind: 'quad', colors: colors('green'),
    quad: [{ ...defaultReading('oil_pressure'), font: 'Chakra Petch' }, { ...defaultReading('coolant_temp'), bar: 'marker' },
      { ...defaultReading('lambda'), bar: 'fine' }, defaultReading('battery')],
    quadStyles: ['analog', 'digital', 'digital', 'combo'] } },
}

const toBase64 = (b: Uint8Array) => {
  let s = ''
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768))
  return btoa(s)
}

const api = {
  /** Loads the lettering first. Without it the browser silently draws another font. */
  async ready() {
    const used = new Set(Object.values(SAMPLES).flatMap((s) => activeReadings(s.scene).map((r) => r.font)))
    for (const f of FONTS.filter((f) => used.has(f.id)))
      if (!(await document.fonts.load(fontSpec(f.id, 40), '0Aa')).length) throw new Error(`${f.id} did not load`)
  },
  ids: Object.keys(SAMPLES),
  face: (id: string) => toBase64(exportFace(SAMPLES[id].name, SAMPLES[id].scene)),
  /** The app's own preview, for checking the gauge against. Readings are in base units, null for no data. */
  preview(id: string, theme: Theme, base: Record<string, number | null>) {
    const { scene } = SAMPLES[id]
    const [, ctx] = newCanvas()
    new GaugePainter(scene, theme, null).paint(ctx, activeReadings(scene).map((r) => {
      const unit = getUnit(getSource(r.source), r.unit)
      const b = base[r.source]
      const value = b === null ? null : b * unit.scale + unit.offset
      return { shown: value ?? 0, value, alerts: nextAlerts({ high: false, low: false }, value, r) }
    }))
    return toBase64(new Uint8Array(ctx.getImageData(0, 0, 480, 480).data.buffer))
  },
}
;(window as unknown as { samples: typeof api }).samples = api
