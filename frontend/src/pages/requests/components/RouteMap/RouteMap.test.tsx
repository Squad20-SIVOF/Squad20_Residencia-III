import { act, render, screen } from '@testing-library/react'
import L from 'leaflet'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { getPointAlongRoute, type GeoPoint } from '../../utils/routeGeometry'
import { RouteMap } from './RouteMap'

// O Leaflet é trocado pelo dublê de src/test/fixtures/leaflet.ts (ver setup.ts).
const SAMPLE_ROUTE: GeoPoint[] = [
  { lat: -10.9132965, lng: -37.0486965 },
  { lat: -10.9186, lng: -37.0512 },
  { lat: -10.9248, lng: -37.0531 },
]
const ROUTE_LAT_LNGS = SAMPLE_ROUTE.map(({ lat, lng }) => [lat, lng])
const ORIGIN = ROUTE_LAT_LNGS[0]
const DESTINATION = ROUTE_LAT_LNGS[ROUTE_LAT_LNGS.length - 1]

function lastMap() {
  const { results } = vi.mocked(L.map).mock
  const result = results[results.length - 1]
  if (!result) throw new Error('o mapa não foi criado')
  return result.value as unknown as {
    fitBounds: ReturnType<typeof vi.fn>
    setView: ReturnType<typeof vi.fn>
    invalidateSize: ReturnType<typeof vi.fn>
    remove: ReturnType<typeof vi.fn>
  }
}

function markerPositions() {
  return vi.mocked(L.marker).mock.calls.map(([latLng]) => latLng)
}

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

test('cria o mapa com texto alternativo, tiles OSM e geometria recebida', () => {
  render(<RouteMap label="Mapa da rota selecionada" points={SAMPLE_ROUTE} />)

  const region = screen.getByRole('region', {
    name: 'Mapa da rota selecionada',
  })
  expect(L.map).toHaveBeenCalledTimes(1)
  expect(vi.mocked(L.map).mock.calls[0]?.[0]).toBe(region)
  expect(vi.mocked(L.map).mock.calls[0]?.[1]).toMatchObject({
    scrollWheelZoom: false,
    zoomControl: false,
  })

  const [url, tileOptions] = vi.mocked(L.tileLayer).mock.calls[0] ?? []
  expect(url).toContain('tile.openstreetmap.org')
  expect(tileOptions).toMatchObject({
    attribution: expect.stringContaining('OpenStreetMap') as unknown,
  })
  expect(L.control.zoom).toHaveBeenCalledWith(
    expect.objectContaining({ position: 'bottomright' }),
  )

  expect(L.polyline).toHaveBeenCalledWith(ROUTE_LAT_LNGS, expect.any(Object))
  expect(lastMap().fitBounds).toHaveBeenCalledTimes(1)
})

test('usa os pontos específicos da rota selecionada e atualiza o mapa ao trocar a rota', () => {
  const points = [
    { lat: -10.9, lng: -37.1 },
    { lat: -10.8, lng: -37.2 },
  ]
  const { rerender } = render(<RouteMap label="Rota selecionada" points={points} />)
  expect(L.polyline).toHaveBeenLastCalledWith(
    [
      [-10.9, -37.1],
      [-10.8, -37.2],
    ],
    expect.any(Object),
  )
  const previousMap = lastMap()
  rerender(
    <RouteMap
      label="Outra rota"
      points={[
        { lat: -10.7, lng: -37.3 },
        { lat: -10.6, lng: -37.4 },
      ]}
    />,
  )
  expect(previousMap.remove).toHaveBeenCalledOnce()
  expect(L.polyline).toHaveBeenLastCalledWith(
    [
      [-10.7, -37.3],
      [-10.6, -37.4],
    ],
    expect.any(Object),
  )
})

test('mostra marcadores de origem e destino', () => {
  render(<RouteMap label="Mapa da rota" points={SAMPLE_ROUTE} />)

  expect(markerPositions()).toEqual([ORIGIN, DESTINATION])
})

