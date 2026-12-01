import { useCallback, useMemo, useState } from 'react'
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
  type ReportFilters,
  type ReportKind,
  type ReportRow,
} from './reportService'
import styles from './RelatoriosPage.module.scss'

const kinds: { name: ReportKind; subtitle: string; icon: typeof Route }[] = [
  {
    name: 'Viagens',
    subtitle: 'Viagens finalizadas e quilômetros registrados',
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
    subtitle: 'Viagens finalizadas e quilômetros por motorista',
    icon: Users,
  },
  {
    name: 'Vistorias',
    subtitle: 'Itens do checklist atual dos veículos',
    icon: ClipboardCheck,
  },
]
const periods = ['Este mês', 'Mês anterior', 'Últimos 3 meses', 'Este ano']
const initial: ReportFilters = { period: 'Este mês', kind: 'Viagens' }
const number = (value: number | string | null | undefined) =>
  value == null ? '—' : formatDecimal(Number(value))
const currency = (value: number | string | null | undefined) =>
  value == null
    ? '—'
    : Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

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
  const [draft, setDraft] = useState(initial)
  const [filters, setFilters] = useState(initial)
  const [entity, setEntity] = useState('Todos')
  const [page, setPage] = useState(1)
  const [message, setMessage] = useState('')
  const load = useCallback(() => getReport(filters), [filters])
  const result = useAsync(load)
  const rows = useMemo(() => {
    if (result.status !== 'success') return []
    return entity === 'Todos'
      ? result.data
      : result.data.filter((row) => row.entidade_id === entity)
  }, [entity, result])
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

  function downloadCsv(exportRows: ReportRow[], kind: ReportKind) {
    const csv = [
      ['Veículo/Motorista', 'Registros', 'Km', 'Litros', 'Custo'],
      ...exportRows.map((row) => [
        row.entidade,
        String(row.registros),
        String(row.quilometros ?? ''),
        String(row.litros ?? ''),
        String(row.custo ?? ''),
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
    void getReport({ kind, period: filters.period })
      .then((data) => downloadCsv(data, kind))
      .catch(() => setMessage('Não foi possível carregar os dados para exportação.'))
  }

  function exportPdf(kind: ReportKind) {
    if (kind === filters.kind) {
      window.print()
      return
    }
    setDraft((current) => ({ ...current, kind }))
    setFilters((current) => ({ ...current, kind }))
    setEntity('Todos')
    setMessage(`Prévia de ${kind} carregada. Selecione PDF novamente para imprimir.`)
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
          setFilters(draft)
          setEntity('Todos')
          setPage(1)
        }}
      >
        <SelectField
          label="Período"
          value={draft.period}
          options={periods.map((value) => ({ value, label: value }))}
          onChange={(period) => setDraft((current) => ({ ...current, period }))}
        />
        <SelectField<ReportKind>
          label="Tipo de Relatório"
          value={draft.kind}
          options={kinds.map(({ name }) => ({ value: name, label: name }))}
          onChange={(kind) => setDraft((current) => ({ ...current, kind }))}
        />
        <SelectField
          label="Veículo/Motorista"
          value={entity}
          options={[
            { value: 'Todos', label: 'Todos' },
            ...(result.status === 'success'
              ? result.data.map((row) => ({
                  value: row.entidade_id,
                  label: row.entidade,
                }))
              : []),
          ]}
          onChange={setEntity}
        />
        <Button type="submit" iconStart={<FileDown size={16} />}>
          Gerar Relatório
        </Button>
      </Toolbar>

      <div className={styles.columns}>
        <section className={styles.catalog} aria-labelledby="report-types-title">
          <h2 id="report-types-title">Tipos de Relatório</h2>
          <div className={styles.list}>
            {kinds.map(({ name, subtitle, icon: Icon }) => (
              <article className={styles.report} key={name}>
                <span className={styles.reportIcon} aria-hidden="true">
                  <Icon size={19} />
                </span>
                <div className={styles.reportText}>
                  <h3>Relatório de {name}</h3>
                  <p>{subtitle}</p>
                </div>
                <div className={styles.export}>
                  <Button
                    variant="secondary"
                    className={styles.pdf}
                    onClick={() => exportPdf(name)}
                    aria-label={`Exportar relatório de ${name} em PDF`}
                  >
                    PDF
                  </Button>
                  <Button
                    className={styles.excel}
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
          <div className={styles.preview}>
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
                  {rows.length === 0 && (
                    <p>Sem dados registrados para o período selecionado.</p>
                  )}
                </figure>
                <DataTable
                  className={styles.previewTable}
                  caption="Dados do relatório"
                  rows={pageRows}
                  columns={COLUMNS}
                  getRowKey={(row) => row.entidade_id}
                />
                <div className={styles.previewPagination}>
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
              </>
            )}
          </div>
        </section>
      </div>
      <output className={styles.notice}>{message}</output>
    </div>
  )
}
