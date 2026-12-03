import { chooseOption } from '@/test/chooseOption'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import {
  resetDevFeatureFlags,
  saveDevFeatureFlags,
} from '@/features/feature-flags/featureFlags'
import { api } from '@/service/api'
import type { RequestRecord } from '../services/requestApi'
import type { TrackedTripResponse } from '../types'
import { TripsPanelPage } from './TripsPanelPage'

vi.mock('@/service/api', () => ({ api: vi.fn<typeof api>() }))

const URGENT_ID = '22222222-2222-4222-8222-222222222222'
const REGULAR_ID = '11111111-1111-4111-8111-111111111111'
const TRIP_IDS = [
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
] as const

function trackedTrip(id: string, status: string, index: number): TrackedTripResponse {
  return {
    id,
    status,
    placa: `ABC${index + 1}D23`,
    modelo: 'Van',
    motorista_nome: `Motorista ${index + 1}`,
    origem: `Aracaju, SE · Origem ${index + 1}`,
    destino: `Nossa Senhora do Socorro, SE · Destino ${index + 1}`,
    solicitante_nome: 'Maria Real',
    setor_nome: 'Operacional',
    categoria: 'Transporte de equipe',
    flag_urgencia: false,
    data_necessidade: '2026-12-01T09:00:00Z',
    geometria: {
      type: 'LineString',
      coordinates: [
        [-37.0731 + index * 0.001, -10.9472],
        [-37.1224 + index * 0.001, -10.8467],
      ],
    },
    distancia_m: 12400,
    duracao_s: 1800,
  }
}

const trackedTrips = [
  trackedTrip(TRIP_IDS[0], 'Em andamento', 0),
  trackedTrip(TRIP_IDS[1], 'Em deslocamento', 1),
  trackedTrip(TRIP_IDS[2], 'Agendada', 2),
  trackedTrip(TRIP_IDS[3], 'Agendada', 3),
]

function record(overrides: Partial<RequestRecord>): RequestRecord {
  return {
    id: REGULAR_ID,
    solicitante_id: null,
    solicitante_nome: 'Maria Real',
    setor_nome: 'Administrativo',
    categoria: 'Documentos Oficiais',
    flag_urgencia: false,
    data_necessidade: '2026-12-01T09:00:00Z',
    criado_em: '2026-11-10T12:00:00Z',
    status: 'Pendente',
    ...overrides,
  }
}

let rows: RequestRecord[]
let total: number

beforeEach(() => {
  resetDevFeatureFlags()
  vi.resetAllMocks()
  rows = [
    record({}),
    record({
      id: URGENT_ID,
      setor_nome: 'Logística',
      categoria: 'Equipamentos',
      flag_urgencia: true,
      data_necessidade: '2026-12-02T13:30:00Z',
      criado_em: '2026-11-12T12:00:00Z',
    }),
  ]
  total = 2
  vi.mocked(api).mockImplementation(async (path) => {
    if (path === '/viagens/acompanhamento') return { message: trackedTrips } as never
    if (path === '/solicitacoes?status=Pendente&pagina=1&limite=20')
      return { message: { dados: rows, total, pagina: 1, limite: 20 } } as never
    if (path.startsWith('/svo/atendimentos?')) {
      const dados = rows
        .filter(({ categoria }) => categoria === 'SVO')
        .map((row) => ({
          ...row,
          endereco_ocorrencia: 'Rua de teste',
          prioridade: 'Urgente',
          status: 'Registrada',
        }))
      return {
        message: { dados, total: dados.length, pagina: 1, limite: 20 },
      } as never
    }
    throw new Error(`Rota inesperada: ${path}`)
  })
})

// Expõe a URL atual para conferir para onde cada ligação leva.
function CurrentPath() {
  return <output aria-label="URL atual">{useLocation().pathname}</output>
}

