import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { FAQS } from './content'

export default function FaqList({ items = FAQS }) {
  const [open, setOpen] = useState(0)

  return (
    <div className="divide-y divide-black/10 border-y border-black/10">
      {items.map((item, i) => {
        const isOpen = open === i
        return (
          <div key={item.q}>
            <button
              type="button"
              onClick={() => setOpen(isOpen ? -1 : i)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-6 py-5 text-left font-semibold focus-visible:outline-2 focus-visible:outline-sky-500"
            >
              {item.q}
              <ChevronDown className={`h-5 w-5 shrink-0 text-neutral-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            <div className={`grid transition-[grid-template-rows] duration-200 ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
              <p className="overflow-hidden max-w-2xl text-sm leading-relaxed text-neutral-600">
                <span className="block pb-5">{item.a}</span>
              </p>
            </div>
          </div>
        )
      })}
    </div>
  )
}
