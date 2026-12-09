import { useCallback, useEffect, useRef, useState } from 'react'
import { ClipboardCheck, FileDown, Fuel, Route, Users, Wrench } from 'lucide-react'
import { Button } from '@/components/Button'
import { PageHeader } from '@/components/PageHeader'
import { Pagination, TABLE_PAGE_SIZE } from '@/components/Pagination'
import { SelectField } from '@/components/SelectField'
import { Toolbar } from '@/components/Toolbar'
import { DataTable, type DataTableColumn } from '@/components/DataTable'
import { StateMessage } from '@/components/StateMessage'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDecimal } from '@/utils/format'
import {
  getReport,
  reportPeriods,
  type ReportFilters,
  type ReportKind,
  type ReportRow,
} from './reportService'
import styles from './RelatoriosPage.module.scss'

const kinds: { name: ReportKind; subtitle: string; icon: typeof Route }[] = [
  {
    name: 'Viagens',
    subtitle: 'Viagens agendadas, em andamento e concluídas por veículo',
    icon: Route,
  },
  {
    name: 'Manutenção',
    subtitle: 'Serviços e custos registrados por veículo',
    icon: Wrench,
  },
  {
    name: 'Combustível',
    subtitle: 'Abastecimentos, litros e valores registrados',
    icon: Fuel,
  },
  {
    name: 'Motoristas',
    subtitle: 'Viagens e quilômetros das viagens concluídas por motorista',
    icon: Users,
  },
  {
    name: 'Vistorias',
    subtitle: 'Itens do checklist atual dos veículos',
    icon: ClipboardCheck,
  },
]
const initial: ReportFilters = { period: 'Este mês', kind: 'Viagens' }
const number = (value: number | string | null | undefined) =>
  value == null ? '—' : formatDecimal(Number(value))
const currency = (value: number | string | null | undefined) =>
  value == null
    ? '—'
    : Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const csvNumber = (value: number | string | null) => String(value ?? '').replace('.', ',')
const csvText = (value: string) => {
  const text = /^\s*[=+@-]/.test(value) ? `'${value}` : value
  return `"${text.replace(/"/g, '""')}"`
}

const COLUMNS: DataTableColumn<ReportRow>[] = [
  {
    key: 'entidade',
    header: 'Veículo/Motorista',
    isPrimary: true,
    keepTogether: true,
    render: (row) => row.entidade,
  },
  {
    key: 'registros',
    header: 'Registros',
    keepTogether: true,
    render: (row) => row.registros,
  },
  {
    key: 'quilometros',
    header: 'Km',
    keepTogether: true,
    render: (row) => number(row.quilometros),
  },
  {
    key: 'litros',
    header: 'Litros',
    keepTogether: true,
    render: (row) => number(row.litros),
  },
  {
    key: 'custo',
    header: 'Custo',
    keepTogether: true,
    render: (row) => currency(row.custo),
  },
]

