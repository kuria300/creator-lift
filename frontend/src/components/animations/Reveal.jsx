import { motion } from 'motion/react'

const EASE = [0.22, 1, 0.36, 1] // fast start, long soft landing

// fades + lifts its children in. onLoad: plays when the page opens; otherwise when it scrolls into view (once)
export default function Reveal({ children, as = 'div', delay = 0, y = 28, onLoad = false, amount = 0.2, className = '', ...rest }) {
  const Tag = motion[as]
  const to = { opacity: 1, y: 0 }

  return (
    <Tag
      initial={{ opacity: 0, y }}
      {...(onLoad ? { animate: to } : { whileInView: to, viewport: { once: true, amount } })}
      transition={{ duration: 0.7, delay, ease: EASE }}
      className={className}
      {...rest}
    >
      {children}
    </Tag>
  )
}
