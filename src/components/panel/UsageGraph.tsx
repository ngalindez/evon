'use client'

import { useEffect, useId, useRef, useState } from 'react'
import styles from './UsageGraph.module.css'
import { chartTicks, formatChartNumber } from './usage-chart'

type Granularity = 'day' | 'week' | 'month'
type Bucket = { key: string; label: string; kwh: number }
type Props = { series: Record<Granularity, Bucket[]> }

const TABS: Array<{ g: Granularity; label: string }> = [
  { g: 'day', label: 'Diario' },
  { g: 'week', label: 'Semanal' },
  { g: 'month', label: 'Mensual' },
]

function bucketDate(key: string, granularity: Granularity) {
  const date = key.split('-').reverse().join('/')
  return granularity === 'week' ? `Semana del ${date}` : date
}

export function UsageGraph({ series }: Props) {
  const [granularity, setGranularity] = useState<Granularity>('day')
  const [active, setActive] = useState<number | null>(null)
  const [width, setWidth] = useState(0)
  const container = useRef<HTMLDivElement>(null)
  const tooltipId = useId()
  const buckets = series[granularity]
  const max = Math.max(1, ...buckets.map((bucket) => bucket.kwh))
  const ticks = chartTicks(buckets.length, width)
  const selected = active == null ? null : buckets[active]

  useEffect(() => {
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActive(null)
    }
    document.addEventListener('keydown', dismiss)
    return () => document.removeEventListener('keydown', dismiss)
  }, [])

  useEffect(() => {
    if (!container.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(container.current)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={container}>
      <fieldset className={styles.toolbar} aria-label="Agrupar consumo">
        {TABS.map(({ g, label }) => (
          <button
            key={g}
            type="button"
            aria-pressed={granularity === g}
            className={`evon-btn evon-btn--sm ${granularity === g ? 'evon-btn--primary' : 'evon-btn--ghost'}`}
            onClick={() => {
              setGranularity(g)
              setActive(null)
            }}
          >
            {label}
          </button>
        ))}
        <span className={styles.legend}>
          <span /> Consumo · kWh
        </span>
      </fieldset>
      {buckets.length === 0 ? (
        <div className="evk-empty">
          <p>Sin datos suficientes para el gráfico.</p>
          <span>Hacen falta al menos dos lecturas. Se va llenando con cada lectura diaria.</span>
        </div>
      ) : (
        <div className={styles.chart}>
          <div className={styles.axis} aria-hidden="true">
            {[1, 0.75, 0.5, 0.25, 0].map((fraction) => (
              <span key={fraction}>{formatChartNumber(max * fraction)}</span>
            ))}
          </div>
          <div className={styles.plot}>
            <div className={styles.grid} aria-hidden="true">
              {[0, 1, 2, 3, 4].map((line) => (
                <span key={line} />
              ))}
            </div>
            <div className={styles.bars}>
              {buckets.map((bucket, index) => (
                <button
                  key={bucket.key}
                  type="button"
                  className={styles.barTarget}
                  aria-label={`${bucketDate(bucket.key, granularity)}: ${formatChartNumber(bucket.kwh)} kWh`}
                  aria-describedby={active === index ? tooltipId : undefined}
                  data-active={active === index}
                  onMouseEnter={() => setActive(index)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(index)}
                >
                  <span className={styles.bar} style={{ height: `${(bucket.kwh / max) * 100}%` }} />
                </button>
              ))}
            </div>
            <div className={styles.dates} aria-hidden="true">
              {ticks.map((index) => (
                <span
                  key={buckets[index].key}
                  style={{ left: `${((index + 0.5) / buckets.length) * 100}%` }}
                >
                  {buckets[index].label}
                </span>
              ))}
            </div>
            {selected && active != null && (
              <div
                id={tooltipId}
                role="tooltip"
                className={styles.tooltip}
                style={{
                  left: `clamp(0px, ${((active + 0.5) / buckets.length) * 100}% - 100px, 100% - 200px)`,
                }}
              >
                <strong>{bucketDate(selected.key, granularity)}</strong>
                <div>
                  <span>Consumo</span>
                  <b>{formatChartNumber(selected.kwh)} kWh</b>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
