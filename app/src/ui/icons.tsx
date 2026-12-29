// Line icons, drawn on a 24 by 24 grid.
const PATHS = {
  back: 'M15 5l-7 7 7 7',
  undo: 'M9 3.5 4 8.5l5 5M4 8.5h10a6 6 0 0 1 0 12h-2',
  redo: 'm15 3.5 5 5-5 5M20 8.5H10a6 6 0 0 0 0 12h2',
  plus: 'M12 5v14M5 12h14',
  faces: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 12l4-4M7.5 16.5A6 6 0 0 1 6 12.5',
  sensors: 'M3 12h4l2.5-6 5 12 2.5-6h4',
  gauge: 'M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  upload: 'M12 19V6M6.5 11.5 12 6l5.5 5.5',
  close: 'M6 6l12 12M18 6 6 18',
}
export const Icon = ({ name }: { name: keyof typeof PATHS }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
