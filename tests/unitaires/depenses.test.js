// Fonctionnalité 2 — règles des dépenses (créer une dépense, valider ses
// champs), dans le module des règles du groupe, sans accès à la page.
//
// Interface attendue de site/js/groupe.js (validée avant écriture des tests) :
//   createGroup()                                       → { participants: [], expenses: [] }
//   addExpense(group, { label, amount, payerId, date }) → { group, id } | { errors }
//   expense : { id, label, amount, payerId, date }
// amount est reçu tel que saisi (texte) et enregistré en centimes entiers ;
// date est au format AAAA-MM-JJ (valeur du sélecteur de date).
// errors : objet champ → identifiant de l'annexe de SPEC.md (testé avec « Saisie refusée »).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const moduleUrl = new URL('../../site/js/groupe.js', import.meta.url);

// Import dans chaque test : si une fonction manque, chaque test échoue séparément.
const loadModule = () => import(moduleUrl);

// Un groupe contenant seulement Anne, et son identifiant.
function groupWithAnne(lib) {
  const { group, id } = lib.addParticipant(lib.createGroup(), 'Anne');
  return { group, anneId: id };
}

const validExpense = (payerId, fields = {}) =>
  ({ label: 'Courses', amount: '1234,5', payerId, date: '2026-12-14', ...fields });

// Crée la dépense en vérifiant qu'elle est acceptée.
function add(lib, group, fields) {
  const result = lib.addExpense(group, fields);
  assert.equal(result.errors, undefined, `la dépense ${JSON.stringify(fields)} doit être acceptée`);
  return result;
}

test('Liste vide : un groupe créé ne contient aucune dépense', async () => {
  const lib = await loadModule();
  assert.deepEqual(lib.createGroup().expenses, []);
});

test('Dépense valide : la dépense est enregistrée, montant en centimes, avec l\'identifiant renvoyé', async () => {
  const lib = await loadModule();
  const { group, anneId } = groupWithAnne(lib);
  const result = add(lib, group, validExpense(anneId));
  assert.deepEqual(result.group.expenses, [
    { id: result.id, label: 'Courses', amount: 123450, payerId: anneId, date: '2026-12-14' },
  ]);
  assert.deepEqual(result.group.participants, group.participants);
});

test('addExpense ne modifie pas le groupe reçu', async () => {
  const lib = await loadModule();
  const { group, anneId } = groupWithAnne(lib);
  const before = structuredClone(group);
  lib.addExpense(group, validExpense(anneId));
  assert.deepEqual(group, before);
});

test('Normalisation du libellé : « ␣␣Courses␣␣du␣soir␣ » est enregistré « Courses du soir »', async () => {
  const lib = await loadModule();
  const { group, anneId } = groupWithAnne(lib);
  const result = add(lib, group, validExpense(anneId, { label: '  Courses  du soir ' }));
  assert.equal(result.group.expenses[0].label, 'Courses du soir');
});

for (const [amount, cents] of [['12', 1200], ['12.5', 1250], ['12,5', 1250], ['12.50', 1250], ['0,01', 1], ['99999,99', 9999999]]) {
  test(`Montants acceptés : « ${amount} » est enregistré ${cents} centimes`, async () => {
    const lib = await loadModule();
    const { group, anneId } = groupWithAnne(lib);
    const result = add(lib, group, validExpense(anneId, { amount }));
    assert.equal(result.group.expenses[0].amount, cents);
  });
}

test('Libellés identiques : deux dépenses « Courses », avec des identifiants différents', async () => {
  const lib = await loadModule();
  const { group, anneId } = groupWithAnne(lib);
  const first = add(lib, group, validExpense(anneId));
  const second = add(lib, first.group, validExpense(anneId));
  assert.deepEqual(second.group.expenses.map((expense) => expense.label), ['Courses', 'Courses']);
  assert.notEqual(first.id, second.id);
});

test('Dates sans limite : le 01/01/2000 et le 01/01/2030 sont acceptés', async () => {
  const lib = await loadModule();
  const { group, anneId } = groupWithAnne(lib);
  const first = add(lib, group, validExpense(anneId, { date: '2000-01-01' }));
  const second = add(lib, first.group, validExpense(anneId, { date: '2030-01-01' }));
  assert.deepEqual(second.group.expenses.map((expense) => expense.date), ['2000-01-01', '2030-01-01']);
});

// --- Saisie refusée -----------------------------------------------------------

// La dépense est refusée avec exactement ces erreurs, sans groupe renvoyé.
async function expectRefused(fields, errors) {
  const lib = await loadModule();
  const { group, anneId } = groupWithAnne(lib);
  const result = lib.addExpense(group, validExpense(anneId, fields));
  assert.deepEqual(result.errors, errors);
  assert.equal(result.group, undefined, 'aucun groupe renvoyé en cas de refus');
}

