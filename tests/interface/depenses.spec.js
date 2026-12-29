// Fonctionnalité 2 — Saisir et gérer les dépenses : critères d'acceptation de
// SPEC.md, vérifiés dans la page. Un describe par groupe de critères.
//
// Les éléments sont repérés par les libellés de SPEC.md :
// - les champs du formulaire : par leur libellé (« Libellé », « Montant (€) »…) ;
// - une ligne de dépense : un élément (rôle « listitem ») de la liste de la zone Dépenses ;
// - les champs d'une ligne en modification : par leur nom, lisible par les outils
//   et pas forcément visible : « Date », « Libellé », « Montant (€) », « Payeur »
//   (décision de l'utilisateur).
// « Dans cet ordre » s'entend dans l'ordre du document (ordre de lecture),
// pas dans la position à l'écran (décision de l'utilisateur).
import { test, expect } from '@playwright/test';
import {
  TEXTS as PARTICIPANT_TEXTS, addParticipants, settle, pasteInto, participantRows, rowOf,
  participantsZone, removeParticipant,
} from './aides-participants.js';

// Textes de l'annexe de SPEC.md, écrits en toutes lettres.
const TEXTS = {
  ...PARTICIPANT_TEXTS,
  'aucune-depense': 'Aucune dépense pour l\'instant.',
  'libelle-vide': 'Saisis un libellé.',
  'libelle-trop-long': '30 caractères maximum.',
  'montant-invalide': 'Saisis un montant positif, avec au plus 2 décimales.',
  'montant-trop-grand': '99 999,99 € maximum.',
  'payeur-manquant': 'Choisis le payeur.',
  'date-vide': 'Choisis une date.',
  'afficher-plus': 'Afficher plus',
  'afficher-moins': 'Afficher moins',
  'retrait-payeur-refuse': (name) =>
    `${name} a payé au moins une dépense : modifie ou supprime ces dépenses avant de retirer ${name}.`,
};

// Espaces des montants (annexe) : fine insécable entre les milliers, insécable avant €.
const THIN = ' ';
const NBSP = ' ';

// Date du jour fixée pour tous les tests (midi local : pas de bascule de jour).
const TODAY = '2026-12-15';

test.use({ actionTimeout: 5_000 });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00`));
  await page.goto('./');
});

const formZone = (page) => page.getByRole('region', { name: 'Nouvelle dépense', exact: true });
const listZone = (page) => page.getByRole('region', { name: 'Dépenses', exact: true });
const expenseRows = (page) => listZone(page).getByRole('list').getByRole('listitem');

const fields = (page) => {
  const zone = formZone(page);
  return {
    label: zone.getByLabel('Libellé', { exact: true }),
    amount: zone.getByLabel('Montant (€)', { exact: true }),
    payer: zone.getByLabel('Payeur', { exact: true }),
    date: zone.getByLabel('Date', { exact: true }),
    submit: zone.getByRole('button', { name: 'Ajouter la dépense', exact: true }),
  };
};

const selectedPayer = (page) => fields(page).payer.locator('option:checked');

async function createExpense(page, { label = 'Courses', amount = '12', payer = 'Anne', date = TODAY } = {}) {
  const form = fields(page);
  await form.label.fill(label);
  await form.amount.fill(amount);
  await form.payer.selectOption({ label: payer });
  await form.date.fill(date);
  await form.submit.click();
}

// Chaque élément suit le précédent dans le document.
async function expectInDocumentOrder(locators, what) {
  for (let index = 1; index < locators.length; index += 1) {
    const follows = await locators[index - 1].evaluate(
      (previous, next) => Boolean(previous.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING),
      await locators[index].elementHandle(),
    );
    expect(follows, `${what} : élément ${index + 1} après l'élément ${index}`).toBe(true);
  }
}

// Texte brut de l'élément : Playwright fusionne les espaces dans ses comparaisons
// de texte, ce qui masquerait une espace ordinaire à la place d'une insécable.
const rawText = (locator) => locator.evaluate((element) => element.textContent.trim());

test.describe('Formulaire', () => {
  test('Champs du formulaire : Libellé, Montant (€), Payeur, Date puis le bouton, Libellé et Montant vides', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const form = fields(page);
    await expectInDocumentOrder([form.label, form.amount, form.payer, form.date, form.submit], 'formulaire');
    await expect(form.label).toHaveValue('');
    await expect(form.amount).toHaveValue('');
  });

  test('Liste des payeurs : « Choisir… », Anne, Bruno, Chloé, avec « Choisir… » sélectionné', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno', 'Chloé']);
    await expect(fields(page).payer.locator('option')).toHaveText(['Choisir…', 'Anne', 'Bruno', 'Chloé']);
    await expect(selectedPayer(page)).toHaveText('Choisir…');
  });

  test('Date du jour : le champ Date contient la date du jour', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    await expect(fields(page).date).toHaveValue(TODAY);
  });
});

// Mesure l'affichage d'un libellé dans un élément qui le contient, et du reste de son texte.
// Un Range mesure le texte entier, même la partie coupée à l'affichage. Le « … » dessiné
// par le navigateur n'est pas dans le texte de la page : on vérifie ce qui le produit,
// un texte qui dépasse d'un élément qui coupe son contenu, avec text-overflow. Cette propriété
// n'agit que sur les lignes du bloc qui la porte : ce bloc doit être celui du libellé.
const measureLabel = (locator, label) => locator.evaluate((element, text) => {
  const tolerance = 1; // px, pour les arrondis de positionnement
  const rangeOf = (node, start, end) => {
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, end);
    return range;
  };
  // Les éléments qui coupent ce texte à droite ou à gauche, du plus proche à la fenêtre.
  const cutters = (range) => {
    const box = range.getBoundingClientRect();
    const exceeds = ({ left, right }) => box.left < left - tolerance || box.right > right + tolerance;
    const found = [];
    for (let node = range.startContainer.parentElement; node; node = node.parentElement) {
      if (getComputedStyle(node).overflowX !== 'visible' && exceeds(node.getBoundingClientRect())) found.push(node);
    }
    if (exceeds({ left: 0, right: document.documentElement.clientWidth })) found.push(document.documentElement);
    return found;
  };
  const rest = [];
  let shown;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const start = node.data.indexOf(text);
    if (start < 0) {
      rest.push(rangeOf(node, 0, node.length));
    } else {
      shown = rangeOf(node, start, start + text.length);
      rest.push(rangeOf(node, 0, start), rangeOf(node, start + text.length, node.length));
    }
  }
  const [cutter] = cutters(shown);
  let block = shown.startContainer.parentElement;
  while (getComputedStyle(block).display === 'inline') block = block.parentElement;
  return {
    lines: new Set([...shown.getClientRects()].map((line) => Math.round(line.top))).size,
    cut: Boolean(cutter),
    ellipsis: cutter === block && getComputedStyle(block).textOverflow === 'ellipsis',
    cutRest: rest.filter((range) => !range.collapsed && cutters(range).length > 0).map(String),
  };
}, label);

