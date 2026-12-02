import { api } from '@/service/api'
import { getRequestDetails } from './requestApi'
import type {
  RequestBody,
  RequestInput,
  RequestOptions,
  RequestResponse,
  RequestStatus,
  RequestTracking,
  VehicleRequest,
} from '../types'

// ---------- Conversão entre o formato da API e o do app ----------

function toRequestBody(input: RequestInput, routeId: string): RequestBody {
  return {
    rota_id: routeId,
    origem: input.origin,
    destino: input.destination,
    setor_id: input.sectorId,
    data_necessidade: new Date(input.departureAt).toISOString(),
    data_retorno_prevista: input.returnAt ? new Date(input.returnAt).toISOString() : null,
    numero_passageiros: input.passengers,
    veiculo_preferencial_id: input.vehicleId,
    motivo: input.reason,
    flag_urgencia: input.isImportant,
  }
}

const STATUS_FROM_API: Record<string, RequestStatus> = {
  Pendente: 'aguardando_aprovacao',
  Aprovada: 'aprovada',
  Recusada: 'recusada',
  Cancelada: 'cancelada',
}

function toVehicleRequest(row: RequestResponse): VehicleRequest {
  return {
    id: row.id,
    code: String(row.codigo),
    status: STATUS_FROM_API[row.status] ?? 'aguardando_aprovacao',
    createdAt: row.criado_em,
    origin: row.origem,
    destination: row.destino,
    sector: row.setor_nome,
    departureAt: row.data_necessidade,
    returnAt: row.data_retorno_prevista,
    passengers: row.numero_passageiros,
    vehicleId: row.veiculo_preferencial_id,
    reason: row.motivo,
    isImportant: row.flag_urgencia,
  }
}

// ---------- Funções públicas ----------

/** POST /solicitacoes */
export async function createRequest(
  input: RequestInput,
  routeId: string,
): Promise<VehicleRequest> {
  const result = await api<{ message: RequestResponse }>('/solicitacoes', {
    method: 'POST',
    body: JSON.stringify(toRequestBody(input, routeId)),
  })
  return toVehicleRequest(result.message)
}

/** GET /solicitacoes/opcoes: categorias e setores cadastrados no banco. */
export async function getRequestOptions(): Promise<RequestOptions> {
  return (await api<{ message: RequestOptions }>('/solicitacoes/opcoes')).message
}

/** Busca o status e o trajeto planejado da solicitação no backend. */
export async function getRequestTracking(id: string): Promise<RequestTracking> {
  const row = await getRequestDetails(id)
  return {
    requestId: row.id,
    code: row.id.slice(0, 8).toUpperCase(),
    status: row.status,
    tripStatus: row.viagem?.status ?? null,
    tripUpdatedAt: row.viagem?.atualizado_em ?? null,
    updatedAt: row.atualizado_em ?? row.criado_em,
    origin: row.rota?.origem_resolvida ?? row.origem ?? 'Origem não informada',
    destination: row.rota?.destino_resolvido ?? row.destino ?? 'Destino não informado',
    routePoints:
      row.rota?.geometria.coordinates.map(([lng, lat]) => ({ lat, lng })) ?? [],
    distanceMeters: row.rota?.distancia_m ?? null,
    durationSeconds: row.rota?.duracao_s ?? null,
  }
}
