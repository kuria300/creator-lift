import '../App.css'
import { ArrowRight, PlayIcon, Megaphone, FolderOpen, Search, Wallet, ClipboardList, Users, ShieldCheck, MessagesSquare } from 'lucide-react'
import { motion } from 'motion/react'
import { Link, useNavigate } from 'react-router-dom'
import Curtain from './animations/Curtain'
import Reveal from './animations/Reveal'
import SiteLayout from './marketing/SiteLayout'
import FaqList from './marketing/FaqList'
import { DEAL_STEPS, FAQS, splitAmount, formatKes } from './marketing/content'

const HEADLINE = ['Be seen.', 'Get noticed.', 'Grow fast.']
const LAST = HEADLINE.length - 1
// sky-600 -> sky-100, three times wider than the text so only the pale end shows at first;
// sliding it right brings the dark end in from the left
const GROW_GRADIENT = {
  backgroundImage: 'linear-gradient(90deg, #0284c7, #38bdf8, #7dd3fc, #bae6fd, #e0f2fe)',
  backgroundSize: '300% 100%',
}

const SIDES = [
  {
    who: 'For creators',
    signup: '/Signin/creator',
    cta: 'Join as a creator',
    points: [
      { icon: Megaphone, title: 'Sell offers, not just a profile', body: 'Package what you do into offers with a price and delivery time that brands can book directly.' },
      { icon: FolderOpen, title: 'Show your best work', body: 'A portfolio brands see before they message you, so the first conversation starts from your work.' },
      { icon: Search, title: 'Find brands yourself', body: 'Browse brands and their open requests and send a proposal when one fits.' },
      { icon: Wallet, title: 'Know you’ll be paid', body: 'You can see a deal is funded before you start, and the payout goes to your M-Pesa.' },
    ],
  },
  {
    who: 'For brands',
    signup: '/Signin/brand',
    cta: 'Join as a brand',
    points: [
      { icon: ClipboardList, title: 'Post what you need', body: 'Describe the campaign, budget and deadline once, and creators come to you with proposals.' },
      { icon: Users, title: 'See who fits', body: 'Get matched creators for each request and compare proposals side by side.' },
      { icon: MessagesSquare, title: 'Brief and review in one place', body: 'Messages, files and deliverables stay attached to the deal they belong to.' },
      { icon: ShieldCheck, title: 'Pay only for approved work', body: 'Your payment is held in escrow and released when you approve, or refunded through a dispute.' },
    ],
  },
]

