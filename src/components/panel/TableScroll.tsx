import type { ReactNode } from 'react'

export function TableScroll({ children, label }: { children: ReactNode; label: string }) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: Overflowing tables need keyboard scrolling.
    <section className="evk-tablewrap" aria-label={label} tabIndex={0}>
      {children}
    </section>
  )
}
