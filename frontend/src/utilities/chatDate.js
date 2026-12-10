// Chat timestamps, WhatsApp style: time on each bubble, a day separator between days,
// and a short "when" label in the conversation list. All in the viewer's local time.

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

// whole calendar days between the date and today (0 = today, 1 = yesterday)
const daysAgo = (date) => Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000)

export const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : ""

// same calendar day in local time, used to decide where a separator goes
export const isSameDay = (a, b) => {
  if (!a || !b) return false
  return startOfDay(new Date(a)).getTime() === startOfDay(new Date(b)).getTime()
}

// separator text: Today / Yesterday / Monday (this week) / 12 March 2026
export const formatDayLabel = (iso) => {
  if (!iso) return ""
  const date = new Date(iso)
  const diff = daysAgo(date)
  if (diff === 0) return "Today"
  if (diff === 1) return "Yesterday"
  if (diff > 1 && diff < 7) return date.toLocaleDateString([], { weekday: "long" })
  return date.toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" })
}

// conversation list: 10:42 AM today, otherwise Yesterday / weekday / 12/03/2026
export const formatListTime = (iso) => {
  if (!iso) return ""
  const date = new Date(iso)
  const diff = daysAgo(date)
  if (diff === 0) return formatTime(iso)
  if (diff === 1) return "Yesterday"
  if (diff > 1 && diff < 7) return date.toLocaleDateString([], { weekday: "short" })
  return date.toLocaleDateString()
}
