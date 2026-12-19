import axios from 'axios'

const BASE = 'http://localhost/api'

export const AI = async (message, conversation_id) => {
    try{
    const res = await axios.post(`${BASE}/chat`, 
    {
      message,
      conversation_id: conversation_id || null
    },
    {
        withCredentials: true
    })
    return res.data
    }catch(err){
        console.error(err.response.data.error)
        throw err
    }
}

export const fetchHistory = async (conversation_id) => {
    try {
        const res = await axios.get(
            `${BASE}/chat/history/`,
            {
                params: { conversation_id },
                withCredentials: true,
            }
        )
        return res.data.messages  
    } catch (err) {
        console.error(err.response?.data?.error)
        throw err
    }
}
// homepage assistant for visitors who aren't signed in; the server allows a couple of replies per visitor
export const guestAI = async (message, turnstile_token) => {
    // withCredentials: the server keeps this browser's count and history under a signed guest_id cookie
    const res = await axios.post(`${BASE}/chat/guest`, { message, turnstile_token }, { withCredentials: true })
    return res.data  // { reply, remaining }
}
