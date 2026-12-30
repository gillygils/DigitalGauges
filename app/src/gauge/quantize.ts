// Finds the few colors that suit a picture best. Works on colors of any number
// of values, such as a day and a night color together.

const nearestOf = (colors: number[][], p: ArrayLike<number>): number => {
  let best = 0, least = Infinity
  for (let i = 0; i < colors.length; i++) {
    let d = 0
    for (let k = 0; k < p.length; k++) d += (colors[i][k] - p[k]) ** 2
    if (d < least) { least = d; best = i }
  }
  return best
}
export { nearestOf as nearest }

/** The boxes with the widest spread are split, then the colors settle. */
export function pickColors(px: number[][], count: number): number[][] {
  const size = px[0]?.length ?? 0, axes = Array.from({ length: size }, (_, k) => k)
  const mean = (box: number[][]) => axes.map((k) => box.reduce((n, p) => n + p[k], 0) / box.length)
  const spread = (box: number[][]) => axes.map((k) => { let lo = 255, hi = 0; for (const p of box) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]) } return hi - lo })
  const boxes = px.length ? [px] : [], wide = boxes.map(spread)
  while (boxes.length && boxes.length < count) {
    const score = boxes.map((b, i) => Math.max(...wide[i]) * Math.sqrt(b.length))
    const at = score.indexOf(Math.max(...score)), k = wide[at].indexOf(Math.max(...wide[at]))
    if (!wide[at][k]) break
    const middle = mean(boxes[at])[k]
    const [low, high] = [boxes[at].filter((p) => p[k] <= middle), boxes[at].filter((p) => p[k] > middle)]
    if (!low.length || !high.length) break
    boxes.splice(at, 1, low, high)
    wide.splice(at, 1, spread(low), spread(high))
  }
  let colors = boxes.map(mean)
  for (let round = 0; round < 4; round++) {
    const groups: number[][][] = colors.map(() => [])
    for (const p of px) groups[nearestOf(colors, p)].push(p)
    colors = colors.map((c, i) => (groups[i].length ? mean(groups[i]) : c))
  }
  return colors
}

export const toHex = (c: number[]): string => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
