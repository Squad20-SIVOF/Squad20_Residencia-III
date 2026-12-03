import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { AtendimentoSVODetailsPage } from './AtendimentoSVODetailsPage'
import { getSvoAttendance, approveSvoAttendanceAutomatically } from '../services/svoApi'

vi.mock('../services/svoApi', async (original) => ({
  ...(await original<typeof import('../services/svoApi')>()),
  getSvoAttendance: vi.fn<typeof getSvoAttendance>(),
  approveSvoAttendanceAutomatically: vi.fn<typeof approveSvoAttendanceAutomatically>(),
}))
vi.mock('@/layouts/AppLayout/useSessionUser', () => ({
  useSessionUser: () => ({ permissoes: ['svo:ler', 'svo:gerenciar'] }),
}))
const id = '11111111-1111-4111-8111-111111111111'
const attendance = {
  id,
  status: 'Registrada',
  origem: 'Externo' as const,
  criado_em: '2026-12-03T12:00:00Z',
  endereco_ocorrencia: 'Rua Exemplo, Aracaju',
  falecido_nome: null,
  solicitante_nome: 'Solicitante DEMO',
  solicitante_telefone: '79000000000',
  observacoes: null,
}
beforeEach(() => {
  vi.mocked(getSvoAttendance).mockReset().mockResolvedValue(attendance)
  vi.mocked(approveSvoAttendanceAutomatically).mockReset()
})
function setup() {
  render(
    <MemoryRouter initialEntries={[`/svo/${id}`]}>
      <Routes>
        <Route path="/svo/:id" element={<AtendimentoSVODetailsPage />} />
      </Routes>
    </MemoryRouter>,
  )
}
test('aceitar solicitação externa despacha sem abrir seleção manual', async () => {
  vi.mocked(approveSvoAttendanceAutomatically).mockResolvedValue({
    id,
    status: 'Agendada',
  })
  setup()
  const button = await screen.findByRole('button', {
    name: 'Aprovar e despachar automaticamente',
  })
  vi.mocked(getSvoAttendance).mockResolvedValue({
    ...attendance,
    status: 'Agendada',
    motorista_nome: 'Motorista DEMO',
    modelo: 'SVO demonstração',
    placa: 'SVO0B01',
    viagem_status: 'Agendada',
  })
  await userEvent.click(button)
  expect(approveSvoAttendanceAutomatically).toHaveBeenCalledWith(id)
  expect(await screen.findByText('Motorista DEMO')).toBeVisible()
  expect(
    screen.queryByRole('link', { name: /Aprovar atendimento/ }),
  ).not.toBeInTheDocument()
})
test('sem recursos mantém a solicitação pendente e mostra a falha', async () => {
  vi.mocked(approveSvoAttendanceAutomatically).mockRejectedValue(
    new Error('Nenhum motorista SVO disponível'),
  )
  setup()
  await userEvent.click(
    await screen.findByRole('button', { name: 'Aprovar e despachar automaticamente' }),
  )
  expect(await screen.findByText('Nenhum motorista SVO disponível')).toBeVisible()
  expect(screen.getByText('Registrada')).toBeVisible()
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Aprovar e despachar automaticamente' }),
    ).toBeEnabled(),
  )
})
