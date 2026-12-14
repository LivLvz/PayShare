// Fonctionnalité 1 — Gérer les participants : critères d'acceptation de SPEC.md,
// vérifiés dans la page. Un describe par groupe de critères.
import { test, expect } from '@playwright/test';
import {
  TEXTS,
  participantsZone,
  participantRows,
  addField,
  addButton,
  rowOf,
  addParticipants,
  removeParticipant,
  nameIn,
  messageIn,
  expectNames,
  expectBelow,
  expectMessageBelow,
  expectRed,
  settle,
  pasteInto,
} from './aides-participants.js';

const TWENTY = 'abcdefghijklmnopqrst';
const TWENTY_FIVE = 'ABCDEFGHIJKLMNOPQRSTUVWXY';
const FIVE_NAMES = ['Anne', 'Bruno', 'Chloé', 'David', 'Emma'];

// Sans limite, une action sur un élément absent attend jusqu'au délai du test
// (30 s) : 5 s suffisent pour une page locale et accélèrent les échecs.
test.use({ actionTimeout: 5_000 });

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test.describe('Liste', () => {
  // Le cas de la spec, puis un ordre non alphabétique : une liste triée par nom
  // passerait le premier mais pas le second.
  for (const names of [['Anne', 'Bruno', 'Chloé'], ['Chloé', 'Anne', 'Bruno']]) {
    test(`Ordre d'ajout : ${names.join(', ')} s'affichent dans cet ordre`, async ({ page }) => {
      await addParticipants(page, names);
      await expectNames(page, names);
    });
  }

  test('Liste vide : la liste affiche « aucun-participant »', async ({ page }) => {
    await expect(
      participantsZone(page).getByText(TEXTS['aucun-participant'], { exact: true }),
    ).toBeVisible();
    await expect(participantRows(page)).toHaveCount(0);
  });

  test('Contenu d\'une ligne : le nom et les boutons « Renommer » et « Retirer »', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const row = participantRows(page).first();
    await expect(nameIn(row, 'Anne')).toBeVisible();
    await expect(row.getByRole('button', { name: 'Renommer', exact: true })).toBeVisible();
    await expect(row.getByRole('button', { name: 'Retirer', exact: true })).toBeVisible();
  });
});

