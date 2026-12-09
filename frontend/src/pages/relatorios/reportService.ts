import { api } from '@/service/api'

export type ReportKind =
  'Viagens' | 'Manutenção' | 'Combustível' | 'Motoristas' | 'Vistorias'
export const reportPeriods = [
  'Este mês',
  'Mês anterior',
  'Últimos 3 meses',
  'Este ano',
] as const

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
  period: (typeof reportPeriods)[number]
}
const paths: Record<ReportKind, string> = {
  Viagens: 'viagens',
  Manutenção: 'manutencoes',
  Combustível: 'combustivel',
  Motoristas: 'motoristas',
  Vistorias: 'vistorias',
}

function dateRange(period: ReportFilters['period']) {
  const [year, month] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bahia',
    year: 'numeric',
    month: '2-digit',
  })
    .formatToParts(new Date())
    .filter(({ type }) => type === 'year' || type === 'month')
    .map(({ value }) => Number(value)) as [number, number]
  const currentMonth = month - 1
  const startMonth = {
    'Este mês': currentMonth,
    'Mês anterior': currentMonth - 1,
    'Últimos 3 meses': currentMonth - 2,
    'Este ano': 0,
  }[period]
  const endMonth = {
    'Este mês': currentMonth + 1,
    'Mês anterior': currentMonth,
    'Últimos 3 meses': currentMonth + 1,
    'Este ano': 12,
  }[period]
  const start = new Date(Date.UTC(year, startMonth, 1))
  const end = new Date(Date.UTC(year, endMonth, 0))
  const iso = (date: Date) => date.toISOString().slice(0, 10)
  return { data_inicio: iso(start), data_fim: iso(end) }
}

export async function getReport({ kind, period }: ReportFilters): Promise<ReportRow[]> {
  const query = new URLSearchParams(dateRange(period))
  return (await api<{ message: ReportRow[] }>(`/relatorios/${paths[kind]}?${query}`))
    .message
}
