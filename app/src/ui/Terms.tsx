import { useState } from 'react'

const KEY = 'gauge-studio.terms'
/** Raise this when the wording changes, so everyone is asked again. */
const VERSION = 1

export function termsAccepted(): boolean {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null')?.version === VERSION } catch { return false }
}
export function acceptTerms(): void {
  try { localStorage.setItem(KEY, JSON.stringify({ version: VERSION, at: new Date().toISOString() })) } catch { /* asked again next time */ }
}

/** The wording is a draft. A lawyer should read it before the gauges are sold. */
export function TermsText() {
  return (
    <div className="terms">
      <p><strong>This is an aftermarket gauge.</strong> It was not made, tested or approved by your vehicle's manufacturer. It does not replace your factory gauges, warning lights or regular maintenance.</p>
      <p><strong>Its readings can be wrong, late or missing.</strong> That can happen because of incorrect setup, wiring, a faulty or mismatched sensor, a wrong range or warning limit, a lost connection, or a fault in the gauge or this app.</p>
      <p><strong>Setting it up correctly is your responsibility.</strong> That includes installing it safely, choosing the right sensor settings, setting warning limits that suit your engine, and comparing every reading with a trusted gauge before you rely on it.</p>
      <p><strong>Never rely on it alone.</strong> Do not use it as the only basis for a decision that could damage your vehicle or hurt someone. If something seems wrong, stop when it is safe and check the vehicle itself.</p>
      <p><strong>Do not use this app while driving.</strong> Set up and change your gauge only while parked.</p>
      <p><strong>You use the gauge and this app at your own risk.</strong> As far as the law allows, their maker and seller are not responsible for damage to your vehicle or engine, other property damage, injury, or any other loss that comes from installing, setting up or using them, or from relying on what they show.</p>
    </div>
  )
}

/** Must be accepted before the first connection. */
export function Terms({ onAccept }: { onAccept: () => void }) {
  const [read, setRead] = useState(false)
  return <>
    <TermsText />
    <label className="agree">
      <input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} />
      <span>I have read this. I understand the risks and accept them.</span>
    </label>
    <button className="big" disabled={!read} onClick={() => { acceptTerms(); onAccept() }}>Accept and continue</button>
  </>
}
