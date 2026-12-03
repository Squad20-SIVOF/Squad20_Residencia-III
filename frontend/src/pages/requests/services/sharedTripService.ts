import { api } from '@/service/api'

export interface SharedTripRequest {
  id: string
  requester: string
  sector: string | null
  origin: string
  destination: string
  departureAt: string
  passengers: number
}

export interface SharedTripSuggestion {
  provider?: string
  id: string
  vehicleOptions: { id: string; model: string; plate: string; capacity: number }[]
  driverOptions: { id: string; nome: string; categoria: string; validade_cnh: string }[]
  requests: [SharedTripRequest, SharedTripRequest]
  pickupDistanceKm: number
  totalPassengers: number
  availableVehicles: number
  separateDistanceKm: number
  sharedDistanceKm: number
  savedDistanceKm: number
  savingsPercent: number
  withinThresholds: boolean
  exceptionReasons: string[]
  extraMinutes: number
  detourPercent: number
  estimatedFuelLiters: number | null
  estimatedFuelCost: number | null
  fuelEstimateAvailable: boolean
  requiresManagerReview: boolean
  geometry: { type: 'LineString'; coordinates: [number, number][] }
  stops: {
    requestId: string
    tipo: 'embarque' | 'desembarque'
    endereco: string
    latitude: number
    longitude: number
  }[]
}

export async function getSharedTripSuggestions(): Promise<SharedTripSuggestion[]> {
  return (
    await api<{ message: SharedTripSuggestion[] }>('/viagens/compartilhamento/sugestoes')
  ).message
}

export async function scheduleSharedTrip(input: {
  requestIds: string[]
  vehicleId: string
  driverId: string
}): Promise<{
  viagem_id: string
  solicitacao_ids: string[]
  numero_passageiros: number
}> {
  return (
    await api<{
      message: {
        viagem_id: string
        solicitacao_ids: string[]
        numero_passageiros: number
      }
    }>('/viagens/compartilhamento/agendar', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  ).message
}
