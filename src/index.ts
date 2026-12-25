import { AchievementManager } from "./achievements"
import { showAchievement } from "./achievement-overlay"
import { AchievementStore } from "./achievement-store"
import {
  AXE_TIER_DETAILS,
  axeTierForUnlock,
} from "./axe"
import { installAtlas, refreshAtlas } from "./atlas"
import {
  installBonusPickups,
  refreshBonusPickups,
} from "./bonus-pickup"
import {
  installCatCompanion,
  notifyCatItemFound,
  notifyCatTaskSolved,
  refreshCatCompanion,
} from "./cat"
import { catCollarLabel } from "./cat-collar"
import { CatCompanionStore } from "./cat-store"
import { installCatFood, refreshCatFoodInventory } from "./cat-food"
import { CatFoodStore } from "./cat-food-store"
import { KeyInventoryStore } from "./inventory-store"
import {
  FLASHLIGHT_RADIUS,
  installFlashlight,
  refreshFlashlight,
} from "./flashlight"
import { FlashlightStore } from "./flashlight-store"
import { installGifts } from "./gift"
import { GiftStore } from "./gift-store"
import {
  installWoodCrates,
  refreshWoodCrates,
} from "./wood-crate"
import { WoodCrateStore } from "./wood-crate-store"
import { installInlineRevealRendering } from "./inline-reveal"
import { KEY_COLOR_DETAILS } from "./key-colors"
import {
  announceKeyFound,
  focusKeyInventory,
  renderKeyInventory,
} from "./key-inventory-bar"
import { installKeyPickups } from "./key-pickup"
import {
  installMagnifier,
  MAGNIFIER_RADIUS,
  refreshMagnifier,
} from "./magnifier"
import { MagnifierStore } from "./magnifier-store"
import { installExploration, refreshExploration } from "./exploration"
import { ExplorationStore } from "./exploration-store"
import {
  installLootIf,
  recordLootIfQuizSolved,
  recordLootIfSecretSlideVisited,
  refreshLootIf,
} from "./loot-if"
import { LootIfStore } from "./loot-if-store"
import { installObjectLocks } from "./object-lock"
import {
  discoverCourseAchievementCatalog,
  discoverCourseAchievementsDeclaration,
  discoverCourseMarkdown,
  discoverCourseIdentity,
  discoverCourseResourceDeclaration,
  installCourseMarkdownCapture,
  parseCoursePuzzleDeclarations,
} from "./course-chests"
import { prepareLiaCourseIdentity } from "./course-identity"
import { hideHighscore, showHighscore } from "./popup"
import {
  installHighscoreInfo,
  refreshHighscoreInfo,
  updateHighscoreInfoProgress,
} from "./highscore-info"
import { installQuizEventTracking } from "./quiz-events"
import {
  announceResource,
  renderResources,
  showInsufficientResource,
} from "./resource-bar"
import { ResourceStore } from "./resource-store"
import { parseResourceOptions } from "./resource-options"
import {
  deferReserveEntryForQuiz,
  installReserveSlides,
  reserveQuizCheckIsFree,
  reserveSlideCountsForCourseProgress,
  rewardReserveQuiz,
  settleReserveQuizCheck,
} from "./reserve-slide"
import { calculateScore, createConfig } from "./score"
import { installSecretSlides } from "./secret-slides"
import { installSlidePortals } from "./slide-portal"
import { installPuzzles, puzzleShopOfferProblem, refreshPuzzles } from "./puzzle-runtime"
import {
  buildPuzzleCatalog,
  validPuzzleGateConfigurations,
} from "./puzzle-catalog"
import { PuzzleStore } from "./puzzle-store"
import {
  installShops,
  refreshShops,
  shopProductText,
  type ShopAvailability,
  type ShopPurchaseResult,
} from "./shop"
import { parseShopReward, type ShopOffer, type ShopReward } from "./shop-options"
import {
  applyPercentageBonus,
  percentageRadius,
  ShopStore,
  type ShopGrant,
} from "./shop-store"
import { commitShopTransaction } from "./shop-transaction"
import { injectStyles } from "./style"
import { HighscoreStore } from "./store"
import {
  parseCourseStartInventory,
  seedStartInventory,
} from "./start-inventory"
import { installTimerEventTracking } from "./timer-events"
import {
  installTreasureChests,
  refreshTreasureChests,
} from "./treasure-chest"
import type { HighscoreApi, LootRuntimeState, ResourceKind } from "./types"

