import { SHORTCUTS } from '../hooks/useShortcuts'
import { Dialog } from './Dialog'

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Atalhos de teclado" onClose={onClose}>
      <dl className="divide-line divide-y text-sm">
        {SHORTCUTS.map(({ keys, label }) => (
          <div key={label} className="flex items-center justify-between py-2.5">
            <dt>{label}</dt>
            <dd className="flex gap-1">
              {keys.map((key) => (
                <kbd key={key} className="border-line bg-bg min-w-7 rounded border px-1.5 py-0.5 text-center font-mono text-xs">
                  {key}
                </kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </Dialog>
  )
}
