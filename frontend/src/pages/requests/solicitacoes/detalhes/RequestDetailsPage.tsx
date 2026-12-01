import { useCallback, useState, type FormEvent } from 'react'
import { ArrowLeft, Car, Check, Pencil, X } from 'lucide-react'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { useParams } from 'react-router-dom'
import { BackLink } from '@/components/BackLink/BackLink'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Badge } from '@/components/Badge'
import { ButtonLink } from '@/components/ButtonLink'
import { Card } from '@/components/Card'
import { CheckboxField } from '@/components/CheckboxField'
import { PageHeader } from '@/components/PageHeader'
import { TextField } from '@/components/TextField'
import { StateMessage } from '@/components/StateMessage'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useCanAssignTrip } from '../../hooks/useCanAssignTrip'
import { TripRoutePreview } from '../../components/TrackedTripMap'
import type { GeoPoint } from '../../utils/routeGeometry'
import {
  getRequestDetails,
  updateRequest,
  type RequestDetails,
} from '../../services/requestApi'
import styles from './RequestDetailsPage.module.scss'
import layout from '../../components/TripDetailsLayout.module.scss'

const dateTime = (value: string) => new Date(value).toLocaleString('pt-BR')
const EMPTY_ROUTE: GeoPoint[] = []

function getRoutePoints(request: RequestDetails, destination: string | undefined) {
  const points = request.trajeto
  if (
    !destination ||
    !Array.isArray(points) ||
    points.length < 2 ||
    !points.every(
      (point) =>
        point &&
        Number.isFinite(point.lat) &&
        Math.abs(point.lat) <= 90 &&
        Number.isFinite(point.lng) &&
        Math.abs(point.lng) <= 180,
    )
  )
    return EMPTY_ROUTE

  return points
}

function localDateTime(value: string) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}

function RequestActions({
  request,
  reload,
}: {
  request: RequestDetails
  reload: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [category, setCategory] = useState(request.categoria)
  const [neededAt, setNeededAt] = useState(localDateTime(request.data_necessidade))
  const [urgent, setUrgent] = useState(request.flag_urgencia)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await updateRequest(request.id, {
        categoria: category.trim(),
        flag_urgencia: urgent,
        data_necessidade: new Date(neededAt).toISOString(),
      })
      reload()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Não foi possível salvar a solicitação.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Ações da solicitação" className={layout.wide}>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        {request.status === 'Pendente' && (
          <>
            <Button
              variant="secondary"
              className={layout.positive}
              iconStart={<Check size={16} />}
              disabled
            >
              Aprovar
            </Button>
            <Button
              variant="secondary"
              className={layout.negative}
              iconStart={<X size={16} />}
              disabled
            >
              Recusar
            </Button>
          </>
        )}
        {request.pode_editar && (
          <Button
            variant="secondary"
            className={layout.neutral}
            iconStart={<Pencil size={16} />}
            disabled={saving}
            onClick={() => {
              setEditing(true)
              setError('')
            }}
          >
            Editar solicitação
          </Button>
        )}
      </div>
      {editing && (
        <form className={styles.editForm} onSubmit={submit}>
          <TextField
            label="Categoria"
            value={category}
            onChange={setCategory}
            required
            maxLength={50}
            disabled={saving}
          />
          <TextField
            label="Data e horário de necessidade"
            type="datetime-local"
            value={neededAt}
            onChange={setNeededAt}
            required
            disabled={saving}
          />
          <CheckboxField
            label="Solicitação urgente"
            variant="plain"
            checked={urgent}
            onChange={setUrgent}
            disabled={saving}
          />
          <div className={styles.actions}>
            <Button
              type="submit"
              variant="secondary"
              className={layout.positive}
              iconStart={<Check size={16} />}
              isLoading={saving}
              disabled={!category.trim() || !neededAt}
            >
              Salvar alterações
            </Button>
            <Button
              variant="secondary"
              className={layout.neutral}
              iconStart={<ArrowLeft size={16} />}
              disabled={saving}
              onClick={() => setEditing(false)}
            >
              Voltar sem salvar
            </Button>
          </div>
        </form>
      )}
      {request.status === 'Pendente' && (
        <p className={styles.note}>Aprovação e recusa ainda indisponíveis.</p>
      )}
    </Card>
  )
}

