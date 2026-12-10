import { useState, useRef } from 'react'
import { Mail, MailOpen, LoaderCircle, ArrowLeftIcon, MailCheck } from 'lucide-react'
import '../../App.css'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { Turnstile } from '@marsidev/react-turnstile'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ForgotPasswordSchema } from '../../utilities/AuthSchema'
import { getAuthErrorMessage } from '../../utilities/authError'

export default function ForgotPassword() {
  const [serverError, setServerError] = useState('')
  // the API answers the same way whether or not the email exists, so this is the message to show
  const [sentMessage, setSentMessage] = useState('')
  const [mail, setMail] = useState(false)
  const [token, setToken] = useState('')
  const [turnstileLoading, setTurnstileLoading] = useState(true)
  const turnstileRef = useRef(null)

  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(ForgotPasswordSchema),
    mode: 'onTouched'
  })

  const onSubmit = async ({ email }) => {
    setServerError('')
    if (!token) return setServerError('Please complete the verification!')

    try {
      const res = await axios.post('http://localhost/api/password/forgot', { email, turnstile_token: token }, { withCredentials: true })
      setSentMessage(res.data.message)
    } catch (error) {
      console.error(error.response?.data ?? error)
      setServerError(getAuthErrorMessage(error, 'Could not send the reset link. Please try again.'))
    } finally {
      // Turnstile tokens are single-use, so every attempt needs a fresh one
      turnstileRef.current?.reset()
      setToken('')
    }
  }

  return (
    <div className='flex w-full min-h-screen'>
      <div className="max-sm:hidden relative flex-1 min-h-screen">
        <div className="absolute inset-0 bg-[url(/creator.jpg)] bg-cover bg-center bg-no-repeat object-contain" />
        <div className="absolute inset-0 bg-black/60" />
      </div>

      <div className='flex-1 flex justify-center items-center'>
        {sentMessage ? (
          <div className="form-cont_login">
            <div className="w-12 h-12 rounded-xl bg-green-50 text-green-600 flex items-center justify-center mb-4">
              <MailCheck className="w-6 h-6" />
            </div>
            <h1 className="font-semibold text-xl text-slate-800">Check your email</h1>
            <p className='text-sm text-gray-500 mt-1'>{sentMessage}</p>
            <p className='text-xs text-slate-400 mt-3'>
              Sent to <span className="font-medium text-slate-600">{getValues('email')}</span>. The link expires in 1 hour.
            </p>

            <button
              type="button"
              onClick={() => setSentMessage('')}
              className="text-xs text-slate-500 underline hover:text-slate-800 transition-colors mt-5 w-fit"
            >
              Didn&apos;t get it? Try again
            </button>

            <div className="border-t border-slate-200 w-full my-5" />
            <Link to="/Login" className="form-btn flex items-center justify-center">
              Back to Login
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => handleSubmit(onSubmit)(e)} noValidate className="form-cont_login">

            {/* Header */}
            <Link to='/Login' className='group mb-4 transition-all flex items-center gap-1'>
              <ArrowLeftIcon size={14} className='transition-transform duration-200 group-hover:text-blue-500 group-hover:-translate-x-1'/>
              <span className='transition-transform duration-200 group-hover:text-blue-500'>Login</span>
            </Link>
            <div className="flex flex-col justify-start gap-1 mb-6">
              <h1 className="font-semibold text-xl text-slate-800">Forgot your password?</h1>
              <p className='text-sm text-gray-500'>Enter your account email and we&apos;ll send you a link to reset it.</p>
            </div>

            {serverError && (
              <p className="text-xs text-red-500 rounded-md px-3 py-2 mb-3">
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
                : <Mail className="input-icon" aria-hidden="true" />
              }
              {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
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
                    : 'Send reset link'
              }
            </button>

            <p className="pt-4 text-center text-xs text-slate-500">
              Remembered it?{' '}
              <Link to="/Login" className="underline font-medium hover:text-slate-800 transition-colors">
                Log in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
