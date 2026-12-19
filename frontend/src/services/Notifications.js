import axios from "axios";

const BASE = 'http://localhost/api'

// { data: [{ id, type, title, message, is_read, conversation_id, created_at }], unread }  (newest 20, every type)
export const fetchNotifications = async () => {
    const res = await axios.get(`${BASE}/notifications/`, { withCredentials: true })
    return res.data
}

// ids = list of notification ids, or undefined for "mark all"; returns { marked, unread }
export const markNotificationsRead = async (ids) => {
    const res = await axios.post(`${BASE}/notifications/read/`, ids ? { ids } : {}, { withCredentials: true })
    return res.data
}
