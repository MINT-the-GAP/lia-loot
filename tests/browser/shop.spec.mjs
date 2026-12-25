import { expect, test } from "./playwright-fixtures.mjs"

const testOrigin = "http://127.0.0.1:4173"
const editorPath = "/node_modules/@liascript/editor/dist/index.html"
const fixturePath = "/tests/browser/fixtures/shop.md"

async function ready(page, path = fixturePath, title = "Loot-Shop") {
  await page.goto(editorPath + "?" + new URL(path, testOrigin).href, {
    timeout: 30_000,
    waitUntil: "domcontentloaded",
  })
  await expect(
    page.getByRole("heading", { exact: true, name: title }),
  ).toBeVisible({ timeout: 55_000 })
  await expect
    .poll(
      () => page.evaluate(() => window.__LIA_LOOT_RUNTIME__?.status ?? null),
      { timeout: 55_000 },
    )
    .toBe("ready")
}

test("kauft Items und Perks persistent über das Pixelgebäude", async ({
  page,
}) => {
  test.setTimeout(150_000)
  await ready(page)

  const shop = page.getByRole("button", {
    name: "Loot-Laden mit 8 Angeboten öffnen",
  })
  await expect(shop).toBeVisible()
  await shop.click()

  const dialog = page.getByRole("dialog", { name: "Loot-Laden" })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator(".loot-shop-balance")).toContainText("10 Gold")
  await expect(dialog.locator(".loot-shop-balance")).toContainText("3 Diamanten")
  await expect(dialog.locator(".loot-shop-balance")).toContainText("5 Energie")
  const matchingResourceSymbols = await page.evaluate(() => {
    const barGold = document
      .querySelector('[data-loot-resource="coins"]')
      ?.parentElement?.querySelector(".loot-resource-icon")
    const shopGold = document.querySelector(
      ".loot-shop-balance__item.loot-shop-price--gold .loot-resource-icon",
    )
    const barDiamond = document
      .querySelector('[data-loot-resource="gems"]')
      ?.parentElement?.querySelector(".loot-resource-icon")
    const shopDiamond = document.querySelector(
      ".loot-shop-balance__item.loot-shop-price--diamonds .loot-resource-icon",
    )
    return {
      diamond: barDiamond?.innerHTML === shopDiamond?.innerHTML,
      gold: barGold?.innerHTML === shopGold?.innerHTML,
    }
  })
  expect(matchingResourceSymbols).toEqual({ diamond: true, gold: true })

  const shovel = dialog.locator(".loot-shop-offer").filter({ hasText: "Schaufel" })
  await shovel.getByRole("button", { name: "Kaufen" }).click()
  await expect(page.locator('[data-loot-resource="coins"]')).toHaveText("7")
  await expect(
    page.getByRole("button", { name: "Schaufel aktivieren" }),
  ).toBeVisible()
  await expect(shovel.getByRole("button", { name: "Gekauft" })).toBeDisabled()

  const perk = dialog
    .locator(".loot-shop-offer")
    .filter({ hasText: "+15 % Lupenradius" })
  await perk.getByRole("button", { name: "Kaufen" }).click()
  await expect(page.locator('[data-loot-resource="gems"]')).toHaveText("1")
  await expect(perk.getByRole("button", { name: "Gekauft" })).toBeDisabled()

  const magnifierOffer = dialog
    .locator(".loot-shop-offer")
    .filter({ hasText: "Lupe" })
    .filter({ hasNotText: "Lupenradius" })
  await magnifierOffer.getByRole("button", { name: "Kaufen" }).click()
  await expect(page.locator('[data-loot-resource="coins"]')).toHaveText("6")
  const magnifier = page.getByRole("button", {
    name: /Lupe (?:aktivieren|deaktivieren)/u,
  })
  await expect(magnifier).toBeVisible()

  const energyPerk = dialog
    .locator(".loot-shop-offer")
    .filter({ hasText: "+100 % Energie aus Energiekisten" })
  await energyPerk.getByRole("button", { name: "Kaufen" }).click()
  await expect(page.locator('[data-loot-resource="energy"]')).toHaveText("4")

  const atlasOffer = dialog
    .locator(".loot-shop-offer")
    .filter({ hasText: "Atlaskarte" })
  await atlasOffer.getByRole("button", { name: "Kaufen" }).click()
  await expect(page.getByRole("button", { name: "Atlaskarte öffnen" })).toBeVisible()

  const courseNumbers = dialog
    .locator(".loot-shop-offer")
    .filter({ hasText: "genaue Kurszahlen" })
  await courseNumbers.getByRole("button", { name: "Kaufen" }).click()
  const slideInfo = dialog
    .locator(".loot-shop-offer")
    .filter({ hasText: "Folieninfo" })
  await slideInfo.getByRole("button", { name: "Kaufen" }).click()
  await expect(page.locator('[data-loot-resource="coins"]')).toHaveText("3")

  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  await expect(shop).toBeFocused()

  const atlas = page.getByRole("button", { name: "Atlaskarte öffnen" })
  await atlas.click()
  const atlasDialog = page.getByRole("dialog", { name: "Atlaskarte" })
  await expect(atlasDialog).toBeVisible()
  await expect(atlasDialog.locator(".loot-atlas-achievement")).toHaveCount(12)
  await expect(atlasDialog.getByText("Energiekisten", { exact: true })).toBeVisible()
  await expect(atlasDialog.locator(".loot-atlas-remaining")).toContainText("Kisten")
  await page.keyboard.press("Escape")
  await expect(atlasDialog).toHaveCount(0)

  await magnifier.click()
  const lens = page.locator("#lia-loot-magnifier-lens")
  await page.mouse.move(500, 300)
  await expect(lens).toBeVisible()
  await expect(lens).toHaveCSS("width", "166px")
  await magnifier.click()

  await page
    .getByRole("button", {
      name: "Energiekiste öffnen und 2 Energiepunkte erhalten",
    })
    .click()
  await expect(page.locator('[data-loot-resource="energy"]')).toHaveText("8")
  await expect(page.getByRole("button", { name: "Atlaskarte öffnen" })).toBeVisible()

  await page.reload({ waitUntil: "domcontentloaded" })
  await expect
    .poll(
      () => page.evaluate(() => window.__LIA_LOOT_RUNTIME__?.status ?? null),
      { timeout: 55_000 },
    )
    .toBe("ready")
  await expect(page.locator('[data-loot-resource="coins"]')).toHaveText("3")
  await expect(page.locator('[data-loot-resource="gems"]')).toHaveText("1")
  await expect(page.locator('[data-loot-resource="energy"]')).toHaveText("8")

  await page
    .getByRole("button", { name: "Loot-Laden mit 8 Angeboten öffnen" })
    .click()
  const restoredDialog = page.getByRole("dialog", { name: "Loot-Laden" })
  await expect(
    restoredDialog
      .locator(".loot-shop-offer")
      .filter({ hasText: "Schaufel" })
      .getByRole("button", { name: "Gekauft" }),
  ).toBeDisabled()
})