test.describe('Ajouter', () => {
  // Position du formulaire d'ajout. La seconde moitié du critère (les quatre
  // messages sous le champ) est vérifiée par expectMessageBelow dans les tests
  // « Nom vide », « Doublon », « 21ᵉ caractère tapé » et « Maximum atteint ».
  test('Position du formulaire : groupe vide, champ et « Ajouter » sous « aucun-participant »', async ({ page }) => {
    const empty = messageIn(participantsZone(page), TEXTS['aucun-participant']);
    await expect(empty).toBeVisible();
    await expectBelow(empty, addField(page), 'champ d\'ajout sous le texte');
    await expectBelow(empty, addButton(page), 'bouton « Ajouter » sous le texte');
  });

  test('Position du formulaire : groupe Anne et Bruno, champ et « Ajouter » sous la liste', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    const list = participantsZone(page).getByRole('list');
    await expectBelow(list, addField(page), 'champ d\'ajout sous la liste');
    await expectBelow(list, addButton(page), 'bouton « Ajouter » sous la liste');
  });

  test('Nom valide : « Bruno » apparaît en bas de la liste et le champ est vidé', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    await expectNames(page, ['Anne', 'Bruno']);
    await expect(addField(page)).toHaveValue('');
  });

  test('Normalisation : « ␣␣Anne␣␣␣Marie␣ » est affiché « Anne Marie »', async ({ page }) => {
    await addParticipants(page, ['  Anne   Marie ']);
    await expectNames(page, ['Anne Marie']);
    // L'affichage fusionne déjà les espaces : seule la valeur du champ de
    // renommage montre le nom tel qu'il est enregistré.
    const row = participantRows(page).first();
    await row.getByRole('button', { name: 'Renommer', exact: true }).click();
    await expect(row.getByRole('textbox')).toHaveValue('Anne Marie');
  });

  for (const [description, text] of [['vide', ''], ['fait seulement d\'espaces', '   ']]) {
    test(`Nom vide refusé : champ ${description}`, async ({ page }) => {
      await addParticipants(page, ['Anne']);
      await addField(page).fill(text);
      await addButton(page).click();
      await expectMessageBelow(page, addField(page), TEXTS['nom-vide']);
      await expectNames(page, ['Anne']);
      await expect(addField(page)).toHaveValue(text);
    });
  }

  test('Doublon refusé : « anne » à côté de « Anne »', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    await addField(page).fill('anne');
    await addButton(page).click();
    await expectMessageBelow(page, addField(page), TEXTS['nom-doublon']);
    await expectNames(page, ['Anne']);
    await expect(addField(page)).toHaveValue('anne');
  });

  test('Accents distincts : « Élise » est ajouté à côté de « Elise »', async ({ page }) => {
    await addParticipants(page, ['Elise', 'Élise']);
    await expectNames(page, ['Elise', 'Élise']);
  });

  test('21ᵉ caractère tapé : le champ garde ses 20 caractères, message en rouge', async ({ page }) => {
    await addField(page).fill(TWENTY);
    await addField(page).pressSequentially('u');
    await expect(addField(page)).toHaveValue(TWENTY);
    await expectMessageBelow(page, addField(page), TEXTS['nom-trop-long']);
    await expectRed(messageIn(participantsZone(page), TEXTS['nom-trop-long']));
  });

  test('Texte trop long collé : le champ garde les 20 premiers caractères, message en rouge', async ({ page }) => {
    await pasteInto(page, addField(page), TWENTY_FIVE);
    await expect(addField(page)).toHaveValue(TWENTY_FIVE.slice(0, 20));
    await expectMessageBelow(page, addField(page), TEXTS['nom-trop-long']);
    await expectRed(messageIn(participantsZone(page), TEXTS['nom-trop-long']));
  });

  test('Disparition du message : « nom-vide » disparaît quand on tape dans le champ', async ({ page }) => {
    await addButton(page).click();
    const message = messageIn(participantsZone(page), TEXTS['nom-vide']);
    await expect(message).toBeVisible();
    await addField(page).pressSequentially('B');
    await expect(message).not.toBeVisible();
  });

  test('Disparition du message : « nom-doublon » disparaît quand on modifie le champ', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    await addField(page).fill('anne');
    await addButton(page).click();
    const message = messageIn(participantsZone(page), TEXTS['nom-doublon']);
    await expect(message).toBeVisible();
    await addField(page).pressSequentially('x');
    await expect(message).not.toBeVisible();
  });

  test('Disparition du message : « nom-trop-long » disparaît quand on efface un caractère', async ({ page }) => {
    await addField(page).fill(TWENTY);
    await addField(page).pressSequentially('u');
    const message = messageIn(participantsZone(page), TEXTS['nom-trop-long']);
    await expect(message).toBeVisible();
    await addField(page).press('Backspace');
    await expect(message).not.toBeVisible();
  });

  test('Touche Entrée sans effet : la liste et la saisie ne changent pas', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    await addField(page).fill('Bruno');
    await addField(page).press('Enter');
    await settle(page);
    await expectNames(page, ['Anne']);
    await expect(addField(page)).toHaveValue('Bruno');
  });

  test('Maximum atteint : au 5ᵉ participant, champ et bouton désactivés, message affiché', async ({ page }) => {
    await addParticipants(page, FIVE_NAMES);
    await expect(addField(page)).toBeDisabled();
    await expect(addButton(page)).toBeDisabled();
    await expectMessageBelow(page, addField(page), TEXTS['participants-max']);
  });

  test('Retour sous le maximum : après un retrait, champ et bouton actifs, message disparu', async ({ page }) => {
    await addParticipants(page, FIVE_NAMES);
    await expect(messageIn(participantsZone(page), TEXTS['participants-max'])).toBeVisible();
    await removeParticipant(page, 'Bruno');
    await expect(rowOf(page, 'Bruno')).toHaveCount(0);
    await expect(addField(page)).toBeEnabled();
    await expect(addButton(page)).toBeEnabled();
    await expect(messageIn(participantsZone(page), TEXTS['participants-max'])).not.toBeVisible();
  });
});

// --- Renommer ---------------------------------------------------------------

const button = (scope, name) => scope.getByRole('button', { name, exact: true });

// Ouvre le renommage de la ligne donnée et renvoie la ligne et son champ.
async function openRename(page, index) {
  const row = participantRows(page).nth(index);
  await button(row, 'Renommer').click();
  return { row, field: row.getByRole('textbox') };
}

const listFields = (page) => participantsZone(page).getByRole('list').getByRole('textbox');

