'use client'

import {
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  Download,
  LayoutDashboard,
  Percent,
  PlugZap,
} from 'lucide-react'
import { useState } from 'react'
import styles from './editorial-ledger.module.css'

const navItems = [
  { label: 'Resumen', icon: LayoutDashboard },
  { label: 'Período', icon: CalendarDays, active: true },
  { label: 'Dispositivos', icon: PlugZap },
  { label: 'Tarifas', icon: Percent },
  { label: 'Consorcios', icon: Building2 },
]

const rows = [
  { uf: '01', device: 'EVON-CH-001', kwh: '256,4', amount: '$ 64.100,60', status: 'Revisado' },
  { uf: '02', device: 'EVON-CH-002', kwh: '198,7', amount: '$ 49.675,50', status: 'Revisado' },
  { uf: '03', device: 'EVON-CH-003', kwh: '214,1', amount: '$ 53.529,90', status: 'Revisado' },
  {
    uf: '04',
    device: 'EVON-CH-004',
    kwh: '187,3',
    amount: '$ 46.825,30',
    status: 'En revisión',
  },
  { uf: '05', device: 'EVON-CH-005', kwh: '205,9', amount: '$ 51.475,20', status: 'Revisado' },
  { uf: '06', device: 'EVON-CH-006', kwh: '186,2', amount: '$ 46.844,30', status: 'Revisado' },
]

const periods = {
  '2026-08': { label: 'Agosto 2026', month: 'agosto' },
  '2026-07': { label: 'Julio 2026', month: 'julio' },
  '2026-06': { label: 'Junio 2026', month: 'junio' },
}

type Period = keyof typeof periods

const csv = [
  'unidad;dispositivo;consumo_kwh;importe;estado',
  ...rows.map((row) =>
    [row.uf, row.device, row.kwh, row.amount.replace('$ ', ''), row.status].join(';'),
  ),
].join('\n')

