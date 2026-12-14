# PayShare — Spécification

> Statut : brouillon à relire. Les critères d'acceptation de la fonctionnalité 1 sont arrêtés ; les autres sont provisoires.

## Problème

Quand un petit groupe partage des frais (vacances, colocation…), chacun avance de l'argent à des moments différents et personne ne sait vraiment qui doit combien à qui. Refaire les comptes à la main est fastidieux et source d'erreurs, et les remboursements qui en sortent sont souvent plus nombreux que nécessaire.

PayShare est un site statique (HTML/CSS/JS, publié sur GitHub Pages, sans serveur ni compte) sur lequel **une seule personne** saisit les participants et les dépenses d'un groupe, puis obtient le solde de chacun et la liste la plus courte possible de virements pour remettre tout le monde à zéro.

### Cadre retenu

- Un seul groupe à la fois, de 5 participants au maximum. Un groupe d'un seul participant peut déjà saisir des dépenses.
- Tout est en euros.
- Chaque dépense est répartie à parts égales entre **tous** les participants du groupe, y compris ceux ajoutés après coup : ajouter un participant le fait entrer dans toutes les dépenses déjà saisies, et en retirer un redistribue ses parts entre les autres.
- Les données restent dans le navigateur (localStorage), avec export/import d'un fichier JSON.
- Interface en français, utilisable sur mobile (dès 360 px de large (repère, à confirmer en E2)) comme sur ordinateur.
- La touche Entrée ne valide jamais rien : chaque action passe par un clic sur son bouton.
- Les textes affichés par l'interface (messages, libellés de boutons) sont fixés dans l'annexe « Textes de l'interface », chacun avec un identifiant.

## Socle technique (étape 0)

Le squelette du site n'est pas une fonctionnalité : il est livré avant la fonctionnalité 1, une seule fois, et toutes les fonctionnalités s'appuient dessus.

- HTML, CSS et JavaScript (modules ES natifs) servis tels quels : aucune étape de build, aucune bibliothèque nécessaire au fonctionnement du site.
- Le calcul (parts, soldes, remboursements) vit dans un module séparé de l'affichage, sans accès au DOM, pour être testable seul. Il en va de même pour les règles du groupe (ajouter, renommer, retirer un participant, valider un nom), dans leur propre module.
- Node.js ne sert qu'au développement :
  - un petit serveur local écrit avec les modules intégrés de Node, lancé par `npm start` (les modules ES ne se chargent pas depuis un fichier ouvert directement, en `file://`) ;
  - les tests : `node:test` pour le calcul et les règles du groupe, Playwright pour l'interface et les parcours, exécutés dans Chromium seulement, le moteur de Chrome fourni par Playwright. Playwright démarre lui-même le serveur local.
- Playwright est la seule dépendance du projet, et seulement de développement.
- Publication : à chaque push sur `main`, un workflow GitHub Actions lance `npm test`, puis publie le site sur GitHub Pages seulement si tous les tests passent. La mise en production (version validée, lien dans le README) reste traitée en E3.
- Au stade du socle, la page montre l'en-tête et les quatre zones de la disposition (voir plus bas), vides, chacune avec son titre.

Critères d'acceptation provisoires :
- `npm start` sert le site en local ; la page s'ouvre dans le navigateur sans erreur dans la console.
- `npm test` lance les tests de calcul puis les tests Playwright, sans avoir à démarrer le serveur à la main ; au moins un test de chaque sorte existe et passe.
- Le seul paquet déclaré dans `package.json` est Playwright, en dépendance de développement.
- Après un push sur `main` dont tous les tests passent, la page publiée sur GitHub Pages affiche le titre « PayShare » et les quatre zones vides, et respecte les critères de la disposition.
- Après un push sur `main` dont un test échoue, le workflow est en échec et la version en ligne reste la précédente.
- Le README indique comment installer le projet, ouvrir le site en local (`npm start`) et lancer les tests (`npm test`).

## Disposition de l'écran

- **En-tête** : titre « PayShare » et boutons Exporter, Importer, Réinitialiser (les boutons arrivent avec la fonctionnalité 5).
- **Quatre zones**, chacune avec son titre : Participants (chacun avec son solde sur la même ligne), Nouvelle dépense (le formulaire), Dépenses (la liste), Remboursements.
- **Ordinateur (768 px de large et plus), deux colonnes :**
  - à gauche : Nouvelle dépense, puis Dépenses en dessous ;
  - à droite : Participants, puis Remboursements.
- **Mobile (de 360 à 767 px de large), une seule colonne, dans cet ordre :** Participants, Nouvelle dépense, Dépenses, Remboursements.

