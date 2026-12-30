// The face in the editor section: parts move aside, then the Gils Customs logo goes behind them.
// Used by the page and by the script that takes the editor's pictures.
export const mix = (a, b, t) => a + (b - a) * t
const font = 'Barlow Condensed', at = { x: 240, own: null, reading: 0 }
export const parts = (t) => [
  { ...at, id: 1, type: 'bar', y: 240, r: 232, thick: 30, start: 135, sweep: 270, look: 'solid', marks: true },
  { ...at, id: 2, type: 'number', y: mix(236, 346, t), size: mix(160, 92, t), font },
  { ...at, id: 3, type: 'words', y: mix(330, 404, t), size: mix(36, 28, t), show: 'unit', text: '', font },
  { ...at, id: 4, type: 'words', y: mix(130, 98, t), size: mix(38, 28, t), show: 'name', text: '', font },
  { ...at, id: 5, type: 'alert', y: 444, size: 30, lost: 'NO DATA', lostSize: 26, font },
]
export const blue = (colors) => ({ ...colors, day: { ...colors.day, live: '#2CCBFF' } })
