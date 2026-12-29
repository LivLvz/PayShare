// Socle : la page montre l'en-tête (titre « PayShare ») et les quatre zones
// de la disposition, vides, chacune avec son titre.
import { test, expect } from '@playwright/test';

const zones = ['Participants', 'Nouvelle dépense', 'Dépenses', 'Remboursements'];

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('l\'en-tête affiche le titre « PayShare »', async ({ page }) => {
  const entete = page.getByRole('banner');
  await expect(entete.getByRole('heading', { level: 1 })).toHaveText('PayShare');
});

for (const nom of zones) {
  test(`la zone « ${nom} » existe, avec son titre`, async ({ page }) => {
    // exact : sinon « Dépenses » trouverait aussi « Nouvelle dépense ».
    const zone = page.getByRole('region', { name: nom, exact: true });
    await expect(zone).toHaveCount(1);
    await expect(zone.getByRole('heading', { level: 2 })).toHaveText(nom);
  });
}