Critères d'acceptation provisoires :
- À 768 px et à 1280 px de large, les zones sont en deux colonnes : Nouvelle dépense au-dessus de Dépenses à gauche, Participants au-dessus de Remboursements à droite.
- À 360 px et à 767 px de large, les zones sont sur une seule colonne, dans l'ordre Participants, Nouvelle dépense, Dépenses, Remboursements.
- À ces quatre largeurs, la page ne défile pas horizontalement.

## Fonctionnalités (par ordre de priorité)

### 1. Gérer les participants

Ajouter, renommer et retirer les membres du groupe.

Chaque participant a un identifiant interne, invisible, qui ne change pas quand il est renommé ; les dépenses désignent leur payeur par cet identifiant, pas par son nom.

Ce qui arrive plus tard : le solde sur chaque ligne (fonctionnalité 3), le refus de retirer un payeur (fonctionnalité 2) et la conservation après rechargement (fonctionnalité 5). D'ici là, recharger la page vide le groupe.

**Règles de nom.** Elles s'appliquent à l'ajout comme au renommage, et les critères ci-dessous y renvoient :
- **Normalisation** : avant les contrôles de nom vide et de doublon, et avant l'enregistrement, les espaces en début et en fin de nom sont retirés, et les espaces consécutifs à l'intérieur sont réduits à un seul.
- **Nom vide** : un nom vide après normalisation est refusé, avec le message `nom-vide`.
- **Doublon** : un nom déjà porté par un autre participant est refusé, avec le message `nom-doublon`. La comparaison ignore la casse (« anne » = « Anne ») mais pas les accents (« Élise » ≠ « Elise »).
- **Longueur** : un nom compte au plus 20 caractères, mesurés sur la saisie telle quelle, avant normalisation (« ␣␣abcdefghijklmnopqrst␣ », 23 caractères, est refusé) ; le champ empêche d'en saisir davantage.

#### Critères d'acceptation

*Liste*

- **Ordre d'ajout**
  - *Étant donné* un groupe vide
  - *Quand* l'utilisateur ajoute « Anne », puis « Bruno », puis « Chloé »
  - *Alors* la liste affiche Anne, Bruno, Chloé, dans cet ordre
- **Liste vide**
  - *Étant donné* un groupe sans participant
  - *Quand* la page s'affiche
  - *Alors* la liste affiche le texte `aucun-participant`
- **Contenu d'une ligne**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* la page s'affiche
  - *Alors* la ligne d'Anne montre son nom et les boutons « Renommer » et « Retirer »

*Ajouter*

- **Position du formulaire d'ajout**
  - *Étant donné* un groupe vide, ou un groupe contenant « Anne » et « Bruno »
  - *Quand* la page s'affiche
  - *Alors* le champ d'ajout et le bouton « Ajouter » se trouvent dans la zone Participants, sous la liste (ou sous le texte `aucun-participant`)
  - *Et* les messages liés à l'ajout (`nom-vide`, `nom-doublon`, `nom-trop-long`, `participants-max`) s'affichent sous ce champ
- **Nom valide**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* l'utilisateur saisit « Bruno » dans le champ d'ajout puis clique sur « Ajouter »
  - *Alors* « Bruno » apparaît en bas de la liste
  - *Et* le champ d'ajout est vide
- **Normalisation**
  - *Étant donné* un groupe vide
  - *Quand* l'utilisateur saisit « ␣␣Anne␣␣␣Marie␣ » (␣ = espace) puis clique sur « Ajouter »
  - *Alors* la liste affiche « Anne Marie »
- **Nom vide refusé**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* l'utilisateur clique sur « Ajouter » avec un champ vide ou ne contenant que des espaces
  - *Alors* le message `nom-vide` s'affiche sous le champ d'ajout
  - *Et* la liste ne change pas
  - *Et* le champ garde sa saisie
- **Doublon refusé**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* l'utilisateur saisit « anne » puis clique sur « Ajouter »
  - *Alors* le message `nom-doublon` s'affiche sous le champ d'ajout
  - *Et* la liste ne change pas
  - *Et* le champ garde sa saisie
- **Accents distincts**
  - *Étant donné* un groupe contenant « Elise »
  - *Quand* l'utilisateur saisit « Élise » puis clique sur « Ajouter »
  - *Alors* « Élise » apparaît en bas de la liste
- **21ᵉ caractère tapé**
  - *Étant donné* un champ d'ajout contenant 20 caractères
  - *Quand* l'utilisateur tape un 21ᵉ caractère
  - *Alors* le champ contient toujours les 20 mêmes caractères
  - *Et* le message `nom-trop-long` s'affiche en rouge sous le champ