async function expectNoOverflow(page) {
  for (const [what, locator] of [['zone Dépenses', listZone(page)], ['page', page.locator('html')]]) {
    const { content, visible } = await locator.evaluate((element) => ({
      content: element.scrollWidth,
      visible: element.clientWidth,
    }));
    expect(content, `${what} : largeur du contenu ≤ largeur visible`).toBeLessThanOrEqual(visible);
  }
}

test.describe('Créer une dépense', () => {
  test.beforeEach(async ({ page }) => {
    await addParticipants(page, ['Anne']);
  });

  test('Liste vide : la zone Dépenses affiche « aucune-depense »', async ({ page }) => {
    await expect(listZone(page).getByText(TEXTS['aucune-depense'], { exact: true })).toBeVisible();
    await expect(expenseRows(page)).toHaveCount(0);
  });

  test('Dépense valide : la ligne montre date, libellé, montant, payeur et boutons ; le formulaire est réinitialisé', async ({ page }) => {
    await createExpense(page, { label: 'Courses', amount: '1234,5', payer: 'Anne', date: '2026-12-14' });
    await expect(expenseRows(page)).toHaveCount(1);
    const row = expenseRows(page).first();
    const amount = row.getByText(`1${THIN}234,50${NBSP}€`, { exact: true });
    await expectInDocumentOrder([
      row.getByText('14/12/2026', { exact: true }),
      row.getByText('Courses', { exact: true }),
      amount,
      row.getByText('Anne', { exact: true }),
      row.getByRole('button', { name: 'Modifier', exact: true }),
      row.getByRole('button', { name: 'Supprimer', exact: true }),
    ], 'ligne de dépense');
    expect(await rawText(amount)).toBe(`1${THIN}234,50${NBSP}€`);
    await expect(listZone(page).getByText(TEXTS['aucune-depense'], { exact: true })).toHaveCount(0);

    const form = fields(page);
    await expect(form.label).toHaveValue('');
    await expect(form.amount).toHaveValue('');
    await expect(selectedPayer(page)).toHaveText('Choisir…');
    await expect(form.date).toHaveValue(TODAY);
  });

  test('Normalisation du libellé : « ␣␣Courses␣␣du␣soir␣ » est affiché « Courses du soir »', async ({ page }) => {
    await createExpense(page, { label: '  Courses  du soir ' });
    await expect(expenseRows(page)).toHaveCount(1);
    expect(await rawText(expenseRows(page).first())).toContain('Courses du soir');
  });

  test('Montants acceptés : « 12 », « 12.5 », « 0,01 », « 99999,99 » affichés au format français', async ({ page }) => {
    for (const amount of ['12', '12.5', '0,01', '99999,99']) await createExpense(page, { amount });
    await expect(expenseRows(page)).toHaveCount(4);
    for (const expected of [`12,00${NBSP}€`, `12,50${NBSP}€`, `0,01${NBSP}€`, `99${THIN}999,99${NBSP}€`]) {
      const shown = listZone(page).getByText(expected, { exact: true });
      await expect(shown, expected).toHaveCount(1);
      expect(await rawText(shown), 'espaces du montant').toBe(expected);
    }
  });

  test('Libellés identiques : deux lignes « Courses »', async ({ page }) => {
    await createExpense(page, { label: 'Courses' });
    await createExpense(page, { label: 'Courses' });
    await expect(expenseRows(page).filter({ has: page.getByText('Courses', { exact: true }) })).toHaveCount(2);
  });

  for (const width of [360, 768]) {
    test.describe(`Libellé plus large que la zone, ${width} px de large`, () => {
      const label = 'WWWWWWWWWWWWWW WWWWWWWWWWWWWWW';
      const truncated = { lines: 1, cut: true, ellipsis: true, cutRest: [] };

      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await addParticipants(page, ['Bruno']);
        await createExpense(page, { label, amount: '20', date: '2026-12-14' });
      });

      test('ligne de la dépense : libellé tronqué par « … », le reste entier, rien ne dépasse', async ({ page }) => {
        const row = expenseRows(page);
        for (const text of ['14/12/2026', `20,00${NBSP}€`, 'Anne']) {
          await expect(row.getByText(text, { exact: true }), text).toBeVisible();
        }
        expect(await measureLabel(row, label)).toEqual(truncated);
        await expectNoOverflow(page);
      });

      test('confirmation de suppression : libellé tronqué par « … », le reste du texte entier, rien ne dépasse', async ({ page }) => {
        const row = expenseRows(page);
        await row.getByRole('button', { name: 'Supprimer', exact: true }).click();
        const confirmation = row.getByText(confirmDeletion(label, '14/12/2026'), { exact: true });
        await expect(confirmation).toBeVisible();
        expect(await measureLabel(confirmation, label)).toEqual(truncated);
        await expectNoOverflow(page);
      });
    });
  }

  test('Libellé moins large que la zone, 360 px de large : affiché en entier, sur une seule ligne, sans « … »', async ({ page }) => {
    const label = 'Courses du samedi au marché';
    await page.setViewportSize({ width: 360, height: 800 });
    await addParticipants(page, ['Bruno']);
    await createExpense(page, { label });
    await expect(expenseRows(page).getByText(label, { exact: true })).toBeVisible();
    expect(await measureLabel(expenseRows(page), label)).toMatchObject({ lines: 1, cut: false });
  });

  test('Dates sans limite : les dépenses du 01/01/2000 et du 01/01/2030 apparaissent', async ({ page }) => {
    await createExpense(page, { date: '2000-01-01' });
    await createExpense(page, { date: '2030-01-01' });
    await expect(expenseRows(page)).toHaveCount(2);
    for (const date of ['01/01/2000', '01/01/2030']) {
      await expect(listZone(page).getByText(date, { exact: true })).toHaveCount(1);
    }
  });

  test('Touche Entrée sans effet : dans chaque champ, la liste et la saisie ne changent pas', async ({ page }) => {
    const form = fields(page);
    await form.label.fill('Courses');
    await form.amount.fill('12');
    await form.payer.selectOption({ label: 'Anne' });
    await form.date.fill('2026-12-14');
    for (const name of ['label', 'amount', 'payer', 'date']) {
      await form[name].press('Enter');
      await settle(page);
      await expect(expenseRows(page), `Entrée dans « ${name} »`).toHaveCount(0);
    }
    await expect(form.label).toHaveValue('Courses');
    await expect(form.amount).toHaveValue('12');
    await expect(selectedPayer(page)).toHaveText('Anne');
    await expect(form.date).toHaveValue('2026-12-14');
  });
});

