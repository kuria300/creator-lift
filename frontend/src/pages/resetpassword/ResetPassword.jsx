import { useState } from 'react'
import { LockKeyhole, KeyIcon, LoaderCircle, ArrowLeftIcon } from 'lucide-react'
import '../../App.css'
import { Link, useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ResetPasswordSchema } from '../../utilities/AuthSchema'
import { getAuthErrorMessage } from '../../utilities/authError'

const passwordFields = [
  { name: 'newPassword', placeholder: 'New password' },
  { name: 'confirmNewPassword', placeholder: 'Confirm new password' },
]

export default function ResetPassword() {
  // uid + token come from the link in the reset email: /reset-password/:uid/:token
  const { uid, token } = useParams()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState('')
  const [focused, setFocused] = useState(null)

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(ResetPasswordSchema),
    mode: 'onTouched'
  })

  const onSubmit = async (data) => {
    setServerError('')
    try {
      const res = await axios.post('http://localhost/api/password/reset', { uid, token, ...data }, { withCredentials: true })
      toast.success(res.data.message)
      navigate('/Login')
    } catch (error) {
      console.error(error.response?.data ?? error)
      setServerError(getAuthErrorMessage(error, 'Could not reset your password. Please try again.'))
    }
  }

  return (
    <div className='flex w-full min-h-screen'>
      <div className="max-sm:hidden relative flex-1 min-h-screen">
        <div className="absolute inset-0 bg-[url(/creator.jpg)] bg-cover bg-center bg-no-repeat object-contain" />
        <div className="absolute inset-0 bg-black/60" />
      </div>

      <div className='flex-1 flex justify-center items-center'>
        <form onSubmit={(e) => handleSubmit(onSubmit)(e)} noValidate className="form-cont_login">

          {/* Header */}
          <Link to='/Login' className='group mb-4 transition-all flex items-center gap-1'>
            <ArrowLeftIcon size={14} className='transition-transform duration-200 group-hover:text-blue-500 group-hover:-translate-x-1'/>
            <span className='transition-transform duration-200 group-hover:text-blue-500'>Login</span>
          </Link>
          <div className="flex flex-col justify-start gap-1 mb-6">
            <h1 className="font-semibold text-xl text-slate-800">Set a new password</h1>
            <p className='text-sm text-gray-500'>Use at least 8 characters with an uppercase letter, a lowercase letter, a number and a symbol.</p>
          </div>

          {serverError && (
            <div className="text-xs text-red-500 rounded-md px-3 py-2 mb-3">
              <p>{serverError}</p>
              {/* an expired or used link can't be fixed by retrying, point them to a new one */}
              <Link to="/forgot-password" className="underline font-medium hover:text-red-700">
                Request a new link
              </Link>
            </div>
          )}

          {passwordFields.map((field, i) => (
            <div key={field.name} className={`input-container ${i > 0 ? 'mt-3' : ''}`}>
              <input
                type="password"
                className="w-full placeholder:text-slate-400 text-sm rounded-lg px-6 py-2
                           border border-gray-300 outline-none text-slate-800 pr-3  focus:border-blue-300 focus:ring-2 focus:ring-blue-300 transition-colors"
                placeholder={field.placeholder}
                {...register(field.name, { onBlur: () => setFocused(null) })}
                onFocus={() => setFocused(field.name)}
              />
              {focused === field.name
                ? <KeyIcon className="input-icon" aria-hidden="true" />
                : <LockKeyhole className="input-icon" aria-hidden="true" />
              }
              {errors[field.name] && <p className="text-xs text-red-500 mt-1">{errors[field.name].message}</p>}
            </div>
          ))}

          <div className="border-t border-slate-200 w-full my-5" />

          <button
            type="submit"
            disabled={isSubmitting}
            className={`form-btn ${isSubmitting ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            {isSubmitting
              ? <LoaderCircle className="animate-spin mx-auto h-4 w-4" />
              : 'Reset password'
            }
          </button>
        </form>
      </div>
    </div>
  )
}