const completeFixture = "/tests/browser/fixtures/shop-complete.md"
const completeTitle = "Vollständiger Loot-Laden"

async function openCompleteShop(page) {
  const opener = page.getByRole("button", { name: "Loot-Laden mit 26 Angeboten öffnen" })
  await opener.click()
  return page.getByRole("dialog", { name: "Loot-Laden" })
}

function offerAt(dialog, index) {
  return dialog.locator(`[data-loot-shop-offer="${index}"]`)
}

function purchase(offer) {
  return offer.getByRole("button", { name: "Kaufen", exact: true })
}

test("kauft das 25. Angebot und speichert endlichen Bestand im LiaScript-Editor", async ({ page }) => {
  await ready(page, completeFixture, completeTitle)
  const dialog = await openCompleteShop(page)
  const gold = page.locator('[data-loot-resource="coins"]')
  const diamonds = page.locator('[data-loot-resource="gems"]')
  const energy = page.locator('[data-loot-resource="energy"]')
  const stock = offerAt(dialog, 5)
  const twentyFifth = offerAt(dialog, 24)

  await expect(dialog.locator("[data-loot-shop-offer]")).toHaveCount(26)
  await expect(dialog.locator(".loot-shop-dialog__warning")).toContainText("Angebot 26")
  await expect(offerAt(dialog, 8).getByRole("button", { name: "Nicht genug" })).toBeDisabled()
  await expect(stock).toContainText("Restbestand: 3")

  const buyTwentyFifth = purchase(twentyFifth)
  await buyTwentyFifth.scrollIntoViewIfNeeded()
  await buyTwentyFifth.focus()
  const scroll = await dialog.evaluate((element) => element.scrollTop)
  expect(scroll).toBeGreaterThan(0)
  await page.keyboard.press("Enter")
  await expect(twentyFifth.getByRole("button", { name: "Gekauft" })).toBeDisabled()
  await expect(twentyFifth).toBeFocused()
  expect(await dialog.evaluate((element) => element.scrollTop)).toBeCloseTo(scroll, 0)
  await expect(gold).toHaveText("32")
  await expect(energy).toHaveText("4")

  await purchase(offerAt(dialog, 26)).click()
  await expect(gold).toHaveText("31")
  await expect(diamonds).toHaveText("1")

  await purchase(stock).click()
  await expect(stock).toContainText("Restbestand: 2")
  await expect(purchase(stock)).toBeFocused()
  await expect(energy).toHaveText("9")

  await page.reload({ waitUntil: "domcontentloaded" })
  await openCompleteShop(page)
  await expect(stock).toContainText("Restbestand: 2")
  await expect(twentyFifth.getByRole("button", { name: "Gekauft" })).toBeDisabled()
  await purchase(stock).click()
  await purchase(stock).click()
  await expect(stock.getByRole("button", { name: "Ausverkauft" })).toBeDisabled()
  await expect(stock).toContainText("Restbestand: 0")
  await expect(gold).toHaveText("25")
  await expect(energy).toHaveText("19")
})

