// Fonctionnalité 1 — règles du groupe (ajouter, renommer, retirer un
// participant, valider un nom), dans leur propre module, sans accès à la page.
//
// Interface attendue de site/js/groupe.js (validée avant écriture des tests) :
//   createGroup()                          → { participants: [], expenses: [] } (dépenses : depenses.test.js)
//   normalizeName(text)                    → chaîne normalisée
//   addParticipant(group, text)            → { group, id } | { error }
//   renameParticipant(group, id, text)     → { group } | { error }
//   removeParticipant(group, id)           → { group } | { error } (refus d'un payeur : depenses.test.js)
//   participant : { id, name }
// Les fonctions renvoient un nouveau groupe sans modifier celui reçu.
// Les erreurs sont les identifiants de l'annexe de SPEC.md (« nom-vide »…).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const moduleUrl = new URL('../../site/js/groupe.js', import.meta.url);

// Import dans chaque test (et non en tête de fichier) : tant que le module
// n'existe pas, chaque test échoue séparément au lieu de faire tomber le fichier.
const loadModule = () => import(moduleUrl);

// Construit un groupe à partir d'une liste de noms, en vérifiant chaque ajout.
function groupWith(lib, names) {
  let group = lib.createGroup();
  for (const name of names) {
    const result = lib.addParticipant(group, name);
    assert.equal(result.error, undefined, `l'ajout de « ${name} » doit réussir`);
    group = result.group;
  }
  return group;
}

const namesOf = (group) => group.participants.map((participant) => participant.name);

// --- Socle : module séparé de l'affichage -----------------------------------

test('le module des règles du groupe se charge sous Node, sans navigateur', async () => {
  await assert.doesNotReject(loadModule());
});

test('le module des règles du groupe ne fait pas référence à la page', async () => {
  const source = await readFile(moduleUrl, 'utf8');
  const references = source.match(/\b(document|window)\b/g) ?? [];
  assert.deepEqual(references, [], 'groupe.js ne doit utiliser ni document ni window');
});

// --- Liste ------------------------------------------------------------------

test('Liste vide : un groupe créé ne contient aucun participant', async () => {
  const lib = await loadModule();
  assert.deepEqual(lib.createGroup().participants, []);
});

test('Ordre d\'ajout : Anne, Chloé et Bruno restent dans l\'ordre d\'ajout', async () => {
  const lib = await loadModule();
  const group = groupWith(lib, ['Anne', 'Chloé', 'Bruno']);
  assert.deepEqual(namesOf(group), ['Anne', 'Chloé', 'Bruno']);
});

// --- Ajouter ----------------------------------------------------------------

const FIVE_NAMES = ['Anne', 'Bruno', 'Chloé', 'David', 'Emma'];

test('Nom valide : le participant est ajouté en fin de liste, avec l\'identifiant renvoyé', async () => {
  const lib = await loadModule();
  const result = lib.addParticipant(groupWith(lib, ['Anne']), 'Bruno');
  assert.equal(result.error, undefined);
  assert.deepEqual(namesOf(result.group), ['Anne', 'Bruno']);
  assert.equal(result.group.participants[1].id, result.id);
});

test('Identifiant interne : chaque participant a un identifiant différent', async () => {
  const lib = await loadModule();
  const ids = groupWith(lib, FIVE_NAMES).participants.map((participant) => participant.id);
  assert.equal(new Set(ids).size, FIVE_NAMES.length);
});

test('addParticipant ne modifie pas le groupe reçu', async () => {
  const lib = await loadModule();
  const group = groupWith(lib, ['Anne']);
  const before = structuredClone(group);
  lib.addParticipant(group, 'Bruno');
  lib.addParticipant(group, '');
  assert.deepEqual(group, before);
});

test('Normalisation : espaces retirés aux bords et réduits à un seul à l\'intérieur', async () => {
  const lib = await loadModule();
  assert.equal(lib.normalizeName('  Anne   Marie '), 'Anne Marie');
});

