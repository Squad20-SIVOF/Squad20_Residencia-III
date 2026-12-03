import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, test, vi } from 'vitest'
import { AppLayout } from '@/layouts/AppLayout'
import AbastecimentosPage from '@/pages/abastecimentos/historico/AbastecimentosPage'
import { fuelService } from '@/pages/abastecimentos/services/fuelService'
import { getAlertSummary } from '@/service/alertService'
import * as apiService from '@/service/api'
import { currentUser } from '@/service/authService'
import { NotificationsPage } from './NotificationsPage'

vi.mock('@/service/authService', () => ({ currentUser: vi.fn<typeof currentUser>() }))
vi.mock('@/service/alertService', () => ({
  getAlertSummary: vi.fn<typeof getAlertSummary>(),
}))

test('ordena alertas por prioridade e abre o abastecimento mantendo o estado de leitura', async () => {
  sessionStorage.clear()
  vi.mocked(currentUser).mockResolvedValue({
    id: 'gestor',
    nome: 'Gestor',
    email: 'gestor@example.invalid',
    permissoes: ['motoristas:ler', 'manutencoes:ler', 'abastecimentos:ler'],
  })
  vi.mocked(getAlertSummary).mockResolvedValue({
    cnh: {
      total: 1,
      criticas: 1,
      itens: [
        {
          id: 'm1',
          nome: 'João Oliveira',
          validade_cnh: '2026-11-05',
          dias_restantes: -5,
          severity: 'critica',
        },
      ],
    },
    manutencao: {
      total: 1,
      criticas: 0,
      itens: [
        {
          id: 'v1',
          placa: 'ABC1D23',
          quilometragem: 45320,
          km_restantes: 100,
          severity: 'aviso',
        },
      ],
    },
  })
  using fuel = vi.spyOn(fuelService, 'list').mockResolvedValue([
    {
      id: 'registro-1',
      veiculo_id: 'v1',
      motorista_id: 'm1',
      data_abastecimento: new Date().toISOString(),
      combustivel: 'Gasolina',
      posto: 'Posto Sul',
      litros: 30,
      preco_litro: 8.5,
      valor_total: 255,
      km_momento_abastecimento: 45320,
      alerta_teto_excedido: false,
      placa: 'ABC1D23',
      modelo: 'Fiat Fiorino',
      identificacao: 'SVO-128',
      motorista_nome: 'João Oliveira',
      teto_gasto_mensal: null,
    },
  ])
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/notificacoes']}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/notificacoes" element={<NotificationsPage />} />
          <Route
            path="/abastecimentos"
            element={
              <>
                <AbastecimentosPage />
                <Link to="/notificacoes">Voltar às notificações</Link>
              </>
            }
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  )

  const feed = within(
    await screen.findByRole('region', { name: 'Lista de notificações' }),
  )
  const sidebar = within(screen.getByRole('complementary'))
  const notificationLink = sidebar.getByText('Notificações').closest('a')
  expect(notificationLink).toHaveTextContent('3 notificações não lidas')
  expect(feed.getByRole('button', { name: 'Todas (3)' })).toBeVisible()
  expect(getAlertSummary).toHaveBeenCalledTimes(1)
  expect(feed.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
    'CNH vencida',
    'Revisão próxima',
    'Abastecimento registrado',
  ])
  expect(feed.getByRole('link', { name: 'Ver motorista' })).toHaveAttribute(
    'href',
    '/motoristas/m1',
  )
  expect(feed.getByRole('link', { name: 'Ver manutenção' })).toHaveAttribute(
    'href',
    '/manutencoes?placa=ABC1D23',
  )
  expect(screen.getByText('2 alertas precisam da sua atenção')).toBeVisible()

  await user.click(feed.getByRole('link', { name: 'Ver abastecimento' }))
  const details = within(
    await screen.findByRole('dialog', { name: 'Detalhes do abastecimento' }),
  )
  expect(notificationLink).toHaveTextContent('2 notificações não lidas')
  expect(details.getByText('Posto Sul')).toBeVisible()
  await user.click(details.getByRole('button', { name: 'Fechar' }))
  expect(
    screen.queryByRole('dialog', { name: 'Detalhes do abastecimento' }),
  ).not.toBeInTheDocument()
  expect(fuel).toHaveBeenCalledTimes(2)

  await user.click(screen.getByRole('link', { name: 'Voltar às notificações' }))
  await user.click(await screen.findByRole('button', { name: 'Não lidas (2)' }))
  expect(
    screen.queryByRole('heading', { name: 'Abastecimento registrado' }),
  ).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Marcar como lida: CNH vencida/ }))
  expect(notificationLink).toHaveTextContent('1 notificação não lida')
  await user.click(screen.getByRole('button', { name: 'Marcar todas como lidas' }))
  expect(screen.getByText('Nenhuma notificação não lida.')).toBeVisible()
  expect(notificationLink).toHaveTextContent(/^Notificações$/)
})

