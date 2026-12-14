import { numericToAlpha2 } from 'i18n-iso-countries'
import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { feature } from 'topojson-client'
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson'
import type { Topology } from 'topojson-specification'
import { formatNumber } from '../format'

const WIDTH = 720
const HEIGHT = 300
const TOP_LAT = 84
const BOTTOM_LAT = -58 // sem a Antártida
const names = new Intl.DisplayNames(['pt-BR'], { type: 'region' })

type Country = { code: string | null; path: string }

function project([lon, lat]: Position): [number, number] {
  return [((lon! + 180) / 360) * WIDTH, ((TOP_LAT - lat!) / (TOP_LAT - BOTTOM_LAT)) * HEIGHT]
}

/** Equiretangular simples. Um salto de mais de 180° de longitude (Rússia, Fiji) começa outro trecho. */
function toPath(geometry: Geometry): string {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : []
  let path = ''
  for (const polygon of polygons) {
    for (const ring of polygon) {
      ring.forEach((point, index) => {
        const [x, y] = project(point)
        const jump = index > 0 && Math.abs(point[0]! - ring[index - 1]![0]!) > 180
        path += `${index === 0 || jump ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
      })
      path += 'Z'
    }
  }
  return path
}

let cache: Promise<Country[]> | null = null
function loadCountries(): Promise<Country[]> {
  // O mapa (cerca de 100 KB) só é baixado quando aparece
  cache ??= import('world-atlas/countries-110m.json').then(({ default: topology }) => {
    const shapes = feature(topology as unknown as Topology, (topology as unknown as Topology).objects.countries!) as FeatureCollection
    return shapes.features
      .filter((shape: Feature) => shape.geometry)
      .map((shape: Feature) => ({ code: numericToAlpha2(String(shape.id)) ?? null, path: toPath(shape.geometry) }))
  })
  return cache
}

const STEPS = 5

/** Acessos por país, em tons de uma única cor: mais escuro (ou mais claro, no tema escuro) é mais acesso. */
export function WorldMap({ countries }: { countries: { country: string | null; clicks: number }[] }) {
  const [shapes, setShapes] = useState<Country[] | null>(null)
  const [hover, setHover] = useState<{ code: string; x: number; y: number } | null>(null)
  useEffect(() => {
    let alive = true
    void loadCountries().then((loaded) => alive && setShapes(loaded))
    return () => {
      alive = false
    }
  }, [])

  const clicks = useMemo(() => new Map(countries.filter((row) => row.country).map((row) => [row.country!, row.clicks])), [countries])
  const max = Math.max(1, ...clicks.values())
  const step = (value: number) => Math.max(1, Math.ceil((value / max) * STEPS))

  if (!shapes) return <div className="bg-bg aspect-[12/5] animate-pulse rounded-lg" aria-hidden />

  const move = (event: MouseEvent<SVGPathElement>, code: string | null) => {
    if (!code) return setHover(null)
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect()
    setHover({ code, x: event.clientX - box.left, y: event.clientY - box.top })
  }

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full" role="img" aria-label="Mapa de acessos por país. Os números estão na lista abaixo.">
        {shapes.map((shape, index) => {
          const value = shape.code ? clicks.get(shape.code) : undefined
          return (
            <path
              key={`${shape.code}-${index}`}
              d={shape.path}
              fill={value ? `var(--map-${step(value)})` : 'var(--map-empty)'}
              className="stroke-surface"
              strokeWidth={0.5}
              onMouseMove={(event) => move(event, shape.code)}
              onMouseLeave={() => setHover(null)}
            />
          )
        })}
      </svg>
      {hover && (
        <div
          role="tooltip"
          className="card pointer-events-none absolute z-10 px-3 py-1.5 text-sm shadow-lg"
          style={{ left: hover.x + 12, top: hover.y + 12 }}
        >
          <span className="font-medium">{names.of(hover.code) ?? hover.code}</span>{' '}
          <span className="text-muted tabular-nums">{formatNumber(clicks.get(hover.code) ?? 0)}</span>
        </div>
      )}
      <div className="text-muted mt-2 flex items-center justify-end gap-2 text-xs" aria-hidden>
        Menos
        {Array.from({ length: STEPS }, (_, index) => (
          <span key={index} className="h-2.5 w-5 rounded-sm" style={{ background: `var(--map-${index + 1})` }} />
        ))}
        Mais
      </div>
    </div>
  )
}
