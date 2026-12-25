import { liaCourseIdentity } from "./course-identity.ts"
import { readShopState, writeShopState } from "./shop-transaction.ts"
import {
  axeTierForUnlock,
  axeTierRank,
  type AxeTier,
} from "./axe.ts"
import type { ShopLimit, ShopPerkKind, ShopUnlockKind } from "./shop-options.ts"
import {
  isCatCollarColor,
  type CatCollarColor,
} from "./cat-collar.ts"

const STORAGE_PREFIX = "lia-loot:shop:v1:"
const PERK_KINDS: readonly ShopPerkKind[] = [
  "energy-chest",
  "magnifier-radius",
  "flashlight-radius",
]
const UNLOCK_KINDS: readonly ShopUnlockKind[] = [
  "atlas",
  "atlas-course-counts",
  "atlas-slide-info",
  "highscore-info",
  "highscore-value",
  "axe-iron",
  "axe-gold",
  "axe-diamond",
]

export type ShopGrant =
  | { kind: "perk"; perk: ShopPerkKind; percent: number }
  | { kind: "unlock"; unlock: ShopUnlockKind }
  | { kind: "collar"; color: CatCollarColor }

export interface ShopState {
  version: 2
  purchaseCounts: Record<string, number>
  perks: Record<ShopPerkKind, number>
  unlocks: Record<ShopUnlockKind, boolean>
}

function emptyState(): ShopState {
  return {
    version: 2,
    purchaseCounts: Object.create(null),
    perks: {
      "energy-chest": 0,
      "flashlight-radius": 0,
      "magnifier-radius": 0,
    },
    unlocks: {
      atlas: false,
      "atlas-course-counts": false,
      "atlas-slide-info": false,
      "highscore-info": false,
      "highscore-value": false,
      "axe-iron": false,
      "axe-gold": false,
      "axe-diamond": false,
    },
  }
}

function cloneState(state: ShopState): ShopState {
  return {
    version: 2,
    purchaseCounts: { ...state.purchaseCounts },
    perks: { ...state.perks },
    unlocks: { ...state.unlocks },
  }
}

function storageKey(): string {
  return `${STORAGE_PREFIX}${encodeURIComponent(liaCourseIdentity())}`
}

function normalizeState(value: unknown): ShopState | null {
  if (!value || typeof value !== "object") return null
  const state = value as Record<string, unknown>
  if (
    (state.version !== 1 && state.version !== 2) ||
    !state.perks ||
    typeof state.perks !== "object" ||
    Array.isArray(state.perks)
  ) {
    return null
  }
  let entries: Array<[string, unknown]>
  if (state.version === 1) {
    if (!Array.isArray(state.purchased) || !state.purchased.every(
      (id): id is string => typeof id === "string",
    )) return null
    entries = state.purchased.map((id) => [id, 1])
  } else {
    if (!state.purchaseCounts || typeof state.purchaseCounts !== "object" ||
        Array.isArray(state.purchaseCounts)) return null
    entries = Object.entries(state.purchaseCounts)
  }
  const purchaseCounts: Record<string, number> = Object.create(null)
  for (const [rawId, count] of entries) {
    const id = rawId.trim()
    if (!id || id.length > 512 || id in purchaseCounts ||
        typeof count !== "number" || !Number.isSafeInteger(count) || count < 1) return null
    purchaseCounts[id] = count
  }
  const rawPerks = state.perks as Record<string, unknown>
  const defaults = emptyState()
  const perks = defaults.perks
  for (const kind of PERK_KINDS) {
    const amount = rawPerks[kind]
    if (!Number.isSafeInteger(amount) || Number(amount) < 0) {
      return null
    }
    perks[kind] = Number(amount)
  }
  const rawUnlocks = state.unlocks
  const unlocks = defaults.unlocks
  if (rawUnlocks !== undefined) {
    if (!rawUnlocks || typeof rawUnlocks !== "object" || Array.isArray(rawUnlocks)) {
      return null
    }
    for (const kind of UNLOCK_KINDS) {
      const unlocked = (rawUnlocks as Record<string, unknown>)[kind]
      if (unlocked !== undefined && typeof unlocked !== "boolean") return null
      unlocks[kind] = unlocked === true
    }
  }
  return {
    version: 2,
    purchaseCounts,
    perks,
    unlocks,
  }
}

