import { useState } from 'react'
import { useFeatureFlag } from '@/features/feature-flags/useFeatureFlags'
import { Button } from '@/components/Button'
import { ButtonLink } from '@/components/ButtonLink'
import { LoadingState } from '@/components/LoadingState/LoadingState'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { PageHeader } from '@/components/PageHeader'
import { StatGrid } from '@/components/StatCard'
import { StateMessage } from '@/components/StateMessage'
import type { StatCardProps } from '@/components/StatCard'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatCurrency, formatDecimal, formatKm, formatLongDate } from '@/utils/format'
import { AlertsCard } from './components/AlertsCard'
import { AvailabilityCard } from './components/AvailabilityCard'
import { FleetTodayCard } from './components/FleetTodayCard'
import { OperationalDetailsCard } from './components/OperationalDetailsCard'
import type { OperationalDetail } from './components/OperationalDetailsCard'
import { SectionErrorCard } from './components/SectionErrorCard'
import { UtilizationCard } from './components/UtilizationCard'
import { useDashboard } from './hooks/useDashboard'
import { getRequesterDashboard } from './services/requesterDashboardService'
import type { DashboardData, MonthlyReportTotals } from './types'
import {
  buildFleetAlerts,
  buildNextActions,
  buildUtilization,
  countOpenAlerts,
  plural,
  summarizeFleet,
  summarizeScheduledMaintenances,
  summarizeTrips,
} from './utils/dashboardRules'
import styles from './HomePage.module.scss'

const UNAVAILABLE = '—'

const monthlyCards: {
  source: keyof DashboardData['monthly']
  label: string
  to: string
  variant: StatCardProps['variant']
  detail: (totals: MonthlyReportTotals) => string
}[] = [
  {
    source: 'trips',
    label: 'Viagens registradas',
    to: '/viagens',
    variant: 'info',
    detail: ({ kilometers }) => `${formatKm(kilometers)} em viagens concluídas`,
  },
  {
    source: 'maintenances',
    label: 'Manutenções registradas',
    to: '/manutencoes',
    variant: 'warning',
    detail: ({ cost }) => `${formatCurrency(cost)} em custos registrados`,
  },
  {
    source: 'fuel',
    label: 'Abastecimentos registrados',
    to: '/abastecimentos',
    variant: 'success',
    detail: ({ liters, cost }) =>
      `${formatDecimal(liters, 2)} L · ${formatCurrency(cost)}`,
  },
]

interface DashboardContentProps {
  data: DashboardData
  permissions: string[]
  today: Date
  onRetry: () => void
}