test("nutzt gekaufte Schlüssel, Axt, Katze, Futter und Puzzleteile im Kurs", async ({ page }) => {
  await ready(page, completeFixture, completeTitle)
  const dialog = await openCompleteShop(page)
  const stockKey = offerAt(dialog, 2)
  await purchase(stockKey).click()
  await purchase(stockKey).click()
  await expect(purchase(stockKey)).toBeEnabled()

  for (const index of [0, 1, 3, 4, 6, 7]) {
    await purchase(offerAt(dialog, index)).click()
  }
  await expect(offerAt(dialog, 4)).toContainText("Restbestand: 2")
  await page.keyboard.press("Escape")

  const redKeys = page.locator('#lia-loot-key-inventory [data-loot-key-color="red"]')
  await expect(redKeys).toHaveCount(2)
  const lock = page.locator('[data-loot-lock-button][data-loot-lock-target="hint"]')
  await lock.click()
  await expect(lock).toHaveCount(0)
  await expect(redKeys).toHaveCount(1)

  const axeControl = page.locator('[data-loot-tool-control="axe"]')
  await expect(axeControl).toHaveAccessibleName("Diamantaxt aktivieren")
  await axeControl.click()
  const crate = page.locator("lia-loot-wood-crate")
  await crate.getByRole("button", { name: "Holzkiste aufbrechen" }).click()
  await expect(crate).toHaveAttribute("data-loot-wood-crate-state", "broken")
  await axeControl.click()

  const companion = page.locator("#lia-loot-cat-companion")
  await expect(companion.locator('[data-cat-variant="nyan"]')).toBeVisible()
  const energy = page.locator('[data-loot-resource="energy"]')
  const food = page.getByRole("button", { name: /Katzenfutter aktivieren · 2 Energiepunkte/u })
  await expect(food).toBeVisible()
  await expect(energy).toHaveText("5")

  const gate = page.locator('[data-loot-puzzle-gate-panel="puzzle-gate:blue"]')
  await expect(gate).toBeVisible()
  await expect(page.locator("[data-loot-puzzle-pickup]")).toHaveCount(0)
  for (const number of [1, 2]) {
    await page.locator(`[data-loot-puzzle-inventory-piece="blue:${number}"]`).click()
    await gate.locator(`[data-loot-puzzle-slot="${number - 1}"]`).click()
  }
  await expect(gate).toHaveClass(/loot-puzzle-gate--open/u)

  await page.getByRole("button", { name: "Loot-Laden mit 2 Angeboten öffnen" }).click()
  await expect(offerAt(dialog, 0)).toContainText("hinter seinem eigenen Tor")
  await expect(offerAt(dialog, 1).getByRole("button", { name: "Schon vorhanden" })).toBeDisabled()
  await page.keyboard.press("Escape")

  await page.locator("#lia-btn-next").click()
  await expect(page.getByRole("heading", { name: "Nach dem Tor", exact: true })).toBeVisible()
  await page.reload({ waitUntil: "domcontentloaded" })
  await expect(food).toBeVisible()
  await expect(energy).toHaveText("5")
  await food.click()
  await companion.click()
  await expect(energy).toHaveText("7")
  await expect(food).toHaveCount(0)

  await page.reload({ waitUntil: "domcontentloaded" })
  await expect(energy).toHaveText("7")
  await expect(food).toHaveCount(0)
})

