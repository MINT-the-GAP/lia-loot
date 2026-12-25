import { parseCollectibleOptions } from "./collectible-visibility.ts"
import {
  parseBonusPickupOptions,
  type BonusPickupKind,
} from "./bonus-options.ts"
import {
  extractConcealmentOptions,
  type ConcealmentMode,
} from "./concealment.ts"
import {
  parseExplorationOptions,
  type RevealLayerOption,
} from "./exploration-options.ts"
import { isKeyColorRequest, type KeyColor } from "./key-colors.ts"
import {
  parseLockOptions,
  parseLockSpecification,
} from "./lock-options.ts"
import { parseLootIfOptions, type LootIfOptions } from "./loot-if-options.ts"
import { parseCourseQuizCounts } from "./quiz-catalog.ts"
import { buildPuzzleCatalog } from "./puzzle-catalog.ts"
import type {
  CoursePuzzleDiscovery,
  CoursePuzzleEconomy,
  CoursePuzzleGateDeclaration,
  CoursePuzzlePieceDeclaration,
  CoursePuzzleShopPiece,
} from "./puzzle-declarations.ts"
import { parsePuzzlePieceOptions } from "./puzzle-options.ts"
import { parseResourceOptions } from "./resource-options.ts"
import { parseShopOptions, type ShopOffer } from "./shop-options.ts"
import { resolveSurfaceTarget } from "./surface-targets.ts"
import { resolveTemplateTarget } from "./template-targets.ts"
import type { ResourceKind } from "./types"
import type { LiaCourseSourceIdentity } from "./course-identity.ts"

export type {
  CoursePuzzleDiscovery,
  CoursePuzzleGateDeclaration,
  CoursePuzzlePieceDeclaration,
} from "./puzzle-declarations.ts"

export interface CourseChestDeclaration {
  baseId: string
  placement: string
  reward: ResourceKind
  section: number
}

export interface CourseKeyDeclaration {
  baseId: string
  options: string
  section: number
}

export interface CourseLockDeclaration {
  baseId: string
  target: string
  color: KeyColor
  onlyOnSlide: boolean
  section: number
}

export interface CourseResourceDeclaration {
  gold: number
  diamonds: number
  energy?: number
  goldValue?: number
  diamondValue?: number
  section: number
}

export interface CourseSecretSlideDeclaration {
  section: number
}

export interface CourseReserveSlideDeclaration {
  energy: number | null
  section: number
}

export interface CourseChestDiscovery {
  declarations: CourseChestDeclaration[]
  catalog: CourseChestDeclaration[]
}

export interface CourseLockDiscovery {
  declarations: CourseLockDeclaration[]
  catalog: CourseLockDeclaration[]
}

export interface CourseAchievementCatalog {
  dust: number
  plant: number
  soil: number
  solid: number
}

const CHEST_MACRO_OCCURRENCE =
  /@(Schatztruhe|Diamanttruhe|Diamantentruhe|Energiekiste|Energietruhe)(?![\p{L}\p{N}_])(?:\s*\(\s*([^()\r\n]*)\s*\))?/gu
const KEY_MACRO =
  /^\s*@Schluessel(?:\s*\(\s*([^()\r\n]*)\s*\))?\s*$/
const LOCK_MACRO = /^\s*@Schloss\s*\(\s*([^()\r\n]+)\s*\)\s*$/
const INTERNAL_CHEST_MACRO =
  /^\s*@LootTruhe_\s*\(\s*([^,()\r\n]+)\s*,\s*([^,()\r\n]*)\s*,\s*(gold|diamonds|energy)\s*\)\s*$/i
const INTERNAL_LOCK_MACRO =
  /^\s*@LootSchloss_\s*\(\s*([^,()\r\n]+)\s*,\s*([^,()\r\n]+)\s*,\s*([^,()\r\n]+)\s*\)\s*$/
const ACHIEVEMENT_ITEM_MACRO =
  /^\s*@(Schluessel|Lupe|Taschenlampe|Schaufel|Giesskanne|Axt)(?:\s*\(\s*([^()\r\n]*)\s*\))?\s*$/iu
const BONUS_ITEM_MACRO =
  /^\s*@(Atlaskarte|HighscoreInfo|Perk)(?:\s*\(\s*([^()\r\n]*)\s*\))?\s*$/iu
const INTERNAL_KEY_MACRO =
  /^\s*@LootSchluessel_\s*\(\s*([^,()\r\n]+)\s*,\s*([^,()\r\n]*)\s*\)\s*$/iu
const INTERNAL_MAGNIFIER_MACRO =
  /^\s*@LootLupe_\s*\(\s*([^,()\r\n]+)\s*,\s*([^,()\r\n]*)\s*\)\s*$/iu
const INTERNAL_FLASHLIGHT_MACRO =
  /^\s*@LootTaschenlampe_\s*\(\s*([^,()\r\n]+)\s*,\s*([^,()\r\n]*)\s*\)\s*$/iu
const INTERNAL_TOOL_MACRO =
  /^\s*@LootWerkzeug_\s*\(\s*([^,()\r\n]+)\s*,\s*(shovel|watering-can|axe)\s*,\s*([^,()\r\n]*)\s*\)\s*$/iu
const INTERNAL_REVEAL_START_MACRO =
  /^\s*@LootRevealStart_\s*\(\s*([^,()\r\n]+)\s*,\s*(erde|pflanze)\s*,\s*([^,()\r\n]*)\s*\)\s*$/iu
const INTERNAL_REVEAL_END_MACRO =
  /^\s*@LootRevealEnd_\s*\(\s*(erde|pflanze)\s*\)\s*$/iu
const INTERNAL_HIDDEN_MACRO =
  /^\s*@LootVersteckt_\s*\(\s*([^,()\r\n]+)\s*,\s*(solid|dust)\s*,[\s\S]*\)\s*$/iu
const RESOURCE_MACRO =
  /^\s*@Ressourcen\s*\(\s*([^()\r\n]*)\s*\)\s*$/
const SECRET_SLIDE_MACRO = /^\s*@Geheimfolie\s*$/
const RESERVE_SLIDE_MACRO =
  /^\s*@Reservefolie(?:\s*\(\s*([^()\r\n]*)\s*\))?\s*$/iu
