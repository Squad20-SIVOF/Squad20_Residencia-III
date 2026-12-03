import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AppRoutes } from '@/App'
import type { Driver } from '@/pages/drivers/types'
import type { Vehicle } from '@/pages/vehicles/types'
import { api } from '@/service/api'
import { REDIRECT_DELAY_MS } from './AssignTripPage'
import {
  getAvailableDrivers,
  getActiveQrLinks,
  getAvailableVehicles,
  saveAssignment,
} from './services/assignmentService'

vi.mock('@/service/api', () => ({ api: vi.fn<typeof api>() }))

vi.mock('./services/assignmentService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/assignmentService')>()
  return {
    ...actual,
    getAvailableVehicles: vi.fn<typeof actual.getAvailableVehicles>(),
    getAvailableDrivers: vi.fn<typeof actual.getAvailableDrivers>(),
    getActiveQrLinks: vi.fn<typeof actual.getActiveQrLinks>(),
    saveAssignment: vi.fn<typeof actual.saveAssignment>(),
  }
})

vi.mock('@/components/RequireAuth/RequireAuth', async () => {
  const { Outlet } = await import('react-router-dom')
  return { RequireAuth: () => <Outlet /> }
})

const id = '11111111-1111-4111-8111-111111111111'
const ASSIGN_PATH = `/viagens/solicitacoes/${id}/atribuir`
const DETAILS_PATH = `/viagens/solicitacoes/${id}`

function vehicle(overrides: Partial<Vehicle>): Vehicle {
  return {
    id: 'v1',
    identification: 'SVO-05',
    brand: '',
    plate: 'QRS-3T45',
    model: 'Fiat Ducato',
    fuelType: 'Diesel',
    maxCapacity: 16,
    status: 'ativo',
    mileageKm: 0,
    fleet: 'Assistencial',
    nextInspection: '',
    ...overrides,
  }
}

function driver(overrides: Partial<Driver>): Driver {
  return {
    id: 'd1',
    name: 'João da Silva',
    cpf: '529.982.247-25',
    phone: '',
    email: '',
    cnh: '01234567890',
    cnhCategory: 'D',
    cnhExpiry: '2099-12-31',
    fleet: 'SVO',
    vehicles: [],
    isWildcard: false,
    status: 'ativo',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const VEHICLES = [
  vehicle({}),
  vehicle({ id: 'v2', model: 'Hyundai HB20', plate: 'HIJ-6K78', maxCapacity: 5 }),
]
const DRIVERS = [
  driver({}),
  driver({ id: 'd2', name: 'Rafael Costa', cnh: '75315945600', cpf: '' }),
]

function CurrentPath() {
  return <output aria-label="URL atual">{useLocation().pathname}</output>
}

function renderAt(path = ASSIGN_PATH) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <CurrentPath />
    </MemoryRouter>,
  )
}

const currentPath = () => screen.getByRole('status', { name: 'URL atual' })
const vehicleColumn = () => screen.getByRole('region', { name: /Veículos disponíveis/ })
const driverColumn = () => screen.getByRole('region', { name: /Motoristas disponíveis/ })
// Texto quebrado em vários elementos (ex.: "2" + " disponíveis" só para leitor de tela).
const fullText = (text: string) => (_: string, element: Element | null) =>
  element?.textContent === text
const confirmButton = () => screen.getByRole('button', { name: 'Confirmar atribuição' })

beforeEach(() => {
  vi.mocked(getActiveQrLinks).mockResolvedValue([])
  vi.mocked(api).mockImplementation(async (path) => {
    if (
      path === '/solicitacoes?status=Pendente&pagina=1&limite=5' ||
      path === '/svo/atendimentos?pagina=1&limite=5'
    )
      return { message: { dados: [], total: 0, pagina: 1, limite: 5 } } as never
    if (path === `/svo/atendimentos/${id}`)
      return { message: { id, endereco_ocorrencia: 'Rua de Teste, 120' } } as never
    if (path === `/svo/atendimentos/${id}/aprovar`)
      return { message: { id, status: 'Agendada' } } as never
    if (path === '/svo/recursos')
      return {
        message: {
          veiculos: [
            {
              id: 'v1',
              marca: 'Fiat',
              modelo: 'Ducato',
              placa: 'QRS-3T45',
              capacidade_maxima: 16,
            },
          ],
          motoristas: [
            {
              id: 'd1',
              nome: 'João da Silva',
              cnh: '01234567890',
              categoria: 'D',
              validade_cnh: '2099-12-31',
              cpf_mascarado: '***.982.247-**',
            },
          ],
        },
      } as never
    if (path === `/solicitacoes/${id}`)
      return {
        message: {
          id,
          categoria: 'Transporte de equipe',
          status: 'Pendente',
          flag_urgencia: false,
          solicitante_id: null,
          solicitante_nome: 'Maria Real',
          setor_nome: 'Operacional',
          data_necessidade: '2026-12-01T12:00:00Z',
          criado_em: '2026-11-12T12:00:00Z',
          historico: [],
          pode_editar: false,
          pode_cancelar: true,
        },
      } as never
    throw new Error(`Rota inesperada: ${path}`)
  })
  vi.mocked(getAvailableVehicles).mockResolvedValue(VEHICLES)
  vi.mocked(getAvailableDrivers).mockResolvedValue(DRIVERS)
  vi.mocked(saveAssignment).mockResolvedValue()
})