const edgeFixture = "/tests/browser/fixtures/shop-edge-cases.md"
const edgeTitle = "Shop-Randfälle"

async function openEdgeShop(page) {
  await page.getByRole("button", { name: "Loot-Laden mit 2 Angeboten öffnen" }).click()
  return page.getByRole("dialog", { name: "Loot-Laden" })
}

async function failNextShopSave(page) {
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (this === sessionStorage && key.startsWith("lia-loot:shop-session:v1:")) {
        Storage.prototype.setItem = original
        throw new DOMException("Testfehler beim Speichern", "QuotaExceededError")
      }
      return original.call(this, key, value)
    }
  })
}

test("bricht einen kombinierten Kauf bei einem Speicherfehler vollständig ab", async ({ page }) => {
  await ready(page, edgeFixture, edgeTitle)
  const gold = page.locator('[data-loot-resource="coins"]')
  const diamonds = page.locator('[data-loot-resource="gems"]')
  const keys = page.locator('#lia-loot-key-inventory [data-loot-key-color="red"]')
  const dialog = await openEdgeShop(page)
  const offer = offerAt(dialog, 0)
  await expect(offer).toContainText("Restbestand: 3")

  await failNextShopSave(page)
  await purchase(offer).click()
  await expect(dialog).toContainText("Browser den Spielstand nicht speichern konnte")
  await expect(gold).toHaveText("20")
  await expect(diamonds).toHaveText("5")
  await expect(keys).toHaveCount(0)
  await expect(offer).toContainText("Restbestand: 3")

  await page.reload({ waitUntil: "domcontentloaded" })
  await openEdgeShop(page)
  await expect(gold).toHaveText("20")
  await expect(diamonds).toHaveText("5")
  await expect(keys).toHaveCount(0)
  await expect(offer).toContainText("Restbestand: 3")
  await purchase(offer).click()
  await expect(gold).toHaveText("18")
  await expect(diamonds).toHaveText("4")
  await expect(keys).toHaveCount(1)
  await expect(offer).toContainText("Restbestand: 2")

  await page.reload({ waitUntil: "domcontentloaded" })
  await openEdgeShop(page)
  await expect(gold).toHaveText("18")
  await expect(diamonds).toHaveText("4")
  await expect(keys).toHaveCount(1)
  await expect(offer).toContainText("Restbestand: 2")
})

