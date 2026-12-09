import { chooseOption } from '@/test/chooseOption'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AppRoutes } from './App'
import { getReport } from '@/pages/relatorios/reportService'
import * as authService from '@/service/authService'

vi.mock('@/pages/relatorios/reportService', async (original) => ({
  ...(await original<typeof import('@/pages/relatorios/reportService')>()),
  getReport: vi.fn<typeof getReport>(),
}))

const reportRows = {
  trips: [
    {
      entidade_id: 'vehicle-def',
      entidade: 'DEF-5678',
      registros: 2,
      quilometros: 120,
      litros: null,
      custo: null,
    },
    {
      entidade_id: 'vehicle-abc',
      entidade: 'ABC-1234',
      registros: 1,
      quilometros: 80,
      litros: null,
      custo: null,
    },
  ],
  maintenance: [
    {
      entidade_id: 'vehicle-abc',
      entidade: 'ABC-1234',
      registros: 3,
      quilometros: null,
      litros: null,
      custo: 250,
    },
  ],
}

// Expõe a URL atual para conferir redirecionamentos.
function CurrentPath() {
  return <output aria-label="URL atual">{useLocation().pathname}</output>
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.mocked(getReport).mockReset()
})

afterEach(() => {
  delete document.documentElement.dataset.theme
})

test('alterna o tema pelo menu e salva a preferência', async () => {
  const user = userEvent.setup()
  renderAt('/')

  await user.click(screen.getByRole('button', { name: /abrir menu/i }))
  await user.click(screen.getByRole('button', { name: 'Modo escuro' }))
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  expect(localStorage.getItem('sivof:tema')).toBe('dark')

  await user.click(screen.getByRole('button', { name: 'Modo claro' }))
  expect(document.documentElement).toHaveAttribute('data-theme', 'light')
  expect(localStorage.getItem('sivof:tema')).toBe('light')
})

test('renderiza a página de login em /login', () => {
  renderAt('/login')

  expect(screen.getByRole('heading', { name: /login/i })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /confirmar/i })).toBeInTheDocument()
})

test('abre as orientações de recuperação sem login e permite voltar', async () => {
  const user = userEvent.setup()
  renderAt('/login')

  await user.click(screen.getByRole('link', { name: 'Esqueceu sua senha?' }))

  expect(screen.getByRole('heading', { name: 'Esqueci minha senha' })).toBeVisible()
  expect(screen.getByText(/e-mail cadastrado na sua conta/)).toBeVisible()

  await user.click(screen.getByRole('link', { name: 'Voltar para o login' }))

  expect(screen.getByRole('heading', { name: 'Login' })).toBeVisible()
})

test('atualiza o título da aba ao sair de Notificações para Usuários e permissões', async () => {
  localStorage.setItem(
    'frotamanager.dev.feature-flags',
    JSON.stringify({ gestor_notificacoes: true }),
  )
  render(
    <MemoryRouter initialEntries={['/notificacoes']}>
      <Link to="/usuarios">Abrir usuários</Link>
      <AppRoutes />
    </MemoryRouter>,
  )

  await waitFor(() => expect(document.title).toBe('Notificações — SIVOF Manager'))
  await userEvent.click(screen.getByRole('link', { name: 'Abrir usuários' }))
  await waitFor(() =>
    expect(document.title).toBe('Usuários e permissões — SIVOF Manager'),
  )
})

test('renderiza o início dentro do menu lateral', async () => {
  renderAt('/')

  expect(
    await screen.findByRole('heading', { name: 'Dashboard Principal' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /abrir menu/i })).toBeInTheDocument()
})

test('renderiza a página de perfil em /perfil', async () => {
  renderAt('/perfil')

  expect(
    await screen.findByRole('heading', { name: 'Perfil de Usuário' }),
  ).toBeInTheDocument()
  expect(screen.queryByText(/módulo em construção/i)).not.toBeInTheDocument()
})

