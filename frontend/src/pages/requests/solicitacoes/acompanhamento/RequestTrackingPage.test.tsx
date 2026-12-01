import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AppRoutes } from '@/App'
import { getRequestTracking } from '../../services/requestService'
import type { RequestTracking } from '../../types'

vi.mock('../../services/requestService', () => ({
  createRequest: vi.fn<() => Promise<never>>(),
  getRequestTracking: vi.fn<typeof getRequestTracking>(),
}))

const routePoints = [
  { lat: 10.9167, lng: -37.05 },
  { lat: 10.9472, lng: -37.0731 },
]

function makeTracking(overrides: Partial<RequestTracking> = {}): RequestTracking {
  return {
    requestId: '11111111-1111-4111-8111-111111111111',
    code: '1842',
    status: 'Aprovada',
    updatedAt: '2026-12-01T12:00:00.000Z',
    origin: 'Central SVO',
    destination: 'Hospital de Urgência de Sergipe',
    routePoints,
    distanceMeters: 2300,
    durationSeconds: 360,
    ...overrides,
  }
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(getRequestTracking).mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

test('mostra status e rota planejada retornados pela API', async () => {
  vi.mocked(getRequestTracking).mockResolvedValue(makeTracking())
  renderAt('/viagens/11111111-1111-4111-8111-111111111111')

  expect(
    await screen.findByRole('region', { name: 'Mapa da rota planejada' }),
  ).toBeVisible()
  expect(getRequestTracking).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111')
  expect(screen.getByText('Aprovada')).toBeVisible()
  expect(screen.getByText('Central SVO')).toBeVisible()
  expect(screen.getByText('Hospital de Urgência de Sergipe')).toBeVisible()
  expect(screen.getByText('2,3 km')).toBeVisible()
  expect(screen.getByText('6 min')).toBeVisible()
  expect(screen.getByText(/O sistema ainda não recebe localização GPS/)).toBeVisible()
})

test('não inventa geometria quando a solicitação não tem rota salva', async () => {
  vi.mocked(getRequestTracking).mockResolvedValue(makeTracking({ routePoints: [] }))
  renderAt('/viagens/11111111-1111-4111-8111-111111111111')

  expect(await screen.findByText('Rota planejada indisponível')).toBeVisible()
  expect(screen.queryByRole('region', { name: 'Mapa da rota planejada' })).toBeNull()
  expect(screen.getByText('Esta solicitação não possui um trajeto salvo.')).toBeVisible()
})

test('permite atualizar o status e mostra o erro até a nova consulta concluir', async () => {
  vi.mocked(getRequestTracking)
    .mockRejectedValueOnce(new Error('Falha de rede'))
    .mockResolvedValue(makeTracking())
  const user = userEvent.setup()
  renderAt('/viagens/11111111-1111-4111-8111-111111111111')

  expect(
    await screen.findByText('Não foi possível carregar o acompanhamento.'),
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

  expect(
    await screen.findByRole('region', { name: 'Mapa da rota planejada' }),
  ).toBeVisible()
  expect(getRequestTracking).toHaveBeenCalledTimes(2)
})

test('o botão atualizar busca de novo o status persistido sem simular telemetria', async () => {
  vi.mocked(getRequestTracking).mockResolvedValue(makeTracking())
  const user = userEvent.setup()
  renderAt('/viagens/11111111-1111-4111-8111-111111111111')

  await screen.findByRole('region', { name: 'Mapa da rota planejada' })
  await user.click(screen.getByRole('button', { name: 'Atualizar status' }))

  expect(getRequestTracking).toHaveBeenCalledTimes(2)
  expect(screen.getByText(/O sistema ainda não recebe localização GPS/)).toBeVisible()
})

vi.mock('@/components/RequireAuth/RequireAuth', async () => {
  const { Outlet } = await import('react-router-dom')
  return { RequireAuth: () => <Outlet /> }
})