test('gestor SVO vê apenas a fila SVO e o mapa no painel', async () => {
  const user = {
    id: 'gestor-svo',
    nome: 'Gestor SVO',
    email: 'svo@example.com',
    permissoes: ['viagens:gerenciar', 'svo:ler', 'svo:registrar'],
  }
  render(
    <MemoryRouter initialEntries={['/viagens']}>
      <Routes>
        <Route element={<Outlet context={user} />}>
          <Route path="/viagens" element={<TripsPanelPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )

  expect(
    await screen.findByRole('region', { name: 'Solicitações SVO Pendentes' }),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Abrir mapa de rotas' })).toBeVisible()
  expect(screen.queryByRole('link', { name: 'Gerenciar compartilhamentos' })).toBeNull()
  expect(
    screen.queryByRole('region', { name: 'Solicitações de Viagens Pendentes' }),
  ).toBeNull()
  expect(
    vi.mocked(api).mock.calls.some(([path]) => path.startsWith('/solicitacoes?')),
  ).toBe(false)
})

test('gestor de frota tem as ações de viagens do administrador com apenas a fila institucional', async () => {
  const user = {
    id: 'gestor-frota',
    nome: 'Gestor de Frota',
    email: 'gestor@example.invalid',
    permissoes: ['viagens:gerenciar', 'solicitacoes:gerenciar', 'solicitacoes:criar'],
  }
  const events = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/viagens']}>
      <Routes>
        <Route element={<Outlet context={user} />}>
          <Route path="/viagens" element={<TripsPanelPage />} />
          <Route path="/viagens/compartilhamento" element={<h1>Compartilhamento</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )

  expect(await pendingTable()).toBeVisible()
  const actions = within(screen.getByRole('region', { name: 'Ações Rápidas' }))
  expect(
    actions.getAllByRole('heading', { level: 3 }).map(({ textContent }) => textContent),
  ).toEqual(['Solicitar Veículo', 'Mapa de Rotas', 'Compartilhamento de viagens'])
  expect(
    actions.getByRole('link', { name: 'Gerenciar compartilhamentos' }),
  ).toHaveAttribute('href', '/viagens/compartilhamento')
  expect(screen.getByRole('region', { name: 'Viagens em acompanhamento' })).toBeVisible()
  expect(
    within(screen.getByRole('region', { name: 'Solicitação externa SVO' })).getByRole(
      'button',
      { name: 'Gerar link externo' },
    ),
  ).toBeVisible()
  expect(screen.queryByRole('region', { name: 'Solicitações SVO Pendentes' })).toBeNull()
  expect(
    vi.mocked(api).mock.calls.some(([path]) => path.startsWith('/svo/atendimentos')),
  ).toBe(false)
  await events.click(actions.getByRole('link', { name: 'Gerenciar compartilhamentos' }))
  expect(screen.getByRole('heading', { name: 'Compartilhamento' })).toBeVisible()
})

function renderPanel() {
  render(
    <MemoryRouter initialEntries={['/viagens']}>
      <Routes>
        <Route path="/viagens" element={<TripsPanelPage />} />
        <Route path="*" element={<p>Outra tela</p>} />
      </Routes>
      <CurrentPath />
    </MemoryRouter>,
  )
}

function currentPath() {
  return screen.getByRole('status', { name: 'URL atual' })
}

function pendingTable() {
  return screen.findByRole('table', { name: 'Solicitações de viagens pendentes' })
}

/** Códigos dos pedidos na ordem em que aparecem na tabela. */
async function requestCodes() {
  const table = await pendingTable()
  return within(table)
    .getAllByRole('link', { name: /^Ver detalhes da solicitação/ })
    .map((link) =>
      link.getAttribute('aria-label')?.replace('Ver detalhes da solicitação ', ''),
    )
}

test('mostra o título, as ações rápidas e os links após carregar o Painel de Viagens', async () => {
  renderPanel()

  expect(
    screen.getByRole('status', { name: 'Carregando painel de viagens' }),
  ).toHaveAttribute('aria-busy', 'true')
  expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Acessar mapa' })).not.toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Painel de Viagens' }),
  ).toBeInTheDocument()
  expect(
    screen.getByText(
      'Gerencie solicitações, acompanhe rotas e inicie novos atendimentos de viagens.',
    ),
  ).toBeInTheDocument()
  const quickActions = within(screen.getByRole('region', { name: 'Ações Rápidas' }))
  expect(
    quickActions
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent),
  ).toEqual([
    'Solicitar Veículo',
    'Mapa de Rotas',
    'Novo Atendimento SVO',
    'Compartilhamento de viagens',
  ])

  expect(screen.getByRole('link', { name: 'Acessar mapa' })).toHaveAttribute(
    'href',
    '/viagens/monitoramento',
  )
  expect(screen.getByRole('link', { name: 'Nova solicitação' })).toHaveAttribute(
    'href',
    '/viagens/solicitar',
  )
  expect(screen.getByRole('link', { name: 'Iniciar atendimento' })).toHaveAttribute(
    'href',
    '/viagens/atendimento-svo',
  )
  expect(screen.getByRole('link', { name: 'Ver todas' })).toHaveAttribute(
    'href',
    '/viagens/solicitacoes',
  )
})