export default function EditorialLedgerPage() {
  const [building, setBuilding] = useState('Torre Humboldt')
  const [period, setPeriod] = useState<Period>('2026-08')
  const [expandedRow, setExpandedRow] = useState<string | null>('04')
  const [approved, setApproved] = useState(false)
  const selectedPeriod = periods[period]
  const [year, monthNumber] = period.split('-')
  const lastDay = new Date(Number(year), Number(monthNumber), 0).getDate()

  return (
    <div className={styles.app}>
      <aside className={styles.sidebar}>
        <div className="evk-sidebar__brand">
          <span className="evk-sidebar__brand-lockup">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/evon-mark.png" alt="" height={72} width={72} />
            <strong>evon</strong>
          </span>
        </div>

        <nav className={styles.nav} aria-label="Navegación principal">
          {navItems.map(({ label, icon: Icon, active }) => (
            <span
              key={label}
              className={`${styles.navItem} ${active ? styles.activeNavItem : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
              {label}
            </span>
          ))}
        </nav>

        <div className={styles.account}>
          <span className={styles.accountLabel}>CUENTA</span>
          <strong>Marina Gómez</strong>
          <span>12 consorcios</span>
        </div>
      </aside>

      <main className={styles.main}>
        <header className={styles.topbar}>
          <label className={styles.contextSelect}>
            <Building2 size={18} strokeWidth={1.5} aria-hidden="true" />
            <span className={styles.srOnly}>Consorcio</span>
            <select
              value={building}
              onChange={(event) => {
                setBuilding(event.target.value)
                setApproved(false)
              }}
            >
              <option>Torre Humboldt</option>
              <option>Las Heras 1842</option>
              <option>Arcos 1950</option>
            </select>
          </label>
          <span className={styles.topbarRule} aria-hidden="true" />
          <label className={styles.contextSelect}>
            <CalendarDays size={18} strokeWidth={1.5} aria-hidden="true" />
            <span className={styles.srOnly}>Período</span>
            <select
              value={period}
              onChange={(event) => {
                setPeriod(event.target.value as Period)
                setApproved(false)
              }}
            >
              {Object.entries(periods).map(([value, option]) => (
                <option key={value} value={value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <span className={styles.prototypeLabel}>PROTOTIPO · DATOS FICTICIOS</span>
        </header>

        <div className={styles.page}>
          <section className={styles.heading}>
            <div>
              <p className={styles.eyebrow}>{building} / Período activo</p>
              <h1>Revisión de {selectedPeriod.month}</h1>
            </div>

            <ol className={styles.steps} aria-label="Progreso del período">
              <li className={styles.completeStep}>
                <span>1</span> Lectura
              </li>
              <li className={styles.currentStep}>
                <span>2</span> Revisión
              </li>
              <li>
                <span>3</span> Importar
              </li>
            </ol>
          </section>

          <section className={styles.metrics} aria-label="Resumen del período">
            <div>
              <span className={styles.metricValue}>1.248,6</span>
              <span className={styles.metricUnit}>kWh</span>
              <span className={styles.metricLabel}>Consumo total</span>
            </div>
            <div>
              <span className={styles.metricValue}>31</span>
              <span className={styles.metricUnit}>días</span>
              <span className={styles.metricLabel}>Días valorizados</span>
            </div>
            <div>
              <span className={styles.metricValue}>$ 312.450,80</span>
              <span className={styles.metricLabel}>Importe total</span>
            </div>
          </section>

          <section className={styles.ledger}>
            <div className={styles.ledgerHead}>
              <div>
                <p className={styles.sectionIndex}>02 / DETALLE</p>
                <h2>Detalle por unidad funcional</h2>
              </div>
              <p>6 de 6 unidades con lectura</p>
            </div>

            <div className={styles.tableWrap}>
              <table>
                <thead>
                  <tr>
                    <th>UF</th>
                    <th>Dispositivo</th>
                    <th className={styles.numeric}>Consumo</th>
                    <th className={styles.numeric}>Importe</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const expanded = expandedRow === row.uf
                    return (
                      <tr key={row.uf} className={expanded ? styles.expandedRow : undefined}>
                        <td>
                          <button
                            className={styles.rowToggle}
                            type="button"
                            aria-expanded={expanded}
                            onClick={() => setExpandedRow(expanded ? null : row.uf)}
                          >
                            <ChevronDown size={15} aria-hidden="true" />
                            {row.uf}
                          </button>
                          {expanded && (
                            <div className={styles.breakdown}>
                              <span>
                                01/{monthNumber} — 08/{monthNumber}
                              </span>
                              <span>48,2 kWh</span>
                              <span>$ 12.053,70</span>
                            </div>
                          )}
                        </td>
                        <td className={styles.mono}>{row.device}</td>
                        <td className={`${styles.mono} ${styles.numeric}`}>{row.kwh} kWh</td>
                        <td className={`${styles.mono} ${styles.numeric}`}>{row.amount}</td>
                        <td>
                          <span
                            className={`${styles.status} ${row.status === 'En revisión' ? styles.reviewStatus : ''}`}
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <footer className={styles.actions}>
            <p>
              <span>COBERTURA</span>
              01/{monthNumber}/{year} — {lastDay}/{monthNumber}/{year}
            </p>
            <div>
              <a
                className={styles.secondaryButton}
                download={`evon-${period}.csv`}
                href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}
              >
                <Download size={18} strokeWidth={1.7} aria-hidden="true" />
                Descargar CSV
              </a>
              <button
                className={styles.primaryButton}
                type="button"
                disabled={approved}
                onClick={() => setApproved(true)}
              >
                {approved ? (
                  <Check size={18} aria-hidden="true" />
                ) : (
                  <ArrowRight size={18} aria-hidden="true" />
                )}
                {approved ? 'Período aprobado' : 'Aprobar e importar'}
              </button>
            </div>
          </footer>
        </div>
      </main>
    </div>
  )
}
