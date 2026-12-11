import { useEffect } from 'react'
import { Sidebar } from './components/Sidebar'
import { useHashRoute } from './hooks/useHashRoute'
import { DashboardPage } from './pages/DashboardPage'
import { LinkPage } from './pages/LinkPage'
import { LinksPage } from './pages/LinksPage'

export function App() {
  const route = useHashRoute()
  const code = route.page === 'link' ? route.code : null

  // Trocar o hash não muda a rolagem: a nova tela abriria no meio
  useEffect(() => {
    // Com chaves: navegadores novos devolvem uma Promise, que o React recusa
    window.scrollTo(0, 0)
  }, [route.page, code])

  return (
    <div className="md:flex">
      <Sidebar page={route.page} />
      <main className="min-w-0 flex-1 px-4 pt-6 pb-16 sm:px-8 sm:pt-8">
        <div className="mx-auto max-w-5xl">
          {route.page === 'dashboard' && <DashboardPage />}
          {route.page === 'links' && <LinksPage />}
          {code && <LinkPage key={code} code={code} />}
        </div>
      </main>
    </div>
  )
}
