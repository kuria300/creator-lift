import { useCallback, useEffect, useState } from "react"
import { toast } from "react-toastify"
import { singletonSockets } from "../lib/Socket"
import { fetchNotifications, markNotificationsRead } from "../services/Notifications"

// the bell: the latest notifications + unread count, loaded over REST and kept live by the notification socket
export const useUnreadNotification = (userId) => {
  const [count, setCount] = useState(0)
  const [items, setItems] = useState(null) // null until the first load

  const refetch = useCallback(async () => {
    try {
      const { data, unread } = await fetchNotifications()
      setItems(data)
      setCount(unread)
    } catch (err) {
      console.error(err) // the bell just keeps what it had
    }
  }, [])

  const MarkAllRead = useCallback(async () => {
    try {
      const { marked } = await markNotificationsRead()
      setCount(0)
      setItems((list) => list?.map((n) => ({ ...n, is_read: true })) ?? list)
      toast.success(marked > 0 ? `Marked ${marked} notification${marked > 1 ? "s" : ""} as read` : "Nothing new")
    } catch {
      toast.error("Could not mark your notifications as read.")
    }
  }, [])

  const markRead = useCallback(async (id) => {
    setItems((list) => list?.map((n) => (n.id === id ? { ...n, is_read: true } : n)) ?? list)
    try {
      const { unread } = await markNotificationsRead([id])
      setCount(unread)
    } catch (err) {
      console.error(err)
    }
  }, [])

  useEffect(() => {
    if (!userId) return
    // first load is async, so the state updates happen after the effect, not inside it
    const first = setTimeout(refetch, 0)

    let socket
    try {
      socket = singletonSockets().notificationSocket
    } catch {
      return () => clearTimeout(first)
    }

    const onMessage = (e) => {
      let data
      try { data = JSON.parse(e.data) } catch { return }

      if (data.type === "new_notification" && data.notification) {
        const note = data.notification
        setCount((c) => c + 1)
        setItems((list) => [note, ...(list ?? []).filter((n) => n.id !== note.id)].slice(0, 20))
      }
      if (data.type === "notifications_changed") refetch()
      if (data.type === "notifications_read") refetch()
      if (data.type === "error") toast.error(data.message)
    }

    socket.addEventListener("message", onMessage)
    return () => {
      clearTimeout(first)
      socket.removeEventListener("message", onMessage)
    }
  }, [userId, refetch])

  return { count, items, MarkAllRead, markRead, refetch }
}
