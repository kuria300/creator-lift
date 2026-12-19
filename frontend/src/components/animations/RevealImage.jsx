import { motion } from 'motion/react'

const EASE = [0.22, 1, 0.36, 1]

// image wipes up into its frame while settling from a slight zoom.
// onLoad: plays when the page opens; otherwise when it scrolls into view (once)
// round: corner radius, kept inside the clip so rounded frames stay rounded while it animates
export default function RevealImage({ src, alt = '', className = '', imgClassName = '', onLoad = false, delay = 0, round = '0px', children }) {
  const shown = { clipPath: `inset(0% 0% 0% 0% round ${round})` }
  const trigger = onLoad ? { animate: shown } : { whileInView: shown, viewport: { once: true, amount: 0.3 } }

  return (
    <motion.div
      initial={{ clipPath: `inset(100% 0% 0% 0% round ${round})` }}
      {...trigger}
      transition={{ duration: 1.1, delay, ease: EASE }}
      className={`relative overflow-hidden ${className}`}
    >
      <motion.img
        src={src}
        alt={alt}
        initial={{ scale: 1.2 }}
        {...(onLoad ? { animate: { scale: 1 } } : { whileInView: { scale: 1 }, viewport: { once: true, amount: 0.3 } })}
        transition={{ duration: 1.6, delay, ease: EASE }}
        className={`h-full w-full object-cover ${imgClassName}`}
      />
      {children}
    </motion.div>
  )
}
