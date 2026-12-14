// Règles du groupe : ajouter, renommer, retirer un participant.
// Sans accès à la page, pour être testé seul sous Node. Chaque fonction
// renvoie un nouveau groupe sans modifier celui reçu.

export const NAME_MAX_LENGTH = 20;
export const MAX_PARTICIPANTS = 5;

export const createGroup = () => ({ participants: [] });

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
  return { group: { participants: [...group.participants, participant] }, id: participant.id };
}

export function renameParticipant(group, id, text) {
  const error = nameError(group, text, id);
  if (error) return { error };
  const name = normalizeName(text);
  return {
    group: {
      participants: group.participants.map((participant) =>
        (participant.id === id ? { ...participant, name } : participant)),
    },
  };
}

export const removeParticipant = (group, id) => ({
  participants: group.participants.filter((participant) => participant.id !== id),
});
