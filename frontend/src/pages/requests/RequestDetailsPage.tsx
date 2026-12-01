import { useCallback, useState, type FormEvent } from 'react'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { Link, useParams } from 'react-router-dom'
import { Button } from '@/components/Button'
import { Badge } from '@/components/Badge'
import { ButtonLink } from '@/components/ButtonLink'
import { Card } from '@/components/Card'
import { CheckboxField } from '@/components/CheckboxField'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { TextAreaField } from '@/components/TextAreaField'
import { StateMessage } from '@/components/StateMessage'
import { RouteMap } from './components/RouteMap'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSessionUser } from '@/layouts/AppLayout/useSessionUser'
import { useCanAssignTrip } from './hooks/useCanAssignTrip'
import {
  cancelRequest,
  rejectRequest,
  getRequestDetails,
  updateRequest,
  type RequestDetails,
} from './services/requestApi'
import { getRequestOptions } from './services/requestService'
import type { RequestOptions } from './types'
import styles from './RequestDetailsPage.module.scss'

const dateTime = (value: string) => new Date(value).toLocaleString('pt-BR')
function localDateTime(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}
function minimumDateTime() {
  const minimum = new Date()
  minimum.setSeconds(0, 0)
  minimum.setMinutes(minimum.getMinutes() + 1)
  return localDateTime(minimum)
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
  const [category, setCategory] = useState(request.categoria)
  const [neededAt, setNeededAt] = useState(localDateTime(request.data_necessidade))
  const [urgent, setUrgent] = useState(request.flag_urgencia)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [options, setOptions] = useState<RequestOptions | null>(null)
  const [optionsLoading, setOptionsLoading] = useState(false)
  const [optionsError, setOptionsError] = useState('')

  const loadOptions = useCallback(async () => {
    setOptionsLoading(true)
    setOptionsError('')
    try {
      setOptions(await getRequestOptions())
    } catch (cause) {
      setOptionsError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível carregar categorias disponíveis.',
      )
    } finally {
      setOptionsLoading(false)
    }
  }, [])

  function beginEditing() {
    setEditing(true)
    setCancelling(false)
    setRejecting(false)
    setError('')
    if (!options && !optionsLoading) void loadOptions()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    if (!cancelling && !rejecting) {
      const requestedAt = new Date(neededAt).getTime()
      if (!Number.isFinite(requestedAt) || requestedAt < Date.now()) {
        setError('A data e o horário de necessidade não podem estar no passado.')
        return
      }
    }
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
    <Card className={styles.card} title="Ações da solicitação">
      {error && <p role="alert">{error}</p>}
      <div className={styles.actions}>
        {request.pode_editar && (
          <Button variant="secondary" disabled={saving} onClick={beginEditing}>
            Editar solicitação
          </Button>
        )}
        {request.pode_cancelar && (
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
      </div>
      {canDecide && request.status === 'Pendente' && (
        <Button
          variant="danger"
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
              {optionsLoading && <output>Carregando opções...</output>}
              {optionsError && (
                <div>
                  <p role="alert">{optionsError}</p>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void loadOptions()}
                    disabled={optionsLoading || saving}
                  >
                    Tentar novamente
                  </Button>
                </div>
              )}
              {options && (
                <SelectField
                  label="Categoria"
                  value={category}
                  options={options.categorias.map((item) => ({
                    value: item.codigo,
                    label: item.nome,
                  }))}
                  placeholder="Selecione..."
                  onChange={setCategory}
                  required
                  disabled={saving}
                />
              )}
              <TextField
                label="Data e horário de necessidade"
                type="datetime-local"
                value={neededAt}
                min={minimumDateTime()}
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
            </>
          )}
          <div className={styles.actions}>
            <Button
              type="submit"
              variant={cancelling || rejecting ? 'danger' : 'primary'}
              isLoading={saving}
              disabled={
                cancelling || rejecting
                  ? !reason.trim()
                  : !options ||
                    optionsLoading ||
                    !!optionsError ||
                    !category.trim() ||
                    !neededAt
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
  const user = useSessionUser()
  const { id = '' } = useParams()
  const backPath = user?.permissoes.includes('viagens:gerenciar')
    ? '/viagens/solicitacoes'
    : '/viagens/minhas-solicitacoes'
  const isSectorReader = user?.permissoes.includes('solicitacoes:ler-setor')
  const load = useCallback(() => getRequestDetails(id), [id])
  const result = useAsync(load)
  const assignmentPermission = useCanAssignTrip()
  const canAssign = assignmentPermission.status === 'success' && assignmentPermission.data
  if (!user || result.status === 'loading' || assignmentPermission.status === 'loading')
    return <PageSkeleton layout="requestDetails" label="Carregando solicitação" />

  return (
    <section className={styles.page}>
      <Link to={backPath} className={styles.back}>
        {user.permissoes.includes('viagens:gerenciar')
          ? '← Voltar para solicitações pendentes'
          : isSectorReader
            ? '← Voltar para solicitações do setor'
            : '← Voltar para minhas solicitações'}
      </Link>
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
      {result.status === 'success' && (
        <>
          <header className={styles.header}>
            <div>
              <h1>Detalhes da Solicitação #{result.data.id.slice(0, 8)}</h1>
              <p>Solicitada em {dateTime(result.data.criado_em)}</p>
            </div>
            <Badge variant="info">{result.data.status}</Badge>
            {canAssign && result.data.status === 'Pendente' && (
              <ButtonLink to={`/viagens/solicitacoes/${encodeURIComponent(id)}/atribuir`}>
                Atribuir veículo e motorista
              </ButtonLink>
            )}
          </header>
          {result.data.rota && (
            <section className={styles.mapSection}>
              <RouteMap
                className={styles.map}
                label="Rota real calculada entre a origem e o destino"
                points={result.data.rota.geometria.coordinates.map(([lng, lat]) => ({
                  lat,
                  lng,
                }))}
              />
              <p>
                {(result.data.rota.distancia_m / 1000).toLocaleString('pt-BR', {
                  maximumFractionDigits: 1,
                })}{' '}
                km · {Math.ceil(result.data.rota.duracao_s / 60)} min estimados ·{' '}
                {result.data.rota.provedor}
              </p>
            </section>
          )}
          <div className={styles.grid}>
            <Card title="Solicitação" className={styles.card}>
              <dl>
                <dt>Identificador</dt>
                <dd>{result.data.id}</dd>
                <dt>Categoria</dt>
                <dd>{result.data.categoria}</dd>
                <dt>Necessidade</dt>
                <dd>{dateTime(result.data.data_necessidade)}</dd>
                {result.data.data_retorno_prevista && (
                  <>
                    <dt>Retorno previsto</dt>
                    <dd>{dateTime(result.data.data_retorno_prevista)}</dd>
                  </>
                )}
                {result.data.origem && (
                  <>
                    <dt>Origem</dt>
                    <dd>{result.data.origem}</dd>
                  </>
                )}
                {result.data.destino && (
                  <>
                    <dt>Destino</dt>
                    <dd>{result.data.destino}</dd>
                  </>
                )}
                {result.data.motivo_recusa && (
                  <>
                    <dt>Recusa</dt>
                    <dd>{result.data.motivo_recusa}</dd>
                  </>
                )}
                <dt>Urgência</dt>
                <dd>{result.data.flag_urgencia ? 'Urgente' : 'Normal'}</dd>
                {result.data.motivo_cancelamento && (
                  <>
                    <dt>Cancelamento</dt>
                    <dd>{result.data.motivo_cancelamento}</dd>
                  </>
                )}
              </dl>
            </Card>
            <Card title="Solicitante" className={styles.card}>
              <dl>
                <dt>Nome</dt>
                <dd>{result.data.solicitante_nome || 'Não informado'}</dd>
                <dt>Setor</dt>
                <dd>{result.data.setor_nome || 'Não informado'}</dd>
              </dl>
              {!result.data.origem && !result.data.destino && (
                <p>Trajeto não informado nesta solicitação.</p>
              )}
            </Card>
            <Card title="Histórico de status" className={styles.card}>
              {result.data.historico.length ? (
                <ol className={styles.history}>
                  {result.data.historico.map((entry) => (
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
                <p>Nenhuma mudança de status registrada.</p>
              )}
            </Card>
            <RequestActions
              key={result.data.id}
              request={result.data}
              reload={result.reload}
              canDecide={canAssign}
            />
          </div>
        </>
      )}
    </section>
  )
}
