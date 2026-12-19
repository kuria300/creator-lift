import axios from "axios";

const BASE = 'http://localhost/api'

// { new_matched_request, new_message, deal_status_update, payment_received, weekly_digest, product_updates }
export const fetchNotificationPreferences = async () => {
    const res = await axios.get(`${BASE}/notifications/preferences/`, { withCredentials: true })
    return res.data.preferences
}

// send any subset of the toggles; returns the saved full set
export const saveNotificationPreferences = async (payload) => {
    const res = await axios.patch(`${BASE}/notifications/preferences/`, payload, { withCredentials: true })
    return res.data.preferences
}
