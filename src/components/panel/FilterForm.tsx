'use client'

import { useSearchParams } from 'next/navigation'
import { type ReactNode, useEffect, useRef } from 'react'

function setValues(form: HTMLFormElement, params: URLSearchParams) {
  for (const control of form.elements) {
    if (control instanceof HTMLInputElement) {
      if (control.type === 'checkbox') control.checked = params.get(control.name) === control.value
      else control.value = params.get(control.name) ?? ''
    } else if (control instanceof HTMLSelectElement) {
      control.value = params.get(control.name) ?? ''
    }
  }
}

export function FilterForm({ action, children }: { action: string; children: ReactNode }) {
  const searchParams = useSearchParams()
  const formRef = useRef<HTMLFormElement>(null)
  const query = searchParams.toString()

  useEffect(() => {
    if (formRef.current) setValues(formRef.current, new URLSearchParams(query))
  }, [query])

  function apply(form: HTMLFormElement) {
    const params = new URLSearchParams()
    for (const [name, value] of new FormData(form)) {
      if (typeof value === 'string' && value) params.append(name, value)
    }
    const nextQuery = params.toString()
    window.history.replaceState(null, '', nextQuery ? `${action}?${nextQuery}` : action)
  }

  return (
    <form
      ref={formRef}
      action={action}
      className="evk-filters"
      onSubmit={(event) => {
        event.preventDefault()
        apply(event.currentTarget)
      }}
      onChange={(event) => apply(event.currentTarget)}
    >
      {children}
      <button
        type="button"
        className="evk-text-link"
        onClick={() => {
          const form = formRef.current
          if (!form) return
          setValues(form, new URLSearchParams())
          apply(form)
        }}
      >
        Limpiar
      </button>
    </form>
  )
}