// --- Saisie refusée -----------------------------------------------------------

const VALID = { label: 'Courses', amount: '12', payer: 'Anne', date: '2026-12-14' };

async function fillForm(page, values) {
  const form = fields(page);
  await form.label.fill(values.label);
  await form.amount.fill(values.amount);
  await form.payer.selectOption({ label: values.payer });
  await form.date.fill(values.date);
}

const formMessage = (page, id) => formZone(page).getByText(TEXTS[id], { exact: true });

// « Sous son champ » (décision de l'utilisateur) : le message commence sous le bas
// du champ et le chevauche horizontalement.
async function expectUnder(field, message, what) {
  await expect(message, what).toBeVisible();
  const box = await field.boundingBox();
  const under = await message.boundingBox();
  expect(under.y, `${what} : sous le champ`).toBeGreaterThanOrEqual(box.y + box.height - 1);
  expect(under.x < box.x + box.width && box.x < under.x + under.width, `${what} : aligné sur le champ`).toBe(true);
}

// La liste ne change pas (toujours vide) et les champs gardent leur saisie.
async function expectNothingSaved(page, values) {
  const form = fields(page);
  await expect(expenseRows(page)).toHaveCount(0);
  await expect(form.label).toHaveValue(values.label);
  await expect(form.amount).toHaveValue(values.amount);
  await expect(selectedPayer(page)).toHaveText(values.payer);
  await expect(form.date).toHaveValue(values.date);
}

// Remplit le formulaire, clique sur « Ajouter la dépense » et vérifie le refus.
async function expectRefused(page, changes, errors) {
  const values = { ...VALID, ...changes };
  await fillForm(page, values);
  await fields(page).submit.click();
  for (const [name, id] of Object.entries(errors)) {
    await expectUnder(fields(page)[name], formMessage(page, id), id);
  }
  await expectNothingSaved(page, values);
}

test.describe('Saisie refusée', () => {
  test.beforeEach(async ({ page }) => {
    await addParticipants(page, ['Anne']);
  });

  for (const label of ['', '   ']) {
    test(`Libellé vide : « ${label} » affiche « libelle-vide » sous le champ Libellé`, ({ page }) =>
      expectRefused(page, { label }, { label: 'libelle-vide' }));
  }

  test('Montant invalide : chaque saisie refusée affiche « montant-invalide » sous le champ Montant', async ({ page }) => {
    for (const amount of ['', '0', '0,00', '-3', '12,345', '12,', '1 000', '12 €', 'abc']) {
      await expectRefused(page, { amount }, { amount: 'montant-invalide' });
    }
  });

  test('Montant trop grand : « 100000 » affiche « montant-trop-grand » sous le champ Montant', async ({ page }) => {
    await expectRefused(page, { amount: '100000' }, { amount: 'montant-trop-grand' });
    expect(await rawText(formMessage(page, 'montant-trop-grand')), 'espaces du message').toBe(TEXTS['montant-trop-grand']);
  });

  test('Payeur manquant : « Choisir… » affiche « payeur-manquant » sous le champ Payeur', ({ page }) =>
    expectRefused(page, { payer: 'Choisir…' }, { payer: 'payeur-manquant' }));

  test('Date effacée : affiche « date-vide » sous le champ Date', ({ page }) =>
    expectRefused(page, { date: '' }, { date: 'date-vide' }));

  test('Plusieurs erreurs : les trois messages s\'affichent, chacun sous son champ', ({ page }) =>
    expectRefused(
      page,
      { label: '', amount: 'abc', payer: 'Choisir…' },
      { label: 'libelle-vide', amount: 'montant-invalide', payer: 'payeur-manquant' },
    ));

  test('31ᵉ caractère tapé : le champ garde ses 30 caractères, « libelle-trop-long » affiché', async ({ page }) => {
    const { label } = fields(page);
    await label.fill('a'.repeat(30));
    await label.pressSequentially('b');
    await expect(label).toHaveValue('a'.repeat(30));
    await expectUnder(label, formMessage(page, 'libelle-trop-long'), 'libelle-trop-long');
  });

  test('Texte trop long collé : le champ garde les 30 premiers caractères, « libelle-trop-long » affiché', async ({ page }) => {
    const text = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmn';
    const { label } = fields(page);
    await pasteInto(page, label, text);
    await expect(label).toHaveValue(text.slice(0, 30));
    await expectUnder(label, formMessage(page, 'libelle-trop-long'), 'libelle-trop-long');
  });

  test('Disparition d\'un message : modifier le Montant efface « montant-invalide », pas « libelle-vide »', async ({ page }) => {
    await fillForm(page, { ...VALID, label: '', amount: 'abc' });
    await fields(page).submit.click();
    await expect(formMessage(page, 'libelle-vide')).toBeVisible();
    await expect(formMessage(page, 'montant-invalide')).toBeVisible();
    await fields(page).amount.pressSequentially('1');
    await expect(formMessage(page, 'montant-invalide')).not.toBeVisible();
    await expect(formMessage(page, 'libelle-vide')).toBeVisible();
  });
});