test('abre o formulário de Atendimento SVO pelo Painel de Viagens', async () => {
  const user = userEvent.setup()
  localStorage.setItem(
    'frotamanager.dev.feature-flags',
    JSON.stringify({ gestor_svo: true }),
  )
  renderAt('/viagens')

  await user.click(await screen.findByRole('link', { name: 'Iniciar atendimento' }))
  expect(screen.getByRole('heading', { name: 'Atendimento SVO', level: 1 })).toBeVisible()
  expect(
    screen.getByRole('heading', { name: 'Dados do solicitante', level: 2 }),
  ).toBeVisible()
  expect(
    screen.getByRole('textbox', { name: /Nome completo do solicitante/ }),
  ).toBeRequired()

  await user.click(screen.getByRole('link', { name: 'Voltar para o Painel de Viagens' }))
  expect(await screen.findByRole('heading', { name: 'Painel de Viagens' })).toBeVisible()
})

test('dashboard reaproveita a sessão já validada para carregar os indicadores', async () => {
  const session = vi.spyOn(authService, 'currentUser').mockResolvedValue({
    id: 'gestor',
    nome: 'Gestor',
    email: 'gestor@example.invalid',
    permissoes: ['veiculos:ler'],
  })

  try {
    renderAt('/')

    expect(
      await screen.findByRole('heading', { name: 'Dashboard Principal' }),
    ).toBeVisible()
    expect(session).toHaveBeenCalledTimes(1)
  } finally {
    session.mockRestore()
  }
})

test('atendente SVO abre a fila e pode voltar a ela sem acessar o painel de viagens', async () => {
  const session = vi.spyOn(authService, 'currentUser').mockResolvedValue({
    id: 'atendente',
    nome: 'Atendente SVO',
    email: 'svo@example.invalid',
    permissoes: ['svo:ler', 'svo:registrar', 'viagens:acompanhar-svo'],
  })
  const fetchMock = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () =>
      Response.json({ message: { dados: [], total: 0, pagina: 1, limite: 5 } }),
    )

  try {
    const user = userEvent.setup()
    renderAt('/')
    const queue = { name: 'Solicitações SVO Pendentes', level: 1 }
    expect(await screen.findByRole('heading', queue)).toBeVisible()
    expect(
      screen.queryByRole('link', { name: 'Voltar para o Painel de Viagens' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Abrir menu' }))
    await user.click(screen.getByRole('link', { name: 'Atendimento SVO' }))
    const cancel = await screen.findByRole('link', { name: 'Cancelar' })
    expect(screen.queryByText('Voltar para a fila SVO')).not.toBeInTheDocument()
    await user.click(cancel)
    expect(await screen.findByRole('heading', queue)).toBeVisible()
  } finally {
    fetchMock.mockRestore()
    session.mockRestore()
  }
})

test('preenche dados fictícios e envia o atendimento SVO ao confirmar', async () => {
  const user = userEvent.setup()
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({}))

  try {
    renderAt('/viagens/atendimento-svo')
    const requester = await screen.findByLabelText(/Nome completo do solicitante/)
    const fillDemo = screen.getByRole('button', { name: 'Preencher com dados fictícios' })
    await user.type(requester, 'Dados reais')
    expect(fillDemo).toBeDisabled()
    await user.clear(requester)
    await user.click(fillDemo)
    expect(requester).toHaveValue('Marina Exemplo')
    await user.click(screen.getByRole('button', { name: 'Limpar dados fictícios' }))
    expect(requester).toHaveValue('')
    await user.click(
      screen.getByRole('button', { name: 'Preencher com dados fictícios' }),
    )

    for (let step = 0; step < 3; step++) {
      await user.click(screen.getByRole('button', { name: 'Continuar' }))
    }

    expect(screen.getByText('Rua Fictícia')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Registrar atendimento' }))
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) =>
          String(url).includes('/svo/atendimentos') && init?.method === 'POST',
      ),
    ).toBe(true)
  } finally {
    fetchMock.mockRestore()
  }
})

