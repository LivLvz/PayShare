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