// --- Tri ------------------------------------------------------------------------

test.describe('Tri', () => {
  test.beforeEach(async ({ page }) => {
    await addParticipants(page, ['Anne']);
  });

  test('Date décroissante : 10/12, 14/12, 12/12 s\'affichent 14/12, 12/12, 10/12', async ({ page }) => {
    for (const date of ['2026-12-10', '2026-12-14', '2026-12-12']) await createExpense(page, { date });
    const rows = expenseRows(page);
    await expect(rows).toHaveCount(3);
    for (const [index, date] of ['14/12/2026', '12/12/2026', '10/12/2026'].entries()) {
      await expect(rows.nth(index).getByText(date, { exact: true }), `ligne ${index + 1}`).toBeVisible();
    }
  });

  test('Même date : « Fromage », créée après « Pain », est au-dessus', async ({ page }) => {
    await createExpense(page, { label: 'Pain', date: '2026-12-14' });
    await createExpense(page, { label: 'Fromage', date: '2026-12-14' });
    const rows = expenseRows(page);
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).getByText('Fromage', { exact: true })).toBeVisible();
    await expect(rows.nth(1).getByText('Pain', { exact: true })).toBeVisible();
  });
});

// --- Pagination -------------------------------------------------------------------

// Lignes affichées : visibles à l'écran.
const shownRows = (page) => expenseRows(page).filter({ visible: true });
const moreButton = (page) => listZone(page).getByRole('button', { name: TEXTS['afficher-plus'], exact: true });
const lessButton = (page) => listZone(page).getByRole('button', { name: TEXTS['afficher-moins'], exact: true });

// Crée les dépenses « Dépense 1 » à « Dépense n », datées du 1er au n décembre :
// la liste triée les affiche de la plus récente (n) à la plus ancienne (1).
async function createNumbered(page, from, to = from) {
  for (let number = from; number <= to; number += 1) {
    await createExpense(page, { label: `Dépense ${number}`, date: `2026-12-${String(number).padStart(2, '0')}` });
  }
}

// Les lignes affichées sont exactement « Dépense first » à « Dépense last ».
// Leur ordre relève du groupe « Tri », vérifié à part.
async function expectShown(page, first, last) {
  const rows = shownRows(page);
  await expect(rows).toHaveCount(first - last + 1);
  for (let number = first; number >= last; number -= 1) {
    await expect(rows.filter({ has: page.getByText(`Dépense ${number}`, { exact: true }) })).toHaveCount(1);
  }
}

test.describe('Pagination', () => {
  test.beforeEach(async ({ page }) => {
    await addParticipants(page, ['Anne']);
  });

  test('Cinq dépenses ou moins : les 5 sont affichées, sans « Afficher plus » ni « Afficher moins »', async ({ page }) => {
    await createNumbered(page, 1, 5);
    await expectShown(page, 5, 1);
    await expect(listZone(page).getByText(TEXTS['afficher-plus'], { exact: true })).not.toBeVisible();
    await expect(listZone(page).getByText(TEXTS['afficher-moins'], { exact: true })).not.toBeVisible();
  });

  test('Au-delà de cinq : les 5 premières de la liste triée sont affichées, avec « Afficher plus »', async ({ page }) => {
    await createNumbered(page, 1, 7);
    await expectShown(page, 7, 3);
    await expect(moreButton(page)).toBeVisible();
  });

  test('Afficher plus : les 12 dépenses sont affichées, « Afficher moins » remplace « Afficher plus »', async ({ page }) => {
    await createNumbered(page, 1, 12);
    await moreButton(page).click();
    await expectShown(page, 12, 1);
    await expect(moreButton(page)).not.toBeVisible();
    await expect(lessButton(page)).toBeVisible();
  });

  test('Afficher moins : les 5 premières sont affichées, « Afficher plus » remplace « Afficher moins »', async ({ page }) => {
    await createNumbered(page, 1, 12);
    await moreButton(page).click();
    await lessButton(page).click();
    await expectShown(page, 12, 8);
    await expect(moreButton(page)).toBeVisible();
    await expect(lessButton(page)).not.toBeVisible();
  });

  test('Liste dépliée conservée après une création : les 11 dépenses sont affichées, « Afficher moins » reste', async ({ page }) => {
    await createNumbered(page, 1, 10);
    await moreButton(page).click();
    await createNumbered(page, 11);
    await expectShown(page, 11, 1);
    await expect(lessButton(page)).toBeVisible();
  });
});

// --- Modifier une dépense -------------------------------------------------------

const rowFields = (row) => ({
  date: row.getByLabel('Date', { exact: true }),
  label: row.getByLabel('Libellé', { exact: true }),
  amount: row.getByLabel('Montant (€)', { exact: true }),
  payer: row.getByLabel('Payeur', { exact: true }),
});
const rowButton = (row, name) => row.getByRole('button', { name, exact: true });
const rowWithText = (page, text) => expenseRows(page).filter({ has: page.getByText(text, { exact: true }) });
// Une ligne ouverte en modification se reconnaît à son champ Libellé.
const openRows = (page) => listZone(page).getByLabel('Libellé', { exact: true });

// Ouvre la modification de la ligne à cette position et renvoie la ligne.
async function openEdit(page, index) {
  const row = expenseRows(page).nth(index);
  await rowButton(row, 'Modifier').click();
  await expect(rowFields(row).label).toBeVisible();
  return row;
}

