import { useEffect, useState } from 'react'
import { emptySetup, packSetup, unpackSetup, type CarSetup } from '../sensors/setup.ts'

const KEY = 'gauge-studio.setup'

const load = (): CarSetup => {
  try {
    return unpackSetup(localStorage.getItem(KEY)!)
  } catch {
    return emptySetup()
  }
}

/** The car's sensor setup, saved in the browser as it changes. */
export function useSetup() {
  const [setup, setSetup] = useState(load)
  const [saved, setSaved] = useState(true)
  useEffect(() => {
    try {
      localStorage.setItem(KEY, packSetup(setup))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [setup])
  return { setup, setSetup, saved }
}