test('registra o formulário SVO e carrega as respostas nos detalhes', async () => {
  const user = userEvent.setup()
  const fill = (label: RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  const id = '11111111-1111-4111-8111-111111111111'
  const attendance = { id, status: 'Registrada', criado_em: '2026-06-10T12:00:00Z' }
  let submitted: Record<string, unknown> = {}
  const fetchMock = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url, init) => {
      if (String(url).endsWith('/svo/atendimentos') && init?.method === 'POST') {
        submitted = JSON.parse(String(init.body))
        return Response.json({ message: attendance }, { status: 201 })
      }
      if (String(url).endsWith(`/svo/atendimentos/${id}`))
        return Response.json({
          message: {
            ...attendance,
            ...submitted,
            documentos_disponiveis: ['Guia de encaminhamento ao SVO'],
          },
        })
      return Response.json({}, { status: 404 })
    })

  try {
    renderAt('/viagens/atendimento-svo')
    await screen.findByLabelText(/Nome completo do solicitante/)
    fill(/Nome completo do solicitante/, 'Marina Teste')
    fill(/Telefone para contato/, '(79) 00000-0000')
    fill(/Parentesco ou vínculo/, 'Filha')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    fill(/Data aproximada do óbito/, '2026-06-10')
    fill(/^Horário aproximado do óbito/, '08:30')
    fill(/Circunstâncias do óbito/, 'Resposta de teste')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    await chooseOption(user, screen.getByLabelText(/Estado/), 'SE')
    fill(/Município/, 'Aracaju')
    fill(/Logradouro/, 'Rua de Teste')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    await user.upload(
      screen.getByLabelText('Guia de encaminhamento ao SVO'),
      new File(['%PDF-1.7\n'], 'guia.pdf', { type: 'application/pdf' }),
    )
    await user.click(screen.getByRole('button', { name: 'Registrar atendimento' }))

    expect(
      await screen.findByRole('heading', {
        name: 'Detalhes do Atendimento SVO #11111111',
      }),
    ).toBeVisible()
    for (const value of [
      'Marina Teste',
      'Filha',
      '10/06/2026',
      '08:30',
      'Resposta de teste',
      'Rua de Teste',
      'guia.pdf',
    ]) {
      expect(screen.getByText(value)).toBeVisible()
    }
    expect(submitted).toMatchObject({
      solicitante_telefone: '79000000000',
      endereco_ocorrencia: 'Rua de Teste, Aracaju, SE',
      arquivos: [{ tipo: 'Guia de encaminhamento ao SVO', conteudo: btoa('%PDF-1.7\n') }],
    })
    expect(screen.getByRole('button', { name: 'Visualizar guia.pdf' })).toBeEnabled()
  } finally {
    fetchMock.mockRestore()
  }
})

