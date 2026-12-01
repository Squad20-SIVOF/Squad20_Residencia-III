import { api } from '@/service/api'
import type { GeoPoint } from '../utils/routeGeometry'

export async function searchAddresses(query: string): Promise<string[]> {
  const response = await api<{ message: string[] }>('/viagens/rotas/enderecos', {
    method: 'POST',
    body: JSON.stringify({ query }),
  })
  return response.message
}

interface RoutePlanResponse {
  id: string
  expiresAt: string
  origin: { address: string; latitude: number; longitude: number }
  destination: { address: string; latitude: number; longitude: number }
  geometry: { type: 'LineString'; coordinates: [number, number][] }
  distanceMeters: number
  durationSeconds: number
  provider: string
}

export interface RoutePlan {
  id: string
  expiresAt: string
  origin: { address: string; point: GeoPoint }
  destination: { address: string; point: GeoPoint }
  points: GeoPoint[]
  distanceMeters: number
  durationSeconds: number
  provider: string
}

export async function planRoute(origin: string, destination: string): Promise<RoutePlan> {
  const response = await api<{ message: RoutePlanResponse }>('/viagens/rotas/planejar', {
    method: 'POST',
    body: JSON.stringify({ origem: origin, destino: destination }),
  })
  const route = response.message
  return {
    id: route.id,
    expiresAt: route.expiresAt,
    origin: {
      address: route.origin.address,
      point: { lat: route.origin.latitude, lng: route.origin.longitude },
    },
    destination: {
      address: route.destination.address,
      point: { lat: route.destination.latitude, lng: route.destination.longitude },
    },
    points: route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
    distanceMeters: route.distanceMeters,
    durationSeconds: route.durationSeconds,
    provider: route.provider,
  }
}
