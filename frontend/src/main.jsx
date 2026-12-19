import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import {BrowserRouter} from 'react-router-dom'
import App from './App.jsx'
import './App.css'
import { GoogleOAuthProvider } from '@react-oauth/google';
import AuthProvider from './context/context.jsx'
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import ToastIcon from './components/ui/ToastIcon.jsx'

const clientId= import.meta.env.VITE_CLIENTID
createRoot(document.getElementById('root')).render(
  <StrictMode>
  <ToastContainer position="top-right" theme="light" icon={ToastIcon} limit={1} />
    <BrowserRouter>
      <GoogleOAuthProvider clientId={clientId}>
        <AuthProvider>
            <App />
        </AuthProvider>
      </GoogleOAuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