test('solicitante vê decisões próprias e abre a solicitação marcando a notificação como lida', async () => {
  sessionStorage.clear()
  vi.mocked(currentUser).mockResolvedValue({
    id: 'solicitante',
    nome: 'Solicitante',
    email: 'solicitante@example.invalid',
    permissoes: ['solicitacoes:ler-proprias'],
  })
  const approvedId = '11111111-1111-4111-8111-111111111111'
  const rejectedId = '22222222-2222-4222-8222-222222222222'
  using api = vi.spyOn(apiService, 'api').mockResolvedValue({
    message: [
      {
        id: 'aprovada',
        mensagem: `Sua solicitação #${approvedId} foi aprovada e uma viagem foi agendada.`,
        criado_em: '2026-12-02T14:00:00Z',
      },
      {
        id: 'recusada',
        mensagem: `Sua solicitação #${rejectedId} foi recusada. Motivo: Frota indisponível`,
        criado_em: '2026-12-02T12:00:00Z',
      },
    ],
  })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/notificacoes']}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/notificacoes" element={<NotificationsPage />} />
          <Route path="/viagens/solicitacoes/:id" element={<h1>Detalhes da viagem</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )

  const feed = within(
    await screen.findByRole('region', { name: 'Lista de notificações' }),
  )
  expect(api).toHaveBeenCalledWith('/notification/decisoes-de-viagem')
  expect(feed.getAllByRole('heading').map(({ textContent }) => textContent)).toEqual([
    'Solicitação aprovada',
    'Solicitação recusada',
  ])
  expect(feed.getByText(/Motivo: Frota indisponível/)).toBeVisible()
  expect(screen.queryByText(/pendências de CNH/)).not.toBeInTheDocument()
  const notificationLink = within(screen.getByRole('complementary'))
    .getByText('Notificações')
    .closest('a')
  expect(notificationLink).toHaveTextContent('2 notificações não lidas')
  const approved = within(feed.getAllByRole('article')[0]!).getByRole('link', {
    name: 'Ver solicitação',
  })
  expect(approved).toHaveAttribute('href', `/viagens/solicitacoes/${approvedId}`)
  await user.click(approved)
  expect(screen.getByRole('heading', { name: 'Detalhes da viagem' })).toBeVisible()
  expect(notificationLink).toHaveTextContent('1 notificação não lida')
})

test('atendente é avisado sobre atendimentos SVO na fila de pendentes', async () => {
  sessionStorage.clear()
  vi.mocked(currentUser).mockResolvedValue({
    id: 'atendente',
    nome: 'Atendente SVO',
    email: 'atendente@example.invalid',
    permissoes: ['svo:registrar', 'svo:ler', 'obitos:ler'],
  })
  const id = '11111111-1111-4111-8111-111111111111'
  using api = vi
    .spyOn(apiService, 'api')
    .mockResolvedValueOnce({
      message: {
        dados: [{ id, status: 'Registrada', criado_em: '2026-12-03T14:00:00Z' }],
        total: 1,
        pagina: 1,
        limite: 100,
      },
    })
    .mockResolvedValue({
      message: { dados: [], total: 0, pagina: 1, limite: 100 },
    })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/notificacoes']}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/notificacoes" element={<NotificationsPage />} />
          <Route
            path="/viagens/atendimento-svo/:id"
            element={<h1>Detalhes do atendimento</h1>}
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  )

  expect(
    await screen.findByRole('heading', { name: 'Solicitação SVO pendente' }),
  ).toBeVisible()
  expect(api).toHaveBeenCalledWith('/svo/atendimentos?pagina=1&limite=100')
  const notificationLink = within(screen.getByRole('complementary'))
    .getByText('Notificações')
    .closest('a')
  expect(notificationLink).toHaveTextContent('1 notificação não lida')
  const attendance = screen.getByRole('link', { name: 'Ver atendimento' })
  expect(attendance).toHaveAttribute('href', `/viagens/atendimento-svo/${id}`)
  await user.click(attendance)
  expect(screen.getByRole('heading', { name: 'Detalhes do atendimento' })).toBeVisible()
  expect(notificationLink).toHaveTextContent(/^Notificações$/)

  await user.click(notificationLink!)
  expect(await screen.findByText('Nenhuma notificação encontrada.')).toBeVisible()
})
