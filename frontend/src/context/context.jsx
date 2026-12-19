import { googleLogout, useGoogleLogin } from "@react-oauth/google";
import { useContext, createContext, useState, useEffect, useRef } from "react";
import axios from 'axios';
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

const AuthContext= createContext(null)

const AuthProvider=({children})=>{
    const navigate= useNavigate()

    const [user, setUser]= useState(()=>{
        const store = localStorage.getItem('user')
        return store ? JSON.parse(store) : null
       }
    )
    const [role, setRole] = useState(() => {
        const store = localStorage.getItem('user');
        return store ? JSON.parse(store).role : null;
    });
    const [googleLoading, setGoogleLoading] = useState(false)
    const [loading, setLoading] = useState(true)
    const [processed, setProcessed]=useState(false)
    const [openAi, setOpenAi] = useState(false);
    const loggedin = useRef(false)
    //const [avatarUrl, setAvater]=useState('')

    // derived from user so login, /api/me and avatar uploads all stay in sync
    const avatarUrl = user?.avatar_url ?? ""

    const saveUser = (data) => {
        setUser(data)
        setRole(data?.role ?? null)
        if (data) localStorage.setItem('user', JSON.stringify(data))
        else {
            localStorage.removeItem('user')
            // the AI conversation belongs to this user; leaving it would make the next account send a chat_id it doesn't own
            localStorage.removeItem('chat_id')
        }
    }

    // toggle sidebar
    const [isOpen, setIsopen] = useState(true)
    const togglesidebar = () => setIsopen(prev => !prev)
    // phones only: the sidebar is hidden and slides over the page when the navbar menu button is tapped
    const [mobileNavOpen, setMobileNavOpen] = useState(false)

    const redirect_url=import.meta.env.VITE_REDIRECT_URL

    useEffect(()=>{
        const storeSession = async ()=>{
            try{

                const res = await axios.get('http://localhost/api/me', { withCredentials: true})
                if(loggedin.current) return
                saveUser(res.data)
                //setRole(res.data.role)
                //setAvater(res.data.avatar_url ?? '')

                // console.log(user, role)
                //localStorage.setItem('user', JSON.stringify(res.data))

            }catch(err){
                // token expired or invalid
                 if(loggedin.current) return
                console.error(err)
                saveUser(null)

            }finally{
                // done as soon as /api/me answers, no artificial wait
                setLoading(false)
                setProcessed(true)
            }
        }

        storeSession()
    }, [])

    const googleLogin= useGoogleLogin({
        flow:'auth-code', //use authorization code flow not implicit flow
        prompt: 'consent',
        onSuccess: async (codeResponse)=>{
            setGoogleLoading(true)
        try{
        const payload=  {code:codeResponse.code}

        if (role) payload.role= role // only send if it exists

        const res= await axios.post(redirect_url, payload,  {
            withCredentials: true
            })      

         console.log(codeResponse.code)
         //console.log(res.data)
         loggedin.current = true
         saveUser(res.data.data)
         //setUser(res.data.data)
         //setRole(res.data.data.role)

        //  console.log(`role: ${role}` )
        //  console.log(`user: ${user}` )
         navigate('/dashboard')
         if(res.data.is_new){
            toast.success('Account created successfully!')
         }else{
            toast.success('Welcome Back!')
         }
         
        }catch(error){
            // field errors come back under details since the API uses the standard error shape
            const errMsg  = error.response?.data?.details?.role
            // console.error('2', errMsg)
            if(errMsg){
              toast.error('Please register first!.')
              navigate('/choose-role')
            }else{
              toast.error('Signup Failed.Try again Later')
            }
        }finally{
            setGoogleLoading(false)
        }
        },
      
        onError: ()=>toast.error('Login failed')
    })

    const LoginG=(role)=>{
       setRole(role)
       
       googleLogin()
    }

    // email login / signup: same as the google flow, set role too (ProtectedRoute checks it)
    // and mark logged in so a late /api/me response from page load can't wipe this session
    const updateState = (data)=> {
        loggedin.current = true
        saveUser(data)
        //setUser(data)
        //setRole(data.role)
        //localStorage.setItem('user',JSON.stringify(data))
    }

    const updateAvatar = (url) => {
    setUser(prev => {
        if (!prev) return prev
        const next = { ...prev, avatar_url: url }
        localStorage.setItem('user', JSON.stringify(next))
        return next
      })
    }
  

    const Logout2=()=>{
        googleLogout()
        setUser(null)
    }

    const toggleAiState = () => {
        setOpenAi(prev => !prev);
        };

     const Logout= async()=>{
      try{
        await axios.post('http://localhost/api/logout', {}, { withCredentials: true})
        toast.success('Logout successfully')
      }catch(err){
        console.error(err)
      }finally{
        // always run regardless of failure
        loggedin.current = false
        saveUser(null)
        //setUser(null)
        //setRole(null)
        //setAvater('')
        //localStorage.removeItem('user')
      }
    }

    return (
     <AuthContext.Provider value={{ user, LoginG, Logout, isOpen,loading, togglesidebar, mobileNavOpen, setMobileNavOpen, updateState, googleLoading, processed, role, openAi, toggleAiState, updateAvatar, avatarUrl, setAvater: updateAvatar}}>
      {children}
    </AuthContext.Provider>
    )
}

export default AuthProvider

// lint ignore this 
export const useAuth=()=>{
    const contextData= useContext(AuthContext)
    if(!contextData) throw new Error('no data found')

    return contextData
}
