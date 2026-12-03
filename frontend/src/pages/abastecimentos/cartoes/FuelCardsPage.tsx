import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Alert } from '@/components/Alert'
import { BackLink } from '@/components/BackLink/BackLink'
import { Button } from '@/components/Button'
import { Card } from '@/components/Card'
import { CheckboxField } from '@/components/CheckboxField'
import { DataTable, TablePanel, type DataTableColumn } from '@/components/DataTable'
import { PageHeader } from '@/components/PageHeader'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { Pagination, TABLE_PAGE_SIZE } from '@/components/Pagination'
import { StateMessage } from '@/components/StateMessage'
import { TextField } from '@/components/TextField'
import { Toolbar } from '@/components/Toolbar'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { api } from '@/service/api'
import { fuelService, money } from '../services/fuelService'
import styles from './FuelCardsPage.module.scss'

type Vehicle = { id: string; placa: string; modelo: string }
type FuelCard = {
  id: string
  numero_cartao: string
  limite_mensal: string | null
  gasto_mes: string
  veiculos: Vehicle[]
}

const endpoint = '/abastecimentos/cartoes'
const load = async () => {
  const [cards, { veiculos }] = await Promise.all([
    api<{ message: FuelCard[] }>(endpoint),
    fuelService.options(),
  ])
  return { cards: cards.message, vehicles: veiculos }
}

function FuelCardForm({
  card,
  vehicles,
  onCancel,
  onSaved,
}: {
  card: FuelCard | null
  vehicles: Vehicle[]
  onCancel: () => void
  onSaved: () => void
}) {
  const [code, setCode] = useState(card?.numero_cartao ?? '')
  const [limit, setLimit] = useState(card?.limite_mensal?.replace('.', ',') ?? '')
  const [linked, setLinked] = useState(() => new Set(card?.veiculos.map(({ id }) => id)))
  const [vehicleSearch, setVehicleSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const vehicleOptions = new Map(
    [...(card?.veiculos ?? []), ...vehicles].map((v) => [v.id, v]),
  )
  const matching = [...vehicleOptions.values()].filter((vehicle) =>
    `${vehicle.modelo} ${vehicle.placa}`
      .toLocaleLowerCase('pt-BR')
      .includes(vehicleSearch.trim().toLocaleLowerCase('pt-BR')),
  )

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const amount = Number(limit.replace(',', '.'))
    if (!/^\d{1,10}([,.]\d{1,2})?$/.test(limit.trim()) || amount <= 0) {
      setError('Informe um limite mensal maior que zero, com até duas casas decimais.')
      return
    }
    if (!linked.size) {
      setError('Selecione pelo menos um veículo.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await api(card ? `${endpoint}/${encodeURIComponent(card.id)}` : endpoint, {
        method: card ? 'PUT' : 'POST',
        body: JSON.stringify({
          numero_cartao: code.trim(),
          limite_mensal: amount,
          veiculo_ids: [...linked],
        }),
      })
      onSaved()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Não foi possível salvar o cartão.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title={card ? 'Editar cartão' : 'Novo cartão'}>
      <form className={styles.form} onSubmit={submit} aria-busy={saving}>
        {error && <Alert variant="danger">{error}</Alert>}
        <div className={styles.fields}>
          <TextField
            label="Identificação interna *"
            placeholder="Ex.: FROTA-001"
            maxLength={50}
            required
            value={code}
            onChange={setCode}
          />
          <TextField
            label="Limite mensal (R$) *"
            placeholder="Ex.: 1500,00"
            inputMode="decimal"
            required
            value={limit}
            onChange={setLimit}
          />
        </div>
        <fieldset className={styles.vehicles}>
          <legend>Veículos vinculados *</legend>
          <p className={styles.hint}>
            Os abastecimentos com este cartão somam no mesmo limite mensal.
          </p>
          <TextField
            label="Buscar veículo"
            placeholder="Modelo ou placa"
            value={vehicleSearch}
            onChange={setVehicleSearch}
          />
          <div className={styles.options}>
            {matching.map((vehicle) => (
              <CheckboxField
                key={vehicle.id}
                variant="plain"
                appearance="rounded"
                label={`${vehicle.placa} · ${vehicle.modelo}`}
                checked={linked.has(vehicle.id)}
                onChange={(enabled) =>
                  setLinked((current) => {
                    const next = new Set(current)
                    if (enabled) next.add(vehicle.id)
                    else next.delete(vehicle.id)
                    return next
                  })
                }
              />
            ))}
            {!matching.length && (
              <p className={styles.hint}>Nenhum veículo encontrado.</p>
            )}
          </div>
          <p className={styles.hint} aria-live="polite">
            {linked.size}{' '}
            {linked.size === 1 ? 'veículo selecionado' : 'veículos selecionados'}
          </p>
        </fieldset>
        <div className={styles.actions}>
          <Button variant="secondary" disabled={saving} onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={saving}>
            {card ? 'Salvar cartão' : 'Cadastrar cartão'}
          </Button>
        </div>
      </form>
    </Card>
  )
}

