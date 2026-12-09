import { maintenanceService } from '@/pages/manutencoes/services/maintenanceService'
import { getReport, type ReportKind } from '@/pages/relatorios/reportService'
import { listTrackedTrips } from '@/pages/requests/monitoramento/services/trackedTripService'
import { getVehicles } from '@/pages/vehicles/services/vehicleService'
import { getAlertSummary } from '@/service/alertService'
import type { DashboardData, DashboardSection, MonthlyReportTotals } from '../types'
import { getWeeklyTrips } from './tripHistoryService'

/** Permissões exigidas pelo backend para cada fonte de dados. */
export const DASHBOARD_PERMISSIONS = {
  vehicles: 'veiculos:ler',
  maintenance: 'manutencoes:ler',
  fuel: 'abastecimentos:ler',
} as const

async function loadSection<TData>(
  isAllowed: boolean,
  loader: () => Promise<TData>,
): Promise<DashboardSection<TData>> {
  if (!isAllowed) return { status: 'forbidden' }
  try {
    return { status: 'ok', data: await loader() }
  } catch {
    return { status: 'error' }
  }
}

function loadMonthlyReport(isAllowed: boolean, kind: ReportKind) {
  return loadSection(isAllowed, async () =>
    (await getReport({ kind, period: 'Este mês' })).reduce<MonthlyReportTotals>(
      (totals, row) => ({
        records: totals.records + row.registros,
        kilometers: totals.kilometers + (row.quilometros ?? 0),
        liters: totals.liters + Number(row.litros ?? 0),
        cost: totals.cost + Number(row.custo ?? 0),
      }),
      { records: 0, kilometers: 0, liters: 0, cost: 0 },
    ),
  )
}

/**
 * Busca, em paralelo, só o que o usuário pode ver. A falha de uma fonte vira erro
 * do bloco correspondente; a tela inteira só falha se nenhuma fonte responder.
 */
export async function getDashboardData(permissions: string[]): Promise<DashboardData> {
  const can = (permission: string) => permissions.includes(permission)
  const canReadMaintenance = can(DASHBOARD_PERMISSIONS.maintenance)
  const canManageTrips = can('viagens:gerenciar')

  const [
    vehicles,
    alerts,
    maintenances,
    trips,
    weeklyTrips,
    monthTrips,
    monthMaintenance,
    monthFuel,
  ] = await Promise.all([
    loadSection(can(DASHBOARD_PERMISSIONS.vehicles), getVehicles),
    loadSection(canReadMaintenance, getAlertSummary),
    loadSection(canReadMaintenance, () => maintenanceService.list()),
    loadSection(canManageTrips, listTrackedTrips),
    loadSection(canManageTrips, getWeeklyTrips),
    loadMonthlyReport(canManageTrips, 'Viagens'),
    loadMonthlyReport(canReadMaintenance, 'Manutenção'),
    loadMonthlyReport(can(DASHBOARD_PERMISSIONS.fuel), 'Combustível'),
  ])

  const monthly = { trips: monthTrips, maintenances: monthMaintenance, fuel: monthFuel }
  const sections = [
    vehicles,
    alerts,
    maintenances,
    trips,
    weeklyTrips,
    ...Object.values(monthly),
  ]
  const allowed = sections.filter((section) => section.status !== 'forbidden')
  if (allowed.length > 0 && allowed.every((section) => section.status === 'error')) {
    throw new Error('Não foi possível carregar os dados do dashboard.')
  }

  return { vehicles, alerts, maintenances, trips, weeklyTrips, monthly }
}
