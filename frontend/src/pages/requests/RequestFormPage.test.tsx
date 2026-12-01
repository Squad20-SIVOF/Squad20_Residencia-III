import { chooseOption } from '@/test/chooseOption'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { AppRoutes } from '@/App'
import { REDIRECT_DELAY_MS } from './RequestFormPage'
import { createRequest } from './services/requestService'
import { planRoute } from './services/routeService'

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

test('renderiza o formulário de solicitação no item Viagens', async () => {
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
  expect(screen.getByLabelText('Origem')).toHaveAttribute(
    'placeholder',
    'Digite a origem...',
  )
  expect(screen.getByLabelText('Destino')).toHaveAttribute(
    'placeholder',
    'Digite o destino...',
  )
  expect(screen.getByLabelText('Setor solicitante')).toHaveTextContent('Selecione...')
  await userEvent.click(screen.getByLabelText('Setor solicitante'))
  expect(
    await screen.findByRole('option', { name: 'Administrativo' }),
  ).toBeInTheDocument()
  expect(screen.getByText('Status: Aguardando aprovação')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Enviar Solicitação' })).toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: 'Ver solicitações pendentes' }),
  ).not.toBeInTheDocument()
  // Só veículos disponíveis entram como preferência.
  await userEvent.click(screen.getByLabelText('Veículo preferencial'))
  expect(
    await screen.findByRole('option', { name: /Fiat Fiorino · ABC-1D23/ }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('option', { name: /Renault Master/ })).not.toBeInTheDocument()
})

test('mostra o link de voltar ao Painel de Viagens acima do título', async () => {
  const user = userEvent.setup()
  renderAt('/viagens/solicitar')

  await screen.findByRole('heading', { level: 1, name: 'Solicitar Veículo' })
  const backLink = await screen.findByRole('link', {
    name: /voltar para o painel de viagens/i,
  })
  expect(backLink).toHaveAttribute('href', '/viagens')
  expect(
    backLink.compareDocumentPosition(
      screen.getByRole('heading', { level: 1, name: 'Solicitar Veículo' }),
    ) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()

  await user.click(backLink)
  expect(screen.getByRole('status', { name: 'URL atual' })).toHaveTextContent(
    /^\/viagens$/,
  )
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Painel de Viagens' }),
  ).toBeInTheDocument()
})

test('exige calcular uma rota antes de enviar a solicitação', async () => {
  renderAt('/viagens/solicitar')

  expect(await screen.findByRole('button', { name: 'Enviar Solicitação' })).toBeDisabled()
})

test('limita os passageiros à lotação do veículo escolhido', async () => {
  const user = userEvent.setup()
  renderAt('/viagens/solicitar')

  await chooseOption(
    user,
    await screen.findByLabelText('Veículo preferencial'),
    /Fiat Fiorino/,
  )
  await user.type(screen.getByLabelText('Nº de passageiros'), '5')
  await user.type(screen.getByLabelText('Origem'), 'Aracaju, Sergipe')
  await user.type(screen.getByLabelText('Destino'), 'Shopping Jardins, Aracaju')
  await user.click(screen.getByRole('button', { name: 'Calcular rota real' }))
  await screen.findByText(/km ·/)
  await user.click(screen.getByRole('button', { name: 'Enviar Solicitação' }))

  expect(
    screen.getByText('O veículo escolhido leva no máximo 2 passageiros.'),
  ).toBeInTheDocument()
})

const SENT_MESSAGE = 'Solicitação enviada! Aguardando aprovação do gestor.'

async function fillAndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  beforeSubmit?: () => void,
) {
  await chooseOption(
    user,
    await screen.findByLabelText('Setor solicitante'),
    'Administrativo',
  )
  await user.type(await screen.findByLabelText('Origem'), 'Praça Fausto Cardoso, Aracaju')
  await user.type(
    await screen.findByLabelText('Destino'),
    'Hospital de Urgência de Sergipe',
  )
  await user.click(screen.getByRole('button', { name: 'Calcular rota real' }))
  await screen.findByText(/km ·/)
  await user.type(screen.getByLabelText('Data da solicitação'), '31122099')
  await user.type(screen.getByLabelText('Horário de saída'), '0830')
  await user.type(screen.getByLabelText('Horário retorno previsto'), '1200')
  await user.type(screen.getByLabelText('Nº de passageiros'), '2')
  await user.type(
    screen.getByLabelText('Motivo da solicitação'),
    'Transporte de equipe para coleta.',
  )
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
    screen.queryByRole('link', { name: 'Ver solicitações pendentes' }),
  ).not.toBeInTheDocument()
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

vi.mock('./services/requestService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/requestService')>()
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
        { id: 'sector-operations', nome: 'Operacional' },
      ],
    }),
  }
})

vi.mock('./services/routeService', () => ({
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