test('Normalisation : le nom est enregistré normalisé', async () => {
  const lib = await loadModule();
  const result = lib.addParticipant(lib.createGroup(), '  Anne   Marie ');
  assert.deepEqual(namesOf(result.group), ['Anne Marie']);
});

for (const [description, text] of [['vide', ''], ['fait seulement d\'espaces', '   ']]) {
  test(`Nom vide refusé : un nom ${description} donne « nom-vide »`, async () => {
    const lib = await loadModule();
    const result = lib.addParticipant(groupWith(lib, ['Anne']), text);
    assert.equal(result.error, 'nom-vide');
    assert.equal(result.group, undefined, 'aucun groupe renvoyé en cas de refus');
  });
}

for (const text of ['anne', '  ANNE ']) {
  test(`Doublon refusé : « ${text} » à côté de « Anne » donne « nom-doublon »`, async () => {
    const lib = await loadModule();
    const result = lib.addParticipant(groupWith(lib, ['Anne']), text);
    assert.equal(result.error, 'nom-doublon');
    assert.equal(result.group, undefined, 'aucun groupe renvoyé en cas de refus');
  });
}

test('Accents distincts : « Élise » est accepté à côté de « Elise »', async () => {
  const lib = await loadModule();
  const result = lib.addParticipant(groupWith(lib, ['Elise']), 'Élise');
  assert.equal(result.error, undefined);
  assert.deepEqual(namesOf(result.group), ['Elise', 'Élise']);
});

test('Longueur : un nom de 20 caractères est accepté', async () => {
  const lib = await loadModule();
  const result = lib.addParticipant(lib.createGroup(), 'abcdefghijklmnopqrst');
  assert.equal(result.error, undefined);
  assert.deepEqual(namesOf(result.group), ['abcdefghijklmnopqrst']);
});

test('Longueur : un nom de 21 caractères est refusé avec « nom-trop-long »', async () => {
  const lib = await loadModule();
  const result = lib.addParticipant(lib.createGroup(), 'abcdefghijklmnopqrstu');
  assert.equal(result.error, 'nom-trop-long');
  assert.equal(result.group, undefined, 'aucun groupe renvoyé en cas de refus');
});

// Décision de l'utilisateur : la longueur se mesure sur la saisie brute, avant
// la normalisation (23 caractères ici, 20 une fois les espaces retirés).
test('Longueur : mesurée avant normalisation, « ␣␣abcdefghijklmnopqrst␣ » est refusé', async () => {
  const lib = await loadModule();
  const result = lib.addParticipant(lib.createGroup(), '  abcdefghijklmnopqrst ');
  assert.equal(result.error, 'nom-trop-long');
});

test('Maximum atteint : le 5ᵉ participant est accepté, le 6ᵉ refusé avec « participants-max »', async () => {
  const lib = await loadModule();
  const group = groupWith(lib, FIVE_NAMES); // vérifie que le 5ᵉ ajout réussit
  const result = lib.addParticipant(group, 'Fanny');
  assert.equal(result.error, 'participants-max');
  assert.equal(result.group, undefined, 'aucun groupe renvoyé en cas de refus');
});

for (const text of ['', 'anne']) {
  test(`Maximum atteint : « participants-max » passe avant les autres erreurs (saisie « ${text} »)`, async () => {
    const lib = await loadModule();
    const result = lib.addParticipant(groupWith(lib, FIVE_NAMES), text);
    assert.equal(result.error, 'participants-max');
  });
}

test('Retour sous le maximum : après un retrait dans un groupe de 5, un ajout réussit', async () => {
  const lib = await loadModule();
  const full = groupWith(lib, FIVE_NAMES);
  const { group, error } = lib.removeParticipant(full, full.participants[1].id);
  assert.equal(error, undefined);
  const result = lib.addParticipant(group, 'Fanny');
  assert.equal(result.error, undefined);
  assert.deepEqual(namesOf(result.group), ['Anne', 'Chloé', 'David', 'Emma', 'Fanny']);
});

