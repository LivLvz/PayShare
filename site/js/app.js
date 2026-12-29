// Point d'entrée de l'affichage (module ES) : relie la page aux règles du groupe.
import {
  createGroup, addParticipant, renameParticipant, removeParticipant, addExpense, updateExpense, removeExpense,
  NAME_MAX_LENGTH, LABEL_MAX_LENGTH, MAX_PARTICIPANTS,
} from './groupe.js';
import { computeBalances, computeTransfers } from './calcul.js';
import { formatAmount, formatBalance } from './format.js';

// Textes de l'annexe de SPEC.md, par identifiant.
const TEXTS = {
  'aucun-participant': 'Aucun participant pour l\'instant.',
  'nom-vide': 'Saisis un nom.',
  'nom-doublon': 'Ce nom est déjà dans le groupe.',
  'nom-trop-long': '20 caractères maximum.',
  'participants-max': 'Le groupe compte déjà 5 participants, le maximum.',
  'confirmer-retrait': (name) =>
    `Retirer ${name} du groupe ? Ses parts seront réparties entre les autres participants.`,
  'formulaire-sans-participant': 'Ajoute au moins un participant pour saisir une dépense.',
  'retrait-payeur-refuse': (name) =>
    `${name} a payé au moins une dépense : modifie ou supprime ces dépenses avant de retirer ${name}.`,
  'aucune-depense': 'Aucune dépense pour l\'instant.',
  'libelle-vide': 'Saisis un libellé.',
  'libelle-trop-long': '30 caractères maximum.',
  'montant-invalide': 'Saisis un montant positif, avec au plus 2 décimales.',
  'montant-trop-grand': '99 999,99 € maximum.',
  'payeur-manquant': 'Choisis le payeur.',
  'date-vide': 'Choisis une date.',
  // En morceaux : seul celui du libellé est tronqué à l'affichage.
  'confirmer-suppression': (label, date) =>
    ['Supprimer la dépense ', `«\u00A0${label}`, '\u00A0»', ` du ${date}\u00A0?`],
  'afficher-plus': 'Afficher plus',
  'afficher-moins': 'Afficher moins',
  'solde': (amount) => `Solde\u00A0: ${amount}`,
  'total-paye': (amount) => `Payé\u00A0: ${amount}`,
  'part': (amount) => `Part\u00A0: ${amount}`,
  'virement': (debtor, amount, creditor) => `${debtor} doit ${amount} à ${creditor}`,
  'aucun-remboursement': 'Aucun remboursement nécessaire.',
};

const PAGE_SIZE = 5;
const FIELD_NAMES = { label: 'Libellé', amount: 'Montant (€)', payerId: 'Payeur', date: 'Date' };

let group = createGroup();
// Action ouverte, une seule sur toute la page : null, ou { mode, id } avec mode
// 'rename' | 'remove' (participant) ou 'edit' | 'delete' (dépense).
let editing = null;
// Ligne de l'action ouverte, repérée à l'affichage.
let openRow = null;
// Participant dont le retrait vient d'être refusé : message effacé au clic suivant sur un bouton.
let refusedId = null;
// Liste des dépenses dépliée : remise à false seulement par « Afficher moins ».
let showAll = false;

const list = document.getElementById('liste-participants');
const addField = document.getElementById('champ-ajout');
const addButton = document.getElementById('bouton-ajouter');
const addMessage = document.getElementById('message-ajout');
const expenseMessage = document.getElementById('message-depense');
const expenseForm = document.getElementById('formulaire-depense');
const expenseList = document.getElementById('liste-depenses');
const transferList = document.getElementById('liste-remboursements');

const formatDate = (date) => date.split('-').reverse().join('/');
// Date locale du navigateur, au format AAAA-MM-JJ du sélecteur de date.
const today = () => new Date().toLocaleDateString('sv-SE');

const nameOf = (id) => group.participants.find((participant) => participant.id === id)?.name;

// Crée un élément avec son texte (textContent : un nom n'est jamais du HTML).
function element(tag, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

const labelNode = (text) => Object.assign(element('span', text), { className: 'libelle' });

function button(text, onClick) {
  const node = Object.assign(element('button', text), { type: 'button' });
  node.addEventListener('click', onClick);
  return node;
}

function edit(mode, id) {
  editing = mode && { mode, id };
  render();
}

// Ouvre l'action si elle concerne cette ligne : renvoie son mode, ou null.
function modeOf(id, li) {
  if (editing?.id !== id) return null;
  openRow = li;
  li.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') edit(null);
  });
  return editing.mode;
}

