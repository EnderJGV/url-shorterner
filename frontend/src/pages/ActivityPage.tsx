import { ActivityList } from '../components/ActivityList'

export function ActivityPage() {
  return (
    <div className="max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Atividade</h1>
        <p className="text-muted mt-1 text-sm">Quem criou, editou, pausou ou excluiu links e quem entrou no espaço.</p>
      </div>
      <section className="card px-5 py-2 sm:px-6">
        <ActivityList />
      </section>
    </div>
  )
}
