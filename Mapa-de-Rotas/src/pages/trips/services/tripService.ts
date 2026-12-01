import type { Coordinates, Trip, TripTone } from '../types'

interface TrackedTripResponse {
  id: string
  status: string
  placa: string
  modelo: string
  motorista_nome: string | null
  origem: string | null
  destino: string | null
  solicitante_nome: string | null
  setor_nome: string | null
  categoria: string | null
  geometria: { type: 'LineString'; coordinates: [number, number][] } | null
  distancia_m: number | null
  duracao_s: number | null
}

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '')
const SESSION_KEY = 'frotamanager:session'

function toTone(status: string): TripTone {
  if (status === 'Em andamento') return 'blue'
  if (status === 'Em deslocamento') return 'green'
  return 'yellow'
}

function formatDistance(meters: number | null): string {
  if (meters == null) return 'Distância não informada'
  return `${(meters / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km planejados`
}

function toTrip(row: TrackedTripResponse): Trip {
  const path: Coordinates[] = row.geometria?.coordinates.map(([longitude, latitude]) => [latitude, longitude]) ?? []
  return {
    id: row.id,
    plate: row.placa,
    driver: row.motorista_nome ?? 'Motorista não atribuído',
    requester: row.solicitante_nome ?? 'Não informado',
    sector: row.setor_nome ?? 'Não informado',
    category: row.categoria ?? 'Não informada',
    from: row.origem ?? 'Origem não informada',
    to: row.destino ?? 'Destino não informado',
    status: row.status,
    tone: toTone(row.status),
    distance: formatDistance(row.distancia_m),
    updated: 'Dados consultados agora',
    path,
  }
}

/** Consulta viagens operacionais do backend. Requer sessão autenticada de gestor. */
export async function getTrips(): Promise<Trip[]> {
  const token = sessionStorage.getItem(SESSION_KEY)
  const response = await fetch(`${API_URL}/viagens/acompanhamento`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(20_000),
  })

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: unknown } | null
    const message = typeof body?.message === 'string' ? body.message : null
    if (response.status === 401) throw new Error('Entre no FrotaManager para consultar as viagens.')
    if (response.status === 403) throw new Error('Seu perfil não tem permissão para monitorar a frota.')
    throw new Error(message ?? 'Não foi possível carregar as viagens do backend.')
  }

  const body = (await response.json()) as { message: TrackedTripResponse[] }
  return body.message.map(toTrip)
}

export async function getTripById(id: string): Promise<Trip | undefined> {
  const trips = await getTrips()
  return trips.find((trip) => trip.id === id)
}