async function fillRow(row, values) {
  const edit = rowFields(row);
  await edit.date.fill(values.date);
  await edit.label.fill(values.label);
  await edit.amount.fill(values.amount);
  await edit.payer.selectOption({ label: values.payer });
}

// Valeurs préremplies de la dépense créée avec VALID.
const PREFILLED = { date: '2026-12-14', label: 'Courses', amount: '12,00', payer: 'Anne' };

// La ligne est fermée et montre la dépense VALID non modifiée.
async function expectUnchangedCourses(row) {
  await expect(rowFields(row).label).toHaveCount(0);
  for (const text of ['14/12/2026', 'Courses', `12,00${NBSP}€`, 'Anne']) {
    await expect(row.getByText(text, { exact: true }), text).toBeVisible();
  }
}

test.describe('Modifier une dépense', () => {
  test.beforeEach(async ({ page }) => {
    await addParticipants(page, ['Anne']);
  });

  test('Ouverture : champs préremplis à la place des valeurs, « Valider » et « Annuler » à la place des boutons', async ({ page }) => {
    await createExpense(page, { label: 'Courses', amount: '1234,5', date: '2026-12-14' });
    const row = await openEdit(page, 0);
    const edit = rowFields(row);
    await expect(edit.date).toHaveValue('2026-12-14');
    await expect(edit.label).toHaveValue('Courses');
    await expect(edit.amount).toHaveValue('1234,50');
    await expect(edit.payer.locator('option:checked')).toHaveText('Anne');
    for (const text of ['14/12/2026', 'Courses', `1${THIN}234,50${NBSP}€`]) {
      await expect(row.getByText(text, { exact: true }), `« ${text} » remplacé`).toHaveCount(0);
    }
    await expect(rowButton(row, 'Modifier')).toHaveCount(0);
    await expect(rowButton(row, 'Supprimer')).toHaveCount(0);
    await expect(rowButton(row, 'Valider')).toBeVisible();
    await expect(rowButton(row, 'Annuler')).toBeVisible();
  });

  test('Modification valide : le montant « 15 » est affiché « 15,00 € », la ligne est refermée', async ({ page }) => {
    await createExpense(page, VALID);
    const row = await openEdit(page, 0);
    await rowFields(row).amount.fill('15');
    await rowButton(row, 'Valider').click();
    const amount = row.getByText(`15,00${NBSP}€`, { exact: true });
    await expect(amount).toBeVisible();
    expect(await rawText(amount)).toBe(`15,00${NBSP}€`);
    await expect(openRows(page)).toHaveCount(0);
  });

  test('Nouvelle date : « Pain » passée au 12/12/2026 reste sous « Fromage »', async ({ page }) => {
    await createExpense(page, { label: 'Pain', date: '2026-12-10' });
    await createExpense(page, { label: 'Fromage', date: '2026-12-12' });
    const row = await openEdit(page, 1);
    await rowFields(row).date.fill('2026-12-12');
    await rowButton(row, 'Valider').click();
    await expect(expenseRows(page).nth(0).getByText('Fromage', { exact: true })).toBeVisible();
    await expect(expenseRows(page).nth(1).getByText('Pain', { exact: true })).toBeVisible();
  });

  test('Mêmes règles qu\'à la création — refus : message sous le champ de la ligne, ligne ouverte, dépense inchangée', async ({ page }) => {
    await createExpense(page, VALID);
    const row = await openEdit(page, 0);
    const refusals = [
      [{ label: '' }, { label: 'libelle-vide' }],
      [{ label: '   ' }, { label: 'libelle-vide' }],
      ...['', '0', '0,00', '-3', '12,345', '12,', '1 000', '12 €', 'abc']
        .map((amount) => [{ amount }, { amount: 'montant-invalide' }]),
      [{ amount: '100000' }, { amount: 'montant-trop-grand' }],
      [{ payer: 'Choisir…' }, { payer: 'payeur-manquant' }],
      [{ date: '' }, { date: 'date-vide' }],
      [{ label: '', amount: 'abc', payer: 'Choisir…' },
        { label: 'libelle-vide', amount: 'montant-invalide', payer: 'payeur-manquant' }],
    ];
    for (const [changes, errors] of refusals) {
      const values = { ...PREFILLED, ...changes };
      await fillRow(row, values);
      await rowButton(row, 'Valider').click();
      for (const [name, id] of Object.entries(errors)) {
        await expectUnder(rowFields(row)[name], row.getByText(TEXTS[id], { exact: true }), `${JSON.stringify(changes)} : ${id}`);
      }
      const edit = rowFields(row);
      await expect(edit.date).toHaveValue(values.date);
      await expect(edit.label).toHaveValue(values.label);
      await expect(edit.amount).toHaveValue(values.amount);
      await expect(edit.payer.locator('option:checked')).toHaveText(values.payer);
    }
    await rowButton(row, 'Annuler').click();
    await expectUnchangedCourses(row);
  });

  test('Mêmes règles qu\'à la création — 31ᵉ caractère tapé : 30 caractères gardés, « libelle-trop-long »', async ({ page }) => {
    await createExpense(page, VALID);
    const row = await openEdit(page, 0);
    const { label } = rowFields(row);
    await label.fill('a'.repeat(30));
    await label.pressSequentially('b');
    await expect(label).toHaveValue('a'.repeat(30));
    await expectUnder(label, row.getByText(TEXTS['libelle-trop-long'], { exact: true }), 'libelle-trop-long');
  });

  test('Mêmes règles qu\'à la création — Texte trop long collé : 30 premiers caractères, « libelle-trop-long »', async ({ page }) => {
    const text = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmn';
    await createExpense(page, VALID);
    const row = await openEdit(page, 0);
    const { label } = rowFields(row);
    await label.fill('');
    await pasteInto(page, label, text);
    await expect(label).toHaveValue(text.slice(0, 30));
    await expectUnder(label, row.getByText(TEXTS['libelle-trop-long'], { exact: true }), 'libelle-trop-long');
  });

  test('Mêmes règles qu\'à la création — Disparition : modifier le Montant efface « montant-invalide », pas « libelle-vide »', async ({ page }) => {
    await createExpense(page, VALID);
    const row = await openEdit(page, 0);
    await fillRow(row, { ...PREFILLED, label: '', amount: 'abc' });
    await rowButton(row, 'Valider').click();
    const labelMessage = row.getByText(TEXTS['libelle-vide'], { exact: true });
    const amountMessage = row.getByText(TEXTS['montant-invalide'], { exact: true });
    await expect(labelMessage).toBeVisible();
    await expect(amountMessage).toBeVisible();
    await rowFields(row).amount.pressSequentially('1');
    await expect(amountMessage).not.toBeVisible();
    await expect(labelMessage).toBeVisible();
  });

  test('Mêmes règles qu\'à la création — Normalisation : « ␣␣Courses␣␣du␣soir␣ » affiché « Courses du soir »', async ({ page }) => {
    await createExpense(page, VALID);
    const row = await openEdit(page, 0);
    await rowFields(row).label.fill('  Courses  du soir ');
    await rowButton(row, 'Valider').click();
    await expect(openRows(page)).toHaveCount(0);
    expect(await rawText(row)).toContain('Courses du soir');
  });

  test('Annulation par « Annuler » : la ligne affiche de nouveau « Courses » et est refermée', async ({ page }) => {
    await createExpense(page, VALID);
    const row = await openEdit(page, 0);
    await rowFields(row).label.fill('Taxi');
    await rowButton(row, 'Annuler').click();
    await expectUnchangedCourses(row);
  });

  test('Annulation par Échap : la ligne affiche de nouveau « Courses » et est refermée', async ({ page }) => {
    await createExpense(page, VALID);
    const row = await openEdit(page, 0);
    await rowFields(row).label.fill('Taxi');
    await rowFields(row).label.press('Escape');
    await expectUnchangedCourses(row);
  });

  test('Touche Entrée sans effet : la ligne reste ouverte avec « Taxi », la dépense n\'est pas modifiée', async ({ page }) => {
    await createExpense(page, VALID);
    const row = await openEdit(page, 0);
    await rowFields(row).label.fill('Taxi');
    await rowFields(row).label.press('Enter');
    await settle(page);
    await expect(rowFields(row).label).toHaveValue('Taxi');
    await rowButton(row, 'Annuler').click();
    await expectUnchangedCourses(row);
  });

  test('Liste dépliée conservée après une modification : les 12 dépenses restent affichées', async ({ page }) => {
    await createNumbered(page, 1, 12);
    await moreButton(page).click();
    const row = await openEdit(page, 0);
    await rowFields(row).amount.fill('15');
    await rowButton(row, 'Valider').click();
    await expect(openRows(page)).toHaveCount(0);
    await expectShown(page, 12, 1);
    await expect(lessButton(page)).toBeVisible();
  });

  test('Sur mobile (360 px) : champs de la ligne les uns sous les autres, pas de défilement horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await createExpense(page, VALID);
    const edit = rowFields(await openEdit(page, 0));
    const stack = [edit.date, edit.label, edit.amount, edit.payer];
    for (let index = 1; index < stack.length; index += 1) {
      const upper = await stack[index - 1].boundingBox();
      const lower = await stack[index].boundingBox();
      expect(lower.y, `champ ${index + 1} sous le champ ${index}`).toBeGreaterThanOrEqual(upper.y + upper.height - 1);
    }
    const { content, visible } = await page.evaluate(() => ({
      content: document.documentElement.scrollWidth,
      visible: document.documentElement.clientWidth,
    }));
    expect(content, 'largeur du contenu ≤ largeur visible').toBeLessThanOrEqual(visible);
  });
});