- **Texte trop long collé**
  - *Étant donné* un champ d'ajout vide
  - *Quand* l'utilisateur y colle un texte de 25 caractères
  - *Alors* le champ contient les 20 premiers caractères de ce texte
  - *Et* le message `nom-trop-long` s'affiche en rouge sous le champ
- **Disparition du message d'erreur**
  - *Étant donné* un message d'erreur affiché sous le champ d'ajout
  - *Quand* l'utilisateur modifie le champ et que celui-ci compte au plus 20 caractères
  - *Alors* le message disparaît
- **Touche Entrée sans effet**
  - *Étant donné* un groupe contenant « Anne » et un champ d'ajout contenant « Bruno »
  - *Quand* l'utilisateur appuie sur Entrée
  - *Alors* la liste ne change pas
  - *Et* le champ garde sa saisie
- **Maximum atteint**
  - *Étant donné* un groupe de 4 participants
  - *Quand* l'utilisateur ajoute un 5ᵉ participant
  - *Alors* le champ et le bouton « Ajouter » sont désactivés
  - *Et* le message `participants-max` s'affiche
- **Retour sous le maximum**
  - *Étant donné* un groupe de 5 participants
  - *Quand* l'utilisateur en retire un
  - *Alors* le champ et le bouton « Ajouter » sont de nouveau actifs
  - *Et* le message `participants-max` a disparu

*Renommer*

- **Ouverture**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* l'utilisateur clique sur « Renommer » dans la ligne d'Anne
  - *Alors* le nom d'Anne est remplacé par un champ prérempli avec « Anne », accompagné des boutons « Valider » et « Annuler »
- **Nom valide**
  - *Étant donné* un groupe contenant « Anne », « Bruno » et « Chloé », avec le renommage de Bruno ouvert
  - *Quand* l'utilisateur remplace le texte par « Benoît » puis clique sur « Valider »
  - *Alors* la liste affiche Anne, Benoît, Chloé, dans cet ordre
  - *Et* le champ de renommage est refermé
- **Changement de casse accepté**
  - *Étant donné* un groupe contenant « anne », avec son renommage ouvert
  - *Quand* l'utilisateur remplace le texte par « Anne » puis clique sur « Valider »
  - *Alors* la ligne affiche « Anne »
- **Nom refusé**
  - *Étant donné* un groupe contenant « Anne » et « Bruno », avec le renommage d'Anne ouvert
  - *Quand* l'utilisateur remplace le texte par un nom vide (ou par « bruno ») puis clique sur « Valider »
  - *Alors* le message `nom-vide` (ou `nom-doublon`) s'affiche sous le champ de renommage
  - *Et* Anne garde son nom
  - *Et* le champ de renommage reste ouvert avec sa saisie
- **Mêmes comportements de saisie qu'à l'ajout**
  - *Étant donné* un renommage ouvert
  - *Quand* l'utilisateur fait dans le champ de renommage les saisies des critères « Normalisation », « 21ᵉ caractère tapé », « Texte trop long collé » et « Disparition du message d'erreur » de la partie *Ajouter*
  - *Alors* le champ de renommage réagit comme le champ d'ajout
- **Annulation**
  - *Étant donné* un groupe contenant « Anne », avec son renommage ouvert et le texte remplacé par « Annie »
  - *Quand* l'utilisateur clique sur « Annuler » ou appuie sur Échap
  - *Alors* la ligne affiche « Anne »
  - *Et* le champ de renommage est refermé
- **Touche Entrée sans effet**
  - *Étant donné* un groupe contenant « Anne », avec son renommage ouvert et le texte remplacé par « Annie »
  - *Quand* l'utilisateur appuie sur Entrée
  - *Alors* Anne garde son nom
  - *Et* le champ de renommage reste ouvert avec sa saisie
- **Un seul renommage à la fois**
  - *Étant donné* un groupe contenant « Anne » et « Bruno », avec le renommage d'Anne ouvert et le texte remplacé par « Annie »
  - *Quand* l'utilisateur clique sur « Renommer » dans la ligne de Bruno
  - *Alors* le renommage d'Anne est refermé et Anne garde son nom
  - *Et* le renommage de Bruno est ouvert

*Retirer*

- **Demande de confirmation**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* l'utilisateur clique sur « Retirer » dans la ligne d'Anne
  - *Alors* dans la ligne d'Anne, les boutons « Renommer » et « Retirer » sont remplacés par le texte `confirmer-retrait` (avec « Anne » pour {nom}) et les boutons « Retirer » et « Annuler »
  - *Et* aucune fenêtre du navigateur ne s'ouvre
  - *Et* Anne est toujours dans la liste
