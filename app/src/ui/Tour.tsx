import { useEffect, useRef, useState } from 'react'
import { exampleBands } from '../gauge/bands.ts'
import { PRESETS, type Scene } from '../gauge/scene.ts'
import { getSource, nameInText, type SourceId } from '../gauge/sources.ts'

/** What the tour looks at to see whether something was done. */
export interface TourView {
  scene: Scene
  source: SourceId
  /** How much of the scale the simulated slider has covered in this step, from 0 to 1. */
  swept: number
  connected: boolean
  showing: boolean
  uploading: boolean
  /** The connected gauge has the sensor setup as it is here. */
  setupSaved: boolean
  obd: boolean
}

export interface Step {
  /** The `data-tour` block that stays bright. */
  at: string
  /** One choice in it that gets a ring. */
  pick?: string
  title: string
  text: (v: TourView) => string
  /** Moves on by itself. Without it there is a Next button. */
  done?: (v: TourView, start: TourView) => boolean
  /** Next is offered as well, because the step is only a suggestion. */
  optional?: boolean
  next?: string
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const name = (v: TourView) => nameInText(getSource(v.source))

export const EDIT_STEPS: Step[] = [
  { at: 'sim', title: 'Meet your gauge', text: () => 'This is a live preview. Whatever you change below shows here first, so you can\'t break anything.', next: 'Let\'s go' },
  { at: 'style', pick: 'digital', title: 'Pick a style', text: () => 'Let\'s go modern. Tap Digital.', done: (v) => v.scene.style === 'digital' },
  { at: 'bar', pick: 'marker', title: 'Choose a bar', text: () => 'These change what runs around the edge. Tap Marker.', done: (v) => v.scene.single.bar === 'marker' },
  { at: 'lettering', pick: 'B612', title: 'Change the lettering', text: () => 'Tap Cockpit. It was designed for aircraft screens.', done: (v) => v.scene.single.font === 'B612' },
  { at: 'reading', title: 'The reading', text: (v) => `Already set to ${name(v)}, because that's what you picked. You can also change the unit here.` },
  { at: 'range', title: 'The range', text: () => 'The lowest and highest values on the scale. These are good to start with.' },
  { at: 'warnings', title: 'Warnings', text: (v) => v.source === 'oil_pressure' ? 'Oil pressure can be too low or too high, so both are on. Set the limits for your engine later.' : 'Past these limits, the gauge warns you. Set them for your engine later.' },
  { at: 'ranges', pick: 'add-ranges', title: 'Color ranges', text: () => 'Give low, normal and high their own colors. Tap Add color ranges.', done: (v) => !!v.scene.single.bands?.list.length },
  { at: 'ranges', pick: 'range-color', title: 'Make them yours', text: () => 'Tap a color dot and choose any color you like.', optional: true,
    done: (v) => !!v.scene.single.bands && !same(v.scene.single.bands.list.map((x) => x.color), exampleBands(v.scene.single).list.map((x) => x.color)) },
  { at: 'show-colors', pick: 'on-the-bar', title: 'Show the colors', text: () => 'Under "On the bar", pick something different.', done: (v, s) => v.scene.single.bands?.bar !== s.scene.single.bands?.bar },
  { at: 'sim', pick: 'slider', title: 'Try it out!', text: (v) => `Slide the simulated ${name(v)} from one end to the other and watch the colors.`, done: (v) => v.swept > 0.55 },
  { at: 'show-colors', pick: 'number-color', title: 'Now the number', text: () => 'Under "Number color", pick something different.',
    done: (v, s) => v.scene.single.fixedNumber !== s.scene.single.fixedNumber || v.scene.single.bands?.number !== s.scene.single.bands?.number },
  { at: 'sim', pick: 'slider', title: 'One more time', text: () => 'Slide it again and see what the number does.', done: (v) => v.swept > 0.55 },
  { at: 'look', pick: 'cream', title: 'A whole new look', text: () => 'One tap changes every color. Tap Cream.', done: (v) => same(v.scene.colors, PRESETS.find((p) => p.id === 'cream')!.colors) },
  { at: 'colors', title: 'Or color it yourself', text: () => 'Every part has its own color, for day and for night. Change some if you like, or move on.' },
  { at: 'picture', title: 'Your own picture', text: () => 'Yes, your dog can be a gauge. Your car too. Maybe finish this first, though.', next: 'Later, good boy' },
  { at: 'upload', pick: 'upload', title: 'Put it on your gauge', text: (v) => v.uploading ? 'Here it goes. The gauge goes dark for a few seconds while it saves.' : 'That\'s your first face. Tap the white button to send it.', done: (v) => v.showing },
]

/** After the first upload, on the gauge's Sensors page. */
export const SENSOR_STEPS: Step[] = [
  { at: 'sensor-kind', pick: 'sensor-pick', title: 'Which sensor is it?', text: (v) => `Choose your ${name(v)} sensor. If it isn't in the list, pick My own sensor and enter its values later.` },
  { at: 'try', pick: 'volts', title: 'See what it means', text: () => 'A sensor only sends a voltage. Slide it to see what the gauge would show. This does not move the real gauge.', done: (v) => v.swept > 0.45 },
  { at: 'save', pick: 'save', title: 'Save it to the gauge', text: (v) => v.uploading ? 'Saving. The gauge goes dark for a moment.' : 'Now the gauge knows what to listen to. Tap the white button.', done: (v) => v.setupSaved },
]
export const OBD_STEPS: Step[] = [
  { at: 'car', pick: 'obd', title: 'Listen to your car', text: (v) => `Your car already knows its ${name(v)}. Turn this on so the gauge can ask for it.`, done: (v) => v.obd },
  { at: 'save', pick: 'save', title: 'Save it to the gauge', text: (v) => v.uploading ? 'Saving. The gauge goes dark for a moment.' : 'Tap the white button, and the gauge starts asking your car.', done: (v) => v.setupSaved },
]

/** For someone setting up without a gauge. */
const NO_GAUGE = 'That\'s your first face, saved in My Faces. This white button sends it once your gauge is connected.'
/** Nobody should get stuck if a step will not finish. */
const STUCK_MS = 25_000

/** Leaves one block of the page in use and dims the others. */
export function useSpotlight(at: string | null, pick?: string) {
  useEffect(() => {
    if (!at) return
    const apply = () => {
      for (const el of document.querySelectorAll<HTMLElement>('[data-tour]')) {
        const on = el.dataset.tour === at
        el.dataset.tourState = on ? 'on' : 'off'
        // The preview stays bright, because it shows what changed.
        el.inert = !on
      }
      for (const el of document.querySelectorAll<HTMLElement>('[data-pick]')) el.toggleAttribute('data-picked', !!pick && el.dataset.pick === pick && !!el.closest(`[data-tour="${at}"]`))
    }
    apply()
    const watch = new MutationObserver(apply)
    watch.observe(document.body, { childList: true, subtree: true })
    return () => {
      watch.disconnect()
      for (const el of document.querySelectorAll<HTMLElement>('[data-tour]')) { delete el.dataset.tourState; el.inert = false }
      for (const el of document.querySelectorAll('[data-picked]')) el.removeAttribute('data-picked')
    }
  }, [at, pick])

  // Brings the block into view, below the preview that stays at the top on a phone.
  useEffect(() => {
    if (!at) return
    const t = setTimeout(() => {
      const block = document.querySelector<HTMLElement>(`[data-tour="${at}"]`)
      const el = (pick && block?.querySelector<HTMLElement>(`[data-pick="${pick}"]`)) || block
      if (!el) return
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
      const stage = document.querySelector<HTMLElement>('.stage')
      if (stage?.contains(el) || getComputedStyle(el.closest('.upload') ?? el).position === 'fixed') return
      if (stage && getComputedStyle(stage).position === 'sticky') window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - stage.offsetHeight - (el === block ? 18 : 66), behavior })
      else if (stage) el.scrollIntoView({ block: 'center', behavior })
      else window.scrollTo({ top: (block ?? el).getBoundingClientRect().top + window.scrollY - 30, behavior })
    }, 120)
    return () => clearTimeout(t)
  }, [at, pick])
}