// --- Une seule action ouverte sur la page (règle du cadre) -------------------------
// Une combinaison par type de bouton cliqué hors de l'action ouverte.

const confirmDeletion = (label, date) => `Supprimer la dépense «${NBSP}${label}${NBSP}» du ${date}${NBSP}?`;

test.describe('Une seule action ouverte sur la page', () => {
  test.beforeEach(async ({ page }) => {
    await addParticipants(page, ['Anne']);
  });

  // « Vin » puis « Pain », le même jour : « Pain » est en haut. Ouvre sa modification
  // et remplace son libellé par « Baguette ».
  async function editPain(page) {
    await createExpense(page, { label: 'Vin' });
    await createExpense(page, { label: 'Pain' });
    const row = await openEdit(page, 0);
    await rowFields(row).label.fill('Baguette');
    return row;
  }

  // La ligne de « Pain » est refermée et affiche toujours « Pain ».
  async function expectPainClosed(page) {
    const row = expenseRows(page).nth(0);
    await expect(rowFields(row).label).toHaveCount(0);
    await expect(row.getByText('Pain', { exact: true })).toBeVisible();
    await expect(rowWithText(page, 'Baguette')).toHaveCount(0);
  }

  test('Modification ouverte, clic sur « Renommer » : la ligne de « Pain » est refermée, le renommage d\'Anne ouvert', async ({ page }) => {
    await editPain(page);
    await rowOf(page, 'Anne').getByRole('button', { name: 'Renommer', exact: true }).click();
    await expectPainClosed(page);
    await expect(participantRows(page).first().getByRole('textbox')).toHaveValue('Anne');
  });

  test('Modification ouverte, clic sur « Modifier » d\'une autre dépense : « Pain » refermée, l\'autre ouverte', async ({ page }) => {
    await editPain(page);
    await rowButton(expenseRows(page).nth(1), 'Modifier').click();
    await expectPainClosed(page);
    await expect(rowFields(expenseRows(page).nth(1)).label).toHaveValue('Vin');
  });

  test('Modification ouverte, clic sur « Supprimer » d\'une autre dépense : « Pain » refermée, confirmation affichée', async ({ page }) => {
    await editPain(page);
    await rowButton(expenseRows(page).nth(1), 'Supprimer').click();
    await expectPainClosed(page);
    await expect(expenseRows(page).nth(1).getByText(confirmDeletion('Vin', '15/12/2026'), { exact: true })).toBeVisible();
  });

  test('Modification ouverte, clic sur « Ajouter » (participant) : « Pain » refermée, Bruno ajouté', async ({ page }) => {
    await editPain(page);
    await addParticipants(page, ['Bruno']);
    await expectPainClosed(page);
    await expect(rowOf(page, 'Bruno')).toHaveCount(1);
  });

  test('Modification ouverte, clic sur « Afficher plus » : « Pain » refermée, les 6 dépenses affichées', async ({ page }) => {
    await createNumbered(page, 1, 5);
    await createExpense(page, { label: 'Pain' }); // datée du jour : en haut de la liste
    const row = await openEdit(page, 0);
    await rowFields(row).label.fill('Baguette');
    await moreButton(page).click();
    await expect(rowFields(row).label).toHaveCount(0);
    await expect(row.getByText('Pain', { exact: true })).toBeVisible();
    await expect(shownRows(page)).toHaveCount(6);
  });

  test('Confirmation de suppression affichée, clic sur « Retirer » (participant) : confirmation refermée, retrait demandé', async ({ page }) => {
    await addParticipants(page, ['Bruno']);
    await createExpense(page, { label: 'Pain' });
    const row = expenseRows(page).first();
    await rowButton(row, 'Supprimer').click();
    await expect(row.getByText(confirmDeletion('Pain', '15/12/2026'), { exact: true })).toBeVisible();
    await rowOf(page, 'Bruno').getByRole('button', { name: 'Retirer', exact: true }).click();
    await expect(row.getByText(confirmDeletion('Pain', '15/12/2026'), { exact: true })).toHaveCount(0);
    await expect(rowButton(row, 'Modifier')).toBeVisible();
    await expect(rowOf(page, 'Bruno').getByText(TEXTS['confirmer-retrait']('Bruno'), { exact: true })).toBeVisible();
  });

  test('Renommage ouvert, clic sur « Ajouter la dépense » : renommage refermé, Anne garde son nom, dépense créée', async ({ page }) => {
    const anne = participantRows(page).first();
    await anne.getByRole('button', { name: 'Renommer', exact: true }).click();
    await anne.getByRole('textbox').fill('Annie');
    // Le formulaire est rempli après l'ouverture : seul le clic final est un bouton.
    await fillForm(page, VALID);
    await fields(page).submit.click();
    await expect(anne.getByRole('textbox')).toHaveCount(0);
    await expect(anne.getByText('Anne', { exact: true })).toBeVisible();
    await expect(expenseRows(page)).toHaveCount(1);
  });
});

