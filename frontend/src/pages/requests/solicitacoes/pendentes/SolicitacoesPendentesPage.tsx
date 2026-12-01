import { useCallback, useState } from 'react'
import { Car, Check, Clock, Info, X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { BackLink } from '@/components/BackLink/BackLink'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ButtonLink } from '@/components/ButtonLink'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { PageHeader } from '@/components/PageHeader'
import { Pagination, TABLE_PAGE_SIZE } from '@/components/Pagination'
import { StateMessage } from '@/components/StateMessage'
import { TextField } from '@/components/TextField'
import { Toolbar } from '@/components/Toolbar'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { listPendingRequests } from '@/pages/requests/services/requestApi'
import {
  listSvoRequests,
  svoAssignmentPath,
  svoDetailsPath,
} from '@/pages/requests/atendimento-svo/services/svoApi'
import { svoAssignmentExamples } from '../../atendimento-svo/data/svoExamples'
import {
  formatPendingCount,
  getRequestCode,
  sortPendingRequests,
} from '@/pages/requests/utils/tripsPanelRules'
import { formatShortDateTime, normalizeText } from '@/utils/format'
import styles from './SolicitacoesPendentesPage.module.scss'
import layout from '@/pages/requests/components/TripDetailsLayout.module.scss'

interface RequestCardData {
  code: string
  important: boolean
  schedule: string
  neededAt?: string
  fields: [label: string, value: string][]
  searchValues?: string[]
  detailsPath: string
  assignmentPath: string
}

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
        {isSvo && (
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
        <ButtonLink
          variant="secondary"
          className={layout.assign}
          to={row.assignmentPath}
          aria-label={`Atribuir veículo e motorista à solicitação ${row.code}`}
          iconStart={<Car size={16} />}
        >
          Atribuir
        </ButtonLink>
        <ButtonLink
          variant="secondary"
          to={row.detailsPath}
          className={layout.neutral}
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
  const [params] = useSearchParams()
  const type = params.get('tipo') === 'SVO' ? 'SVO' : undefined
  const title = type ? 'Solicitações SVO Pendentes' : 'Solicitações Pendentes'
  useDocumentTitle(title)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [showExamples, setShowExamples] = useState(() => params.get('exemplos') === '1')
  const load = useCallback(
    () =>
      type
        ? listSvoRequests(page, TABLE_PAGE_SIZE)
        : listPendingRequests(page, TABLE_PAGE_SIZE),
    [page, type],
  )
  const result = useAsync(load)
  if (result.status === 'loading')
    return <PageSkeleton layout="pendingRequests" label="Carregando solicitações" />

  const data = result.status === 'success' ? result.data : null
  const showingExamples = Boolean(type && data && (data.total === 0 || showExamples))
  const pendingRows = data?.dados ?? []
  const cards: RequestCardData[] = showingExamples
    ? svoExamples
    : (type ? pendingRows : sortPendingRequests(pendingRows, 'importantes')).map(
        (row) => ({
          code: getRequestCode(row.id),
          important: row.flag_urgencia,
          schedule: formatShortDateTime(row.data_necessidade),
          neededAt: row.data_necessidade,
          detailsPath: type
            ? svoDetailsPath(row.id)
            : `/viagens/solicitacoes/${encodeURIComponent(row.id)}`,
          assignmentPath: type
            ? svoAssignmentPath(row.id)
            : `/viagens/solicitacoes/${encodeURIComponent(row.id)}/atribuir`,
          fields: type
            ? [
                ['Endereço da remoção', row.origem || 'Não informado'],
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

  return (
    <section className={styles.page}>
      <PageHeader
        title={title}
        subtitle="Analise as novas solicitações e atribua veículos e motoristas."
        breadcrumb={<BackLink to="/viagens">Voltar para o Painel de Viagens</BackLink>}
      />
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
          <div className={styles.filterBar}>
            <div className={styles.counts}>
              <Badge variant="warning">{formatPendingCount(total)}</Badge>
              {important > 0 && (
                <Badge variant="danger">
                  {important} {important === 1 ? 'importante' : 'importantes'}
                  {totalPages > 1 && ' nesta página'}
                </Badge>
              )}
              {showingExamples && <Badge variant="info">Demonstração</Badge>}
            </div>
            <Toolbar className={styles.search} label="Filtrar solicitações pendentes">
              <TextField
                type="search"
                label="Buscar nesta página"
                isLabelHidden
                placeholder="Buscar solicitação..."
                value={search}
                onChange={setSearch}
              />
            </Toolbar>
            {type && data.total > 0 && (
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
          {data.total === 0 && showingExamples && (
            <p className={styles.note}>
              {type
                ? 'Nenhuma solicitação SVO pendente.'
                : 'Nenhuma solicitação pendente.'}
            </p>
          )}
          {rows.length ? (
            <div className={styles.cards}>
              {rows.map((row) => (
                <RequestCard key={row.detailsPath} row={row} isSvo={Boolean(type)} />
              ))}
            </div>
          ) : (
            <StateMessage
              title={
                total === 0
                  ? 'Nenhuma solicitação pendente.'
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
