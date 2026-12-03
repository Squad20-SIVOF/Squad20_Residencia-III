import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
})

vi.mock(
  '@/pages/drivers/services/driverService',
  () => import('./fixtures/driverService'),
)
vi.mock(
  '@/pages/vehicles/services/vehicleService',
  () => import('./fixtures/vehicleService'),
)
vi.mock('leaflet', () => import('./fixtures/leaflet'))
vi.mock('@/service/authService', () => ({
  currentUser: async () => ({
    id: 'test',
    nome: 'Gestor de Frota',
    email: 'gestor@example.com',
    perfis: ['gestor_frota'],
    permissoes: [
      'solicitacoes:criar',
      'solicitacoes:ler-proprias',
      'solicitacoes:gerenciar',
      'viagens:ler-proprias',
      'viagens:gerenciar',
      'viagens:atualizar-proprias',
      'veiculos:ler',
      'veiculos:gerenciar',
      'veiculos:vistoriar-proprios',
      'motoristas:ler',
      'motoristas:gerenciar',
      'abastecimentos:ler',
      'abastecimentos:gerenciar',
      'abastecimentos:criar-proprio',
      'manutencoes:ler',
      'manutencoes:gerenciar',
      'notificacoes:ler',
      'notificacoes:gerenciar',
      'svo:registrar',
      'svo:ler',
      'obitos:ler',
      'obitos:gerenciar',
      'perfis:ler',
      'perfis:gerenciar',
      'usuarios:gerenciar-perfis',
      'usuarios:gerenciar',
      'usuarios:delegar-permissoes',
    ],
  }),
  login: vi.fn<() => Promise<void>>(),
  logout: vi.fn<() => Promise<void>>(),
}))
