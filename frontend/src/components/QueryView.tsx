import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'

interface Props<T> {
  query: UseQueryResult<T>
  skeleton?: ReactNode
  children: (data: T) => ReactNode
}

const block = 'bg-line animate-pulse rounded-xl'

export function StatsSkeleton() {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((tile) => (
          <div key={tile} className={`${block} h-28`} />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        <div className={`${block} h-80 lg:col-span-2`} />
        <div className={`${block} h-80`} />
        <div className={`${block} h-64`} />
        <div className={`${block} h-64`} />
        <div className={`${block} h-64`} />
      </div>
    </>
  )
}

const listSkeleton = [1, 2, 3].map((row) => <div key={row} className={`${block} h-20`} />)

/** Carregando, erro ou conteúdo. Ao trocar o período, mantém os dados anteriores até os novos chegarem. */
export function QueryView<T>({ query, skeleton = listSkeleton, children }: Props<T>) {
  if (query.data !== undefined) {
    return (
      <div
        className={`space-y-5 transition-opacity ${query.isPlaceholderData ? 'opacity-60' : ''}`}
        aria-busy={query.isPlaceholderData}
      >
        {children(query.data)}
      </div>
    )
  }
  if (query.isError) {
    return (
      <div role="alert" className="card px-4 py-14 text-center text-sm">
        <p>{query.error.message}</p>
        <button type="button" onClick={() => query.refetch()} className="btn-quiet mt-4">
          Tentar de novo
        </button>
      </div>
    )
  }
  return (
    <div role="status" className="space-y-5">
      <span className="sr-only">Carregando…</span>
      {skeleton}
    </div>
  )
}
