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
}

export async function loadNotifications(
  user: SessionUser,
  fuelEnabled: boolean,
  driversEnabled: boolean,
  maintenanceEnabled: boolean,
) {
  const now = new Date()
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const [alerts, fuel, persisted] = await Promise.allSettled([
    user.permissoes.includes('manutencoes:ler')
      ? getAlertSummary()
      : Promise.resolve(null),
    fuelEnabled && user.permissoes.includes('abastecimentos:ler')
      ? fuelService.list(monthRange(month))
      : Promise.resolve([]),
    user.permissoes.includes('notificacoes:ler')
      ? api<{ message: PersistedNotification[] }>('/notification')
      : Promise.resolve({ message: [] as PersistedNotification[] }),
  ])
  if (
    alerts.status === 'rejected' &&
    fuel.status === 'rejected' &&
    persisted.status === 'rejected'
  )
    throw alerts.reason
  const summary = alerts.status === 'fulfilled' ? alerts.value : null
  const notifications: Notification[] = []
  const requestPermission = user.permissoes.some((permission) =>
    [
      'solicitacoes:gerenciar',
      'solicitacoes:ler-proprias',
      'solicitacoes:ler-setor',
    ].includes(permission),
  )
  const canManageRequests =
    user.permissoes.includes('solicitacoes:gerenciar') &&
    user.permissoes.includes('viagens:gerenciar')

  if (persisted.status === 'fulfilled' && requestPermission) {
    for (const item of persisted.value.message) {
      const requestId = item.mensagem.match(
        /solicitação #([0-9a-f]{8}-[0-9a-f-]{27})/i,
      )?.[1]
      const approved = /foi aprovada/i.test(item.mensagem)
      const canceled = /foi cancelada/i.test(item.mensagem)
      const rejected = /foi recusada/i.test(item.mensagem)
      if (!approved && !canceled && !rejected) continue

      notifications.push({
        id: `solicitacao-${item.id}`,
        tone: approved ? 'success' : canceled ? 'warning' : 'danger',
        title: approved
          ? 'Solicitação aprovada'
          : canceled
            ? 'Solicitação cancelada'
            : 'Solicitação recusada',
        description: item.mensagem,
        context: requestId ? `Solicitação · ${requestId}` : 'Solicitação de viagem',
        icon: approved ? CheckCircle2 : XCircle,
        to: requestId
          ? canManageRequests
            ? `/viagens/solicitacoes/${encodeURIComponent(requestId)}`
            : '/viagens/minhas-solicitacoes'
          : undefined,
        action: canManageRequests ? 'Ver solicitação' : 'Ver minhas solicitações',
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
    notifications: notifications.sort(
      (a, b) => severity[a.tone].order - severity[b.tone].order,
    ),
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
