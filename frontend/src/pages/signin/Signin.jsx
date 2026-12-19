import { useState, useRef, useEffect } from 'react'
import { Mail, MailOpen, LockKeyhole, KeyIcon, RefreshCcw, Check, LoaderCircle, ArrowLeftIcon, CircleAlert } from 'lucide-react'
import '../../App.css'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/context'
import { toast } from 'react-toastify'
import axios from 'axios'
import { Turnstile } from '@marsidev/react-turnstile'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { SignupSchema } from '../../utilities/AuthSchema'
import { getAuthErrorMessage } from '../../utilities/authError'
import { suggestUsername, baseFromEmail } from '../../utilities/username'


const inputClass = `w-full placeholder:text-slate-400 text-sm rounded-lg px-6 py-2
                       border border-gray-300 outline-none text-slate-800 pr-3  focus:border-blue-300 focus:ring-2 focus:ring-blue-300 transition-colors`

const Signin = () => {
  // server / turnstile errors; field errors come from zod via formState.errors
  const [serverError, setServerError] = useState('')
  const [turnstileLoading, setTurnstileLoading] = useState(true)

  const [mail, setMail]               = useState(false)
  const [usernameFocus, setUsernameFocus] = useState(false)
  const [confirmKey, setConfirmKey]   = useState(false)
  const [nkey, setNkey]               = useState(false)
  const [spinning, setSpinning]       = useState(false)
  const  [token, setToken]=useState('')
  const tursntileref= useRef('')

  const { LoginG, updateState, googleLoading }  = useAuth()
  const { role }    = useParams()
  const navigate =useNavigate()

  const { register, handleSubmit, setValue, setError, watch, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(SignupSchema),
    mode: 'onTouched',
    defaultValues: { username: suggestUsername({ role }), email: '', password: '', confirmPassword: '' }
  })

  // once the user types their own username we never replace it; refresh hands control back to suggestions
  const usernameEdited = useRef(false)
  const retries = useRef(0)  // taken suggestions replaced in a row, so a crowded name can't loop forever
  const [checkingName, setCheckingName] = useState(false)
  const email = watch('email')
  const username = watch('username')

  const suggest = () => setValue('username', suggestUsername({ email, role }), { shouldValidate: true })

  const handleRefresh = () => {
    setSpinning(true)
    usernameEdited.current = false
    retries.current = 0
    suggest()
    setTimeout(() => setSpinning(false), 500)
  }

  // as the email is typed, build the suggestion from it (wanjiku.kamau@… -> WanjikuK27)
  useEffect(() => {
    if (usernameEdited.current || !baseFromEmail(email)) return
    const t = setTimeout(() => { retries.current = 0; suggest() }, 400)
    return () => clearTimeout(t)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- suggest reads the same email/role
  }, [email])

  // ask the server whether the name is free; a taken suggestion is swapped quietly, a taken typed name is flagged
  useEffect(() => {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{4,14}$/.test(username || '')) return
    let cancelled = false
    const t = setTimeout(async () => {
      setCheckingName(true)
      try {
        const { data } = await axios.get('http://localhost/api/username/available', { params: { username } })
        if (cancelled || data.available) return
        if (!usernameEdited.current && retries.current < 5) {
          retries.current += 1
          suggest()
        } else {
          setError('username', { type: 'taken', message: 'That username is taken. Try another.' })
        }
      } catch (err) {
        // the check is a convenience; signup still rejects a taken name, so a failed check just stays quiet
        console.error(err)
      } finally {
        if (!cancelled) setCheckingName(false)
      }
    }, 400)
    return () => { cancelled = true; clearTimeout(t) }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when the name changes
  }, [username])

  const handleLoginG = () => {
    try {
      LoginG(role)
    } catch (err) {
      console.error(err)
    }
  }

  const onSubmit = async ({ username, email, password }) => {
    setServerError('')
    if (!token) return setServerError('please finish verification!')

    try {
      const res= await axios.post('http://localhost/api/register', {
        role,
        username,
        email,
        password,
        turnstile_token: token
      }, { withCredentials: true })
      updateState(res.data.data)
      toast.success('Account created successfully!')
      navigate('/dashboard')
    } catch (error) {
      console.error(error.response?.data ?? error)
      setServerError(getAuthErrorMessage(error, 'Signup failed!'))

      // Turnstile tokens are single-use, so a failed attempt needs a fresh one
      tursntileref.current?.reset()
      setToken('')
    }
  }

  return (
    <div className='flex w-full min-h-screen'>
    <div className="max-sm:hidden relative flex-1 min-h-screen">
      <div className="absolute inset-0 bg-[url(/pexels-cottonbro-6878172.jpg)] bg-cover bg-center bg-no-repeat" />
      <div className="absolute inset-0 bg-black/50" />
    </div>
     <div className='flex-1 flex justify-center items-center flex-col px-5 py-10 sm:px-8'>
      <form className="w-full max-w-[400px] bg-white flex flex-col" onSubmit={(e) => handleSubmit(onSubmit)(e)} noValidate>

        <Link to='/choose-role' className='group mb-4 transition-all flex items-center gap-1 text-sm'>
          <ArrowLeftIcon size={14} className='transition-transform duration-200 group-hover:text-blue-500 group-hover:-translate-x-1'/>
          <span className='transition-transform duration-200 group-hover:text-blue-500'>Choose role</span>
        </Link>

        {/* Header */}
        <div className="flex flex-col justify-start gap-1 mb-6">
          <h1 className="font-semibold text-xl sm:text-2xl text-slate-800">
            {role === 'brand' ? 'Create your brand account' : 'Create your creator account'}
          </h1>
          <p className='text-sm text-gray-500'>Just a few details to get started.</p>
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
          <p className="text-xs text-red-500 mb-3">
            {serverError}
          </p>
        )}

        {/* Username */}
        <div className="input-container">
          <input
            type="text"
            className={`${inputClass} ${
              usernameFocus
                ? 'border-slate-300'
                : errors.username
                ? 'border-red-400'
                : 'border-green-400'
            }`}
            placeholder="Username"
            {...register('username', {
              onBlur: () => setUsernameFocus(false),
              onChange: () => { usernameEdited.current = true },
            })}
            onFocus={() => setUsernameFocus(true)}
          />

          {/* Username icon */}
          {spinning ? (
            <RefreshCcw className="input-regenerate animate-spin" />
          ) : usernameFocus ? (
            <RefreshCcw
              onMouseDown={(e) => { e.preventDefault(); handleRefresh(); }}
              className="input-regenerate cursor-pointer"
            />
          ) : checkingName ? (
            <LoaderCircle className="absolute right-3 top-2.5 h-4 w-4 text-slate-400 animate-spin pointer-events-none" />
          ) : errors.username ? (
            <CircleAlert className="absolute right-3 top-2.5 h-4 w-4 text-red-500 pointer-events-none" />
          ) : (
            <Check className="input-check" />
          )}

          {errors.username && (
            <p className="text-xs text-red-500 mt-1">{errors.username.message}</p>
          )}

          <ul className="mt-1 ml-3 text-[11px] text-slate-400 list-disc list-inside space-y-0.5">
            <li>We suggest one from your email as you type it.</li>
            <li>Click the refresh icon for another suggestion.</li>
            <li>You can edit it manually if you want.</li>
          </ul>
        </div>

        {/* Email */}
        <div className="input-container">
          <input
            type="email"
            className={inputClass}
            placeholder="example@gmail.com"
            {...register('email', { onBlur: () => setMail(false) })}
            onFocus={() => setMail(true)}
          />
          {mail
            ? <MailOpen className="input-icon" />
            : <Mail className="input-icon" />
          }
          {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
        </div>

        {/* Password */}
        <div className="input-container">
          <input
            type="password"
            className={inputClass}
            placeholder="Password"
            {...register('password', { onBlur: () => setNkey(false) })}
            onFocus={() => setNkey(true)}
          />
          {nkey
            ? <KeyIcon className="input-icon" />
            : <LockKeyhole className="input-icon" />
          }
          {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>}
        </div>

        {/* Confirm Password */}
        <div className="input-container">
          <input
            type="password"
            className={inputClass}
            placeholder="Confirm Password"
            {...register('confirmPassword', { onBlur: () => setConfirmKey(false) })}
            onFocus={() => setConfirmKey(true)}
          />
          {confirmKey
            ? <KeyIcon className="input-icon" />
            : <LockKeyhole className="input-icon" />
          }
          {errors.confirmPassword && <p className="text-xs text-red-500 mt-1">{errors.confirmPassword.message}</p>}
        </div>

        <div className='flex justify-start mt-4'>
          <Turnstile
            ref={tursntileref}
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

        {/* Submit */}
         <button
            type="submit"
            className={`group w-full bg-slate-800 mt-4 px-4 py-2 rounded-full text-white text-sm font-medium h-10 flex items-center justify-center
                      hover:bg-slate-900 transition-all shadow-sm
                      disabled:opacity-60 disabled:cursor-not-allowed mb-3
                       ${
                          isSubmitting || turnstileLoading || !token
                            ? 'opacity-50 cursor-not-allowed'
                            : 'cursor-pointer'
                        }
                      `}
             disabled={isSubmitting || turnstileLoading || !token}>
           {isSubmitting
            ? <LoaderCircle className="animate-spin mx-auto h-4 w-4" />
            : turnstileLoading
              ? 'Loading verification...'
              : !token
                ? 'Complete verification'
                : 'Sign Up'
            }
        </button>

        <p className="pt-4 text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link to="/Login" className="underline hover:text-slate-800 font-medium">
            Login
          </Link>
        </p>

      </form>

      <div className="mt-6 flex justify-center items-center gap-2">
        <div className="w-6 h-1 rounded-full bg-slate-300" />
        <div className="w-6 h-1.5 rounded-full bg-[#607D8B]"></div>
      </div>
    </div>
    </div>
  )
}

export default Signin
