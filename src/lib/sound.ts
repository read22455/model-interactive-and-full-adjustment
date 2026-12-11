/**
 * Small tactile sounds: a wooden tick for taps, a two-note chime when rules
 * land, a low thud when something is refused. Synthesised, so no asset files
 * and nothing to load offline.
 */

const KEY = 'shift-workbench-sound'

type Voice = 'tap' | 'apply' | 'deny' | 'undo'

let ctx: AudioContext | null = null
let enabled = read()

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function soundEnabled(): boolean {
  return enabled
}

export function setSoundEnabled(next: boolean): void {
  enabled = next
  try {
    localStorage.setItem(KEY, next ? 'on' : 'off')
  } catch {
    /* private mode: keep the in-memory value */
  }
  if (next) play('tap')
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) ctx = new Ctor()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function blip(at: number, freq: number, length: number, gain: number, type: OscillatorType): void {
  const ac = audio()
  if (!ac) return
  const t0 = ac.currentTime + at
  const osc = ac.createOscillator()
  const amp = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  amp.gain.setValueAtTime(0.0001, t0)
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012)
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + length)
  osc.connect(amp).connect(ac.destination)
  osc.start(t0)
  osc.stop(t0 + length + 0.02)
}

export function play(voice: Voice): void {
  if (!enabled || typeof document === 'undefined' || document.hidden) return
  switch (voice) {
    case 'tap':
      blip(0, 660, 0.05, 0.035, 'triangle')
      break
    case 'apply':
      blip(0, 523.25, 0.14, 0.05, 'sine')
      blip(0.07, 783.99, 0.22, 0.045, 'sine')
      break
    case 'undo':
      blip(0, 440, 0.12, 0.04, 'sine')
      blip(0.06, 330, 0.18, 0.035, 'sine')
      break
    case 'deny':
      blip(0, 196, 0.16, 0.045, 'square')
      break
  }
}
