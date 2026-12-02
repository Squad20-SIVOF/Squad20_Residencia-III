import { api } from '@/service/api'

export interface RequestRecord {
  id: string
  solicitante_id: string | null
  solicitante_nome: string | null
  setor_id?: string | null
  setor_nome: string | null
  categoria: string
  flag_urgencia: boolean
  data_necessidade: string
  criado_em: string
  status: string
  atualizado_em?: string
  motivo_cancelamento?: string | null
  origem?: string | null
  destino?: string | null
  setor_nome_legado?: string | null
  data_retorno_prevista?: string | null
  numero_passageiros?: number | null
  veiculo_preferencial_id?: string | null
  viagem_compartilhada?: boolean
  veiculo_preferencial?: {
    id: string
    marca: string | null
    modelo: string
    placa: string
    capacidade_maxima: number
    disponivel: boolean
  } | null
  motivo_recusa?: string | null
}
export interface RequestDetails extends RequestRecord {
  viagem?: {
    status: string | null
    atualizado_em: string | null
    veiculo_modelo: string | null
    placa: string | null
    motorista_nome: string | null
  } | null
  rota?: {
    origem_resolvida: string
    destino_resolvido: string
    geometria: { type: 'LineString'; coordinates: [number, number][] }
    distancia_m: number
    duracao_s: number
    provedor: string
  } | null
  pode_editar: boolean
  pode_cancelar: boolean
  historico: {
    id: string
    status_anterior: string | null
    status_novo: string
    data_hora: string
    motivo?: string | null
  }[]
}
export interface RequestPage {
  dados: RequestRecord[]
  total: number
  pagina: number
  limite: number
}
export interface RequestUpdate {
  categoria: string
  flag_urgencia: boolean
  data_necessidade: string
}
const requestPath = (id: string) => `/solicitacoes/${encodeURIComponent(id)}`
export async function listPendingRequests(
  page: number,
  limit = 20,
): Promise<RequestPage> {
  const filters = new URLSearchParams({
    status: 'Pendente',
    pagina: String(page),
    limite: String(limit),
  })
  const result = await api<{ message: RequestPage }>(`/solicitacoes?${filters}`)
  return result.message
}
/** Solicitações da conta atual; o backend aplica o escopo de proprietário. */
export async function listOwnRequests(page: number, limit = 20): Promise<RequestPage> {
  const result = await api<{ message: RequestPage }>(
    `/solicitacoes?pagina=${page}&limite=${limit}`,
  )
  return result.message
}
export async function getRequestDetails(id: string): Promise<RequestDetails> {
  return (await api<{ message: RequestDetails }>(requestPath(id))).message
}
export async function updateRequest(id: string, input: RequestUpdate): Promise<void> {
  await api(requestPath(id), { method: 'PUT', body: JSON.stringify(input) })
}
export async function cancelRequest(id: string, reason: string): Promise<void> {
  await api(`${requestPath(id)}/cancelar`, {
    method: 'PATCH',
    body: JSON.stringify({ motivo: reason.trim() }),
  })
}
export async function rejectRequest(id: string, reason: string): Promise<void> {
  await api(`${requestPath(id)}/recusar`, {
    method: 'PATCH',
    body: JSON.stringify({ motivo: reason.trim() }),
  })
}
