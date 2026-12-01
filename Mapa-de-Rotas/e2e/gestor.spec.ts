import { test, expect } from '@playwright/test';

test('abre o monitoramento de viagens', async ({ page }) => {
  await page.route('**/viagens/acompanhamento', (route) =>
    route.fulfill({ status: 401, json: { message: 'Sessão não encontrada' } }),
  );
  await page.goto('/viagens');
  await expect(page.getByRole('heading', { name: 'Monitoramento de Viagens' })).toBeVisible();
  await expect(page.getByText('Entre no FrotaManager para consultar as viagens.')).toBeVisible();
});