export function Tour({ steps, view, resetSweep, canLeave, onEnd }: { steps: Step[]; view: TourView; resetSweep: () => void; canLeave: boolean; onEnd: (finished: boolean) => void }) {
  const [i, setI] = useState(0)
  const [stuck, setStuck] = useState(false)
  const start = useRef(view)
  const step = steps[i]
  const last = i === steps.length - 1
  const noGauge = step.at === 'upload' && !view.connected && !view.uploading
  /** Already true when the step began, so there is nothing to wait for. */
  const [before, setBefore] = useState(false)
  const done = !!step.done?.(view, start.current)
  useSpotlight(step.at, step.pick)

  const next = () => {
    if (last) return onEnd(true)
    const to = steps[i + 1]
    // Compare the next step with how things are now.
    start.current = { ...view, swept: 0 }
    resetSweep()
    setStuck(false)
    setBefore(!!to.done?.({ ...view, swept: 0 }, start.current))
    setI(i + 1)
  }
  const go = useRef(next)
  go.current = next
  useEffect(() => {
    if (!done || before || step.optional) return
    // A moment to see the change before moving on.
    const t = setTimeout(() => go.current(), last ? 1200 : 750)
    return () => clearTimeout(t)
  }, [done, before, step, last])
  useEffect(() => {
    const t = setTimeout(() => setStuck(true), STUCK_MS)
    return () => clearTimeout(t)
  }, [i])

  const button = noGauge ? 'Finish' : !step.done || before ? step.next ?? 'Next' : step.optional ? (done ? 'Next' : 'Keep these') : stuck && !view.uploading ? 'Continue anyway' : null
  return (
    <div className={last ? 'coach above' : 'coach'} role="dialog" aria-label={step.title} aria-live="polite">
      <div className="coach-top">
        <strong>{step.title}</strong>
        <span>{i + 1} of {steps.length}</span>
        {canLeave && <button className="quiet" onClick={() => onEnd(false)}>Exit</button>}
      </div>
      <p>{noGauge ? NO_GAUGE : step.text(view)}</p>
      {button && <button className="btn main" onClick={next}>{button}</button>}
    </div>
  )
}