for (const label of ['', '   ']) {
  test(`Libellé vide : « ${label} » donne « libelle-vide »`, () =>
    expectRefused({ label }, { label: 'libelle-vide' }));
}

for (const amount of ['', '0', '0,00', '-3', '12,345', '12,', '1 000', '12 €', 'abc']) {
  test(`Montant invalide : « ${amount} » donne « montant-invalide »`, () =>
    expectRefused({ amount }, { amount: 'montant-invalide' }));
}

test('Montant trop grand : « 100000 » donne « montant-trop-grand »', () =>
  expectRefused({ amount: '100000' }, { amount: 'montant-trop-grand' }));

test('Payeur manquant : sans payeur, « payeur-manquant »', () =>
  expectRefused({ payerId: '' }, { payerId: 'payeur-manquant' }));

test('Date effacée : sans date, « date-vide »', () =>
  expectRefused({ date: '' }, { date: 'date-vide' }));

test('Plusieurs erreurs : libellé vide, montant « abc » et payeur manquant, toutes renvoyées', () =>
  expectRefused(
    { label: '', amount: 'abc', payerId: '' },
    { label: 'libelle-vide', amount: 'montant-invalide', payerId: 'payeur-manquant' },
  ));

test('Longueur du libellé : 30 caractères sont acceptés', async () => {
  const lib = await loadModule();
  const { group, anneId } = groupWithAnne(lib);
  add(lib, group, validExpense(anneId, { label: 'a'.repeat(30) }));
});

// La longueur se mesure sur la saisie telle quelle (règle « Libellé ») : l'espace
// en tête compte, même si le libellé normalisé ne fait que 30 caractères.
for (const label of ['a'.repeat(31), ` ${'a'.repeat(30)}`]) {
  test(`Longueur du libellé : une saisie de 31 caractères (« ${label.slice(0, 3)}… ») donne « libelle-trop-long »`, () =>
    expectRefused({ label }, { label: 'libelle-trop-long' }));
}

test('Une dépense refusée ne modifie pas le groupe reçu', async () => {
  const lib = await loadModule();
  const { group, anneId } = groupWithAnne(lib);
  const before = structuredClone(group);
  lib.addExpense(group, validExpense(anneId, { label: '', amount: 'abc', payerId: '', date: '' }));
  assert.deepEqual(group, before);
});

// --- Modifier une dépense -----------------------------------------------------
//   updateExpense(group, id, { label, amount, payerId, date }) → { group } | { errors }
// La dépense garde son identifiant et sa place dans group.expenses (rang de création).

// Un groupe avec Anne et la dépense « Courses » de validExpense.
async function groupWithCourses() {
  const lib = await loadModule();
  const { group, anneId } = groupWithAnne(lib);
  const { group: withExpense, id } = add(lib, group, validExpense(anneId));
  return { lib, group: withExpense, anneId, id };
}

test('Modification valide : le montant « 15 » est enregistré 1500 centimes, le reste inchangé', async () => {
  const { lib, group, anneId, id } = await groupWithCourses();
  const result = lib.updateExpense(group, id, validExpense(anneId, { amount: '15' }));
  assert.equal(result.errors, undefined);
  assert.deepEqual(result.group.expenses, [
    { id, label: 'Courses', amount: 1500, payerId: anneId, date: '2026-12-14' },
  ]);
  assert.deepEqual(result.group.participants, group.participants);
});

test('Nouvelle date : la dépense modifiée garde sa place (rang de création)', async () => {
  const lib = await loadModule();
  const { group, anneId } = groupWithAnne(lib);
  const pain = add(lib, group, validExpense(anneId, { label: 'Pain', date: '2026-12-10' }));
  const fromage = add(lib, pain.group, validExpense(anneId, { label: 'Fromage', date: '2026-12-12' }));
  const result = lib.updateExpense(fromage.group, pain.id, validExpense(anneId, { label: 'Pain', date: '2026-12-12' }));
  assert.deepEqual(result.group.expenses.map((expense) => expense.id), [pain.id, fromage.id]);
  assert.equal(result.group.expenses[0].date, '2026-12-12');
});

test('Mêmes règles à la modification — Normalisation du libellé : « Courses du soir » enregistré', async () => {
  const { lib, group, anneId, id } = await groupWithCourses();
  const result = lib.updateExpense(group, id, validExpense(anneId, { label: '  Courses  du soir ' }));
  assert.equal(result.group.expenses[0].label, 'Courses du soir');
});

