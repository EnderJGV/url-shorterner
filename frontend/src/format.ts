const number = new Intl.NumberFormat('pt-BR')
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' })

const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })

export const formatPercent = (value: number) => percent.format(value)
export const formatClicks = (clicks: number) => `${formatNumber(clicks)} ${clicks === 1 ? 'acesso' : 'acessos'}`
export const formatNumber = (value: number) => number.format(value)
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))

const shortDateTime = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

/** Curta, para caber nos cartões: "11/12, 12:31". */
export const formatShortDateTime = (iso: string) => shortDateTime.format(new Date(iso))
export const formatDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')
