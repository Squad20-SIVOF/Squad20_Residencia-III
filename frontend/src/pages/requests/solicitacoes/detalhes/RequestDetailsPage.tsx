import { useCallback, useState, type FormEvent } from 'react'
import { Car, Check, Pencil, X } from 'lucide-react'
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
import { TextAreaField } from '@/components/TextAreaField'
import { SelectField, type SelectOption } from '@/components/SelectField'
import { useSessionUser } from '@/layouts/AppLayout/useSessionUser'
import { StateMessage } from '@/components/StateMessage'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useCanAssignTrip } from '../../hooks/useCanAssignTrip'
import { TripRoutePreview } from '../../components/TrackedTripMap'
import {
  cancelRequest,
  rejectRequest,
  getRequestDetails,
  updateRequest,
  type RequestDetails,
} from '../../services/requestApi'
import styles from './RequestDetailsPage.module.scss'
import layout from '../../components/TripDetailsLayout.module.scss'

const REQUEST_CATEGORY_OPTIONS: SelectOption<string>[] = [
  { value: 'administrativa', label: 'Administrativa' },
  { value: 'SVO', label: 'SVO' },
]

const dateTime = (value: string) => new Date(value).toLocaleString('pt-BR')
function localDateTime(value: string) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}

function RequestActions({
  request,
  reload,
  canDecide,
}: {
  request: RequestDetails
  reload: () => void
  canDecide: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [category, setCategory] = useState(() =>
    request.categoria.toLocaleLowerCase('pt-BR') === 'svo'
      ? 'SVO'
      : request.categoria.toLocaleLowerCase('pt-BR') === 'administrativa'
        ? 'administrativa'
        : '',
  )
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
      if (rejecting) await rejectRequest(request.id, reason)
      else if (cancelling) await cancelRequest(request.id, reason)
      else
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
    <Card className={layout.wide} title="Ações da solicitação">
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        {request.pode_editar && (
          <Button
            variant="secondary"
            className={layout.neutral}
            iconStart={<Pencil size={16} />}
            disabled={saving}
            onClick={() => {
              setEditing(true)
              setCancelling(false)
              setRejecting(false)
              setError('')
            }}
          >
            Editar solicitação
          </Button>
        )}
        {request.pode_cancelar && !canDecide && (
          <Button
            variant="danger"
            disabled={saving}
            onClick={() => {
              setCancelling(true)
              setEditing(false)
              setRejecting(false)
              setError('')
            }}
          >
            Cancelar solicitação
          </Button>
        )}
        {canDecide && request.status === 'Pendente' && (
          <ButtonLink
            to={'/viagens/solicitacoes/' + encodeURIComponent(request.id) + '/atribuir'}
            variant="secondary"
            className={layout.positive}
            iconStart={<Check size={16} />}
          >
            Aprovar
          </ButtonLink>
        )}
        {canDecide && request.status === 'Pendente' && (
          <Button
            variant="secondary"
            className={layout.negative}
            iconStart={<X size={16} />}
            disabled={saving}
            onClick={() => {
              setRejecting(true)
              setCancelling(false)
              setEditing(false)
              setError('')
            }}
          >
            Recusar solicitação
          </Button>
        )}
      </div>
      {(editing || cancelling || rejecting) && (
        <form className={styles.editForm} onSubmit={submit}>
          {cancelling || rejecting ? (
            <>
              <p>
                {rejecting
                  ? 'Informe o motivo da recusa.'
                  : 'Confirme o cancelamento informando o motivo. Viagens agendadas ou em deslocamento também serão canceladas.'}
              </p>
              <TextAreaField
                label={rejecting ? 'Motivo da recusa' : 'Motivo do cancelamento'}
                value={reason}
                onChange={setReason}
                required
                maxLength={500}
                disabled={saving}
              />
            </>
          ) : (
            <>
              <SelectField
                label="Categoria"
                value={category}
                options={REQUEST_CATEGORY_OPTIONS}
                placeholder="Selecione..."
                onChange={setCategory}
                required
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
                appearance="rounded"
                variant="plain"
                checked={urgent}
                onChange={setUrgent}
                disabled={saving}
              />
            </>
          )}
          <div className={styles.actions}>
            <Button
              type="submit"
              variant={cancelling || rejecting ? 'danger' : 'secondary'}
              className={cancelling || rejecting ? undefined : layout.positive}
              iconStart={cancelling || rejecting ? <X size={16} /> : <Check size={16} />}
              isLoading={saving}
              disabled={
                cancelling || rejecting ? !reason.trim() : !category.trim() || !neededAt
              }
            >
              {rejecting
                ? 'Confirmar recusa'
                : cancelling
                  ? 'Confirmar cancelamento'
                  : 'Salvar alterações'}
            </Button>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setEditing(false)
                setCancelling(false)
                setRejecting(false)
              }}
            >
              Voltar sem salvar
            </Button>
          </div>
        </form>
      )}
    </Card>
  )
}

export function RequestDetailsPage() {
  useDocumentTitle('Detalhes da solicitação')
  const { id = '' } = useParams()
  const user = useSessionUser()
  const managesTrips = user?.permissoes.includes('viagens:gerenciar')
  const sectorReader = user?.permissoes.includes('solicitacoes:ler-setor')
  const load = useCallback(() => getRequestDetails(id), [id])
  const result = useAsync(load)
  const assignmentPermission = useCanAssignTrip()
  const canAssign = assignmentPermission.status === 'success' && assignmentPermission.data
  if (result.status === 'loading' || assignmentPermission.status === 'loading')
    return <PageSkeleton layout="requestDetails" label="Carregando solicitação" />

  const request = result.status === 'success' ? result.data : null
  const origin = request?.rota?.origem_resolvida || request?.origem?.trim()
  const destination = request?.rota?.destino_resolvido || request?.destino?.trim()
  const points =
    request?.rota?.geometria.coordinates.map(([lng, lat]) => ({ lat, lng })) ?? []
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
          <BackLink
            to={managesTrips ? '/viagens/solicitacoes' : '/viagens/minhas-solicitacoes'}
          >
            {managesTrips
              ? 'Voltar para solicitações pendentes'
              : sectorReader
                ? 'Voltar para solicitações do setor'
                : 'Voltar para minhas solicitações'}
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
            remainingDistance={
              request.rota
                ? (request.rota.distancia_m / 1000).toLocaleString('pt-BR', {
                    maximumFractionDigits: 1,
                  }) +
                  ' km · ' +
                  Math.ceil(request.rota.duracao_s / 60) +
                  ' min · ' +
                  request.rota.provedor
                : undefined
            }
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
                canAssign &&
                request.status === 'Pendente' && (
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
                {request.data_retorno_prevista && (
                  <div>
                    <dt>Retorno previsto</dt>
                    <dd>{dateTime(request.data_retorno_prevista)}</dd>
                  </div>
                )}
                {request.motivo_recusa && (
                  <div className={layout.fullField}>
                    <dt>Recusa</dt>
                    <dd>{request.motivo_recusa}</dd>
                  </div>
                )}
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
            {((canAssign && request.status === 'Pendente') ||
              request.pode_editar ||
              (request.pode_cancelar && !canAssign)) && (
              <RequestActions
                key={request.id}
                request={request}
                reload={result.reload}
                canDecide={canAssign}
              />
            )}
          </section>
        </>
      )}
    </div>
  )
}
