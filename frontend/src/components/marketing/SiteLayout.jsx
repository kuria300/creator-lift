import { motion, useScroll, MotionConfig } from 'motion/react'
import Reveal from '../animations/Reveal'
import HomeNavbar from '../layout/HomeNavbar'
import Assistant from '../ui/Assistant'
import { useAuth } from '../../context/context'
import Footer from '../Footer'

// navbar + footer shared by the public pages (home, how it works, pricing, about, contact)
export default function SiteLayout({ children, tint = false }) {
  const { scrollYProgress } = useScroll()
  const { role } = useAuth()

  return (
    // reducedMotion="user": visitors who ask the OS for less motion get the end state without the movement
    <MotionConfig reducedMotion="user">
    <div className={`min-h-screen flex flex-col text-black ${tint ? 'home-container' : 'bg-white'}`}>
      {/* reading progress, driven by the visitor's own scrolling */}
      <motion.div aria-hidden="true" style={{ scaleX: scrollYProgress }} className="fixed inset-x-0 top-0 z-[60] h-0.5 origin-left bg-sky-500" />
      <HomeNavbar />
      <motion.main initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} className="flex-1">
        {children}
      </motion.main>
      <Footer />
      {/* on every public page: signed-in users get their normal assistant, visitors the limited guest one */}
      <Assistant guest={!role} greet />
    </div>
    </MotionConfig>
  )
}

// the heading block at the top of each inner page
export function PageHeader({ title, children }) {
  return (
    <section className="mx-auto max-w-7xl px-6 pt-16 pb-12 md:pt-24">
      <Reveal as="h1" onLoad y={40} className="max-w-3xl font-teko text-6xl font-bold leading-[0.95] tracking-tight md:text-7xl">{title}</Reveal>
      {children && <Reveal as="p" onLoad delay={0.15} className="mt-6 max-w-xl text-base leading-relaxed text-neutral-600 md:text-lg">{children}</Reveal>}
    </section>
  )
}
