import { useCallback, useEffect, useState } from 'react'

/*
  Drives a horizontally scrolling row from outside buttons (see ScrollArrows).
  Attach `ref` to the overflow-x element; atStart / atEnd follow scrolling and resizing.
  A callback ref (stored in state) is used because the row is often rendered only after data loads.
*/
export default function useHorizontalScroll() {
  const [row, setRow] = useState(null)
  const [edges, setEdges] = useState({ atStart: true, atEnd: true })

  useEffect(() => {
    if (!row) return
    const update = () => {
      // 1px slack: scrollLeft can be fractional on zoomed / high-DPI screens
      setEdges({
        atStart: row.scrollLeft <= 1,
        atEnd: row.scrollLeft + row.clientWidth >= row.scrollWidth - 1,
      })
    }
    update()
    row.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(row)
    return () => {
      row.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [row])

  // direction: -1 = left, 1 = right; moves by most of one visible width so a card stays in view
  const scroll = useCallback((direction) => {
    row?.scrollBy({ left: direction * row.clientWidth * 0.9, behavior: 'smooth' })
  }, [row])

  return { ref: setRow, ...edges, scroll }
}
