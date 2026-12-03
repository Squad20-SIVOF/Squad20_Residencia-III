import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import L from 'leaflet'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { RequestDetailsPage } from './RequestDetailsPage'
import { api } from '@/service/api'
import { currentUser } from '@/service/authService'
vi.mock('@/service/api', () => ({ api: vi.fn<typeof api>() }))
const id = '11111111-1111-4111-8111-111111111111'
let status: string
let editable: boolean
const record = () => ({
  id,
  categoria: 'SVO',
  status,
  flag_urgencia: true,
  solicitante_nome: 'Maria Real',
  setor_nome: 'Operacional',
  data_necessidade: '2099-12-31T12:00:00Z',
  criado_em: '2026-11-12T12:00:00Z',
  historico: [],
  pode_editar: editable,
  pode_cancelar: true,
})
beforeEach(() => {
  vi.resetAllMocks()
  status = 'Pendente'
  editable = false
  vi.mocked(currentUser).mockResolvedValue({
    id: 'solicitante',
    nome: 'Solicitante',
    email: 'solicitante@example.com',
    permissoes: ['solicitacoes:ler-proprias'],
  })
  vi.mocked(api).mockImplementation(async (_path, options) => {
    if (_path === '/solicitacoes/opcoes')
      return {
        message: {
          categorias: [
            { codigo: 'administrativa', nome: 'Administrativa' },
            { codigo: 'SVO', nome: 'SVO' },
          ],
          setores: [],
        },
      } as never
    if (options?.method === 'PATCH') {
      status = 'Cancelada'
      return {} as never
    }
    return { message: record() } as never
  })
})
function mount(requestId = id) {
  render(
    <MemoryRouter initialEntries={[`/viagens/solicitacoes/${requestId}`]}>
      <Routes>
        <Route path="/viagens/solicitacoes/:id" element={<RequestDetailsPage />} />
      </Routes>
    </MemoryRouter>,
  )
}
test('carrega os dados reais do ID da URL sem preencher exemplos', async () => {
  mount()
  expect(await screen.findByText('Maria Real')).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith(`/solicitacoes/${id}`)
  expect(screen.getByText(id)).toBeInTheDocument()
  expect(screen.getByText('O destino da solicitação não foi definido.')).toBeVisible()
  expect(screen.getByRole('region', { name: 'Mapa da solicitação' })).toBeVisible()
  expect(screen.queryByRole('link', { name: 'Aprovar' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Recusar' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Cancelar solicitação' })).toBeNull()
  expect(L.polyline).not.toHaveBeenCalled()
  expect(screen.queryByText('João Silva')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
})
test('mostra o destino e traça somente as coordenadas da solicitação', async () => {
  vi.mocked(api).mockResolvedValue({
    message: {
      ...record(),
      origem: 'Central SVO',
      destino: 'Unidade Sul',
      rota: {
        origem_resolvida: 'Central SVO',
        destino_resolvido: 'Unidade Sul',
        geometria: {
          type: 'LineString',
          coordinates: [
            [-37.06, -10.93],
            [-37.08, -10.95],
          ],
        },
        distancia_m: 4000,
        duracao_s: 600,
        provedor: 'teste',
      },
    },
  } as never)
  mount()

  const preview = within(await screen.findByRole('region', { name: 'Prévia do trajeto' }))
  expect(preview.getByText('Unidade Sul')).toBeVisible()
  expect(screen.queryByText('O destino da solicitação não foi definido.')).toBeNull()
  await waitFor(() =>
    expect(L.polyline).toHaveBeenCalledWith(
      [
        [-10.93, -37.06],
        [-10.95, -37.08],
      ],
      expect.any(Object),
    ),
  )
})

test('exibe recursos atribuídos e dá acesso ao acompanhamento', async () => {
  vi.mocked(api).mockResolvedValue({
    message: {
      ...record(),
      status: 'Agendada',
      viagem: {
        status: 'Em deslocamento',
        veiculo_modelo: 'Modelo real',
        placa: 'ABC1D23',
        motorista_nome: 'Motorista da viagem',
      },
    },
  })
  mount()

  const assignment = within(
    await screen.findByRole('region', { name: 'Veículo atribuído' }),
  )
  expect(assignment.getByText('Modelo real · ABC1D23')).toBeVisible()
  expect(assignment.getByText('Motorista da viagem')).toBeVisible()
  expect(assignment.getByText('Em deslocamento')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Acompanhar solicitação' })).toHaveAttribute(
    'href',
    `/viagens/${id}`,
  )
})

test('exibe erro de acesso ou inexistência sem apresentar dados fictícios', async () => {
  vi.mocked(api).mockRejectedValue(new Error('Solicitação não encontrada'))
  mount()
  expect(await screen.findByRole('alert')).toHaveTextContent('Solicitação não encontrada')
  expect(screen.queryByText('Maria Real')).not.toBeInTheDocument()
})
test('aprovação e recusa aparecem apenas nas solicitações pendentes', async () => {
  status = 'Cancelada'
  mount()
  expect(await screen.findByText('Cancelada')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Aprovar' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Recusar' })).not.toBeInTheDocument()
})
test('edição envia somente os campos suportados pela API', async () => {
  editable = true
  mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Editar' }))
  await userEvent.click(await screen.findByRole('combobox', { name: 'Categoria' }))
  expect(screen.queryByRole('option', { name: 'Selecione...' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('option', { name: 'Administrativa' }))
  await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(`/solicitacoes/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        categoria: 'administrativa',
        flag_urgencia: true,
        data_necessidade: '2099-12-31T12:00:00.000Z',
      }),
    }),
  )
})
test('gestor pode atribuir, recusar e editar uma solicitação pendente', async () => {
  editable = true
  vi.mocked(currentUser).mockResolvedValue({
    id: 'gestor',
    nome: 'Gestor',
    email: 'gestor@example.com',
    permissoes: ['viagens:gerenciar', 'solicitacoes:gerenciar'],
  })
  mount()
  const vehicle = within(await screen.findByRole('region', { name: 'Veículo atribuído' }))
  expect(
    vehicle.getByRole('link', { name: 'Atribuir veículo e motorista' }),
  ).toHaveAttribute('href', `/viagens/solicitacoes/${id}/atribuir`)
  expect(await screen.findByRole('link', { name: 'Aprovar' })).toHaveAttribute(
    'href',
    `/viagens/solicitacoes/${id}/atribuir`,
  )
  expect(screen.getByRole('button', { name: 'Recusar' })).toBeEnabled()
  expect(screen.queryByRole('button', { name: 'Cancelar solicitação' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
  expect(await screen.findByRole('combobox', { name: 'Categoria' })).toBeVisible()
})
test('gestor SVO com leitura própria não pode decidir a solicitação institucional', async () => {
  vi.mocked(currentUser).mockResolvedValue({
    id: 'solicitante',
    nome: 'Solicitante',
    email: 'solicitante@example.com',
    permissoes: ['viagens:gerenciar', 'svo:ler', 'solicitacoes:ler-proprias'],
  })
  mount()
  expect(await screen.findByText('Maria Real')).toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: 'Atribuir veículo e motorista' }),
  ).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Cancelar solicitação' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Recusar' })).toBeNull()
})
test('recusa exige motivo e só mostra o status confirmado pela API', async () => {
  vi.mocked(currentUser).mockResolvedValue({
    id: 'gestor',
    nome: 'Gestor',
    email: 'gestor@example.com',
    permissoes: ['viagens:gerenciar', 'solicitacoes:gerenciar'],
  })
  vi.mocked(api).mockImplementation(async (path) => {
    if (path === `/solicitacoes/${id}/recusar`) {
      status = 'Recusada'
      return {} as never
    }
    return { message: record() } as never
  })
  mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Recusar' }))
  expect(screen.getByRole('button', { name: 'Confirmar recusa' })).toBeDisabled()
  await userEvent.type(screen.getByLabelText('Motivo da recusa'), 'Sem disponibilidade')
  await userEvent.click(screen.getByRole('button', { name: 'Confirmar recusa' }))
  expect(await screen.findByText('Recusada')).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith(`/solicitacoes/${id}/recusar`, {
    method: 'PATCH',
    body: JSON.stringify({ motivo: 'Sem disponibilidade' }),
  })
})
vi.mock('@/service/authService', () => ({
  currentUser: vi.fn<typeof currentUser>(),
}))
