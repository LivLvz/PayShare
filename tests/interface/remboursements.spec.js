// Fonctionnalité 4 — Suggérer les remboursements : critères d'acceptation de
// SPEC.md, vérifiés dans la page. Un describe par groupe de critères.
//
// Un virement est un élément (rôle « listitem ») de la zone Remboursements.
import { test, expect } from '@playwright/test';
import { addParticipants, removeParticipant, participantRows, settle } from './aides-participants.js';

const NO_TRANSFER = 'Aucun remboursement nécessaire.';
const TOLERANCE = 1; // px, pour les arrondis de positionnement

test.use({ actionTimeout: 5_000 });

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

const zoneOf = (page, name) => page.getByRole('region', { name, exact: true });
const transferRows = (page) => zoneOf(page, 'Remboursements').getByRole('listitem');
const expenseRow = (page) => zoneOf(page, 'Dépenses').getByRole('listitem');
const clickIn = (scope, name) => scope.getByRole('button', { name, exact: true }).click();

async function createExpense(page, { amount = '20', payer = 'Anne' } = {}) {
  const zone = zoneOf(page, 'Nouvelle dépense');
  await zone.getByLabel('Libellé', { exact: true }).fill('Courses');
  await zone.getByLabel('Montant (€)', { exact: true }).fill(amount);
  await zone.getByLabel('Payeur', { exact: true }).selectOption({ label: payer });
  await clickIn(zone, 'Ajouter la dépense');
}

// La zone affiche exactement ces virements, dans cet ordre, sans `aucun-remboursement`.
// Playwright y confond les espaces : leur nature est vérifiée par un test dédié.
async function expectTransfers(page, lines) {
  await expect(transferRows(page)).toHaveText(lines);
  await expect(zoneOf(page, 'Remboursements').getByText(NO_TRANSFER)).toHaveCount(0);
}

// Sous son titre, la zone affiche seulement le texte `aucun-remboursement`.
const expectNoTransfer = (page) =>
  expect(zoneOf(page, 'Remboursements'))
    .toHaveText(/^\s*Remboursements\s*Aucun remboursement nécessaire\.\s*$/, { useInnerText: true });

test.describe('Affichage', () => {
  test('Montant de plus de trois chiffres avant la virgule : espaces insécables dans « 1 234,50 € »', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    await createExpense(page, { amount: '2469' });
    await expect(transferRows(page)).toHaveCount(1);
    // Texte brut : Playwright confond les espaces quand il compare des textes.
    const text = await transferRows(page).evaluate((element) => element.textContent.trim());
    expect(text).toBe('Bruno doit 1\u202F234,50\u00A0€ à Anne');
  });

  for (const { title, expenses, lines } of [
    {
      title: 'Montants différents : du plus gros au plus petit',
      expenses: [{ amount: '25', payer: 'Anne' }, { amount: '5', payer: 'Bruno' }],
      lines: ['Chloé doit 10,00 € à Anne', 'Bruno doit 5,00 € à Anne'],
    },
    {
      title: 'Montants égaux payés par deux participants : ordre d\'ajout de celui qui doit',
      expenses: [{ amount: '30', payer: 'Anne' }],
      lines: ['Bruno doit 10,00 € à Anne', 'Chloé doit 10,00 € à Anne'],
    },
    {
      title: 'Montants égaux reçus par deux participants : ordre d\'ajout de celui qui reçoit',
      expenses: [{ amount: '15', payer: 'Anne' }, { amount: '15', payer: 'Bruno' }],
      lines: ['Chloé doit 5,00 € à Anne', 'Chloé doit 5,00 € à Bruno'],
    },
  ]) {
    test(title, async ({ page }) => {
      await addParticipants(page, ['Anne', 'Bruno', 'Chloé']);
      for (const expense of expenses) await createExpense(page, expense);
      await expectTransfers(page, lines);
    });
  }

  test('Virement trop long à 360 px : entier, sur plusieurs lignes, sans défilement horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await addParticipants(page, ['WWWWWWWWWWWWWWWWWWWW', 'MMMMMMMMMMMMMMMMMMMM']);
    await createExpense(page, { amount: '99999,99', payer: 'WWWWWWWWWWWWWWWWWWWW' });
    await expectTransfers(page, ['MMMMMMMMMMMMMMMMMMMM doit 49 999,99 € à WWWWWWWWWWWWWWWWWWWW']);

    // Un Range mesure le texte entier, même une partie coupée à l'affichage : il ne
    // doit dépasser ni de la fenêtre, ni d'un élément qui coupe son contenu (sans
    // coupure, le navigateur ne dessine pas de « … »).
    const { cut, multiline } = await transferRows(page).evaluate((element, tolerance) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const text = range.getBoundingClientRect();
      const lines = [...range.getClientRects()];
      const exceeds = (box) => text.left < box.left - tolerance || text.right > box.right + tolerance
        || text.top < box.top - tolerance || text.bottom > box.bottom + tolerance;
      const clipping = [element, ...element.querySelectorAll('*')];
      for (let node = element.parentElement; node; node = node.parentElement) clipping.push(node);
      return {
        cut: text.left < -tolerance || text.right > document.documentElement.clientWidth + tolerance
          || clipping.some((node) => getComputedStyle(node).overflow !== 'visible' && exceeds(node.getBoundingClientRect())),
        // La dernière ligne commence sous la fin de la première.
        multiline: Math.max(...lines.map((line) => line.top)) >= Math.min(...lines.map((line) => line.bottom)) - tolerance,
      };
    }, TOLERANCE);
    expect(cut, 'texte coupé').toBe(false);
    expect(multiline, 'sur plusieurs lignes').toBe(true);

    const { content, visible } = await page.evaluate(() => ({
      content: document.documentElement.scrollWidth,
      visible: document.documentElement.clientWidth,
    }));
    expect(content, 'largeur du contenu ≤ largeur visible').toBeLessThanOrEqual(visible);
  });

  for (const { title, names, payers } of [
    { title: 'Sans participant', names: [], payers: [] },
    { title: 'Sans dépense', names: ['Anne', 'Bruno'], payers: [] },
    { title: 'Dépenses déjà équilibrées', names: ['Anne', 'Bruno'], payers: ['Anne', 'Bruno'] },
  ]) {
    test(`${title} : seulement « Aucun remboursement nécessaire. »`, async ({ page }) => {
      await addParticipants(page, names);
      for (const payer of payers) await createExpense(page, { amount: '10', payer });
      await expect(expenseRow(page)).toHaveCount(payers.length);
      await expectNoTransfer(page);
    });
  }
});

