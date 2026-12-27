import { useEffect, useState } from 'react'
import { SIZE } from '../gauge/layout.ts'
import { newCanvas } from '../gauge/render.ts'

/** Crops a picture to a centered square at screen size. */
export async function importImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    if (!side) throw new Error('empty image')
    const [canvas, ctx] = newCanvas()
    ctx.imageSmoothingQuality = 'high'
    // JPEG has no transparency, so clear areas become black.
    ctx.fillRect(0, 0, SIZE, SIZE)
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE)
    return canvas.toDataURL('image/jpeg', 0.92)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function useImage(src: string | null): HTMLImageElement | null {
  const [loaded, setLoaded] = useState<{ src: string; img: HTMLImageElement } | null>(null)
  useEffect(() => {
    if (!src) return
    let live = true
    const img = new Image()
    img.src = src
    img.decode().then(() => live && setLoaded({ src, img }), () => live && setLoaded(null))
    return () => { live = false }
  }, [src])
  return loaded && loaded.src === src ? loaded.img : null
}
