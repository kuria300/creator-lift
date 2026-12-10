import axios from "axios";

const BASE = 'http://localhost/api'

export const CreatorOffers = async()=>{
    try{
        const res = await axios.get(`${BASE}/offers/creator`, { withCredentials: true})

        return res.data

    }catch(err){
        console.error(err.response.data.error)
        throw err
    }
}


export const AllCreatorOffers = async () => {
    try{
    const res = await axios.get(`${BASE}/offers`, { withCredentials: true })
    return res.data

    }catch(err){
        console.error(err.response.data.error)
        throw err
    }
  
}


// payload: { title, description, amount, delivery_days, content_type, tags, image_url }
// rethrows the axios error so the form can show field errors ({ error: { field: [msg] } })
export const createOffer = async (payload) => {
    try{
        const res = await axios.post(`${BASE}/offers/creator`, payload, { withCredentials: true })
        return res.data.offer

    }catch(err){
        console.error(err.response?.data?.error ?? err.message)
        throw err
    }
}
