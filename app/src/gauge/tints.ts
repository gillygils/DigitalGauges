// The colors of an animated face that the user can change. Each has a name and
// two defaults. The pictures and parts say which one they follow, and shades
// that belong together are worked out from it, so the user picks one color.
import type { AnimatedFace, Animation, Art, Look, Pair, Shade } from './animation.ts'
import type { Worn } from './layout.ts'
import { between, readable, shadeOf } from './color.ts'
import type { Theme } from './scene.ts'

/** What the user changed, by tint. The rest stays as it was made. */
export type Tints = Record<string, Partial<Record<Theme, string>>>

/** A tint as it is now. Night follows a new day color until it gets its own. */
export function tintOf(made: Animation, tints: Tints, id: string): Pair {
  const { day, night } = made.tints[id]
  const mine = Object.hasOwn(tints, id) ? tints[id] : {}
  const now = mine.day ?? day
  return [now, mine.night ?? shadeOf(night, day, now)]
}

/** A color of a picture or part, with the user's tints. */
export function resolve(made: Animation, tints: Tints, [day, night, tint]: Shade): Pair {
  if (!tint) return [day, night]
  const shade = (id: string): Pair => {
    const was = made.tints[id], now = tintOf(made, tints, id)
    return [shadeOf(day, was.day, now[0]), shadeOf(night, was.night, now[1])]
  }
  const same = (id: string) => !Object.hasOwn(tints, id) || !(tints[id].day || tints[id].night)
  if (typeof tint === 'string') return same(tint) ? [day, night] : shade(tint)
  if ('on' in tint) {
    const back = tintOf(made, tints, tint.on)
    return same(tint.on) ? [day, night] : [readable(day, back[0]), readable(night, back[1])]
  }
  const [a, b] = tint
  if (same(a) && same(b)) return [day, night]
  const [x, y] = [tintOf(made, tints, a), tintOf(made, tints, b)]
  return [between(x[0], y[0]), between(x[1], y[1])]
}

/** A picture in the user's colors. It is still drawn only once, because just its color list changes. */
export function tintArt(made: Animation, tints: Tints, art: Art): Art {
  const colors = art.colors.map((c) => resolve(made, tints, c))
  return colors.every((c, i) => c[0] === art.colors[i][0] && c[1] === art.colors[i][1]) ? art : { ...art, colors, base: art }
}

/** The same picture in the colors of each look. */
export const wear = (made: Animation, tints: Tints, art: Art, looks: Look[] = []): Worn[] =>
  looks.map(({ show, colors }) => ({ show, art: { ...art, colors: colors.map((c) => resolve(made, tints, c)), base: art.base ?? art } }))

/** Sets a tint, or gives it back its own color. */
export function setTint(a: AnimatedFace, id: string, theme: Theme, color: string): AnimatedFace {
  return { ...a, tints: { ...a.tints, [id]: { ...a.tints[id], [theme]: color.toUpperCase() } } }
}