// --- Renommer ---------------------------------------------------------------

// Renomme le participant à la position donnée.
const renameAt = (lib, group, index, text) =>
  lib.renameParticipant(group, group.participants[index].id, text);

test('Nom valide : Bruno renommé Benoît garde sa position et son identifiant', async () => {
  const lib = await loadModule();
  const group = groupWith(lib, ['Anne', 'Bruno', 'Chloé']);
  const result = renameAt(lib, group, 1, 'Benoît');
  assert.equal(result.error, undefined);
  assert.deepEqual(namesOf(result.group), ['Anne', 'Benoît', 'Chloé']);
  assert.deepEqual(
    result.group.participants.map((participant) => participant.id),
    group.participants.map((participant) => participant.id),
    'les identifiants ne changent pas',
  );
});

test('Changement de casse accepté : « anne » renommé « Anne »', async () => {
  const lib = await loadModule();
  const result = renameAt(lib, groupWith(lib, ['anne']), 0, 'Anne');
  assert.equal(result.error, undefined);
  assert.deepEqual(namesOf(result.group), ['Anne']);
});

for (const [text, error] of [['', 'nom-vide'], ['   ', 'nom-vide'], ['bruno', 'nom-doublon']]) {
  test(`Nom refusé : renommer Anne en « ${text} » donne « ${error} »`, async () => {
    const lib = await loadModule();
    const result = renameAt(lib, groupWith(lib, ['Anne', 'Bruno']), 0, text);
    assert.equal(result.error, error);
    assert.equal(result.group, undefined, 'aucun groupe renvoyé en cas de refus');
  });
}

test('Normalisation au renommage : le nom est enregistré normalisé', async () => {
  const lib = await loadModule();
  const result = renameAt(lib, groupWith(lib, ['Anne']), 0, '  Anne   Marie ');
  assert.deepEqual(namesOf(result.group), ['Anne Marie']);
});

for (const [text, error] of [
  ['abcdefghijklmnopqrst', undefined],
  ['abcdefghijklmnopqrstu', 'nom-trop-long'],
  ['  abcdefghijklmnopqrst ', 'nom-trop-long'],
]) {
  test(`Longueur au renommage (saisie brute de ${text.length} caractères) : ${error ?? 'accepté'}`, async () => {
    const lib = await loadModule();
    const result = renameAt(lib, groupWith(lib, ['Anne']), 0, text);
    assert.equal(result.error, error);
  });
}

test('renameParticipant ne modifie pas le groupe reçu', async () => {
  const lib = await loadModule();
  const group = groupWith(lib, ['Anne', 'Bruno']);
  const before = structuredClone(group);
  renameAt(lib, group, 0, 'Annie');
  renameAt(lib, group, 0, 'bruno');
  assert.deepEqual(group, before);
});

// --- Retirer ----------------------------------------------------------------

test('Retrait confirmé : retirer Bruno laisse Anne, Chloé, dans cet ordre', async () => {
  const lib = await loadModule();
  const group = groupWith(lib, ['Anne', 'Bruno', 'Chloé']);
  const result = lib.removeParticipant(group, group.participants[1].id);
  assert.equal(result.error, undefined);
  assert.deepEqual(namesOf(result.group), ['Anne', 'Chloé']);
});

test('Retrait du dernier participant : le groupe est vide', async () => {
  const lib = await loadModule();
  const group = groupWith(lib, ['Anne']);
  const result = lib.removeParticipant(group, group.participants[0].id);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.group.participants, []);
});

test('removeParticipant ne modifie pas le groupe reçu', async () => {
  const lib = await loadModule();
  const group = groupWith(lib, ['Anne', 'Bruno']);
  const before = structuredClone(group);
  lib.removeParticipant(group, group.participants[0].id);
  assert.deepEqual(group, before);
});
