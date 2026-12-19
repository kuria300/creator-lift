// One place for every status pill colour. Pages pick a status map below (or a tone directly) and
// render with pillClass(); change a colour here and every table, card and badge follows.

// the colour tones a pill can have (background + text + border)
export const PILL_TONES = {
  blue: "bg-blue-50 text-blue-600 border-blue-100",
  green: "bg-green-50 text-green-600 border-green-100",
  gray: "bg-gray-50 text-gray-500 border-gray-200",
  amber: "bg-amber-50 text-amber-600 border-amber-100",
  red: "bg-red-50 text-red-600 border-red-100",
  purple: "bg-purple-50 text-purple-600 border-purple-100",
}

// status value -> tone, per kind of record (values match the backend's STATUS_CHOICES)
export const STATUS_TONES = {
  deal: { active: "blue", completed: "green", disputed: "amber", cancelled: "red" },
  request: { open: "green", in_progress: "blue", closed: "gray", cancelled: "red" },
  proposal: { pending: "amber", accepted: "green", rejected: "red", withdrawn: "gray" },
  offer: { active: "green", paused: "amber", archived: "gray" },
  escrow: { pending: "amber", funded: "blue", released: "green", refunded: "gray" },
  dispute: { open: "amber", resolved_release: "green", resolved_refund: "gray" },
  payment: { completed: "green", processing: "blue", pending: "amber", failed: "red" },
}

// classes for a status pill: pillClass("deal", "active") or pillTone("amber") for a computed tone
export const pillTone = (tone) => PILL_TONES[tone] ?? PILL_TONES.gray
export const pillClass = (kind, status) => pillTone(STATUS_TONES[kind]?.[status])
