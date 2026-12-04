// Pure WebAudio operational sound engine for Flame Kebab House
// Zero external audio network requests, zero latency, auto-resumes on first user gesture.

export type SoundEffect =
  | 'tap'
  | 'cartAdd'
  | 'orderPlaced'
  | 'kitchenNewOrder'
  | 'kitchenStartPrep'
  | 'kitchenReady'
  | 'cashRegister'
  | 'studentSuccess'
  | 'waiterBell'
  | 'error'

const STORAGE_KEY = 'flame_sound_enabled'

type Listener = (enabled: boolean) => void

class SoundEngine {
  private ctx: AudioContext | null = null
  private enabled: boolean
  private listeners = new Set<Listener>()

  constructor() {
    let saved = true
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw === '0' || raw === 'false') saved = false
    } catch { /* ignore */ }
    this.enabled = saved

    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.ensureContext()
        window.removeEventListener('pointerdown', unlock)
        window.removeEventListener('keydown', unlock)
      }
      window.addEventListener('pointerdown', unlock, { passive: true })
      window.addEventListener('keydown', unlock, { passive: true })
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioCtx) return null
    if (!this.ctx) {
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  isEnabled(): boolean {
    return this.enabled
  }

  setEnabled(next: boolean, playConfirm = true) {
    this.enabled = next
    try {
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
    } catch { /* ignore */ }
    this.listeners.forEach(fn => fn(next))
    if (next && playConfirm) {
      this.play('tap')
    }
  }

  toggle(): boolean {
    const next = !this.enabled
    this.setEnabled(next, true)
    return next
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    delay: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    endFreq?: number
  ) {
    const now = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration)
    }
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(volume, now + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  }

  play(effect: SoundEffect) {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx) return

    try {
      switch (effect) {
        case 'tap':
          this.tone(ctx, 720, 0, 0.028, 'triangle', 0.055, 520)
          break

        case 'cartAdd':
          this.tone(ctx, 523.25, 0, 0.09, 'sine', 0.11)
          this.tone(ctx, 659.25, 0.055, 0.13, 'sine', 0.12)
          break

        case 'orderPlaced':
          this.tone(ctx, 523.25, 0, 0.14, 'triangle', 0.14)
          this.tone(ctx, 659.25, 0.08, 0.16, 'triangle', 0.14)
          this.tone(ctx, 783.99, 0.16, 0.24, 'sine', 0.16)
          this.tone(ctx, 1046.5, 0.25, 0.34, 'sine', 0.15)
          break

        case 'kitchenNewOrder':
          // Classic bright 3-chime pass bell so kitchen hears orders instantly
          this.tone(ctx, 880, 0, 0.22, 'triangle', 0.22)
          this.tone(ctx, 1108.73, 0.14, 0.24, 'triangle', 0.22)
          this.tone(ctx, 1318.51, 0.28, 0.42, 'sine', 0.24)
          break

        case 'kitchenStartPrep':
          this.tone(ctx, 440, 0, 0.08, 'triangle', 0.13)
          this.tone(ctx, 587.33, 0.07, 0.12, 'triangle', 0.14)
          break

        case 'kitchenReady':
          // High clean service bell ready chime
          this.tone(ctx, 1046.5, 0, 0.18, 'sine', 0.18)
          this.tone(ctx, 1318.51, 0.09, 0.2, 'sine', 0.18)
          this.tone(ctx, 1567.98, 0.18, 0.36, 'sine', 0.2)
          break

        case 'cashRegister':
          // Crisp till drawer + metallic ka-ching shimmer
          this.tone(ctx, 987.77, 0, 0.07, 'square', 0.08)
          this.tone(ctx, 1975.53, 0.05, 0.18, 'triangle', 0.16)
          this.tone(ctx, 2637.02, 0.09, 0.32, 'sine', 0.16)
          break

        case 'studentSuccess':
          this.tone(ctx, 587.33, 0, 0.1, 'sine', 0.13)
          this.tone(ctx, 739.99, 0.06, 0.12, 'sine', 0.13)
          this.tone(ctx, 880, 0.12, 0.22, 'sine', 0.15)
          break

        case 'waiterBell':
          // Friendly front-of-house double ding
          this.tone(ctx, 1174.66, 0, 0.24, 'sine', 0.18)
          this.tone(ctx, 1174.66, 0.22, 0.3, 'sine', 0.16)
          break

        case 'error':
          this.tone(ctx, 210, 0, 0.1, 'sawtooth', 0.07, 170)
          this.tone(ctx, 175, 0.1, 0.14, 'sawtooth', 0.07, 140)
          break
      }
    } catch { /* ignore audio errors */ }
  }
}

export const soundEngine = new SoundEngine()