- **Retrait confirmé**
  - *Étant donné* un groupe contenant « Anne », « Bruno » et « Chloé », avec la demande de confirmation du retrait de Bruno affichée
  - *Quand* l'utilisateur clique sur « Retirer » dans cette demande
  - *Alors* la liste affiche Anne, Chloé, dans cet ordre
  - *Et* la demande de confirmation a disparu
- **Retrait annulé**
  - *Étant donné* un groupe contenant « Anne », avec la demande de confirmation de son retrait affichée
  - *Quand* l'utilisateur clique sur « Annuler » dans cette demande
  - *Alors* Anne est toujours dans la liste
  - *Et* sa ligne montre de nouveau les boutons « Renommer » et « Retirer », à la place de la demande de confirmation
- **Retrait du dernier participant**
  - *Étant donné* un groupe contenant seulement « Anne »
  - *Quand* l'utilisateur retire Anne et confirme
  - *Alors* la liste affiche le texte `aucun-participant`

*Zone Nouvelle dépense*

- **Sans participant**
  - *Étant donné* un groupe sans participant
  - *Quand* la page s'affiche
  - *Alors* la zone Nouvelle dépense affiche le message `formulaire-sans-participant` à la place du formulaire
- **Premier participant**
  - *Étant donné* un groupe sans participant
  - *Quand* l'utilisateur ajoute « Anne »
  - *Alors* le message `formulaire-sans-participant` a disparu

### 2. Saisir et gérer les dépenses

Enregistrer une dépense (libellé, montant, payeur, date), la modifier ou la supprimer.

