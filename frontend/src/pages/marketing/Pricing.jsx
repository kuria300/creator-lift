import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import SiteLayout, { PageHeader } from '../../components/marketing/SiteLayout'
import FaqList from '../../components/marketing/FaqList'
import Reveal from '../../components/animations/Reveal'
import { FAQS, splitAmount, formatKes } from '../../components/marketing/content'

const INCLUDED = [
  'Creator and brand accounts',
  'Offers, requests and proposals',
  'Matched creators for each request',
  'Messages with file sharing',
  'Deliverable uploads and approval',
  'Escrow on every deal, with disputes',
]

const PRESETS = [5000, 10000, 25000, 50000]

export default function Pricing() {
  const [raw, setRaw] = useState('10000')
  const amount = Math.max(0, Number(raw) || 0)
  const { fee, creator } = splitAmount(amount)

  return (
    <SiteLayout>
      <PageHeader title="Free to join. 8% when you get paid.">
        No plans and no subscriptions. The fee only applies to a deal when the brand approves the work and the escrow is released.
      </PageHeader>

      <section className="mx-auto grid max-w-7xl gap-12 px-6 pb-24 lg:grid-cols-2">
        <Reveal onLoad delay={0.3} y={40} className="rounded-3xl border border-black/10 p-8 md:p-10">
          <p className="font-teko text-4xl font-semibold">Everything is included</p>
          <ul className="mt-6 space-y-3">
            {INCLUDED.map((item) => (
              <li key={item} className="flex items-center gap-3 text-neutral-700">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-sky-500 text-white"><Check className="h-3 w-3" strokeWidth={3} /></span>
                {item}
              </li>
            ))}
          </ul>
          <Link to="/choose-role" className="mt-10 inline-flex rounded-full bg-black px-6 py-3 text-sm font-semibold text-white transition hover:bg-sky-500">
            Create a free account
          </Link>
        </Reveal>

        <Reveal onLoad delay={0.45} y={40} className="rounded-3xl bg-sky-100/60 p-8 md:p-10">
          <label htmlFor="deal-amount" className="font-teko text-4xl font-semibold">Work out a payout</label>
          <div className="mt-6 flex items-center rounded-xl border border-black/15 bg-white px-4 focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-100">
            <span className="text-neutral-500">KES</span>
            <input
              id="deal-amount"
              type="number"
              inputMode="decimal"
              min="0"
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              className="w-full bg-transparent px-3 py-3 text-lg font-semibold outline-none"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setRaw(String(p))}
                className={`rounded-full border px-3 py-1 text-sm transition ${amount === p ? 'border-sky-500 bg-sky-500 text-white' : 'border-black/15 bg-white hover:border-black'}`}
              >
                {p.toLocaleString('en-KE')}
              </button>
            ))}
          </div>

          <dl className="mt-8">
            <div className="flex items-baseline justify-between border-b border-black/10 pb-3">
              <dt className="text-neutral-600">Brand pays</dt>
              <dd className="font-teko text-3xl font-semibold">{formatKes(amount)}</dd>
            </div>
            <div className="flex items-baseline justify-between border-b border-black/10 py-3">
              <dt className="text-neutral-600">Fee (8%)</dt>
              <dd className="font-teko text-3xl font-semibold text-neutral-500">− {formatKes(fee)}</dd>
            </div>
            <div className="flex items-baseline justify-between pt-3" aria-live="polite">
              <dt className="font-semibold">Creator receives</dt>
              <dd className="font-teko text-5xl font-semibold text-sky-600">{formatKes(creator)}</dd>
            </div>
          </dl>
        </Reveal>
      </section>

      <section className="mx-auto grid max-w-7xl gap-12 px-6 pb-24 lg:grid-cols-[1fr_2fr]">
        <Reveal as="h2" className="text-4xl font-bold leading-tight md:text-5xl">About payments</Reveal>
        <Reveal delay={0.15}><FaqList items={FAQS} /></Reveal>
      </section>
    </SiteLayout>
  )
}