for (const [criterion, inputs, errors] of [
  ['Libellé vide', [{ label: '' }, { label: '   ' }], { label: 'libelle-vide' }],
  ['Montant invalide', ['', '0', '0,00', '-3', '12,345', '12,', '1 000', '12 €', 'abc'].map((amount) => ({ amount })),
    { amount: 'montant-invalide' }],
  ['Montant trop grand', [{ amount: '100000' }], { amount: 'montant-trop-grand' }],
  ['Payeur manquant', [{ payerId: '' }], { payerId: 'payeur-manquant' }],
  ['Date effacée', [{ date: '' }], { date: 'date-vide' }],
  ['Plusieurs erreurs', [{ label: '', amount: 'abc', payerId: '' }],
    { label: 'libelle-vide', amount: 'montant-invalide', payerId: 'payeur-manquant' }],
  ['Libellé de 31 caractères', [{ label: 'a'.repeat(31) }], { label: 'libelle-trop-long' }],
]) {
  test(`Mêmes règles à la modification — ${criterion} : mêmes erreurs qu'à la création`, async () => {
    const { lib, group, anneId, id } = await groupWithCourses();
    for (const input of inputs) {
      const result = lib.updateExpense(group, id, validExpense(anneId, input));
      assert.deepEqual(result.errors, errors, JSON.stringify(input));
      assert.equal(result.group, undefined, 'aucun groupe renvoyé en cas de refus');
    }
  });
}

test('updateExpense ne modifie pas le groupe reçu', async () => {
  const { lib, group, anneId, id } = await groupWithCourses();
  const before = structuredClone(group);
  lib.updateExpense(group, id, validExpense(anneId, { amount: '15' }));
  lib.updateExpense(group, id, validExpense(anneId, { label: '' }));
  assert.deepEqual(group, before);
});

// --- Supprimer une dépense ----------------------------------------------------
//   removeExpense(group, id) → group

test('Suppression confirmée : retirer « Fromage » laisse « Pain » et « Vin », dans cet ordre', async () => {
  const lib = await loadModule();
  let { group, anneId } = groupWithAnne(lib);
  const ids = [];
  for (const label of ['Pain', 'Fromage', 'Vin']) {
    const result = add(lib, group, validExpense(anneId, { label }));
    ({ group } = result);
    ids.push(result.id);
  }
  const result = lib.removeExpense(group, ids[1]);
  assert.deepEqual(result.expenses.map((expense) => expense.label), ['Pain', 'Vin']);
});

test('Dernière dépense supprimée : le groupe n\'a plus de dépense', async () => {
  const { lib, group, id } = await groupWithCourses();
  assert.deepEqual(lib.removeExpense(group, id).expenses, []);
});

test('removeExpense ne modifie pas le groupe reçu', async () => {
  const { lib, group, id } = await groupWithCourses();
  const before = structuredClone(group);
  lib.removeExpense(group, id);
  assert.deepEqual(group, before);
});

// --- Liens avec les participants ----------------------------------------------
//   removeParticipant(group, id) → { group } | { error } : un payeur ne peut pas être retiré.

// Anne, payeuse de « Courses », et Bruno, qui n'a rien payé.
async function groupWithPayer() {
  const { lib, group: withAnne, anneId, id } = await groupWithCourses();
  const { group, id: brunoId } = lib.addParticipant(withAnne, 'Bruno');
  return { lib, group, anneId, brunoId, expenseId: id };
}

test('Payeur sous son nom actuel : renommer Anne ne change pas ses dépenses (payeur désigné par identifiant)', async () => {
  const { lib, group, anneId } = await groupWithPayer();
  const result = lib.renameParticipant(group, anneId, 'Annie');
  assert.deepEqual(result.group.expenses, group.expenses);
});

test('Retrait d\'un payeur refusé : retirer Anne donne « retrait-payeur-refuse »', async () => {
  const { lib, group, anneId } = await groupWithPayer();
  const result = lib.removeParticipant(group, anneId);
  assert.equal(result.error, 'retrait-payeur-refuse');
  assert.equal(result.group, undefined, 'aucun groupe renvoyé en cas de refus');
});

test('Retrait d\'un participant qui n\'a rien payé : Bruno est retiré, les dépenses restent', async () => {
  const { lib, group, brunoId } = await groupWithPayer();
  const result = lib.removeParticipant(group, brunoId);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.group.participants.map((participant) => participant.name), ['Anne']);
  assert.deepEqual(result.group.expenses, group.expenses);
});

test('Retrait possible après suppression de ses dépenses : Anne peut alors être retirée', async () => {
  const { lib, group, anneId, expenseId } = await groupWithPayer();
  const result = lib.removeParticipant(lib.removeExpense(group, expenseId), anneId);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.group.participants.map((participant) => participant.name), ['Bruno']);
});