test('exibe o vínculo QR e seleciona o par disponível para o gestor', async () => {
  vi.mocked(getActiveQrLinks).mockResolvedValue([
    {
      motoristaId: 'd2',
      motoristaNome: 'Rafael Costa',
      veiculoId: 'v2',
      veiculoModelo: 'Hyundai HB20',
      veiculoPlaca: 'HIJ-6K78',
      vinculadoEm: '2026-12-03T12:00:00Z',
    },
  ])
  renderAt()
  expect(await screen.findByText('Vinculado por QR a Rafael Costa')).toBeVisible()
  expect(screen.getByText('Vinculado por QR a Hyundai HB20 · HIJ-6K78')).toBeVisible()
  await waitFor(() => expect(confirmButton()).toBeEnabled())
  await userEvent.click(confirmButton())
  expect(saveAssignment).toHaveBeenCalledWith(
    expect.objectContaining({ vehicleId: 'v2', driverId: 'd2' }),
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.resetAllMocks()
})

test('não oferece atribuição de exemplo quando não há solicitações reais', async () => {
  renderAt('/viagens/solicitacoes')

  expect(await screen.findByText('Nenhuma solicitação pendente.')).toBeVisible()
  expect(
    screen.queryByRole('link', { name: /Atribuir veículo e motorista/ }),
  ).not.toBeInTheDocument()
  expect(getAvailableVehicles).not.toHaveBeenCalled()
  expect(getAvailableDrivers).not.toHaveBeenCalled()
})

test('abre os detalhes e a atribuição pelo exemplo SVO e volta à lista', async () => {
  const user = userEvent.setup()
  renderAt('/viagens/solicitacoes?tipo=SVO')

  expect(
    await screen.findByRole('heading', { name: 'Solicitações SVO Pendentes' }),
  ).toBeVisible()
  expect(await screen.findByText('Demonstração')).toBeVisible()
  await user.click(
    await screen.findByRole('link', {
      name: 'Ver detalhes da solicitação #SVO-01',
    }),
  )
  expect(
    await screen.findByRole('heading', { name: 'Detalhes do Atendimento SVO #SVO-01' }),
  ).toBeVisible()
  expect(screen.getByText('Marina Exemplo')).toBeVisible()
  expect(screen.getByText('(79) 00000-0000')).toBeVisible()
  expect(screen.getByText('15/05/1950')).toBeVisible()
  expect(screen.getByText('08:30')).toBeVisible()
  expect(screen.getByText('Ao lado da Praça Exemplo')).toBeVisible()
  expect(screen.getByText('svo-01-documento-3.pdf')).toBeVisible()
  await user.click(
    screen.getByRole('button', { name: 'Visualizar svo-01-documento-3.pdf' }),
  )
  const documentPreview = within(
    screen.getByRole('dialog', { name: 'Guia de encaminhamento ao SVO' }),
  )
  expect(documentPreview.getByText('Carlos Exemplo')).toBeVisible()
  expect(documentPreview.getByText('Demonstração')).toBeVisible()
  await user.click(documentPreview.getByRole('button', { name: 'Fechar' }))
  expect(screen.getByText(/O destino da remoção não foi definido/)).toBeVisible()
  expect(screen.getByRole('region', { name: 'Mapa do local da remoção' })).toBeVisible()
  expect(api).not.toHaveBeenCalledWith('/svo/atendimentos/exemplo-svo-01')

  await user.click(screen.getByRole('link', { name: 'Atribuir veículo e motorista' }))
  expect(await screen.findByText('Rua Fictícia, 100 · Aracaju/SE')).toBeVisible()
  expect(confirmButton()).toBeEnabled()
  expect(getAvailableVehicles).not.toHaveBeenCalled()
  expect(api).not.toHaveBeenCalledWith('/svo/recursos')

  await user.click(screen.getByRole('link', { name: 'Cancelar' }))
  expect(
    await screen.findByRole('heading', { name: 'Solicitações SVO Pendentes' }),
  ).toBeVisible()
})

test('consulta os recursos SVO e aprova o atendimento com os selecionados', async () => {
  const user = userEvent.setup()
  renderAt(`/viagens/atendimento-svo/${id}/atribuir`)

  expect(await screen.findByText('Rua de Teste, 120')).toBeVisible()
  expect(screen.queryByRole('radio', { name: 'Hyundai HB20' })).not.toBeInTheDocument()
  expect(screen.queryByRole('radio', { name: 'Rafael Costa' })).not.toBeInTheDocument()
  expect(screen.getByText('CPF ***.982.247-**')).toBeVisible()
  await user.click(screen.getByRole('radio', { name: 'Fiat Ducato' }))
  await user.click(screen.getByRole('radio', { name: 'João da Silva' }))
  await user.click(confirmButton())

  expect(screen.getByText(/Viagem agendada/)).toBeVisible()
  expect(api).toHaveBeenCalledWith('/svo/recursos')
  expect(api).toHaveBeenCalledWith(`/svo/atendimentos/${id}`)
  expect(api).toHaveBeenCalledWith(`/svo/atendimentos/${id}/aprovar`, {
    method: 'PATCH',
    body: JSON.stringify({ veiculo_id: 'v1', motorista_id: 'd1' }),
  })
  expect(getAvailableVehicles).not.toHaveBeenCalled()
  expect(getAvailableDrivers).not.toHaveBeenCalled()
  expect(saveAssignment).not.toHaveBeenCalled()
})

test('mostra o resumo da solicitação real e os recursos disponíveis', async () => {
  renderAt()

  expect(
    await screen.findByRole('heading', {
      level: 1,
      name: 'Atribuir veículo e motorista',
    }),
  ).toBeInTheDocument()
  expect(
    await screen.findByRole('heading', { name: 'Solicitação #11111111 · Operacional' }),
  ).toBeInTheDocument()
  expect(screen.getByText('Transporte de equipe')).toBeInTheDocument()
  // Origem, destino e veículo preferencial não vieram nesta solicitação de teste.
  expect(screen.getAllByText('—')).toHaveLength(3)

  expect(
    await within(vehicleColumn()).findByText(fullText('2 disponíveis')),
  ).toBeInTheDocument()
  expect(
    within(vehicleColumn()).getByText('Van · Capacidade: 16 lugares · CNH D'),
  ).toBeInTheDocument()
  expect(within(vehicleColumn()).getByText('QRS3T45')).toBeInTheDocument()
  expect(
    await within(driverColumn()).findByText(fullText('2 disponíveis')),
  ).toBeInTheDocument()
  expect(within(driverColumn()).getByText('CPF ***.982.247-**')).toBeInTheDocument()
  expect(
    within(driverColumn()).getByText('CNH 01234567890 · Categoria D'),
  ).toBeInTheDocument()
})

test('seleciona um veículo e um motorista e só então habilita a confirmação', async () => {
  const user = userEvent.setup()
  renderAt()

  const ducato = await screen.findByRole('radio', { name: 'Fiat Ducato' })
  const hb20 = screen.getByRole('radio', { name: 'Hyundai HB20' })
  expect(confirmButton()).toBeDisabled()
  expect(screen.getByText('Nenhum veículo selecionado')).toBeInTheDocument()

  await user.click(ducato)
  expect(ducato).toBeChecked()
  expect(within(vehicleColumn()).getByText('Selecionado')).toBeInTheDocument()
  expect(confirmButton()).toBeDisabled()

  // Um veículo por vez.
  await user.click(hb20)
  expect(hb20).toBeChecked()
  expect(ducato).not.toBeChecked()

  await user.click(await screen.findByRole('radio', { name: 'Rafael Costa' }))
  expect(within(driverColumn()).getByText('Selecionada')).toBeInTheDocument()
  expect(confirmButton()).toBeEnabled()
  expect(screen.getByText('Hyundai HB20 · HIJ6K78')).toBeInTheDocument()
  expect(
    screen.getByText('Rafael Costa', { selector: 'footer span' }),
  ).toBeInTheDocument()
})

test('seleção funciona pelo teclado', async () => {
  const user = userEvent.setup()
  renderAt()

  const heading = await screen.findByRole('heading', {
    name: 'Atribuir veículo e motorista',
  })
  await waitFor(() => expect(heading).toHaveFocus())
  const ducato = screen.getByRole('radio', { name: 'Fiat Ducato' })
  screen.getByRole('searchbox', { name: 'Buscar veículo' }).focus()
  await user.tab()
  expect(ducato).toHaveFocus()
  await user.keyboard('[Space]')
  expect(ducato).toBeChecked()

  const hb20 = screen.getByRole('radio', { name: 'Hyundai HB20' })
  await user.keyboard('[ArrowDown]')
  expect(hb20).toHaveFocus()
  expect(hb20).toBeChecked()
  expect(ducato).not.toBeChecked()
})

test('filtra veículos por modelo ou placa e motoristas por nome ou CNH', async () => {
  const user = userEvent.setup()
  renderAt()

  const vehicleSearch = await screen.findByRole('searchbox', { name: 'Buscar veículo' })
  await user.type(vehicleSearch, 'hij-6k')
  expect(within(vehicleColumn()).getAllByRole('radio')).toHaveLength(1)
  expect(screen.getByRole('radio', { name: 'Hyundai HB20' })).toBeInTheDocument()

  await user.clear(vehicleSearch)
  await user.type(vehicleSearch, 'ducato')
  expect(screen.getByRole('radio', { name: 'Fiat Ducato' })).toBeInTheDocument()
  expect(screen.queryByRole('radio', { name: 'Hyundai HB20' })).not.toBeInTheDocument()

  await user.clear(vehicleSearch)
  await user.type(vehicleSearch, 'sprinter')
  expect(
    within(vehicleColumn()).getByText('Nenhum veículo encontrado'),
  ).toBeInTheDocument()

  const driverSearch = screen.getByRole('searchbox', { name: 'Buscar motorista' })
  await user.type(driverSearch, '7531')
  expect(within(driverColumn()).getAllByRole('radio')).toHaveLength(1)
  expect(screen.getByRole('radio', { name: 'Rafael Costa' })).toBeInTheDocument()

  await user.clear(driverSearch)
  await user.type(driverSearch, 'joao')
  expect(screen.getByRole('radio', { name: 'João da Silva' })).toBeInTheDocument()
  expect(screen.queryByRole('radio', { name: 'Rafael Costa' })).not.toBeInTheDocument()
})

test('confirma o agendamento e volta para os detalhes', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  renderAt()

  await user.click(await screen.findByRole('radio', { name: 'Fiat Ducato' }))
  await user.click(await screen.findByRole('radio', { name: 'João da Silva' }))
  await user.click(confirmButton())

  const message = await screen.findByText(/Viagem agendada:/)
  expect(message.closest('[role="status"]')).not.toBeNull()
  expect(message).toHaveTextContent('Fiat Ducato · QRS3T45 com João da Silva')
  expect(saveAssignment).toHaveBeenCalledWith({
    requestId: id,
    vehicleId: 'v1',
    driverId: 'd1',
  })
  expect(currentPath()).toHaveTextContent(ASSIGN_PATH)

  await act(() => vi.advanceTimersByTimeAsync(REDIRECT_DELAY_MS))
  expect(currentPath()).toHaveTextContent(new RegExp(`^${DETAILS_PATH}$`))
})

