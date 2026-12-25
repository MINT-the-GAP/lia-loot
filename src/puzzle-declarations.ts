import type { KeyColor } from "./key-colors.ts"
import type { ResourceCounts, ResourceKind } from "./types.ts"

export interface CoursePuzzlePieceDeclaration {
  gated: boolean
  options: string
  section: number
  sourceOrder: number
}

export interface CoursePuzzleGateDeclaration {
  gated: boolean
  options: string
  section: number
  sourceOrder: number
}

export interface CoursePuzzleShopPiece {
  color: KeyColor
  number: number
  section: number
  sourceOrder: number
  line: number
  offer: number
  price: ResourceCounts
  puzzlePrerequisites: KeyColor[]
  conditional: boolean
}

export interface CoursePuzzleEconomy {
  configurations: { gold: number; diamonds: number; energy?: number; section: number; conditional: boolean }[]
  gains: { sourceOrder: number; section: number; resource: ResourceKind; amount: number }[]
  uncertainIncome: { section: number; sourceOrder: number }[]
  optionalSpending: { section: number; sourceOrder: number }[]
  quizSections: number[]
  usesScripts: boolean
}

export interface CoursePuzzleDiscovery {
  gates: CoursePuzzleGateDeclaration[]
  pieces: CoursePuzzlePieceDeclaration[]
  shopPieces?: CoursePuzzleShopPiece[]
  economy?: CoursePuzzleEconomy
}