function DashboardContent({ data, permissions, today, onRetry }: DashboardContentProps) {
  const notificationsEnabled = useFeatureFlag('gestor_notificacoes')
  const driversEnabled = useFeatureFlag('gestor_motoristas')
  const reportsEnabled = useFeatureFlag('gestor_relatorios')
  const fuelEnabled = useFeatureFlag('gestor_abastecimentos')
  const canOpenDrivers =
    driversEnabled &&
    permissions.some((permission) =>
      ['motoristas:ler', 'motoristas:gerenciar'].includes(permission),
    )
  const { vehicles, alerts, maintenances, trips, weeklyTrips } = data
  const monthCards: StatCardProps[] = monthlyCards.flatMap(
    ({ source, label, to, variant, detail }) => {
      const section = data.monthly[source]
      if (section.status === 'forbidden') return []
      return [
        {
          label,
          variant,
          ...(source !== 'fuel' || fuelEnabled ? { to } : {}),
          value: section.status === 'ok' ? section.data.records : UNAVAILABLE,
          detail:
            section.status === 'ok' ? detail(section.data) : 'Não foi possível carregar',
        },
      ]
    },
  )
  const fleet = vehicles.status === 'ok' ? summarizeFleet(vehicles.data) : null
  const tripSummary = trips.status === 'ok' ? summarizeTrips(trips.data) : null
  const openAlerts = alerts.status === 'ok' ? countOpenAlerts(alerts.data) : null
  const scheduled =
    maintenances.status === 'ok'
      ? summarizeScheduledMaintenances(maintenances.data, today)
      : null
  const utilization =
    weeklyTrips.status === 'ok' ? buildUtilization(weeklyTrips.data, today) : null
  const nextActions = buildNextActions(
    alerts.status === 'ok' ? alerts.data : null,
    trips.status === 'ok' ? trips.data : [],
  ).filter((action) => canOpenDrivers || action.to !== '/motoristas')

  const details: OperationalDetail[] = []
  if (vehicles.status !== 'forbidden') {
    details.push(
      {
        label: 'Frota ativa',
        value: fleet ? plural(fleet.active, 'veículo', 'veículos') : UNAVAILABLE,
      },
      { label: 'Disponíveis', value: fleet?.available ?? UNAVAILABLE, tone: 'success' },
      {
        label: 'Em manutenção',
        value: fleet?.maintenance ?? UNAVAILABLE,
        tone: 'warning',
      },
      { label: 'Em abastecimento', value: fleet?.refueling ?? UNAVAILABLE, tone: 'info' },
    )
  }
  if (weeklyTrips.status !== 'forbidden') {
    details.push({
      label: 'Viagens concluídas · 7 dias',
      value: utilization?.weeklyTotal ?? UNAVAILABLE,
    })
  }
  if (trips.status !== 'forbidden') {
    details.push({
      label: 'Viagens em andamento',
      value: tripSummary?.inProgress ?? UNAVAILABLE,
      tone: 'info',
    })
  }
  if (alerts.status !== 'forbidden') {
    details.push({
      label: 'Alertas operacionais',
      value: openAlerts?.total ?? UNAVAILABLE,
      tone: 'danger',
    })
  }
  if (maintenances.status !== 'forbidden') {
    details.push({
      label: 'Manutenções agendadas',
      value: scheduled?.scheduled ?? UNAVAILABLE,
      tone: 'warning',
    })
  }

  const cards: StatCardProps[] = []
  if (vehicles.status !== 'forbidden') {
    cards.push({
      to: '/veiculos',
      variant: 'success',
      label: 'Veículos disponíveis',
      value: fleet?.available ?? UNAVAILABLE,
      ...(fleet
        ? {
            total: fleet.active,
            detail: 'Disponíveis agora',
          }
        : { detail: 'Não foi possível carregar' }),
    })
  }
  if (trips.status !== 'forbidden') {
    cards.push({
      to: '/viagens',
      variant: 'info',
      label: 'Viagens em andamento',
      value: tripSummary?.inProgress ?? UNAVAILABLE,
      detail: tripSummary
        ? `${tripSummary.scheduled} agendadas`
        : 'Não foi possível carregar',
    })
  }
  if (alerts.status !== 'forbidden') {
    cards.push({
      ...(notificationsEnabled ? { to: '/notificacoes' } : {}),
      variant: 'danger',
      label: 'Alertas operacionais',
      value: openAlerts?.total ?? UNAVAILABLE,
      ...(openAlerts
        ? {
            hint: plural(openAlerts.critical, 'crítico', 'críticos'),
            detail: `${openAlerts.total - openAlerts.critical} em análise`,
          }
        : { detail: 'Não foi possível carregar' }),
    })
  }
  if (maintenances.status !== 'forbidden') {
    cards.push({
      to: '/manutencoes',
      variant: 'warning',
      label: 'Manutenções agendadas',
      value: scheduled?.scheduled ?? UNAVAILABLE,
      ...(scheduled
        ? {
            hint: `${scheduled.today} hoje`,
            detail: `${scheduled.untilFriday} até sexta`,
          }
        : { detail: 'Não foi possível carregar' }),
    })
  }

  return (
    <>
      <section aria-label="Indicadores principais">
        <StatGrid
          label="Resumo operacional"
          cards={cards}
          columns={cards.length === 4 ? 4 : 3}
        />
      </section>

      {monthCards.length > 0 && (
        <section className={styles.monthly} aria-labelledby="dashboard-activity">
          <h2 id="dashboard-activity">Atividade deste mês</h2>
          <StatGrid label="Registros do mês" cards={monthCards} />
        </section>
      )}

      <div
        className={styles.panels}
        data-without-history={weeklyTrips.status === 'forbidden' || undefined}
      >
        {utilization && (
          <UtilizationCard utilization={utilization} className={styles.utilization} />
        )}
        {weeklyTrips.status === 'error' && (
          <SectionErrorCard
            title="Utilização da frota · últimos 7 dias"
            message="Não foi possível carregar o histórico de viagens."
            onRetry={onRetry}
            className={styles.utilization}
          />
        )}

        {fleet && <AvailabilityCard fleet={fleet} className={styles.availability} />}
        {vehicles.status === 'error' && (
          <SectionErrorCard
            title="Disponibilidade da frota"
            message="Não foi possível carregar os veículos."
            onRetry={onRetry}
            className={styles.availability}
          />
        )}

        {alerts.status === 'ok' && (
          <AlertsCard
            alerts={buildFleetAlerts(alerts.data)}
            canOpenDrivers={canOpenDrivers}
            canOpenReports={reportsEnabled && permissions.includes('viagens:gerenciar')}
            className={styles.alerts}
          />
        )}
        {alerts.status === 'error' && (
          <SectionErrorCard
            title="Alertas da frota"
            message="Não foi possível carregar os alertas."
            onRetry={onRetry}
            className={styles.alerts}
          />
        )}

        <OperationalDetailsCard
          details={details}
          actions={nextActions}
          className={styles.details}
        />
      </div>

      {utilization && (
        <p className={styles.note}>
          O histórico considera as viagens finalizadas registradas no sistema. A posição
          em tempo real depende da integração com rastreadores GPS.
        </p>
      )}
    </>
  )
}

