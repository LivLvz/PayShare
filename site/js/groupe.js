// Règles du groupe : ajouter, renommer, retirer un participant ; ajouter, modifier, supprimer une dépense.
// Sans accès à la page, pour être testé seul sous Node. Chaque fonction
// renvoie un nouveau groupe sans modifier celui reçu.

export const NAME_MAX_LENGTH = 20;
export const MAX_PARTICIPANTS = 5;

export const createGroup = () => ({ participants: [], expenses: [] });

export const normalizeName = (text) => text.trim().replace(/\s+/g, ' ');

// Identifiant de l'erreur de nom, ou undefined si le nom est accepté.
// La longueur se mesure sur la saisie brute (décision de l'utilisateur, cf. tests).
// ownId : le participant renommé, exclu de la recherche de doublon.
function nameError(group, text, ownId) {
  if (text.length > NAME_MAX_LENGTH) return 'nom-trop-long';
  const name = normalizeName(text).toLowerCase();
  if (!name) return 'nom-vide';
  const others = group.participants.filter((participant) => participant.id !== ownId);
  if (others.some((participant) => participant.name.toLowerCase() === name)) return 'nom-doublon';
}

export function addParticipant(group, text) {
  const error = group.participants.length >= MAX_PARTICIPANTS ? 'participants-max' : nameError(group, text);
  if (error) return { error };
  const participant = { id: crypto.randomUUID(), name: normalizeName(text) };
  return { group: { ...group, participants: [...group.participants, participant] }, id: participant.id };
}

export function renameParticipant(group, id, text) {
  const error = nameError(group, text, id);
  if (error) return { error };
  const name = normalizeName(text);
  return {
    group: {
      ...group,
      participants: group.participants.map((participant) =>
        (participant.id === id ? { ...participant, name } : participant)),
    },
  };
}

// Un payeur ne peut pas être retiré : ses dépenses perdraient leur payeur.
export function removeParticipant(group, id) {
  if (group.expenses.some((expense) => expense.payerId === id)) return { error: 'retrait-payeur-refuse' };
  return { group: { ...group, participants: group.participants.filter((participant) => participant.id !== id) } };
}

export const LABEL_MAX_LENGTH = 30;
const AMOUNT_MAX = 9999999;

// Montant en centimes entiers, à partir du texte saisi (« 12,5 »).
// Math.round corrige l'imprécision des nombres à virgule (0.29 * 100 = 28.999…).
const toCents = (amount) => Math.round(Number(amount.replace(',', '.')) * 100);

// Erreurs par champ (identifiants de l'annexe) ; objet vide si tout est accepté.
function expenseErrors({ label, amount, payerId, date }) {
  const errors = {};
  if (label.length > LABEL_MAX_LENGTH) errors.label = 'libelle-trop-long';
  else if (!normalizeName(label)) errors.label = 'libelle-vide';
  if (!/^\d+([.,]\d{1,2})?$/.test(amount) || toCents(amount) <= 0) errors.amount = 'montant-invalide';
  else if (toCents(amount) > AMOUNT_MAX) errors.amount = 'montant-trop-grand';
  if (!payerId) errors.payerId = 'payeur-manquant';
  if (!date) errors.date = 'date-vide';
  return errors;
}

// La position dans group.expenses est le rang de création (tri à date égale).
export function addExpense(group, fields) {
  const errors = expenseErrors(fields);
  if (Object.keys(errors).length) return { errors };
  const expense = { id: crypto.randomUUID(), ...expenseValues(fields) };
  return { group: { ...group, expenses: [...group.expenses, expense] }, id: expense.id };
}

const expenseValues = ({ label, amount, payerId, date }) =>
  ({ label: normalizeName(label), amount: toCents(amount), payerId, date });

// La dépense garde son identifiant et sa place, donc son rang de création.
export function updateExpense(group, id, fields) {
  const errors = expenseErrors(fields);
  if (Object.keys(errors).length) return { errors };
  const expenses = group.expenses.map((expense) =>
    (expense.id === id ? { id, ...expenseValues(fields) } : expense));
  return { group: { ...group, expenses } };
}

export const removeExpense = (group, id) => ({
  ...group,
  expenses: group.expenses.filter((expense) => expense.id !== id),
});
