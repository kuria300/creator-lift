import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import SiteLayout, { PageHeader } from '../../components/marketing/SiteLayout'
import Reveal from '../../components/animations/Reveal'
import RevealImage from '../../components/animations/RevealImage'

const BELIEFS = [
  { title: 'Work should be seen on its merits', body: 'Brands find creators through their offers and portfolio, not through whoever the feed happens to show that day.' },
  { title: 'Getting paid shouldn’t take chasing', body: 'The brand pays before the work starts and the money is released when they approve, so nobody has to send reminders.' },
  { title: 'Both sides need protection', body: 'Escrow protects the creator from unpaid work and the brand from paying for work that never arrives. Disputes are there for when it goes wrong.' },
  { title: 'Built for how people here pay', body: 'Payments and payouts use M-Pesa in Kenyan shillings, the way most creators and small brands already move money.' },
]

export default function About() {
  return (
    <SiteLayout>
      <PageHeader title="We built Creator Lift so good work gets found and paid for.">
        Creators were doing brand work over DMs, with no clear brief and no guarantee of payment. Brands were sending money upfront and hoping. Creator Lift puts the brief, the conversation, the work and the payment in one place.
      </PageHeader>

      <section className="mx-auto max-w-7xl px-6 pb-8">
        <RevealImage onLoad delay={0.3} round="1.5rem" src="/pexels-cottonbro-6883796.jpg" alt="A creator filming content at a desk" className="h-72 rounded-3xl md:h-[28rem]">
          <div className="absolute inset-0 bg-black/30" />
        </RevealImage>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-24">
        <Reveal as="h2" className="max-w-2xl text-4xl font-bold leading-tight md:text-5xl">What we believe.</Reveal>
        <div className="mt-12 grid gap-x-16 gap-y-12 md:grid-cols-2">
          {BELIEFS.map((b, i) => (
            <Reveal key={b.title} delay={(i % 2) * 0.15} className="border-t border-black/10 pt-6">
              <h3 className="font-teko text-3xl font-semibold">{b.title}</h3>
              <p className="mt-2 max-w-md leading-relaxed text-neutral-600">{b.body}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="bg-sky-100/60 py-20">
        <Reveal className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-6 md:flex-row md:items-center">
          <h2 className="text-3xl font-bold md:text-4xl">Want to talk to us?</h2>
          <Link to="/contact" className="inline-flex items-center gap-2 rounded-full bg-black px-6 py-3 text-sm font-semibold text-white transition hover:bg-sky-500">
            Contact us <ArrowRight className="h-4 w-4" />
          </Link>
        </Reveal>
      </section>
    </SiteLayout>
  )
}
