# CLAUDE.md

Ne garder que les commandes (lancer les tests, lancer un seul fichier de test, lancer le site) et ce que Claude ne peut pas déduire du code.

`SPEC.md` fait foi (périmètre, critères d'acceptation, définition de « fini »). `JOURNAL.md` est le journal personnel de l'utilisateur : n'y toucher que sur demande.

Si un test contredit SPEC.md, s'arrêter et le signaler : l'utilisateur choisit lequel fait foi avant que l'autre ne soit corrigé.

## Commandes

```
npm install && npx playwright install chromium   # le navigateur des tests n'est pas installé par npm install
npm start                                        # site en local : http://localhost:8080/
npm test                                         # tests de calcul, puis Playwright (qui démarre le serveur)
$env:BASE_URL='https://livlvz.github.io/PayShare/'; npx playwright test   # tests d'interface contre le site publié
```

- Un seul fichier de tests de calcul : `node --test tests/unitaires/calcul.test.js`. En Node 22, `node --test` refuse un dossier : passer un fichier ou un motif glob.
- Un seul fichier Playwright : `npx playwright test tests/interface/disposition.spec.js` (ajouter `-g "texte"` pour un seul test).

## Conventions de code

Les noms des fonctions, variables, constantes, propriétés et autres objets du code (application et tests) sont en anglais : `addParticipant`, `group.participants`, `{ id, name }`. Restent en français : les textes affichés, les identifiants de messages de l'annexe de `SPEC.md` (`nom-vide`…), les titres des tests et les commentaires.

## Publication

Avant de relancer un job deploy en échec (`gh run rerun <id> --failed`), supprimer les paquets « github-pages » du run (`gh api repos/LivLvz/PayShare/actions/runs/<id>/artifacts`, puis `gh api -X DELETE repos/LivLvz/PayShare/actions/artifacts/<id>`). Sinon, la relance échoue avec « Multiple artifacts named github-pages ».

## Environnement (Windows)

Fichiers en UTF-8 sans BOM. Ne jamais modifier un fichier avec `Get-Content`/`Set-Content` de PowerShell 5.1 : ils relisent dans l'encodage Windows et ajoutent un BOM, ce qui abîme les accents. Utiliser les outils d'édition de fichiers.
