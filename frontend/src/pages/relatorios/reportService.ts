import { api } from '@/service/api'

export type ReportKind =
  'Viagens' | 'Manutenção' | 'Combustível' | 'Motoristas' | 'Vistorias'
export interface ReportRow {
  entidade_id: string
  entidade: string
  registros: number
  quilometros: number | null
  litros: number | string | null
  custo: number | string | null
}
export interface ReportFilters {
  kind: ReportKind
  period: string
}
const paths: Record<ReportKind, string> = {
  Viagens: 'viagens',
  Manutenção: 'manutencoes',
  Combustível: 'combustivel',
  Motoristas: 'motoristas',
  Vistorias: 'vistorias',
}

function dateRange(period: string) {
  const today = new Date()
  const start = new Date(today.getFullYear(), today.getMonth(), 1)
  if (period === 'Mês anterior') start.setMonth(start.getMonth() - 1)
  if (period === 'Últimos 3 meses') start.setMonth(start.getMonth() - 2)
  if (period === 'Este ano') start.setMonth(0)
  const end =
    period === 'Mês anterior' ? new Date(today.getFullYear(), today.getMonth(), 0) : today
  const iso = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return { data_inicio: iso(start), data_fim: iso(end) }
}

export async function getReport({ kind, period }: ReportFilters): Promise<ReportRow[]> {
  const query = new URLSearchParams(dateRange(period))
  return (await api<{ message: ReportRow[] }>(`/relatorios/${paths[kind]}?${query}`))
    .message
}
