'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export function Topbar() {
  const pathname = usePathname()
  const section = pathname.startsWith('/periods')
    ? 'Liquidaciones'
    : pathname.startsWith('/buildings')
      ? 'Consorcios'
      : pathname.startsWith('/devices')
        ? 'Lecturas'
        : pathname.startsWith('/tariffs')
          ? 'Tarifas'
          : pathname.startsWith('/settings')
            ? 'Cuenta'
            : 'Inicio'
  return (
    <header className="evk-topbar">
      <nav aria-label="Ubicación" className="evk-breadcrumb">
        <Link href="/dashboard">Administración</Link>
        <span aria-hidden="true">/</span>
        <span>{section}</span>
      </nav>
      <span className="evk-sync">Consumos de carga eléctrica · ARS</span>
    </header>
  )
}