function participantRow(participant, { paid, share, balance }) {
  const li = element('li');
  const mode = modeOf(participant.id, li);
  // Nom (ou champ de renommage) et montants, affichés quelle que soit l'action ouverte.
  // underName : placé juste sous la ligne du nom (message d'erreur du renommage).
  const appendSummary = (nameNode, ...underName) => {
    const heading = Object.assign(element('div'), { className: 'nom-et-solde' });
    heading.append(nameNode, element('span', TEXTS['solde'](formatBalance(balance))));
    li.append(
      heading,
      ...underName,
      element('div', TEXTS['total-paye'](formatAmount(paid))),
      element('div', TEXTS['part'](formatAmount(share))),
    );
  };
  if (mode === 'remove') {
    // Le nom reste affiché : la confirmation remplace seulement les boutons.
    const remove = () => {
      ({ group } = removeParticipant(group, participant.id));
      edit(null);
    };
    appendSummary(element('span', participant.name));
    li.append(
      element('span', TEXTS['confirmer-retrait'](participant.name)),
      button('Retirer', remove),
      button('Annuler', () => edit(null)),
    );
    return li;
  }
  if (mode !== 'rename') {
    // removeParticipant sert seulement à savoir si le retrait est refusé : il n'a lieu qu'à la confirmation.
    const askRemove = () => {
      if (!removeParticipant(group, participant.id).error) return edit('remove', participant.id);
      refusedId = participant.id;
      render();
    };
    appendSummary(element('span', participant.name));
    li.append(button('Renommer', () => edit('rename', participant.id)), button('Retirer', askRemove));
    if (refusedId === participant.id) li.append(element('span', TEXTS['retrait-payeur-refuse'](participant.name)));
    return li;
  }
  const field = Object.assign(element('input'), { type: 'text', value: participant.name });
  const message = Object.assign(element('p'), { className: 'erreur' });
  field.addEventListener('input', () => limitLength(field, message, NAME_MAX_LENGTH, 'nom-trop-long'));
  const validate = () => {
    const result = renameParticipant(group, participant.id, field.value);
    if (result.error) {
      message.textContent = TEXTS[result.error];
      return;
    }
    group = result.group;
    edit(null);
  };
  appendSummary(field, message);
  li.append(button('Valider', validate), button('Annuler', () => edit(null)));
  return li;
}

// Coupe la saisie à la longueur maximale, plutôt qu'un attribut maxlength :
// celui-ci bloquerait la frappe sans événement, donc sans pouvoir afficher le message.
function limitLength(field, message, max, errorId) {
  const tooLong = field.value.length > max;
  if (tooLong) field.value = field.value.slice(0, max);
  message.textContent = tooLong ? TEXTS[errorId] : '';
}

// Options du Payeur, en gardant le payeur choisi s'il est toujours dans le groupe.
function fillPayers(select, selectedId) {
  select.replaceChildren(
    new Option('Choisir…', ''),
    ...group.participants.map((participant) =>
      new Option(participant.name, participant.id, false, participant.id === selectedId)),
  );
}

let fieldCount = 0;

// Champs d'une dépense (création ou modification), dans l'ordre des clés reçues :
// chacun dans son bloc, avec son libellé et son message d'erreur en dessous.
function expenseInputs(keys, values) {
  const inputs = {};
  const messages = {};
  const blocks = keys.map((key) => {
    const input = key === 'payerId'
      ? element('select')
      : Object.assign(element('input'), { type: key === 'date' ? 'date' : 'text' });
    input.id = `champ-depense-${fieldCount += 1}`;
    const label = Object.assign(element('label', FIELD_NAMES[key]), { htmlFor: input.id });
    const message = Object.assign(element('p'), { className: 'erreur' });
    input.addEventListener('input', () => {
      message.textContent = '';
    });
    if (key === 'label') {
      input.addEventListener('input', () => limitLength(input, message, LABEL_MAX_LENGTH, 'libelle-trop-long'));
    }
    if (key === 'payerId') fillPayers(input, values.payerId);
    else input.value = values[key];
    inputs[key] = input;
    messages[key] = message;
    const block = element('div');
    block.append(label, input, message);
    return block;
  });
  const read = () => Object.fromEntries(keys.map((key) => [key, inputs[key].value]));
  // Affiche les erreurs renvoyées par addExpense ou updateExpense ; vrai s'il y en a.
  const showErrors = (errors = {}) => {
    for (const key of keys) messages[key].textContent = TEXTS[errors[key]] ?? '';
    return Object.keys(errors).length > 0;
  };
  return { blocks, inputs, read, showErrors };
}