test.describe('Renommer', () => {
  test('Ouverture : le nom est remplacé par un champ prérempli, avec « Valider » et « Annuler »', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const { row, field } = await openRename(page, 0);
    await expect(field).toHaveValue('Anne');
    await expect(nameIn(row, 'Anne')).toHaveCount(0);
    await expect(button(row, 'Valider')).toBeVisible();
    await expect(button(row, 'Annuler')).toBeVisible();
  });

  test('Nom valide : Bruno renommé Benoît, à sa place, champ refermé', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno', 'Chloé']);
    const { row, field } = await openRename(page, 1);
    await field.fill('Benoît');
    await button(row, 'Valider').click();
    await expectNames(page, ['Anne', 'Benoît', 'Chloé']);
    await expect(listFields(page)).toHaveCount(0);
  });

  test('Changement de casse accepté : « anne » renommé « Anne »', async ({ page }) => {
    await addParticipants(page, ['anne']);
    const { row, field } = await openRename(page, 0);
    await field.fill('Anne');
    await button(row, 'Valider').click();
    await expectNames(page, ['Anne']);
  });

  for (const [text, id] of [['', 'nom-vide'], ['bruno', 'nom-doublon']]) {
    test(`Nom refusé : « ${text} » affiche « ${id} », Anne garde son nom`, async ({ page }) => {
      await addParticipants(page, ['Anne', 'Bruno']);
      const { row, field } = await openRename(page, 0);
      await field.fill(text);
      await button(row, 'Valider').click();
      await expectMessageBelow(page, field, TEXTS[id]);
      // Le champ reste ouvert avec la saisie…
      await expect(field).toHaveValue(text);
      // …et le nom enregistré n'a pas changé : l'annulation réaffiche « Anne ».
      await button(row, 'Annuler').click();
      await expectNames(page, ['Anne', 'Bruno']);
    });
  }

  // Mêmes comportements de saisie qu'à l'ajout, dans le champ de renommage.
  test('Saisie comme à l\'ajout — Normalisation : « ␣␣Anne␣␣␣Marie␣ » enregistré « Anne Marie »', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const { row, field } = await openRename(page, 0);
    await field.fill('  Anne   Marie ');
    await button(row, 'Valider').click();
    await expectNames(page, ['Anne Marie']);
    const reopened = await openRename(page, 0);
    await expect(reopened.field).toHaveValue('Anne Marie');
  });

  test('Saisie comme à l\'ajout — 21ᵉ caractère tapé : 20 caractères gardés, message en rouge', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const { field } = await openRename(page, 0);
    await field.fill(TWENTY);
    await field.pressSequentially('u');
    await expect(field).toHaveValue(TWENTY);
    await expectMessageBelow(page, field, TEXTS['nom-trop-long']);
    await expectRed(messageIn(participantsZone(page), TEXTS['nom-trop-long']));
  });

  test('Saisie comme à l\'ajout — Texte trop long collé : 20 premiers caractères, message en rouge', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const { field } = await openRename(page, 0);
    await field.fill('');
    await pasteInto(page, field, TWENTY_FIVE);
    await expect(field).toHaveValue(TWENTY_FIVE.slice(0, 20));
    await expectMessageBelow(page, field, TEXTS['nom-trop-long']);
    await expectRed(messageIn(participantsZone(page), TEXTS['nom-trop-long']));
  });

  test('Saisie comme à l\'ajout — Disparition : « nom-vide » disparaît quand on tape', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const { row, field } = await openRename(page, 0);
    await field.fill('');
    await button(row, 'Valider').click();
    const message = messageIn(participantsZone(page), TEXTS['nom-vide']);
    await expect(message).toBeVisible();
    await field.pressSequentially('A');
    await expect(message).not.toBeVisible();
  });

  test('Saisie comme à l\'ajout — Disparition : « nom-doublon » disparaît quand on modifie', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    const { row, field } = await openRename(page, 0);
    await field.fill('bruno');
    await button(row, 'Valider').click();
    const message = messageIn(participantsZone(page), TEXTS['nom-doublon']);
    await expect(message).toBeVisible();
    await field.pressSequentially('x');
    await expect(message).not.toBeVisible();
  });

  test('Saisie comme à l\'ajout — Disparition : « nom-trop-long » disparaît quand on efface', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const { field } = await openRename(page, 0);
    await field.fill(TWENTY);
    await field.pressSequentially('u');
    const message = messageIn(participantsZone(page), TEXTS['nom-trop-long']);
    await expect(message).toBeVisible();
    await field.press('Backspace');
    await expect(message).not.toBeVisible();
  });

  test('Annulation par « Annuler » : la ligne affiche « Anne », champ refermé', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const { row, field } = await openRename(page, 0);
    await field.fill('Annie');
    await button(row, 'Annuler').click();
    await expectNames(page, ['Anne']);
    await expect(listFields(page)).toHaveCount(0);
  });

  test('Annulation par Échap : la ligne affiche « Anne », champ refermé', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const { field } = await openRename(page, 0);
    await field.fill('Annie');
    await field.press('Escape');
    await expectNames(page, ['Anne']);
    await expect(listFields(page)).toHaveCount(0);
  });

  test('Touche Entrée sans effet : champ ouvert avec « Annie », Anne garde son nom', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const { row, field } = await openRename(page, 0);
    await field.fill('Annie');
    await field.press('Enter');
    await settle(page);
    await expect(field).toHaveValue('Annie');
    await button(row, 'Annuler').click();
    await expectNames(page, ['Anne']);
  });

  test('Un seul renommage à la fois : ouvrir celui de Bruno referme celui d\'Anne', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno']);
    const anne = await openRename(page, 0);
    await anne.field.fill('Annie');
    await button(participantRows(page).nth(1), 'Renommer').click();
    await expect(nameIn(anne.row, 'Anne')).toBeVisible();
    await expect(anne.row.getByRole('textbox')).toHaveCount(0);
    await expect(participantRows(page).nth(1).getByRole('textbox')).toHaveValue('Bruno');
    await expect(listFields(page)).toHaveCount(1);
  });
});

