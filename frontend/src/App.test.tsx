import { chooseOption } from '@/test/chooseOption'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AppRoutes } from './App'
import { getReport } from '@/pages/relatorios/reportService'

vi.mock('@/pages/relatorios/reportService', () => ({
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
  expect(screen.getByRole('textbox', { name: 'Endereço de origem' })).toBeVisible()

  await user.click(screen.getByRole('link', { name: /Voltar para o Painel de Viagens/ }))
  expect(await screen.findByRole('heading', { name: 'Painel de Viagens' })).toBeVisible()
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

  await user.click(screen.getByRole('button', { name: 'Gerar Relatório' }))

  expect(
    await screen.findByRole('heading', {
      name: 'Relatório de Manutenção — Mês anterior',
    }),
  ).toBeVisible()
  expect(getReport).toHaveBeenLastCalledWith({
    kind: 'Manutenção',
    period: 'Mês anterior',
  })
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

test('marca Viagens no menu ao abrir o monitoramento', async () => {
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
  expect(screen.getByRole('link', { name: 'Viagens' })).toHaveAttribute(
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
