import { useCallback, useState } from 'react'
import { Car, Clock, Info } from 'lucide-react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { BackLink } from '@/components/BackLink/BackLink'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ButtonLink } from '@/components/ButtonLink'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { PageHeader } from '@/components/PageHeader'
import { Pagination, TABLE_PAGE_SIZE } from '@/components/Pagination'
import { SelectField, type SelectOption } from '@/components/SelectField'
import { StateMessage } from '@/components/StateMessage'
import { TextField } from '@/components/TextField'
import { Toolbar } from '@/components/Toolbar'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import type { AppLayoutContext } from '@/layouts/AppLayout/AppLayout'
import { listPendingRequests } from '@/pages/requests/services/requestApi'
import {
  listSvoRequests,
  svoAssignmentPath,
  svoDetailsPath,
  type SvoStatusFilter,
} from '@/pages/requests/atendimento-svo/services/svoApi'
import { svoAssignmentExamples } from '../../atendimento-svo/data/svoExamples'
import {
  formatPendingCount,
  getRequestCode,
  sortPendingRequests,
} from '@/pages/requests/utils/tripsPanelRules'
import { formatShortDateTime, normalizeText } from '@/utils/format'
import styles from './SolicitacoesPendentesPage.module.scss'

interface RequestCardData {
  code: string
  important: boolean
  schedule: string
  neededAt?: string
  fields: [label: string, value: string][]
  searchValues?: string[]
  detailsPath: string
  assignmentPath?: string
}

const SVO_STATUS_OPTIONS: SelectOption<SvoStatusFilter>[] = [
  { value: 'Registrada', label: 'Pendentes' },
  { value: 'Agendada', label: 'Agendadas' },
  { value: 'Em deslocamento', label: 'Em deslocamento' },
  { value: 'Em andamento', label: 'Em andamento' },
  { value: 'Finalizada', label: 'Finalizadas' },
  { value: 'Cancelada', label: 'Canceladas' },
  { value: 'Recusada', label: 'Recusadas' },
  { value: 'todas', label: 'Todos os status' },
]

const svoExamples: RequestCardData[] = svoAssignmentExamples.map((example) => ({
  code: `#${example.code}`,
  important: false,
  schedule: formatShortDateTime(example.registeredAt),
  neededAt: example.registeredAt,
  fields: [
    ['Endereço da remoção', example.origin],
    ['Status', 'Pendente'],
  ],
  searchValues: Object.values(example.formValues),
  detailsPath: svoDetailsPath(example.id),
  assignmentPath: svoAssignmentPath(example.id),
}))

