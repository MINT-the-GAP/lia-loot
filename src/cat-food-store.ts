import { loadCatFood, saveCatFood } from "./storage.ts"
import type { CatFoodState, ResourceCounts } from "./types.ts"

function emptyState(): CatFoodState {
  return { version: 1, collected: [], fed: [] }
}

function normalizedId(value: string): string | null {
  const id = value.trim()
  return id || null
}

export class CatFoodStore {
  private current: CatFoodState = loadCatFood() ?? emptyState()

  collect(foodId: string, reward?: string, price?: ResourceCounts): boolean {
    const id = normalizedId(foodId)
    if (!id || this.current.collected.includes(id)) return false
    if (reward !== undefined && (!id.startsWith("shop-food:") || !reward || reward.length > 128)) return false
    if (price && !reward) return false
    const next = {
      ...this.current,
      collected: [...this.current.collected, id],
      ...(reward === undefined ? {} : { rewards: { ...this.current.rewards, [id]: reward } }),
      ...(price === undefined ? {} : { purchasePrices: { ...this.current.purchasePrices, [id]: { ...price } } }),
    }
    saveCatFood(next, () => { this.current = next })
    return true
  }

  feed(foodId: string, deliver?: () => boolean): boolean {
    const id = normalizedId(foodId)
    if (!id || !this.isCollected(id) || this.isFed(id) || (deliver && !deliver())) return false

    const next = this.withoutReward(id)
    next.fed = [...next.fed, id]
    saveCatFood(next, () => { this.current = next })
    return true
  }

  returnPortion(foodId: string): boolean {
    const id = normalizedId(foodId)
    if (!id || !this.reward(id) || !this.isCollected(id) || this.isFed(id)) return false

    const next = this.withoutReward(id)
    next.collected = next.collected.filter((collected) => collected !== id)
    saveCatFood(next, () => { this.current = next })
    return true
  }

  reward(foodId: string): string | undefined {
    return this.current.rewards?.[foodId]
  }

  purchasePrice(foodId: string): ResourceCounts | undefined {
    const price = this.current.purchasePrices?.[foodId]
    return price && { ...price }
  }

  private withoutReward(id: string): CatFoodState {
    const next = { ...this.current }
    if (next.rewards) {
      next.rewards = { ...next.rewards }
      delete next.rewards[id]
    }
    if (next.purchasePrices) {
      next.purchasePrices = { ...next.purchasePrices }
      delete next.purchasePrices[id]
    }
    return next
  }

  isCollected(foodId: string): boolean {
    const id = normalizedId(foodId)
    return id !== null && this.current.collected.includes(id)
  }

  isFed(foodId: string): boolean {
    const id = normalizedId(foodId)
    return id !== null && this.current.fed.includes(id)
  }

  availableIds(): string[] {
    const fed = new Set(this.current.fed)
    return this.current.collected.filter((id) => !fed.has(id))
  }

  state(): CatFoodState {
    return {
      version: 1,
      collected: [...this.current.collected],
      fed: [...this.current.fed],
      ...(this.current.rewards ? { rewards: { ...this.current.rewards } } : {}),
      ...(this.current.purchasePrices ? {
        purchasePrices: Object.fromEntries(Object.entries(this.current.purchasePrices).map(
          ([id, price]) => [id, { ...price }],
        )),
      } : {}),
    }
  }
}
