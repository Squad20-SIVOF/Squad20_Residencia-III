import { chooseOption } from '@/test/chooseOption'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { AppRoutes } from '@/App'
import { REDIRECT_DELAY_MS } from './RequestFormPage'
import { createRequest } from '../../services/requestService'
import { planRoute } from '../../services/routeService'
import * as auth from '@/service/authService'

test('administrador sem perfil de gestor não vê o atalho de solicitações pendentes', async () => {
  const original = await auth.currentUser()
  const spy = vi
    .spyOn(auth, 'currentUser')
    .mockResolvedValue({ ...original, perfis: ['administrador'] })
  try {
    renderAt('/viagens/solicitar')
    await screen.findByRole('heading', { name: 'Solicitar Veículo' })
    expect(
      screen.queryByRole('link', { name: 'Ver solicitações pendentes' }),
    ).not.toBeInTheDocument()
  } finally {
    spy.mockRestore()
  }
})

// Expõe a URL atual para conferir redirecionamentos e navegações.
function CurrentPath() {
  return <output aria-label="URL atual">{useLocation().pathname}</output>
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <CurrentPath />
    </MemoryRouter>,
  )
}

function fillVehicleAvailabilityWindow(passengers = '1') {
  fireEvent.change(screen.getByLabelText('Data da solicitação'), {
    target: { value: '31/12/2099' },
  })
  fireEvent.change(screen.getByLabelText('Horário de saída'), {
    target: { value: '08:30' },
  })
  fireEvent.change(screen.getByLabelText('Horário retorno previsto'), {
    target: { value: '12:00' },
  })
  fireEvent.change(screen.getByLabelText('Nº de passageiros'), {
    target: { value: passengers },
  })
}

test('renderiza o formulário de solicitação no item Viagens', async () => {
  const user = userEvent.setup()
  renderAt('/viagens/solicitar')

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Solicitar Veículo' }),
  ).toBeInTheDocument()
  expect(
    screen.getByText('Preencha os dados abaixo para solicitar uma viagem institucional.'),
  ).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Rota da Solicitação' })).toBeInTheDocument()
  expect(
    screen.getByRole('region', { name: 'Mapa da rota entre a origem e o destino' }),
  ).toBeInTheDocument()
  expect(
    screen.getByText('A solicitação será enviada para aprovação do gestor.'),
  ).toBeInTheDocument()
  expect(screen.getByLabelText('Origem')).toHaveValue('')
  await chooseOption(user, screen.getByLabelText('Setor solicitante'), 'Administrativo')
  expect(screen.getByLabelText('Setor solicitante')).toHaveTextContent('Administrativo')
  expect(screen.getByText('Status: Aguardando aprovação')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Enviar Solicitação' })).toBeInTheDocument()
  expect(
    screen.getByRole('link', { name: 'Ver solicitações pendentes' }),
  ).toHaveAttribute('href', '/viagens/solicitacoes')
  // Só veículos disponíveis entram como preferência.
  fillVehicleAvailabilityWindow()
  const preferredVehicle = screen.getByLabelText('Veículo preferencial')
  await waitFor(() => expect(preferredVehicle).toBeEnabled())
  await user.click(preferredVehicle)
  expect(
    await screen.findByRole('option', { name: /Fiat Fiorino · ABC-1D23/ }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('option', { name: /Renault Master/ })).not.toBeInTheDocument()
})

test('Solicitar Veículo conserva o retorno direto ao Painel de Viagens', async () => {
  const user = userEvent.setup()
  renderAt('/viagens/solicitar')

  await screen.findByRole('heading', { level: 1, name: 'Solicitar Veículo' })
  const back = screen.getByRole('link', { name: 'Voltar para o Painel de Viagens' })
  expect(back).toHaveAttribute('href', '/viagens')
  await user.click(back)
  expect(screen.getByRole('status', { name: 'URL atual' })).toHaveTextContent(
    /^\/viagens$/,
  )
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Painel de Viagens' }),
  ).toBeInTheDocument()
})