test.describe('Mise à jour', () => {
  test.describe('Anne et Bruno, 20,00 € payés par Anne', () => {
    test.beforeEach(async ({ page }) => {
      await addParticipants(page, ['Anne', 'Bruno']);
      await createExpense(page);
    });

    // Couvre aussi le scénario « un virement » de l'Affichage : mêmes étapes, même résultat.
    test('Dépense créée : une seule ligne, « Bruno doit 10,00 € à Anne », sans le texte « Aucun remboursement nécessaire. »', async ({ page }) => {
      await expectTransfers(page, ['Bruno doit 10,00 € à Anne']);
    });

    test('Montant d\'une dépense modifié : le montant du virement change', async ({ page }) => {
      const row = expenseRow(page);
      await clickIn(row, 'Modifier');
      await row.getByLabel('Montant (€)', { exact: true }).fill('30');
      await clickIn(row, 'Valider');
      await expectTransfers(page, ['Bruno doit 15,00 € à Anne']);
    });

    test('Payeur d\'une dépense modifié : le virement change de sens', async ({ page }) => {
      const row = expenseRow(page);
      await clickIn(row, 'Modifier');
      await row.getByLabel('Payeur', { exact: true }).selectOption({ label: 'Bruno' });
      await clickIn(row, 'Valider');
      await expectTransfers(page, ['Anne doit 10,00 € à Bruno']);
    });

    test('Dernière dépense supprimée : seulement « Aucun remboursement nécessaire. »', async ({ page }) => {
      await clickIn(expenseRow(page), 'Supprimer');
      await clickIn(expenseRow(page), 'Supprimer');
      await expectNoTransfer(page);
    });

    test('Création refusée : le virement ne change pas', async ({ page }) => {
      await createExpense(page, { amount: 'abc' });
      await expect(page.getByText('Saisis un montant positif, avec au plus 2 décimales.', { exact: true })).toBeVisible();
      await expectTransfers(page, ['Bruno doit 10,00 € à Anne']);
    });

    test('Modification en cours, puis annulée : le virement ne change ni avant ni après « Annuler »', async ({ page }) => {
      const row = expenseRow(page);
      const amount = row.getByLabel('Montant (€)', { exact: true });
      await clickIn(row, 'Modifier');
      await amount.fill('50');
      await settle(page);
      await expectTransfers(page, ['Bruno doit 10,00 € à Anne']);
      await clickIn(row, 'Annuler');
      await expect(amount).toHaveCount(0);
      await expectTransfers(page, ['Bruno doit 10,00 € à Anne']);
    });

    test('Renommage en cours : le virement garde le nom enregistré', async ({ page }) => {
      const row = participantRows(page).nth(1);
      await clickIn(row, 'Renommer');
      await row.getByRole('textbox').fill('Benoît');
      await settle(page);
      await expectTransfers(page, ['Bruno doit 10,00 € à Anne']);
    });

    test('Confirmation de retrait affichée : le virement ne change pas', async ({ page }) => {
      await clickIn(participantRows(page).nth(1), 'Retirer');
      await expect(page.getByText('Retirer Bruno du groupe\u00A0? Ses parts seront réparties entre les autres participants.', { exact: true })).toBeVisible();
      await expectTransfers(page, ['Bruno doit 10,00 € à Anne']);
    });

    test('Confirmation de suppression affichée : le virement ne change pas', async ({ page }) => {
      await clickIn(expenseRow(page), 'Supprimer');
      await expect(expenseRow(page).getByText(/^Supprimer la dépense/)).toBeVisible();
      await expectTransfers(page, ['Bruno doit 10,00 € à Anne']);
    });
  });

  test('Participant ajouté : un virement de plus, et les montants changent', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    await createExpense(page, { amount: '30' });
    await addParticipants(page, ['Chloé']);
    await expectTransfers(page, ['Bruno doit 10,00 € à Anne', 'Chloé doit 10,00 € à Anne']);
  });

  test.describe('Anne, Bruno et Chloé, 30,00 € payés par Anne', () => {
    test.beforeEach(async ({ page }) => {
      await addParticipants(page, ['Anne', 'Bruno', 'Chloé']);
      await createExpense(page, { amount: '30' });
    });

    test('Participant retiré : son virement disparaît, et le montant de l\'autre change', async ({ page }) => {
      await removeParticipant(page, 'Chloé');
      await expectTransfers(page, ['Bruno doit 15,00 € à Anne']);
    });

    test('Participant renommé : son nom change, ni les montants ni l\'ordre', async ({ page }) => {
      const row = participantRows(page).nth(1);
      await clickIn(row, 'Renommer');
      await row.getByRole('textbox').fill('Zoé');
      await clickIn(row, 'Valider');
      await expectTransfers(page, ['Zoé doit 10,00 € à Anne', 'Chloé doit 10,00 € à Anne']);
    });
  });
});
