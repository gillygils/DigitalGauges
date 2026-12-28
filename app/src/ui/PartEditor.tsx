import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { handleAt, itemBox, itemName, partsAt, resize, sizeOf, snapMove } from '../gauge/edit.ts'
import type { Item } from '../gauge/items.ts'
import { SIZE, barInner, polar } from '../gauge/layout.ts'
import type { Custom } from '../gauge/scene.ts'
import type { Edit } from './useScene.ts'

/** Selects a part, and the reading it shows. */
export type PickPart = (id: number | null, reading?: number) => void

export const editItem = (edit: Edit, id: number, make: (it: Item) => Item, tag?: string) =>
  edit((s) => (s.custom ? { ...s, custom: { ...s.custom, items: s.custom.items.map((it) => (it.id === id ? make(it) : it)) } } : s), tag)

export const pickItem = (onPart: PickPart, face: Custom, id: number | null) => {
  const it = face.items.find((i) => i.id === id)
  const reads = it && it.type !== 'line' && !(it.type === 'words' && it.show === 'own')
  onPart(it?.id ?? null, reads ? it.reading : undefined)
}

interface Drag {
  pointer: number
  item: Item | null
  resizing: boolean
  /** Where the finger went down, in screen pixels of the gauge. */
  x: number
  y: number
  perPx: number
  moved: boolean
  tag: string
  /** Parts under the finger, for tapping through a stack. */
  under: number[]
  wasSelected: boolean
}

let drags = 0

/** Lies over the gauge: tap to select, drag to move, drag the handle to resize. */
export function PartEditor({ face, part, onPart, edit }: { face: Custom; part: Item | null; onPart: PickPart; edit: Edit }) {
  const drag = useRef<Drag | null>(null)
  const [lines, setLines] = useState<{ x: number | null; y: number | null }>({ x: null, y: null })
  const box = part && itemBox(part, face.readings, face.items)
  const handle = part && box && handleAt(part, box)

  const point = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - b.left) / b.width) * SIZE, y: ((e.clientY - b.top) / b.height) * SIZE, perPx: SIZE / b.width }
  }

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (drag.current || e.button !== 0) return
    const p = point(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    const reach = (e.pointerType === 'mouse' ? 6 : 14) * p.perPx
    const start = { ...p, pointer: e.pointerId, moved: false, tag: `drag-${++drags}` }
    const grab = (e.pointerType === 'mouse' ? 14 : 22) * p.perPx
    if (part && handle && Math.hypot(p.x - handle[0], p.y - handle[1]) <= grab) {
      drag.current = { ...start, item: part, resizing: true, under: [], wasSelected: true }
      return
    }
    const under = partsAt(p.x, p.y, face, reach)
    const wasSelected = !!part && under.includes(part.id)
    const item = wasSelected ? part : face.items.find((it) => it.id === under[0]) ?? null
    if (!wasSelected) pickItem(onPart, face, item?.id ?? null)
    drag.current = { ...start, item, resizing: false, under, wasSelected }
  }

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d || !d.item || e.pointerId !== d.pointer) return
    const p = point(e)
    // A resting finger always wobbles a little.
    if (!d.moved && Math.hypot(p.x - d.x, p.y - d.y) < 5 * d.perPx) return
    d.moved = true
    const it = d.item
    if (d.resizing) {
      const from = Math.max(8, Math.hypot(d.x - it.x, d.y - it.y))
      const to = Math.hypot(p.x - it.x, p.y - it.y)
      editItem(edit, it.id, () => resize(it, Math.round(it.type === 'dial' || it.type === 'bar' ? sizeOf(it) + to - from : (sizeOf(it) * to) / from)), d.tag)
      return
    }
    const s = snapMove(it, it.x + p.x - d.x, it.y + p.y - d.y, face.items, 5 * d.perPx)
    setLines({ x: s.lineX, y: s.lineY })
    editItem(edit, it.id, (now) => ({ ...now, x: s.x, y: s.y }), d.tag)
  }

  const up = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointer) return
    drag.current = null
    setLines({ x: null, y: null })
    // Another tap in the same place selects the next part underneath.
    if (e.type === 'pointerup' && !d.moved && !d.resizing && d.wasSelected && d.item && d.under.length > 1)
      pickItem(onPart, face, d.under[(d.under.indexOf(d.item.id) + 1) % d.under.length])
  }

  const key = (e: KeyboardEvent) => {
    if (!part) return
    const by = e.shiftKey ? 10 : 1
    const step = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[e.key]
    if (e.key === 'Escape') onPart(null)
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      edit((s) => (s.custom ? { ...s, custom: { ...s.custom, items: s.custom.items.filter((it) => it.id !== part.id) } } : s))
    }
    if (!step) return
    e.preventDefault()
    const keep = (v: number) => Math.min(SIZE, Math.max(0, v))
    editItem(edit, part.id, (it) => ({ ...it, x: keep(it.x + step[0]), y: keep(it.y + step[1]) }), `nudge-${part.id}`)
  }

  return (
    <svg className={part ? 'part-editor' : 'part-editor idle'} viewBox={`0 0 ${SIZE} ${SIZE}`} tabIndex={0} role="application"
      aria-label={part ? `${itemName(part, face)} selected. Arrow keys move it.` : 'Parts of the gauge. Tap one to select it.'}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
      {lines.x !== null && <path className="snap" d={`M${lines.x} 0V${SIZE}`} />}
      {lines.y !== null && <path className="snap" d={`M0 ${lines.y}H${SIZE}`} />}
      {part && box && handle && <>
        {['under', 'over'].map((c) => <Outline key={c} className={`outline ${c}`} it={part} box={box} />)}
        <circle className="handle" cx={handle[0]} cy={handle[1]} r={12} />
      </>}
    </svg>
  )
}

function Outline({ it, box, className }: { it: Item; box: { x: number; y: number; w: number; h: number }; className: string }) {
  if (it.type === 'dial') return <circle className={className} cx={it.x} cy={it.y} r={it.r} />
  if (it.type === 'line') {
    const [a, b] = [0, 180].map((t) => polar(it.angle + t, it.length / 2, [it.x, it.y]))
    return <path className={className} d={`M${a}L${b}`} />
  }
  if (it.type === 'bar') {
    const inner = barInner(it)
    const [a, b, c, d] = [[it.start, it.r], [it.start + it.sweep, it.r], [it.start + it.sweep, inner], [it.start, inner]].map(([angle, r]) => polar(angle, r, [it.x, it.y]))
    const large = Math.abs(it.sweep) > 180 ? 1 : 0
    const turn = it.sweep > 0 ? 1 : 0
    return <path className={className} d={`M${a}A${it.r} ${it.r} 0 ${large} ${turn} ${b}L${c}A${inner} ${inner} 0 ${large} ${1 - turn} ${d}Z`} />
  }
  return <rect className={className} x={box.x - box.w / 2 - 5} y={box.y - box.h / 2 - 5} width={box.w + 10} height={box.h + 10} rx={5} />
}
