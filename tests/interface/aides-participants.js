// Aides communes aux tests d'interface de la fonctionnalité 1 (participants).
// Ce fichier ne contient pas de test : Playwright ne lit que les *.spec.js.
//
// Les éléments sont repérés par leur structure et par les textes de SPEC.md,
// sans libellé ni classe inventés :
// - la liste : la liste (rôle « list ») de la zone Participants ;
// - une ligne : un élément (rôle « listitem ») de cette liste ;
// - le nom affiché : un élément de la ligne dont le texte est exactement ce nom ;
// - le champ d'ajout : le champ texte de la zone qui n'est dans aucune ligne ;
// - le champ de renommage : le champ texte qui se trouve dans une ligne.
import { expect } from '@playwright/test';

// Textes de l'annexe de SPEC.md, écrits en toutes lettres (jamais lus depuis
// le code de l'application), rangés par leur identifiant dans l'annexe.
export const TEXTS = {
  'aucun-participant': 'Aucun participant pour l\'instant.',
  'nom-vide': 'Saisis un nom.',
  'nom-doublon': 'Ce nom est déjà dans le groupe.',
  'nom-trop-long': '20 caractères maximum.',
  'participants-max': 'Le groupe compte déjà 5 participants, le maximum.',
  'confirmer-retrait': (name) =>
    `Retirer ${name} du groupe ? Ses parts seront réparties entre les autres participants.`,
  'formulaire-sans-participant': 'Ajoute au moins un participant pour saisir une dépense.',
};

export const participantsZone = (page) =>
  page.getByRole('region', { name: 'Participants', exact: true });

export const participantRows = (page) =>
  participantsZone(page).getByRole('list').getByRole('listitem');

// Le champ texte de la zone Participants qui n'est dans aucune ligne de la liste.
export const addField = (page) =>
  participantsZone(page)
    .getByRole('textbox')
    .and(page.locator('xpath=//*[not(ancestor::li) and not(ancestor::*[@role="listitem"])]'));

export const addButton = (page) =>
  participantsZone(page).getByRole('button', { name: 'Ajouter', exact: true });

// La ligne qui affiche exactement ce nom.
export const rowOf = (page, name) =>
  participantRows(page).filter({ has: page.getByText(name, { exact: true }) });

// L'élément de la ligne qui affiche exactement ce nom.
export const nameIn = (row, name) => row.getByText(name, { exact: true });

export async function addParticipant(page, name) {
  await addField(page).fill(name);
  await addButton(page).click();
}

export async function addParticipants(page, names) {
  for (const name of names) await addParticipant(page, name);
}

// Retire un participant : « Retirer » dans sa ligne, puis « Retirer » dans la
// demande de confirmation qui s'affiche dans cette même ligne.
export async function removeParticipant(page, name) {
  const row = rowOf(page, name);
  await row.getByRole('button', { name: 'Retirer', exact: true }).click();
  await row.getByRole('button', { name: 'Retirer', exact: true }).click();
}

// Un message de l'annexe, cherché dans la zone Participants.
export const messageIn = (scope, text) => scope.getByText(text, { exact: true });

// Le haut de « lower » est au niveau ou en dessous du bas de « upper ».
export async function expectBelow(upper, lower, what) {
  const top = await upper.boundingBox();
  const bottom = await lower.boundingBox();
  expect(top, `${what} : élément du haut visible`).not.toBeNull();
  expect(bottom, `${what} : élément du bas visible`).not.toBeNull();
  expect(bottom.y, what).toBeGreaterThanOrEqual(top.y + top.height - 1);
}

// Le message est visible dans la zone Participants, sous le champ donné.
export async function expectMessageBelow(page, field, text) {
  const message = messageIn(participantsZone(page), text);
  await expect(message).toBeVisible();
  await expectBelow(field, message, `« ${text} » sous le champ`);
}

// « En rouge » (point tranché avec l'utilisateur) : composante rouge ≥ 150 et
// supérieure d'au moins 80 au vert et au bleu, sur la couleur calculée du texte.
export async function expectRed(locator) {
  const color = await locator.evaluate((element) => getComputedStyle(element).color);
  const [red, green, blue] = color.match(/[\d.]+/g).map(Number);
  expect(red, `rouge de ${color}`).toBeGreaterThanOrEqual(150);
  expect(red - green, `rouge − vert de ${color}`).toBeGreaterThanOrEqual(80);
  expect(red - blue, `rouge − bleu de ${color}`).toBeGreaterThanOrEqual(80);
}

// Pour vérifier qu'une touche n'a « aucun effet » : on laisse passer deux images
// d'affichage, le temps que la page réagisse si elle devait réagir.
export const settle = (page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

// Met le texte dans le presse-papiers, puis le colle dans le champ (Ctrl+V).
export async function pasteInto(page, field, text) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate((value) => navigator.clipboard.writeText(value), text);
  await field.focus();
  await page.keyboard.press('ControlOrMeta+V');
}

// La liste affiche exactement ces noms, dans cet ordre.
export async function expectNames(page, names) {
  const rows = participantRows(page);
  await expect(rows).toHaveCount(names.length);
  for (const [index, name] of names.entries()) {
    await expect(nameIn(rows.nth(index), name), `ligne ${index + 1}`).toBeVisible();
  }
}
