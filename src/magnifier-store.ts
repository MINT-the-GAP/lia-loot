import { loadMagnifier, saveMagnifier } from "./storage.ts"
import type { MagnifierState } from "./types.ts"

function emptyState(): MagnifierState {
  return { version: 1, collected: false }
}

export class MagnifierStore {
  private current: MagnifierState = loadMagnifier() ?? emptyState()

  collect(): boolean {
    if (this.current.collected) return false
    const next = { version: 1, collected: true } as const
    saveMagnifier(next, () => { this.current = next })
    return true
  }

  isCollected(): boolean {
    return this.current.collected
  }

  state(): MagnifierState {
    return { ...this.current }
  }
}