// --- Supprimer une dépense ------------------------------------------------------

// « Supprimer » dans la ligne, puis « Supprimer » dans la confirmation de la même ligne.
async function deleteExpense(row) {
  await rowButton(row, 'Supprimer').click();
  await rowButton(row, 'Supprimer').click();
}

test.describe('Supprimer une dépense', () => {
  test.beforeEach(async ({ page }) => {
    await addParticipants(page, ['Anne']);
  });

  test('Demande de confirmation : texte et boutons à la place de « Modifier » et « Supprimer », valeurs toujours affichées, sans fenêtre', async ({ page }) => {
    const dialogs = [];
    page.on('dialog', (dialog) => dialogs.push(dialog.type()));
    await createExpense(page, VALID);
    const row = expenseRows(page).first();
    await rowButton(row, 'Supprimer').click();
    const question = row.getByText(confirmDeletion('Courses', '14/12/2026'), { exact: true });
    await expect(question).toBeVisible();
    expect(await rawText(question), 'espaces insécables').toBe(confirmDeletion('Courses', '14/12/2026'));
    await expect(rowButton(row, 'Modifier')).toHaveCount(0);
    await expect(rowButton(row, 'Supprimer')).toHaveCount(1);
    await expect(rowButton(row, 'Annuler')).toBeVisible();
    for (const text of ['14/12/2026', 'Courses', `12,00${NBSP}€`, 'Anne']) {
      await expect(row.getByText(text, { exact: true }), text).toBeVisible();
    }
    await settle(page);
    expect(dialogs, 'fenêtres du navigateur ouvertes').toEqual([]);
  });

  test('Suppression confirmée : « Pain » et « Vin » restent, dans le même ordre qu\'avant', async ({ page }) => {
    for (const label of ['Pain', 'Fromage', 'Vin']) await createExpense(page, { label });
    await deleteExpense(rowWithText(page, 'Fromage'));
    const rows = expenseRows(page);
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).getByText('Vin', { exact: true })).toBeVisible();
    await expect(rows.nth(1).getByText('Pain', { exact: true })).toBeVisible();
  });

  test('Suppression annulée : « Courses » reste, avec « Modifier » et « Supprimer »', async ({ page }) => {
    await createExpense(page, VALID);
    const row = expenseRows(page).first();
    await rowButton(row, 'Supprimer').click();
    await rowButton(row, 'Annuler').click();
    await expect(row.getByText('Courses', { exact: true })).toBeVisible();
    await expect(rowButton(row, 'Modifier')).toBeVisible();
    await expect(rowButton(row, 'Supprimer')).toBeVisible();
    await expect(row.getByText(confirmDeletion('Courses', '14/12/2026'), { exact: true })).toHaveCount(0);
  });

  test('Dernière dépense supprimée : la zone Dépenses affiche « aucune-depense »', async ({ page }) => {
    await createExpense(page, VALID);
    await deleteExpense(expenseRows(page).first());
    await expect(listZone(page).getByText(TEXTS['aucune-depense'], { exact: true })).toBeVisible();
  });

  test('Liste dépliée conservée après une suppression : les 11 dépenses restantes sont affichées', async ({ page }) => {
    await createNumbered(page, 1, 12);
    await moreButton(page).click();
    await deleteExpense(rowWithText(page, 'Dépense 12'));
    await expectShown(page, 11, 1);
    await expect(lessButton(page)).toBeVisible();
  });

  test('Retour à cinq dépenses : les 5 restantes sont affichées, sans « Afficher plus » ni « Afficher moins »', async ({ page }) => {
    await createNumbered(page, 1, 6);
    await moreButton(page).click();
    await deleteExpense(rowWithText(page, 'Dépense 6'));
    await expectShown(page, 5, 1);
    await expect(listZone(page).getByText(TEXTS['afficher-plus'], { exact: true })).not.toBeVisible();
    await expect(listZone(page).getByText(TEXTS['afficher-moins'], { exact: true })).not.toBeVisible();
  });
});

