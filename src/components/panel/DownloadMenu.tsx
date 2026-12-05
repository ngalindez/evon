'use client'

import { ChevronDown, Download } from 'lucide-react'
import { useEffect, useRef } from 'react'

export function DownloadMenu({ periodId }: { periodId: string }) {
  const ref = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    function close(event: Event) {
      const menu = ref.current
      if (!menu?.open) return
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !menu.contains(event.target as Node)
      )
        menu.open = false
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [])

  return (
    <details ref={ref} className="evk-download">
      <summary className="evon-btn evon-btn--primary evon-btn--md">
        <Download size={17} />
        Descargar
        <ChevronDown size={15} aria-hidden="true" className="evk-download__chevron" />
      </summary>
      <div className="evk-download__menu">
        {(['csv', 'pdf'] as const).map((format) => (
          <a
            key={format}
            href={`/api/periods/${periodId}/${format}`}
            download
            onClick={() => {
              if (ref.current) ref.current.open = false
            }}
          >
            {format.toUpperCase()}
          </a>
        ))}
      </div>
    </details>
  )
}