export function FuelCardsPage() {
  useDocumentTitle('Cartões de abastecimento')
  const [editing, setEditing] = useState<FuelCard | null | undefined>(undefined)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const request = useAsync(load, { keepPreviousData: true })
  if (request.status === 'loading')
    return <PageSkeleton layout="fuel" label="Carregando cartões" />
  if (request.status === 'error')
    return (
      <StateMessage
        variant="error"
        title="Não foi possível carregar os cartões"
        description={request.error instanceof Error ? request.error.message : undefined}
        action={<Button onClick={request.reload}>Tentar novamente</Button>}
      />
    )

  const rows = request.data.cards.filter(({ numero_cartao, veiculos }) =>
    [numero_cartao, ...veiculos.flatMap(({ placa, modelo }) => [placa, modelo])].some(
      (value) =>
        value
          .toLocaleLowerCase('pt-BR')
          .includes(search.trim().toLocaleLowerCase('pt-BR')),
    ),
  )
  const totalPages = Math.max(1, Math.ceil(rows.length / TABLE_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visible = rows.slice(
    (currentPage - 1) * TABLE_PAGE_SIZE,
    currentPage * TABLE_PAGE_SIZE,
  )
  const columns: DataTableColumn<FuelCard>[] = [
    {
      key: 'id',
      header: 'Cartão',
      isPrimary: true,
      isRowHeader: true,
      render: (card) => card.numero_cartao,
    },
    {
      key: 'vehicles',
      header: 'Veículos vinculados',
      minWidth: 10,
      render: (card) => card.veiculos.map(({ placa }) => placa).join(', ') || '—',
    },
    {
      key: 'limit',
      header: 'Limite mensal',
      keepTogether: true,
      render: (card) =>
        card.limite_mensal === null ? 'A definir' : money(card.limite_mensal),
    },
    {
      key: 'spent',
      header: 'Gasto no mês',
      keepTogether: true,
      render: (card) => money(card.gasto_mes),
    },
    {
      key: 'actions',
      header: 'Ações',
      render: (card) => (
        <Button
          variant="secondary"
          aria-label={`Editar cartão ${card.numero_cartao}`}
          onClick={() => setEditing(card)}
        >
          Editar
        </Button>
      ),
    },
  ]

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <PageHeader
          title="Cartões de abastecimento"
          subtitle="Gerencie os cartões, seus veículos e os limites mensais."
          breadcrumb={
            <BackLink to="/abastecimentos">Voltar para Abastecimentos</BackLink>
          }
        />
        {editing === undefined && (
          <Button iconStart={<Plus size={16} />} onClick={() => setEditing(null)}>
            Cadastrar cartão
          </Button>
        )}
      </div>
      {editing !== undefined && (
        <FuelCardForm
          key={editing?.id ?? 'novo'}
          card={editing}
          vehicles={request.data.vehicles}
          onCancel={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined)
            request.reload()
          }}
        />
      )}
      <Toolbar label="Filtros de cartões de abastecimento">
        <TextField
          label="Buscar cartão"
          placeholder="Identificação, modelo ou placa"
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
        />
      </Toolbar>
      <TablePanel
        title="Cartões cadastrados"
        recordCount={rows.length}
        footer={
          <Pagination
            itemLabel="cartões"
            shownCount={visible.length}
            totalCount={rows.length}
            currentPage={currentPage}
            totalPages={totalPages}
            hasPrevious={currentPage > 1}
            hasNext={currentPage < totalPages}
            onPrevious={() => setPage(currentPage - 1)}
            onNext={() => setPage(currentPage + 1)}
          />
        }
      >
        {visible.length ? (
          <DataTable
            caption="Cartões cadastrados"
            columns={columns}
            rows={visible}
            getRowKey={(card) => card.id}
          />
        ) : (
          <StateMessage title="Nenhum cartão encontrado" />
        )}
      </TablePanel>
    </div>
  )
}
