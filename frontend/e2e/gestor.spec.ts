import { test, expect } from '@playwright/test'
import { mockApi, signIn, testCredentials } from './auth'
test.beforeEach(async ({ page }) => {
  await mockApi(page)
})
test('visitante é redirecionado ao login', async ({ page }) => {
  await page.goto('/motoristas')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible()
})
test('credenciais inválidas não liberam o painel', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('E-mail', { exact: true }).fill(testCredentials.email)
  await page.getByLabel('Senha', { exact: true }).fill('senha-incorreta')
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Não foi possível entrar')
  await expect(page).toHaveURL(/\/login$/)
})
test('login válido carrega a página inicial', async ({ page }) => {
  await signIn(page)
  await expect(
    page.getByRole('heading', { name: 'Dashboard Principal', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('main')).toBeVisible()
  await expect(
    page
      .getByRole('region', { name: 'Indicadores principais' })
      .getByRole('list', { name: 'Resumo operacional' })
      .getByText('Viagens em andamento', { exact: true }),
  ).toBeVisible()
})

test('lista do filtro de manutenção fica na frente da tabela', async ({
  page,
  isMobile,
}) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 960 })
  const vehicles = Array.from({ length: 6 }, (_, index) => ({
    id: `vehicle-${index}`,
    placa: `SVO0A0${index}`,
    modelo: 'Fiorino',
    capacidade_maxima: 60,
    quilometragem: 1000,
    status: 'ativo',
    ativo: true,
  }))
  await page.route('**/vehicles', (route) =>
    route.fulfill({ json: { message: vehicles } }),
  )
  await page.route('**/maintance', (route) =>
    route.fulfill({
      json: {
        message: [
          {
            id: 'maintenance-1',
            veiculo_id: vehicles[0]?.id,
            tipo_manutencao: 'preventiva',
            data_inicio: '2026-11-12T12:00:00Z',
            custo: 80,
            status: 'Agendada',
          },
        ],
      },
    }),
  )

  await signIn(page)
  await page.goto('/manutencoes')
  const table = page.getByRole('table', { name: 'Histórico de manutenções' })
  await expect(table).toBeVisible()
  const field = page.getByRole('combobox', { name: 'Veículo', exact: true })
  await field.click()

  const list = page.getByRole('listbox', { name: 'Veículo' })
  await expect(list).toBeVisible()
  if (!isMobile) {
    const listBox = (await list.boundingBox())!
    const tableBox = (await table.boundingBox())!
    const top = Math.max(listBox.y, tableBox.y)
    const bottom = Math.min(listBox.y + listBox.height, tableBox.y + tableBox.height)
    expect(bottom).toBeGreaterThan(top)
    const isAboveTable = await list.evaluate(
      (element, { x, y }) => element.contains(document.elementFromPoint(x, y)),
      { x: listBox.x + listBox.width / 2, y: (top + bottom) / 2 },
    )
    expect(isAboveTable).toBe(true)
  }
  await list.getByRole('option', { name: /SVO0A02/ }).click()
  await expect(field).toContainText('SVO0A02')
})

test('modo escuro preserva o dashboard e persiste ao recarregar', async ({ page }) => {
  await signIn(page)
  await expect(
    page.getByRole('heading', { name: 'Dashboard Principal', exact: true }),
  ).toBeVisible()
  const darkMode = page.getByRole('button', { name: 'Modo escuro', exact: true })
  if (!(await darkMode.isVisible()))
    await page.getByRole('button', { name: /abrir menu/i }).click()
  await darkMode.click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(
    page.getByRole('heading', { name: 'Dashboard Principal', exact: true }),
  ).toBeVisible()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(
    page.getByRole('heading', { name: 'Dashboard Principal', exact: true }),
  ).toBeVisible()
})

