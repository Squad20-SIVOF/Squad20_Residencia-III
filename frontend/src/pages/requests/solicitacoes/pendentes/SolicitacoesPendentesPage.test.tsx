import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import SolicitacoesPendentesPage from './SolicitacoesPendentesPage'
import { api } from '@/service/api'
vi.mock('@/service/api', () => ({ api: vi.fn<typeof api>() }))
const id = '11111111-1111-4111-8111-111111111111'
let total: number
beforeEach(() => {
  vi.resetAllMocks()
  total = 6
  vi.mocked(api).mockImplementation(
    async (path) =>
      ({
        message: {
          dados: [
            {
              id: path.includes('pagina=2') ? '22222222-2222-4222-8222-222222222222' : id,
              categoria: 'SVO',
              solicitante_nome: 'Maria Real',
              setor_nome: 'Operacional',
              flag_urgencia: true,
              data_necessidade: '2026-12-01T12:00:00Z',
              criado_em: '2026-12-01T12:00:00Z',
              status: path.includes('status=Recusada') ? 'Recusada' : 'Registrada',
            },
          ],
          total,
          pagina: path.includes('pagina=2') ? 2 : 1,
          limite: 5,
        },
      }) as never,
  )
})
function mount(path = '/viagens/solicitacoes') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <SolicitacoesPendentesPage />
    </MemoryRouter>,
  )
}
test('lista SVO consulta os atendimentos em todas as páginas', async () => {
  mount('/viagens/solicitacoes?tipo=SVO')
  expect(
    await screen.findByRole('heading', { name: 'Solicitações SVO Pendentes' }),
  ).toBeVisible()
  expect(api).toHaveBeenCalledWith('/svo/atendimentos?pagina=1&limite=5')
  expect(
    await screen.findByRole('link', { name: 'Analisar solicitação #11111111' }),
  ).toHaveAttribute('href', `/viagens/atendimento-svo/${id}`)
  expect(
    screen.queryByRole('link', { name: /Ver detalhes da solicitação/ }),
  ).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ver exemplos' }))
  expect(screen.getByText('Demonstração')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Ver solicitações reais' }))
  await userEvent.click(screen.getByRole('button', { name: 'Próxima' }))
  expect(await screen.findByText('Página 2 de 2')).toBeVisible()
  expect(api).toHaveBeenCalledWith('/svo/atendimentos?pagina=2&limite=5')
})

test('lista SVO vazia mostra dois exemplos com links para os detalhes', async () => {
  vi.mocked(api).mockResolvedValue({
    message: { dados: [], total: 0, pagina: 1, limite: 5 },
  })
  mount('/viagens/solicitacoes?tipo=SVO')

  expect(await screen.findByText('Demonstração')).toBeVisible()
  expect(screen.getAllByRole('article')).toHaveLength(2)
  expect(screen.queryByText(/importante/i)).not.toBeInTheDocument()
  expect(
    screen.getByRole('link', { name: 'Analisar solicitação #SVO-01' }),
  ).toHaveAttribute('href', '/viagens/atendimento-svo/exemplo-svo-01')
  expect(
    screen.queryByRole('link', { name: /Ver detalhes da solicitação/ }),
  ).not.toBeInTheDocument()
  expect(api).toHaveBeenCalledTimes(1)
})

test('atendimento SVO recusado mantém o acesso aos detalhes', async () => {
  mount('/viagens/solicitacoes?tipo=SVO&status=Recusada')
  expect(
    await screen.findByRole('link', { name: 'Ver detalhes da solicitação #11111111' }),
  ).toHaveAttribute('href', `/viagens/atendimento-svo/${id}`)
  expect(
    screen.queryByRole('link', { name: /Analisar solicitação/ }),
  ).not.toBeInTheDocument()
})

test('consulta pendentes reais e abre detalhes pelo UUID, sem ações simuladas', async () => {
  mount()
  expect(await screen.findByText('Maria Real')).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith('/solicitacoes?status=Pendente&pagina=1&limite=5')
  expect(
    screen.getByRole('link', { name: 'Ver detalhes da solicitação #11111111' }),
  ).toHaveAttribute('href', `/viagens/solicitacoes/${id}`)
  expect(screen.queryByRole('button', { name: 'Aprovar' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Recusar' })).not.toBeInTheDocument()
  expect(
    screen.getByRole('link', {
      name: 'Atribuir veículo e motorista à solicitação #11111111',
    }),
  ).toHaveAttribute('href', `/viagens/solicitacoes/${id}/atribuir`)
  expect(screen.getByText('6 pendentes')).toBeInTheDocument()
})
test('paginação consulta a próxima página na API', async () => {
  mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Próxima' }))
  expect(await screen.findByText('Página 2 de 2')).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith('/solicitacoes?status=Pendente&pagina=2&limite=5')
  expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()
})
test('busca é explicitamente limitada à página carregada', async () => {
  mount()
  await userEvent.type(await screen.findByLabelText('Buscar nesta página'), 'ausente')
  expect(
    screen.getByText('Nenhuma solicitação encontrada nesta página.'),
  ).toBeInTheDocument()
  expect(api).toHaveBeenCalledTimes(1)
})
test('erro do servidor não gera uma lista fictícia', async () => {
  vi.mocked(api).mockRejectedValue(new Error('Permissão insuficiente'))
  mount()
  expect(await screen.findByRole('alert')).toHaveTextContent('Permissão insuficiente')
  expect(screen.queryByText('Maria Real')).not.toBeInTheDocument()
})
test('sem pendências reais, mostra o estado vazio sem exemplos locais', async () => {
  vi.mocked(api).mockResolvedValue({
    message: { dados: [], total: 0, pagina: 1, limite: 5 },
  })
  mount()
  expect(await screen.findByText('Nenhuma solicitação pendente.')).toBeInTheDocument()
  expect(screen.queryByText('Demonstração')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: /Atribuir veículo e motorista/ }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()
  expect(api).toHaveBeenCalledTimes(1)
})
test('o botão Atribuir abre a tela de atribuir veículo e motorista', async () => {
  function AssignRoute() {
    return <p>Atribuindo {useParams().id}</p>
  }
  render(
    <MemoryRouter initialEntries={['/viagens/solicitacoes']}>
      <Routes>
        <Route path="/viagens/solicitacoes" element={<SolicitacoesPendentesPage />} />
        <Route path="/viagens/solicitacoes/:id/atribuir" element={<AssignRoute />} />
      </Routes>
    </MemoryRouter>,
  )
  await userEvent.click(
    await screen.findByRole('link', { name: /^Atribuir veículo e motorista/ }),
  )
  expect(screen.getByText(`Atribuindo ${id}`)).toBeInTheDocument()
})
