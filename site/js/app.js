// Point d'entrée de l'affichage (module ES) : relie la page aux règles du groupe.
import {
  createGroup, addParticipant, renameParticipant, removeParticipant, NAME_MAX_LENGTH, MAX_PARTICIPANTS,
} from './groupe.js';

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
};

let group = createGroup();
// Ligne en cours d'édition : null, ou { mode: 'rename' | 'remove', id }. Une seule à la fois.
let editing = null;

const list = document.getElementById('liste-participants');
const addField = document.getElementById('champ-ajout');
const addButton = document.getElementById('bouton-ajouter');
const addMessage = document.getElementById('message-ajout');
const expenseMessage = document.getElementById('message-depense');

// Crée un élément avec son texte (textContent : un nom n'est jamais du HTML).
function element(tag, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function button(text, onClick) {
  const node = Object.assign(element('button', text), { type: 'button' });
  node.addEventListener('click', onClick);
  return node;
}

function edit(mode, id) {
  editing = mode && { mode, id };
  render();
}

function participantRow(participant) {
  const li = element('li');
  const mode = editing?.id === participant.id ? editing.mode : null;
  if (mode === 'remove') {
    // Le nom reste affiché : la confirmation remplace seulement les boutons.
    const remove = () => {
      group = removeParticipant(group, participant.id);
      edit(null);
    };
    li.append(
      element('span', participant.name),
      element('span', TEXTS['confirmer-retrait'](participant.name)),
      button('Retirer', remove),
      button('Annuler', () => edit(null)),
    );
    return li;
  }
  if (mode !== 'rename') {
    li.append(
      element('span', participant.name),
      button('Renommer', () => edit('rename', participant.id)),
      button('Retirer', () => edit('remove', participant.id)),
    );
    return li;
  }
  const field = Object.assign(element('input'), { type: 'text', value: participant.name });
  const message = Object.assign(element('p'), { className: 'erreur' });
  field.addEventListener('input', () => limitName(field, message));
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') edit(null);
  });
  const validate = () => {
    const result = renameParticipant(group, participant.id, field.value);
    if (result.error) {
      message.textContent = TEXTS[result.error];
      return;
    }
    group = result.group;
    edit(null);
  };
  li.append(field, button('Valider', validate), button('Annuler', () => edit(null)), message);
  return li;
}

// Coupe la saisie à la longueur maximale, plutôt qu'un attribut maxlength :
// celui-ci bloquerait la frappe sans événement, donc sans pouvoir afficher le message.
function limitName(field, message) {
  const tooLong = field.value.length > NAME_MAX_LENGTH;
  if (tooLong) field.value = field.value.slice(0, NAME_MAX_LENGTH);
  message.textContent = tooLong ? TEXTS['nom-trop-long'] : '';
}

function render() {
  const full = group.participants.length >= MAX_PARTICIPANTS;
  addField.disabled = addButton.disabled = full;
  addMessage.textContent = full ? TEXTS['participants-max'] : '';
  const empty = group.participants.length === 0;
  expenseMessage.textContent = empty ? TEXTS['formulaire-sans-participant'] : '';

  if (empty) {
    list.replaceChildren(element('p', TEXTS['aucun-participant']));
    return;
  }
  const ul = element('ul');
  ul.append(...group.participants.map(participantRow));
  list.replaceChildren(ul);
}

addField.addEventListener('input', () => limitName(addField, addMessage));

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

render();
