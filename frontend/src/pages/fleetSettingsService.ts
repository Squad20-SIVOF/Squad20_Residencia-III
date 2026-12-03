import { api } from '@/service/api'

export interface FleetSettings {
  maintenance: { intervalKm: number; warningKm: number }
  routeSharing: {
    enabled: boolean
    manualValidation: boolean
    maxPickupDistanceKm: number
    maxDepartureGapMinutes: number
    maxDetourPercent: number
    maxExtraMinutes: number
    minSavingsPercent: number
  }
}

export async function getFleetSettings(): Promise<FleetSettings> {
  return (await api<{ message: FleetSettings }>('/configuracoes/frota')).message
}

export async function updateFleetSettings(
  settings: FleetSettings,
): Promise<FleetSettings> {
  return (
    await api<{ message: FleetSettings }>('/configuracoes/frota', {
      method: 'PUT',
      body: JSON.stringify(settings),
    })
  ).message
}
