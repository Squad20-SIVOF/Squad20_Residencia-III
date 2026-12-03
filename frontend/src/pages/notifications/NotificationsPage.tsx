import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useOutletContext } from 'react-router-dom'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ButtonLink } from '@/components/ButtonLink'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { PageHeader } from '@/components/PageHeader'
import { StateMessage } from '@/components/StateMessage'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatShortDateTime, formatTime } from '@/utils/format'
import {
  severity,
  type NotificationData,
  type NotificationOutletContext,
} from './notificationFeed'
import styles from './NotificationsPage.module.scss'

function NotificationsContent({
  data,
  readIds,
  markAsRead,
  onRetry,
}: {
  data: NotificationData
  readIds: NotificationOutletContext['readIds']
  markAsRead: NotificationOutletContext['markAsRead']
  onRetry: () => void
}) {
  const { notifications, updatedAt, hasPartialError, tripDecisionsOnly, svoPendingOnly } =
    data
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const unread = notifications.filter((item) => !readIds.has(item.id))
  const pendingAlerts = unread.filter(
    (item) => !item.statusLabel && item.tone !== 'success',
  ).length
  const visible = filter === 'all' ? notifications : unread

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <PageHeader
          title="Notificações"
          subtitle={
            svoPendingOnly
              ? 'Acompanhe os atendimentos SVO que aguardam análise.'
              : tripDecisionsOnly
                ? 'Acompanhe as aprovações e recusas das suas solicitações de viagem.'
                : 'Acompanhe os alertas e as atividades importantes da sua frota.'
          }
        />
        <Button
          variant="secondary"
          onClick={() => markAsRead(unread.map(({ id }) => id))}
          disabled={!unread.length}
        >
          Marcar todas como lidas
        </Button>
      </div>

      {pendingAlerts > 0 && (
        <div className={styles.alert}>
          <AlertTriangle size={20} aria-hidden="true" />
          <div>
            <strong>
              {pendingAlerts === 1
                ? '1 alerta precisa da sua atenção'
                : `${pendingAlerts} alertas precisam da sua atenção`}
            </strong>
            <p>Priorize a regularização das pendências de CNH e revisão da frota.</p>
          </div>
        </div>
      )}

      {hasPartialError && (
        <StateMessage
          variant="error"
          title="Não foi possível carregar todas as notificações."
          action={
            <Button variant="secondary" onClick={onRetry}>
              Tentar novamente
            </Button>
          }
        />
      )}

      <section className={styles.feed} aria-label="Lista de notificações">
        <div className={styles.toolbar}>
          <fieldset className={styles.filters} aria-label="Filtrar notificações">
            <Button
              variant="secondary"
              aria-pressed={filter === 'all'}
              onClick={() => setFilter('all')}
            >
              Todas ({notifications.length})
            </Button>
            <Button
              variant="secondary"
              aria-pressed={filter === 'unread'}
              onClick={() => setFilter('unread')}
            >
              Não lidas ({unread.length})
            </Button>
          </fieldset>
          <span>
            {tripDecisionsOnly || svoPendingOnly
              ? 'Mais recentes primeiro'
              : 'Prioridade primeiro'}
          </span>
        </div>

        <div className={styles.list}>
          {visible.length === 0 ? (
            <StateMessage
              title={
                filter === 'unread'
                  ? 'Nenhuma notificação não lida.'
                  : 'Nenhuma notificação encontrada.'
              }
            />
          ) : (
            visible.map((item) => {
              const isRead = readIds.has(item.id)
              const Icon = item.icon

              return (
                <article className={styles.notification} key={item.id}>
                  <span className={styles.icon} data-tone={item.tone} aria-hidden="true">
                    <Icon size={21} />
                  </span>
                  <div className={styles.content}>
                    <h2>{item.title}</h2>
                    <p>{item.description}</p>
                    {item.context && <p className={styles.context}>{item.context}</p>}
                  </div>
                  <div className={styles.status}>
                    <Badge variant={item.tone}>
                      {item.statusLabel ?? severity[item.tone].label}
                    </Badge>
                    {isRead ? (
                      <span>Lida</span>
                    ) : (
                      <button
                        type="button"
                        className={styles.unread}
                        aria-label={`Marcar como lida: ${item.title} — ${item.context}`}
                        onClick={() => markAsRead([item.id])}
                      >
                        Não lida
                      </button>
                    )}
                    {item.timestamp && (
                      <time dateTime={item.timestamp}>
                        {formatShortDateTime(item.timestamp)}
                      </time>
                    )}
                  </div>
                  {item.to && (
                    <ButtonLink
                      className={styles.action}
                      variant="secondary"
                      to={item.to}
                      onClick={() => markAsRead([item.id])}
                    >
                      {item.action}
                    </ButtonLink>
                  )}
                </article>
              )
            })
          )}
        </div>
      </section>

      <footer className={styles.footer}>
        <span aria-live="polite">
          {notifications.length}{' '}
          {notifications.length === 1 ? 'notificação' : 'notificações'} · {unread.length}{' '}
          {unread.length === 1 ? 'não lida' : 'não lidas'}
        </span>
        <span>
          Atualizado às <time dateTime={updatedAt}>{formatTime(updatedAt)}</time>
        </span>
      </footer>
    </div>
  )
}

export function NotificationsPage() {
  useDocumentTitle('Notificações')
  const { result, readIds, markAsRead } = useOutletContext<NotificationOutletContext>()

  if (result.status === 'loading')
    return <PageSkeleton layout="notifications" label="Carregando notificações" />
  if (result.status === 'error') {
    return (
      <StateMessage
        variant="error"
        title="Não foi possível carregar as notificações"
        action={
          <Button variant="secondary" onClick={result.reload}>
            Tentar novamente
          </Button>
        }
      />
    )
  }
  if (!result.data) {
    return (
      <div className={styles.page}>
        <PageHeader title="Notificações" />
        <StateMessage title="Nenhuma notificação encontrada." />
      </div>
    )
  }
  return (
    <NotificationsContent
      key={result.data.storageKey}
      data={result.data}
      readIds={readIds}
      markAsRead={markAsRead}
      onRetry={result.reload}
    />
  )
}
