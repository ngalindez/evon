'use client'

import {
  Building2,
  CalendarCheck2,
  LayoutDashboard,
  Percent,
  PlugZap,
  Settings,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { usePanelChrome } from './PanelChromeProvider'

const ITEMS = [
  { href: '/dashboard', label: 'Inicio', icon: LayoutDashboard },
  { href: '/periods', label: 'Liquidaciones', icon: CalendarCheck2 },
  { href: '/buildings', label: 'Consorcios', icon: Building2 },
  { href: '/devices', label: 'Lecturas', icon: PlugZap },
  { href: '/tariffs', label: 'Tarifas', icon: Percent },
  { href: '/settings', label: 'Cuenta', icon: Settings },
]

export function Sidebar() {
  const pathname = usePathname()
  const { pendingPeriodCount } = usePanelChrome()
  return (
    <aside className="evk-sidebar">
      <Link href="/dashboard" className="evk-sidebar__brand" aria-label="Evon · Inicio">
        <span className="evk-sidebar__brand-lockup">
          <img src="/assets/evon-mark.png" alt="" height={72} width={72} />
          <strong>evon</strong>
        </span>
      </Link>
      <nav className="evk-nav" aria-label="Navegación principal">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`)
          return (
            <Link
              key={href}
              href={href}
              prefetch={true}
              aria-current={active ? 'page' : undefined}
              className={`evk-nav__item${active ? ' is-active' : ''}`}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{label}</span>
              {href === '/periods' && pendingPeriodCount > 0 && (
                <span className="evk-nav__badge" aria-label={`${pendingPeriodCount} para revisar`}>
                  {pendingPeriodCount}
                </span>
              )}
            </Link>
          )
        })}
      </nav>
      <div className="evk-sidebar__foot">
        <p className="evk-sidebar__note">
          La carga eléctrica,
          <br />
          lista para tus expensas.
        </p>
      </div>
    </aside>
  )
}
