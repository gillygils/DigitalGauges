// Named designs, and the .dgproj file that moves them between devices.
import { parseScene, type Scene } from './scene.ts'

export interface Design { name: string; scene: Scene }

export const FILE_ENDING = '.dgproj'
export const MAX_NAME = 40
const FORMAT = 'gauge-studio-designs'
const VERSION = 1

export const cleanName = (name: unknown): string =>
  (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim() : '') || 'Untitled'

/** Adds a number if the name is already used. */
export function uniqueName(name: string, used: string[]): string {
  const base = cleanName(name)
  const taken = new Set(used.map((n) => n.toLowerCase()))
  let out = base
  for (let i = 2; taken.has(out.toLowerCase()); i++) {
    const end = ` ${i}`
    out = base.slice(0, MAX_NAME - end.length) + end
  }
  return out
}

/** One file holds one design or many, pictures included. */
export const packDesigns = (designs: Design[]): string =>
  JSON.stringify({ format: FORMAT, version: VERSION, designs: designs.map(({ name, scene }) => ({ name, scene })) }, null, 1)

/** Reads a file's text. `skipped` counts designs that could not be used. Throws a message for the user. */
export function unpackDesigns(text: string): { designs: Design[]; skipped: number } {
  let file: { format?: unknown; version?: unknown; designs?: unknown } | null = null
  try {
    file = JSON.parse(text)
  } catch { /* reported below */ }
  if (file?.format !== FORMAT || !Array.isArray(file.designs)) throw new Error('That is not a Gauge Studio design file.')
  if (typeof file.version !== 'number' || file.version > VERSION) throw new Error('That file was made by a newer Gauge Studio. Update this one first.')
  const designs = file.designs.flatMap((d: { name?: unknown; scene?: unknown } | null): Design[] => {
    const scene = d ? parseScene(JSON.stringify(d.scene) ?? null) : null
    return scene ? [{ name: cleanName(d!.name), scene }] : []
  })
  if (!designs.length) throw new Error('That file is damaged, so no design could be opened.')
  return { designs, skipped: file.designs.length - designs.length }
}

/** A file name every system accepts. */
export const fileName = (name: string): string =>
  (cleanName(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/^\.+|[. ]+$/g, '') || 'design') + FILE_ENDING
