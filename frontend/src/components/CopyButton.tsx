import { Check, Copy, X } from 'lucide-react'
import { useEffect, useState } from 'react'

interface Props {
  text: string
  iconOnly?: boolean
}

export function CopyButton({ text, iconOnly = false }: Props) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    if (state === 'idle') return
    const timer = setTimeout(() => setState('idle'), 2000)
    return () => clearTimeout(timer)
  }, [state])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('failed')
    }
  }

  const label = { idle: 'Copiar', copied: 'Copiado', failed: 'Não copiou' }[state]
  const Icon = { idle: Copy, copied: Check, failed: X }[state]

  return (
    <button
      type="button"
      onClick={copy}
      className={iconOnly ? 'btn-icon' : 'btn-primary h-10 min-w-30 text-sm max-sm:basis-full'}
      title={iconOnly ? label : undefined}
      aria-label={iconOnly ? `${label} ${text}` : undefined}
    >
      <Icon size={16} aria-hidden />
      {!iconOnly && <span>{label}</span>}
    </button>
  )
}