test('falha ao registrar mostra o erro e permanece na tela', async () => {
  vi.mocked(saveAssignment).mockRejectedValueOnce(new Error('Falha na conexão.'))
  const user = userEvent.setup()
  renderAt()

  await user.click(await screen.findByRole('radio', { name: 'Fiat Ducato' }))
  await user.click(await screen.findByRole('radio', { name: 'João da Silva' }))
  await user.click(confirmButton())

  expect(await screen.findByRole('alert')).toHaveTextContent('Falha na conexão.')
  expect(confirmButton()).toBeEnabled()
  expect(currentPath()).toHaveTextContent(ASSIGN_PATH)
})

test('Cancelar e o link de voltar levam aos detalhes da solicitação', async () => {
  renderAt()

  expect(
    await screen.findByRole('link', { name: /Voltar para os detalhes da solicitação/ }),
  ).toHaveAttribute('href', DETAILS_PATH)
  expect(screen.getByRole('link', { name: 'Cancelar' })).toHaveAttribute(
    'href',
    DETAILS_PATH,
  )
  expect(await screen.findByRole('radio', { name: 'Fiat Ducato' })).toBeInTheDocument()
})

test('mostra os estados vazios', async () => {
  vi.mocked(getAvailableVehicles).mockResolvedValue([])
  vi.mocked(getAvailableDrivers).mockResolvedValue([])
  renderAt()

  expect(await screen.findByText('Nenhum veículo disponível')).toBeInTheDocument()
  expect(await screen.findByText('Nenhum motorista disponível')).toBeInTheDocument()
  expect(confirmButton()).toBeDisabled()
})

test('erro ao carregar oferece "Tentar novamente"', async () => {
  vi.mocked(getAvailableVehicles)
    .mockRejectedValueOnce(new Error('Servidor indisponível'))
    .mockResolvedValue(VEHICLES)
  const user = userEvent.setup()
  renderAt()

  const column = await screen.findByRole('region', { name: /Veículos disponíveis/ })
  const error = within(column).getByRole('alert')
  expect(error).toHaveTextContent('Não foi possível carregar os veículos')
  await user.click(within(error).getByRole('button', { name: 'Tentar novamente' }))

  expect(await screen.findByRole('radio', { name: 'Fiat Ducato' })).toBeInTheDocument()
})
