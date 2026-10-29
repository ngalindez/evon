'use client'

import { SessionProvider } from 'next-auth/react'
import { type ReactNode, useEffect, useState } from 'react'

export function PanelSessionProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const updateVisibility = () => setVisible(document.visibilityState === 'visible')
    updateVisibility()
    document.addEventListener('visibilitychange', updateVisibility)
    return () => document.removeEventListener('visibilitychange', updateVisibility)
  }, [])

  return (
    <SessionProvider refetchInterval={visible ? 60 * 60 : 0} refetchWhenOffline={false}>
      {children}
    </SessionProvider>
  )
}