const VERSION = "0.0.1"

function boot(courseMarkdown: string | null): void {
  const resourceStore = new ResourceStore()
  const store = new HighscoreStore(() => resourceStore.scoreBonus())
  const keyInventoryStore = new KeyInventoryStore()
  const flashlightStore = new FlashlightStore()
  const giftStore = new GiftStore()
  const woodCrateStore = new WoodCrateStore()
  const magnifierStore = new MagnifierStore()
  const explorationStore = new ExplorationStore()
  const lootIfStore = new LootIfStore()
  const achievementStore = new AchievementStore()
  const puzzleStore = new PuzzleStore()
  const shopStore = new ShopStore()
  const catStore = new CatCompanionStore()
  const catFoodStore = new CatFoodStore()

  if (courseMarkdown) {
    const startInventory = parseCourseStartInventory(courseMarkdown)
    if (
      startInventory.declarations.some(
        ({ grant }) => grant.kind === "puzzle-piece",
      )
    ) {
      const puzzleCatalog = buildPuzzleCatalog(
        parseCoursePuzzleDeclarations(courseMarkdown),
      )
      puzzleStore.configure(
        puzzleCatalog.signature,
        validPuzzleGateConfigurations(puzzleCatalog),
      )
    }
    for (const diagnostic of startInventory.diagnostics) {
      console.warn(
        `Loot: Startinventar auf Folie ${diagnostic.section + 1}: ${diagnostic.message}`,
      )
    }
    for (const diagnostic of seedStartInventory(startInventory.declarations, {
      cat: catStore,
      exploration: explorationStore,
      flashlight: flashlightStore,
      keys: keyInventoryStore,
      magnifier: magnifierStore,
      puzzle: puzzleStore,
      shop: shopStore,
    })) {
      console.warn(`Loot: Startinventar: ${diagnostic}`)
    }
  }
  const achievements = new AchievementManager(
    achievementStore,
    showAchievement,
  )

  const enableAchievements = (): void => {
    const highscore = store.state()
    achievements.highscoreFinished(
      highscore?.finishedAt != null
        ? calculateScore(highscore.config, highscore, highscore.finishedAt)
        : null,
      highscore?.config.maxPoints ?? Number.NaN,
    )
    achievements.enable()
  }

  const spendResource = (kind: ResourceKind): boolean => {
    const allowed = resourceStore.spend(kind)
    const resources = resourceStore.state()
    if (resources) {
      renderResources(resources.gold, resources.diamonds, resources.energy)
    }
    if (!allowed) {
      showInsufficientResource(
        kind === "gold" ? "coins" : kind === "diamonds" ? "gems" : "energy",
      )
    }
    refreshLootIf()
    refreshShops()
    refreshHighscoreInfo()
    return allowed
  }

  const collectTreasureChest = (
    chestId: string,
    reward: ResourceKind,
    amount: number,
  ): boolean => {
    const rewardedAmount =
      reward === "energy"
        ? applyPercentageBonus(amount, shopStore.perk("energy-chest"))
        : amount
    if (!resourceStore.collectChest(chestId, reward, rewardedAmount)) return false
    const resources = resourceStore.state()
    if (!resources) return false
    achievements.chestCollected(resourceStore.collectedChestCounts())
    renderResources(resources.gold, resources.diamonds, resources.energy)
    announceResource(
      rewardedAmount === 1
        ? reward === "diamonds"
          ? "Diamanttruhe geöffnet: einen Diamanten erhalten."
          : reward === "energy"
            ? "Energiekiste geöffnet: einen Energiepunkt erhalten."
            : "Schatztruhe geöffnet: eine Goldmünze erhalten."
        : reward === "diamonds"
          ? "Diamanttruhe geöffnet: " + rewardedAmount + " Diamanten erhalten."
          : reward === "energy"
            ? "Energiekiste geöffnet: " + rewardedAmount + " Energiepunkte erhalten."
            : "Schatztruhe geöffnet: " + rewardedAmount + " Goldmünzen erhalten.",
    )
    refreshLootIf()
    refreshShops()
    notifyCatItemFound()
    refreshHighscoreInfo()
    return true
  }

  const configureResources = (
    gold: number,
    diamonds: number,
    energy?: number,
    goldValue?: number,
    diamondValue?: number,
  ): void => {
    const resources = resourceStore.configure(
      gold,
      diamonds,
      energy,
      goldValue,
      diamondValue,
    )
    achievements.chestCollected(resourceStore.collectedChestCounts())
    renderResources(resources.gold, resources.diamonds, resources.energy)
    refreshTreasureChests()
    refreshLootIf()
    refreshShops()
    refreshHighscoreInfo()
  }

  const api: HighscoreApi = {
    version: VERSION,

    configure(maxPoints, failedCheckPenalty, hintPenalty, graceMinutes, perMinutePenalty) {
      const config = createConfig(
        maxPoints,
        failedCheckPenalty,
        hintPenalty,
        graceMinutes,
        perMinutePenalty,
      )
      store.configure(config)
      achievements.highscoreFinished(null, config.maxPoints)
      refreshHighscoreInfo()
    },

    fail(count = 1) {
      store.fail(count)
      refreshHighscoreInfo()
    },

    hint(count = 1) {
      store.hint(count)
      refreshHighscoreInfo()
    },

    finish() {
      const score = store.finish()
      const state = store.state()
      if (score !== null && state) {
        achievements.highscoreFinished(
          calculateScore(state.config, state, state.finishedAt!),
          state.config.maxPoints,
        )
        showHighscore(score, state.config.maxPoints)
      }
      refreshHighscoreInfo()
      return score
    },

    reset() {
      hideHighscore()
      store.reset()
      const state = store.state()
      achievements.highscoreFinished(
        null,
        state?.config.maxPoints ?? Number.NaN,
      )
      refreshHighscoreInfo()
    },

    score(at) {
      return store.score(at)
    },

    show() {
      const state = store.state()
      if (state?.finalScore !== null && state?.finalScore !== undefined) {
        showHighscore(state.finalScore, state.config.maxPoints)
      }
    },

    enableAchievements() {
      enableAchievements()
    },

    state() {
      return store.state()
    },

    resources(gold, diamonds, energyOrOption, ...options) {
      const parsed = parseResourceOptions([energyOrOption, ...options])
      configureResources(
        gold,
        diamonds,
        parsed.energy,
        parsed.goldValue,
        parsed.diamondValue,
      )
    },
  }

  injectStyles()
  installHighscoreInfo({
    owned: () => shopStore.hasUnlock("highscore-info"),
    score: () => store.score(),
    scoreVisible: () => shopStore.hasUnlock("highscore-value"),
  })
  installGifts({
    isOpened: (giftId) => giftStore.isOpened(giftId),
    open: (giftId) => giftStore.open(giftId),
  })
  installWoodCrates({
    activeTool: () => explorationStore.activeTool(),
    axeTier: () => shopStore.axeTier(),
    damage: (crateId) => woodCrateStore.damage(crateId),
    isAxeCollected: () => explorationStore.isToolCollected("axe"),
    isBroken: (crateId) => woodCrateStore.isBroken(crateId),
    strike: (crateId) =>
      woodCrateStore.strike(
        crateId,
        AXE_TIER_DETAILS[shopStore.axeTier()].power,
      ),
  })
  installCatCompanion({
    collar: () => catStore.selectedCollar(),
    collars: () => catStore.unlockedCollars(),
    collected: () => catStore.isCollected(),
    collectCollar: (color) => {
      const collected = catStore.collectCollar(color)
      if (collected) refreshCatFoodInventory()
      return collected
    },
    collect: (variant) => {
      const collected = catStore.collect(variant)
      if (collected) refreshCatFoodInventory()
      return collected
    },
    isCollarUnlocked: (color) => catStore.isCollarUnlocked(color),
    isUnlocked: (variant) => catStore.isUnlocked(variant),
    selectCollar: (color) => catStore.selectCollar(color),
    select: (variant) => catStore.select(variant),
    selected: () => catStore.selectedVariant(),
    unlocked: () => catStore.unlockedVariants(),
  })
  installLootIf(
    {
      chestCounts: () => resourceStore.collectedChestCounts(),
      magnifierFound: () => magnifierStore.isCollected(),
      resourceState: () => resourceStore.state(),
      unlockedLockIds: () => keyInventoryStore.state().unlockedLocks,
      openedPuzzleColors: () => puzzleStore.solvedColors(),
    },
    lootIfStore,
  )
  installPuzzles(puzzleStore, {
    catalogReady: (total, solved) => {
      achievements.puzzleCatalogReady(total, solved)
      refreshCatFoodInventory()
      refreshLootIf()
      refreshShops()
    },
    changed: () => {
      refreshLootIf()
      refreshShops()
    },
    pieceCollected: () => {
      refreshCatFoodInventory()
      notifyCatItemFound()
    },
    gateSolved: (solved) => {
      achievements.puzzleGateSolved(solved)
      refreshLootIf()
    },
  })
  installSecretSlides({
    found: () => {
      achievements.secretSlideFound()
      recordLootIfSecretSlideVisited()
    },
  })
  installReserveSlides({
    currentEnergy: () => resourceStore.state()?.energy ?? null,
    rewardEnergy: (amount) => {
      if (!resourceStore.exchange({}, { energy: amount })) return false
      const resources = resourceStore.state()
      if (!resources) return false
      renderResources(resources.gold, resources.diamonds, resources.energy)
      refreshLootIf()
      refreshShops()
      return true
    },
    subscribeEnergy: (listener) =>
      resourceStore.subscribe((previous, current) => {
        listener(previous?.energy ?? null, current?.energy ?? null)
      }),
  })
  installSlidePortals()

  void discoverCourseAchievementsDeclaration()
    .then((enabled) => {
      if (enabled) enableAchievements()
    })

  void discoverCourseAchievementCatalog()
    .then((catalog) => {
      const exploration = explorationStore.state()
      achievements.explorationCatalogReady(catalog, {
        dust: exploration.foundDustObjects.length,
        plant: exploration.wateredPlants.length,
        soil: exploration.dugLayers.length,
        solid: exploration.foundInvisibleObjects.length,
      })
    })
    .catch(() => {
      // A missing source must never turn an unknown aggregate into an achievement.
    })
    .catch(() => {
      // The rendered macro remains the fallback when source loading fails.
    })

  void discoverCourseResourceDeclaration()
    .then((declaration) => {
      if (!declaration || resourceStore.state() !== null) return
      configureResources(
        declaration.gold,
        declaration.diamonds,
        declaration.energy,
        declaration.goldValue,
        declaration.diamondValue,
      )
    })
    .catch(() => {
      // The rendered @Ressourcen macro remains the fallback when source loading fails.
    })

  const savedResources = resourceStore.state()
  if (savedResources) {
    renderResources(
      savedResources.gold,
      savedResources.diamonds,
      savedResources.energy,
    )
  }

  installMagnifier({
    collected: () => magnifierStore.isCollected(),
    collect: () => {
      const collected = magnifierStore.collect()
      if (collected) {
        refreshLootIf()
        refreshCatFoodInventory()
        refreshShops()
        notifyCatItemFound()
      }
      return collected
    },
    find: (concealmentId, mode) => {
      if (!explorationStore.findConcealedObject(concealmentId, mode)) return
      const exploration = explorationStore.state()
      achievements.concealmentFound(
        mode,
        mode === "dust"
          ? exploration.foundDustObjects.length
          : exploration.foundInvisibleObjects.length,
      )
    },
    radius: () =>
      percentageRadius(
        MAGNIFIER_RADIUS,
        shopStore.perk("magnifier-radius"),
      ),
  })

  installFlashlight({
    collected: () => flashlightStore.isCollected(),
    collect: () => {
      const collected = flashlightStore.collect()
      if (collected) {
        refreshCatFoodInventory()
        refreshShops()
        notifyCatItemFound()
      }
      return collected
    },
    radius: () =>
      percentageRadius(
        FLASHLIGHT_RADIUS,
        shopStore.perk("flashlight-radius"),
      ),
  })

  installExploration({
    activeTool: () => explorationStore.activeTool(),
    axeTier: () => shopStore.axeTier(),
    collectTool: (kind) => {
      const collected = explorationStore.collectTool(kind)
      if (collected) {
        refreshCatFoodInventory()
        refreshShops()
        notifyCatItemFound()
      }
      return collected
    },
    digLayer: (layerId) => {
      if (!explorationStore.digLayer(layerId)) return false
      achievements.soilDug(explorationStore.state().dugLayers.length)
      return true
    },
    isLayerDug: (layerId) => explorationStore.isLayerDug(layerId),
    isPlantOpened: (plantId) => explorationStore.isPlantOpened(plantId),
    isPlantWatered: (plantId) => explorationStore.isPlantWatered(plantId),
    isToolCollected: (kind) => explorationStore.isToolCollected(kind),
    openPlant: (plantId) => explorationStore.openPlant(plantId),
    setActiveTool: (kind) => explorationStore.setActiveTool(kind),
    waterPlant: (plantId) => {
      if (!explorationStore.waterPlant(plantId)) return false
      achievements.plantBloomed(
        explorationStore.state().wateredPlants.length,
      )
      return true
    },
  })

  const rewardProblem = (product: ShopReward): ShopAvailability | null => {
    switch (product.kind) {
      case "atlas":
        if (shopStore.hasUnlock("atlas")) {
          return { message: "Die Atlaskarte ist bereits im Inventar.", state: "owned" }
        }
        break
      case "collar":
        if (catStore.isCollarUnlocked(product.color)) {
          return { message: "Dieses Katzenhalsband ist bereits freigeschaltet.", state: "owned" }
        }
        break
      case "cat":
        if (catStore.isUnlocked(product.variant)) {
          return { message: "Diese Katzenvariante ist bereits freigeschaltet.", state: "owned" }
        }
        break
      case "unlock":
        if (shopStore.hasEffectiveUnlock(product.unlock)) {
          const message = axeTierForUnlock(product.unlock)
            ? "Diese oder eine bessere Axtstufe ist bereits freigeschaltet."
            : "Diese Verbesserung oder Freischaltung ist bereits vorhanden."
          return { message, state: "owned" }
        }
        if (
          (product.unlock === "atlas-course-counts" || product.unlock === "atlas-slide-info") &&
          !shopStore.hasUnlock("atlas")
        ) {
          return { message: "Finde oder kaufe zuerst die Atlaskarte.", state: "unavailable" }
        }
        if (product.unlock === "highscore-value" && !shopStore.hasUnlock("highscore-info")) {
          return { message: "Finde oder kaufe zuerst das Highscore-Schild.", state: "unavailable" }
        }
        break
      case "tool": {
        const owned = product.tool === "magnifier"
          ? magnifierStore.isCollected()
          : product.tool === "flashlight"
            ? flashlightStore.isCollected()
            : explorationStore.isToolCollected(product.tool)
        if (owned) return { message: "Dieses Werkzeug ist bereits im Inventar.", state: "owned" }
        break
      }
      case "puzzle-piece":
        if (puzzleStore.isPieceCollected(product.color, product.number)) {
          return { message: "Dieses Puzzleteil ist bereits im Inventar.", state: "owned" }
        }
        if (!puzzleStore.canCollectPiece(product.color, product.number)) {
          return {
            message: "Das Puzzleteil gehört zu keinem gültig konfigurierten Puzzletor.",
            state: "unavailable",
          }
        }
        break
    }
    return null
  }

  const checkShopOffer = (
    purchaseId: string,
    offer: ShopOffer,
    host: HTMLElement,
  ): ShopAvailability => {
    const count = shopStore.purchaseCount(purchaseId)
    if (offer.limit !== "unlimited" && count >= offer.limit) {
      return offer.limit === 1
        ? { message: "Dieses Angebot wurde bereits gekauft.", state: "purchased" }
        : { message: "Der Bestand dieses Angebots ist aufgebraucht.", state: "sold-out" }
    }
    const reward = offer.product.kind === "food" ? offer.product.reward : offer.product
    if (reward.kind === "puzzle-piece") {
      const problem = puzzleShopOfferProblem(host, reward.color, reward.number)
      if (problem) return { message: problem, state: "unavailable" }
    }

    const problem = rewardProblem(reward)
    if (problem) {
      return offer.product.kind === "food"
        ? { message: `Futterbelohnung: ${problem.message}`, state: problem.state }
        : problem
    }
    const resources = resourceStore.state()
    if (!resources) {
      return {
        message: "Aktiviere zuerst @Ressourcen(...), damit der Shop Preise abbuchen kann.",
        state: "unavailable",
      }
    }
    if ((offer.price.energy > 0 || (reward.kind === "resource" && reward.resource === "energy")) &&
        resources.energy === null) {
      return {
        message: "Dieses Angebot benötigt den Energiebestand von @Ressourcen(...).",
        state: "unavailable",
      }
    }
    if (!resourceStore.canAfford(offer.price)) {
      return { message: "Für dieses Angebot fehlen Ressourcen.", state: "insufficient" }
    }
    return { message: "Angebot kaufen.", state: "available" }
  }

  const shopAvailability = (
    purchaseId: string,
    offer: ShopOffer,
    host: HTMLElement,
  ): ShopAvailability => ({
    ...checkShopOffer(purchaseId, offer, host),
    remaining: typeof offer.limit === "number" && offer.limit > 1
      ? Math.max(0, offer.limit - shopStore.purchaseCount(purchaseId))
      : undefined,
  })

  const shopGrant = (product: ShopReward): ShopGrant | undefined => {
    if (product.kind === "perk") return product
    if (product.kind === "atlas" || product.kind === "unlock") {
      return { kind: "unlock", unlock: product.unlock }
    }
    return undefined
  }

  const deliverInventoryReward = (product: ShopReward, deliveryId: string): boolean => {
    switch (product.kind) {
      case "tool":
        if (product.tool === "magnifier") return magnifierStore.collect()
        if (product.tool === "flashlight") return flashlightStore.collect()
        return explorationStore.collectTool(product.tool)
      case "collar": return catStore.collectCollar(product.color)
      case "cat": return catStore.collect(product.variant)
      case "puzzle-piece": return puzzleStore.collectPiece(product.color, product.number)
      case "key": return keyInventoryStore.collectKey(deliveryId, product.color)
      default: return true
    }
  }

  const refreshShopDelivery = (product: ShopOffer["product"]): void => {
    const resources = resourceStore.state()
    if (resources) renderResources(resources.gold, resources.diamonds, resources.energy)
    if (product.kind === "key") renderKeyInventory(keyInventoryStore.state().keys)
    refreshCatFoodInventory()
    refreshMagnifier()
    refreshFlashlight()
    refreshExploration()
    refreshWoodCrates()
    refreshPuzzles()
    refreshAtlas()
    refreshCatCompanion()
    refreshHighscoreInfo()
    refreshBonusPickups()
    refreshLootIf()
  }

  const buyShopOffer = (
    purchaseId: string,
    offer: ShopOffer,
    host: HTMLElement,
  ): ShopPurchaseResult => {
    const availability = checkShopOffer(purchaseId, offer, host)
    if (availability.state !== "available") {
      return { message: availability.message, ok: false }
    }

    const { product } = offer
    const deliveryId = `${purchaseId}:${shopStore.purchaseCount(purchaseId) + 1}`
    const credit = product.kind === "resource" ? { [product.resource]: product.amount } : {}
    const result = commitShopTransaction(() =>
      resourceStore.exchange(offer.price, credit, () =>
        shopStore.recordPurchase(
          purchaseId,
          product.kind === "food" ? undefined : shopGrant(product),
          {
            limit: offer.limit,
            deliver: () => product.kind === "food"
              ? catFoodStore.collect("shop-food:" + deliveryId, product.rewardSource, offer.price)
              : deliverInventoryReward(product, "shop-key:" + deliveryId),
          },
        ),
      ),
    )
    if (result !== "committed") {
      return {
        message: result === "storage-error"
          ? "Der Kauf wurde abgebrochen, weil der Browser den Spielstand nicht speichern konnte."
          : "Der Kauf konnte nicht abgeschlossen werden.",
        ok: false,
      }
    }

    refreshShopDelivery(product)
    const message = `Gekauft: ${shopProductText(product).title}.`
    announceResource(message)
    return { message, ok: true }
  }

  const foodReward = (foodId: string): ShopReward | null => {
    const source = catFoodStore.reward(foodId)
    return source ? parseShopReward(source).product : null
  }

  const feedPortion = (foodId: string): boolean => {
    if (!foodId.startsWith("shop-food:")) return catFoodStore.feed(foodId)
    const reward = foodReward(foodId)
    if (!reward) return false
    const problem = rewardProblem(reward)
    if (problem) {
      announceResource(problem.message)
      return false
    }

    const grant = shopGrant(reward)
    const result = commitShopTransaction(() => reward.kind === "resource"
      ? resourceStore.exchange({}, { [reward.resource]: reward.amount }, () => catFoodStore.feed(foodId))
      : catFoodStore.feed(foodId, () => grant
        ? shopStore.recordPurchase("food-reward:" + foodId, grant)
        : deliverInventoryReward(reward, "food-key:" + foodId),
      ),
    )
    if (result !== "committed") {
      announceResource(result === "storage-error"
        ? "Die Portion bleibt im Inventar, weil der Browser den Spielstand nicht speichern konnte."
        : "Die Futterbelohnung konnte nicht ausgegeben werden.",
      )
      return false
    }
    refreshShopDelivery(reward)
    refreshShops()
    return true
  }

  const foodReturnOption = (foodId: string) => {
    const reward = foodReward(foodId)
    if (!reward || rewardProblem(reward)?.state !== "owned") return undefined
    const price = catFoodStore.purchasePrice(foodId)
    if (!price) {
      return { label: "Portion entfernen", detail: "Für diese Portion ist kein Kaufpreis gespeichert." }
    }
    const refund = (["gold", "diamonds", "energy"] as const)
      .filter((resource) => price[resource] > 0)
      .map((resource) => shopProductText({ kind: "resource", resource, amount: price[resource] }).title)
    return { label: "Zurückgeben", detail: `Erstattung: ${refund.join(" + ")}.` }
  }

  const returnFood = (foodId: string): boolean => {
    if (!foodReturnOption(foodId)) return false
    const price = catFoodStore.purchasePrice(foodId)
    const result = commitShopTransaction(() => price
      ? resourceStore.exchange({}, price, () => catFoodStore.returnPortion(foodId))
      : catFoodStore.returnPortion(foodId),
    )
    if (result !== "committed") {
      announceResource(result === "storage-error"
        ? "Die Portion bleibt im Inventar, weil der Browser den Spielstand nicht speichern konnte."
        : "Die Portion konnte nicht zurückgegeben werden. Prüfe den Ressourcenbestand.",
      )
      return false
    }
    const resources = resourceStore.state()
    if (resources) renderResources(resources.gold, resources.diamonds, resources.energy)
    refreshLootIf()
    refreshShops()
    announceResource(price ? "Portion zurückgegeben und Kaufpreis erstattet." : "Portion entfernt.")
    return true
  }

  installCatFood({
    availableIds: () => catFoodStore.availableIds(),
    collect: (foodId) => catFoodStore.collect(foodId),
    feed: feedPortion,
    isCatCollected: () => catStore.isCollected(),
    isCollected: (foodId) => catFoodStore.isCollected(foodId),
    isFed: (foodId) => catFoodStore.isFed(foodId),
    returnOption: foodReturnOption,
    returnPortion: returnFood,
    rewardLabel: (foodId) => {
      const reward = foodReward(foodId)
      return reward ? shopProductText(reward).title : undefined
    },
  })

  installAtlas({
    achievements: () => achievements.progress(),
    courseCountsUnlocked: () => shopStore.hasUnlock("atlas-course-counts"),
    owned: () => shopStore.hasUnlock("atlas"),
    runtime: () => ({
      collectedChestIds: resourceStore.state()?.collectedChests ?? [],
      exploration: explorationStore.state(),
      puzzle: puzzleStore.state(),
      unlockedLockIds: keyInventoryStore.state().unlockedLocks,
    }),
    slideInfoUnlocked: () => shopStore.hasUnlock("atlas-slide-info"),
  })

  installBonusPickups({
    collect: (id, grant) => {
      const recorded = shopStore.recordPurchase("pickup:" + id, grant)
      if (!recorded) return false
      if (grant.kind === "collar" && !catStore.collectCollar(grant.color)) {
        return false
      }
      refreshMagnifier()
      refreshFlashlight()
      refreshExploration()
      refreshWoodCrates()
      refreshAtlas()
      refreshCatCompanion()
      refreshHighscoreInfo()
      refreshLootIf()
      refreshShops()
      refreshBonusPickups()
      refreshCatFoodInventory()
      notifyCatItemFound()
      return true
    },
    collected: (id, grant) =>
      shopStore.isPurchased("pickup:" + id) ||
      (grant.kind === "collar" && catStore.isCollarUnlocked(grant.color)) ||
      (grant.kind === "unlock" &&
        shopStore.hasEffectiveUnlock(grant.unlock)),
  })

  installShops({
    availability: shopAvailability,
    buy: buyShopOffer,
    resources: () => resourceStore.state(),
  })

  installTreasureChests({
    active: (reward) => {
      const resources = resourceStore.state()
      return (
        resources !== null &&
        (reward !== "energy" || resources.energy !== null)
      )
    },
    catalogReady: (totals) => {
      achievements.chestCatalogReady(
        totals,
        resourceStore.collectedChestCounts(),
      )
    },
    classify: (chestId, reward) => {
      if (!resourceStore.classifyCollectedChest(chestId, reward)) return
      achievements.chestCollected(resourceStore.collectedChestCounts())
      refreshLootIf()
    },
    collected: (chestId) => resourceStore.isChestCollected(chestId),
    collect: collectTreasureChest,
  })

  const savedKeys = keyInventoryStore.state()
  if (Object.values(savedKeys.keys).some((count) => count > 0)) {
    renderKeyInventory(savedKeys.keys)
  }

  installKeyPickups({
    collected: (keyId) => keyInventoryStore.isKeyCollected(keyId),
    collect: (keyId, color) => {
      if (!keyInventoryStore.collectKey(keyId, color)) return false
      renderKeyInventory(keyInventoryStore.state().keys)
      announceKeyFound(KEY_COLOR_DETAILS[color].foundMessage)
      notifyCatItemFound()
      return true
    },
    focusInventory: focusKeyInventory,
  })

  installObjectLocks({
    catalogReady: (total) => {
      achievements.lockCatalogReady(
        total,
        keyInventoryStore.state().unlockedLocks.length,
      )
    },
    unlocked: (lockId) => keyInventoryStore.isLockUnlocked(lockId),
    unlock: (lockId, color, target) => {
      const result = keyInventoryStore.useKeyForLock(lockId, color)
      if (result === "unlocked") {
        const inventory = keyInventoryStore.state()
        renderKeyInventory(inventory.keys)
        achievements.lockUnlocked(inventory.unlockedLocks.length)
        lootIfStore.recordOpenedLockTarget(target)
        refreshLootIf()
      }
      return result
    },
  })

  installTimerEventTracking({
    useStart: () => spendResource("energy"),
  })

  installQuizEventTracking({
    active: () => true,
    checkSettled: settleReserveQuizCheck,
    failed: () => store.fail(),
    hint: (count) => store.hint(count),
    includeSection: reserveSlideCountsForCourseProgress,
    progress: updateHighscoreInfoProgress,
    solved: (quiz) => {
      rewardReserveQuiz(quiz)
      recordLootIfQuizSolved(quiz)
      notifyCatTaskSolved()
    },
    allSolved: () => achievements.quizzesCompleted(),
    courseCompleted: () => api.finish() !== null,
    useCheck: (quiz) => {
      if (reserveQuizCheckIsFree(quiz)) return true
      deferReserveEntryForQuiz(quiz)
      const allowed = spendResource("energy")
      if (!allowed) settleReserveQuizCheck(quiz)
      return allowed
    },
    useHint: () => spendResource("gold"),
    useResolve: () => spendResource("diamonds"),
  })

  window.__LIA_LOOT_HIGHSCORE__ = api
}

