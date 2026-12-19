// shared by the brand, creator and admin payment screens
import { PILL_TONES, STATUS_TONES } from "./statusPills"

export const formatMoney = (value) =>
  `KES ${Number(value ?? 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`

// stat cards only: 50000 -> "KES 50K", 1250000 -> "KES 1.3M", 950 -> "KES 950". Tables keep formatMoney
const compactFormatter = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
export const formatCompactMoney = (value) => `KES ${compactFormatter.format(Number(value ?? 0))}`

export const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) : ""

// what a deal's escrow looks like from one side. `color` keys match badgeStyles below
export function escrowBadge(row, role) {
  const status = row.escrow_status
  if (row.has_open_dispute) return { label: "Disputed · admin reviewing", color: "amber" }
  if (!status || status === "pending") {
    return role === "brand"
      ? { label: "Awaiting your payment", color: "amber" } // warning on both sides: the deal is not funded yet
      : { label: "Waiting for brand payment", color: "amber" }
  }
  if (status === "funded") return { label: "Funds held in escrow", color: "blue" }
  if (status === "released") return { label: role === "brand" ? "Released to creator" : "Paid out to you", color: "green" }
  return { label: role === "brand" ? "Refunded to you" : "Refunded to brand", color: "gray" }
}

// colours live in statusPills.js; these names stay so existing imports keep working
export const badgeStyles = PILL_TONES
export const paymentStatusColor = STATUS_TONES.payment

export const ESCROW_STEPS = [
  { id: 1, text: "Brand funds deal via M-PESA STK Push" },
  { id: 2, text: "Funds held in escrow" },
  { id: 3, text: "Creator delivers · Brand approves" },
  { id: 4, text: "Creator paid to M-PESA (92%)" },
]
