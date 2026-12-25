import { loadFlashlight, saveFlashlight } from "./storage.ts"
import type { FlashlightState } from "./types.ts"

function emptyState(): FlashlightState {
  return { version: 1, collected: false }
}

export class FlashlightStore {
  private current: FlashlightState = loadFlashlight() ?? emptyState()

  collect(): boolean {
    if (this.current.collected) return false
    const next = { version: 1, collected: true } as const
    saveFlashlight(next, () => { this.current = next })
    return true
  }

  isCollected(): boolean {
    return this.current.collected
  }

  state(): FlashlightState {
    return { ...this.current }
  }
}
