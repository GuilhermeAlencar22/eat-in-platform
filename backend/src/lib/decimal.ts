import { Prisma } from '@prisma/client'

/** Convert Prisma Decimal or number to JS number, rounded to 2 decimal places */
export function toNum(value: Prisma.Decimal | number | null | undefined): number {
  if (value == null) return 0
  return parseFloat(Number(value).toFixed(2))
}

/** Round a number to 2 decimal places */
export function round2(value: number): number {
  return parseFloat(value.toFixed(2))
}
