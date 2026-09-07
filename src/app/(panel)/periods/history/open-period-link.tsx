'use client'

import { Button } from '@/components/ds/Button'
import { setActivePeriodAction } from '@/server/active/actions'
import { ArrowRight } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

type Props = {
  year: number
  month: number
  periodId: string
}

export function OpenPeriodLink({ year, month, periodId }: Props) {
  const [pending, start] = useTransition()
  const router = useRouter()
  const handle = () =>
    start(async () => {
      await setActivePeriodAction(`${year}-${String(month).padStart(2, '0')}`)
      router.push(`/periods?periodId=${encodeURIComponent(periodId)}`)
    })
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      iconRight={<ArrowRight size={14} strokeWidth={1.9} />}
      onClick={handle}
      disabled={pending}
    >
      Ver
    </Button>
  )
}
