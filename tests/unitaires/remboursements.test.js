// Fonctionnalité 4 — calcul des virements, sans accès à la page.
//
// Interface attendue de site/js/calcul.js :
//   computeTransfers(balances) → [{ from, to, amount }]
// balances : la liste renvoyée par computeBalances, dont seuls id et balance servent ;
// from et to : identifiants de celui qui doit et de celui qui reçoit ; montants en
// centimes entiers. L'ordre des virements est libre : le tri relève de l'affichage.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const moduleUrl = new URL('../../site/js/calcul.js', import.meta.url);

// Import dans chaque test : si une fonction manque, chaque test échoue séparément.
const loadModule = () => import(moduleUrl);

const NAMES = ['Anne', 'Bruno', 'Chloé', 'David', 'Emma'];

// [['Anne', 1000], …] → l'entrée de computeTransfers. Le nom sert aussi d'identifiant.
const toBalances = (entries) => entries.map(([id, balance]) => ({ id, balance }));

// Les soldes d'un groupe dont les dépenses s'écrivent [payeur, centimes].
async function balancesOf(names, expenses) {
  const { computeBalances } = await loadModule();
  return computeBalances({
    participants: names.map((name) => ({ id: name, name })),
    expenses: expenses.map(([payerId, amount], index) =>
      ({ id: `depense-${index}`, label: 'Courses', amount, payerId, date: '2026-12-14' })),
  });
}

// Les soldes, en centimes, une fois les virements appliqués.
function settle(balances, transfers) {
  const remaining = new Map(balances.map(({ id, balance }) => [id, balance]));
  for (const { from, to, amount } of transfers) {
    remaining.set(from, remaining.get(from) + amount);
    remaining.set(to, remaining.get(to) - amount);
  }
  return [...remaining.values()];
}

// Compare les virements écrits « Bruno → Anne 1000 », quel que soit leur ordre.
function assertTransfers(transfers, expected) {
  const written = transfers.map(({ from, to, amount }) => `${from} → ${to} ${amount}`);
  assert.deepEqual(written.sort(), [...expected].sort());
}

// Les groupes de référence : 5 soldes entiers de −5 à +5 centimes, de somme nulle.
function referenceGroups() {
  let groups = [[]];
  for (let count = 0; count < 5; count += 1) {
    groups = groups.flatMap((group) => Array.from({ length: 11 }, (_, index) => [...group, index - 5]));
  }
  groups = groups.filter((group) => group.reduce((sum, balance) => sum + balance, 0) === 0);
  assert.equal(groups.length, 8801);
  return groups;
}

// Calcule les virements de chaque groupe de référence et les passe à check.
async function forEachReferenceGroup(check) {
  const { computeTransfers } = await loadModule();
  for (const group of referenceGroups()) {
    const balances = toBalances(group.map((balance, index) => [NAMES[index], balance]));
    check(computeTransfers(balances), balances, group);
  }
}

// Recherche exhaustive : on part du groupe soldé et on essaie tous les virements
// possibles, de tous les montants. Le nombre d'étapes pour atteindre un groupe est
// aussi le nombre minimal de virements qui le solde (chaque virement s'inverse).
function minimalCounts() {
  const counts = new Map([['0,0,0,0,0', 0]]);
  let reached = [[0, 0, 0, 0, 0]];
  for (let count = 1; reached.length > 0; count += 1) {
    const next = [];
    for (const group of reached) {
      for (let from = 0; from < 5; from += 1) {
        for (let to = 0; to < 5; to += 1) {
          if (from === to) continue;
          for (let amount = 1; group[from] - amount >= -5 && group[to] + amount <= 5; amount += 1) {
            const other = [...group];
            other[from] -= amount;
            other[to] += amount;
            if (counts.has(other.join())) continue;
            counts.set(other.join(), count);
            next.push(other);
          }
        }
      }
    }
    reached = next;
  }
  return counts;
}

test('Soldes issus de parts arrondies : 4 virements ramènent chaque solde à 0,00 €', async () => {
  const { computeTransfers } = await loadModule();
  const balances = await balancesOf(NAMES, [['Anne', 1001], ['Bruno', 3333], ['Chloé', 2]]);
  const transfers = computeTransfers(balances);
  assertTransfers(transfers, ['Chloé → Anne 133', 'Chloé → Bruno 732', 'David → Bruno 867', 'Emma → Bruno 867']);
  assert.deepEqual(settle(balances, transfers), [0, 0, 0, 0, 0]);
});