function loadState(): ShopState | null {
  try {
    const raw = readShopState(storageKey())
    return raw ? normalizeState(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function percentageRadius(baseRadius: number, percent: number): number {
  if (!Number.isFinite(baseRadius) || baseRadius <= 0) return 0
  const safePercent = Number.isFinite(percent) ? Math.max(0, percent) : 0
  return Math.round(baseRadius * (1 + safePercent / 100))
}

export function applyPercentageBonus(
  baseAmount: number,
  percent: number,
  random: () => number = Math.random,
): number {
  if (!Number.isSafeInteger(baseAmount) || baseAmount <= 0) return baseAmount
  const safePercent = Number.isFinite(percent) ? Math.max(0, percent) : 0
  const exactExtra = (baseAmount * safePercent) / 100
  const guaranteed = Math.floor(exactExtra)
  const fraction = exactExtra - guaranteed
  const roll = Math.max(0, Math.min(0.999999999999, Number(random()) || 0))
  return baseAmount + guaranteed + (roll < fraction ? 1 : 0)
}

export class ShopStore {
  private current: ShopState = loadState() ?? emptyState()

  purchaseCount(purchaseId: string): number {
    return this.current.purchaseCounts[purchaseId.trim()] ?? 0
  }

  isPurchased(purchaseId: string): boolean {
    return this.purchaseCount(purchaseId) > 0
  }

  recordPurchase(
    purchaseId: string,
    grant?: ShopGrant,
    options?: { limit: ShopLimit; deliver?: () => boolean },
  ): boolean {
    const id = purchaseId.trim()
    const limit = options?.limit ?? 1
    const count = this.purchaseCount(id)
    if (!id || id.length > 512 || !Number.isSafeInteger(count + 1) ||
        (limit !== "unlimited" && (!Number.isSafeInteger(limit) || count >= limit))) return false
    if (
      grant?.kind === "perk" &&
      (!PERK_KINDS.includes(grant.perk) ||
        !Number.isSafeInteger(grant.percent) ||
        grant.percent <= 0 ||
        !Number.isSafeInteger(this.current.perks[grant.perk] + grant.percent))
    ) {
      return false
    }
    if (
      grant?.kind === "unlock" &&
      (!UNLOCK_KINDS.includes(grant.unlock) || this.current.unlocks[grant.unlock])
    ) return false
    if (grant?.kind === "collar" && !isCatCollarColor(grant.color)) return false
    if (options?.deliver && !options.deliver()) return false
    const next = cloneState(this.current)
    next.purchaseCounts = Object.assign(Object.create(null), next.purchaseCounts, { [id]: count + 1 })
    if (grant?.kind === "perk") {
      next.perks[grant.perk] += grant.percent
    } else if (grant?.kind === "unlock") {
      next.unlocks[grant.unlock] = true
    }
    writeShopState(storageKey(), next, () => { this.current = next })
    return true
  }

  perk(kind: ShopPerkKind): number {
    return this.current.perks[kind]
  }

  axeTier(): AxeTier {
    for (const unlock of [
      "axe-diamond",
      "axe-gold",
      "axe-iron",
    ] as const) {
      if (this.current.unlocks[unlock]) {
        return axeTierForUnlock(unlock) ?? "stone"
      }
    }
    return "stone"
  }

  hasEffectiveUnlock(kind: ShopUnlockKind): boolean {
    const requestedTier = axeTierForUnlock(kind)
    return requestedTier
      ? axeTierRank(this.axeTier()) >= axeTierRank(requestedTier)
      : this.hasUnlock(kind)
  }

  hasUnlock(kind: ShopUnlockKind): boolean {
    return this.current.unlocks[kind]
  }

  state(): ShopState {
    return cloneState(this.current)
  }
}
