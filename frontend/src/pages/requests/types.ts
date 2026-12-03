import type { Driver } from '@/pages/drivers/types'
import type { Vehicle } from '@/pages/vehicles/types'
import type { TripLocation } from '@/types/tripLocation'

export type RequestSector = string

export interface RequestCategoryOption {
  codigo: string
  nome: string
}

export interface RequestSectorOption {
  id: string
  nome: string
}

export interface RequestOptions {
  categorias: RequestCategoryOption[]
  setores: RequestSectorOption[]
}

export const REQUEST_STATUSES = [
  'aguardando_aprovacao',
  'aprovada',
  'recusada',
  'cancelada',
] as const
export type RequestStatus = (typeof REQUEST_STATUSES)[number]

/** Etapas da viagem vistas por quem pediu o veículo, na ordem em que acontecem. */
export const TRIP_STAGES = ['confirmada', 'a_caminho', 'chegando', 'embarque'] as const
export type TripStage = (typeof TRIP_STAGES)[number]

export const TRIP_STAGE_LABELS: Record<TripStage, string> = {
  confirmada: 'Confirmada',
  a_caminho: 'A caminho',
  chegando: 'Chegando',
  embarque: 'Embarque',
}

// ---------- Formulário ----------

/** Valores do formulário: tudo texto, como digitado ("DD/MM/AAAA", "HH:MM"). */
export interface RequestFormValues {
  origin: string
  destination: string
  sector: RequestSector | '' // ID de setores.id selecionado no banco
  date: string
  departureTime: string
  returnTime: string
  passengers: string
  vehicleId: string // vazio = sem preferência
  reason: string
  isImportant: boolean
}

export type RequestFormErrors = Partial<Record<keyof RequestFormValues, string>>

export interface RequestInput {
  origin: string
  destination: string
  sectorId: string // setores.id
  departureAt: string // "AAAA-MM-DDTHH:MM:00" (horário local)
  returnAt: string | null
  passengers: number
  vehicleId: string | null
  reason: string
  isImportant: boolean
}

export interface VehicleRequest {
  id: string
  code: string // número exibido ao usuário, ex.: "1842"
  status: RequestStatus
  createdAt: string // ISO 8601
  origin: string
  destination: string
  sector: string
  departureAt: string
  returnAt: string | null
  passengers: number
  vehicleId: string | null
  reason: string
  isImportant: boolean
}

// ---------- Acompanhamento ----------

export interface RequestTracking {
  requestId: string
  code: string
  status?: string
  tripStatus?: string | null
  tripUpdatedAt?: string | null
  stage?: TripStage
  /** Progresso só é informado quando houver telemetria de localização. */
  progress?: number | null
  remainingKm?: number | null
  etaMinutes?: number | null
  updatedAt: string // ISO 8601 do último evento de status
  origin: string
  destination: string
  routePoints?: { lat: number; lng: number }[]
  distanceMeters?: number | null
  durationSeconds?: number | null
  driver?: { name: string; phone: string | null }
  vehicle?: { model: string; plate: string }
  pickup?: { address: string; instructions: string }
}

// ---------- Formato persistido pela API ----------

/** Corpo de POST /solicitacoes. */
export interface RequestBody {
  rota_id: string
  origem: string
  destino: string
  setor_id: string
  data_necessidade: string
  data_retorno_prevista: string | null
  numero_passageiros: number
  veiculo_preferencial_id: string | null
  motivo: string
  flag_urgencia: boolean
}

/** Resposta de POST /solicitacoes. */
export interface RequestResponse extends Omit<RequestBody, 'rota_id'> {
  id: string
  codigo: number
  status: string
  criado_em: string
  setor_nome: string
}

/** Resposta de GET /solicitacoes/:id/acompanhamento. */
export interface RequestTrackingResponse {
  solicitacao_id: string
  codigo: number
  etapa: string
  progresso: number
  distancia_restante_km: number
  tempo_estimado_min: number
  atualizado_em: string
  origem: string
  destino: string
  motorista: { nome: string; telefone: string }
  veiculo: { modelo: string; placa: string }
  ponto_embarque: { endereco: string; instrucoes: string }
}

// ---------- Atribuição de veículo e motorista ----------

/** Resumo da solicitação exibido na tela de atribuição; `null` = a API não informa. */
export interface AssignmentRequestSummary {
  id: string
  code: string
  sector: string | null
  origin: string | null
  destination: string | null
  cargo: string | null
  stops: string[] | null
  passengers?: number | null
  preferredVehicle?: {
    model: string
    plate: string
    capacity: number
    available: boolean
  } | null
}

export interface TripAssignment {
  requestId: string
  vehicleId: string
  driverId: string
  returnAt?: string
}

export type AssignmentVehicle = Pick<
  Vehicle,
  'id' | 'brand' | 'model' | 'plate' | 'maxCapacity'
>

export interface AssignmentQrLink {
  motoristaId: string
  motoristaNome: string
  veiculoId: string
  veiculoModelo: string
  veiculoPlaca: string
  vinculadoEm: string
}

export type AssignmentDriver = Pick<
  Driver,
  'id' | 'name' | 'cnh' | 'cnhCategory' | 'cnhExpiry'
> & { cpf?: string; maskedCpf?: string | null }

export interface AssignmentResources {
  vehicles: AssignmentVehicle[]
  drivers: AssignmentDriver[]
}

// ---------- Painel de Viagens ----------

export const TRACKED_TRIP_STATUSES = [
  'em_viagem',
  'a_caminho',
  'atrasada',
  'programada',
] as const
export type TrackedTripStatus = (typeof TRACKED_TRIP_STATUSES)[number]

/** Viagem exibida em "Viagens em acompanhamento"; abre em /viagens/:id. */
export interface TrackedTrip {
  id: string
  routeCode: string
  plate: string
  vehicleModel?: string
  driverName: string
  driverAssigned?: boolean
  origin: string
  destination: string
  status: TrackedTripStatus
  routePoints?: { lat: number; lng: number }[]
  location?: TripLocation | null
  requesterName?: string
  requesterSector?: string
  category?: string
  urgent?: boolean
  requestedAt?: string | null
  distanceMeters?: number | null
  durationSeconds?: number | null
  stops?: { type: 'embarque' | 'desembarque'; address: string }[]
  delayMinutes?: number
}

/** Resposta de GET /viagens/acompanhamento. */
export interface TrackedTripResponse {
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
  flag_urgencia: boolean | null
  data_necessidade: string | null
  geometria: { type: 'LineString'; coordinates: [number, number][] } | null
  localizacao?: TripLocation | null
  distancia_m: number | null
  duracao_s: number | null
  paradas?: { tipo: 'embarque' | 'desembarque'; endereco: string }[] | null
}