export function RelatoriosPage() {
  useDocumentTitle('Relatórios')
  const [filters, setFilters] = useState(initial)
  const [entity, setEntity] = useState('Todos')
  const [page, setPage] = useState(1)
  const [message, setMessage] = useState('')
  const [printPending, setPrintPending] = useState(false)
  const previewTimer = useRef<number | undefined>(undefined)
  const cancelHoverPreview = useCallback(
    () => window.clearTimeout(previewTimer.current),
    [],
  )
  useEffect(() => cancelHoverPreview, [cancelHoverPreview])
  const load = useCallback(() => getReport(filters), [filters])
  const result = useAsync(load)
  const reportRows = result.status === 'success' ? result.data : []
  const rows =
    entity === 'Todos'
      ? reportRows
      : reportRows.filter((row) => row.entidade_id === entity)
  const totalPages = Math.max(1, Math.ceil(rows.length / TABLE_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageRows = rows.slice(
    (currentPage - 1) * TABLE_PAGE_SIZE,
    currentPage * TABLE_PAGE_SIZE,
  )
  const totals = rows.reduce(
    (sum, row) => ({
      registros: sum.registros + row.registros,
      km: sum.km + (row.quilometros ?? 0),
      litros: sum.litros + Number(row.litros ?? 0),
      custo: sum.custo + Number(row.custo ?? 0),
    }),
    { registros: 0, km: 0, litros: 0, custo: 0 },
  )
  const maxBar = Math.max(1, ...rows.map((row) => row.registros))

  useEffect(() => {
    if (!printPending || result.status === 'loading') return
    const frame = window.requestAnimationFrame(() => {
      if (result.status === 'error') {
        setMessage('Não foi possível carregar os dados para exportação.')
      } else if (rows.length === 0) {
        setMessage('Nenhum registro para exportar com os filtros selecionados.')
      } else {
        window.print()
      }
      setPrintPending(false)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [printPending, result.status, rows.length])

  function selectFilters(next: ReportFilters) {
    cancelHoverPreview()
    if (next.kind === filters.kind && next.period === filters.period) return
    setFilters(next)
    setEntity('Todos')
    setPage(1)
    setMessage('')
    setPrintPending(false)
  }

  function downloadCsv(exportRows: ReportRow[], kind: ReportKind) {
    if (exportRows.length === 0) {
      setMessage('Nenhum registro para exportar com os filtros selecionados.')
      return
    }
    const csv = [
      ['Veículo/Motorista', 'Registros', 'Km', 'Litros', 'Custo'],
      ...exportRows.map((row) => [
        csvText(row.entidade),
        String(row.registros),
        csvNumber(row.quilometros),
        csvNumber(row.litros),
        csvNumber(row.custo),
      ]),
    ]
      .map((row) => row.join(';'))
      .join('\r\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `relatorio-${kind.toLowerCase()}.csv`
    link.click()
    URL.revokeObjectURL(url)
    setMessage('Relatório exportado com os dados retornados pelo sistema.')
  }

  function exportCsv(kind: ReportKind = filters.kind) {
    if (kind === filters.kind && result.status === 'success') {
      downloadCsv(rows, kind)
      return
    }
    const exportEntity = kind === filters.kind ? entity : 'Todos'
    void getReport({ kind, period: filters.period })
      .then((data) =>
        downloadCsv(
          exportEntity === 'Todos'
            ? data
            : data.filter((row) => row.entidade_id === exportEntity),
          kind,
        ),
      )
      .catch(() => setMessage('Não foi possível carregar os dados para exportação.'))
  }

  function exportPdf(kind: ReportKind) {
    cancelHoverPreview()
    if (kind !== filters.kind) selectFilters({ ...filters, kind })
    setMessage('')
    setPrintPending(true)
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Exportação de Relatórios"
        subtitle="Consulte e exporte dados registrados no sistema"
      />
      <Toolbar
        className={styles.filters}
        label="Filtros do relatório"
        onSubmit={(event) => {
          event.preventDefault()
          setMessage('')
          result.reload()
        }}
      >
        <SelectField<ReportFilters['period']>
          label="Período"
          value={filters.period}
          options={reportPeriods.map((value) => ({ value, label: value }))}
          onChange={(period) => selectFilters({ ...filters, period })}
        />
        <SelectField<ReportKind>
          label="Tipo de Relatório"
          value={filters.kind}
          options={kinds.map(({ name }) => ({ value: name, label: name }))}
          onChange={(kind) => selectFilters({ ...filters, kind })}
        />
        <SelectField
          label="Veículo/Motorista"
          value={entity}
          options={[
            { value: 'Todos', label: 'Todos' },
            ...reportRows.map((row) => ({ value: row.entidade_id, label: row.entidade })),
          ]}
          onChange={(value) => {
            setEntity(value)
            setPage(1)
            setMessage('')
            setPrintPending(false)
          }}
        />
        <Button
          type="submit"
          isLoading={result.status === 'loading'}
          iconStart={<FileDown size={16} />}
        >
          Gerar Relatório
        </Button>
      </Toolbar>

      <div className={styles.columns}>
        <section className={styles.catalog} aria-labelledby="report-types-title">
          <h2 id="report-types-title">Tipos de Relatório</h2>
          <div className={styles.list}>
            {kinds.map(({ name, subtitle, icon: Icon }) => (
              <article
                className={styles.report}
                key={name}
                data-active={filters.kind === name || undefined}
                onPointerEnter={(event) => {
                  if (
                    event.pointerType !== 'mouse' ||
                    printPending ||
                    filters.kind === name
                  )
                    return
                  cancelHoverPreview()
                  previewTimer.current = window.setTimeout(
                    () => selectFilters({ ...filters, kind: name }),
                    160,
                  )
                }}
                onPointerLeave={cancelHoverPreview}
              >
                <span className={styles.reportIcon} aria-hidden="true">
                  <Icon size={19} />
                </span>
                <div className={styles.reportText}>
                  <h3>
                    <button
                      type="button"
                      className={styles.reportSelect}
                      aria-pressed={filters.kind === name}
                      onClick={() => selectFilters({ ...filters, kind: name })}
                    >
                      Relatório de {name}
                    </button>
                  </h3>
                  <p>{subtitle}</p>
                </div>
                <div className={styles.export}>
                  <Button
                    variant="danger-outline"
                    onClick={() => exportPdf(name)}
                    disabled={printPending}
                    aria-label={`Exportar relatório de ${name} em PDF`}
                  >
                    PDF
                  </Button>
                  <Button
                    variant="success"
                    onClick={() => exportCsv(name)}
                    aria-label={`Exportar relatório de ${name} para Excel (CSV)`}
                  >
                    Excel
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.previewOuter} aria-labelledby="report-preview-title">
          <h2 id="report-preview-title">Pré-visualização do Relatório</h2>
          <div
            className={styles.preview}
            key={filters.kind}
            aria-busy={result.status === 'loading'}
          >
            <h3>
              Relatório de {filters.kind} —{' '}
              {filters.kind === 'Vistorias' ? 'Checklist atual' : filters.period}
            </h3>
            {result.status === 'loading' && <p>Carregando dados do relatório…</p>}
            {result.status === 'error' && (
              <StateMessage
                variant="error"
                title="Não foi possível carregar o relatório"
                action={
                  <Button variant="secondary" onClick={result.reload}>
                    Tentar novamente
                  </Button>
                }
              />
            )}
            {result.status === 'success' && (
              <>
                <p>
                  Dados do sistema ·{' '}
                  {entity === 'Todos'
                    ? 'Todos'
                    : result.data.find((row) => row.entidade_id === entity)?.entidade}
                </p>
                <dl className={styles.indicators} aria-label="Indicadores do relatório">
                  <div>
                    <dt>
                      {filters.kind === 'Vistorias' ? 'Itens verificados' : 'Registros'}
                    </dt>
                    <dd>{totals.registros}</dd>
                  </div>
                  <div>
                    <dt>
                      {filters.kind === 'Combustível' ? 'Litros' : 'Km registrados'}
                    </dt>
                    <dd>
                      {filters.kind === 'Combustível'
                        ? number(totals.litros)
                        : ['Viagens', 'Motoristas'].includes(filters.kind)
                          ? number(totals.km)
                          : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>
                      {['Manutenção', 'Combustível'].includes(filters.kind)
                        ? 'Custo total'
                        : 'Dados financeiros'}
                    </dt>
                    <dd>
                      {['Manutenção', 'Combustível'].includes(filters.kind)
                        ? currency(totals.custo)
                        : '—'}
                    </dd>
                  </div>
                </dl>
                {rows.length ? (
                  <>
                    <figure
                      className={styles.chart}
                      aria-label="Registros por veículo ou motorista"
                    >
                      {rows.slice(0, 7).map((row) => (
                        <div
                          className={styles.bar}
                          key={row.entidade_id}
                          title={`${row.entidade}: ${row.registros} registros`}
                          style={{
                            height: `${Math.max(2, (row.registros / maxBar) * 100)}%`,
                          }}
                        />
                      ))}
                    </figure>
                    <div className={styles.previewOnScreen}>
                      <DataTable
                        className={styles.previewTable}
                        caption="Dados do relatório"
                        rows={pageRows}
                        columns={COLUMNS}
                        getRowKey={(row) => row.entidade_id}
                      />
                      <Pagination
                        itemLabel="registros"
                        shownCount={pageRows.length}
                        totalCount={rows.length}
                        currentPage={currentPage}
                        totalPages={totalPages}
                        hasPrevious={currentPage > 1}
                        hasNext={currentPage < totalPages}
                        onPrevious={() => setPage(currentPage - 1)}
                        onNext={() => setPage(currentPage + 1)}
                      />
                    </div>
                    <div className={styles.previewOnPrint}>
                      <DataTable
                        className={styles.previewTable}
                        caption="Dados do relatório"
                        rows={rows}
                        columns={COLUMNS}
                        getRowKey={(row) => row.entidade_id}
                      />
                    </div>
                  </>
                ) : (
                  <StateMessage
                    title={
                      filters.kind === 'Vistorias'
                        ? 'Nenhum checklist de vistoria registrado.'
                        : 'Sem dados registrados para o período selecionado.'
                    }
                  />
                )}
              </>
            )}
          </div>
        </section>
      </div>
      <output className={styles.notice}>{message}</output>
    </div>
  )
}
