import { useMemo } from 'react'
import type { CustomReading } from '../gauge/custom.ts'
import { galleryName, ownOf, type Collection, type GalleryFace } from '../gauge/gallery.ts'
import { choose, fill, isOriginal, type Picks } from '../gauge/picks.ts'
import { SOURCES, isCustom, type Shows } from '../gauge/sources.ts'
import { SelectField } from './fields.tsx'
import { Sheet } from './Sheet.tsx'
import { Thumb } from './Thumb.tsx'

const NEW = 'new'

/** What a gallery face will show, before it opens in the editor. */
export function PickReadings({ c, f, picks, onPicks, customs, onCustom, onUse, onClose }: {
  c: Collection; f: GalleryFace
  picks: Picks; onPicks: (make: (p: Picks) => Picks) => void
  customs: CustomReading[]
  /** Makes a new reading, and gives it back. */
  onCustom: (made: (c: CustomReading) => void) => void
  onUse: (shows: Shows[]) => void; onClose: () => void
}) {
  const own = ownOf(f)
  const shows = useMemo(() => fill(ownOf(f), picks), [f, picks])
  const scene = useMemo(() => f.build(shows), [f, shows])
  const options = [...SOURCES.map((s) => ({ value: s.id as string, label: s.name })), ...customs.map((x) => ({ value: x.id as string, label: x.name })), { value: NEW, label: 'Make your own reading...' }]
  const set = (place: number, now: Shows) => onPicks((p) => choose(own, p, place, now))
  return (
    <Sheet title={galleryName(c, f, shows)} onClose={onClose}>
      <div className="custom-look"><Thumb scene={scene} theme="day" image={null} /></div>
      <div>
        {f.places.map(([name], i) => <SelectField key={name} label={f.places.length === 1 ? 'Shows' : name} value={shows[i].source} options={options}
          onChange={(v) => {
            if (v === NEW) return onCustom((x) => set(i, { source: x.id, custom: x }))
            set(i, isCustom(v) ? { source: v, custom: customs.find((x) => x.id === v) } : { source: v as Shows['source'] })
          }} />)}
      </div>
      <button className="big" onClick={() => onUse(shows)}>Use this face</button>
      {!isOriginal(own, shows) && <div className="buttons"><button className="btn" onClick={() => onPicks(() => [])}>{own.length === 1 ? 'Original reading' : 'Original readings'}</button></div>}
    </Sheet>
  )
}
