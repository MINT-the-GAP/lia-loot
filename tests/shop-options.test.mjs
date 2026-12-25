import assert from "node:assert/strict"
import test from "node:test"

import { parseShopOptions } from "../src/shop-options.ts"
import { KEY_COLORS } from "../src/key-colors.ts"
import { CAT_VARIANTS } from "../src/cat-catalog.ts"

test("liest Werkzeuge, Ressourcen, Puzzleteile und variable Perks", () => {
  const parsed = parseShopOptions(
    "schaufel=3gold; giesskanne=2diamanten; lupe=4energie; " +
      "taschenlampe=2gold+1diamant; energie-5=1gold; gold-7=2diamanten; " +
      "diamanten-2=6energie; puzzleteil-türkis-3=2gold; " +
      "energiekistenbonus-10=3diamanten; lupenradius-15=4gold; " +
      "taschenlampenradius-20=5gold; atlaskarte=2gold; " +
      "atlas-kurszahlen=1gold; atlas-folieninfo=1diamant; " +
      "eisenaxt=2gold; goldaxt=4gold; diamantaxt=3diamanten",
  )

  assert.deepEqual(parsed.errors, [])
  assert.equal(parsed.offers.length, 17)
  assert.deepEqual(parsed.offers[0].product, { kind: "tool", tool: "shovel" })
  assert.deepEqual(parsed.offers[3].price, {
    diamonds: 1,
    energy: 0,
    gold: 2,
  })
  assert.deepEqual(parsed.offers[4].product, {
    amount: 5,
    kind: "resource",
    resource: "energy",
  })
  assert.deepEqual(parsed.offers[7].product, {
    color: "turquoise",
    kind: "puzzle-piece",
    number: 3,
  })
  assert.deepEqual(parsed.offers.slice(8, 11).map((offer) => offer.product), [
    { kind: "perk", percent: 10, perk: "energy-chest" },
    { kind: "perk", percent: 15, perk: "magnifier-radius" },
    { kind: "perk", percent: 20, perk: "flashlight-radius" },
  ])
  assert.deepEqual(parsed.offers.slice(11, 14).map((offer) => offer.product), [
    { kind: "atlas", unlock: "atlas" },
    { kind: "unlock", unlock: "atlas-course-counts" },
    { kind: "unlock", unlock: "atlas-slide-info" },
  ])
  assert.deepEqual(parsed.offers.slice(14).map((offer) => offer.product), [
    { kind: "unlock", unlock: "axe-iron" },
    { kind: "unlock", unlock: "axe-gold" },
    { kind: "unlock", unlock: "axe-diamond" },
  ])
})

test("lässt ungültige Angebote einzeln geschlossen und behält gültige", () => {
  const parsed = parseShopOptions(
    "schaufel=3gold; unbekannt=2gold; energie-0=1gold; " +
      "lupenradius-999=1gold; lupe=gold; taschenlampe=2gold+3gold",
  )

  assert.equal(parsed.offers.length, 1)
  assert.deepEqual(parsed.offers[0].product, { kind: "tool", tool: "shovel" })
  assert.equal(parsed.errors.length, 5)
})

test("liest Katzenhalsbänder in der gemeinsamen Loot-Farbpalette", () => {
  const parsed = parseShopOptions(
    "katzenhalsband-rot=2gold; halsband-grün=1diamant; cat-collar-türkis=3energie",
  )

  assert.deepEqual(parsed.errors, [])
  assert.deepEqual(parsed.offers.map((offer) => offer.product), [
    { color: "red", kind: "collar" },
    { color: "green", kind: "collar" },
    { color: "turquoise", kind: "collar" },
  ])
  assert.match(
    parseShopOptions("katzenhalsband-rosa=1gold").errors[0],
    /Halsbandfarbe/u,
  )
})

test("liest Highscore-Schild und Highscorewert als Unlocks", () => {
  const parsed = parseShopOptions(
    "highscoreinfo=2gold; HighscoreWert=1diamant",
  )

  assert.deepEqual(parsed.errors, [])
  assert.deepEqual(parsed.offers.map((offer) => offer.product), [
    { kind: "unlock", unlock: "highscore-info" },
    { kind: "unlock", unlock: "highscore-value" },
  ])
})

test("prüft Mengen und Prozentwerte und öffnet Angebote jenseits der alten Grenze", () => {
  assert.equal(parseShopOptions("").offers.length, 0)
  assert.match(parseShopOptions("").errors[0], /keine Angebote/u)
  assert.match(parseShopOptions("gold-1000000=1gold").errors[0], /999999/u)
  assert.match(parseShopOptions("lupenradius-0=1gold").errors[0], /positive/u)

  const moreOffers = parseShopOptions([
    ...Array.from({ length: 24 }, (_, index) => `energie-${index + 1}=1gold`),
    "axt=2gold",
    "unbekannt=1gold",
    "energie-30=1gold",
  ].join(";"))
  assert.equal(moreOffers.offers.length, 26)
  assert.equal(moreOffers.offers[24].product.tool, "axe")
  assert.equal(moreOffers.offers[25].index, 26)
  assert.match(moreOffers.errors[0], /^Angebot 26:/u)
})

test("unterstützt Werkzeuge, die gesamte Schlüssel- und Katzenpalette und Futter", () => {
  const parsed = parseShopOptions([
    "axt=1gold",
    "steinaxt=1gold",
    ...KEY_COLORS.map((color) => `key-${color}=1gold`),
    ...CAT_VARIANTS.map((variant) => `katze-${variant}=1gold`),
    "schlüssel-grün=1gold",
    "katze-weiß=1gold",
    "futter-energie-2=1gold | limit=3",
  ].join(";"))
  assert.deepEqual(parsed.errors, [])
  assert.deepEqual(parsed.offers.slice(0, 2).map((offer) => offer.product.tool), ["axe", "axe"])
  assert.deepEqual(parsed.offers.filter(({ product }) => product.kind === "key").map(
    ({ product }) => product.color,
  ), [...KEY_COLORS, "green"])
  assert.deepEqual(parsed.offers.filter(({ product }) => product.kind === "cat").map(
    ({ product }) => product.variant,
  ), [...CAT_VARIANTS, "white"])
  assert.deepEqual(parsed.offers.at(-1).product, {
    kind: "food",
    reward: { kind: "resource", resource: "energy", amount: 2 },
    rewardSource: "energie-2",
  })
})

test("wendet Kauflimits nur auf unterstützte Artikel an", () => {
  const parsed = parseShopOptions([
    "energie-5=2gold|limit=3",
    "schluessel-rot=1gold | limit=unbegrenzt",
    "katze-nyan=3gold",
    "axt=2gold | limit=2",
    "futter-futter-energie-2=1gold",
    "gold-1=1diamant | limit=0",
    "energie-1=1gold | limit=2 | limit=3",
    "constructor=1gold",
    "katze-constructor=1gold",
  ].join(";"))
  assert.deepEqual(parsed.offers.map(({ limit }) => limit), [3, "unlimited", 1])
  assert.equal(parsed.errors.length, 6)
  assert.match(parsed.errors[1], /Futterbelohnung/u)
})
