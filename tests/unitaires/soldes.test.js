// Fonctionnalité 3 — calcul des parts et des soldes, sans accès à la page.
//
// Interface attendue de site/js/calcul.js :
//   computeBalances(group) → [{ id, paid, share, balance }]
// un élément par participant, désigné par son identifiant ; montants en centimes entiers.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const moduleUrl = new URL('../../site/js/calcul.js', import.meta.url);

// Calcule les montants d'un groupe et n'en garde qu'un par participant :
// { Anne: 334, … }. Le nom sert aussi d'identifiant ; une dépense s'écrit
// [payeur, centimes, date].
async function compute(names, expenses) {
  // Import à chaque appel : si la fonction manque, chaque test échoue séparément.
  const { computeBalances } = await import(moduleUrl);
  const results = computeBalances({
    participants: names.map((name) => ({ id: name, name })),
    expenses: expenses.map(([payerId, amount, date = '2026-12-14'], index) =>
      ({ id: `depense-${index}`, label: 'Courses', amount, payerId, date })),
  });
  const pick = (key) => Object.fromEntries(results.map((result) => [result.id, result[key]]));
  return { paid: pick('paid'), shares: pick('share'), balances: pick('balance') };
}

test('La part est la même pour tous, quel que soit le payeur', async () => {
  const { shares, balances } = await compute(['Anne', 'Bruno', 'Chloé'], [['Anne', 3000], ['Bruno', 1500]]);
  assert.deepEqual(shares, { Anne: 1500, Bruno: 1500, Chloé: 1500 });
  assert.deepEqual(balances, { Anne: 1500, Bruno: 0, Chloé: -1500 });
});

test('Centimes restants : un centime restant va au premier participant', async () => {
  const { shares, balances } = await compute(['Anne', 'Bruno', 'Chloé'], [['Anne', 1000]]);
  assert.deepEqual(shares, { Anne: 334, Bruno: 333, Chloé: 333 });
  assert.deepEqual(balances, { Anne: 666, Bruno: -333, Chloé: -333 });
});

test('Centimes restants : deux centimes restants vont aux deux premiers participants', async () => {
  const { shares } = await compute(['Anne', 'Bruno', 'Chloé'], [['Anne', 5]]);
  assert.deepEqual(shares, { Anne: 2, Bruno: 2, Chloé: 1 });
});

test('Centimes restants : moins de centimes que de participants', async () => {
  const { shares, balances } = await compute(['Anne', 'Bruno', 'Chloé'], [['Anne', 1]]);
  assert.deepEqual(shares, { Anne: 1, Bruno: 0, Chloé: 0 });
  assert.deepEqual(balances, { Anne: 0, Bruno: 0, Chloé: 0 });
});

test('Centimes restants : l\'ordre d\'ajout décide, ni l\'ordre alphabétique ni le payeur', async () => {
  const { shares } = await compute(['Chloé', 'Anne', 'Bruno'], [['Anne', 1000]]);
  assert.deepEqual(shares, { Chloé: 334, Anne: 333, Bruno: 333 });
});

test('L\'arrondi porte sur le total du groupe, pas sur chaque dépense', async () => {
  const { shares } = await compute(['Anne', 'Bruno', 'Chloé'], [['Anne', 1000], ['Anne', 1000], ['Anne', 1000]]);
  assert.deepEqual(shares, { Anne: 1000, Bruno: 1000, Chloé: 1000 });
});

test('Les parts totalisent exactement les dépenses (43,36 €), et les soldes 0,00 €', async () => {
  const { shares, balances } = await compute(
    ['Anne', 'Bruno', 'Chloé', 'David', 'Emma'],
    [['Anne', 1001], ['Bruno', 3333], ['Chloé', 2]],
  );
  assert.deepEqual(shares, { Anne: 868, Bruno: 867, Chloé: 867, David: 867, Emma: 867 });
  assert.deepEqual(balances, { Anne: 133, Bruno: 2466, Chloé: -865, David: -867, Emma: -867 });
});

test('Une dépense datée dans le futur compte comme les autres', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-15T12:00:00') });
  const { balances } = await compute(['Anne', 'Bruno'], [['Anne', 2000, '2030-01-01']]);
  assert.deepEqual(balances, { Anne: 1000, Bruno: -1000 });
});

test('Sans dépense, les trois montants valent 0,00 €', async () => {
  const { paid, shares, balances } = await compute(['Anne', 'Bruno'], []);
  assert.deepEqual(paid, { Anne: 0, Bruno: 0 });
  assert.deepEqual(shares, { Anne: 0, Bruno: 0 });
  assert.deepEqual(balances, { Anne: 0, Bruno: 0 });
});

test('Un participant seul a un solde nul', async () => {
  const { paid, shares, balances } = await compute(['Anne'], [['Anne', 1250]]);
  assert.deepEqual(paid, { Anne: 1250 });
  assert.deepEqual(shares, { Anne: 1250 });
  assert.deepEqual(balances, { Anne: 0 });
});

test('Les totaux n\'ont pas de plafond', async () => {
  const { paid, shares, balances } = await compute(['Anne', 'Bruno'], [['Anne', 9999999], ['Anne', 9999999]]);
  assert.equal(paid.Anne, 19999998);
  assert.equal(shares.Anne, 9999999);
  assert.deepEqual(balances, { Anne: 9999999, Bruno: -9999999 });
});