function RequestFields({ fields }: { fields: RequestCardData['fields'] }) {
  return (
    <dl className={styles.fields}>
      {fields.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function RequestCard({ row, isSvo }: { row: RequestCardData; isSvo: boolean }) {
  return (
    <article className={styles.card} data-important={row.important || undefined}>
      <header className={styles.cardHeader}>
        <div className={styles.cardTitle}>
          <h2>Descrição da Solicitação {row.code}</h2>
          {row.important && <Badge variant="danger">Importante</Badge>}
        </div>
        <span className={styles.schedule}>
          <Clock size={15} aria-hidden="true" />
          {row.neededAt ? (
            <time dateTime={row.neededAt}>{row.schedule}</time>
          ) : (
            row.schedule
          )}
        </span>
      </header>

      <RequestFields fields={row.fields} />

      <div className={styles.actions}>
        {row.assignmentPath && (
          <ButtonLink
            variant={isSvo ? 'success' : 'primary-outline'}
            to={row.assignmentPath}
            aria-label={
              isSvo
                ? `Analisar solicitação ${row.code}`
                : `Atribuir veículo e motorista à solicitação ${row.code}`
            }
            iconStart={<Car size={16} />}
          >
            {isSvo ? 'Analisar solicitação' : 'Atribuir'}
          </ButtonLink>
        )}
        <ButtonLink
          variant="secondary"
          to={row.detailsPath}
          aria-label={`Ver detalhes da solicitação ${row.code}`}
          iconStart={<Info size={16} />}
        >
          Ver detalhes
        </ButtonLink>
      </div>
    </article>
  )
}

export default function SolicitacoesPendentesPage() {
  const [params, setParams] = useSearchParams()
  const isSvo = params.get('tipo') === 'SVO'
  const permissions = useOutletContext<AppLayoutContext | null>()?.user?.permissoes ?? []
  const statusParam = params.get('status')
  const status =
    SVO_STATUS_OPTIONS.find((option) => option.value === statusParam)?.value ??
    'Registrada'
  const isPending = !isSvo || status === 'Registrada'
  const title = isSvo
    ? `Solicitações SVO${isPending ? ' Pendentes' : ''}`
    : 'Solicitações Pendentes'
  useDocumentTitle(title)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [showExamples, setShowExamples] = useState(() => params.get('exemplos') === '1')
  const load = useCallback(
    () =>
      isSvo
        ? listSvoRequests(page, TABLE_PAGE_SIZE, status)
        : listPendingRequests(page, TABLE_PAGE_SIZE),
    [isSvo, page, status],
  )
  const result = useAsync(load)
  if (result.status === 'loading' && !isSvo)
    return <PageSkeleton layout="pendingRequests" label="Carregando solicitações" />

  const data = result.status === 'success' ? result.data : null
  const showingExamples = Boolean(
    isSvo && isPending && data && (data.total === 0 || showExamples),
  )
  const pendingRows = data?.dados ?? []
  const cards: RequestCardData[] = showingExamples
    ? svoExamples
    : (isSvo ? pendingRows : sortPendingRequests(pendingRows, 'importantes')).map(
        (row) => ({
          code: getRequestCode(row.id),
          important: row.flag_urgencia,
          schedule: formatShortDateTime(row.data_necessidade),
          neededAt: row.data_necessidade,
          detailsPath: isSvo
            ? svoDetailsPath(row.id)
            : `/viagens/solicitacoes/${encodeURIComponent(row.id)}`,
          assignmentPath: isSvo
            ? row.status === 'Registrada'
              ? svoDetailsPath(row.id)
              : undefined
            : `/viagens/solicitacoes/${encodeURIComponent(row.id)}/atribuir`,
          fields: isSvo
            ? [
                ['Endereço da remoção', row.origem || 'Não informado'],
                ['Origem do chamado', row.setor_nome || 'SVO'],
                ['Status', row.status],
              ]
            : [
                ['Solicitante', row.solicitante_nome || 'Não informado'],
                ['Categoria', row.categoria],
                ['Setor', row.setor_nome || 'Não informado'],
              ],
        }),
      )
  const term = normalizeText(search.replace(/^#/, ''))
  const rows = cards.filter((row) =>
    normalizeText(
      [
        row.code,
        row.detailsPath,
        ...row.fields.map(([, value]) => value),
        ...(row.searchValues ?? []),
      ].join(' '),
    ).includes(term),
  )
  const total = showingExamples ? svoExamples.length : (data?.total ?? 0)
  const currentPage = showingExamples ? 1 : (data?.pagina ?? 1)
  const totalPages = showingExamples
    ? 1
    : Math.max(1, Math.ceil(total / (data?.limite || TABLE_PAGE_SIZE)))
  const important = cards.filter((row) => row.important).length

  function goToPage(target: number) {
    setSearch('')
    setPage(target)
  }

  function changeStatus(next: SvoStatusFilter) {
    goToPage(1)
    setShowExamples(false)
    const updated = new URLSearchParams(params)
    if (next === 'Registrada') updated.delete('status')
    else updated.set('status', next)
    updated.delete('exemplos')
    setParams(updated, { replace: true })
  }

  return (
    <section className={styles.page}>
      <PageHeader
        title={title}
        subtitle={
          isPending
            ? 'Analise as novas solicitações e atribua veículos e motoristas.'
            : 'Consulte a situação dos atendimentos SVO.'
        }
        breadcrumb={
          (!isSvo || permissions.includes('viagens:gerenciar')) && (
            <BackLink to="/viagens" showWhenInSidebar>
              Voltar para o Painel de Viagens
            </BackLink>
          )
        }
      />
      {(isSvo || data) && (
        <div className={styles.filterBar}>
          {data && (
            <div className={styles.counts}>
              <Badge variant={isPending ? 'warning' : 'info'}>
                {isPending
                  ? formatPendingCount(total)
                  : `${total} ${total === 1 ? 'atendimento' : 'atendimentos'}`}
              </Badge>
              {important > 0 && (
                <Badge variant="danger">
                  {important} {important === 1 ? 'importante' : 'importantes'}
                  {totalPages > 1 && ' nesta página'}
                </Badge>
              )}
              {showingExamples && <Badge variant="info">Demonstração</Badge>}
            </div>
          )}
          <Toolbar className={styles.search} label="Filtrar solicitações">
            <TextField
              type="search"
              label="Buscar nesta página"
              isLabelHidden
              placeholder="Buscar solicitação..."
              value={search}
              onChange={setSearch}
            />
          </Toolbar>
          {isSvo && (
            <SelectField
              className={styles.status}
              label="Status do atendimento SVO"
              isLabelHidden
              value={status}
              options={SVO_STATUS_OPTIONS}
              onChange={changeStatus}
            />
          )}
          {isSvo && isPending && data && data.total > 0 && (
            <Button
              variant="secondary"
              onClick={() => {
                setSearch('')
                setShowExamples(!showExamples)
              }}
            >
              {showingExamples ? 'Ver solicitações reais' : 'Ver exemplos'}
            </Button>
          )}
        </div>
      )}
      {result.status === 'loading' && (
        <PageSkeleton layout="pendingRequests" label="Carregando solicitações" />
      )}
      {result.status === 'error' && (
        <StateMessage
          title="Não foi possível carregar as solicitações"
          variant="error"
          description={
            result.error instanceof Error ? result.error.message : 'Tente novamente.'
          }
          action={<Button onClick={result.reload}>Tentar novamente</Button>}
        />
      )}
      {data && (
        <>
          {data.total === 0 && showingExamples && (
            <p className={styles.note}>Nenhuma solicitação SVO pendente.</p>
          )}
          {rows.length ? (
            <div className={styles.cards}>
              {rows.map((row) => (
                <RequestCard key={row.detailsPath} row={row} isSvo={isSvo} />
              ))}
            </div>
          ) : (
            <StateMessage
              title={
                total === 0
                  ? isPending
                    ? 'Nenhuma solicitação pendente.'
                    : 'Nenhum atendimento SVO encontrado para este filtro.'
                  : 'Nenhuma solicitação encontrada nesta página.'
              }
            />
          )}
          <Pagination
            itemLabel="solicitações"
            shownCount={rows.length}
            totalCount={total}
            currentPage={currentPage}
            totalPages={totalPages}
            hasPrevious={currentPage > 1}
            hasNext={currentPage < totalPages}
            onPrevious={() => goToPage(currentPage - 1)}
            onNext={() => goToPage(currentPage + 1)}
          />
        </>
      )}
    </section>
  )
}
