import type { CoursePuzzleEconomy, CoursePuzzleGateDeclaration, CoursePuzzleShopPiece } from "./puzzle-declarations.ts"
import type { KeyColor } from "./key-colors.ts"
import { RESOURCE_KINDS, type ResourceCounts } from "./types.ts"

type BudgetGate = Pick<CoursePuzzleGateDeclaration, "section" | "sourceOrder"> & { onlyOnSlide: boolean }

export interface PuzzleShopBudget {
  gate: BudgetGate
  groups: CoursePuzzleShopPiece[][]
}

export function puzzleOfferLocation(offer: CoursePuzzleShopPiece): string {
  return `Folie ${offer.section + 1}, Zeile ${offer.line}, Angebot ${offer.offer}`
}

export function puzzleOfferBlock(
  offer: CoursePuzzleShopPiece,
  gate: BudgetGate,
  color: KeyColor,
  economy: CoursePuzzleEconomy | undefined,
  puzzleGateSections: ReadonlyMap<KeyColor, number>,
): string | null {
  if (offer.section > gate.section || (offer.section === gate.section && offer.sourceOrder >= gate.sourceOrder)) {
    return "wird erst hinter seinem eigenen Tor angeboten"
  }
  if (offer.puzzlePrerequisites.includes(color)) {
    return "wird über @lootif erst nach dem Öffnen seines eigenen Tors freigegeben"
  }
  if (!economy || economy.usesScripts) return null
  if (!gate.onlyOnSlide && offer.puzzlePrerequisites.some((required) =>
    (puzzleGateSections.get(required) ?? gate.section) > gate.section,
  )) return "wird erst durch ein Puzzletor auf einer späteren gesperrten Folie freigegeben"

  const first = economy.configurations.find(({ conditional }) => !conditional)
  if (offer.price.energy > 0 && !economy.configurations.some((configuration) =>
    configuration.energy !== undefined &&
    (configuration === first || configuration.section <= gate.section || gate.onlyOnSlide),
  )) return "benötigt Energie als Preis, der Kurs aktiviert bis zum Tor keinen Energiebestand mit @Ressourcen(...)"
  if (economy.configurations.length === 0) return "benötigt einen mit @Ressourcen(...) aktivierten Bestand"
  return null
}

function accessibleBefore(
  source: { section: number; sourceOrder: number },
  gate: BudgetGate,
): boolean {
  return source.section < gate.section ||
    (source.section === gate.section && (!gate.onlyOnSlide || source.sourceOrder < gate.sourceOrder))
}

interface BudgetState {
  remaining: ResourceCounts
  conditional: boolean
}

const MAX_BUDGET_STATES = 512

function afterPurchases(
  states: BudgetState[],
  offers: CoursePuzzleShopPiece[],
): BudgetState[] | null {
  const following = new Map<string, BudgetState>()
  for (const { remaining, conditional } of states) {
    for (const { price, conditional: offerCondition } of offers) {
      if (RESOURCE_KINDS.some((kind) => remaining[kind] < price[kind])) continue
      const balance = {
        gold: remaining.gold - price.gold,
        diamonds: remaining.diamonds - price.diamonds,
        energy: remaining.energy - price.energy,
      }
      const key = `${balance.gold}:${balance.diamonds}:${balance.energy}`
      const restricted = conditional || offerCondition
      if (following.get(key)?.conditional !== false) {
        following.set(key, { remaining: balance, conditional: restricted })
      }
      if (following.size > MAX_BUDGET_STATES) return null
    }
  }
  return [...following.values()]
}

export function auditPuzzleBudget(
  economy: CoursePuzzleEconomy,
  current: PuzzleShopBudget,
  previous: PuzzleShopBudget[],
): { reason: string; error: boolean } | null {
  const start = economy.configurations.find(({ conditional }) => !conditional)
  if (!start) {
    return { reason: "Der Startbestand hängt von zur Laufzeit aktivierten Ressourcen ab.", error: false }
  }
  const differentConfiguration = economy.configurations.some(({ gold, diamonds, energy, conditional }) =>
    conditional || gold !== start.gold || diamonds !== start.diamonds || energy !== start.energy,
  )
  const { gate } = current
  const route = [...previous.filter((earlier) => earlier.gate.section < gate.section), current]
  const added = new Set<CoursePuzzleEconomy["gains"][number]>()
  let states: BudgetState[] = [{
    remaining: { gold: Math.floor(start.gold), diamonds: Math.floor(start.diamonds), energy: Math.floor(start.energy ?? 0) },
    conditional: false,
  }]

  for (const checkpoint of route) {
    for (const gain of economy.gains) {
      if (added.has(gain) || !accessibleBefore(gain, checkpoint.gate)) continue
      added.add(gain)
      for (const { remaining } of states) {
        remaining[gain.resource] = Math.min(Number.MAX_SAFE_INTEGER, remaining[gain.resource] + gain.amount)
      }
    }
    for (const offers of checkpoint.groups) {
      const updated = afterPurchases(states, offers)
      if (!updated) return { reason: "Die vielen Preisalternativen erfordern eine Prüfung im Spiel.", error: false }
      states = updated
    }
  }

  const uncertainIncome = economy.usesScripts || differentConfiguration ||
    economy.uncertainIncome.some((source) => accessibleBefore(source, gate) || gate.onlyOnSlide) ||
    (gate.onlyOnSlide && economy.gains.some((gain) => !added.has(gain)))
  if (!states.length) {
    return uncertainIncome
      ? {
          reason: "Der statisch ermittelte Bestand reicht für die benötigten Käufe nicht aus. Zusätzliche Ressourcenquellen oder Kurseinstellungen wirken erst im Spiel.",
          error: false,
        }
      : {
          reason: "Startbestand und erreichbare Truhen reichen zusammen nicht für alle benötigten Shop-Puzzleteile aus.",
          error: true,
        }
  }
  if (states.every((state) => state.conditional) || economy.usesScripts || differentConfiguration ||
      economy.quizSections.some((section) => section <= gate.section) ||
      economy.optionalSpending.some((source) => accessibleBefore(source, gate))) {
    return {
      reason: "Eine Kaufroute ist rechnerisch möglich. Freigabebedingungen, Quizaktionen oder optionale Ausgaben können die Erreichbarkeit im Spiel ändern.",
      error: false,
    }
  }
  return null
}
