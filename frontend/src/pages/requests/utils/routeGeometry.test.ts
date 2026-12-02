import { expect, test } from 'vitest'
import { getPointAlongRoute, type GeoPoint } from './routeGeometry'

const route: GeoPoint[] = [
  { lat: -10.9132965, lng: -37.0486965 },
  { lat: -10.9186, lng: -37.0512 },
  { lat: -10.9248, lng: -37.0531 },
]

test('nas pontas, o veículo fica exatamente na origem ou no destino', () => {
  const last = route[route.length - 1]
  expect(getPointAlongRoute(route, 0)).toEqual(route[0])
  expect(getPointAlongRoute(route, -1)).toEqual(route[0])
  expect(getPointAlongRoute(route, 1)).toEqual(last)
  expect(getPointAlongRoute(route, 2)).toEqual(last)
})

test('no meio do trajeto, interpola entre os pontos', () => {
  const half = getPointAlongRoute(
    [
      { lat: 0, lng: 0 },
      { lat: 0, lng: 10 },
    ],
    0.5,
  )
  expect(half).toEqual({ lat: 0, lng: 5 })
})

test('não inventa posição se a API não enviar geometria', () => {
  expect(getPointAlongRoute([], 0.5)).toBeNull()
})
