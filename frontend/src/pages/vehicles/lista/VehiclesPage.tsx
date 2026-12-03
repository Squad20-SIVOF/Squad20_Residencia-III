import { currentUser } from '@/service/authService'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { deleteVehicle } from '../services/vehicleService'
import { Alert } from '@/components/Alert'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { VehicleForm } from '../formulario/VehicleForm'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { StateMessage } from '@/components/StateMessage'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { Pagination } from '@/components/Pagination'
import { VehicleStats } from '../components/VehicleStats'
import { VehicleTable } from '../components/VehicleTable'
import { VehicleToolbar } from '../components/VehicleToolbar'
import { useVehicleFilters } from '../hooks/useVehicleFilters'
import { useVehicles } from '../hooks/useVehicles'
import type { Vehicle } from '../types'
import { summarizeFleet } from '../utils/vehicleRules'
import styles from './VehiclesPage.module.scss'

// Divisão de código: a tela de detalhes só é baixada quando o usuário abre um veículo.
const VehicleDetailsPage = lazy(() =>
  import('../detalhes/VehicleDetailsPage').then((module) => ({
    default: module.VehicleDetailsPage,
  })),
)

const NO_VEHICLES: Vehicle[] = []

export function VehiclesPage() {
  useDocumentTitle('Veículos')
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null)
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null | undefined>(
    undefined,
  )
  const session = useAsync(currentUser)
  const canManage =
    session.status === 'success' && session.data.permissoes.includes('veiculos:gerenciar')
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const vehiclesRequest = useVehicles()
  async function confirmDelete() {
    if (!vehicleToDelete || deleting) return
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteVehicle(vehicleToDelete.id)
      setVehicleToDelete(null)
      vehiclesRequest.reload()
    } catch (cause) {
      setDeleteError(
        cause instanceof Error ? cause.message : 'Não foi possível excluir o veículo.',
      )
      setVehicleToDelete(null)
    } finally {
      setDeleting(false)
    }
  }
  const vehicles =
    vehiclesRequest.status === 'success' ? vehiclesRequest.data : NO_VEHICLES
  const filters = useVehicleFilters(vehicles)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const hasOpenedDetailsRef = useRef(false)

  const isLoading = vehiclesRequest.status === 'loading' || session.status === 'loading'

  // Ao voltar dos detalhes, leva o foco e a rolagem para o topo da lista.
  useEffect(() => {
    if (selectedVehicleId !== null) {
      hasOpenedDetailsRef.current = true
      return
    }
    if (!isLoading && editingVehicle === undefined && hasOpenedDetailsRef.current) {
      hasOpenedDetailsRef.current = false
      window.scrollTo({ top: 0 })
      headingRef.current?.focus()
    }
  }, [editingVehicle, isLoading, selectedVehicleId])

  function handleEdit(vehicle: Vehicle) {
    setEditingVehicle(vehicle)
  }

  function handleCreate() {
    setEditingVehicle(null)
  }

  if (editingVehicle !== undefined)
    return (
      <VehicleForm
        vehicle={editingVehicle}
        {...(selectedVehicleId !== null && {
          onBackToList: () => {
            setEditingVehicle(undefined)
            setSelectedVehicleId(null)
          },
        })}
        onCancel={() => setEditingVehicle(undefined)}
        onSave={() => {
          setEditingVehicle(undefined)
          setSelectedVehicleId(null)
          vehiclesRequest.reload()
        }}
      />
    )

  if (selectedVehicleId !== null) {
    return (
      <Suspense
        fallback={
          <PageSkeleton
            layout="vehicleDetails"
            label="Carregando detalhes do veículo..."
          />
        }
      >
        <VehicleDetailsPage
          vehicleId={selectedVehicleId}
          canManage={canManage}
          onEdit={handleEdit}
          onBack={() => setSelectedVehicleId(null)}
        />
      </Suspense>
    )
  }

  if (isLoading) return <PageSkeleton layout="vehicles" label="Carregando veículos..." />

  function renderListState() {
    if (vehiclesRequest.status === 'error') {
      return (
        <StateMessage
          variant="error"
          title="Não foi possível carregar os veículos."
          description="Verifique sua conexão e tente novamente."
          action={
            <Button variant="secondary" onClick={vehiclesRequest.reload}>
              Tentar novamente
            </Button>
          }
        />
      )
    }

    if (filters.filteredVehicles.length === 0) {
      const hasVehicles = vehicles.length > 0
      return (
        <StateMessage
          title={
            hasVehicles ? 'Nenhum veículo encontrado.' : 'Nenhum veículo cadastrado.'
          }
          description={
            hasVehicles
              ? 'Ajuste a busca ou os filtros para ver outros resultados.'
              : 'Cadastre o primeiro veículo da frota para começar.'
          }
        />
      )
    }

    return null
  }

  const listState = renderListState()
  const isLoaded = vehiclesRequest.status === 'success'

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
            Controle de Veículos
          </h1>
          <p className={styles.subtitle}>
            Cadastro, disponibilidade e situação operacional da frota
          </p>
        </div>
        {canManage && (
          <Button
            className={styles.createButton}
            onClick={handleCreate}
            iconStart={
              <svg viewBox="0 0 16 16" width="16" height="16">
                <path
                  d="M8 3v10M3 8h10"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            }
          >
            Cadastrar Novo
          </Button>
        )}
      </header>

      {isLoaded && <VehicleStats summary={summarizeFleet(vehicles)} />}

      <VehicleToolbar
        search={filters.search}
        status={filters.status}
        fleet={filters.fleet}
        onApply={filters.applyFilters}
      />

      {deleteError && <Alert variant="danger">{deleteError}</Alert>}
      <VehicleTable
        vehicles={filters.pageVehicles}
        {...(isLoaded ? { recordCount: filters.filteredVehicles.length } : {})}
        state={listState}
        onView={(vehicle) => setSelectedVehicleId(vehicle.id)}
        onEdit={handleEdit}
        onDelete={setVehicleToDelete}
        canManage={canManage}
        footer={
          !listState && (
            <Pagination
              itemLabel="veículos"
              shownCount={filters.pageVehicles.length}
              totalCount={filters.filteredVehicles.length}
              currentPage={filters.currentPage}
              totalPages={filters.totalPages}
              hasPrevious={filters.currentPage > 1}
              hasNext={filters.currentPage < filters.totalPages}
              onPrevious={filters.goToPreviousPage}
              onNext={filters.goToNextPage}
            />
          )
        }
      />
      <ConfirmDialog
        isOpen={vehicleToDelete !== null}
        title="Excluir veículo?"
        description={`Confirma a exclusão do veículo ${vehicleToDelete?.plate ?? ''}? O cadastro será removido da frota.`}
        confirmLabel={deleting ? 'Excluindo…' : 'Excluir'}
        isDestructive
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleting) setVehicleToDelete(null)
        }}
      />
    </div>
  )
}