test('Mapa de Rotas aparece como "Em breve", desabilitado e sem destino', async () => {
  const user = userEvent.setup()
  saveDevFeatureFlags({ gestor_route_monitoring: false })
  renderPanel()

  const link = await screen.findByRole('link', { name: 'Acessar mapa Em breve' })
  expect(link).toHaveAttribute('aria-disabled', 'true')
  expect(link).not.toHaveAttribute('href')
  const button = screen.getByRole('button', { name: 'Abrir mapa de rotas · Em breve' })
  expect(button).toBeDisabled()

  await user.click(link)
  await user.click(button)
  expect(currentPath()).toHaveTextContent(/^\/viagens$/)
})

test('o link Nova solicitação abre o formulário de solicitação', async () => {
  const user = userEvent.setup()
  renderPanel()

  await user.click(await screen.findByRole('link', { name: 'Nova solicitação' }))
  expect(currentPath()).toHaveTextContent(/^\/viagens\/solicitar$/)
})

test('Ver todas abre a lista de solicitações pendentes', async () => {
  const user = userEvent.setup()
  renderPanel()

  await user.click(await screen.findByRole('link', { name: 'Ver todas' }))
  expect(currentPath()).toHaveTextContent(/^\/viagens\/solicitacoes$/)
})

test('lista as pendentes reais, com "Importante", trajeto não informado e rodapé', async () => {
  renderPanel()

  const table = await pendingTable()
  expect(api).toHaveBeenCalledWith('/solicitacoes?status=Pendente&pagina=1&limite=20')
  expect(screen.getByText('2 pendentes')).toBeInTheDocument()
  expect(within(table).getByText('#22222222')).toBeInTheDocument()
  expect(within(table).getByText('Importante')).toBeInTheDocument()
  expect(within(table).getByText('Equipamentos')).toBeInTheDocument()
  expect(within(table).getByText('Logística')).toBeInTheDocument()
  expect(within(table).getAllByText('Não informado')).toHaveLength(2)
  expect(within(table).getAllByText('Pendente')).toHaveLength(2)
  expect(screen.getByText('Exibindo 2 de 2 solicitações pendentes')).toBeInTheDocument()
  expect(screen.getByText('1 solicitação importante')).toBeInTheDocument()
})

test('Ver detalhes da solicitação abre os detalhes pelo ID', async () => {
  const user = userEvent.setup()
  renderPanel()

  const details = await screen.findByRole('link', {
    name: 'Ver detalhes da solicitação #22222222',
  })
  expect(details).toHaveAttribute('href', `/viagens/solicitacoes/${URGENT_ID}`)
  await user.click(details)
  expect(currentPath()).toHaveTextContent(`/viagens/solicitacoes/${URGENT_ID}`)
})

test('a busca filtra por ID ou setor e avisa quando nada é encontrado', async () => {
  const user = userEvent.setup()
  renderPanel()

  const search = await screen.findByRole('searchbox', {
    name: 'Buscar solicitação pendente',
  })
  expect(search).toHaveAttribute('placeholder', 'Buscar por ID ou setor...')

  await user.type(search, 'logistica')
  expect(await requestCodes()).toEqual(['#22222222'])

  await user.clear(search)
  await user.type(search, '#1111')
  expect(await requestCodes()).toEqual(['#11111111'])

  await user.clear(search)
  await user.type(search, 'inexistente')
  expect(
    screen.getByText('Nenhuma solicitação encontrada para “inexistente”.'),
  ).toBeInTheDocument()
  expect(screen.getByText('Exibindo 0 de 2 solicitações pendentes')).toBeInTheDocument()
})

test('ordena com as importantes primeiro e permite trocar a ordenação', async () => {
  const user = userEvent.setup()
  renderPanel()

  const sort = await screen.findByRole('combobox', { name: 'Ordenar solicitações' })
  expect(sort).toHaveTextContent('Importantes primeiro')
  expect(await requestCodes()).toEqual(['#22222222', '#11111111'])

  await chooseOption(user, sort, 'Data mais próxima')
  expect(await requestCodes()).toEqual(['#11111111', '#22222222'])
})

