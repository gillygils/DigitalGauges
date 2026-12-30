import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/instrument-sans/latin-400.css'
import '@fontsource/instrument-sans/latin-500.css'
import '@fontsource/instrument-sans/latin-600.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/oxanium/latin-600.css'
import '@fontsource/b612/latin-700.css'
import '@fontsource/chakra-petch/latin-700.css'
import '@fontsource/orbitron/latin-700.css'
import '@fontsource/racing-sans-one/latin-400.css'
import '@fontsource/dseg7/classic-700.css'
import './styles.css'
import { FONTS, fontSpec } from './gauge/fonts.ts'
import { App } from './ui/App.tsx'
import { demo, swapStorage } from './demo/demo.ts'
import { PretendBubble } from './demo/PretendScreen.tsx'

if (demo) swapStorage()

// A canvas does not wait for fonts, so load them before the first drawing.
await Promise.allSettled(FONTS.map((f) => document.fonts.load(fontSpec(f.id, 40), '0AZ')))
createRoot(document.getElementById('root')!).render(<StrictMode><App />{demo && <PretendBubble />}</StrictMode>)