function RequesterDashboard({ sectorView = false }: { sectorView?: boolean }) {
  const request = useAsync(getRequesterDashboard)
  if (request.status === 'loading')
    return <LoadingState label="Carregando suas solicitações" />

  return (
    <div className={styles.page}>
      <div className={styles.top}>
        <PageHeader
          title={sectorView ? 'Solicitações do meu setor' : 'Minhas solicitações'}
          subtitle={
            sectorView
              ? 'Acompanhe os pedidos de viagem enviados pelos usuários do seu setor.'
              : 'Acompanhe os pedidos de viagem enviados pela sua conta.'
          }
        />
        <ButtonLink to="/viagens/solicitar">Nova solicitação</ButtonLink>
      </div>
      {request.status === 'error' ? (
        <StateMessage
          variant="error"
          title="Não foi possível carregar suas métricas."
          description="Verifique sua conexão e tente novamente."
          action={
            <Button variant="secondary" onClick={request.reload}>
              Tentar novamente
            </Button>
          }
        />
      ) : (
        <StatGrid
          label={
            sectorView
              ? 'Resumo das solicitações do setor'
              : 'Resumo das suas solicitações'
          }
          columns={4}
          cards={[
            {
              label: 'Enviadas',
              value: request.data.total,
              to: '/viagens/minhas-solicitacoes',
            },
            {
              label: 'Aguardando aprovação',
              value: request.data.pending,
              variant: 'warning',
              to: '/viagens/minhas-solicitacoes',
            },
            {
              label: 'Agendadas',
              value: request.data.scheduled,
              variant: 'success',
              to: '/viagens/minhas-solicitacoes',
            },
            {
              label: 'Recusadas ou canceladas',
              value: request.data.closed,
              variant: 'neutral',
              to: '/viagens/minhas-solicitacoes',
            },
          ]}
        />
      )}
    </div>
  )
}

function FleetDashboard({ permissions }: { permissions: string[] }) {
  const request = useDashboard(permissions)
  // A data de referência é fixada ao abrir a tela, para todos os blocos usarem o mesmo "hoje".
  const [today] = useState(() => new Date())

  if (request.status === 'loading')
    return <PageSkeleton layout="dashboard" label="Carregando dashboard" />

  const vehicles = request.status === 'success' ? request.data.vehicles : null

  return (
    <div className={styles.page}>
      <div className={styles.top}>
        <PageHeader
          title="Dashboard Principal"
          subtitle={`Visão gerencial completa da operação em ${formatLongDate(today)}`}
        />
        {vehicles?.status === 'ok' && (
          <FleetTodayCard fleet={summarizeFleet(vehicles.data)} />
        )}
      </div>
      {request.status === 'error' ? (
        <StateMessage
          variant="error"
          title="Não foi possível carregar o dashboard."
          description="Verifique sua conexão e tente novamente."
          action={
            <Button variant="secondary" onClick={request.reload}>
              Tentar novamente
            </Button>
          }
        />
      ) : (
        <DashboardContent
          data={request.data}
          permissions={permissions}
          today={today}
          onRetry={request.reload}
        />
      )}
    </div>
  )
}

export function HomePage({ permissions }: { permissions: string[] }) {
  useDocumentTitle('Início')
  const isRequesterOnly =
    (permissions.includes('solicitacoes:ler-proprias') ||
      permissions.includes('solicitacoes:ler-setor')) &&
    !permissions.includes('viagens:gerenciar')
  return isRequesterOnly ? (
    <RequesterDashboard sectorView={permissions.includes('solicitacoes:ler-setor')} />
  ) : (
    <FleetDashboard permissions={permissions} />
  )
}
