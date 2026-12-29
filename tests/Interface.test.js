import { describe, it, expect, vi, afterEach } from 'vitest'
import { Controls } from '../dist/Controls.js'
import { Sound } from '../dist/Sound.js'
const fakeElement = () => ({
  addEventListener: vi.fn(),
  classList: { add: vi.fn(), remove: vi.fn() },
  getAnimations: () => [],
  animate: vi.fn(),
  setPointerCapture: vi.fn(),
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 560, height: 315 })
})
const pointer = (x = 40, y = 20) => ({
  button: 0,
  pointerId: 9,
  pointerType: 'touch',
  clientX: x,
  clientY: y,
  preventDefault: vi.fn()
})
function controls() {
  vi.stubGlobal('window', fakeElement())
  vi.stubGlobal('document', { getElementById: fakeElement })
  return new Controls(fakeElement(), () => true, vi.fn())
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
describe('Controls', () => {
  it('consumes press edges once while holding the key', () => {
    const c = controls()
    c.key({ code: 'KeyJ', preventDefault: vi.fn() })
    expect(c.sample().press).toBe(true)
    expect(c.sample().press).toBe(false)
    expect(c.sample().hold).toBe(true)
    c.clear()
    expect(c.sample().hold).toBe(false)
  })
  it('converts canvas pixels into world space', () => {
    const c = controls()
    c.start(c.canvas, pointer(109, 82))
    expect(c.sample().aim).toEqual({ x: 218, y: 164 })
  })
  it('allows short automatic taps and manually aimed drags on touch', () => {
    const c = controls()
    c.start(c.shoot, pointer())
    c.end(pointer())
    expect(c.sample().press).toBe(true)
    c.start(c.shoot, pointer())
    c.move(c.shoot, pointer(146, 20))
    const shot = c.sample({ x: 340, y: 230 })
    expect(shot.press).toBe(true)
    expect(shot.aim).toEqual({ x: 821, y: 230 })
  })
  it('clears stick movement on release', () => {
    const c = controls()
    c.start(c.stick, pointer(499, 121))
    expect(c.sample().move.x).toBeGreaterThan(0)
    c.end(pointer())
    expect(c.sample().move).toEqual({ x: 0, y: 0 })
  })
})
describe('Sound', () => {
  it('plays without an audio device and can be silenced', () => {
    vi.stubGlobal('window', {})
    const a = new Sound()
    a.unlock()
    expect(a.ctx).toBeUndefined()
    a.play('swap')
    a.stop()
  })
  it('schedules music and stops timers on mute', () => {
    vi.useFakeTimers()
    const a = new Sound()
    const start = vi.fn()
    const param = () => ({
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn()
    })
    const node = () => ({ start, stop: vi.fn(), connect: vi.fn(), gain: param(), frequency: param() })
    class Audio {
      currentTime = 0
      sampleRate = 48000
      state = 'running'
      createGain = node
      createOscillator = node
      createBufferSource = node
      createBuffer = () => ({ getChannelData: () => [0, 0, 0] })
      suspend = vi.fn().mockResolvedValue()
    }
    vi.stubGlobal('window', { AudioContext: Audio })
    a.unlock()
    a.play('swap')
    vi.advanceTimersByTime(250)
    expect(start).toHaveBeenCalled()
    a.stop()
    expect(vi.getTimerCount()).toBe(0)
  })
})