test("erstattet Futter zum ursprünglichen Preis und entfernt Altportionen separat", async ({ page }) => {
  await ready(page, edgeFixture, edgeTitle)
  const gold = page.locator('[data-loot-resource="coins"]')
  const diamonds = page.locator('[data-loot-resource="gems"]')
  const dialog = await openEdgeShop(page)
  const offer = offerAt(dialog, 1)
  await purchase(offer).click()
  await purchase(offer).click()
  await expect(gold).toHaveText("14")
  await expect(diamonds).toHaveText("1")

  await page.evaluate(() => {
    const key = Object.keys(sessionStorage).find((name) => name.startsWith("lia-loot:shop-session:v1:"))
    const snapshot = JSON.parse(sessionStorage.getItem(key))
    const foodKey = Object.keys(snapshot).find((name) => name.startsWith("lia-loot:cat-food:v1:"))
    const food = JSON.parse(snapshot[foodKey])
    const [legacyId] = Object.keys(food.purchasePrices)
    delete food.purchasePrices[legacyId]
    snapshot[foodKey] = JSON.stringify(food)
    sessionStorage.setItem(key, JSON.stringify(snapshot))
  })
  await page.reload({ waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "Lupe einsammeln" }).click()

  const menu = page.getByRole("button", { name: /Katzenfutter auswählen/u })
  await menu.click()
  const refund = page.getByRole("button", { name: "Zurückgeben · Lupe" })
  const discard = page.getByRole("button", { name: "Portion entfernen · Lupe" })
  await expect(refund).toHaveAttribute("aria-description", "Erstattung: 3 Goldmünzen + 2 Diamanten.")
  await expect(discard).toBeVisible()

  await failNextShopSave(page)
  await refund.click()
  await expect(page.locator("#lia-loot-resource-status")).toContainText("Browser den Spielstand nicht speichern konnte")
  await expect(refund).toBeVisible()
  await expect(gold).toHaveText("14")
  await expect(diamonds).toHaveText("1")

  await refund.click()
  await expect(refund).toHaveCount(0)
  await expect(gold).toHaveText("17")
  await expect(diamonds).toHaveText("3")
  await discard.click()
  await expect(menu).toHaveCount(0)
  await expect(gold).toHaveText("17")
  await expect(diamonds).toHaveText("3")

  await page.reload({ waitUntil: "domcontentloaded" })
  await openEdgeShop(page)
  await expect(gold).toHaveText("17")
  await expect(diamonds).toHaveText("3")
  await expect(offer).toContainText("Restbestand: 1")
  await expect(menu).toHaveCount(0)
})

test("zeigt Shop-Puzzleblockaden und bedingte Bezugsquellen im Editor", async ({ page }) => {
  const consoleWarnings = []
  page.on("console", (message) => {
    if (message.type() === "warning") consoleWarnings.push(message.text())
  })
  await ready(page, "/tests/browser/fixtures/shop-puzzle-diagnostics.md", "Shop-Puzzlediagnosen")

  const gate = (color) => page.locator(`[data-loot-puzzle-gate-panel="puzzle-gate:${color}"]`)
  const invalid = (color) => page.getByRole("alert").filter({
    has: page.getByRole("heading", { name: `Puzzletor in ${color} ist nicht konfiguriert` }),
  })
  await expect(invalid("Rot")).toContainText("erst nach dem Öffnen seines eigenen Tors")
  await expect(invalid("Gelb")).toContainText("keinen Energiebestand")
  await expect(invalid("Braun")).toContainText("reichen zusammen nicht")
  await expect(gate("blue").locator("[data-loot-puzzle-slot]")).toHaveCount(1)
  await expect(gate("green").locator("[data-loot-puzzle-slot]")).toHaveCount(1)
  await expect.poll(() => consoleWarnings.join("\n")).toMatch(/Autorenhinweis: Puzzletor gruen.*Puzzleteil 1.*Angebot 6/u)
})
