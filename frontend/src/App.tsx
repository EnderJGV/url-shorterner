import { useState } from 'react'
import type { Link } from './api/links'
import { Header } from './components/Header'
import { LinkForm } from './components/LinkForm'
import { LinkList } from './components/LinkList'
import { LinkResult } from './components/LinkResult'
import { useSavedLinks } from './hooks/useSavedLinks'

export function App() {
  const { links, save, remove } = useSavedLinks()
  const [created, setCreated] = useState<Link | null>(null)

  const onCreated = (link: Link) => {
    save(link)
    setCreated(link)
  }

  return (
    <div className="mx-auto max-w-4xl px-4 pb-20 sm:px-6">
      <Header />
      <main>
        <div className="pt-12 pb-8 sm:pt-20 sm:pb-10">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Links curtos, do seu jeito.
          </h1>
          <p className="text-muted mt-4 max-w-2xl text-lg text-pretty">
            Escolha o final do link, defina quando ele expira e acompanhe os cliques.
          </p>
        </div>
        <LinkForm onCreated={onCreated} />
        {created && <LinkResult link={created} />}
        <LinkList links={links} onRemove={remove} />
      </main>
    </div>
  )
}