// --- Retirer ----------------------------------------------------------------

const confirmation = (scope, name) => scope.getByText(TEXTS['confirmer-retrait'](name), { exact: true });

test.describe('Retirer', () => {
  test('Demande de confirmation dans la ligne, sans fenêtre du navigateur', async ({ page }) => {
    const dialogs = [];
    page.on('dialog', (dialog) => dialogs.push(dialog.type()));
    await addParticipants(page, ['Anne']);
    const row = rowOf(page, 'Anne');
    await button(row, 'Retirer').click();
    await expect(confirmation(row, 'Anne')).toBeVisible();
    await expect(button(row, 'Renommer')).toHaveCount(0);
    await expect(button(row, 'Retirer')).toHaveCount(1);
    await expect(button(row, 'Annuler')).toBeVisible();
    await settle(page);
    expect(dialogs, 'fenêtres du navigateur ouvertes').toEqual([]);
    await expectNames(page, ['Anne']);
  });

  test('Retrait confirmé : Anne, Chloé restent, la demande a disparu', async ({ page }) => {
    await addParticipants(page, ['Anne', 'Bruno', 'Chloé']);
    await removeParticipant(page, 'Bruno');
    await expectNames(page, ['Anne', 'Chloé']);
    await expect(confirmation(participantsZone(page), 'Bruno')).toHaveCount(0);
  });

  test('Retrait annulé : Anne reste, « Renommer » et « Retirer » reviennent', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    const row = rowOf(page, 'Anne');
    await button(row, 'Retirer').click();
    await expect(confirmation(row, 'Anne')).toBeVisible();
    await button(row, 'Annuler').click();
    await expectNames(page, ['Anne']);
    await expect(button(row, 'Renommer')).toBeVisible();
    await expect(button(row, 'Retirer')).toBeVisible();
    await expect(confirmation(row, 'Anne')).toHaveCount(0);
  });

  test('Retrait du dernier participant : « aucun-participant » s\'affiche', async ({ page }) => {
    await addParticipants(page, ['Anne']);
    await removeParticipant(page, 'Anne');
    await expect(messageIn(participantsZone(page), TEXTS['aucun-participant'])).toBeVisible();
    await expect(participantRows(page)).toHaveCount(0);
  });
});

// --- Zone Nouvelle dépense --------------------------------------------------

const expenseZone = (page) => page.getByRole('region', { name: 'Nouvelle dépense', exact: true });

test.describe('Zone Nouvelle dépense', () => {
  test('Sans participant : le message remplace le formulaire', async ({ page }) => {
    const zone = expenseZone(page);
    await expect(messageIn(zone, TEXTS['formulaire-sans-participant'])).toBeVisible();
    for (const role of ['textbox', 'combobox', 'spinbutton', 'button']) {
      await expect(zone.getByRole(role), `aucun élément « ${role} »`).toHaveCount(0);
    }
  });

  test('Premier participant : le message a disparu', async ({ page }) => {
    const message = messageIn(expenseZone(page), TEXTS['formulaire-sans-participant']);
    await expect(message).toBeVisible();
    await addParticipants(page, ['Anne']);
    await expect(message).not.toBeVisible();
  });
});
