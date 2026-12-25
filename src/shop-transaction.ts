import { liaCourseIdentity } from "./course-identity.ts"

interface StoreUpdate {
  value: string
  apply?: () => void
}

type ShopTransactionResult = "committed" | "rejected" | "storage-error"
let pending: Map<string, StoreUpdate> | null = null

function sessionKey(): string {
  return `lia-loot:shop-session:v1:${encodeURIComponent(liaCourseIdentity())}`
}

function readSession(key: string): Record<string, string> {
  const raw = window.sessionStorage.getItem(key)
  if (raw === null) return {}
  const data: unknown = JSON.parse(raw)
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      !Object.values(data).every((value) => typeof value === "string")) {
    throw new Error("Ungültiger Shop-Spielstand")
  }
  return data as Record<string, string>
}

export function readShopState(key: string): string | null {
  const snapshot = readSession(sessionKey())
  return Object.prototype.hasOwnProperty.call(snapshot, key)
    ? snapshot[key]
    : window.sessionStorage.getItem(key)
}

// Stores with a committed shop entry keep writing to that same entry, including
// ordinary pickups and spending. Untouched stores retain their existing key.
export function writeShopState(key: string, state: unknown, apply?: () => void): void {
  if (pending) {
    if (pending.has(key) || !apply) throw new Error("Ungültige Änderung während eines Shopkaufs")
    pending.set(key, { value: JSON.stringify(state), apply })
    return
  }
  try {
    const snapshotKey = sessionKey()
    const snapshot = readSession(snapshotKey)
    const value = JSON.stringify(state)
    if (Object.prototype.hasOwnProperty.call(snapshot, key)) {
      snapshot[key] = value
      window.sessionStorage.setItem(snapshotKey, JSON.stringify(snapshot))
    } else {
      window.sessionStorage.setItem(key, value)
    }
  } catch {
    // Ordinary gameplay can still progress in memory.
  }
  apply?.()
}

export function commitShopTransaction(prepare: () => boolean): ShopTransactionResult {
  if (pending) return "rejected"
  const updates = new Map<string, StoreUpdate>()
  pending = updates
  try {
    if (!prepare() || updates.size === 0) return "rejected"
  } finally {
    pending = null
  }

  try {
    const key = sessionKey()
    const snapshot = readSession(key)
    for (const [store, { value }] of updates) snapshot[store] = value
    // A single sessionStorage write commits the complete purchase or return.
    window.sessionStorage.setItem(key, JSON.stringify(snapshot))
  } catch {
    return "storage-error"
  }

  for (const { apply } of updates.values()) apply?.()
  return "committed"
}