// --- Liens avec les participants ------------------------------------------------

// Renomme un participant : « Renommer » dans sa ligne, nouveau nom, « Valider ».
async function renameMember(page, from, to) {
  await rowOf(page, from).getByRole('button', { name: 'Renommer', exact: true }).click();
  const list = participantsZone(page).getByRole('list');
  await list.getByRole('textbox').fill(to);
  await list.getByRole('button', { name: 'Valider', exact: true }).click();
}

const clickRemove = (page, name) =>
  rowOf(page, name).getByRole('button', { name: 'Retirer', exact: true }).click();

test.describe('Liens avec les participants', () => {
  test('Payeur sous son nom actuel : après « Anne » → « Annie », la ligne et la liste Payeur affichent « Annie »', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    await createExpense(page, VALID);
    await renameMember(page, 'Anne', 'Annie');
    await expect(expenseRows(page).first().getByText('Annie', { exact: true })).toBeVisible();
    await expect(fields(page).payer.locator('option')).toHaveText(['Choisir…', 'Annie']);
  });

  test('Renommage pendant une saisie : « Benoît » est sélectionné, les autres champs gardent leur saisie', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    await fillForm(page, { ...VALID, payer: 'Bruno' });
    await renameMember(page, 'Bruno', 'Benoît');
    const form = fields(page);
    await expect(selectedPayer(page)).toHaveText('Benoît');
    await expect(form.label).toHaveValue(VALID.label);
    await expect(form.amount).toHaveValue(VALID.amount);
    await expect(form.date).toHaveValue(VALID.date);
  });

  test('Nouveau participant : la liste propose « Choisir… », Anne, Bruno, Chloé, Bruno reste sélectionné', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    await fields(page).payer.selectOption({ label: 'Bruno' });
    await addParticipants(page, ['Chloé']);
    await expect(fields(page).payer.locator('option')).toHaveText(['Choisir…', 'Anne', 'Bruno', 'Chloé']);
    await expect(selectedPayer(page)).toHaveText('Bruno');
  });

  test('Retrait d\'un payeur refusé : « retrait-payeur-refuse » dans la ligne d\'Anne, sans confirmation', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    await createExpense(page, VALID);
    await clickRemove(page, 'Anne');
    const row = rowOf(page, 'Anne');
    const refusal = row.getByText(TEXTS['retrait-payeur-refuse']('Anne'), { exact: true });
    await expect(refusal).toBeVisible();
    expect(await rawText(refusal), 'espace insécable avant « : »').toBe(TEXTS['retrait-payeur-refuse']('Anne'));
    await expect(participantsZone(page).getByText(TEXTS['confirmer-retrait']('Anne'), { exact: true })).toHaveCount(0);
    await expect(row).toHaveCount(1);
  });

  test('Retrait d\'un payeur refusé : le message disparaît au clic suivant sur un bouton de la page', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    await createExpense(page, VALID);
    await clickRemove(page, 'Anne');
    const refusal = page.getByText(TEXTS['retrait-payeur-refuse']('Anne'), { exact: true });
    await expect(refusal).toBeVisible();
    await rowOf(page, 'Bruno').getByRole('button', { name: 'Renommer', exact: true }).click();
    await expect(refusal).toHaveCount(0);
  });

  test('Retrait d\'un participant qui n\'a rien payé : la confirmation de retrait de Bruno s\'affiche', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    await createExpense(page, VALID);
    await clickRemove(page, 'Bruno');
    await expect(rowOf(page, 'Bruno').getByText(TEXTS['confirmer-retrait']('Bruno'), { exact: true })).toBeVisible();
  });

  test('Retrait possible après suppression de ses dépenses : la confirmation de retrait d\'Anne s\'affiche', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    await createExpense(page, VALID);
    await deleteExpense(expenseRows(page).first());
    await clickRemove(page, 'Anne');
    await expect(rowOf(page, 'Anne').getByText(TEXTS['confirmer-retrait']('Anne'), { exact: true })).toBeVisible();
  });

  test('Payeur choisi puis retiré avant l\'enregistrement : « Choisir… » sélectionné, les autres champs gardent leur saisie', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    await fillForm(page, { ...VALID, payer: 'Bruno' });
    await removeParticipant(page, 'Bruno');
    const form = fields(page);
    await expect(form.payer.locator('option')).toHaveText(['Choisir…', 'Anne']);
    await expect(selectedPayer(page)).toHaveText('Choisir…');
    await expect(form.label).toHaveValue(VALID.label);
    await expect(form.amount).toHaveValue(VALID.amount);
    await expect(form.date).toHaveValue(VALID.date);
  });

  test('Dernier participant retiré pendant une saisie : message à la place du formulaire, puis formulaire à son état initial', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const form = fields(page);
    await form.label.fill('Courses');
    await form.amount.fill('12');
    await removeParticipant(page, 'Anne');
    await expect(formZone(page).getByText(TEXTS['formulaire-sans-participant'], { exact: true })).toBeVisible();
    await expect(form.label).not.toBeVisible();
    await addParticipants(page, ['Bruno']);
    await expect(form.label).toHaveValue('');
    await expect(form.amount).toHaveValue('');
    await expect(selectedPayer(page)).toHaveText('Choisir…');
    await expect(form.date).toHaveValue(TODAY);
  });
});