test('detalhes de veículo mostram histórico e vistoria, e Voltar abre a lista', async ({
  page,
}) => {
  const vehicle = {
    id: '22222222-2222-4222-8222-222222222222',
    placa: 'SVO0A01',
    modelo: 'SVO demonstração',
    tipo_combustivel: 'Diesel',
    capacidade_maxima: 60,
    quilometragem: 0,
    ultimo_km_alertado: 0,
    frota: 'SVO',
    exclusivo_svo: true,
    status: 'ativo',
    ativo: true,
  }
  await page.route('**/vehicles', (route) =>
    route.fulfill({ json: { message: [vehicle] } }),
  )
  await page.route(`**/vehicles/${vehicle.id}`, (route) =>
    route.fulfill({ json: { message: vehicle } }),
  )
  await page.route(`**/vehicles/${vehicle.id}/trips`, (route) =>
    route.fulfill({ json: { message: [] } }),
  )
  await page.route('**/maintance', (route) => route.fulfill({ json: { message: [] } }))
  await signIn(page)
  await page.goto('/veiculos')
  await page.getByRole('button', { name: /Ver detalhes do veículo/ }).click()
  await expect(
    page.getByRole('heading', { name: 'Checklist de vistorias', exact: true }),
  ).toBeVisible()
  const popupPromise = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Gerar QR Code para impressão' }).click()
  const label = await popupPromise
  await expect(label.getByRole('heading', { name: 'SIVOF · Veículo' })).toBeVisible()
  await expect(label.getByRole('img')).toHaveAttribute('src', /^data:image\/png;base64,/)
  await expect(label.getByText(vehicle.id, { exact: true })).toBeVisible()
  await label.close()
  await page.getByRole('button', { name: 'Ver histórico completo', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Histórico de viagens', exact: true })
  await expect(dialog).toBeVisible()
  await expect(
    dialog.getByText('Nenhuma viagem registrada para este veículo.'),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Fechar', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  await page.getByRole('button', { name: 'Editar veículo', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Editar veículo', exact: true }),
  ).toBeVisible()
  const backToVehicles = page.getByRole('link', {
    name: 'Voltar para Veículos',
    exact: true,
  })
  await expect(backToVehicles).toHaveAttribute('href', '/veiculos')
  await backToVehicles.click()
  await expect(
    page.getByRole('heading', { name: 'Controle de Veículos', exact: true }),
  ).toBeVisible()
})

test('solicitações consultam a API e cancelamento aguarda confirmação do servidor', async ({
  page,
}, testInfo) => {
  const id = '11111111-1111-4111-8111-111111111111'
  let cancelled = false
  const record = () => ({
    id,
    solicitante_id: null,
    solicitante_nome: 'Solicitante de teste',
    setor_nome: 'Operacional',
    categoria: 'SVO',
    flag_urgencia: true,
    data_necessidade: '2026-12-01T12:00:00Z',
    criado_em: '2026-11-12T12:00:00Z',
    status: cancelled ? 'Cancelada' : 'Pendente',
    pode_editar: false,
    pode_cancelar: !cancelled,
    historico: cancelled
      ? [
          {
            id: 'historico-teste',
            status_anterior: 'Pendente',
            status_novo: 'Cancelada',
            data_hora: '2026-11-12T13:00:00Z',
            motivo: 'Reprogramação',
          },
        ]
      : [],
  })
  await page.route('**/api/solicitacoes**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'PATCH') {
      expect(url.pathname).toBe(`/api/solicitacoes/${id}/cancelar`)
      expect(request.postDataJSON()).toEqual({ motivo: 'Reprogramação' })
      cancelled = true
      await route.fulfill({ json: { message: record() } })
    } else if (url.pathname === '/api/solicitacoes') {
      expect(url.searchParams.get('status')).toBe('Pendente')
      await route.fulfill({
        json: { message: { dados: [record()], total: 1, pagina: 1, limite: 20 } },
      })
    } else {
      expect(url.pathname).toBe(`/api/solicitacoes/${id}`)
      await route.fulfill({ json: { message: record() } })
    }
  })
  await signIn(page)
  await page.goto('/viagens/solicitacoes')
  await expect(page.getByText('Solicitante de teste', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('link', {
      name: 'Atribuir veículo e motorista à solicitação #11111111',
    }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Aprovar', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Recusar', exact: true })).toHaveCount(0)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true)
  await page.screenshot({
    path: testInfo.outputPath('solicitacoes-lista.png'),
    animations: 'disabled',
    fullPage: true,
  })
  await page.getByRole('link', { name: 'Ver detalhes da solicitação #11111111' }).click()
  await expect(
    page.getByRole('heading', { name: 'Detalhes da Solicitação #11111111' }),
  ).toBeVisible()
  await expect(page.getByText('Solicitante de teste', { exact: true })).toBeVisible()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true)
  await page.screenshot({
    path: testInfo.outputPath('solicitacoes-detalhes.png'),
    animations: 'disabled',
    fullPage: true,
  })
  await page.getByRole('button', { name: 'Cancelar solicitação', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Confirmar cancelamento', exact: true }),
  ).toBeDisabled()
  await page.getByLabel('Motivo do cancelamento').fill('Reprogramação')
  await page.getByRole('button', { name: 'Confirmar cancelamento', exact: true }).click()
  await expect(page.getByText('Cancelada', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Cancelar solicitação', exact: true }),
  ).toHaveCount(0)
})
