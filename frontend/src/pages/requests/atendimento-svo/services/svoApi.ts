import { api } from '@/service/api'
import type { RequestPage } from '@/pages/requests/services/requestApi'
import type { GeoPoint } from '@/pages/requests/utils/routeGeometry'

interface SvoFormResponses {
  campos: Record<string, string>
  localizacao?: GeoPoint
  documentos?: { tipo: string; nome: string }[]
}

interface SvoAttendanceDetails {
  falecido_nome: string | null
  solicitante_nome: string
  solicitante_telefone: string
  observacoes: string | null
  respostas_formulario?: SvoFormResponses | null
  documentos_disponiveis?: string[]
  motivo_recusa?: string | null
  viagem_id?: string | null
  viagem_status?: string | null
  veiculo_id?: string | null
  placa?: string | null
  modelo?: string | null
  motorista_id?: string | null
  motorista_nome?: string | null
  historico?: {
    id: number
    status_anterior: string | null
    status_novo: string
    motivo: string | null
    criado_em: string
  }[]
}

interface SvoAttendanceRow {
  origem?: 'Interno' | 'Externo'
  id: string
  endereco_ocorrencia: string
  status: string
  criado_em: string
}

const path = '/svo/atendimentos'

export type SvoStatusFilter =
  | 'Registrada'
  | 'Agendada'
  | 'Em deslocamento'
  | 'Em andamento'
  | 'Finalizada'
  | 'Cancelada'
  | 'Recusada'
  | 'todas'

export const svoDetailsPath = (id: string) =>
  `/viagens/atendimento-svo/${encodeURIComponent(id)}`
export const svoAssignmentPath = (id: string) => `${svoDetailsPath(id)}/atribuir`

export async function createSvoAttendance(
  input: Pick<
    SvoAttendanceDetails,
    'falecido_nome' | 'solicitante_nome' | 'solicitante_telefone' | 'observacoes'
  > & {
    endereco_ocorrencia: string
    respostas_formulario: SvoFormResponses
    arquivos: { tipo: string; conteudo: string }[]
    encaminhar_automaticamente?: boolean
  },
  publicToken?: string,
) {
  const { message } = await api<{ message: SvoAttendanceRow }>(
    publicToken ? `/public/svo/${encodeURIComponent(publicToken)}` : path,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  )
  return message
}

export async function createSvoPublicLink() {
  return (
    await api<{ message: { id: string; token: string; expiresAt: string } }>(
      '/svo/links',
      { method: 'POST' },
    )
  ).message
}

export async function getSvoAttendance(id: string) {
  const response = await api<{ message: SvoAttendanceRow & SvoAttendanceDetails }>(
    `${path}/${encodeURIComponent(id)}`,
  )
  return response.message
}

export async function approveSvoAttendance(
  id: string,
  assignment: { veiculo_id: string; motorista_id: string },
) {
  const { message } = await api<{ message: { id: string; status: string } }>(
    `${path}/${encodeURIComponent(id)}/aprovar`,
    { method: 'PATCH', body: JSON.stringify(assignment) },
  )
  return message
}

export async function approveSvoAttendanceAutomatically(id: string) {
  return (
    await api<{ message: { id: string; status: string } }>(
      `${path}/${encodeURIComponent(id)}/aprovar-automaticamente`,
      { method: 'PATCH' },
    )
  ).message
}

export async function rejectSvoAttendance(id: string, motivo: string) {
  const { message } = await api<{ message: { id: string; status: string } }>(
    `${path}/${encodeURIComponent(id)}/recusar`,
    { method: 'PATCH', body: JSON.stringify({ motivo }) },
  )
  return message
}

export async function cancelSvoAttendance(id: string, motivo: string) {
  const { message } = await api<{ message: { id: string; status: string } }>(
    `${path}/${encodeURIComponent(id)}/cancelar`,
    { method: 'PATCH', body: JSON.stringify({ motivo }) },
  )
  return message
}

export async function getSvoDocument(
  id: string,
  type: string,
  signal: AbortSignal,
): Promise<Blob> {
  const { message } = await api<{ message: { mime: string; conteudo: string } }>(
    `${path}/${encodeURIComponent(id)}/documentos/${encodeURIComponent(type)}`,
    { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) },
  )
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(message.mime)) {
    throw new Error('Formato de documento indisponível.')
  }
  const bytes = Uint8Array.from(atob(message.conteudo), (char) => char.charCodeAt(0))
  return new Blob([bytes], { type: message.mime })
}

export async function listSvoRequests(
  page: number,
  limit = 20,
  status: SvoStatusFilter = 'Registrada',
): Promise<RequestPage> {
  const statusQuery =
    status === 'Registrada' ? '' : `&status=${encodeURIComponent(status)}`
  const { message } = await api<{
    message: Omit<RequestPage, 'dados'> & { dados: SvoAttendanceRow[] }
  }>(`${path}?pagina=${page}&limite=${limit}${statusQuery}`)

  return {
    ...message,
    dados: message.dados.map((row) => ({
      ...row,
      categoria: 'SVO',
      solicitante_id: null,
      solicitante_nome: null,
      setor_nome:
        row.origem === 'Externo' ? 'SVO · Solicitação externa' : 'SVO · Registro interno',
      flag_urgencia: false,
      data_necessidade: row.criado_em,
      origem: row.endereco_ocorrencia,
    })),
  }
}
