import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { AtendimentoSVODetailsPage } from './AtendimentoSVODetailsPage'
import {
  getSvoAttendance,
  approveSvoAttendanceAutomatically,
  rejectSvoAttendance,
} from '../services/svoApi'

vi.mock('../services/svoApi', async (original) => ({
  ...(await original<typeof import('../services/svoApi')>()),
  getSvoAttendance: vi.fn<typeof getSvoAttendance>(),
  approveSvoAttendanceAutomatically: vi.fn<typeof approveSvoAttendanceAutomatically>(),
  rejectSvoAttendance: vi.fn<typeof rejectSvoAttendance>(),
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
  vi.mocked(rejectSvoAttendance).mockReset()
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
  expect(screen.getByRole('button', { name: 'Cancelar atendimento' })).toBeEnabled()
  expect(
    screen.queryByRole('button', { name: 'Recusar atendimento' }),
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

test('atendimento registrado só permite recusa com motivo e mostra a justificativa salva', async () => {
  const user = userEvent.setup()
  const reason = 'Endereço fora da área de atendimento'
  vi.mocked(rejectSvoAttendance).mockResolvedValue({ id, status: 'Recusada' })
  setup()

  const reject = await screen.findByRole('button', { name: 'Recusar atendimento' })
  expect(
    screen.queryByRole('button', { name: 'Cancelar atendimento' }),
  ).not.toBeInTheDocument()
  await user.click(reject)

  const field = screen.getByRole('textbox', { name: 'Motivo da recusa' })
  const confirm = screen.getByRole('button', { name: 'Confirmar recusa' })
  expect(field).toBeRequired()
  expect(confirm).toBeDisabled()
  await user.type(field, ' a ')
  expect(confirm).toBeDisabled()
  expect(rejectSvoAttendance).not.toHaveBeenCalled()

  await user.clear(field)
  await user.type(field, `  ${reason}  `)
  vi.mocked(getSvoAttendance).mockResolvedValue({
    ...attendance,
    status: 'Recusada',
    motivo_recusa: reason,
  })
  await user.click(confirm)

  expect(rejectSvoAttendance).toHaveBeenCalledExactlyOnceWith(id, reason)
  expect(await screen.findByText(reason)).toBeVisible()
  expect(screen.getByText('Recusada')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Recusar atendimento' }),
  ).not.toBeInTheDocument()
})