function expenseRow(expense) {
  const li = element('li');
  const mode = modeOf(expense.id, li);
  if (mode === 'edit') {
    const form = expenseInputs(['date', 'label', 'amount', 'payerId'], {
      ...expense, amount: (expense.amount / 100).toFixed(2).replace('.', ','),
    });
    const validate = () => {
      const result = updateExpense(group, expense.id, form.read());
      if (form.showErrors(result.errors)) return;
      group = result.group;
      edit(null);
    };
    li.append(...form.blocks, button('Valider', validate), button('Annuler', () => edit(null)));
    return li;
  }
  li.append(
    element('span', formatDate(expense.date)),
    labelNode(expense.label),
    element('span', formatAmount(expense.amount)),
    Object.assign(element('span', nameOf(expense.payerId)), { className: 'payeur' }),
  );
  if (mode === 'delete') {
    const remove = () => {
      group = removeExpense(group, expense.id);
      edit(null);
    };
    const [before, label, closing, after] =
      TEXTS['confirmer-suppression'](expense.label, formatDate(expense.date));
    const quote = Object.assign(element('span'), { className: 'citation' });
    quote.append(labelNode(label), closing);
    const question = element('span');
    question.append(before, quote, after);
    li.append(
      question,
      button('Supprimer', remove),
      button('Annuler', () => edit(null)),
    );
    return li;
  }
  li.append(button('Modifier', () => edit('edit', expense.id)), button('Supprimer', () => edit('delete', expense.id)));
  return li;
}

function render() {
  openRow = null;
  const full = group.participants.length >= MAX_PARTICIPANTS;
  addField.disabled = addButton.disabled = full;
  addMessage.textContent = full ? TEXTS['participants-max'] : '';
  const empty = group.participants.length === 0;
  expenseMessage.textContent = empty ? TEXTS['formulaire-sans-participant'] : '';
  expenseForm.hidden = empty;
  if (empty) resetNewExpense();
  fillPayers(newExpense.inputs.payerId, newExpense.inputs.payerId.value);
  renderExpenses();
  const balances = computeBalances(group);
  renderTransfers(balances);

  if (empty) {
    list.replaceChildren(element('p', TEXTS['aucun-participant']));
    return;
  }
  const ul = element('ul');
  ul.append(...group.participants.map((participant, index) => participantRow(participant, balances[index])));
  list.replaceChildren(ul);
}

function renderTransfers(balances) {
  // Tri stable : à montant égal, l'ordre de computeTransfers (celui d'ajout) est gardé.
  const transfers = computeTransfers(balances).sort((a, b) => b.amount - a.amount);
  if (transfers.length === 0) {
    transferList.replaceChildren(element('p', TEXTS['aucun-remboursement']));
    return;
  }
  const ul = element('ul');
  ul.append(...transfers.map(({ from, to, amount }) =>
    element('li', TEXTS['virement'](nameOf(from), formatAmount(amount), nameOf(to)))));
  transferList.replaceChildren(ul);
}

function renderExpenses() {
  if (group.expenses.length === 0) {
    expenseList.replaceChildren(element('p', TEXTS['aucune-depense']));
    return;
  }
  // Date décroissante ; à date égale, la dernière créée en haut (tri stable sur l'ordre inversé).
  const sorted = [...group.expenses].reverse().sort((a, b) => b.date.localeCompare(a.date));
  const shown = showAll ? sorted : sorted.slice(0, PAGE_SIZE);
  const ul = element('ul');
  ul.append(...shown.map(expenseRow));
  expenseList.replaceChildren(ul);
  if (sorted.length > PAGE_SIZE) {
    const toggle = () => {
      showAll = !showAll;
      renderExpenses();
    };
    expenseList.append(button(TEXTS[showAll ? 'afficher-moins' : 'afficher-plus'], toggle));
  }
}

const NEW_EXPENSE = () => ({ label: '', amount: '', payerId: '', date: today() });
const newExpense = expenseInputs(['label', 'amount', 'payerId', 'date'], NEW_EXPENSE());
expenseForm.prepend(...newExpense.blocks);

// Le payeur revient à « Choisir… » quand render() reconstruit ses options.
function resetNewExpense() {
  for (const [key, value] of Object.entries(NEW_EXPENSE())) newExpense.inputs[key].value = value;
  newExpense.showErrors();
}

document.getElementById('bouton-ajouter-depense').addEventListener('click', () => {
  const result = addExpense(group, newExpense.read());
  if (newExpense.showErrors(result.errors)) return;
  group = result.group;
  resetNewExpense();
  render();
});

addField.addEventListener('input', () => limitLength(addField, addMessage, NAME_MAX_LENGTH, 'nom-trop-long'));

addButton.addEventListener('click', () => {
  const result = addParticipant(group, addField.value);
  if (result.error) {
    addMessage.textContent = TEXTS[result.error];
    return;
  }
  group = result.group;
  addField.value = '';
  render();
});

// Règle du cadre : un clic sur un bouton hors de l'action ouverte la referme sans
// rien enregistrer ; tout clic sur un bouton efface le refus de retrait.
// Écouté en phase de capture, donc avant l'action du bouton.
document.addEventListener('click', (event) => {
  const clicked = event.target.closest('button');
  if (!clicked) return;
  const close = editing && !openRow?.contains(clicked);
  if (!close && !refusedId) return;
  if (close) editing = null;
  refusedId = null;
  render();
}, true);

render();