const PUZZLE_PIECE_PREFIX = /@Puzzleteil(?![\p{L}\p{N}_])/giu
const SHOP_PREFIX = /@Shop\s*\(/gu
const PUZZLE_GATE_MACRO =
  /^\s*@Puzzletor(?:\s*\(\s*([^()\r\n]*)\s*\))?\s*$/iu
const ACHIEVEMENTS_MACRO =
  /^\s*@(achievements|erfolge)\s*$/i
const NONNEGATIVE_NUMBER_LITERAL =
  /^\+?(?:(?:\d+(?:\.\d*)?)|(?:\.\d+))(?:e[+-]?\d+)?$/i
const MAX_SOURCE_LENGTH = 10 * 1024 * 1024
const SOURCE_TIMEOUT = 4000
const SOURCE_RETRY_DELAYS = [0, 300, 1000] as const
export const DEFAULT_COURSE_VERSION = "0.0.1"

const MACRO_REWARD: Readonly<Record<string, ResourceKind>> = {
  Schatztruhe: "gold",
  Diamanttruhe: "diamonds",
  Diamantentruhe: "diamonds",
  Energiekiste: "energy",
  Energietruhe: "energy",
}

interface ChestMacroOccurrence {
  macro: string
  placement: string
}

function chestMacroOccurrences(line: string): ChestMacroOccurrence[] {
  const occurrences: ChestMacroOccurrence[] = []
  const matcher = new RegExp(CHEST_MACRO_OCCURRENCE)
  let cursor = 0

  while (true) {
    const match = matcher.exec(line)
    if (!match) break
    if (line.slice(cursor, match.index).trim() !== "") return []
    occurrences.push({
      macro: match[1],
      placement: (match[2] ?? "").trim(),
    })
    cursor = matcher.lastIndex
  }

  return line.slice(cursor).trim() === "" ? occurrences : []
}

interface Fence {
  marker: "`" | "~"
  length: number
}

type RawCodeBlock =
  | "script"
  | "style"
  | "pre"
  | "code"
  | "textarea"
  | "template"

interface LiaRuntime {
  compile?: (markdown: string) => unknown
  defaultCourseURL?: string
  fetch?: typeof window.fetch
  jit?: (markdown: string) => unknown
}

type CourseMarkdownListener = (markdown: string) => void

export interface VisibleCourseLine {
  content: string
  rawContent: string
  lineNumber: number
  lootIfPuzzleColors: KeyColor[]
  lootIfCatalogEligible: boolean
  lootIfDepth: number
  revealDepth: number
  section: number
}

interface LootIfFrame {
  closed: boolean
  options: LootIfOptions | false
}

interface PendingVisibleCourseLine extends VisibleCourseLine {
  lootIfFrames: LootIfFrame[]
}

export type RevealContainerKind = "soil" | "plant"

export interface CourseInlineRevealDeclaration {
  catalogEligible: boolean
  content: string
  deferred: boolean
  kind: RevealContainerKind
  options: string
  section: number
  trailingSource: string
}

export interface CourseGiftDeclaration {
  content: string
  section: number
  sourceOrder: number
}

export interface CourseCatFoodDeclaration {
  content: string
  section: number
  sourceOrder: number
}

export interface CourseWoodCrateDeclaration {
  content: string
  section: number
  sourceOrder: number
}

const REVEAL_START_MACRO =
  /^\s*@(Erdhaufen|Pflanze|Blume)(?:\s*\(\s*([^()\r\n]*)\s*\))?\s*$/iu
const REVEAL_END_MACRO = /^\s*@Ende(Erdhaufen|Pflanze|Blume)\s*$/iu
const LOOT_IF_START_PREFIX = /^\s*@lootif\b/iu
const LOOT_IF_START_MACRO =
  /^\s*@lootif\s*\(\s*([^()\r\n]*)\s*\)\s*$/iu
const INTERNAL_LOOT_IF_START_PREFIX = /^\s*@LootIfStart_\b/u
const INTERNAL_LOOT_IF_START_MACRO =
  /^\s*@LootIfStart_\s*\(\s*([^,()\r\n]+)\s*,\s*([^()\r\n]*)\s*\)\s*$/u
const LOOT_IF_END_MACRO =
  /^\s*@(Endelootif|EndeLootif|endlootif|EndLootIf)\s*$/u
const INTERNAL_LOOT_IF_END_MACRO = /^\s*@LootIfEnd_\s*$/u

function revealContainerKind(name: string): RevealContainerKind {
  return name.toLocaleLowerCase("de-DE") === "erdhaufen" ? "soil" : "plant"
}

function lootIfStartOptions(line: string): LootIfOptions | false | null {
  const publicStart = LOOT_IF_START_MACRO.exec(line)
  if (publicStart) return parseLootIfOptions(publicStart[1])
  if (LOOT_IF_START_PREFIX.test(line)) return false

  const internalStart = INTERNAL_LOOT_IF_START_MACRO.exec(line)
  if (internalStart) return parseLootIfOptions(internalStart[2])
  return INTERNAL_LOOT_IF_START_PREFIX.test(line) ? false : null
}

function isLootIfEnd(line: string): boolean {
  return LOOT_IF_END_MACRO.test(line) || INTERNAL_LOOT_IF_END_MACRO.test(line)
}

let cachedCourseMarkdown: string | null = null
let courseMarkdownPromise: Promise<string | null> | null = null
const capturedCourseMethods = new WeakSet<Function>()
const courseMarkdownListeners = new Set<CourseMarkdownListener>()

function rememberCourseMarkdown(value: unknown): boolean {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_SOURCE_LENGTH ||
    value === cachedCourseMarkdown
  ) {
    return false
  }
  cachedCourseMarkdown = value
  return true
}

function publishCourseMarkdown(markdown: string): void {
  for (const listener of courseMarkdownListeners) {
    try {
      listener(markdown)
    } catch (error) {
      console.error(
        "Loot: LiveEditor-Kursquelle konnte nicht aktualisiert werden.",
        error,
      )
    }
  }
}

function wrapCourseCompiler(
  lia: LiaRuntime,
  method: "compile" | "jit",
): void {
  const original = lia[method]
  if (typeof original !== "function" || capturedCourseMethods.has(original)) {
    return
  }

  const wrapped = function (this: unknown, markdown: string): unknown {
    const result = Reflect.apply(original, this, arguments)
    const changed = rememberCourseMarkdown(markdown)
    if (changed) publishCourseMarkdown(markdown)
    return result
  }
  capturedCourseMethods.add(wrapped)
  lia[method] = wrapped
}

function liveEditorCompileButton(): HTMLButtonElement | null {
  if (window.parent === window) return null
  try {
    const parentDocument = window.parent.document
    const preview = parentDocument.getElementById("liascript-preview")
    if (
      preview?.tagName !== "IFRAME" ||
      (preview as HTMLIFrameElement).contentWindow !== window
    ) {
      return null
    }

    const iconButton = parentDocument
      .querySelector(".bi-arrow-counterclockwise")
      ?.closest<HTMLButtonElement>("button")
    if (iconButton) return iconButton

    return (
      [...parentDocument.querySelectorAll<HTMLButtonElement>("button")].find(
        (button) =>
          /(?:compile|kompil|recompile|aktualisier|neu laden)/iu.test(
            `${button.title} ${button.getAttribute("aria-label") ?? ""}`,
          ),
      ) ?? null
    )
  } catch {
    return null
  }
}

function requestLiveEditorCourseSource(): void {
  if (cachedCourseMarkdown !== null || courseSourceUrl() !== null) return

  // The LiveEditor exposes no source getter and Loot first runs inside the
  // initial JIT call. Reusing its public compile control produces one second
  // JIT call, which the wrappers above can capture without opening fail-closed
  // secret slides or reaching into Monaco/Vue internals.
  const button = liveEditorCompileButton()
  if (!button || button.disabled) return
  window.setTimeout(() => {
    if (button.isConnected && !button.disabled) button.click()
  }, 0)
}

export function onCourseMarkdownChange(
  listener: CourseMarkdownListener,
): () => void {
  courseMarkdownListeners.add(listener)
  return () => courseMarkdownListeners.delete(listener)
}

export function installCourseMarkdownCapture(): void {
  const lia = (window as Window & { LIA?: LiaRuntime }).LIA
  if (!lia) return
  wrapCourseCompiler(lia, "compile")
  wrapCourseCompiler(lia, "jit")
  requestLiveEditorCourseSource()
}

function maskHtmlComments(
  line: string,
  startsInComment: boolean,
): { visible: string; inComment: boolean } {
  let visible = ""
  let cursor = 0
  let inComment = startsInComment

  while (cursor < line.length) {
    if (inComment) {
      const end = line.indexOf("-->", cursor)
      if (end < 0) {
        visible += " ".repeat(line.length - cursor)
        return { visible, inComment: true }
      }
      visible += " ".repeat(end + 3 - cursor)
      cursor = end + 3
      inComment = false
      continue
    }

    const start = line.indexOf("<!--", cursor)
    if (start < 0) {
      visible += line.slice(cursor)
      break
    }
    visible += line.slice(cursor, start)
    visible += " ".repeat(4)
    cursor = start + 4
    inComment = true
  }

  return { visible, inComment }
}

function fenceAtStart(line: string): Fence | null {
  const match = /^ {0,3}(`{3,}|~{3,})/.exec(line)
  if (!match) return null
  return {
    marker: match[1][0] as Fence["marker"],
    length: match[1].length,
  }
}

function closesFence(line: string, fence: Fence): boolean {
  const match = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line)
  return (
    match !== null &&
    match[1][0] === fence.marker &&
    match[1].length >= fence.length
  )
}

function maskInlineCode(line: string): string {
  let result = ""
  let delimiterLength = 0

  for (let index = 0; index < line.length; ) {
    if (line[index] === "`" && line[index - 1] !== "\\") {
      let end = index + 1
      while (line[end] === "`") end += 1
      const runLength = end - index
      if (delimiterLength === 0) delimiterLength = runLength
      else if (delimiterLength === runLength) delimiterLength = 0
      result += " ".repeat(runLength)
      index = end
      continue
    }

    result += delimiterLength === 0 ? line[index] : " "
    index += 1
  }

  return result
}

function normalizedInvocation(macro: string, placement: string): string {
  const normalizedPlacement = placement
    .split(";")
    .map((part) => part.trim().toLowerCase())
    .join(";")
  return `${macro}(${normalizedPlacement})`
}

