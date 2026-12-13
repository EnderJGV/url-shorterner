import { Megaphone } from 'lucide-react'
import { useState } from 'react'
import { campaignUrl, displayUrl } from '../config'
import { CopyButton } from './CopyButton'
import { Dialog } from './Dialog'
import { Field } from './Field'

const SUGGESTIONS = ['instagram', 'whatsapp', 'facebook', 'email', 'tiktok', 'youtube', 'linkedin']

/** Monta variações do link curto com UTM, para saber de onde veio cada acesso. */
export function CampaignButton({ code, domain }: { code: string; domain?: string | null }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-quiet max-sm:flex-1">
        <Megaphone size={16} aria-hidden />
        Campanha
      </button>
      {open && <CampaignDialog code={code} domain={domain} onClose={() => setOpen(false)} />}
    </>
  )
}

function CampaignDialog({ code, domain, onClose }: { code: string; domain?: string | null; onClose: () => void }) {
  const [values, setValues] = useState({ source: '', medium: '', campaign: '' })
  const ready = values.source.trim() !== ''
  const url = campaignUrl(code, values, domain)

  const field = (name: keyof typeof values) => ({
    id: `utm-${name}`,
    'aria-describedby': `utm-${name}-note`,
    value: values[name],
    onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
    maxLength: 100,
    autoComplete: 'off',
    autoCapitalize: 'none',
    className: 'field',
  })

  return (
    <Dialog title="Link de campanha" onClose={onClose}>
      <p className="text-muted mb-5 text-sm">
        Use um link diferente em cada lugar onde divulgar. Todos levam ao mesmo destino, e o painel mostra qual trouxe
        mais acessos.
      </p>
      <div className="space-y-5">
        <Field id="utm-source" label="Origem" hint="Onde o link vai ficar.">
          <input {...field('source')} list="utm-sources" placeholder="instagram" />
        </Field>
        <datalist id="utm-sources">
          {SUGGESTIONS.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <Field id="utm-medium" label="Meio (opcional)" hint="O formato: story, bio, anúncio.">
          <input {...field('medium')} />
        </Field>
        <Field id="utm-campaign" label="Campanha (opcional)" hint="O mesmo nome em todos os lugares.">
          <input {...field('campaign')} placeholder="natal-2026" />
        </Field>
      </div>
      {ready && (
        <div className="bg-accent-soft mt-6 rounded-md p-4">
          <p className="mb-3 font-mono text-sm break-all">{displayUrl(url)}</p>
          <CopyButton key={url} text={url} />
        </div>
      )}
    </Dialog>
  )
}