export function RequestDetailsPage() {
  useDocumentTitle('Detalhes da solicitação')
  const { id = '' } = useParams()
  const load = useCallback(() => getRequestDetails(id), [id])
  const result = useAsync(load)
  const assignmentPermission = useCanAssignTrip()
  const canAssign = assignmentPermission.status === 'success' && assignmentPermission.data
  if (result.status === 'loading' || assignmentPermission.status === 'loading')
    return <PageSkeleton layout="requestDetails" label="Carregando solicitação" />

  const request = result.status === 'success' ? result.data : null
  const origin = request?.origem?.trim()
  const destination = request?.destino?.trim()
  const points = request ? getRoutePoints(request, destination) : EMPTY_ROUTE
  const title = request
    ? `Detalhes da Solicitação #${request.id.slice(0, 8)}`
    : 'Detalhes da Solicitação'

  return (
    <div className={layout.page}>
      <PageHeader
        className={layout.header}
        title={title}
        subtitle={request ? `Solicitada em ${dateTime(request.criado_em)}` : undefined}
        breadcrumb={
          <BackLink to="/viagens/solicitacoes">
            Voltar para solicitações pendentes
          </BackLink>
        }
      />
      {result.status === 'error' && (
        <StateMessage
          variant="error"
          title="Não foi possível carregar a solicitação"
          description={
            result.error instanceof Error ? result.error.message : 'Tente novamente.'
          }
          action={<Button onClick={result.reload}>Tentar novamente</Button>}
        />
      )}
      {request && (
        <>
          <div>
            <Badge
              variant={
                request.status === 'Pendente'
                  ? 'warning'
                  : request.status === 'Cancelada'
                    ? 'danger'
                    : 'info'
              }
            >
              {request.status}
            </Badge>
          </div>
          <TripRoutePreview
            origin={origin || 'Não definida'}
            destination={destination || 'Não definido'}
            points={points}
            mapLabel="Mapa da solicitação"
            className={layout.map}
            notice={
              !destination ? (
                <Alert variant="warning">
                  O destino da solicitação não foi definido.
                </Alert>
              ) : points.length === 0 ? (
                <Alert>As coordenadas do trajeto não foram informadas.</Alert>
              ) : undefined
            }
          />
          <section
            className={`${layout.cards} ${layout.structured}`}
            aria-label="Informações da solicitação"
          >
            <Card title="Rota">
              <dl className={layout.details}>
                <div className={layout.fullField}>
                  <dt>Origem</dt>
                  <dd>{origin || 'Não definida'}</dd>
                </div>
                <div className={layout.fullField}>
                  <dt>Destino</dt>
                  <dd>{destination || 'Não definido'}</dd>
                </div>
              </dl>
            </Card>
            <Card title="Solicitante">
              <dl className={layout.details}>
                <div>
                  <dt>Nome</dt>
                  <dd>{request.solicitante_nome || 'Não informado'}</dd>
                </div>
                <div>
                  <dt>Setor</dt>
                  <dd>{request.setor_nome || 'Não informado'}</dd>
                </div>
              </dl>
            </Card>
            <Card title="Detalhes da carga">
              <p className={`${styles.note} ${layout.callout}`}>
                Dados da carga não informados.
              </p>
            </Card>
            <Card
              title="Veículo atribuído"
              className={layout.assignment}
              action={
                canAssign && (
                  <ButtonLink
                    variant="secondary"
                    className={layout.assign}
                    to={`/viagens/solicitacoes/${encodeURIComponent(id)}/atribuir`}
                    aria-label="Atribuir veículo e motorista"
                    iconStart={<Car size={16} />}
                  >
                    Atribuir
                  </ButtonLink>
                )
              }
            >
              <p className={`${styles.note} ${layout.callout}`}>
                Veículo e motorista não informados.
              </p>
            </Card>
            <Card title="Solicitação">
              <dl className={layout.details}>
                <div className={layout.fullField}>
                  <dt>Identificador</dt>
                  <dd>{request.id}</dd>
                </div>
                <div>
                  <dt>Categoria</dt>
                  <dd>{request.categoria}</dd>
                </div>
                <div>
                  <dt>Necessidade</dt>
                  <dd>{dateTime(request.data_necessidade)}</dd>
                </div>
                <div>
                  <dt>Urgência</dt>
                  <dd>{request.flag_urgencia ? 'Urgente' : 'Normal'}</dd>
                </div>
                {request.motivo_cancelamento && (
                  <div className={`${layout.fullField} ${layout.callout}`}>
                    <dt>Cancelamento</dt>
                    <dd>{request.motivo_cancelamento}</dd>
                  </div>
                )}
              </dl>
            </Card>
            <Card title="Histórico de status">
              {request.historico.length ? (
                <ol className={styles.history}>
                  {request.historico.map((entry) => (
                    <li key={entry.id}>
                      <strong>
                        {entry.status_anterior ? `${entry.status_anterior} → ` : ''}
                        {entry.status_novo}
                      </strong>
                      <time dateTime={entry.data_hora}>{dateTime(entry.data_hora)}</time>
                      {entry.motivo && <p>{entry.motivo}</p>}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className={`${styles.note} ${layout.callout}`}>
                  Nenhuma mudança de status registrada.
                </p>
              )}
            </Card>
            {(request.status === 'Pendente' || request.pode_editar) && (
              <RequestActions key={request.id} request={request} reload={result.reload} />
            )}
          </section>
        </>
      )}
    </div>
  )
}
