import { TRACKED_TRIP_STATUSES } from '../../types'
import type { TrackedTrip, TrackedTripResponse, TrackedTripStatus } from '../../types'
import { api } from '@/service/api'

function toStatus(value: string): TrackedTripStatus {
  const mapping: Record<string, TrackedTripStatus> = {
    'Em andamento': 'em_viagem',
    'Em deslocamento': 'a_caminho',
    Agendada: 'programada',
  }
  return mapping[value] ?? TRACKED_TRIP_STATUSES[3]
}

function toTrackedTrip(row: TrackedTripResponse): TrackedTrip {
  return {
    id: row.id,
    routeCode: row.id.slice(0, 8).toUpperCase(),
    plate: row.placa,
    vehicleModel: row.modelo,
    driverName: row.motorista_nome ?? 'Motorista não atribuído',
    driverAssigned: row.motorista_nome != null,
    origin: row.origem ?? 'Origem não informada',
    destination: row.destino ?? 'Destino não informado',
    status: toStatus(row.status),
    routePoints: row.geometria?.coordinates.map(([lng, lat]) => ({ lat, lng })) ?? [],
    location: row.localizacao ?? null,
    requesterName: row.solicitante_nome ?? 'Não informado',
    requesterSector: row.setor_nome ?? 'Não informado',
    category: row.categoria ?? 'Não informada',
    urgent: row.flag_urgencia ?? false,
    requestedAt: row.data_necessidade,
    distanceMeters: row.distancia_m,
    durationSeconds: row.duracao_s,
    stops: row.paradas?.map((stop) => ({ type: stop.tipo, address: stop.endereco })),
  }
}

/** GET /viagens/acompanhamento */
export async function listTrackedTrips(): Promise<TrackedTrip[]> {
  const result = await api<{ message: TrackedTripResponse[] }>('/viagens/acompanhamento')
  return result.message.map(toTrackedTrip)
}
