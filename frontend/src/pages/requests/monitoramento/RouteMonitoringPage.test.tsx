import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '@/service/api'
import { RouteMonitoringPage } from './RouteMonitoringPage'
import type { TrackedTripResponse } from '../types'

vi.mock('@/service/api', () => ({ api: vi.fn<typeof api>() }))

function tripResponse(number: number): TrackedTripResponse {
  const suffix = String(number).padStart(8, '0')
  return {
    id: `${suffix}-0000-4000-8000-${suffix}0000`,
    status: 'Agendada',
    placa: `ABC${number}D23`,
    modelo: 'Van',
    motorista_nome: `Motorista ${number}`,
    origem: `Aracaju, SE · Origem ${number}`,
    destino: `Nossa Senhora do Socorro, SE · Destino ${number}`,
    solicitante_nome: 'Maria Real',
    setor_nome: 'Operacional',
    categoria: 'Transporte de equipe',
    flag_urgencia: false,
    data_necessidade: '2026-12-01T09:00:00Z',
    geometria: {
      type: 'LineString',
      coordinates: [
        [-37.0731 + number / 1000, -10.9472],
        [-37.1224 + number / 1000, -10.8467],
      ],
    },
    distancia_m: 12400,
    duracao_s: 1800,
  }
}

const trips = Array.from({ length: 7 }, (_, index) => tripResponse(index + 1))

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(api).mockResolvedValue({ message: trips } as never)
})

test('mostra a geometria e os dados da viagem selecionada', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <RouteMonitoringPage />
    </MemoryRouter>,
  )

  const list = within(await screen.findByRole('list', { name: 'Lista de viagens' }))
  const preview = within(screen.getByRole('region', { name: 'Prévia do trajeto' }))
  expect(api).toHaveBeenCalledWith('/viagens/acompanhamento')
  expect(
    screen.getByRole('region', { name: 'Mapa da rota #00000001' }),
  ).toBeInTheDocument()
  expect(preview.getByText('Aracaju, SE · Origem 1')).toBeVisible()
  expect(preview.getByText('Nossa Senhora do Socorro, SE · Destino 1')).toBeVisible()

  await user.click(screen.getByRole('button', { name: /Rota #00000002/ }))
  expect(
    screen.getByRole('region', { name: 'Mapa da rota #00000002' }),
  ).toBeInTheDocument()
  expect(list.getByRole('button', { name: /Motorista 2/ })).toBeInTheDocument()
  expect(preview.getByText('Aracaju, SE · Origem 2')).toBeVisible()
})

test('exibe cinco viagens por página, filtra por código e mantém a prévia sincronizada', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <RouteMonitoringPage />
    </MemoryRouter>,
  )

  const list = within(await screen.findByRole('list', { name: 'Lista de viagens' }))
  const preview = within(screen.getByRole('region', { name: 'Prévia do trajeto' }))
  const previous = screen.getByRole('button', { name: 'Anterior' })
  const next = screen.getByRole('button', { name: 'Próxima' })
  expect(list.getAllByRole('listitem')).toHaveLength(5)
  expect(previous).toBeDisabled()
  expect(preview.getByText('Aracaju, SE · Origem 1')).toBeVisible()

  await user.click(next)
  expect(list.getAllByRole('listitem')).toHaveLength(2)
  expect(next).toBeDisabled()
  expect(preview.getByText('Aracaju, SE · Origem 6')).toBeVisible()
  await user.click(previous)
  expect(list.getAllByRole('listitem')).toHaveLength(5)

  await user.click(next)
  await user.type(screen.getByRole('searchbox'), '#00000007')
  expect(screen.getByText('Página 1 de 1')).toBeVisible()
  expect(list.getAllByRole('listitem')).toHaveLength(1)
  expect(preview.getByText('Aracaju, SE · Origem 7')).toBeVisible()
  expect(previous).toBeDisabled()
  expect(next).toBeDisabled()
  expect(api).toHaveBeenCalledTimes(1)
})
