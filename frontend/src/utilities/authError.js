// Turns an auth API error into one readable line.
// The auth views answer with { error: "msg" }, { error: { field: ["msg"] } }, DRF's { detail: "msg" },
// or (throttled) { success: false, error: "msg" } from the custom exception handler.
const firstMessage = (value) => {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return firstMessage(value[0])
  if (value && typeof value === 'object') return firstMessage(Object.values(value)[0])
  return null
}

export const getAuthErrorMessage = (error, fallback) => {
  if (!error?.response) {
    // no response: network down, CORS block, or server unreachable
    return 'Network error. Check your connection and try again.'
  }

  const data = error.response.data

  if (typeof data === 'string') {
    // plain text only, never a Django HTML debug page
    return data.length < 200 && !data.trim().startsWith('<') ? data : fallback
  }

  return firstMessage(data?.error) || firstMessage(data?.detail) || firstMessage(data) || fallback
}
