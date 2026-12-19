import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Turnstile } from '@marsidev/react-turnstile'
import { LoaderCircle, MailCheck, Send } from 'lucide-react'
import SiteLayout, { PageHeader } from '../../components/marketing/SiteLayout'
import Reveal from '../../components/animations/Reveal'
import { ContactSchema, CONTACT_TOPICS } from '../../utilities/ContactSchema'
import { getAuthErrorMessage } from '../../utilities/authError'

const inputClass = 'w-full rounded-xl border border-black/15 bg-white px-4 py-3 text-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100'

const ROUTES = [
  { title: 'Questions about fees or payouts', body: 'Most are answered on the pricing page.', to: '/pricing', link: 'See pricing' },
  { title: 'New to Creator Lift', body: 'Walk through how a deal works from start to finish.', to: '/how-it-works', link: 'How it works' },
  { title: 'Already have an account', body: 'Log in and use Help & Support for questions about a specific deal.', to: '/login', link: 'Log in' },
]

export default function Contact() {
  const [token, setToken] = useState('')
  const [turnstileLoading, setTurnstileLoading] = useState(true)
  const [serverError, setServerError] = useState('')
  const [sent, setSent] = useState('')
  const turnstileRef = useRef(null)

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(ContactSchema),
    mode: 'onTouched',
    defaultValues: { topic: CONTACT_TOPICS[0] },
  })

  const onSubmit = async (values) => {
    setServerError('')
    if (!token) return setServerError('Please complete the verification.')
    try {
      const res = await axios.post('http://localhost/api/contact', { ...values, turnstile_token: token })
      setSent(res.data.message)
      reset()
    } catch (error) {
      console.error(error.response?.data ?? error)
      setServerError(getAuthErrorMessage(error, 'Could not send your message. Please try again.'))
    } finally {
      // Turnstile tokens are single-use
      turnstileRef.current?.reset()
      setToken('')
    }
  }

  return (
    <SiteLayout>
      <PageHeader title="Get in touch.">
        Questions about joining, a partnership, or something that isn’t working? Send a message and we’ll reply by email.
      </PageHeader>

      <section className="mx-auto grid max-w-7xl gap-16 px-6 pb-24 lg:grid-cols-[1.4fr_1fr]">
        <Reveal onLoad delay={0.3} y={40} className="rounded-3xl border border-black/10 p-6 md:p-10">
          {sent ? (
            <div role="status">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-green-50 text-green-600"><MailCheck className="h-6 w-6" /></span>
              <p className="mt-4 text-xl font-semibold">{sent}</p>
              <button type="button" onClick={() => setSent('')} className="mt-6 text-sm text-sky-700 underline underline-offset-4">Send another message</button>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="c-name" className="mb-1.5 block text-sm font-medium">Name</label>
                  <input id="c-name" autoComplete="name" className={inputClass} aria-invalid={!!errors.name} {...register('name')} />
                  {errors.name && <p className="mt-1 text-xs text-red-500">{errors.name.message}</p>}
                </div>
                <div>
                  <label htmlFor="c-email" className="mb-1.5 block text-sm font-medium">Email</label>
                  <input id="c-email" type="email" autoComplete="email" className={inputClass} aria-invalid={!!errors.email} {...register('email')} />
                  {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>}
                </div>
              </div>

              <div>
                <label htmlFor="c-topic" className="mb-1.5 block text-sm font-medium">Topic</label>
                <select id="c-topic" className={inputClass} {...register('topic')}>
                  {CONTACT_TOPICS.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>

              <div>
                <label htmlFor="c-message" className="mb-1.5 block text-sm font-medium">Message</label>
                <textarea id="c-message" rows={6} className={`${inputClass} resize-none`} aria-invalid={!!errors.message} {...register('message')} />
                {errors.message && <p className="mt-1 text-xs text-red-500">{errors.message.message}</p>}
              </div>

              <Turnstile
                ref={turnstileRef}
                siteKey={import.meta.env.VITE_SITE_KEY}
                onWidgetLoad={() => setTurnstileLoading(false)}
                onSuccess={setToken}
                onExpire={() => setToken('')}
                onError={() => { setToken(''); setTurnstileLoading(false); setServerError('Verification failed. Please try again.') }}
              />

              {serverError && <p role="alert" className="text-sm text-red-500">{serverError}</p>}

              <button
                type="submit"
                disabled={isSubmitting || turnstileLoading || !token}
                className="inline-flex items-center gap-2 rounded-full bg-black px-6 py-3 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {isSubmitting ? 'Sending…' : 'Send message'}
              </button>
            </form>
          )}
        </Reveal>

        <aside className="space-y-8">
          {ROUTES.map((r, i) => (
            <Reveal key={r.title} onLoad delay={0.45 + i * 0.1} className="border-t border-black/10 pt-6">
              <p className="font-semibold">{r.title}</p>
              <p className="mt-1 text-sm text-neutral-600">{r.body}</p>
              <Link to={r.to} className="mt-2 inline-block text-sm text-sky-700 underline underline-offset-4">{r.link}</Link>
            </Reveal>
          ))}
        </aside>
      </section>
    </SiteLayout>
  )
}
