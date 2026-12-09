import { afterEach, expect, test, vi } from 'vitest'
import { api } from '@/service/api'
import { getReport, type ReportFilters } from './reportService'

vi.mock('@/service/api', () => ({ api: vi.fn<typeof api>() }))

afterEach(() => vi.useRealTimers())

test.each<[ReportFilters['period'], string, string]>([
  ['Este mês', '2026-12-01', '2026-12-31'],
  ['Mês anterior', '2026-11-01', '2026-11-30'],
  ['Últimos 3 meses', '2026-10-01', '2026-12-31'],
  ['Este ano', '2026-01-01', '2026-12-31'],
])('consulta o intervalo de %s pelo fuso da frota', async (period, start, end) => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2027-01-01T01:00:00Z'))
  vi.mocked(api).mockResolvedValue({ message: [] })

  await getReport({ kind: 'Viagens', period })

  expect(api).toHaveBeenLastCalledWith(
    `/relatorios/viagens?data_inicio=${start}&data_fim=${end}`,
  )
})
