import assert from "node:assert/strict"
import test from "node:test"

import {
  applyPercentageBonus,
  percentageRadius,
  ShopStore,
} from "../src/shop-store.ts"

function browserSession() {
  const data = new Map()
  globalThis.window = {
    LIA: { defaultCourseURL: "https://example.test/shop.md" },
    location: {
      href: "https://viewer.example/?shop#1",
      origin: "https://viewer.example",
      pathname: "/",
      search: "?shop",
    },
    sessionStorage: {
      getItem: (key) => data.get(key) ?? null,
      removeItem: (key) => data.delete(key),
      setItem: (key, value) => data.set(key, String(value)),
    },
  }
  return data
}

test("speichert Einmalkäufe und stapelt Perks im aktuellen Kurstab", () => {
  browserSession()
  const first = new ShopStore()
  assert.equal(
    first.recordPurchase("shop:a:offer:0", {
      kind: "perk",
      perk: "magnifier-radius",
      percent: 15,
    }),
    true,
  )
  assert.equal(
    first.recordPurchase("shop:a:offer:1", {
      kind: "perk",
      perk: "magnifier-radius",
      percent: 10,
    }),
    true,
  )
  assert.equal(first.recordPurchase("shop:a:offer:0"), false)
  assert.equal(first.perk("magnifier-radius"), 25)

  const restored = new ShopStore()
  assert.equal(restored.isPurchased("shop:a:offer:0"), true)
  assert.equal(restored.perk("magnifier-radius"), 25)
})

test("speichert Atlaskarte und beide Atlas-Perks kursgebunden", () => {
  browserSession()
  const first = new ShopStore()
  assert.equal(
    first.recordPurchase("shop:atlas:offer:0", {
      kind: "unlock",
      unlock: "atlas",
    }),
    true,
  )
  assert.equal(
    first.recordPurchase("shop:atlas:offer:1", {
      kind: "unlock",
      unlock: "atlas-course-counts",
    }),
    true,
  )
  assert.equal(
    first.recordPurchase("shop:atlas:offer:2", {
      kind: "unlock",
      unlock: "atlas-slide-info",
    }),
    true,
  )
  const restored = new ShopStore()
  assert.equal(restored.hasUnlock("atlas"), true)
  assert.equal(restored.hasUnlock("atlas-course-counts"), true)
  assert.equal(restored.hasUnlock("atlas-slide-info"), true)
})

test("speichert Highscore-Schild und Highscorewert kursgebunden", () => {
  browserSession()
  const first = new ShopStore()
  assert.equal(
    first.recordPurchase("pickup:highscore-info", {
      kind: "unlock",
      unlock: "highscore-info",
    }),
    true,
  )
  assert.equal(
    first.recordPurchase("pickup:highscore-value", {
      kind: "unlock",
      unlock: "highscore-value",
    }),
    true,
  )

  const restored = new ShopStore()
  assert.equal(restored.hasUnlock("highscore-info"), true)
  assert.equal(restored.hasUnlock("highscore-value"), true)
})

test("wendet stets den stärksten freigeschalteten Axt-Perk an", () => {
  browserSession()
  const store = new ShopStore()
  assert.equal(store.axeTier(), "stone")

  assert.equal(
    store.recordPurchase("shop:axe:iron", {
      kind: "unlock",
      unlock: "axe-iron",
    }),
    true,
  )
  assert.equal(store.axeTier(), "iron")
  assert.equal(store.hasEffectiveUnlock("axe-iron"), true)

  assert.equal(
    store.recordPurchase("shop:axe:diamond", {
      kind: "unlock",
      unlock: "axe-diamond",
    }),
    true,
  )
  assert.equal(store.axeTier(), "diamond")
  assert.equal(store.hasEffectiveUnlock("axe-iron"), true)
  assert.equal(store.hasEffectiveUnlock("axe-gold"), true)
  assert.equal(store.hasEffectiveUnlock("axe-diamond"), true)

  const restored = new ShopStore()
  assert.equal(restored.axeTier(), "diamond")
})

test("migriert alte Käufe, Fund-IDs und Perks zu Kaufzählern", () => {
  const session = browserSession()
  new ShopStore().recordPurchase("legacy")
  const [key] = session.keys()
  session.set(key, JSON.stringify({
    version: 1,
    purchased: ["shop:a:offer:0", "pickup:atlas", "start-inventory:perk:3:0"],
    perks: { "energy-chest": 10, "magnifier-radius": 15, "flashlight-radius": 0 },
    unlocks: { atlas: true, "axe-gold": true },
  }))

  const restored = new ShopStore()
  assert.equal(restored.purchaseCount("shop:a:offer:0"), 1)
  assert.equal(restored.isPurchased("pickup:atlas"), true)
  assert.equal(restored.isPurchased("start-inventory:perk:3:0"), true)
  assert.equal(restored.hasUnlock("atlas"), true)
  assert.equal(restored.axeTier(), "gold")
  assert.equal(restored.perk("magnifier-radius"), 15)
  assert.equal(restored.recordPurchase("shop:a:offer:0", undefined, { limit: 2 }), true)
  assert.equal(new ShopStore().purchaseCount("shop:a:offer:0"), 2)
})

test("zählt nur erfolgreiche Käufe und trennt Limits nach Angebot und Kurs", () => {
  browserSession()
  const id = "shop:a:offer:0"
  const first = new ShopStore()
  const purchase = (store, limit, deliver) => store.recordPurchase(id, undefined, { limit, deliver })

  assert.equal(purchase(first, 2, () => false), false)
  assert.equal(first.purchaseCount(id), 0)
  assert.equal(purchase(first, 2, () => true), true)
  const restored = new ShopStore()
  assert.equal(purchase(restored, 2, () => true), true)
  assert.equal(purchase(restored, 2, () => assert.fail("Ausverkauft")), false)
  assert.equal(restored.purchaseCount(id), 2)
  assert.equal(restored.purchaseCount("shop:b:offer:0"), 0)

  for (let count = 0; count < 10; count += 1) {
    assert.equal(purchase(restored, "unlimited", () => true), true)
  }
  assert.equal(new ShopStore().purchaseCount(id), 12)
  window.LIA.defaultCourseURL = "https://example.test/other.md"
  assert.equal(new ShopStore().purchaseCount(id), 0)
})

test("würfelt nur den gebrochenen Anteil eines Energiekistenbonus", () => {
  assert.equal(applyPercentageBonus(1, 10, () => 0.09), 2)
  assert.equal(applyPercentageBonus(1, 10, () => 0.1), 1)
  assert.equal(applyPercentageBonus(10, 10, () => 0.99), 11)
  assert.equal(applyPercentageBonus(3, 150, () => 0.49), 8)
  assert.equal(applyPercentageBonus(3, 150, () => 0.5), 7)
})

test("berechnet sichtbare Werkzeugradien aus additiven Prozentwerten", () => {
  assert.equal(percentageRadius(72, 10), 79)
  assert.equal(percentageRadius(92, 25), 115)
  assert.equal(percentageRadius(92, Number.NaN), 92)
})
