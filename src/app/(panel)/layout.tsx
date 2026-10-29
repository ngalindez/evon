import { PanelChromeProvider } from '@/components/panel/PanelChromeProvider'
import { PanelSessionProvider } from '@/components/panel/PanelSessionProvider'
import { Sidebar } from '@/components/panel/Sidebar'
import { Topbar } from '@/components/panel/Topbar'
import { requireBuildingAdmin } from '@/infra/auth/session'
import { countPeriodsPendingReview } from '@/server/billing'
import type { ReactNode } from 'react'

export const dynamic = 'force-dynamic'

export default async function PanelLayout({ children }: { children: ReactNode }) {
  await requireBuildingAdmin()
  const pendingPeriodCount = await countPeriodsPendingReview()

  return (
    <PanelSessionProvider>
      <PanelChromeProvider initialPendingPeriodCount={pendingPeriodCount}>
        <div className="evk-app">
          <a className="evk-skip-link" href="#main-content">
            Ir al contenido
          </a>
          <Sidebar />
          <div className="evk-main">
            <Topbar />
            <main id="main-content" tabIndex={-1} className="evk-scroll">
              {children}
            </main>
          </div>
        </div>
      </PanelChromeProvider>
    </PanelSessionProvider>
  )
}
