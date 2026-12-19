import { useState, useRef } from 'react'
import { Mail, MailOpen, LockKeyhole, KeyIcon, LoaderCircle, ArrowLeftIcon } from 'lucide-react'
import '../../App.css'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/context'
import axios from 'axios'
import { Turnstile } from '@marsidev/react-turnstile'
import { toast } from 'react-toastify'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LoginSchema } from '../../utilities/AuthSchema'
import { getAuthErrorMessage } from '../../utilities/authError'

export const Login = () => {
  // server / turnstile errors; field errors come from zod via formState.errors
  const [serverError, setServerError] = useState('')
  const [mail, setMail]= useState(false)
  const [key, setKey]= useState(false)
  const [token, setToken] = useState('')
  const [turnstileLoading, setTurnstileLoading] = useState(true)
  const turnstileRef = useRef(null)

  const navigate  = useNavigate()
  const { LoginG , updateState, googleLoading} = useAuth()

  const handleLoginG = () => {
    try {
      LoginG()
    } catch (err) {
      console.error(err)
    }
  }

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(LoginSchema),
    mode: 'onTouched'
  })

  const onSubmit = async ({ email, password }) => {
    setServerError('')
    if (!token) return setServerError('Please complete the verification!')

    try {
      const res=await axios.post('http://localhost/api/login', { email, password, turnstile_token: token }, { withCredentials: true })
      updateState(res.data.data)
      toast.success('Login successful!')
      // admins have their own area; /dashboard only allows brands and creators
      navigate(res.data.data.role === 'admin' ? '/admin' : '/dashboard')
    } catch (error) {
      console.error(error.response?.data ?? error)
      setServerError(getAuthErrorMessage(error, 'Login failed!'))

      // Turnstile tokens are single-use, so a failed attempt needs a fresh one
      turnstileRef.current?.reset()
      setToken('')
    }
  }


  return (
    <div className='flex w-full min-h-screen'>
    <div className="max-sm:hidden relative flex-1 min-h-screen">
      <div 
        className="absolute inset-0 bg-[url(/creator.jpg)] bg-cover bg-center bg-no-repeat object-contain"
      />
      <div className="absolute inset-0 bg-black/60" />
  </div>
    <div className='flex-1 flex justify-center items-center'>
      <form onSubmit={(e) => handleSubmit(onSubmit)(e)} noValidate className="form-cont_login">

        {/* Header */}
        <Link to='/' className='group mb-4 transition-all flex items-center gap-1'>
          <ArrowLeftIcon size={14} className='transition-transform duration-200 group-hover:text-blue-500 group-hover:-translate-x-1'/> 
          <span className=' transition-transform duration-200 group-hover:text-blue-500'>Home</span>
        </Link>
        <div className="flex flex-col justify-start gap-1 mb-6">
          <h1 className="font-semibold text-xl text-slate-800">Welcome Back!</h1>
          <p className='text-sm text-gray-500'>Log in to access your dashbaord</p>
        </div>

        {/* Google signin */}
       <button 
        type="button" 
        onClick={handleLoginG} 
        className="w-full inline-flex items-center justify-center gap-2 p-2 
                  rounded-md bg-gray-100 text-white text-sm leading-tight hover:bg-gray-50 transition-colors cursor-pointer border border-gray-300"
      >
       {googleLoading ?
         <LoaderCircle className="animate-spin w-4 h-4 text-black" />:
          <img src='/google-icon-logo-svgrepo-com.svg' className='w-4 h-4 flex-shrink-0' alt="Google" /> 
        }
        <span className='text-black text-sm font-semibold leading-tight'>
          {googleLoading ? 'Signing in...': 'Continue with Google'}
        </span>
      </button>   
        {/* Divider */}
        <div className="relative flex justify-center my-5">
          <p className="absolute text-slate-400 text-xs px-3 -top-2.5 bg-white/80">OR</p>
          <div className="border-t border-slate-200 w-full" />
        </div>

        {/* Errors */}
        {serverError && (
          <p className="text-xs text-red-500  rounded-md px-3 py-2 mb-3">
            {serverError}
          </p>
        )}

        {/* Email */}
        <div className="input-container">
          <input
            type="email"
            className="w-full placeholder:text-slate-400 text-sm rounded-lg px-6 py-2 
                       border border-gray-300 outline-none text-slate-800 pr-3  focus:border-blue-300 focus:ring-2 focus:ring-blue-300 transition-colors"
            placeholder="example@gmail.com"
            {...register('email', { onBlur: () => setMail(false) })}
            onFocus={() => setMail(true)}
          />
          {mail
            ? <MailOpen className="input-icon" aria-hidden="true" />
            : <Mail className="input-icon  " aria-hidden="true" />
          }
          {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
        </div>

        {/* Password */}
        <div className="input-container mt-3">
          <input
            type="password"
             className="w-full placeholder:text-slate-400 text-sm rounded-lg px-6 py-2 
                       border border-gray-300 outline-none text-slate-800 pr-3  focus:border-blue-300 focus:ring-2 focus:ring-blue-300 transition-colors"
            placeholder="Password"
            {...register('password', { onBlur: () => setKey(false) })}
            onFocus={() => setKey(true)}
          />
          {key
            ? <KeyIcon className="input-icon" aria-hidden="true" />
            : <LockKeyhole className="input-icon" aria-hidden="true" />
          }
          {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>}
        </div>

        {/* Forgot password */}
        <div className="flex justify-end w-full mt-2">
          <Link
            to="/forgot-password"
            className="text-xs text-slate-500 underline hover:text-slate-800 transition-colors"
          >
            Forgot your password?
          </Link>
        </div>

        <div className='flex justify-start mt-4'>
        <Turnstile
            ref={turnstileRef}
            siteKey={import.meta.env.VITE_SITE_KEY}
            onWidgetLoad={() => setTurnstileLoading(false)}
            onSuccess={(tok) => setToken(tok)}
            onError={() => {
              setToken('')
              setTurnstileLoading(false)
              setServerError('Verification failed. Please try again.')
            }}
            onExpire={() => setToken('')}
            onUnsupported={() => {
              setToken('')
              setTurnstileLoading(false)
              setServerError('Your browser does not support verification.')
            }}
            className="rounded-2xl"
          />

        </div>
        <div className="border-t border-slate-200 w-full my-5" />

        <button
          type="submit"
          disabled={isSubmitting || turnstileLoading || !token}
         className={`form-btn ${
          isSubmitting || turnstileLoading || !token
            ? 'opacity-50 cursor-not-allowed'
            : 'cursor-pointer'
        }`}
        >
          {isSubmitting
            ? <LoaderCircle className="animate-spin mx-auto h-4 w-4" />
            : turnstileLoading
              ? 'Loading verification...'
              : !token
                ? 'Complete verification'
                : 'Login'
            }
          </button>

        <p className="pt-4 text-center text-xs text-slate-500">
          Don&apos;t have an account?{' '}
          <Link to="/choose-role" className="underline font-medium hover:text-slate-800 transition-colors">
            Sign up
          </Link>
        </p>

      </form>
    </div>
 </div>
  )
}