test('mostra no máximo 5 solicitações no Painel', async () => {
  rows = Array.from({ length: 7 }, (_, index) =>
    record({ id: `${index}0000000-0000-4000-8000-000000000000` }),
  )
  total = 7
  renderPanel()

  expect(await requestCodes()).toHaveLength(5)
  expect(screen.getByText('Exibindo 5 de 7 solicitações pendentes')).toBeInTheDocument()
  expect(screen.queryByText(/solicitaç(ão|ões) importantes?$/)).not.toBeInTheDocument()
})

test('erro na API oferece "Tentar novamente" e recarrega a lista', async () => {
  const user = userEvent.setup()
  const respond = vi.mocked(api).getMockImplementation()
  if (!respond) throw new Error('Resposta padrão da API ausente')
  let failPending = true
  vi.mocked(api).mockImplementation((path, options) => {
    if (failPending && path.startsWith('/solicitacoes?')) {
      failPending = false
      return Promise.reject(new Error('Permissão insuficiente'))
    }
    return respond(path, options)
  })
  renderPanel()

  expect(await screen.findByRole('alert')).toHaveTextContent('Permissão insuficiente')
  await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  expect(await pendingTable()).toBeInTheDocument()
  expect(
    vi.mocked(api).mock.calls.filter(([path]) => path.startsWith('/solicitacoes?')),
  ).toHaveLength(2)
})

test('sem pendentes mostra o estado vazio', async () => {
  rows = []
  total = 0
  renderPanel()

  expect(await screen.findByText('Nenhuma solicitação pendente.')).toBeInTheDocument()
  expect(
    within(
      screen.getByRole('region', { name: 'Solicitações de Viagens Pendentes' }),
    ).getByText('0 pendentes'),
  ).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

test('mostra as pendências SVO em um card próprio, com link para a lista filtrada', async () => {
  rows.push(
    record({
      id: '33333333-3333-4333-8333-333333333333',
      categoria: 'SVO',
      setor_nome: 'Unidade SVO',
    }),
  )
  total++
  renderPanel()

  const card = within(
    await screen.findByRole('region', { name: 'Solicitações SVO Pendentes' }),
  )
  const table = within(
    await card.findByRole('table', { name: 'Solicitações SVO pendentes' }),
  )
  expect(table.getByText('Rua de teste')).toBeVisible()
  expect(table.queryByText('Importante')).not.toBeInTheDocument()
  expect(card.queryByLabelText('Ordenar solicitações SVO')).not.toBeInTheDocument()
  expect(table.queryByText('Logística')).not.toBeInTheDocument()
  expect(card.getByText('1 pendente')).toBeVisible()
  expect(
    card.getByRole('link', { name: 'Ver todas as solicitações SVO' }),
  ).toHaveAttribute('href', '/viagens/solicitacoes?tipo=SVO')
  expect(api).toHaveBeenCalledWith('/svo/atendimentos?pagina=1&limite=20')
})

test('carrega viagens reais e leva aos detalhes usando IDs e trajetos da API', async () => {
  const user = userEvent.setup()
  renderPanel()

  expect(await screen.findByText('4 viagens')).toBeInTheDocument()
  const list = screen.getByRole('list')
  expect(within(list).getAllByRole('link')).toHaveLength(4)
  for (const status of ['Em viagem', 'A caminho'])
    expect(within(list).getByText(status)).toBeInTheDocument()
  expect(within(list).getAllByText('Programada')).toHaveLength(2)
  expect(within(list).getByText('ABC1D23 · Motorista 1')).toBeInTheDocument()

  const trip = within(list).getByRole('link', {
    name: /^Acompanhar Rota #AAAAAAAA, Em viagem/,
  })
  expect(trip).toHaveAttribute('href', `/viagens/monitoramento/${TRIP_IDS[0]}`)
  await user.click(trip)
  expect(currentPath()).toHaveTextContent(`/viagens/monitoramento/${TRIP_IDS[0]}`)
})

test('abre o monitoramento pelo cartão quando os detalhes estão desativados', async () => {
  saveDevFeatureFlags({ gestor_route_details: false })
  renderPanel()

  const trip = await screen.findByRole('link', {
    name: /^Acompanhar Rota #AAAAAAAA/,
  })
  expect(trip).toHaveAttribute('href', '/viagens/monitoramento')
})