test('Groupes de référence : les virements ramènent chaque solde à 0 centime', async () => {
  await forEachReferenceGroup((transfers, balances, group) => {
    assert.deepEqual(settle(balances, transfers), [0, 0, 0, 0, 0], `soldes ${group}`);
  });
});

test('Groupes de référence : le nombre de virements est le minimum d\'une recherche exhaustive', async () => {
  const counts = minimalCounts();
  await forEachReferenceGroup((transfers, balances, group) => {
    assert.equal(transfers.length, counts.get(group.join()), `soldes ${group}`);
  });
});

test('Groupes de référence : chaque virement va d\'un solde négatif à un solde positif, pour un montant supérieur à 0', async () => {
  await forEachReferenceGroup((transfers, balances, group) => {
    const initial = new Map(balances.map(({ id, balance }) => [id, balance]));
    for (const { from, to, amount } of transfers) {
      assert.ok(initial.get(from) < 0 && initial.get(to) > 0 && amount > 0, `soldes ${group} : ${from} → ${to} ${amount}`);
    }
  });
});

for (const { title, balances, expected } of [
  {
    title: 'Minimum : deux paires de soldes opposés donnent 2 virements',
    balances: [['Anne', 1000], ['Bruno', -1000], ['Chloé', 500], ['David', -500]],
    expected: ['Bruno → Anne 1000', 'David → Chloé 500'],
  },
  {
    title: 'Minimum : 3 virements, là où le plus gros débiteur payant le plus gros créancier en donnerait 4',
    balances: [['Anne', 500], ['Bruno', 400], ['Chloé', -400], ['David', -300], ['Emma', -200]],
    expected: ['Chloé → Bruno 400', 'David → Anne 300', 'Emma → Anne 200'],
  },
  {
    title: 'Un participant au solde nul n\'apparaît dans aucun virement',
    balances: [['Anne', 1000], ['Bruno', 0], ['Chloé', -1000]],
    expected: ['Chloé → Anne 1000'],
  },
  {
    title: 'Départage : à soldes égaux, l\'ordre d\'ajout décide',
    balances: [['Anne', 1000], ['Bruno', 1000], ['Chloé', -1000], ['David', -1000]],
    expected: ['Chloé → Anne 1000', 'David → Bruno 1000'],
  },
  {
    title: 'Départage : les mêmes soldes dans un autre ordre d\'ajout changent les virements',
    balances: [['Bruno', 1000], ['Anne', 1000], ['Chloé', -1000], ['David', -1000]],
    expected: ['Chloé → Bruno 1000', 'David → Anne 1000'],
  },
  {
    title: 'Départage : le premier débiteur verse le plus possible au premier créancier',
    balances: [['Anne', 1000], ['Bruno', 500], ['Chloé', -800], ['David', -700]],
    expected: ['Chloé → Anne 800', 'David → Anne 200', 'David → Bruno 500'],
  },
  {
    title: 'Départage : l\'ordre d\'ajout passe avant les soldes opposés',
    balances: [['Anne', 2], ['Bruno', 1], ['Chloé', -1], ['David', -1], ['Emma', -1]],
    expected: ['Chloé → Anne 1', 'David → Anne 1', 'Emma → Bruno 1'],
  },
]) {
  test(title, async () => {
    const { computeTransfers } = await loadModule();
    assertTransfers(computeTransfers(toBalances(balances)), expected);
  });
}

for (const { title, names, expenses, expected } of [
  {
    title: 'Un participant seul n\'a aucun virement à faire',
    names: ['Anne'],
    expenses: [['Anne', 1250]],
    expected: [],
  },
  {
    title: 'Un virement d\'un centime est proposé',
    names: ['Anne', 'Bruno'],
    expenses: [['Anne', 2]],
    expected: ['Bruno → Anne 1'],
  },
  {
    title: 'Le montant d\'un virement n\'a pas de plafond',
    names: ['Anne', 'Bruno'],
    expenses: [['Anne', 9999999], ['Anne', 9999999], ['Anne', 9999999]],
    expected: ['Bruno → Anne 14999998'],
  },
]) {
  test(title, async () => {
    const { computeTransfers } = await loadModule();
    assertTransfers(computeTransfers(await balancesOf(names, expenses)), expected);
  });
}