function claimRuntime(): LootRuntimeState | null {
  const current = window.__LIA_LOOT_RUNTIME__
  if (current?.status === "booting" || current?.status === "ready") {
    return null
  }
  if (window.__LIA_LOOT_HIGHSCORE__) {
    window.__LIA_LOOT_RUNTIME__ = { version: VERSION, status: "ready" }
    return null
  }

  const runtime: LootRuntimeState = { version: VERSION, status: "booting" }
  window.__LIA_LOOT_RUNTIME__ = runtime
  return runtime
}

async function start(runtime: LootRuntimeState): Promise<void> {
  try {
    // Visual compiler markers must disappear before source identity discovery,
    // which can legitimately take several seconds in the LiveEditor.
    injectStyles()
    installCourseMarkdownCapture()
    installInlineRevealRendering()
    await prepareLiaCourseIdentity(discoverCourseIdentity)
    boot(await discoverCourseMarkdown())
    if (window.__LIA_LOOT_RUNTIME__ === runtime) runtime.status = "ready"
  } catch (error) {
    if (window.__LIA_LOOT_RUNTIME__ === runtime) runtime.status = "failed"
    console.error("[lia-loot] Initialisierung fehlgeschlagen.", error)
  }
}

const runtime = claimRuntime()
if (runtime) void start(runtime)
