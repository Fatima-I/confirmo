const MUTE_KEY = 'confirmo.mute'

let audioContext: AudioContext | null = null
let unlocked = false

export function isChimeMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === 'true'
  } catch {
    return false
  }
}

export function setChimeMuted(muted: boolean): void {
  try {
    if (muted) window.localStorage.setItem(MUTE_KEY, 'true')
    else window.localStorage.removeItem(MUTE_KEY)
  } catch {
    // The choice still applies for this visit when storage is unavailable.
  }
}

/** Call from a user gesture. Browsers only allow audio after the person has interacted with the page. */
export function unlockChime(): void {
  unlocked = true
  if (typeof window.AudioContext !== 'function') return
  try {
    audioContext ??= new window.AudioContext()
    if (audioContext.state === 'suspended') void audioContext.resume()
  } catch {
    audioContext = null
  }
}

/** A short, soft two-note chime made with the Web Audio API. */
export function playChime(): void {
  if (!unlocked || !audioContext || isChimeMuted()) return
  const context = audioContext
  const start = context.currentTime + 0.02
  const notes: Array<[frequency: number, offset: number]> = [[784, 0], [1175, 0.14]]

  for (const [frequency, offset] of notes) {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, start + offset)
    gain.gain.exponentialRampToValueAtTime(0.07, start + offset + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.45)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(start + offset)
    oscillator.stop(start + offset + 0.5)
  }
}
