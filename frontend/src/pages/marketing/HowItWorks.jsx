import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import SiteLayout, { PageHeader } from '../../components/marketing/SiteLayout'
import { DEAL_STEPS } from '../../components/marketing/content'
import Reveal from '../../components/animations/Reveal'

const ROLES = [
  {
    who: 'If you’re a creator',
    steps: [
      'Sign up as a creator and fill in your profile, niche and M-Pesa number.',
      'Add portfolio pieces and publish offers with a price and delivery time.',
      'Browse brands and their requests, and send proposals for the ones that fit.',
      'Start work once the deal shows as funded, then upload deliverables to the deal.',
      'Get paid to M-Pesa when the brand approves.',
    ],
    cta: { to: '/Signin/creator', label: 'Join as a creator' },
  },
  {
    who: 'If you’re a brand',
    steps: [
      'Sign up as a brand and describe your company.',
      'Post a request with the deliverables, budget and deadline, or book a creator’s offer.',
      'Review matched creators and incoming proposals, and message them before deciding.',
      'Accept a proposal and fund the deal by M-Pesa. The money is held in escrow.',
      'Review the deliverables and approve to release payment, or open a dispute.',
    ],
    cta: { to: '/Signin/brand', label: 'Join as a brand' },
  },
]

// escrow states as the backend names them: pending -> funded -> released | refunded
const ESCROW_STATES = [
  { name: 'Pending', body: 'The brand has started the payment and we’re waiting for M-Pesa to confirm it.' },
  { name: 'Funded', body: 'The money arrived and is held for this deal. The creator can start.' },
  { name: 'Released', body: 'The brand approved the work. The creator received 92% and the deal is closed.' },
  { name: 'Refunded', body: 'A dispute was resolved in the brand’s favour and the full amount went back to them.' },
]

export default function HowItWorks() {
  return (
    <SiteLayout>
      <PageHeader title="How Creator Lift works.">
        Every deal follows the same path, so both sides always know what happens next and where the money is.
      </PageHeader>

      <section className="bg-black py-20 text-white">
        <ol className="mx-auto grid max-w-7xl gap-10 px-6 md:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {DEAL_STEPS.map((step, i) => (
            <Reveal as="li" key={step.title} delay={0.3 + i * 0.12} onLoad className="border-t border-white/20 pt-6">
              <span className="font-teko text-5xl font-semibold leading-none text-sky-400">{i + 1}</span>
              <p className="mt-4 text-lg font-semibold">{step.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-white/60">{step.body}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className="mx-auto grid max-w-7xl gap-16 px-6 py-24 lg:grid-cols-2">
        {ROLES.map((role, r) => (
          <Reveal key={role.who} delay={r * 0.15}>
            <h2 className="font-teko text-4xl font-semibold">{role.who}</h2>
            <ol className="mt-6 space-y-4">
              {role.steps.map((s, i) => (
                <li key={s} className="flex gap-4 text-neutral-700">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sky-100 text-sm font-semibold text-sky-700">{i + 1}</span>
                  <span className="pt-0.5 leading-relaxed">{s}</span>
                </li>
              ))}
            </ol>
            <Link to={role.cta.to} className="mt-8 inline-flex items-center gap-2 border-b border-black pb-1 text-sm font-medium transition-all hover:gap-3 hover:border-sky-600 hover:text-sky-600">
              {role.cta.label} <ArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>
        ))}
      </section>

      <section className="bg-sky-100/60 py-24">
        <div className="mx-auto max-w-7xl px-6">
          <Reveal as="h2" className="max-w-2xl text-4xl font-bold leading-tight md:text-5xl">Where the money is, at every step.</Reveal>
          <dl className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-black/10 bg-black/10 sm:grid-cols-2 lg:grid-cols-4">
            {ESCROW_STATES.map((s, i) => (
              <Reveal key={s.name} delay={i * 0.1} y={16} className="bg-white p-6">
                <dt className="font-teko text-3xl font-semibold">{s.name}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-neutral-600">{s.body}</dd>
              </Reveal>
            ))}
          </dl>
        </div>
      </section>
    </SiteLayout>
  )
}
