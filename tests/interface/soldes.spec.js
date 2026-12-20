// Fonctionnalité 3 — Afficher les soldes : critères d'acceptation de SPEC.md,
// vérifiés dans la page. Un describe par groupe de critères.
import { test, expect } from '@playwright/test';
import { addParticipants, rowOf, nameIn, expectBelow } from './aides-participants.js';

const HEIGHT = 800;
const TOLERANCE = 1; // px, pour les arrondis de positionnement
const TWENTY_W = 'WWWWWWWWWWWWWWWWWWWW';

// Textes `solde`, `total-paye` et `part` de l'annexe : espace insécable (U+00A0)
// avant « : », puis un montant non vide (au moins un chiffre, et « € »).
const AMOUNT = '[^€]*\\d[^€]*€';
const BALANCE = `Solde\u00A0: ${AMOUNT}`;
const PAID = `Payé\u00A0: ${AMOUNT}`;
const SHARE = `Part\u00A0: ${AMOUNT}`;

test.use({ actionTimeout: 5_000 });

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

async function createExpense(page, { amount = '20', payer = 'Anne' } = {}) {
  const zone = page.getByRole('region', { name: 'Nouvelle dépense', exact: true });
  await zone.getByLabel('Libellé', { exact: true }).fill('Courses');
  await zone.getByLabel('Montant (€)', { exact: true }).fill(amount);
  await zone.getByLabel('Payeur', { exact: true }).selectOption({ label: payer });
  await zone.getByRole('button', { name: 'Ajouter la dépense', exact: true }).click();
}

// L'élément de la ligne qui contient exactement ce texte. Une expression
// régulière, car Playwright confond les espaces quand il compare des chaînes.
const textIn = (row, pattern) => row.getByText(new RegExp(`^${pattern}$`));

// « À droite, à la même hauteur » : l'un commence après la fin de l'autre, et
// leurs hauts comme leurs bas sont décalés de moins d'une demi-ligne.
async function expectBeside(left, right) {
  const a = await left.boundingBox();
  const b = await right.boundingBox();
  const halfLine = Math.min(a.height, b.height) / 2;
  expect(b.x, 'à droite').toBeGreaterThanOrEqual(a.x + a.width - TOLERANCE);
  expect(Math.abs(a.y - b.y), 'hauts alignés').toBeLessThan(halfLine);
  expect(Math.abs(a.y + a.height - b.y - b.height), 'bas alignés').toBeLessThan(halfLine);
}

// Le texte ne dépasse ni de la fenêtre, ni d'un élément qui coupe son contenu.
// Un Range mesure le texte entier, même la partie coupée à l'affichage.
async function expectFullyShown(locator) {
  const hidden = await locator.evaluate((element, tolerance) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    let left = 0;
    let right = document.documentElement.clientWidth;
    for (let node = element; node; node = node.parentElement) {
      if (getComputedStyle(node).overflowX === 'visible') continue;
      const box = node.getBoundingClientRect();
      left = Math.max(left, box.left);
      right = Math.min(right, box.right);
    }
    return text.left < left - tolerance || text.right > right + tolerance;
  }, TOLERANCE);
  expect(hidden, 'texte coupé').toBe(false);
}

test.describe('Affichage', () => {
  test('Contenu d\'une ligne avec une dépense : nom, solde, payé, part, « Renommer », « Retirer », dans cet ordre', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    await createExpense(page);
    for (const name of ['Anne', 'Bruno']) {
      const content = [name, BALANCE, PAID, SHARE, 'Renommer', 'Retirer'].join('\\s*');
      await expect(rowOf(page, name)).toHaveText(new RegExp(`^\\s*${content}\\s*$`), { useInnerText: true });
    }
  });

  test('Contenu d\'une ligne sans dépense : solde, payé et part sont affichés', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    for (const name of ['Anne', 'Bruno']) {
      for (const pattern of [BALANCE, PAID, SHARE]) {
        await expect(textIn(rowOf(page, name), pattern)).toBeVisible();
      }
    }
  });

  for (const width of [360, 768, 1280]) {
    test(`${width} px de large : le solde est à côté du nom, le reste en dessous`, async ({ page }) => {
      await page.setViewportSize({ width, height: HEIGHT });
      await addParticipants(page, ['Anne', 'Bruno']);
      await createExpense(page);
      const row = rowOf(page, 'Anne');
      const name = nameIn(row, 'Anne');
      await expectBeside(name, textIn(row, BALANCE));
      await expectBelow(name, textIn(row, PAID), 'total payé sous le nom');
      await expectBelow(name, textIn(row, SHARE), 'part sous le nom');
      for (const button of ['Renommer', 'Retirer']) {
        await expectBelow(name, row.getByRole('button', { name: button, exact: true }), `« ${button} » sous le nom`);
      }
    });
  }

  for (const { width, title, truncated } of [
    { width: 360, title: 'la largeur manque, le nom est tronqué par « … »', truncated: true },
    { width: 1280, title: 'la largeur suffit, le nom est affiché en entier', truncated: false },
  ]) {
    test(`Nom de 20 caractères à ${width} px : ${title}, et le solde est entier à côté`, async ({ page }) => {
      await page.setViewportSize({ width, height: HEIGHT });
      await addParticipants(page, [TWENTY_W, 'Bruno']);
      await createExpense(page, { amount: '99999,99', payer: 'Bruno' });
      const row = rowOf(page, TWENTY_W);
      const name = nameIn(row, TWENTY_W);
      const balance = textIn(row, BALANCE);
      if (truncated) {
        // Le « … » dessiné par le navigateur n'est pas dans le texte de la page :
        // on vérifie ce qui le produit, un texte qui déborde et text-overflow.
        const overflows = await name.evaluate((element) => element.scrollWidth > element.clientWidth);
        expect(overflows, 'nom plus large que sa place').toBe(true);
        await expect(name).toHaveCSS('overflow-x', /hidden|clip/);
        await expect(name).toHaveCSS('text-overflow', 'ellipsis');
      } else {
        await expectFullyShown(name);
      }
      await expectFullyShown(balance);
      await expectBeside(name, balance);
    });
  }
});