function hash(value: string): string {
  let result = 0x811c9dc5
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index)
    result = Math.imul(result, 0x01000193)
  }
  return (result >>> 0).toString(36)
}

export function courseSourceRevision(markdown: string): string {
  const normalized = markdown
    .replace(/^\uFEFF/u, "")
    .replace(/\r\n?/gu, "\n")
  return `${normalized.length.toString(36)}-${hash(normalized)}`
}

export function parseCourseVersion(markdown: string): string {
  const header = /^\s*<!--([\s\S]*?)-->/u.exec(
    markdown.replace(/^\uFEFF/u, ""),
  )
  if (!header) return DEFAULT_COURSE_VERSION

  const version = /^\s*version\s*:\s*(.*?)\s*$/imu.exec(header[1])?.[1]?.trim()
  return version || DEFAULT_COURSE_VERSION
}

export function visibleCourseLines(markdown: string): VisibleCourseLine[] {
  const lines: PendingVisibleCourseLine[] = []
  let fence: Fence | null = null
  let inHtmlComment = false
  let rawCodeBlock: RawCodeBlock | null = null
  let section = -1
  const revealContainers: RevealContainerKind[] = []
  let lootIfFrames: LootIfFrame[] = []

  for (const [lineIndex, rawLine] of markdown.split(/\r?\n/).entries()) {
    const masked = maskHtmlComments(rawLine, inHtmlComment)
    inHtmlComment = masked.inComment

    if (fence) {
      if (closesFence(masked.visible, fence)) fence = null
      continue
    }

    const openingFence = fenceAtStart(masked.visible)
    if (openingFence) {
      fence = openingFence
      continue
    }

    if (rawCodeBlock) {
      if (new RegExp(`</${rawCodeBlock}\\s*>`, "i").test(masked.visible)) {
        rawCodeBlock = null
      }
      continue
    }

    const rawCodeOpening =
      /<(script|style|pre|code|textarea|template)(?:\s|>)/i.exec(
        masked.visible,
      )
    if (rawCodeOpening) {
      const tag = rawCodeOpening[1].toLowerCase() as RawCodeBlock
      if (!new RegExp(`</${tag}\\s*>`, "i").test(masked.visible)) {
        rawCodeBlock = tag
      }
      continue
    }

    if (/^(?: {4}|\t)/.test(masked.visible)) continue
    const visibleLine = maskInlineCode(masked.visible)
    if (/^ {0,3}#{1,6}(?:\s+|$)/.test(visibleLine)) {
      section += 1
      // Runtime ranges are scoped to one rendered LiaScript slide. An open
      // source range must therefore never capture declarations on a later one.
      lootIfFrames = []
      revealContainers.length = 0
    }
    if (isLootIfEnd(visibleLine)) {
      const frame = lootIfFrames.pop()
      if (frame) frame.closed = true
    }
    const closingReveal = REVEAL_END_MACRO.exec(visibleLine)
    if (
      closingReveal &&
      revealContainers[revealContainers.length - 1] ===
        revealContainerKind(closingReveal[1])
    ) {
      revealContainers.pop()
    }
    lines.push({
      content: visibleLine,
      rawContent: rawLine,
      lineNumber: lineIndex + 1,
      lootIfPuzzleColors: lootIfFrames.flatMap(({ options }) =>
        options && options.condition?.kind === "puzzle-gate-opened" ? [options.condition.color] : [],
      ),
      lootIfCatalogEligible: true,
      lootIfDepth: lootIfFrames.length,
      lootIfFrames: [...lootIfFrames],
      revealDepth: revealContainers.length,
      section,
    })
    const openingReveal = REVEAL_START_MACRO.exec(visibleLine)
    if (openingReveal) {
      revealContainers.push(revealContainerKind(openingReveal[1]))
    }
    const lootIfOptions = lootIfStartOptions(visibleLine)
    if (lootIfOptions !== null) {
      lootIfFrames.push({ closed: false, options: lootIfOptions })
    }
  }

  return lines.map(({ lootIfFrames: frames, ...line }) => ({
    ...line,
    lootIfCatalogEligible: frames.every(
      (frame) => frame.closed && Boolean(frame.options && frame.options.valid),
    ),
  }))
}

function emptyCourseAchievementCatalog(): CourseAchievementCatalog {
  return {
    dust: 0,
    plant: 0,
    soil: 0,
    solid: 0,
  }
}

function addAchievementCatalog(
  target: CourseAchievementCatalog,
  source: CourseAchievementCatalog,
  multiplier = 1,
): void {
  target.dust += source.dust * multiplier
  target.plant += source.plant * multiplier
  target.soil += source.soil * multiplier
  target.solid += source.solid * multiplier
}

function validPuzzleAchievementSourceOrders(markdown: string): Set<number> {
  const puzzleCatalog = buildPuzzleCatalog(
    parseCoursePuzzleDeclarations(markdown),
  )
  const validColors = new Set(
    puzzleCatalog.gates
      .filter((gate) => gate.valid && gate.color !== null)
      .map((gate) => gate.color!),
  )
  return new Set(
    puzzleCatalog.pieces
      .filter(
        (piece) =>
          piece.valid &&
          piece.color !== null &&
          validColors.has(piece.color),
      )
      .map((piece) => piece.sourceOrder),
  )
}

function achievementCatalogForOptions(
  concealment: ConcealmentMode | null,
  layers: readonly RevealLayerOption[],
): CourseAchievementCatalog {
  const catalog = emptyCourseAchievementCatalog()
  if (concealment) catalog[concealment] += 1
  for (const layer of layers) {
    catalog[layer.kind] += 1
    if (layer.concealment) catalog[layer.concealment] += 1
  }
  return catalog
}

interface ParsedAchievementOptions {
  catalog: CourseAchievementCatalog
  valid: boolean
  values: string[]
}

function parseAchievementOptions(rawOptions: string): ParsedAchievementOptions {
  const visibility = parseCollectibleOptions(rawOptions)
  const exploration = parseExplorationOptions(visibility.values)
  const concealment = extractConcealmentOptions(exploration.values)
  return {
    catalog: achievementCatalogForOptions(
      concealment.mode,
      exploration.layers,
    ),
    valid:
      visibility.errors.length === 0 &&
      concealment.errors.length === 0,
    values: concealment.values,
  }
}

const CATALOG_NUMBER_LIKE_TOKEN =
  /^[+-]?(?:(?:\d+(?:[.,]\d*)?)|(?:[.,]\d+))(?:e[+-]?\d+)?$/iu
const CHEST_FOG_OPTION_TOKENS = new Set([
  "darkness",
  "dunkel",
  "dunkelheit",
  "fog",
  "nebel",
])

function chestOptionsWithoutAmount(
  rawSpecification: string,
): { options: string; valid: boolean } {
  const tokens = rawSpecification
    .split(";")
    .map((token) => token.trim())
    .filter(Boolean)
  let valid = true
  let fogSeen = false

  if (tokens[0] && CATALOG_NUMBER_LIKE_TOKEN.test(tokens[0])) {
    const token = tokens.shift()!
    const amount = Number(token)
    if (
      !/^\d+$/u.test(token) ||
      !Number.isSafeInteger(amount) ||
      amount <= 0
    ) {
      valid = false
    }
  }

  const options = tokens.filter((token) => {
    if (CATALOG_NUMBER_LIKE_TOKEN.test(token)) {
      valid = false
      return false
    }
    const normalized = token
      .normalize("NFKC")
      .toLocaleLowerCase("de-DE")
    if (!CHEST_FOG_OPTION_TOKENS.has(normalized)) return true
    if (fogSeen) valid = false
    fogSeen = true
    return false
  })

  return {
    options: options.join("; "),
    valid,
  }
}

function chestAchievementCatalog(
  rawSpecification: string,
): CourseAchievementCatalog | null {
  const amount = chestOptionsWithoutAmount(rawSpecification)
  const parsed = parseAchievementOptions(amount.options)
  if (!amount.valid || !parsed.valid) return null

  const placements = new Set<string>()
  for (const value of parsed.values) {
    const placement =
      resolveSurfaceTarget(value) ?? resolveTemplateTarget(value)
    if (!placement) return null
    placements.add(placement)
  }

  const multiplier = placements.size > 0 ? placements.size : 1
  const catalog = emptyCourseAchievementCatalog()
  addAchievementCatalog(catalog, parsed.catalog, multiplier)
  return catalog
}