test('solicitante acessa o histórico pelo menu sem um segundo link no formulário', async () => {
  const user = userEvent.setup()
  const original = await auth.currentUser()
  using session = vi.spyOn(auth, 'currentUser').mockResolvedValue({
    ...original,
    perfis: ['solicitante'],
    permissoes: ['solicitacoes:criar', 'solicitacoes:ler-proprias'],
  })
  renderAt('/viagens/solicitar')

  await screen.findByRole('heading', { name: 'Solicitar Veículo' })
  expect(screen.queryByText('Voltar ao histórico das minhas solicitações')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Abrir menu' }))
  expect(screen.getByRole('link', { name: 'Minhas solicitações' })).toHaveAttribute(
    'href',
    '/viagens/minhas-solicitacoes',
  )
  expect(session).toHaveBeenCalled()
})

test('exige calcular uma rota antes de enviar a solicitação', async () => {
  renderAt('/viagens/solicitar')

  expect(await screen.findByRole('button', { name: 'Enviar Solicitação' })).toBeDisabled()
})

test('oculta veículos cuja lotação não comporta os passageiros informados', async () => {
  const user = userEvent.setup()
  renderAt('/viagens/solicitar')

  await chooseOption(
    user,
    await screen.findByLabelText('Setor solicitante'),
    'Administrativo',
  )
  fillVehicleAvailabilityWindow('5')
  const preferredVehicle = await screen.findByLabelText('Veículo preferencial')
  await waitFor(() => expect(preferredVehicle).toBeEnabled())
  await user.click(preferredVehicle)
  expect(screen.queryByRole('option', { name: /Fiat Fiorino/ })).not.toBeInTheDocument()
  expect(screen.getByRole('option', { name: /Fiat Ducato/ })).toBeInTheDocument()
})

const SENT_MESSAGE = 'Solicitação enviada! Aguardando aprovação do gestor.'

async function fillAndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  beforeSubmit?: () => void,
) {
  await screen.findByLabelText('Origem')
  await chooseOption(user, screen.getByLabelText('Setor solicitante'), 'Administrativo')
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })

  fill('Origem', 'Praça Fausto Cardoso, Aracaju')
  fill('Destino', 'Hospital de Urgência de Sergipe')
  await user.click(screen.getByRole('button', { name: 'Calcular rota real' }))
  await screen.findByText(/km ·/)
  fill('Data da solicitação', '31/12/2099')
  fill('Horário de saída', '08:30')
  fill('Horário retorno previsto', '12:00')
  fill('Nº de passageiros', '2')
  fill('Motivo da solicitação', 'Transporte de equipe para coleta.')
  await user.click(screen.getByRole('checkbox', { name: 'Marcar como importante' }))
  beforeSubmit?.()
  await user.click(screen.getByRole('button', { name: 'Enviar Solicitação' }))
}

// O aviso usa role="status" para ser anunciado pelo leitor de tela.
async function findSentNotice() {
  const message = await screen.findByText(SENT_MESSAGE)
  const notice = message.closest<HTMLElement>('[role="status"]')
  expect(notice).not.toBeNull()
  return notice as HTMLElement
}

function currentPath() {
  return screen.getByRole('status', { name: 'URL atual' })
}

afterEach(() => {
  vi.useRealTimers()
})

test('mostra o aviso de envio e redireciona para as solicitações pendentes', async () => {
  const user = userEvent.setup()
  renderAt('/viagens/solicitar')

  await fillAndSubmit(user, () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  await findSentNotice()
  expect(
    screen.getByRole('link', { name: 'Ver solicitações pendentes' }),
  ).toHaveAttribute('href', '/viagens/solicitacoes')
  expect(createRequest).toHaveBeenCalledOnce()
  // O aviso aparece antes do redirecionamento.
  expect(currentPath()).toHaveTextContent('/viagens/solicitar')

  await act(() => vi.advanceTimersByTimeAsync(REDIRECT_DELAY_MS))

  expect(currentPath()).toHaveTextContent(/^\/viagens\/solicitacoes$/)
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Solicitações Pendentes' }),
  ).toBeInTheDocument()
})

test('mostra o erro de envio e permanece na tela', async () => {
  vi.mocked(createRequest).mockRejectedValueOnce(new Error('Falha na conexão.'))
  const user = userEvent.setup()
  renderAt('/viagens/solicitar')

  await fillAndSubmit(user)

  expect(await screen.findByRole('alert')).toHaveTextContent('Falha na conexão.')
  expect(screen.queryByText(SENT_MESSAGE)).not.toBeInTheDocument()
  expect(currentPath()).toHaveTextContent('/viagens/solicitar')
  expect(screen.getByRole('button', { name: 'Enviar Solicitação' })).toBeEnabled()
})

vi.mock('../../services/requestService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/requestService')>()
  return {
    ...actual,
    createRequest: vi.fn<typeof actual.createRequest>().mockResolvedValue({} as never),
    getRequestOptions: vi.fn<typeof actual.getRequestOptions>().mockResolvedValue({
      categorias: [
        { codigo: 'administrativa', nome: 'Administrativa' },
        { codigo: 'SVO', nome: 'SVO' },
      ],
      setores: [
        { id: 'sector-admin', nome: 'Administrativo' },
        { id: 'sector-svo', nome: 'SVO' },
      ],
    }),
  }
})

vi.mock('../../services/routeService', () => ({
  planRoute: vi.fn<typeof planRoute>().mockResolvedValue({
    id: 'route-plan-id',
    expiresAt: '2099-01-01T00:00:00.000Z',
    origin: {
      address: 'Praça Fausto Cardoso, Aracaju',
      point: { lat: -10.91, lng: -37.07 },
    },
    destination: {
      address: 'Hospital de Urgência de Sergipe',
      point: { lat: -10.93, lng: -37.08 },
    },
    points: [
      { lat: -10.91, lng: -37.07 },
      { lat: -10.93, lng: -37.08 },
    ],
    distanceMeters: 4200,
    durationSeconds: 900,
    provider: 'OSRM',
  }),
}))

vi.mock('@/components/RequireAuth/RequireAuth', async () => {
  const { Outlet } = await import('react-router-dom')
  return { RequireAuth: () => <Outlet /> }
})