test('navega pelo menu lateral e marca o item ativo', async () => {
  const user = userEvent.setup()
  renderAt('/')

  // No mobile o menu fica recolhido até ser aberto.
  await user.click(screen.getByRole('button', { name: /abrir menu/i }))
  await user.click(screen.getByRole('link', { name: 'Viagens' }))

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Painel de Viagens' }),
  ).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /abrir menu/i }))
  expect(screen.getByRole('link', { name: 'Viagens' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  expect(screen.queryByText(/módulo em construção/i)).not.toBeInTheDocument()
})

test('abre a exportação de relatórios pelo menu com a configuração padrão', async () => {
  vi.mocked(getReport).mockImplementation(({ kind }) =>
    Promise.resolve(kind === 'Manutenção' ? reportRows.maintenance : reportRows.trips),
  )
  const user = userEvent.setup()
  renderAt('/')

  await user.click(screen.getByRole('button', { name: /abrir menu/i }))
  await user.click(screen.getByRole('link', { name: 'Relatórios' }))

  expect(
    await screen.findByRole('heading', { name: 'Exportação de Relatórios' }),
  ).toBeInTheDocument()
  expect(
    screen.getByText('Consulte e exporte dados registrados no sistema'),
  ).toBeInTheDocument()
  expect(screen.queryByText(/módulo em construção/i)).not.toBeInTheDocument()
  expect(await screen.findByText('Mostrando 2 de 2 registros')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()

  await chooseOption(user, screen.getByLabelText('Período'), 'Mês anterior')
  await chooseOption(user, screen.getByLabelText('Tipo de Relatório'), 'Manutenção')
  await chooseOption(user, screen.getByLabelText('Veículo/Motorista'), 'ABC-1234')

  expect(
    await screen.findByRole('heading', {
      name: 'Relatório de Manutenção — Mês anterior',
    }),
  ).toBeVisible()
  expect(getReport).toHaveBeenLastCalledWith({
    kind: 'Manutenção',
    period: 'Mês anterior',
  })
  expect(await screen.findByText('Dados do sistema · ABC-1234')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Gerar Relatório' }))
  expect(await screen.findByText('Dados do sistema · ABC-1234')).toBeVisible()
})

test('imprime o relatório do cartão escolhido no primeiro clique após carregar os dados', async () => {
  vi.mocked(getReport).mockImplementation(({ kind }) =>
    Promise.resolve(kind === 'Manutenção' ? reportRows.maintenance : reportRows.trips),
  )
  const print = vi.spyOn(window, 'print').mockImplementation(() => {})
  try {
    const user = userEvent.setup()
    renderAt('/relatorios')
    await user.click(
      await screen.findByRole('button', {
        name: 'Exportar relatório de Manutenção em PDF',
      }),
    )
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    expect(
      screen.getByRole('heading', { name: 'Relatório de Manutenção — Este mês' }),
    ).toBeVisible()
    expect(getReport).toHaveBeenLastCalledWith({ kind: 'Manutenção', period: 'Este mês' })
  } finally {
    print.mockRestore()
  }
})

test('passar o mouse pelo cartão atualiza o tipo e os dados da prévia', async () => {
  vi.mocked(getReport).mockImplementation(({ kind }) =>
    Promise.resolve(kind === 'Manutenção' ? reportRows.maintenance : reportRows.trips),
  )
  const user = userEvent.setup()
  renderAt('/relatorios')

  await user.hover(await screen.findByRole('button', { name: 'Relatório de Manutenção' }))

  expect(
    await screen.findByRole('heading', { name: 'Relatório de Manutenção — Este mês' }),
  ).toBeVisible()
  expect(await screen.findByText('Mostrando 1 de 1 registros')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Relatório de Manutenção' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(getReport).toHaveBeenLastCalledWith({ kind: 'Manutenção', period: 'Este mês' })
})

test('/viagens abre o Painel de Viagens, sem redirecionar', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/', '/viagens']} initialIndex={1}>
      <AppRoutes />
      <CurrentPath />
    </MemoryRouter>,
  )

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Painel de Viagens' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('status', { name: 'URL atual' })).toHaveTextContent(
    /^\/viagens$/,
  )
  await user.click(screen.getByRole('button', { name: /abrir menu/i }))
  expect(screen.getByRole('link', { name: 'Viagens' })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('não marca o painel de Viagens ao abrir uma rota específica', async () => {
  const user = userEvent.setup()
  localStorage.setItem(
    'frotamanager.dev.feature-flags',
    JSON.stringify({ gestor_route_monitoring: true }),
  )
  renderAt('/viagens/monitoramento')

  await waitFor(() =>
    expect(document.title).toBe('Monitoramento de viagens — SIVOF Manager'),
  )
  await user.click(screen.getByRole('button', { name: /abrir menu/i }))
  expect(screen.getByRole('link', { name: 'Viagens' })).not.toHaveAttribute(
    'aria-current',
    'page',
  )
})

test.each(['/rota-que-nao-existe'])('mostra a página 404 em %s', (path) => {
  renderAt(path)

  expect(
    screen.getByRole('heading', { name: /página não encontrada/i }),
  ).toBeInTheDocument()
})

vi.mock('@/components/RequireAuth/RequireAuth', async () => {
  const { Outlet } = await import('react-router-dom')
  return { RequireAuth: () => <Outlet /> }
})