function keyAchievementCatalog(
  rawSpecification: string,
): CourseAchievementCatalog | null {
  const parsed = parseAchievementOptions(rawSpecification)
  if (!parsed.valid) return null

  let colorSeen = false
  let placementSeen = false
  for (const value of parsed.values) {
    if (resolveSurfaceTarget(value)) {
      if (placementSeen) return null
      placementSeen = true
      continue
    }
    if (isKeyColorRequest(value)) {
      if (colorSeen) return null
      colorSeen = true
      continue
    }
    return null
  }
  return parsed.catalog
}

function simpleItemAchievementCatalog(
  rawSpecification: string,
): CourseAchievementCatalog | null {
  const parsed = parseAchievementOptions(rawSpecification)
  return parsed.valid && parsed.values.length === 0
    ? parsed.catalog
    : null
}

function revealAchievementCatalog(
  kind: RevealContainerKind,
  rawSpecification: string,
): CourseAchievementCatalog | null {
  const baseOption = kind === "soil" ? "erde" : "pflanze"
  const parsed = parseAchievementOptions(
    rawSpecification.trim()
      ? baseOption + "; " + rawSpecification
      : baseOption,
  )
  const layerTotal = parsed.catalog.soil + parsed.catalog.plant
  if (
    !parsed.valid ||
    parsed.values.length > 0 ||
    layerTotal !== 1 ||
    parsed.catalog[kind] !== 1
  ) {
    return null
  }
  return parsed.catalog
}

function publicItemAchievementCatalog(
  line: string,
): CourseAchievementCatalog | null | undefined {
  const chests = chestMacroOccurrences(line)
  if (chests.length > 0) {
    const catalog = emptyCourseAchievementCatalog()
    for (const chest of chests) {
      const item = chestAchievementCatalog(chest.placement)
      if (item) addAchievementCatalog(catalog, item)
    }
    return catalog
  }

  const bonus = BONUS_ITEM_MACRO.exec(line)
  if (bonus) {
    const name = bonus[1].toLocaleLowerCase("de-DE")
    const kind: BonusPickupKind =
      name === "atlaskarte"
        ? "atlas"
        : name === "highscoreinfo"
          ? "highscore-info"
          : "perk"
    const parsed = parseBonusPickupOptions(kind, bonus[2] ?? "")
    return parsed.valid
      ? achievementCatalogForOptions(parsed.concealment, parsed.layers)
      : null
  }

  const match = ACHIEVEMENT_ITEM_MACRO.exec(line)
  if (!match) return undefined
  const name = match[1].toLocaleLowerCase("de-DE")
  const options = (match[2] ?? "").trim()
  if (name === "schluessel") return keyAchievementCatalog(options)
  return simpleItemAchievementCatalog(options)
}

function puzzlePieceAchievementCatalog(
  rawSpecification: string,
): CourseAchievementCatalog | null {
  const parsed = parsePuzzlePieceOptions(rawSpecification)
  return parsed.valid
    ? achievementCatalogForOptions(parsed.concealment, parsed.layers)
    : null
}

function internalItemAchievementCatalog(
  line: string,
): CourseAchievementCatalog | null | undefined {
  const chest = INTERNAL_CHEST_MACRO.exec(line)
  if (chest) return chestAchievementCatalog(chest[2])

  const key = INTERNAL_KEY_MACRO.exec(line)
  if (key) return keyAchievementCatalog(key[2])

  const magnifier = INTERNAL_MAGNIFIER_MACRO.exec(line)
  if (magnifier) return simpleItemAchievementCatalog(magnifier[2])

  const flashlight = INTERNAL_FLASHLIGHT_MACRO.exec(line)
  if (flashlight) return simpleItemAchievementCatalog(flashlight[2])

  const tool = INTERNAL_TOOL_MACRO.exec(line)
  if (tool) return simpleItemAchievementCatalog(tool[3])

  return undefined
}

interface AchievementRevealMarker {
  catalog: CourseAchievementCatalog | null
  kind: RevealContainerKind
}

function achievementRevealStart(line: string): AchievementRevealMarker | null {
  const authored = REVEAL_START_MACRO.exec(line)
  if (authored) {
    const kind = revealContainerKind(authored[1])
    return {
      catalog: revealAchievementCatalog(kind, authored[2] ?? ""),
      kind,
    }
  }

  const internal = INTERNAL_REVEAL_START_MACRO.exec(line)
  if (!internal) return null
  const kind = revealContainerKind(internal[2])
  return {
    catalog: revealAchievementCatalog(kind, internal[3]),
    kind,
  }
}

function achievementRevealEnd(line: string): RevealContainerKind | null {
  const authored = REVEAL_END_MACRO.exec(line)
  if (authored) return revealContainerKind(authored[1])
  const internal = INTERNAL_REVEAL_END_MACRO.exec(line)
  return internal ? revealContainerKind(internal[1]) : null
}

