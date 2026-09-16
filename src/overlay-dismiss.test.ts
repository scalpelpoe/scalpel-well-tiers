import { afterEach, expect, test, vi } from 'vitest'
import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import activate from './index'

vi.mock('./ocr', () => ({ ocrRegion: vi.fn(), setOcrProgress: vi.fn(), warmWorkers: vi.fn() }))

afterEach(() => { vi.useRealTimers(); document.body.innerHTML = '' })

test('retries capture after a radial focus handoff and ignores concurrent triggers', async () => {
  vi.useFakeTimers()
  let fire!: () => Promise<void>
  const capture = vi.fn().mockResolvedValue(null)
  const close = vi.fn()
  activate({
    getPoeVersion: () => 2,
    registerHotkey: (_opts: unknown, handler: typeof fire) => { fire = handler },
    registerOverlay: vi.fn(),
    isOverlayVisible: vi.fn().mockResolvedValue(false),
    storage: { set: vi.fn().mockResolvedValue(undefined), get: vi.fn().mockResolvedValue({ open: true }) },
    captureGameWindow: capture, closeOverlay: close, log: vi.fn(),
  } as unknown as ScalpelPluginContext)
  const first = fire()
  await fire()
  await vi.advanceTimersByTimeAsync(200)
  await first
  expect(close).not.toHaveBeenCalled()
  expect(capture).toHaveBeenCalledTimes(4)
})

test.each(['mouse', 'keyboard', 'host'])('rune results clear persisted state on %s dismissal', async method => {
  vi.useFakeTimers()
  let render: ((container: HTMLElement) => (() => void) | void) | undefined
  let visibility: ((visible: boolean) => void) | undefined
  const stop = vi.fn()
  const set = vi.fn().mockResolvedValue(undefined)
  const closeOverlay = vi.fn()
  const setInteractiveRegion = vi.fn()
  const ctx = {
    getPoeVersion: () => 2,
    registerHotkey: vi.fn(),
    registerOverlay: (options: { dismissOnEscape?: boolean; dismissOnGameClick?: boolean }, callback: typeof render) => {
      expect(options.dismissOnEscape).toBe(true)
      expect(options.dismissOnGameClick).toBe(true)
      render = callback
    },
    onOverlayVisibility: (callback: typeof visibility) => { visibility = callback; return stop },
    closeOverlay, setInteractiveRegion,
    storage: { set, get: vi.fn().mockResolvedValue({ token: 'result', open: true, mode: 'runeshape', items: [], diag: { loading: false } }) },
  } as unknown as ScalpelPluginContext
  activate(ctx)
  const container = document.createElement('div')
  document.body.appendChild(container)
  const cleanup = render!(container)
  await vi.advanceTimersByTimeAsync(250)
  const button = container.querySelector<HTMLButtonElement>('button[aria-label="Close OCR results"]')
  expect(button).not.toBeNull()
  if (method === 'mouse') button!.click()
  else if (method === 'keyboard') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  else visibility!(false)
  expect(container.childElementCount).toBe(0)
  expect(set).toHaveBeenCalledWith('lastFire', expect.objectContaining({ open: false, items: [] }))
  expect(setInteractiveRegion).toHaveBeenLastCalledWith(null)
  expect(closeOverlay).toHaveBeenCalledTimes(method === 'host' ? 0 : 1)
  cleanup?.()
  expect(stop).toHaveBeenCalledOnce()
})
