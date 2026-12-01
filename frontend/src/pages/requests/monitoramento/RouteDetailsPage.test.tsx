import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, test, vi } from 'vitest'
import { api } from '@/service/api'
import { RouteDetailsPage } from './RouteDetailsPage'

vi.mock('@/service/api', () => ({ api: vi.fn<typeof api>() }))

const tripId = '11111111-1111-4111-8111-111111111111'

test('mostra detalhes e mapa com dados reais de acompanhamento', async () => {
  vi.mocked(api).mockResolvedValue({
    message: [
      {
        id: tripId,
        status: 'Em andamento',
        placa: 'ABC1D23',
        modelo: 'Van',
        motorista_nome: 'João da Silva',
        origem: 'Aracaju, SE · Praça Fausto Cardoso',
        destino: 'Nossa Senhora do Socorro, SE · Hospital Regional',
        solicitante_nome: 'Maria Santos',
        setor_nome: 'Operacional',
        categoria: 'Transporte de equipe',
        flag_urgencia: false,
        data_necessidade: '2026-12-01T09:00:00Z',
        geometria: {
          type: 'LineString',
          coordinates: [
            [-37.0731, -10.9472],
            [-37.1224, -10.8467],
          ],
        },
        distancia_m: 12400,
        duracao_s: 1800,
      },
    ],
  } as never)

  render(
    <MemoryRouter initialEntries={[`/viagens/monitoramento/${tripId}`]}>
      <Routes>
        <Route path="/viagens/monitoramento/:tripId" element={<RouteDetailsPage />} />
      </Routes>
    </MemoryRouter>,
  )

  expect(
    await screen.findByRole('heading', { name: 'Detalhes da Rota #11111111' }),
  ).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith('/viagens/acompanhamento')
  expect(
    screen.getByRole('region', { name: 'Mapa da rota #11111111' }),
  ).toBeInTheDocument()

  const route = within(screen.getByRole('region', { name: 'Informações da viagem' }))
  expect(route.getByText('Aracaju, SE · Praça Fausto Cardoso')).toBeInTheDocument()
  expect(
    route.getByText('Nossa Senhora do Socorro, SE · Hospital Regional'),
  ).toBeInTheDocument()
  expect(route.getByText('12,4 km')).toBeInTheDocument()
  expect(route.getByText('30 min')).toBeInTheDocument()
  expect(route.getByText('João da Silva')).toBeInTheDocument()
  expect(route.getByText('Van / ABC1D23')).toBeInTheDocument()
})
