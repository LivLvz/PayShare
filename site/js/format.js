// Mise en forme des montants (centimes entiers), sans accès à la page.

// Fournit U+202F entre les milliers et U+00A0 avant « € », comme l'exige SPEC.md.
const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
export const formatAmount = (cents) => euros.format(cents / 100);

// Signe moins U+2212 : Intl écrirait un trait d'union.
const SIGNS = { '-1': '\u2212', 0: '', 1: '+' };
export const formatBalance = (cents) => SIGNS[Math.sign(cents)] + formatAmount(Math.abs(cents));
