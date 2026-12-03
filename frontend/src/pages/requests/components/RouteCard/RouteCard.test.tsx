import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouteCard, type RouteCardProps } from './RouteCard'
import { searchAddresses } from '../../services/routeService'
import type { RouteMapProps } from '../RouteMap'

vi.mock('../RouteMap', () => ({
  RouteMap: ({ onLocationSelect }: RouteMapProps) => (
    <button
      type="button"
      onClick={() => onLocationSelect?.({ lat: -10.943, lng: -37.0595 })}
    >
      Selecionar ponto de Aracaju
    </button>
  ),
}))
vi.mock('../../services/routeService', () => ({
  searchAddresses: vi.fn<typeof searchAddresses>(),
}))
const props = {
  origin: '',
  destination: '',
  originId: 'origin',
  destinationId: 'destination',
  formId: 'request',
  onOriginChange: vi.fn<RouteCardProps['onOriginChange']>(),
  onDestinationChange: vi.fn<RouteCardProps['onDestinationChange']>(),
  onOriginSelect: vi.fn<RouteCardProps['onOriginSelect']>(),
  onDestinationSelect: vi.fn<RouteCardProps['onDestinationSelect']>(),
}

beforeEach(() => vi.clearAllMocks())

test('permite selecionar coordenadas reais do mapa sem consultar endereços', async () => {
  const user = userEvent.setup()
  render(<RouteCard {...props} />)
  await user.click(screen.getByRole('button', { name: 'Marcar origem no mapa' }))
  await user.click(screen.getByRole('button', { name: 'Selecionar ponto de Aracaju' }))
  expect(props.onOriginSelect).toHaveBeenCalledWith({
    label: 'Ponto no mapa (-10.943000, -37.059500)',
    latitude: -10.943,
    longitude: -37.0595,
  })
  await user.click(screen.getByRole('button', { name: 'Marcar destino no mapa' }))
  await user.click(screen.getByRole('button', { name: 'Selecionar ponto de Aracaju' }))
  expect(props.onDestinationSelect).toHaveBeenCalledTimes(1)
  expect(searchAddresses).not.toHaveBeenCalled()
})

test('permite repetir uma busca que falhou sem apagar o endereço', async () => {
  vi.mocked(searchAddresses)
    .mockRejectedValueOnce(new Error('Serviço indisponível'))
    .mockResolvedValueOnce([
      { label: 'Jardins, Aracaju', latitude: -10.943, longitude: -37.0595 },
    ])
  const user = userEvent.setup()
  const { rerender } = render(<RouteCard {...props} />)
  await user.type(screen.getByRole('textbox', { name: 'Origem' }), 'J')
  rerender(<RouteCard {...props} origin="Jardins" />)
  await screen.findByText('Serviço indisponível', {}, { timeout: 3000 })
  await user.click(screen.getByRole('button', { name: 'Tentar buscar novamente' }))
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Jardins, Aracaju' })).toBeVisible(),
  )
  expect(searchAddresses).toHaveBeenCalledTimes(2)
})
