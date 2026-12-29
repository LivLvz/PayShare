// Calcul de PayShare : parts, soldes et remboursements.
// Ce module ne touche jamais à la page : il reçoit des données et renvoie des
// résultats, ce qui permet de le tester seul sous Node (tests/unitaires/).

const totalOf = (expenses) => expenses.reduce((sum, expense) => sum + expense.amount, 0);

// Montants de chaque participant en centimes entiers, dans l'ordre d'ajout :
// les premiers reçoivent les centimes restants du total.
export function computeBalances({ participants, expenses }) {
  const total = totalOf(expenses);
  const count = participants.length;
  return participants.map(({ id }, index) => {
    const paid = totalOf(expenses.filter((expense) => expense.payerId === id));
    const share = Math.floor(total / count) + (index < total % count ? 1 : 0);
    return { id, paid, share, balance: paid - share };
  });
}

// Compare deux listes de virements (voir settle) : le moins de virements d'abord ;
// à nombre égal, la première différence décide (règle « Départage » de SPEC.md).
function isBetter(amounts, best) {
  const countOf = (list) => list.filter(Boolean).length;
  if (countOf(amounts) !== countOf(best)) return countOf(amounts) < countOf(best);
  const index = amounts.findIndex((amount, position) => amount !== best[position]);
  return amounts[index] > best[index];
}

// Meilleure liste, sous forme de tableau : la case from * count + to contient le montant versé.
// Essaie chaque virement qui solde l'un des deux participants, puis solde le reste.
// Toute liste minimale s'obtient ainsi : sans boucle entre participants, l'un d'eux n'a
// toujours qu'un seul virement, qui le solde. À 5 participants, l'essai complet est immédiat.
function settle(balances) {
  const count = balances.length;
  let best;
  balances.forEach((debt, from) => balances.forEach((credit, to) => {
    if (debt >= 0 || credit <= 0) return;
    const amount = Math.min(-debt, credit);
    const rest = [...balances];
    rest[from] += amount;
    rest[to] -= amount;
    const amounts = settle(rest);
    amounts[from * count + to] = amount;
    if (!best || isBetter(amounts, best)) best = amounts;
  }));
  return best ?? Array(count * count).fill(0);
}

// Virements dans l'ordre d'ajout de celui qui doit, puis de celui qui reçoit.
export function computeTransfers(balances) {
  const count = balances.length;
  return settle(balances.map(({ balance }) => balance))
    .map((amount, index) => ({ from: balances[Math.floor(index / count)].id, to: balances[index % count].id, amount }))
    .filter(({ amount }) => amount > 0);
}