Critères d'acceptation provisoires :
- Le formulaire comporte : un libellé (obligatoire), un montant, un payeur et une date préremplie à aujourd'hui.
- Le champ « Payeur » est une liste déroulante à sélection unique contenant les participants dans l'ordre d'ajout ; aucun n'est présélectionné et le choix est obligatoire.
- Le montant doit être strictement positif et comporter au plus 2 décimales ; la virgule et le point sont acceptés comme séparateur.
- Toute saisie invalide est refusée et un message s'affiche sous le champ concerné ; rien n'est enregistré.
- Une dépense créée apparaît aussitôt dans la liste et le formulaire se vide (la date revient à aujourd'hui).
- Les dépenses s'affichent sous forme de liste ; chaque ligne montre la date (JJ/MM/AAAA), le libellé, le montant et le payeur.
- Le payeur est toujours affiché sous son nom actuel, dans la liste déroulante comme dans la liste des dépenses : après un renommage, les dépenses déjà saisies portent le nouveau nom.
- On peut retirer un participant qui n'est payeur d'aucune dépense ; s'il est payeur d'au moins une dépense, le retrait est refusé avec un message qui l'explique.
- La liste est triée par date décroissante (la plus récente en haut) ; à date égale, la dernière saisie est en haut.
- Sans dépense, la liste affiche « Aucune dépense pour l'instant ».
- La liste affiche au plus les 5 premières dépenses. S'il en reste, un bouton « Afficher X autres dépenses » apparaît, X étant le minimum entre 5 et le nombre de dépenses non affichées ; chaque clic en affiche X de plus. Le bouton disparaît quand tout est affiché. (Pagination par 5 : repère, à confirmer en E2.)
- Chaque ligne propose « Modifier » et « Supprimer ».
- « Modifier » charge la dépense dans le formulaire, dont le bouton devient « Enregistrer les modifications » avec un bouton « Annuler » ; après enregistrement, la ligne, les soldes et les remboursements sont à jour.
- « Supprimer » demande une confirmation ; après confirmation, la dépense disparaît de la liste et n'est plus comptée.
- Chaque dépense est divisée à parts égales entre tous les participants. Les centimes restants sont attribués un par un aux premiers participants dans l'ordre d'ajout : 10,00 € entre A, B et C donne 3,34 € / 3,33 € / 3,33 €. La somme des parts est toujours égale au montant, au centime près.

### 3. Afficher les soldes

Montrer, pour chaque participant, ce qu'il a payé, ce qu'il doit et son solde.

Critères d'acceptation provisoires :
- Chaque ligne de la liste des participants affiche, sur la même ligne que le nom, son total payé, le total de ses parts et son solde (payé − parts).
- Un solde positif est libellé « à recevoir » et un solde négatif « à payer ».
- La somme des soldes du groupe vaut toujours exactement 0,00 €.
- Les montants sont affichés au format français (ex. « 1 234,50 € »).
- Les soldes se mettent à jour dès qu'une dépense ou un participant est ajouté, modifié ou supprimé, sans recharger la page.

### 4. Suggérer les remboursements

Calculer la liste de virements « qui paie combien à qui » qui solde le groupe avec le moins de virements possible.

Critères d'acceptation provisoires :
- Le bloc Remboursements affiche chaque virement sur une ligne, sous la forme « B doit 10,00 € à A ».
- Les participants y sont toujours désignés par leur nom actuel : après un renommage, les virements portent le nouveau nom.
- Appliquer tous les virements suggérés ramène chaque solde à 0,00 € exactement.
- Le nombre de virements est le minimum exact : sur un jeu de cas de référence, il est égal à celui trouvé par une recherche exhaustive. Exemple : soldes A +10, B −10, C +5, D −5 → 2 virements (B → A 10 €, D → C 5 €).
- Aucun virement de 0 € n'est proposé, et personne ne se paie lui-même.
- Si tous les soldes sont nuls, le bloc affiche « Personne ne doit rien ».
- Quand plusieurs listes ont le même nombre minimal de virements, l'appli choisit toujours la même pour les mêmes données : même affichage à chaque mise à jour et après rechargement.
- Le calcul reste instantané pour 5 participants (moins de 100 ms (repère, à confirmer en E2)).

### 5. Sauvegarder, exporter et importer

Conserver le groupe entre deux visites et pouvoir le sauvegarder ou le déplacer sur un autre appareil.

Critères d'acceptation provisoires :
- Toute modification est enregistrée automatiquement dans le navigateur ; après rechargement de la page, participants et dépenses sont identiques.
- Le bouton « Exporter » télécharge un fichier JSON contenant les participants et les dépenses, nommé `payshare-AAAA-MM-JJ.json`.
- Le bouton « Importer » ouvre un sélecteur de fichier ; après confirmation, le fichier remplace le groupe en cours et l'affichage reflète les données importées.
- Un fichier invalide (pas du JSON, structure inattendue, plus de 5 participants, montant incorrect…) est refusé avec un message, sans modifier le groupe en cours.
- Le bouton « Réinitialiser » efface le groupe après confirmation ; la page revient à son état vide.

## Hors périmètre

- Plusieurs groupes en parallèle.
- Autres devises que l'euro, conversion de devises.
- Répartition non égale : sous-groupe de bénéficiaires, montants libres, parts pondérées.
- Suivi des remboursements effectués (marquer un virement comme payé).
- Groupes de plus de 5 participants.
- Comptes utilisateurs, serveur, synchronisation en ligne, partage du groupe avec les autres membres.
- Paiement ou lien vers un service de paiement.
- Autres langues que le français.
- Direction visuelle et accessibilité.

## Définition de « fini »

Le projet est fini quand :

1. Le site est publié sur GitHub Pages et fonctionne sans serveur ni compte, dans une version récente de Chrome, sur mobile et sur ordinateur. Firefox et Safari ne sont pas vérifiés.
2. Chaque critère d'acceptation validé est couvert par au moins un test qui passe avec `npm test`, sur trois niveaux :
   - **calcul et règles du groupe** (`node:test`) : parts, arrondis, soldes et remboursements, dont la comparaison avec une recherche exhaustive ; règles d'ajout, de renommage et de retrait des participants ;
   - **interface** (Playwright) : chaque effet visible attendu est vérifié dans la page (ex. une dépense créée est bien présente dans la liste, un message d'erreur s'affiche pour un montant invalide, le bouton « Afficher X autres dépenses » porte le bon X) ;
   - **parcours** (Playwright) : au moins un scénario de bout en bout, en largeur ordinateur et en largeur mobile — créer le groupe, saisir des dépenses, lire soldes et remboursements, recharger, exporter puis réimporter.
3. Le README explique ce que fait PayShare, donne le lien du site et la commande pour lancer les tests.

## Annexe — Textes de l'interface

Les tests d'interface vérifient ces textes mot pour mot, écrits en toutes lettres (sans les lire depuis le code). `{nom}` est remplacé par le nom du participant.

| Identifiant | Texte | Utilisé par |
|---|---|---|
| `aucun-participant` | Aucun participant pour l'instant. | F1 |
| `nom-vide` | Saisis un nom. | F1 |
| `nom-doublon` | Ce nom est déjà dans le groupe. | F1 |
| `nom-trop-long` | 20 caractères maximum. | F1 |
| `participants-max` | Le groupe compte déjà 5 participants, le maximum. | F1 |
| `confirmer-retrait` | Retirer {nom} du groupe ? Ses parts seront réparties entre les autres participants. | F1 |
| `formulaire-sans-participant` | Ajoute au moins un participant pour saisir une dépense. | F1 |
