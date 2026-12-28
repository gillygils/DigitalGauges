import { useEffect, useRef } from 'react'
import { SIZE } from '../gauge/layout.ts'
import { GaugePainter } from '../gauge/render.ts'
import { activeReadings, type Scene, type Theme } from '../gauge/scene.ts'

/** A small still picture of a scene. */
export function Thumb({ scene, theme, image }: { scene: Scene; theme: Theme; image: HTMLImageElement | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  // Small pictures can wait, so dragging a color stays smooth on the main gauge.
  useEffect(() => {
    const later = setTimeout(() => {
      const frames = activeReadings(scene).map((r) => {
        const v = r.min + (r.max - r.min) * 0.6
        return { shown: v, value: v, alerts: { high: false, low: false } }
      })
      new GaugePainter(scene, theme, image).paint(ref.current!.getContext('2d', { willReadFrequently: true })!, frames)
    }, 60)
    return () => clearTimeout(later)
  }, [scene, theme, image])
  return <canvas ref={ref} width={SIZE} height={SIZE} aria-hidden="true" />
}
