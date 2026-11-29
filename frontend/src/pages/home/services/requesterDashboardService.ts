import { api } from '@/service/api'

interface RequestCountResponse {
  message: { total: number }
}

async function countRequests(status?: string): Promise<number> {
  const query = new URLSearchParams({ pagina: '1', limite: '1' })
  if (status) query.set('status', status)
  const response = await api<RequestCountResponse>(`/solicitacoes?${query}`)
  return response.message.total
}

/** Métricas limitadas às solicitações próprias pelo escopo aplicado na API. */
export async function getRequesterDashboard() {
  const [total, pending, scheduled, approved, refused, cancelled] = await Promise.all([
    countRequests(),
    countRequests('Pendente'),
    countRequests('Agendada'),
    countRequests('Aprovada'),
    countRequests('Recusada'),
    countRequests('Cancelada'),
  ])

  return {
    total,
    pending,
    scheduled: scheduled + approved,
    closed: refused + cancelled,
  }
}
