# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`SPEC.md` fait foi (périmètre, critères d'acceptation, définition de « fini »). `JOURNAL.md` est le journal personnel de l'utilisateur : n'y toucher que sur demande.

## Commandes

```
npm install && npx playwright install chromium   # le navigateur des tests n'est pas installé par npm install
npm start                                        # site en local : http://localhost:8080/
npm test                                         # tests de calcul, puis Playwright (qui démarre le serveur)
```

- Un seul fichier de tests de calcul : `node --test tests/unitaires/calcul.test.js`. En Node 22, `node --test` refuse un dossier : passer un fichier ou un motif glob.
- Un seul fichier Playwright : `npx playwright test tests/interface/disposition.spec.js` (ajouter `-g "texte"` pour un seul test).

## Conventions de code

Les noms des fonctions, variables, constantes, propriétés et autres objets du code (application et tests) sont en anglais : `addParticipant`, `group.participants`, `{ id, name }`. Restent en français : les textes affichés, les identifiants de messages de l'annexe de `SPEC.md` (`nom-vide`…), les titres des tests et les commentaires.

## Environnement (Windows)

Fichiers en UTF-8 sans BOM. Ne jamais modifier un fichier avec `Get-Content`/`Set-Content` de PowerShell 5.1 : ils relisent dans l'encodage Windows et ajoutent un BOM, ce qui abîme les accents. Utiliser les outils d'édition de fichiers.
