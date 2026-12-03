import { AlertTriangle, CheckCircle2, Fuel, Wrench, XCircle } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AsyncResult } from '@/hooks/useAsync'
import { api } from '@/service/api'
import {
  fuelService,
  money,
  monthRange,
} from '@/pages/abastecimentos/services/fuelService'
import { getAlertSummary } from '@/service/alertService'
import type { SessionUser } from '@/service/authService'
import { formatDate, formatDecimal } from '@/utils/format'
import {
  canManageRequests,
  canReadRequests,
} from '@/pages/requests/utils/requestPermissions'

export const ownTripDecisionsPermission = 'solicitacoes:ler-proprias'

export const severity = {
  danger: { label: 'Crítica', order: 0 },
  warning: { label: 'Atenção', order: 1 },
  success: { label: 'Registrado', order: 2 },
} as const

export interface Notification {
  id: string
  tone: keyof typeof severity
  title: string
  description: string
  context: string
  icon: LucideIcon
  to?: string | undefined
  action: string
  timestamp?: string
  decisionLabel?: 'Aprovada' | 'Recusada' | 'Cancelada'
}

export async function loadNotifications(
  user: SessionUser,
  fuelEnabled: boolean,
  driversEnabled: boolean,
  maintenanceEnabled: boolean,
) {
  const now = new Date()
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const canReadAlerts = user.permissoes.includes('manutencoes:ler')
  const canReadFuel = fuelEnabled && user.permissoes.includes('abastecimentos:ler')
  const canReadDecisions = user.permissoes.includes(ownTripDecisionsPermission)
  const tripDecisionsOnly =
    canReadDecisions &&
    !canReadAlerts &&
    !canReadFuel &&
    !canManageRequests(user.permissoes)
  const persistedPath =
    !tripDecisionsOnly && user.permissoes.includes('notificacoes:ler')
      ? '/notification'
      : canReadDecisions
        ? '/notification/decisoes-de-viagem'
        : null
  const [alerts, fuel, persisted] = await Promise.allSettled([
    canReadAlerts ? getAlertSummary() : Promise.resolve(null),
    canReadFuel ? fuelService.list(monthRange(month)) : Promise.resolve([]),
    persistedPath
      ? api<{ message: PersistedNotification[] }>(persistedPath)
      : Promise.resolve({ message: [] as PersistedNotification[] }),
  ])
  if (tripDecisionsOnly && persisted.status === 'rejected') throw persisted.reason
  if (
    alerts.status === 'rejected' &&
    fuel.status === 'rejected' &&
    persisted.status === 'rejected'
  )
    throw alerts.reason
  const summary = alerts.status === 'fulfilled' ? alerts.value : null
  const notifications: Notification[] = []
  if (persisted.status === 'fulfilled' && canReadRequests(user.permissoes)) {
    for (const item of persisted.value.message) {
      const match = item.mensagem.match(
        /^Sua solicitação #([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}) foi (aprovada|recusada|cancelada)\b/i,
      )
      const requestId = match?.[1]
      const status = match?.[2]?.toLowerCase()
      if (!requestId || !status) continue
      const approved = status === 'aprovada'
      const canceled = status === 'cancelada'
      if (tripDecisionsOnly && canceled) continue

      notifications.push({
        id: `solicitacao-${item.id}`,
        tone: approved ? 'success' : canceled ? 'warning' : 'danger',
        decisionLabel: approved ? 'Aprovada' : canceled ? 'Cancelada' : 'Recusada',
        title: approved
          ? 'Solicitação aprovada'
          : canceled
            ? 'Solicitação cancelada'
            : 'Solicitação recusada',
        description: item.mensagem,
        context: `Solicitação · #${requestId.slice(0, 8)}`,
        icon: approved ? CheckCircle2 : XCircle,
        to: `/viagens/solicitacoes/${encodeURIComponent(requestId)}`,
        action: 'Ver solicitação',
        timestamp: item.criado_em,
      })
    }
  }

  for (const item of summary?.cnh.itens ?? []) {
    notifications.push({
      id: `cnh-${item.id}-${item.validade_cnh}-${item.severity}`,
      tone: item.severity === 'critica' ? 'danger' : 'warning',
      title: item.dias_restantes < 0 ? 'CNH vencida' : 'CNH próxima do vencimento',
      description: `A CNH de ${item.nome} tem validade até ${formatDate(item.validade_cnh.slice(0, 10))}.`,
      context: `Motorista · ${item.nome}`,
      icon: AlertTriangle,
      to:
        driversEnabled && user.permissoes.includes('motoristas:ler')
          ? `/motoristas/${encodeURIComponent(item.id)}`
          : undefined,
      action: 'Ver motorista',
    })
  }

  for (const item of summary?.manutencao.itens ?? []) {
    notifications.push({
      id: `manutencao-${item.id}-${item.quilometragem + item.km_restantes}-${item.severity}`,
      tone: item.severity === 'critica' ? 'danger' : 'warning',
      title: item.km_restantes <= 0 ? 'Revisão pendente' : 'Revisão próxima',
      description:
        item.km_restantes <= 0
          ? `O veículo atingiu o prazo de revisão por quilometragem (${formatDecimal(Math.abs(item.km_restantes))} km além do limite).`
          : `Restam ${formatDecimal(item.km_restantes)} km até a próxima revisão.`,
      context: `Veículo · ${item.placa} · ${formatDecimal(item.quilometragem)} km`,
      icon: Wrench,
      to: maintenanceEnabled
        ? `/manutencoes?placa=${encodeURIComponent(item.placa)}`
        : undefined,
      action: 'Ver manutenção',
    })
  }

  if (fuel.status === 'fulfilled') {
    for (const item of fuel.value.slice(0, 5)) {
      const query = new URLSearchParams({ periodo: month, registro: item.id })
      const vehicle =
        item.identificacao || item.modelo || item.placa || 'Veículo removido'
      notifications.push({
        id: `abastecimento-${item.id}`,
        tone: 'success',
        title: 'Abastecimento registrado',
        description: `${formatDecimal(Number(item.litros))} L de ${item.combustivel || 'combustível'} em ${vehicle}. Total de ${money(item.valor_total)}.`,
        context: [item.motorista_nome, item.posto].filter(Boolean).join(' · '),
        icon: Fuel,
        to: `/abastecimentos?${query}`,
        action: 'Ver abastecimento',
        timestamp: item.data_abastecimento,
      })
    }
  }

  return {
    notifications: tripDecisionsOnly
      ? notifications
      : notifications.sort((a, b) => severity[a.tone].order - severity[b.tone].order),
    tripDecisionsOnly,
    storageKey: `sivof:notificacoes:lidas:${user.id}`,
    updatedAt: new Date().toISOString(),
    hasPartialError:
      alerts.status === 'rejected' ||
      fuel.status === 'rejected' ||
      persisted.status === 'rejected',
  }
}

interface PersistedNotification {
  id: string
  mensagem: string
  criado_em: string
}

export type NotificationData = Awaited<ReturnType<typeof loadNotifications>>

export type NotificationFeedResult = AsyncResult<NotificationData | null>

export interface NotificationOutletContext {
  result: NotificationFeedResult
  readIds: ReadonlySet<string>
  markAsRead: (ids: string[]) => void
}
