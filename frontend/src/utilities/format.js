export function formatKES(amount) {
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: 'KES',
    minimumFractionDigits: 0,
  }).format(amount);
}

// "1 proposal" / "3 proposals"
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

// dashboard welcome line built from the API's summary counts
export function welcomeSummary(summary, role) {
  const matches = summary?.matches ?? 0
  const pending = summary?.pending_proposals ?? 0
  if (!matches && !pending) return "You're all caught up."

  const matchText = role === 'brand' ? plural(matches, 'matching creator') : plural(matches, 'matching request')
  const pendingText = role === 'brand'
    ? `${plural(pending, 'proposal')} awaiting your reply`
    : `${plural(pending, 'proposal')} awaiting a brand's reply`
  return `${matchText} and ${pendingText}.`
}