export const Home = () => {
  const navigate = useNavigate()
  const example = splitAmount(10000)

  return (
    <SiteLayout tint>
      {/* hero: centred, each headline line rises out of its own mask, then the rest follows */}
      <section className="mx-auto flex max-w-7xl flex-col items-center px-6 pt-16 pb-24 text-center lg:min-h-[calc(100vh-4rem)] lg:justify-center">
        <Reveal as="p" onLoad className="text-sm font-medium text-sky-600">Creators belong in the spotlight</Reveal>

        <h1 className="mt-6 text-6xl font-black leading-[0.95] tracking-tight text-black md:text-8xl font-teko">
          {HEADLINE.map((line, i) => (
            <span key={line} className="block overflow-hidden pb-1">
              <motion.span
                initial={{ y: '110%', ...(i === LAST ? { backgroundPosition: '100% 50%' } : {}) }}
                animate={{ y: 0, ...(i === LAST ? { backgroundPosition: '0% 50%' } : {}) }}
                transition={{
                  y: { duration: 0.9, delay: 0.15 + i * 0.12, ease: [0.22, 1, 0.36, 1] },
                  // after the line lands, the colour darkens in a sweep from left to right
                  backgroundPosition: { duration: 1.6, delay: 0.9, ease: 'easeInOut' },
                }}
                style={i === LAST ? GROW_GRADIENT : undefined}
                className={`block ${i === LAST ? 'bg-clip-text text-transparent' : ''}`}
              >
                {line}
              </motion.span>
            </span>
          ))}
        </h1>

        <Reveal as="p" onLoad delay={0.6} className="mt-8 max-w-xl text-base leading-relaxed text-neutral-600 md:text-lg">
          Creator Lift connects creators with brands and holds every payment in escrow until the work is approved.
          Brands know what they’re paying for. Creators know the money is there.
        </Reveal>

        <Reveal onLoad delay={0.75} className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <Curtain
            Icon={ArrowRight}
            onClick={() => navigate('/choose-role')}
            title="register"
            className="group inline-flex items-center gap-2 rounded-full bg-black px-6 py-3 text-sm font-semibold text-white transition"
          >
            Join now
          </Curtain>
          <Curtain
            onClick={() => navigate('/how-it-works')}
            Icon={PlayIcon}
            title="how it works"
            color="#000"
            className="inline-flex items-center gap-2 rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-medium text-black transition hover:border-black hover:text-white"
          >
            How it works
          </Curtain>
        </Reveal>

        <Reveal as="dl" onLoad delay={0.9} className="mt-16 grid w-full max-w-xl grid-cols-3 gap-6 border-t border-black/10 pt-6 text-sm">
          <div><dt className="text-neutral-500">To join</dt><dd className="mt-1 text-2xl font-bold">Free</dd></div>
          <div><dt className="text-neutral-500">Fee, only on paid deals</dt><dd className="mt-1 text-2xl font-bold">8%</dd></div>
          <div><dt className="text-neutral-500">Pay and get paid by</dt><dd className="mt-1 text-2xl font-bold">M-Pesa</dd></div>
        </Reveal>
      </section>

      {/* both sides of the deal */}
      <section className="bg-white py-24">
        <div className="mx-auto max-w-7xl px-6">
          <Reveal as="h2" className="max-w-2xl text-4xl font-bold leading-tight md:text-5xl">Built for both sides of the deal.</Reveal>

          <div className="mt-16 grid gap-16 lg:grid-cols-2 lg:gap-0 lg:divide-x lg:divide-black/10">
            {SIDES.map((side, i) => (
              <Reveal key={side.who} delay={i * 0.15} className={i === 0 ? 'lg:pr-16' : 'lg:pl-16'}>
                <h3 className="font-teko text-4xl font-semibold">{side.who}</h3>
                <ul className="mt-8 space-y-8">
                  {side.points.map(({ icon: Icon, title, body }, j) => (
                    <Reveal as="li" key={title} delay={i * 0.15 + j * 0.08} y={16} className="flex gap-4">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-600">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="font-semibold">{title}</p>
                        <p className="mt-1 text-sm leading-relaxed text-neutral-600">{body}</p>
                      </div>
                    </Reveal>
                  ))}
                </ul>
                <Link to={side.signup} className="mt-10 inline-flex items-center gap-2 border-b border-black pb-1 text-sm font-medium transition-all hover:gap-3 hover:text-sky-600 hover:border-sky-600">
                  {side.cta} <ArrowRight className="h-4 w-4" />
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* how a deal moves: a real sequence, so the steps are numbered */}
      <section className="bg-black py-24 text-white">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <Reveal as="h2" className="max-w-xl text-4xl font-bold leading-tight md:text-5xl">How a deal moves from hello to paid.</Reveal>
            <Link to="/how-it-works" className="text-sm text-sky-300 underline-offset-4 hover:underline">See the full process</Link>
          </div>

          <ol className="mt-16 grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            {DEAL_STEPS.map((step, i) => (
              <motion.li
                key={step.title}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.5, delay: i * 0.12, ease: 'easeOut' }}
                className="border-t border-white/20 pt-6"
              >
                <span className="font-teko text-5xl font-semibold leading-none text-sky-400">{i + 1}</span>
                <p className="mt-4 text-lg font-semibold">{step.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-white/60">{step.body}</p>
              </motion.li>
            ))}
          </ol>
        </div>
      </section>

      {/* fee teaser */}
      <section className="bg-white py-24">
        <div className="mx-auto grid max-w-7xl gap-12 px-6 lg:grid-cols-2 lg:items-center">
          <Reveal>
            <h2 className="text-4xl font-bold leading-tight md:text-5xl">One fee, only when a deal pays out.</h2>
            <p className="mt-4 max-w-md text-neutral-600">
              No subscription and no listing fees. Creator Lift keeps 8% of a deal when the brand approves the work and the payment is released.
            </p>
            <Link to="/pricing" className="mt-8 inline-flex items-center gap-2 border-b border-black pb-1 text-sm font-medium transition-all hover:gap-3 hover:text-sky-600 hover:border-sky-600">
              Work out your payout <ArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>

          <Reveal delay={0.15} y={40} className="rounded-3xl bg-sky-100/60 p-8 md:p-10">
            <div className="flex items-baseline justify-between border-b border-black/10 pb-4">
              <span className="text-neutral-600">Brand pays</span>
              <span className="font-teko text-4xl font-semibold">{formatKes(10000)}</span>
            </div>
            <div className="flex items-baseline justify-between border-b border-black/10 py-4">
              <span className="text-neutral-600">Fee (8%)</span>
              <span className="font-teko text-4xl font-semibold text-neutral-500">− {formatKes(example.fee)}</span>
            </div>
            <div className="flex items-baseline justify-between pt-4">
              <span className="font-semibold">Creator receives</span>
              <span className="font-teko text-5xl font-semibold text-sky-600">{formatKes(example.creator)}</span>
            </div>
          </Reveal>
        </div>
      </section>

      {/* questions */}
      <section className="bg-white pb-24">
        <div className="mx-auto grid max-w-7xl gap-12 px-6 lg:grid-cols-[1fr_2fr]">
          <Reveal>
            <h2 className="text-4xl font-bold leading-tight md:text-5xl">Questions, answered.</h2>
            <p className="mt-4 text-neutral-600">
              Something else? <Link to="/contact" className="text-sky-700 underline underline-offset-4">Send us a message</Link>.
            </p>
          </Reveal>
          <Reveal delay={0.15}>
            <FaqList items={FAQS.slice(0, 4)} />
          </Reveal>
        </div>
      </section>

      {/* closing call to action */}
      <section className="bg-sky-100/60 py-24">
        <Reveal className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-6 text-center">
          <h2 className="text-4xl font-bold leading-tight md:text-5xl">
            Your voice is valued.
            <br />
            Your journey matters.
          </h2>
          <p className="mt-2 text-sm text-neutral-600">Join a community built to lift creators, not bury them under algorithms.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-4">
            <Curtain
              onClick={() => navigate('/choose-role')}
              Icon={ArrowRight}
              title="register"
              className="group inline-flex items-center gap-2 rounded-full bg-black px-6 py-3 text-sm font-semibold text-white transition"
            >
              Get started
            </Curtain>
            <Curtain
              onClick={() => navigate('/contact')}
              title="contact"
              color="#000"
              className="inline-flex items-center gap-2 rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-medium text-black transition hover:border-black hover:text-white"
            >
              Contact us
            </Curtain>
          </div>
        </Reveal>
      </section>
    </SiteLayout>
  )
}
