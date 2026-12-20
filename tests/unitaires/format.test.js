// Fonctionnalité 3 — mise en forme des montants, sans accès à la page.
//
// Interface attendue de site/js/format.js (montants reçus en centimes entiers) :
//   formatAmount(cents)  → « 1 234,50 € »
//   formatBalance(cents) → le même format, précédé du signe du solde
import { test } from 'node:test';
import assert from 'node:assert/strict';

const moduleUrl = new URL('../../site/js/format.js', import.meta.url);

// Import dans chaque test : si une fonction manque, chaque test échoue séparément.
const loadModule = () => import(moduleUrl);

// Caractères écrits par leur code : à l'œil, ils se confondent avec l'espace et le tiret.
const THIN = '\u202F';
const NBSP = '\u00A0';
const MINUS = '\u2212';

for (const [what, cents, expected] of [
  ['positif, « + »', 1025, `+10,25${NBSP}€`],
  ['négatif, « − » (U+2212)', -1025, `${MINUS}10,25${NBSP}€`],
  ['nul, aucun signe', 0, `0,00${NBSP}€`],
]) {
  test(`Signe du solde : ${what}`, async () => {
    const { formatBalance } = await loadModule();
    assert.equal(formatBalance(cents), expected);
  });
}

for (const [cents, expected] of [
  [0, `0,00${NBSP}€`],
  [1000, `10,00${NBSP}€`],
  [5, `0,05${NBSP}€`],
  [123450, `1${THIN}234,50${NBSP}€`],
]) {
  test(`Format des montants : ${cents} centimes s'écrivent « ${expected} »`, async () => {
    const { formatAmount } = await loadModule();
    assert.equal(formatAmount(cents), expected);
  });
}