test('mostra o carregamento do mapa até o Leaflet terminar de buscar os blocos', () => {
  render(<RouteMap label="Mapa da rota" />)
  const tileLayer = vi.mocked(L.tileLayer).mock.results[0]?.value
  const events = vi.mocked(tileLayer!.on).mock.calls[0]?.[0] as {
    loading: () => void
    load: () => void
  }

  act(events.loading)
  expect(screen.getByRole('status')).toHaveTextContent('Carregando mapa…')
  expect(screen.getByRole('region', { name: 'Mapa da rota' })).toBeInTheDocument()

  act(events.load)
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test('com progresso, posiciona o marcador na geometria recebida', () => {
  const { rerender } = render(
    <RouteMap label="Mapa do veículo" points={SAMPLE_ROUTE} progress={0.5} />,
  )

  expect(markerPositions()).toEqual([ORIGIN, DESTINATION, ORIGIN])
  const vehicle = vi.mocked(L.marker).mock.results[2]?.value as unknown as {
    setLatLng: ReturnType<typeof vi.fn>
  }
  const half = getPointAlongRoute(SAMPLE_ROUTE, 0.5)
  if (!half) throw new Error('a rota de teste deveria retornar uma posição')
  expect(vehicle.setLatLng).toHaveBeenLastCalledWith([half.lat, half.lng])

  rerender(<RouteMap label="Mapa do veículo" points={SAMPLE_ROUTE} progress={1} />)
  expect(vehicle.setLatLng).toHaveBeenLastCalledWith(DESTINATION)
  // Andar com o veículo não recria o mapa.
  expect(L.map).toHaveBeenCalledTimes(1)
})

test('mostra GPS sem trajeto planejado e atualiza o marcador preservando o enquadramento', () => {
  const first = { lat: -10.91, lng: -37.05 }
  const next = { lat: -10.92, lng: -37.06 }
  const { rerender } = render(<RouteMap label="Mapa GPS" livePosition={first} />)

  expect(markerPositions()).toEqual([[first.lat, first.lng]])
  expect(L.polyline).not.toHaveBeenCalled()
  const map = lastMap()
  expect(map.setView).toHaveBeenCalledWith([first.lat, first.lng], 13)
  const vehicle = vi.mocked(L.marker).mock.results[0]?.value as unknown as {
    setLatLng: ReturnType<typeof vi.fn>
  }
  rerender(<RouteMap label="Mapa GPS" livePosition={next} />)

  expect(vehicle.setLatLng).toHaveBeenLastCalledWith([next.lat, next.lng])
  expect(map.setView).toHaveBeenCalledTimes(1)
  expect(L.map).toHaveBeenCalledTimes(1)
})

test('a variante minimal desenha a geometria em contorno', () => {
  render(<RouteMap label="Mapa da solicitação" points={SAMPLE_ROUTE} variant="minimal" />)

  expect(L.polyline).toHaveBeenCalledTimes(2)
  expect(markerPositions()).toEqual([ORIGIN, DESTINATION])
})

test('mantém os selos passados como children', () => {
  render(
    <RouteMap label="Mapa" progress={0.2}>
      <span>Motorista a caminho</span>
    </RouteMap>,
  )

  expect(screen.getByText('Motorista a caminho')).toBeInTheDocument()
})

test('reajusta o tamanho do mapa quando o container muda', () => {
  let notifyResize = () => {}
  const disconnect = vi.fn<() => void>()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        notifyResize = callback
      }
      observe = vi.fn<(element: Element) => void>()
      disconnect = disconnect
    },
  )

  const { unmount } = render(<RouteMap label="Mapa" />)
  notifyResize()
  expect(lastMap().invalidateSize).toHaveBeenCalledTimes(1)

  unmount()
  expect(disconnect).toHaveBeenCalledTimes(1)
})

test('destrói o mapa ao sair da tela', () => {
  const { unmount } = render(<RouteMap label="Mapa" />)
  const map = lastMap()
  expect(map.remove).not.toHaveBeenCalled()

  unmount()
  expect(map.remove).toHaveBeenCalledTimes(1)
})
