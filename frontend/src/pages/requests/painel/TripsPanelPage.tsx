import { useId } from 'react'
import { SvoPublicLinkPanel } from '../atendimento-svo/formulario/SvoPublicLinkPanel'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { useFeatureFlag } from '@/features/feature-flags/useFeatureFlags'
import { Button } from '@/components/Button'
import { ButtonLink } from '@/components/ButtonLink'
import { PageHeader } from '@/components/PageHeader'
import { StateMessage } from '@/components/StateMessage'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSessionUser } from '@/layouts/AppLayout/useSessionUser'
import { PendingRequestsCard } from '../components/PendingRequestsCard'
import { QuickActionCard } from '../components/QuickActionCard'
import type { QuickActionCardProps } from '../components/QuickActionCard'
import { TrackedTripCard } from '../components/TrackedTripCard'
import { listPendingRequests } from '../services/requestApi'
import { listSvoRequests } from '@/pages/requests/atendimento-svo/services/svoApi'
import { listTrackedTrips } from '../monitoramento/services/trackedTripService'
import { formatTripCount } from '../utils/tripsPanelRules'
import { canManageRequests, canManageSvo } from '../utils/requestPermissions'
import styles from './TripsPanelPage.module.scss'

// O Painel mostra só as primeiras pendentes; a paginação fica em "Ver todas".
const loadPendingRequests = () => listPendingRequests(1)
const loadPendingSvoRequests = () => listSvoRequests(1)

const QUICK_ACTIONS: (QuickActionCardProps & {
  permission?: string
  hasAccess?: (permissions: string[]) => boolean
})[] = [
  {
    icon: 'car',
    title: 'Solicitar Veículo',
    description: 'Reserve um veículo oficial para o seu setor.',
    linkLabel: 'Nova solicitação',
    to: '/viagens/solicitar',
    permission: 'solicitacoes:criar',
  },
  {
    icon: 'route',
    title: 'Mapa de Rotas',
    description: 'Acompanhe viagens e ocorrências da frota.',
    linkLabel: 'Acessar mapa',
  },
  {
    icon: 'document',
    title: 'Novo Atendimento SVO',
    description: 'Registre a verificação de óbito e a remoção.',
    linkLabel: 'Iniciar atendimento',
    to: '/viagens/atendimento-svo',
    permission: 'svo:registrar',
  },
  {
    icon: 'route',
    title: 'Compartilhamento de viagens',
    description: 'Organize solicitações compatíveis em uma única viagem.',
    linkLabel: 'Gerenciar compartilhamentos',
    to: '/viagens/compartilhamento',
    hasAccess: canManageRequests,
  },
]

function PendingRequests({ type }: { type?: 'SVO' }) {
  const result = useAsync(type === 'SVO' ? loadPendingSvoRequests : loadPendingRequests)
  return <PendingRequestsCard result={result} type={type} />
}

/** Entrada do módulo Viagens (`/viagens`): atalhos, solicitações pendentes e rotas em andamento. */
export function TripsPanelPage() {
  const monitoringEnabled = useFeatureFlag('gestor_route_monitoring')
  const detailsEnabled = useFeatureFlag('gestor_route_details')
  useDocumentTitle('Painel de Viagens')
  const quickActionsId = useId()
  const tripsId = useId()
  const user = useSessionUser()
  const trips = useAsync(listTrackedTrips)

  if (!user || trips.status === 'loading')
    return <PageSkeleton layout="trips" label="Carregando painel de viagens" />

  const permissions = user.permissoes
  const showInstitutionalQueue = canManageRequests(permissions)
  const showSvoQueue =
    canManageSvo(permissions) &&
    (!showInstitutionalQueue || permissions.includes('usuarios:gerenciar-perfis'))
  const renderTrips = () => {
    if (trips.status === 'error') {
      return (
        <StateMessage
          variant="error"
          title="Não foi possível carregar as viagens em acompanhamento."
          action={
            <Button variant="secondary" onClick={trips.reload}>
              Tentar novamente
            </Button>
          }
        />
      )
    }

    if (trips.data.length === 0) {
      return <StateMessage title="Nenhuma viagem em acompanhamento." />
    }

    return (
      <ul className={styles.tripList}>
        {trips.data.map((trip) => (
          <li key={trip.id}>
            <TrackedTripCard
              trip={trip}
              to={
                detailsEnabled
                  ? `/viagens/monitoramento/${encodeURIComponent(trip.id)}`
                  : monitoringEnabled
                    ? '/viagens/monitoramento'
                    : undefined
              }
            />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className={styles.page}>
      <PageHeader
        className={styles.header}
        title="Painel de Viagens"
        subtitle="Gerencie solicitações, acompanhe rotas e inicie novos atendimentos de viagens."
      />

      <section className={styles.section} aria-labelledby={quickActionsId}>
        <h2 id={quickActionsId} className={styles.sectionTitle}>
          Ações Rápidas
        </h2>
        <div className={styles.quickActions}>
          {QUICK_ACTIONS.filter(
            (action) =>
              (!action.permission || permissions.includes(action.permission)) &&
              (!action.hasAccess || action.hasAccess(permissions)),
          ).map((action) => (
            <QuickActionCard
              key={action.title}
              {...(action.title === 'Mapa de Rotas' && monitoringEnabled
                ? { ...action, to: '/viagens/monitoramento' }
                : action)}
            />
          ))}
        </div>
      </section>

      {permissions.includes('viagens:gerenciar') && <SvoPublicLinkPanel />}
      {showInstitutionalQueue && <PendingRequests />}
      {showSvoQueue && <PendingRequests type="SVO" />}

      <section className={styles.section} aria-labelledby={tripsId}>
        <div className={styles.sectionHeader}>
          <div className={styles.titleRow}>
            <h2 id={tripsId} className={styles.sectionTitle}>
              Viagens em acompanhamento
            </h2>
            {trips.status === 'success' && (
              <span className={styles.count}>{formatTripCount(trips.data.length)}</span>
            )}
          </div>
          {monitoringEnabled ? (
            <ButtonLink to="/viagens/monitoramento" variant="secondary">
              Abrir mapa de rotas
            </ButtonLink>
          ) : (
            <Button variant="secondary" disabled>
              Abrir mapa de rotas · Em breve
            </Button>
          )}
        </div>
        {renderTrips()}
      </section>
    </div>
  )
}