function matchingParenthesis(
  line: string,
  openingIndex: number,
): number | null {
  let depth = 0
  for (let index = openingIndex; index < line.length; index += 1) {
    const character = line[index]
    if (character.charCodeAt(0) === 92 && index + 1 < line.length) {
      index += 1
      continue
    }
    if (character === "(") depth += 1
    else if (character === ")") {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return null
}

export interface PuzzlePieceMacroOccurrence {
  options: string
  start: number
}

export function puzzlePieceMacroOccurrences(
  line: string,
): PuzzlePieceMacroOccurrence[] {
  const occurrences: PuzzlePieceMacroOccurrence[] = []
  const matcher = new RegExp(PUZZLE_PIECE_PREFIX)

  while (true) {
    const match = matcher.exec(line)
    if (!match) break
    const start = match.index
    const previous = line[start - 1]
    if (previous === "@" || previous?.charCodeAt(0) === 92) continue

    let cursor = start + match[0].length
    while (/\s/u.test(line[cursor] ?? "")) cursor += 1

    if (line[cursor] !== "(") {
      occurrences.push({ options: "", start })
      continue
    }

    const closingIndex = matchingParenthesis(line, cursor)
    if (closingIndex === null) break
    occurrences.push({
      options: line.slice(cursor + 1, closingIndex).trim(),
      start,
    })
    matcher.lastIndex = closingIndex + 1
  }

  return occurrences
}

function puzzleOccurrenceSourceOrder(
  lineIndex: number,
  characterIndex: number,
  lineLength: number,
): number {
  return lineIndex + characterIndex / Math.max(1, lineLength + 1)
}

const DIRECT_HIDDEN_MACROS: Readonly<
  Record<string, ConcealmentMode>
> = {
  unsichtbar: "solid",
  zauberstaub: "dust",
}

const DIRECT_INLINE_REVEAL_MACROS: Readonly<
  Record<string, RevealContainerKind>
> = {
  "Erdhaufen.inline": "soil",
  "Pflanze.inline": "plant",
  "Blume.inline": "plant",
}
const INLINE_REVEAL_PREFIX =
  /@(Erdhaufen\.inline|Pflanze\.inline|Blume\.inline)(?![\p{L}\p{N}_.])/gu
const GIFT_PREFIX = /@Geschenk(?![\p{L}\p{N}_.])/gu
const CAT_FOOD_PREFIX = /@Futter(?![\p{L}\p{N}_.])/gu
const WOOD_CRATE_PREFIX = /@Kiste(?![\p{L}\p{N}_.])/gu

function macroArguments(
  line: string,
  openingIndex: number,
  closingIndex: number,
): string[] {
  const arguments_: string[] = []
  let argumentStart = openingIndex + 1
  let depth = 0
  let codeDelimiterLength = 0

  for (let index = argumentStart; index < closingIndex; index += 1) {
    const character = line[index]
    if (character.charCodeAt(0) === 92 && index + 1 < closingIndex) {
      index += 1
      continue
    }
    if (character === "`") {
      let end = index + 1
      while (line[end] === "`") end += 1
      const runLength = end - index
      if (codeDelimiterLength === 0) codeDelimiterLength = runLength
      else if (codeDelimiterLength === runLength) codeDelimiterLength = 0
      index = end - 1
      continue
    }
    if (codeDelimiterLength !== 0) continue
    if (character === "(") {
      depth += 1
      continue
    }
    if (character === ")") {
      depth = Math.max(0, depth - 1)
      continue
    }
    if (character === "," && depth === 0) {
      arguments_.push(line.slice(argumentStart, index).trim())
      argumentStart = index + 1
    }
  }

  arguments_.push(line.slice(argumentStart, closingIndex).trim())
  return arguments_
}

function containsUnescapedMacro(value: string): boolean {
  let codeDelimiterLength = 0
  for (let index = 0; index < value.length; index += 1) {
    if (
      value[index] === "`" &&
      value[index - 1]?.charCodeAt(0) !== 92
    ) {
      let end = index + 1
      while (value[end] === "`") end += 1
      const runLength = end - index
      if (codeDelimiterLength === 0) codeDelimiterLength = runLength
      else if (codeDelimiterLength === runLength) codeDelimiterLength = 0
      index = end - 1
      continue
    }
    if (
      codeDelimiterLength !== 0 ||
      value[index] !== "@" ||
      value[index - 1] === "@" ||
      value[index - 1]?.charCodeAt(0) === 92 ||
      /^[\p{L}\p{N}_]$/u.test(value[index - 1] ?? "")
    ) {
      continue
    }
    if (/^[\p{L}_]$/u.test(value[index + 1] ?? "")) return true
  }
  return false
}

function firstUnprotectedClosingParenthesis(
  line: string,
  openingIndex: number,
  closingIndex: number,
): number {
  let codeDelimiterLength = 0
  for (let index = openingIndex + 1; index <= closingIndex; index += 1) {
    const character = line[index]
    if (character.charCodeAt(0) === 92 && index < closingIndex) {
      index += 1
      continue
    }
    if (character === "`") {
      let end = index + 1
      while (line[end] === "`") end += 1
      const runLength = end - index
      if (codeDelimiterLength === 0) codeDelimiterLength = runLength
      else if (codeDelimiterLength === runLength) codeDelimiterLength = 0
      index = end - 1
      continue
    }
    if (codeDelimiterLength === 0 && character === ")") return index
  }
  return closingIndex
}

interface InlineRevealMacroOccurrence {
  content: string
  deferred: boolean
  kind: RevealContainerKind
  options: string
  trailingSource: string
}

function inlineRevealMacroOccurrences(
  line: string,
  rawLine = line,
): InlineRevealMacroOccurrence[] {
  const occurrences: InlineRevealMacroOccurrence[] = []
  const matcher = new RegExp(INLINE_REVEAL_PREFIX)

  while (true) {
    const match = matcher.exec(line)
    if (!match) break
    const previous = line[match.index - 1]
    if (previous === "@" || previous?.charCodeAt(0) === 92) continue

    let openingIndex = match.index + match[0].length
    while (/\s/u.test(line[openingIndex] ?? "")) openingIndex += 1
    if (line[openingIndex] !== "(") continue

    const closingIndex = matchingParenthesis(line, openingIndex)
    if (closingIndex === null) break
    const arguments_ = macroArguments(rawLine, openingIndex, closingIndex)
    const content = arguments_[0] ?? ""
    const compilerClosingIndex = firstUnprotectedClosingParenthesis(
      rawLine,
      openingIndex,
      closingIndex,
    )
    occurrences.push({
      content,
      deferred:
        containsUnescapedMacro(content) ||
        compilerClosingIndex < closingIndex,
      kind: DIRECT_INLINE_REVEAL_MACROS[match[1]],
      options: arguments_[1] ?? "",
      trailingSource:
        compilerClosingIndex < closingIndex
          ? rawLine.slice(compilerClosingIndex + 1, closingIndex + 1)
          : "",
    })
    matcher.lastIndex = closingIndex + 1
  }

  return occurrences
}

export function parseCourseInlineRevealDeclarations(
  markdown: string,
): CourseInlineRevealDeclaration[] {
  const declarations: CourseInlineRevealDeclaration[] = []
  for (const line of visibleCourseLines(markdown)) {
    for (const occurrence of inlineRevealMacroOccurrences(
      line.content,
      line.rawContent,
    )) {
      declarations.push({
        ...occurrence,
        catalogEligible: line.lootIfCatalogEligible,
        section: line.section,
      })
    }
  }
  return declarations
}

function unwrapCodeArgument(value: string): string {
  const match = /^(`+)([\s\S]*)\1$/u.exec(value.trim())
  return match ? match[2] : value.trim()
}

function containerMacroOccurrences(
  line: string,
  rawLine: string,
  prefix: RegExp,
): string[] {
  const occurrences: string[] = []
  const matcher = new RegExp(prefix)

  while (true) {
    const match = matcher.exec(line)
    if (!match) break
    const previous = line[match.index - 1]
    if (previous === "@" || previous?.charCodeAt(0) === 92) continue

    let openingIndex = match.index + match[0].length
    while (/\s/u.test(rawLine[openingIndex] ?? "")) openingIndex += 1
    if (rawLine[openingIndex] !== "(") continue
    const closingIndex = matchingParenthesis(rawLine, openingIndex)
    if (closingIndex === null) break
    const arguments_ = macroArguments(rawLine, openingIndex, closingIndex)
    if (arguments_.length === 1) {
      const content = unwrapCodeArgument(arguments_[0])
      if (content.length > 0) occurrences.push(content)
    }
    matcher.lastIndex = closingIndex + 1
  }
  return occurrences
}

export function parseCourseGiftDeclarations(
  markdown: string,
): CourseGiftDeclaration[] {
  const declarations: CourseGiftDeclaration[] = []
  for (const line of visibleCourseLines(markdown)) {
    for (const content of containerMacroOccurrences(
      line.content,
      line.rawContent,
      GIFT_PREFIX,
    )) {
      declarations.push({
        content,
        section: line.section,
        sourceOrder: declarations.length,
      })
    }
  }
  return declarations
}

export function parseCourseCatFoodDeclarations(
  markdown: string,
): CourseCatFoodDeclaration[] {
  const declarations: CourseCatFoodDeclaration[] = []
  for (const line of visibleCourseLines(markdown)) {
    for (const content of containerMacroOccurrences(
      line.content,
      line.rawContent,
      CAT_FOOD_PREFIX,
    )) {
      declarations.push({
        content,
        section: line.section,
        sourceOrder: declarations.length,
      })
    }
  }
  return declarations
}

export function parseCourseWoodCrateDeclarations(
  markdown: string,
): CourseWoodCrateDeclaration[] {
  const declarations: CourseWoodCrateDeclaration[] = []
  for (const line of visibleCourseLines(markdown)) {
    for (const content of containerMacroOccurrences(
      line.content,
      line.rawContent,
      WOOD_CRATE_PREFIX,
    )) {
      declarations.push({
        content,
        section: line.section,
        sourceOrder: declarations.length,
      })
    }
  }
  return declarations
}

function directHiddenAchievementCatalog(
  line: string,
): CourseAchievementCatalog {
  const catalog = emptyCourseAchievementCatalog()
  const normalized = line.toLocaleLowerCase("de-DE")

  for (let index = 0; index < line.length; index += 1) {
    if (
      line[index] !== "@" ||
      line[index - 1] === "@" ||
      line[index - 1]?.charCodeAt(0) === 92
    ) {
      continue
    }

    for (const [name, mode] of Object.entries(DIRECT_HIDDEN_MACROS)) {
      if (normalized.slice(index + 1, index + 1 + name.length) !== name) {
        continue
      }
      let openingIndex = index + 1 + name.length
      while (/\s/u.test(line[openingIndex] ?? "")) openingIndex += 1
      if (
        line[openingIndex] === "(" &&
        matchingParenthesis(line, openingIndex) !== null
      ) {
        catalog[mode] += 1
      }
      break
    }
  }
  return catalog
}

function directInlineRevealAchievementCatalog(
  line: string,
): CourseAchievementCatalog {
  const catalog = emptyCourseAchievementCatalog()

  for (let index = 0; index < line.length; index += 1) {
    if (
      line[index] !== "@" ||
      line[index - 1] === "@" ||
      line[index - 1]?.charCodeAt(0) === 92
    ) {
      continue
    }

    for (const [name, kind] of Object.entries(
      DIRECT_INLINE_REVEAL_MACROS,
    )) {
      if (line.slice(index + 1, index + 1 + name.length) !== name) {
        continue
      }
      let openingIndex = index + 1 + name.length
      while (/\s/u.test(line[openingIndex] ?? "")) openingIndex += 1
      if (line[openingIndex] !== "(") break
      const closingIndex = matchingParenthesis(line, openingIndex)
      if (closingIndex === null) break

      const options =
        macroArguments(line, openingIndex, closingIndex)[1] ?? ""
      const item = revealAchievementCatalog(kind, options)
      if (item) addAchievementCatalog(catalog, item)
      break
    }
  }

  return catalog
}

interface AchievementCatalogFrame {
  catalog: CourseAchievementCatalog
  marker: AchievementRevealMarker
}

export function parseCourseAchievementCatalog(
  markdown: string,
): CourseAchievementCatalog {
  const catalog = emptyCourseAchievementCatalog()
  const frames: AchievementCatalogFrame[] = []
  const validPuzzleSources = validPuzzleAchievementSourceOrders(markdown)
  let currentSection: number | null = null
  const currentCatalog = (): CourseAchievementCatalog =>
    frames[frames.length - 1]?.catalog ?? catalog

  for (const [lineIndex, line] of visibleCourseLines(markdown).entries()) {
    if (line.section !== currentSection) {
      frames.length = 0
      currentSection = line.section
    }
    if (!line.lootIfCatalogEligible) continue
    const start = achievementRevealStart(line.content)
    if (start) {
      frames.push({
        catalog: emptyCourseAchievementCatalog(),
        marker: start,
      })
      continue
    }

    const end = achievementRevealEnd(line.content)
    if (end) {
      const frame = frames[frames.length - 1]
      if (frame?.marker.kind !== end) continue
      frames.pop()
      if (frame.marker.catalog) {
        addAchievementCatalog(frame.catalog, frame.marker.catalog)
        addAchievementCatalog(currentCatalog(), frame.catalog)
      }
      continue
    }

    const publicItem = publicItemAchievementCatalog(line.content)
    const item =
      publicItem === undefined
        ? internalItemAchievementCatalog(line.content)
        : publicItem
    if (item) addAchievementCatalog(currentCatalog(), item)
    for (const reveal of inlineRevealMacroOccurrences(
      line.content,
      line.rawContent,
    )) {
      const nestedItem = publicItemAchievementCatalog(reveal.content)
      if (nestedItem) addAchievementCatalog(currentCatalog(), nestedItem)
    }
    for (const piece of puzzlePieceMacroOccurrences(line.content)) {
      const sourceOrder = puzzleOccurrenceSourceOrder(
        lineIndex,
        piece.start,
        line.content.length,
      )
      if (!validPuzzleSources.has(sourceOrder)) continue
      const puzzleItem = puzzlePieceAchievementCatalog(piece.options)
      if (puzzleItem) addAchievementCatalog(currentCatalog(), puzzleItem)
    }
    addAchievementCatalog(
      currentCatalog(),
      directInlineRevealAchievementCatalog(line.content),
    )

    const internalHidden = INTERNAL_HIDDEN_MACRO.exec(line.content)
    if (internalHidden) currentCatalog()[internalHidden[2] as ConcealmentMode] += 1
    addAchievementCatalog(
      currentCatalog(),
      directHiddenAchievementCatalog(line.content),
    )
  }

  return catalog
}

export function parseCourseChestDeclarations(
  markdown: string,
  includeGated = true,
): CourseChestDeclaration[] {
  const declarations: CourseChestDeclaration[] = []
  const occurrences = new Map<string, number>()
  for (const line of visibleCourseLines(markdown)) {
    if (!line.lootIfCatalogEligible) continue
    if (!includeGated && (line.revealDepth > 0 || line.lootIfDepth > 0)) {
      continue
    }
    for (const chest of chestMacroOccurrences(line.content)) {
      const reward = MACRO_REWARD[chest.macro]
      const invocation = normalizedInvocation(chest.macro, chest.placement)
      const occurrence = (occurrences.get(invocation) ?? 0) + 1
      occurrences.set(invocation, occurrence)
      declarations.push({
        baseId: `source-${reward}-${hash(invocation)}-${occurrence}`,
        placement: chest.placement,
        reward,
        section: line.section,
      })
    }
  }

  return declarations
}

export function parseCourseKeyDeclarations(
  markdown: string,
  includeGated = true,
): CourseKeyDeclaration[] {
  const declarations: CourseKeyDeclaration[] = []
  const occurrences = new Map<string, number>()
  const occupiedBaseIds = new Set<string>()

  for (const line of visibleCourseLines(markdown)) {
    if (!line.lootIfCatalogEligible) continue
    if (!includeGated && (line.revealDepth > 0 || line.lootIfDepth > 0)) {
      continue
    }
    const match = KEY_MACRO.exec(line.content)
    if (!match) continue

    const options = (match[1] ?? "").trim()
    const invocation = normalizedInvocation("Schluessel", options)
    const occurrence = (occurrences.get(invocation) ?? 0) + 1
    occurrences.set(invocation, occurrence)
    const baseIdStem = `source-key-${hash(invocation)}-${occurrence}`
    let baseId = baseIdStem
    let collision = 1
    while (occupiedBaseIds.has(baseId)) {
      collision += 1
      baseId = `${baseIdStem}-collision-${collision}`
    }
    occupiedBaseIds.add(baseId)
    declarations.push({
      baseId,
      options,
      section: line.section,
    })
  }

  return declarations
}

export function parseCourseLockDeclarations(
  markdown: string,
  includeGated = true,
): CourseLockDeclaration[] {
  const declarations: CourseLockDeclaration[] = []
  const occurrences = new Map<string, number>()

  for (const line of visibleCourseLines(markdown)) {
    if (!line.lootIfCatalogEligible) continue
    if (!includeGated && (line.revealDepth > 0 || line.lootIfDepth > 0)) {
      continue
    }
    const match = LOCK_MACRO.exec(line.content)
    if (!match) continue

    const authored = match[1]
    const separator = authored.indexOf(",")
    const specification =
      separator >= 0
        ? parseLockSpecification(
            authored.slice(0, separator),
            authored.slice(separator + 1),
          )
        : parseLockSpecification(authored)
    const { target } = specification
    const options = specification
    if (!options.valid || !options.color) continue
    const invocation =
      `Schloss(${target.toLowerCase()},${options.color}` +
      `${options.onlyOnSlide ? ",anker" : ""})`
    const occurrence = (occurrences.get(invocation) ?? 0) + 1
    occurrences.set(invocation, occurrence)
    declarations.push({
      baseId: `source-lock-${hash(invocation)}-${occurrence}`,
      target,
      color: options.color,
      onlyOnSlide: options.onlyOnSlide,
      section: line.section,
    })
  }

  return declarations
}

function parseInternalCourseChestDeclarations(
  markdown: string,
): CourseChestDeclaration[] {
  const declarations: CourseChestDeclaration[] = []
  const occurrences = new Map<string, number>()

  for (const line of visibleCourseLines(markdown)) {
    if (!line.lootIfCatalogEligible) continue
    const match = INTERNAL_CHEST_MACRO.exec(line.content)
    if (!match) continue

    const placement = match[2].trim()
    const reward = match[3].toLowerCase() as ResourceKind
    const invocation = normalizedInvocation(
      `LootTruhe(${reward})`,
      `${match[1].trim()};${placement}`,
    )
    const occurrence = (occurrences.get(invocation) ?? 0) + 1
    occurrences.set(invocation, occurrence)
    declarations.push({
      baseId: `source-internal-${reward}-${hash(invocation)}-${occurrence}`,
      placement,
      reward,
      section: line.section,
    })
  }

  return declarations
}

function parseInternalCourseLockDeclarations(
  markdown: string,
): CourseLockDeclaration[] {
  const declarations: CourseLockDeclaration[] = []
  const occurrences = new Map<string, number>()

  for (const line of visibleCourseLines(markdown)) {
    if (!line.lootIfCatalogEligible) continue
    const match = INTERNAL_LOCK_MACRO.exec(line.content)
    if (!match) continue

    const target = match[2].trim()
    const options = parseLockOptions(match[3])
    if (!options.valid || !options.color) continue
    const invocation =
      `LootSchloss(${match[1].trim()},${target.toLowerCase()},` +
      `${options.color}${options.onlyOnSlide ? ",anker" : ""})`
    const occurrence = (occurrences.get(invocation) ?? 0) + 1
    occurrences.set(invocation, occurrence)
    declarations.push({
      baseId: `source-internal-lock-${hash(invocation)}-${occurrence}`,
      target,
      color: options.color,
      onlyOnSlide: options.onlyOnSlide,
      section: line.section,
    })
  }

  return declarations
}

export function parseCourseChestCatalogDeclarations(
  markdown: string,
): CourseChestDeclaration[] {
  const inlineDeclarations: CourseChestDeclaration[] = []
  const inlineOccurrences = new Map<string, number>()
  for (const declaration of parseCourseInlineRevealDeclarations(markdown)) {
    if (!declaration.catalogEligible) continue
    for (const chest of chestMacroOccurrences(declaration.content)) {
      const reward = MACRO_REWARD[chest.macro]
      const invocation =
        `${declaration.kind}:` +
        normalizedInvocation(chest.macro, chest.placement)
      const occurrence = (inlineOccurrences.get(invocation) ?? 0) + 1
      inlineOccurrences.set(invocation, occurrence)
      inlineDeclarations.push({
        baseId:
          `source-inline-${reward}-${hash(invocation)}-${occurrence}`,
        placement: chest.placement,
        reward,
        section: declaration.section,
      })
    }
  }

  return [
    ...parseCourseChestDeclarations(markdown),
    ...parseInternalCourseChestDeclarations(markdown),
    ...inlineDeclarations,
  ]
}

export function parseCourseLockCatalogDeclarations(
  markdown: string,
): CourseLockDeclaration[] {
  return [
    ...parseCourseLockDeclarations(markdown),
    ...parseInternalCourseLockDeclarations(markdown),
  ]
}

function nonnegativeNumberLiteral(raw: string): number | null {
  const literal = raw.trim()
  if (!NONNEGATIVE_NUMBER_LITERAL.test(literal)) return null

  const value = Number(literal)
  return Number.isFinite(value) && value >= 0 ? value : null
}

function courseResourceOptions(line: VisibleCourseLine): CourseResourceDeclaration | null {
  const match = RESOURCE_MACRO.exec(line.content)
  if (!match) return null
  const args = match[1].split(",")
  if (args.length < 2 || args.length > 5) return null
  const gold = nonnegativeNumberLiteral(args[0])
  const diamonds = nonnegativeNumberLiteral(args[1])
  if (gold === null || diamonds === null) return null
  try {
    return { gold, diamonds, ...parseResourceOptions(args.slice(2)), section: line.section }
  } catch {
    return null
  }
}

export function parseCourseResourceDeclaration(
  markdown: string,
): CourseResourceDeclaration | null {
  for (const line of visibleCourseLines(markdown)) {
    if (!line.lootIfCatalogEligible || line.lootIfDepth > 0) continue
    const declaration = courseResourceOptions(line)
    if (declaration) return declaration
  }
  return null
}

export function parseCourseSecretSlideDeclarations(
  markdown: string,
): CourseSecretSlideDeclaration[] {
  const declarations: CourseSecretSlideDeclaration[] = []
  const declaredSections = new Set<number>()

  for (const line of visibleCourseLines(markdown)) {
    if (
      !line.lootIfCatalogEligible ||
      line.lootIfDepth > 0 ||
      line.section < 0 ||
      declaredSections.has(line.section) ||
      !SECRET_SLIDE_MACRO.test(line.content)
    ) {
      continue
    }

    declaredSections.add(line.section)
    declarations.push({ section: line.section })
  }

  return declarations
}

export function parseCourseReserveSlideDeclarations(
  markdown: string,
): CourseReserveSlideDeclaration[] {
  const declarations: CourseReserveSlideDeclaration[] = []

  for (const line of visibleCourseLines(markdown)) {
    if (
      !line.lootIfCatalogEligible ||
      line.lootIfDepth > 0 ||
      line.section < 0
    ) {
      continue
    }
    const match = RESERVE_SLIDE_MACRO.exec(line.content)
    if (!match) continue
    const literal = match[1]?.trim() ?? ""
    const energy = /^\+?\d+$/u.test(literal) ? Number(literal) : Number.NaN
    declarations.push({
      energy:
        Number.isSafeInteger(energy) && energy > 0 ? energy : null,
      section: line.section,
    })
  }

  return declarations
}

function courseShopOffers(line: string): Array<{ offer: ShopOffer; start: number }> {
  const offers: Array<{ offer: ShopOffer; start: number }> = []
  const matcher = new RegExp(SHOP_PREFIX)
  for (let match = matcher.exec(line); match; match = matcher.exec(line)) {
    const start = match.index
    if (line[start - 1] === "@" || line[start - 1] === "\\") continue
    const closing = matchingParenthesis(line, matcher.lastIndex - 1)
    if (closing === null) break
    const options = line.slice(matcher.lastIndex, closing)
    for (const offer of parseShopOptions(options).offers) offers.push({ offer, start })
    matcher.lastIndex = closing + 1
  }
  return offers
}

const DYNAMIC_ECONOMY_MACRO =
  /@(?:Futter|Geschenk|Kiste|Perk|Reservefolie|Geheimfolie|Portal|Einwegportal|Einbahnportal|Unsichtbar|Zauberstaub|Nebel|NebelStart|Erdhaufen\.inline|Pflanze\.inline|Blume\.inline|LootTruhe_|LootVersteckt_|LootRevealInline_|LootFutter_|LootGeschenk_|LootKiste_)(?![\p{L}\p{N}_])/iu

function scanPuzzleEconomy(
  markdown: string,
  lines: VisibleCourseLine[],
  shopsByLine: Map<number, Array<{ offer: ShopOffer; start: number }>>,
): CoursePuzzleEconomy {
  const economy: CoursePuzzleEconomy = {
    configurations: [],
    gains: [],
    uncertainIncome: [],
    optionalSpending: [],
    quizSections: [...parseCourseQuizCounts(markdown.split(/\r?\n/u)
      .map((line) => PUZZLE_GATE_MACRO.test(line) ? "" : line).join("\n")).keys()],
    usesScripts: /<script\b|\.resources\s*\(/iu.test(markdown),
  }

  for (const [sourceOrder, line] of lines.entries()) {
    if (!line.lootIfCatalogEligible) continue
    const conditional = line.revealDepth > 0 || line.lootIfDepth > 0
    const resource = courseResourceOptions(line)
    if (resource) economy.configurations.push({ ...resource, conditional })
    if (line.section < 0) continue

    const position = { section: line.section, sourceOrder }
    const chests = chestMacroOccurrences(line.content)
    for (const { macro, placement } of chests) {
      const amount = placement === "" ? 1 : /^\d+$/u.test(placement) ? Number(placement) : null
      if (!conditional && amount !== null && Number.isSafeInteger(amount) && amount > 0) {
        economy.gains.push({ ...position, resource: MACRO_REWARD[macro], amount })
      } else {
        economy.uncertainIncome.push(position)
      }
    }
    const shops = shopsByLine.get(sourceOrder) ?? []
    if (shops.some(({ offer }) => offer.product.kind === "resource" ||
      (offer.product.kind === "food" && offer.product.reward.kind === "resource")) ||
      DYNAMIC_ECONOMY_MACRO.test(line.content) ||
      (chests.length === 0 && new RegExp(CHEST_MACRO_OCCURRENCE).test(line.content))) {
      economy.uncertainIncome.push(position)
    }
    if (shops.some(({ offer }) => {
      const product = offer.product.kind === "food" ? offer.product.reward : offer.product
      return product.kind !== "puzzle-piece"
    })) economy.optionalSpending.push(position)
  }
  return economy
}

export function parseCoursePuzzleDeclarations(
  markdown: string,
): CoursePuzzleDiscovery {
  const gates: CoursePuzzleGateDeclaration[] = []
  const pieces: CoursePuzzlePieceDeclaration[] = []
  const shopPieces: CoursePuzzleShopPiece[] = []
  const shopsByLine = new Map<number, Array<{ offer: ShopOffer; start: number }>>()
  const lines = visibleCourseLines(markdown)

  for (const [lineIndex, line] of lines.entries()) {
    if (!line.lootIfCatalogEligible || line.section < 0) continue
    const gated = line.revealDepth > 0 || line.lootIfDepth > 0
    for (const piece of puzzlePieceMacroOccurrences(line.content)) {
      pieces.push({
        gated,
        options: piece.options,
        section: line.section,
        sourceOrder: puzzleOccurrenceSourceOrder(lineIndex, piece.start, line.content.length),
      })
    }
    const offers = courseShopOffers(line.content)
    if (offers.length) shopsByLine.set(lineIndex, offers)
    for (const { offer, start } of offers) {
      const reward = offer.product.kind === "food" ? offer.product.reward : offer.product
      if (reward.kind !== "puzzle-piece") continue
      shopPieces.push({
        color: reward.color,
        number: reward.number,
        section: line.section,
        sourceOrder: puzzleOccurrenceSourceOrder(lineIndex, start, line.content.length),
        line: line.lineNumber,
        offer: offer.index + 1,
        price: offer.price,
        puzzlePrerequisites: line.lootIfPuzzleColors,
        conditional: gated || offer.product.kind === "food",
      })
    }
    const gate = PUZZLE_GATE_MACRO.exec(line.content)
    if (gate) {
      gates.push({
        gated,
        options: (gate[1] ?? "").trim(),
        section: line.section,
        sourceOrder: lineIndex,
      })
    }
  }

  return shopPieces.length
    ? { gates, pieces, shopPieces, economy: scanPuzzleEconomy(markdown, lines, shopsByLine) }
    : { gates, pieces }
}

export function parseCourseAchievementsDeclaration(markdown: string): boolean {
  return visibleCourseLines(markdown).some((line) =>
    line.lootIfCatalogEligible &&
    line.lootIfDepth === 0 &&
    ACHIEVEMENTS_MACRO.test(line.content),
  )
}

function explicitSourceUrl(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null

  const candidates = [trimmed]
  try {
    const decoded = decodeURIComponent(trimmed)
    if (decoded !== trimmed) candidates.push(decoded)
  } catch {
    // Keep the original URL when the query is not URI-encoded.
  }

  return (
    candidates.find((candidate) => /^(?:https?:|blob:|data:)/i.test(candidate)) ??
    null
  )
}

function courseSourceUrl(): string | null {
  const lia = (window as Window & { LIA?: LiaRuntime }).LIA
  const configured = lia?.defaultCourseURL?.trim()
  if (configured) {
    try {
      const url = new URL(configured, window.location.href)
      if (/^(?:https?:|blob:|data:)$/i.test(url.protocol)) {
        // A lia-freeze-v2 share stores its submission token in the course URL
        // fragment. Fragments are not part of the Markdown resource and must
        // not create a second cache key for the source that LiaScript already
        // loaded.
        url.hash = ""
        return url.href
      }
    } catch {
      // Fall back to LiaScript's standard query URL.
    }
  }
  const explicit = explicitSourceUrl(window.location.search.slice(1))
  if (!explicit) return null
  try {
    const url = new URL(explicit, window.location.href)
    url.hash = ""
    return url.href
  } catch {
    return explicit
  }
}

async function fetchCourseMarkdown(): Promise<string | null> {
  const sourceUrl = courseSourceUrl()
  if (!sourceUrl) return null

  const lia = (window as Window & { LIA?: LiaRuntime }).LIA
  const load = lia?.fetch ?? window.fetch.bind(window)
  const abort = new AbortController()
  const timeout = window.setTimeout(() => abort.abort(), SOURCE_TIMEOUT)

  try {
    const response = await load(sourceUrl, {
      // LiaScript has just fetched this exact course. Reuse that response so
      // Classroom sessions, freeze links and brief network interruptions do
      // not turn a harmless second source lookup into a blocked course.
      cache: "force-cache",
      credentials: "same-origin",
      signal: abort.signal,
    })
    if (!response.ok) return null
    const markdown = await response.text()
    return markdown.length <= MAX_SOURCE_LENGTH ? markdown : null
  } catch {
    return null
  } finally {
    window.clearTimeout(timeout)
  }
}

async function loadCourseMarkdown(): Promise<string | null> {
  if (cachedCourseMarkdown !== null) return cachedCourseMarkdown
  if (courseMarkdownPromise) return courseMarkdownPromise

  courseMarkdownPromise = (async () => {
    for (const delay of SOURCE_RETRY_DELAYS) {
      if (delay > 0) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, delay))
      }
      if (cachedCourseMarkdown !== null) return cachedCourseMarkdown
      const markdown = await fetchCourseMarkdown()
      if (markdown !== null) {
        cachedCourseMarkdown = markdown
        return markdown
      }
    }
    return null
  })()

  try {
    return await courseMarkdownPromise
  } finally {
    courseMarkdownPromise = null
  }
}

export async function discoverCourseMarkdown(): Promise<string | null> {
  return loadCourseMarkdown()
}

export async function discoverCourseChestDeclarations(): Promise<
  CourseChestDeclaration[]
> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseChestDeclarations(markdown, false) : []
}

export async function discoverCourseKeyDeclarations(): Promise<
  CourseKeyDeclaration[]
> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseKeyDeclarations(markdown, false) : []
}

export async function discoverCourseVersion(): Promise<string | null> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseVersion(markdown) : null
}

export async function discoverCourseIdentity(): Promise<
  LiaCourseSourceIdentity | null
> {
  const markdown = await loadCourseMarkdown()
  return markdown
    ? {
        version: parseCourseVersion(markdown),
        revision: courseSourceRevision(markdown),
      }
    : null
}

export async function discoverCourseLockDeclarations(): Promise<
  CourseLockDeclaration[]
> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseLockDeclarations(markdown, false) : []
}

export async function discoverCourseChests(): Promise<CourseChestDiscovery> {
  const markdown = await loadCourseMarkdown()
  return markdown
    ? {
        declarations: parseCourseChestDeclarations(markdown, false),
        catalog: parseCourseChestCatalogDeclarations(markdown),
      }
    : { declarations: [], catalog: [] }
}

export async function discoverCourseLocks(): Promise<CourseLockDiscovery> {
  const markdown = await loadCourseMarkdown()
  return markdown
    ? {
        declarations: parseCourseLockDeclarations(markdown, false),
        catalog: parseCourseLockCatalogDeclarations(markdown),
      }
    : { declarations: [], catalog: [] }
}

export async function discoverCourseResourceDeclaration(): Promise<
  CourseResourceDeclaration | null
> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseResourceDeclaration(markdown) : null
}

export async function discoverCourseSecretSlideDeclarations(): Promise<
  CourseSecretSlideDeclaration[]
> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseSecretSlideDeclarations(markdown) : []
}

export async function discoverCourseReserveSlideDeclarations(): Promise<
  CourseReserveSlideDeclaration[]
> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseReserveSlideDeclarations(markdown) : []
}

export async function requireCoursePuzzleDeclarations(): Promise<
  CoursePuzzleDiscovery
> {
  const markdown = await loadCourseMarkdown()
  if (markdown === null) {
    throw new Error("Die LiaScript-Kursquelle konnte nicht geladen werden.")
  }
  return parseCoursePuzzleDeclarations(markdown)
}

export async function discoverCourseAchievementsDeclaration(): Promise<boolean> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseAchievementsDeclaration(markdown) : false
}

export async function discoverCourseAchievementCatalog(): Promise<
  CourseAchievementCatalog
> {
  const markdown = await loadCourseMarkdown()
  return markdown
    ? parseCourseAchievementCatalog(markdown)
    : emptyCourseAchievementCatalog()
}

export async function discoverCourseInlineRevealDeclarations(): Promise<
  CourseInlineRevealDeclaration[]
> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseInlineRevealDeclarations(markdown) : []
}

export async function discoverCourseGiftDeclarations(): Promise<
  CourseGiftDeclaration[]
> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseGiftDeclarations(markdown) : []
}

export async function discoverCourseCatFoodDeclarations(): Promise<
  CourseCatFoodDeclaration[]
> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseCatFoodDeclarations(markdown) : []
}

export async function discoverCourseWoodCrateDeclarations(): Promise<
  CourseWoodCrateDeclaration[]
> {
  const markdown = await loadCourseMarkdown()
  return markdown ? parseCourseWoodCrateDeclarations(markdown) : []
}

export async function requireCourseSecretSlideDeclarations(): Promise<
  CourseSecretSlideDeclaration[]
> {
  const markdown = await loadCourseMarkdown()
  if (markdown === null) {
    throw new Error("Die LiaScript-Kursquelle konnte nicht geladen werden.")
  }
  return parseCourseSecretSlideDeclarations(markdown)
}

export async function requireCourseReserveSlideDeclarations(): Promise<
  CourseReserveSlideDeclaration[]
> {
  const markdown = await loadCourseMarkdown()
  if (markdown === null) {
    throw new Error("Die LiaScript-Kursquelle konnte nicht geladen werden.")
  }
  return parseCourseReserveSlideDeclarations(markdown)
}
