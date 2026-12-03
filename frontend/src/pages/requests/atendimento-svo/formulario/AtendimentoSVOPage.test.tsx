import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { expect, test, vi } from 'vitest'
import { AtendimentoSVOPage } from './AtendimentoSVOPage'
import { createSvoAttendance } from '../services/svoApi'
import { searchAddresses } from '@/pages/requests/services/routeService'

vi.mock('../services/svoApi', () => ({
  createSvoAttendance: vi.fn<typeof createSvoAttendance>(async () => ({
    id: 'new-svo',
    status: 'Agendada',
    endereco_ocorrencia: 'Rua Exemplo',
    criado_em: '2026-12-03T12:00:00Z',
  })),
  createSvoPublicLink:
    vi.fn<() => Promise<{ id: string; token: string; expiresAt: string }>>(),
  svoDetailsPath: (id: string) => `/svo/${id}`,
}))
vi.mock('@/pages/requests/services/routeService', () => ({
  searchAddresses: vi.fn<typeof searchAddresses>(async () => [
    { label: 'Rua Exemplo, Aracaju, Sergipe', latitude: -10.94, longitude: -37.05 },
  ]),
}))
vi.mock('@/pages/requests/components/RouteMap', () => ({
  RouteMap: ({ points }: { points: unknown }) => (
    <output aria-label="Pontos no mapa">{JSON.stringify(points)}</output>
  ),
}))

function setup(publicToken?: string) {
  render(
    <MemoryRouter>
      <Routes>
        <Route
          element={
            <Outlet
              context={{
                user: {
                  permissoes: publicToken ? [] : ['svo:registrar', 'svo:gerenciar'],
                },
              }}
            />
          }
        >
          <Route index element={<AtendimentoSVOPage publicToken={publicToken} />} />
        </Route>
        <Route path="/svo/new-svo" element={<p>Chamado encaminhado</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

test('dados fictícios permitem registrar e encaminhar automaticamente ao motorista', async () => {
  setup()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Preencher com dados fictícios' }))
  await user.click(screen.getByRole('button', { name: 'Continuar' }))
  await user.click(screen.getByRole('button', { name: 'Continuar' }))
  fireEvent.change(screen.getByLabelText('Logradouro *'), {
    target: { value: 'Avenida Exemplo' },
  })
  await waitFor(() => expect(searchAddresses).toHaveBeenCalled(), { timeout: 2500 })
  await waitFor(() =>
    expect(screen.getByLabelText('Pontos no mapa')).toHaveTextContent('-10.94'),
  )
  await user.click(screen.getByRole('button', { name: 'Continuar' }))
  await user.click(screen.getByRole('button', { name: 'Registrar atendimento' }))
  await waitFor(() =>
    expect(createSvoAttendance).toHaveBeenCalledWith(
      expect.objectContaining({
        encaminhar_automaticamente: true,
      }),
      undefined,
    ),
  )
  expect(await screen.findByText('Chamado encaminhado')).toBeVisible()
})

test('formulário externo não permite gerar links nem escolher motorista', () => {
  setup('public-token')
  expect(
    screen.queryByRole('button', { name: 'Gerar link externo' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Preencher com dados fictícios' }),
  ).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Motorista responsável')).not.toBeInTheDocument()
})
