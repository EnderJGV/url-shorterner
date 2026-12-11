import { CircleCheck } from 'lucide-react'
import { useSyncExternalStore } from 'react'

let current: { id: number; message: string } | null = null
let lastId = 0
let timer: ReturnType<typeof setTimeout>
const listeners = new Set<() => void>()

function set(next: typeof current) {
  current = next
  listeners.forEach((notify) => notify())
}

/** Confirma uma ação que deu certo. Erros aparecem junto de onde aconteceram. */
export function toast(message: string) {
  clearTimeout(timer)
  set({ id: ++lastId, message })
  timer = setTimeout(() => set(null), 4000)
}

const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

export function Toaster() {
  const item = useSyncExternalStore(subscribe, () => current)
  return (
    <div
      role="status"
      aria-label="Avisos"
      className="pointer-events-none fixed inset-x-4 bottom-6 z-10 flex justify-center"
    >
      {item && (
        <p
          key={item.id}
          className="bg-ink text-bg animate-rise flex items-center gap-2.5 rounded-lg px-4 py-3 text-sm font-medium shadow-lg"
        >
          <CircleCheck size={18} aria-hidden />
          {item.message}
        </p>
      )}
    </div>
  )
}
