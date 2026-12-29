# PayShare — Spécification

## Problème

Quand un petit groupe partage des frais (vacances, colocation…), chacun avance de l'argent à des moments différents et personne ne sait vraiment qui doit combien à qui. Refaire les comptes à la main est fastidieux et source d'erreurs, et les remboursements qui en sortent sont souvent plus nombreux que nécessaire.

PayShare est un site statique (HTML/CSS/JS, publié sur GitHub Pages, sans serveur ni compte) sur lequel **une seule personne** saisit les participants et les dépenses d'un groupe, puis obtient le solde de chacun et la liste la plus courte possible de virements pour remettre tout le monde à zéro.

### Cadre retenu

- Un seul groupe à la fois, de 5 participants au maximum. Un groupe d'un seul participant peut déjà saisir des dépenses.
- Tout est en euros.
- Chaque dépense est répartie à parts égales entre **tous** les participants du groupe, y compris ceux ajoutés après coup : ajouter un participant le fait entrer dans toutes les dépenses déjà saisies, et en retirer un redistribue ses parts entre les autres.
- Les données restent dans le navigateur (localStorage), avec export d'un fichier JSON.
- Interface en français, utilisable sur mobile (dès 360 px de large) comme sur ordinateur.
- La touche Entrée ne valide jamais rien : chaque action passe par un clic sur son bouton.
- Une seule action ouverte à la fois sur toute la page (renommer ou retirer un participant, modifier ou supprimer une dépense) : tout clic sur un bouton extérieur à l'action ouverte la referme sans rien enregistrer. Les formulaires d'ajout de participant et de nouvelle dépense ne sont pas des actions ouvertes et gardent leur saisie.
- Les messages affichés par l'interface sont fixés dans l'annexe « Textes de l'interface », chacun avec un identifiant ; les libellés de boutons et de champs peuvent être écrits directement dans les critères.

## Socle technique (étape 0)

Le squelette du site n'est pas une fonctionnalité : il est livré avant la fonctionnalité 1, une seule fois, et toutes les fonctionnalités s'appuient dessus.

- HTML, CSS et JavaScript (modules ES natifs) servis tels quels : aucune étape de build, aucune bibliothèque nécessaire au fonctionnement du site.
- Le calcul (parts, soldes, remboursements) vit dans un module séparé de l'affichage, sans accès au DOM, pour être testable seul. Il en va de même pour les règles du groupe (ajouter, renommer, retirer un participant, valider un nom ; ajouter, modifier, supprimer une dépense, valider ses champs), dans leur propre module.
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

- **En-tête** : titre « PayShare » et boutons Exporter et Réinitialiser (les boutons arrivent avec la fonctionnalité 5).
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

Chaque dépense a un identifiant interne, invisible, et désigne son payeur par l'identifiant de celui-ci (voir fonctionnalité 1). La création se fait dans la zone Nouvelle dépense ; la modification et la suppression se font dans la ligne de la dépense, dans la zone Dépenses, comme le renommage et le retrait d'un participant.

**Règles de saisie.** Elles s'appliquent à la création comme à la modification, et les critères ci-dessous y renvoient :
- **Libellé** : obligatoire. Il est normalisé comme un nom de participant (voir les règles de nom de la fonctionnalité 1). Vide après normalisation, il est refusé avec `libelle-vide`. Il compte au plus 30 caractères, mesurés sur la saisie telle quelle ; le champ empêche d'en saisir davantage et affiche `libelle-trop-long`. Deux dépenses peuvent porter le même libellé.
- **Montant** : saisi en texte libre. Il est accepté s'il s'écrit avec un ou plusieurs chiffres, suivis éventuellement d'une virgule ou d'un point et d'un ou deux chiffres (« 12 », « 12,5 », « 12.50 », « 0,01 »), et s'il est strictement positif. Tout autre texte est refusé avec `montant-invalide` : champ vide, « 0 », « 0,00 », « -3 », « 12,345 », « 12, », « 1 000 », « 12 € », « abc ». Un montant supérieur à 99 999,99 € est refusé avec `montant-trop-grand`.
- **Payeur** : liste déroulante à sélection unique ; son premier choix est « Choisir… » (avec le caractère « … »), suivi des participants dans l'ordre d'ajout, sous leur nom actuel. Laisser « Choisir… » est refusé avec `payeur-manquant`.
- **Date** : sélecteur de date du navigateur, sans limite (passé comme futur). Une date effacée est refusée avec `date-vide`. « Aujourd'hui » est la date locale du navigateur.
- **Contrôle** : seule la longueur du libellé est contrôlée pendant la frappe. Tout le reste l'est au clic sur le bouton qui enregistre : chaque erreur s'affiche sous son champ, toutes en même temps ; rien n'est enregistré et les champs gardent leur saisie. Le message d'un champ disparaît dès que l'utilisateur modifie ce champ (et que le libellé compte au plus 30 caractères).

**Règle d'affichage.** Dans la zone Dépenses, le libellé d'une dépense tient toujours sur une seule ligne, y compris dans le texte `confirmer-suppression`. S'il ne tient pas dans la largeur de la zone (avec ses guillemets, dans `confirmer-suppression`), il est tronqué et se termine par « … ». Seul l'affichage est tronqué : le libellé enregistré ne change pas.

#### Critères d'acceptation

*Formulaire*

- **Champs du formulaire**
  - *Étant donné* un groupe contenant seulement « Anne »
  - *Quand* la page s'affiche
  - *Alors* la zone Nouvelle dépense montre, dans cet ordre, les champs « Libellé », « Montant (€) », « Payeur » et « Date », puis le bouton « Ajouter la dépense »
  - *Et* les champs Libellé et Montant sont vides
- **Liste des payeurs**
  - *Étant donné* un groupe contenant « Anne », « Bruno » et « Chloé », ajoutés dans cet ordre
  - *Quand* la page s'affiche
  - *Alors* la liste déroulante Payeur propose « Choisir… », Anne, Bruno, Chloé, dans cet ordre
  - *Et* « Choisir… » est sélectionné
- **Date du jour**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* la page s'affiche
  - *Alors* le champ Date contient la date du jour

*Créer une dépense*

- **Liste vide**
  - *Étant donné* un groupe contenant « Anne », sans dépense
  - *Quand* la page s'affiche
  - *Alors* la zone Dépenses affiche le texte `aucune-depense`
- **Dépense valide**
  - *Étant donné* un groupe contenant seulement « Anne », sans dépense
  - *Quand* l'utilisateur saisit « Courses » et « 1234,5 », choisit Anne et la date du 14/12/2026, puis clique sur « Ajouter la dépense »
  - *Alors* la liste affiche une ligne montrant, dans cet ordre, « 14/12/2026 », « Courses », « 1 234,50 € », « Anne » et les boutons « Modifier » et « Supprimer »
  - *Et* le texte `aucune-depense` a disparu
  - *Et* le formulaire est revenu à son état initial : Libellé et Montant vides, « Choisir… » sélectionné, date du jour
- **Normalisation du libellé**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* l'utilisateur crée une dépense de libellé « ␣␣Courses␣␣du␣soir␣ » (␣ = espace)
  - *Alors* la ligne affiche « Courses du soir »
- **Montants acceptés**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* l'utilisateur crée des dépenses de montant « 12 », « 12.5 », « 0,01 » et « 99999,99 »
  - *Alors* les lignes affichent « 12,00 € », « 12,50 € », « 0,01 € » et « 99 999,99 € »
  - *Et* dans ces montants, l'espace entre les groupes de trois chiffres est une espace fine insécable (U+202F) et celle avant « € » une espace insécable (U+00A0)
- **Libellés identiques**
  - *Étant donné* un groupe contenant « Anne » et une dépense « Courses »
  - *Quand* l'utilisateur crée une autre dépense « Courses »
  - *Alors* la liste affiche deux lignes « Courses »
- **Un libellé plus large que la zone est tronqué par « … »**
  - Scénario : la largeur manque
    - *Étant donné* une largeur de 360 px ou de 768 px, un groupe contenant « Anne » et « Bruno », et une dépense de 20,00 € payée par Anne, de libellé « WWWWWWWWWWWWWW WWWWWWWWWWWWWWW » (30 caractères, en deux mots)
    - *Quand* la page s'affiche
    - *Alors* le libellé est sur une seule ligne, coupé, et se termine par « … »
    - *Et* la date, le montant et le payeur sont affichés en entier
    - *Et* rien ne dépasse de la zone Dépenses, et la page ne défile pas horizontalement
  - Scénario : la largeur manque, dans la confirmation de suppression
    - *Étant donné* les mêmes largeurs, le même groupe et la même dépense
    - *Quand* l'utilisateur clique sur « Supprimer » dans la ligne de la dépense
    - *Alors* dans le texte `confirmer-suppression`, le libellé est sur une seule ligne, coupé, et se termine par « … », et le reste du texte est affiché en entier
    - *Et* rien ne dépasse de la zone Dépenses, et la page ne défile pas horizontalement
  - Scénario : la largeur suffit
    - *Étant donné* une largeur de 360 px, le même groupe et une dépense de libellé « Courses du samedi au marché »
    - *Quand* la page s'affiche
    - *Alors* le libellé est affiché en entier, sur une seule ligne, sans « … »
- **Dates sans limite**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* l'utilisateur crée une dépense datée du 01/01/2000, puis une autre datée du 01/01/2030
  - *Alors* les deux dépenses apparaissent dans la liste
- **Touche Entrée sans effet**
  - *Étant donné* un formulaire entièrement et correctement rempli
  - *Quand* l'utilisateur appuie sur Entrée dans l'un des champs
  - *Alors* la liste ne change pas
  - *Et* les champs gardent leur saisie

*Saisie refusée*

Dans chaque critère, *Et* la liste ne change pas, *Et* les champs gardent leur saisie.

- **Libellé vide**
  - *Étant donné* un formulaire rempli correctement, sauf le libellé, vide ou ne contenant que des espaces
  - *Quand* l'utilisateur clique sur « Ajouter la dépense »
  - *Alors* le message `libelle-vide` s'affiche sous le champ Libellé
- **Montant invalide**
  - *Étant donné* un formulaire rempli correctement, sauf le montant : vide, « 0 », « 0,00 », « -3 », « 12,345 », « 12, », « 1 000 », « 12 € » ou « abc »
  - *Quand* l'utilisateur clique sur « Ajouter la dépense »
  - *Alors* le message `montant-invalide` s'affiche sous le champ Montant
- **Montant trop grand**
  - *Étant donné* un formulaire rempli correctement, avec le montant « 100000 »
  - *Quand* l'utilisateur clique sur « Ajouter la dépense »
  - *Alors* le message `montant-trop-grand` s'affiche sous le champ Montant
- **Payeur manquant**
  - *Étant donné* un formulaire rempli correctement, avec « Choisir… » sélectionné
  - *Quand* l'utilisateur clique sur « Ajouter la dépense »
  - *Alors* le message `payeur-manquant` s'affiche sous le champ Payeur
- **Date effacée**
  - *Étant donné* un formulaire rempli correctement, avec le champ Date effacé
  - *Quand* l'utilisateur clique sur « Ajouter la dépense »
  - *Alors* le message `date-vide` s'affiche sous le champ Date
- **Plusieurs erreurs**
  - *Étant donné* un formulaire avec un libellé vide, le montant « abc » et « Choisir… » sélectionné
  - *Quand* l'utilisateur clique sur « Ajouter la dépense »
  - *Alors* les messages `libelle-vide`, `montant-invalide` et `payeur-manquant` s'affichent, chacun sous son champ
- **31ᵉ caractère tapé**
  - *Étant donné* un champ Libellé contenant 30 caractères
  - *Quand* l'utilisateur tape un 31ᵉ caractère
  - *Alors* le champ contient toujours les 30 mêmes caractères
  - *Et* le message `libelle-trop-long` s'affiche sous le champ
- **Texte trop long collé**
  - *Étant donné* un champ Libellé vide
  - *Quand* l'utilisateur y colle un texte de 40 caractères
  - *Alors* le champ contient les 30 premiers caractères de ce texte
  - *Et* le message `libelle-trop-long` s'affiche sous le champ
- **Disparition d'un message**
  - *Étant donné* les messages `libelle-vide` et `montant-invalide` affichés
  - *Quand* l'utilisateur modifie le champ Montant
  - *Alors* le message `montant-invalide` disparaît
  - *Et* le message `libelle-vide` reste affiché

*Tri*

- **Date décroissante**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* l'utilisateur crée, dans cet ordre, des dépenses datées du 10/12/2026, du 14/12/2026 et du 12/12/2026
  - *Alors* la liste les affiche dans l'ordre 14/12/2026, 12/12/2026, 10/12/2026
- **Même date**
  - *Étant donné* un groupe contenant « Anne »
  - *Quand* l'utilisateur crée « Pain », puis « Fromage », tous deux datés du 14/12/2026
  - *Alors* « Fromage » est au-dessus de « Pain »

*Pagination*

- **Cinq dépenses ou moins**
  - *Étant donné* un groupe avec 5 dépenses
  - *Quand* la page s'affiche
  - *Alors* les 5 dépenses sont affichées
  - *Et* ni `afficher-plus` ni `afficher-moins` n'apparaît
- **Au-delà de cinq**
  - *Étant donné* un groupe avec 7 dépenses
  - *Quand* la page s'affiche
  - *Alors* les 5 premières dépenses de la liste triée sont affichées
  - *Et* le bouton `afficher-plus` apparaît
- **Afficher plus**
  - *Étant donné* un groupe avec 12 dépenses, dont 5 affichées
  - *Quand* l'utilisateur clique sur `afficher-plus`
  - *Alors* les 12 dépenses sont affichées
  - *Et* le bouton `afficher-plus` a disparu et le bouton `afficher-moins` apparaît
- **Afficher moins**
  - *Étant donné* un groupe avec 12 dépenses, toutes affichées
  - *Quand* l'utilisateur clique sur `afficher-moins`
  - *Alors* les 5 premières dépenses sont affichées
  - *Et* le bouton `afficher-plus` apparaît, et `afficher-moins` a disparu
- **Liste dépliée conservée après une création**
  - *Étant donné* un groupe avec 10 dépenses, toutes affichées après un clic sur `afficher-plus`
  - *Quand* l'utilisateur crée une 11ᵉ dépense
  - *Alors* les 11 dépenses sont affichées
  - *Et* le bouton `afficher-moins` est toujours là

*Modifier une dépense*

- **Ouverture**
  - *Étant donné* une dépense « Courses » du 14/12/2026, de 1 234,50 €, payée par Anne
  - *Quand* l'utilisateur clique sur « Modifier » dans sa ligne
  - *Alors* la date, le libellé, le montant et le payeur de la ligne sont remplacés par des champs préremplis : la date 14/12/2026, « Courses », « 1234,50 » (virgule, deux décimales, sans séparateur de milliers) et Anne sélectionnée
  - *Et* les boutons « Modifier » et « Supprimer » sont remplacés par « Valider » et « Annuler »
- **Modification valide**
  - *Étant donné* la ligne de « Courses » en modification
  - *Quand* l'utilisateur remplace le montant par « 15 » puis clique sur « Valider »
  - *Alors* la ligne affiche « 15,00 € »
  - *Et* la ligne est refermée
- **Nouvelle date**
  - *Étant donné* une dépense « Pain » du 10/12/2026 créée avant une dépense « Fromage » du 12/12/2026
  - *Quand* l'utilisateur modifie la date de « Pain » en 12/12/2026 et valide
  - *Alors* « Fromage » reste au-dessus de « Pain » (le rang de création départage)
- **Mêmes règles qu'à la création**
  - *Étant donné* une ligne en modification
  - *Quand* l'utilisateur y fait les saisies des critères de *Saisie refusée*, ainsi que celle de « Normalisation du libellé », puis clique sur « Valider »
  - *Alors* la ligne réagit comme le formulaire de création, les messages s'affichant sous les champs de la ligne
  - *Et* en cas de refus, la ligne reste ouverte avec sa saisie et la dépense n'est pas modifiée
- **Annulation**
  - *Étant donné* la ligne de « Courses » en modification, avec le libellé remplacé par « Taxi »
  - *Quand* l'utilisateur clique sur « Annuler » ou appuie sur Échap
  - *Alors* la ligne affiche de nouveau « Courses »
  - *Et* la ligne est refermée
- **Touche Entrée sans effet**
  - *Étant donné* la ligne de « Courses » en modification, avec le libellé remplacé par « Taxi »
  - *Quand* l'utilisateur appuie sur Entrée
  - *Alors* la dépense n'est pas modifiée
  - *Et* la ligne reste ouverte avec sa saisie
- **Une seule action ouverte sur la page** (règle du cadre)
  - *Étant donné* un groupe contenant « Anne », avec la ligne de la dépense « Pain » en modification et le libellé remplacé par « Baguette »
  - *Quand* l'utilisateur clique sur « Renommer » dans la ligne d'Anne
  - *Alors* la ligne de « Pain » est refermée et affiche toujours « Pain »
  - *Et* le renommage d'Anne est ouvert
- **Liste dépliée conservée après une modification**
  - *Étant donné* 12 dépenses, toutes affichées
  - *Quand* l'utilisateur modifie l'une d'elles et valide
  - *Alors* les 12 dépenses sont toujours affichées
  - *Et* le bouton `afficher-moins` est toujours là
- **Sur mobile**
  - *Étant donné* une largeur de 360 px et une ligne en modification
  - *Quand* la page s'affiche
  - *Alors* les champs de la ligne sont les uns sous les autres
  - *Et* la page ne défile pas horizontalement

*Supprimer une dépense*

- **Demande de confirmation**
  - *Étant donné* une dépense « Courses » du 14/12/2026
  - *Quand* l'utilisateur clique sur « Supprimer » dans sa ligne
  - *Alors* les boutons « Modifier » et « Supprimer » sont remplacés par le texte `confirmer-suppression` (avec « Courses » pour {libellé} et « 14/12/2026 » pour {date}) et les boutons « Supprimer » et « Annuler »
  - *Et* la date, le libellé, le montant et le payeur restent affichés
  - *Et* aucune fenêtre du navigateur ne s'ouvre
- **Suppression confirmée**
  - *Étant donné* les dépenses « Pain », « Fromage » et « Vin », avec la confirmation de suppression de « Fromage » affichée
  - *Quand* l'utilisateur clique sur « Supprimer » dans cette demande
  - *Alors* la liste affiche « Pain » et « Vin », dans le même ordre qu'avant
- **Suppression annulée**
  - *Étant donné* la confirmation de suppression de « Courses » affichée
  - *Quand* l'utilisateur clique sur « Annuler »
  - *Alors* « Courses » est toujours dans la liste
  - *Et* sa ligne montre de nouveau les boutons « Modifier » et « Supprimer »
- **Dernière dépense supprimée**
  - *Étant donné* une seule dépense
  - *Quand* l'utilisateur la supprime et confirme
  - *Alors* la zone Dépenses affiche le texte `aucune-depense`
- **Liste dépliée conservée après une suppression**
  - *Étant donné* 12 dépenses, toutes affichées
  - *Quand* l'utilisateur en supprime une
  - *Alors* les 11 dépenses restantes sont affichées
  - *Et* le bouton `afficher-moins` est toujours là
- **Retour à cinq dépenses**
  - *Étant donné* 6 dépenses, toutes affichées après un clic sur `afficher-plus`
  - *Quand* l'utilisateur en supprime une
  - *Alors* les 5 dépenses restantes sont affichées
  - *Et* ni `afficher-plus` ni `afficher-moins` n'apparaît

*Liens avec les participants*

- **Payeur sous son nom actuel**
  - *Étant donné* une dépense payée par Anne
  - *Quand* l'utilisateur renomme Anne en « Annie »
  - *Alors* la ligne de la dépense affiche « Annie »
  - *Et* la liste déroulante Payeur propose « Annie » à la place d'Anne
- **Renommage pendant une saisie**
  - *Étant donné* Bruno choisi comme payeur dans le formulaire de création, avec d'autres champs remplis
  - *Quand* l'utilisateur renomme Bruno en « Benoît »
  - *Alors* « Benoît » est sélectionné
  - *Et* les autres champs gardent leur saisie
- **Nouveau participant**
  - *Étant donné* « Anne » et « Bruno », avec Bruno choisi comme payeur dans le formulaire de création
  - *Quand* l'utilisateur ajoute « Chloé »
  - *Alors* la liste déroulante propose « Choisir… », Anne, Bruno, Chloé
  - *Et* Bruno est toujours sélectionné
- **Retrait d'un payeur refusé**
  - *Étant donné* « Anne » et « Bruno », Anne étant payeuse d'au moins une dépense
  - *Quand* l'utilisateur clique sur « Retirer » dans la ligne d'Anne
  - *Alors* le texte `retrait-payeur-refuse` (avec « Anne » pour {nom}) s'affiche dans la ligne d'Anne, sans demande de confirmation
  - *Et* Anne est toujours dans la liste
  - *Et* le message disparaît au clic suivant sur n'importe quel bouton de la page
- **Retrait d'un participant qui n'a rien payé**
  - *Étant donné* « Anne » et « Bruno », Anne étant payeuse d'une dépense et Bruno d'aucune
  - *Quand* l'utilisateur clique sur « Retirer » dans la ligne de Bruno
  - *Alors* la demande de confirmation de la fonctionnalité 1 s'affiche
- **Retrait possible après suppression de ses dépenses**
  - *Étant donné* Anne, payeuse d'une seule dépense
  - *Quand* l'utilisateur supprime cette dépense, puis clique sur « Retirer » dans la ligne d'Anne
  - *Alors* la demande de confirmation de la fonctionnalité 1 s'affiche
- **Payeur choisi puis retiré avant l'enregistrement**
  - *Étant donné* « Anne » et « Bruno », sans dépense payée par Bruno, et un formulaire de création rempli avec Bruno choisi comme payeur, sans avoir cliqué sur « Ajouter la dépense »
  - *Quand* l'utilisateur retire Bruno du groupe
  - *Alors* Bruno n'est plus proposé dans la liste déroulante et « Choisir… » est sélectionné
  - *Et* le libellé, le montant et la date gardent leur saisie
- **Dernier participant retiré pendant une saisie**
  - *Étant donné* un groupe contenant seulement « Anne », sans dépense, et un formulaire de création contenant « Courses » et « 12 »
  - *Quand* l'utilisateur retire Anne, puis ajoute « Bruno »
  - *Alors* entre les deux, la zone Nouvelle dépense affiche `formulaire-sans-participant` à la place du formulaire
  - *Et* le formulaire réapparaît à son état initial : Libellé et Montant vides, « Choisir… » sélectionné, date du jour

### 3. Afficher les soldes

Montrer, pour chaque participant, son solde, ce qu'il a payé et sa part des dépenses du groupe.

Les montants s'ajoutent aux lignes de la zone Participants ; ils ne se saisissent pas, ils se calculent à partir des participants et des dépenses.

**Règles de calcul.** Les critères ci-dessous y renvoient :
- **Payé** : somme des dépenses dont le participant est le payeur.
- **Part** : total de toutes les dépenses du groupe, divisé à parts égales entre tous les participants. L'arrondi se fait une seule fois, sur ce total, et non dépense par dépense. Les centimes restants sont attribués un par un aux premiers participants dans l'ordre d'ajout.
- **Solde** : payé − part. Positif, le groupe doit de l'argent au participant ; négatif, le participant en doit au groupe.
- **Exactitude** : la somme des parts est égale au total des dépenses, et la somme des soldes à 0,00 €, au centime près.
- **Date** : elle n'a aucun effet sur le calcul ; une dépense datée dans le futur compte dès sa création.

**Règles d'affichage.**
- Les montants suivent le format du critère « Montants acceptés » de la fonctionnalité 2 (« 1 234,50 € »).
- Le solde porte un signe collé au premier chiffre : « + » s'il est positif, « − » (signe moins, U+2212) s'il est négatif, aucun s'il est nul. Aucun mot (« à recevoir », « à payer ») ne l'accompagne. Payé et Part n'ont jamais de signe.
- Le solde est sur la même ligne que le nom, le reste en dessous. Quand la largeur ne suffit pas pour les deux, le nom est tronqué et se termine par « … » ; le solde, lui, est toujours affiché en entier. Seul l'affichage est tronqué : le nom enregistré ne change pas.

#### Critères d'acceptation

*Affichage*

Ces critères ne vérifient pas la valeur des montants, qui relève de *Calcul*. Un montant « non vide » contient au moins un chiffre et le caractère « € ».

- **Chaque ligne affiche le nom, le solde, le total payé et la part du participant**
  - Scénario : avec une dépense
    - *Étant donné* un groupe contenant « Anne » et « Bruno », et une dépense payée par Anne
    - *Quand* la page s'affiche
    - *Alors* chacune des deux lignes montre, dans cet ordre, le nom, « Solde : », « Payé : », « Part : » et les boutons « Renommer » et « Retirer »
    - *Et* chacun des trois intitulés est suivi d'un montant non vide
  - Scénario : sans dépense
    - *Étant donné* un groupe contenant « Anne » et « Bruno », sans dépense
    - *Quand* la page s'affiche
    - *Alors* chacune des deux lignes montre « Solde : », « Payé : » et « Part : », chacun suivi d'un montant non vide
- **Le solde est à côté du nom, le reste en dessous**
  - *Étant donné* une largeur de 360 px, de 768 px ou de 1280 px, un groupe contenant « Anne » et « Bruno », et une dépense payée par Anne
  - *Quand* la page s'affiche
  - *Alors* dans la ligne d'Anne, le solde est à droite du nom, à la même hauteur
  - *Et* le total payé, la part et les boutons sont sous le nom
- **Un nom trop long pour tenir à côté du solde est tronqué par « … »**
  - Scénario : la largeur manque
    - *Étant donné* une largeur de 360 px, un groupe contenant « WWWWWWWWWWWWWWWWWWWW » (20 caractères) et « Bruno », et une dépense de 99 999,99 € payée par Bruno
    - *Quand* la page s'affiche
    - *Alors* le nom de 20 caractères est coupé et se termine par « … »
    - *Et* le solde de cette ligne est affiché en entier, à droite du nom, à la même hauteur
  - Scénario : la largeur suffit
    - *Étant donné* une largeur de 1280 px, le même groupe et la même dépense
    - *Quand* la page s'affiche
    - *Alors* le nom de 20 caractères est affiché en entier, sans « … »
    - *Et* le solde de cette ligne est affiché en entier, à droite du nom, à la même hauteur

*Format des montants*

Ces critères partent d'un montant donné, sans passer par le calcul.

- **Le solde porte un signe, sauf quand il est nul**
  - *Étant donné* des soldes de 10,25 €, de −10,25 € et de 0,00 €
  - *Quand* ils sont mis en forme
  - *Alors* ils s'écrivent « +10,25 € », « −10,25 € » et « 0,00 € »
- **Les montants sont écrits au même format que ceux des dépenses**
  - *Étant donné* des montants de 0 €, 10 €, 0,05 € et 1234,5 €
  - *Quand* ils sont mis en forme
  - *Alors* ils s'écrivent « 0,00 € », « 10,00 € », « 0,05 € » et « 1 234,50 € »
  - *Et* l'espace entre les groupes de trois chiffres est une espace fine insécable (U+202F) et celle avant « € » une espace insécable (U+00A0)

*Calcul*

Ces critères portent sur les valeurs calculées, sans passer par la page.

- **La part est la même pour tous, quel que soit le payeur**
  - *Étant donné* un groupe contenant « Anne », « Bruno » et « Chloé », avec une dépense de 30,00 € payée par Anne et une autre de 15,00 € payée par Bruno
  - *Quand* les montants sont calculés
  - *Alors* la part de chacun est de 15,00 €
  - *Et* les soldes sont : Anne +15,00 €, Bruno 0,00 €, Chloé −15,00 €
- **Les centimes restants vont un par un aux premiers participants dans l'ordre d'ajout**
  - Scénario : un centime restant
    - *Étant donné* un groupe contenant « Anne », « Bruno » et « Chloé », ajoutés dans cet ordre, et une dépense de 10,00 € payée par Anne
    - *Quand* les montants sont calculés
    - *Alors* les parts sont : Anne 3,34 €, Bruno 3,33 €, Chloé 3,33 €
    - *Et* les soldes sont : Anne +6,66 €, Bruno −3,33 €, Chloé −3,33 €
  - Scénario : deux centimes restants
    - *Étant donné* le même groupe et une dépense de 0,05 € payée par Anne
    - *Quand* les montants sont calculés
    - *Alors* les parts sont : Anne 0,02 €, Bruno 0,02 €, Chloé 0,01 €
  - Scénario : moins de centimes que de participants
    - *Étant donné* le même groupe et une dépense de 0,01 € payée par Anne
    - *Quand* les montants sont calculés
    - *Alors* les parts sont : Anne 0,01 €, Bruno 0,00 €, Chloé 0,00 €
    - *Et* les trois soldes sont 0,00 €
  - Scénario : l'ordre d'ajout, ni l'ordre alphabétique ni le payeur
    - *Étant donné* un groupe contenant « Chloé », « Anne » et « Bruno », ajoutés dans cet ordre, et une dépense de 10,00 € payée par Anne
    - *Quand* les montants sont calculés
    - *Alors* les parts sont : Chloé 3,34 €, Anne 3,33 €, Bruno 3,33 €
- **L'arrondi porte sur le total du groupe, pas sur chaque dépense**
  - *Étant donné* un groupe contenant « Anne », « Bruno » et « Chloé », et trois dépenses de 10,00 € payées par Anne
  - *Quand* les montants sont calculés
  - *Alors* la part de chacun est de 10,00 € (et non 10,02 €, 9,99 € et 9,99 €)
- **Les parts totalisent exactement les dépenses, et les soldes 0,00 €**
  - *Étant donné* un groupe contenant « Anne », « Bruno », « Chloé », « David » et « Emma », ajoutés dans cet ordre, avec des dépenses de 10,01 € payée par Anne, 33,33 € payée par Bruno et 0,02 € payée par Chloé
  - *Quand* les montants sont calculés
  - *Alors* les parts sont : Anne 8,68 €, et 8,67 € pour chacun des quatre autres, soit 43,36 € au total
  - *Et* les soldes sont : Anne +1,33 €, Bruno +24,66 €, Chloé −8,65 €, David −8,67 €, Emma −8,67 €, soit 0,00 € au total
- **Une dépense datée dans le futur compte comme les autres**
  - *Étant donné* un groupe contenant « Anne » et « Bruno », et une dépense de 20,00 € payée par Anne, datée du 01/01/2030
  - *Quand* les montants sont calculés à la date du 15/12/2026
  - *Alors* le solde d'Anne est +10,00 € et celui de Bruno −10,00 €

*Mise à jour*

Dans chaque critère, la page n'est pas rechargée.

- **Les montants changent dès qu'une dépense est créée, modifiée ou supprimée**
  - Scénario : création
    - *Étant donné* un groupe contenant « Anne » et « Bruno », sans dépense
    - *Quand* l'utilisateur crée une dépense de 20,00 € payée par Anne
    - *Alors* la ligne d'Anne montre « Solde : +10,00 € », « Payé : 20,00 € » et « Part : 10,00 € »
    - *Et* la ligne de Bruno montre « Solde : −10,00 € », « Payé : 0,00 € » et « Part : 10,00 € »
  - Scénario : montant modifié
    - *Étant donné* le même groupe et une dépense de 20,00 € payée par Anne
    - *Quand* l'utilisateur remplace son montant par « 30 » et valide
    - *Alors* le solde d'Anne est « +15,00 € » et celui de Bruno « −15,00 € »
  - Scénario : payeur modifié
    - *Étant donné* le même groupe et une dépense de 20,00 € payée par Anne
    - *Quand* l'utilisateur remplace son payeur par Bruno et valide
    - *Alors* la ligne d'Anne montre « Solde : −10,00 € » et « Payé : 0,00 € »
    - *Et* la ligne de Bruno montre « Solde : +10,00 € » et « Payé : 20,00 € »
  - Scénario : suppression
    - *Étant donné* le même groupe et, pour seule dépense, 20,00 € payés par Anne
    - *Quand* l'utilisateur la supprime et confirme
    - *Alors* les deux lignes montrent « Solde : 0,00 € », « Payé : 0,00 € » et « Part : 0,00 € »
- **Les montants changent dès qu'un participant est ajouté ou retiré**
  - Scénario : ajout
    - *Étant donné* un groupe contenant « Anne » et « Bruno », et une dépense de 30,00 € payée par Anne
    - *Quand* l'utilisateur ajoute « Chloé »
    - *Alors* les trois lignes montrent « Part : 10,00 € »
    - *Et* les soldes sont : Anne « +20,00 € », Bruno « −10,00 € », Chloé « −10,00 € »
  - Scénario : retrait du premier participant, avec un centime restant
    - *Étant donné* un groupe contenant « Anne », « Bruno », « Chloé » et « David », ajoutés dans cet ordre, et une dépense de 10,00 € payée par Bruno (parts de 2,50 € chacun)
    - *Quand* l'utilisateur retire Anne et confirme
    - *Alors* les parts sont : Bruno 3,34 €, Chloé 3,33 €, David 3,33 €
    - *Et* les soldes sont : Bruno « +6,66 € », Chloé « −3,33 € », David « −3,33 € »
- **Renommer un participant ne change aucun montant**
  - *Étant donné* un groupe contenant « Anne », « Bruno » et « Chloé », ajoutés dans cet ordre, et une dépense de 10,00 € payée par Anne
  - *Quand* l'utilisateur renomme Anne en « Zoé »
  - *Alors* la ligne de Zoé montre « Solde : +6,66 € », « Payé : 10,00 € » et « Part : 3,34 € »
  - *Et* les lignes de Bruno et de Chloé montrent toujours « Solde : −3,33 € »
- **Une saisie non enregistrée ne change aucun montant**
  - Scénario : création refusée
    - *Étant donné* un groupe contenant « Anne » et « Bruno », une dépense de 20,00 € payée par Anne, et un formulaire de création rempli correctement, sauf le montant « abc »
    - *Quand* l'utilisateur clique sur « Ajouter la dépense »
    - *Alors* le solde d'Anne reste « +10,00 € » et celui de Bruno « −10,00 € »
  - Scénario : modification en cours, puis annulée
    - *Étant donné* le même groupe et la même dépense, dont la ligne est en modification
    - *Quand* l'utilisateur remplace le montant par « 50 », puis clique sur « Annuler »
    - *Alors* avant comme après le clic, le solde d'Anne reste « +10,00 € » et celui de Bruno « −10,00 € »

*Action ouverte sur la ligne*

Comme pour *Affichage*, seule la présence des montants est vérifiée, pas leur valeur.

- **Les montants d'un participant restent affichés pendant une action sur sa ligne**
  - Scénario : renommage
    - *Étant donné* un groupe contenant « Anne » et « Bruno », et une dépense payée par Anne
    - *Quand* l'utilisateur clique sur « Renommer » dans la ligne de Bruno
    - *Alors* la ligne de Bruno montre le champ de renommage
    - *Et* elle montre toujours « Solde : », « Payé : » et « Part : », chacun suivi d'un montant non vide
  - Scénario : demande de confirmation du retrait
    - *Étant donné* le même groupe et la même dépense
    - *Quand* l'utilisateur clique sur « Retirer » dans la ligne de Bruno
    - *Alors* la ligne de Bruno montre le texte `confirmer-retrait`
    - *Et* elle montre toujours « Solde : », « Payé : » et « Part : », chacun suivi d'un montant non vide
  - Scénario : retrait refusé
    - *Étant donné* le même groupe et la même dépense
    - *Quand* l'utilisateur clique sur « Retirer » dans la ligne d'Anne
    - *Alors* la ligne d'Anne montre le texte `retrait-payeur-refuse`
    - *Et* elle montre toujours « Solde : », « Payé : » et « Part : », chacun suivi d'un montant non vide

*Cas limites*

Comme pour *Calcul*, ces critères portent sur les valeurs calculées.

- **Sans dépense, les trois montants valent 0,00 €**
  - *Étant donné* un groupe contenant « Anne » et « Bruno », sans dépense
  - *Quand* les montants sont calculés
  - *Alors* le solde, le total payé et la part de chacun sont de 0,00 €
- **Un participant seul a un solde nul**
  - *Étant donné* un groupe contenant seulement « Anne », et une dépense de 12,50 € payée par Anne
  - *Quand* les montants sont calculés
  - *Alors* Anne a payé 12,50 €, sa part est de 12,50 € et son solde de 0,00 €
- **Les totaux n'ont pas de plafond**
  - *Étant donné* un groupe contenant « Anne » et « Bruno », et deux dépenses de 99 999,99 € payées par Anne
  - *Quand* les montants sont calculés
  - *Alors* Anne a payé 199 999,98 €, sa part est de 99 999,99 € et son solde de +99 999,99 €
  - *Et* le solde de Bruno est de −99 999,99 €

### 4. Suggérer les remboursements

Calculer la liste de virements « qui doit combien à qui » qui solde le groupe avec le moins de virements possible.

La liste s'affiche dans la zone Remboursements ; elle ne se saisit pas, elle se calcule à partir des soldes de la fonctionnalité 3.

**Règles de calcul.** Les critères ci-dessous y renvoient :
- **Point de départ** : les soldes en centimes de la fonctionnalité 3, déjà arrondis ; aucun nouvel arrondi n'est fait.
- **Sens** : un participant au solde négatif ne fait que payer, un participant au solde positif ne fait que recevoir, un participant au solde nul n'apparaît dans aucun virement.
- **Exactitude** : appliquer tous les virements ramène chaque solde à 0,00 € exactement. Un virement est toujours supérieur à 0,00 €, sans autre seuil : un virement de 0,01 € est proposé.
- **Minimum** : le nombre de virements est le plus petit possible.
- **Départage** : quand plusieurs listes ont ce nombre minimal, les participants sont pris dans l'ordre d'ajout. La liste retenue est celle où le premier participant qui doit de l'argent verse le plus possible au premier qui doit en recevoir ; s'il reste plusieurs listes, celle où il verse le plus possible au deuxième, et ainsi de suite, puis de même pour chacun des autres participants qui doivent de l'argent.

**Règles d'affichage.**
- Chaque virement occupe une ligne, avec le texte `virement`. Les participants y portent leur nom actuel ; le montant suit le format du critère « Montants acceptés » de la fonctionnalité 2, sans signe.
- Les virements sont triés du plus gros montant au plus petit. À montant égal, ils suivent l'ordre d'ajout de celui qui doit, puis de celui qui reçoit.
- Les noms et le montant sont toujours affichés en entier : un texte trop long pour la largeur passe à la ligne.
- Sans virement à proposer, la zone affiche le texte `aucun-remboursement`.

#### Critères d'acceptation

*Affichage*

- **Chaque virement indique qui doit combien à qui**
  - Scénario : un virement
    - *Étant donné* un groupe contenant « Anne » et « Bruno », et une dépense de 20,00 € payée par Anne
    - *Quand* la page s'affiche
    - *Alors* la zone Remboursements affiche une seule ligne : « Bruno doit 10,00 € à Anne »
  - Scénario : un montant de plus de trois chiffres avant la virgule
    - *Étant donné* le même groupe et une dépense de 2 469,00 € payée par Anne
    - *Quand* la page s'affiche
    - *Alors* la zone Remboursements affiche « Bruno doit 1 234,50 € à Anne »
    - *Et* l'espace entre les groupes de trois chiffres est une espace fine insécable (U+202F) et celle avant « € » une espace insécable (U+00A0)
- **Les virements s'affichent du plus gros montant au plus petit**
  - Scénario : montants différents
    - *Étant donné* un groupe contenant « Anne », « Bruno » et « Chloé », ajoutés dans cet ordre, avec une dépense de 25,00 € payée par Anne et une autre de 5,00 € payée par Bruno
    - *Quand* la page s'affiche
    - *Alors* la zone Remboursements affiche « Chloé doit 10,00 € à Anne », puis « Bruno doit 5,00 € à Anne »
  - Scénario : montants égaux, payés par deux participants
    - *Étant donné* le même groupe et une dépense de 30,00 € payée par Anne
    - *Quand* la page s'affiche
    - *Alors* la zone Remboursements affiche « Bruno doit 10,00 € à Anne », puis « Chloé doit 10,00 € à Anne »
  - Scénario : montants égaux, reçus par deux participants
    - *Étant donné* le même groupe, avec une dépense de 15,00 € payée par Anne et une autre de 15,00 € payée par Bruno
    - *Quand* la page s'affiche
    - *Alors* la zone Remboursements affiche « Chloé doit 5,00 € à Anne », puis « Chloé doit 5,00 € à Bruno »
- **Un virement trop long passe à la ligne, sans rien tronquer**
  - *Étant donné* une largeur de 360 px, un groupe contenant « WWWWWWWWWWWWWWWWWWWW » et « MMMMMMMMMMMMMMMMMMMM » (20 caractères chacun), et une dépense de 99 999,99 € payée par le premier
  - *Quand* la page s'affiche
  - *Alors* le virement « MMMMMMMMMMMMMMMMMMMM doit 49 999,99 € à WWWWWWWWWWWWWWWWWWWW » est affiché en entier, sur plusieurs lignes, sans « … »
  - *Et* la page ne défile pas horizontalement
- **Un message remplace la liste quand personne ne doit rien**
  - Scénario : sans participant
    - *Étant donné* un groupe sans participant
    - *Quand* la page s'affiche
    - *Alors* la zone Remboursements affiche seulement le texte `aucun-remboursement`
  - Scénario : sans dépense
    - *Étant donné* un groupe contenant « Anne » et « Bruno », sans dépense
    - *Quand* la page s'affiche
    - *Alors* la zone Remboursements affiche seulement le texte `aucun-remboursement`
  - Scénario : des dépenses déjà équilibrées
    - *Étant donné* le même groupe, avec une dépense de 10,00 € payée par Anne et une autre de 10,00 € payée par Bruno
    - *Quand* la page s'affiche
    - *Alors* la zone Remboursements affiche seulement le texte `aucun-remboursement`

*Calcul*

Ces critères portent sur les valeurs calculées, sans passer par la page. Les participants y sont cités dans leur ordre d'ajout. Les « 8 801 groupes de référence » sont tous les groupes de 5 soldes entiers compris entre −5 et +5 centimes dont la somme est nulle.

- **Appliquer tous les virements ramène chaque solde à 0,00 €**
  - Scénario : des soldes issus de parts arrondies
    - *Étant donné* le groupe du critère « Les parts totalisent exactement les dépenses, et les soldes 0,00 € » de la fonctionnalité 3, dont les soldes sont : Anne +1,33 €, Bruno +24,66 €, Chloé −8,65 €, David −8,67 €, Emma −8,67 €
    - *Quand* les virements sont calculés
    - *Alors* il y en a 4 : Chloé → Anne 1,33 €, Chloé → Bruno 7,32 €, David → Bruno 8,67 €, Emma → Bruno 8,67 €
    - *Et* une fois ces virements appliqués, les cinq soldes sont de 0,00 €
  - Scénario : les groupes de référence
    - *Étant donné* chacun des 8 801 groupes de référence
    - *Quand* les virements sont calculés puis appliqués
    - *Alors* les cinq soldes sont de 0 centime
- **Le nombre de virements est le plus petit possible**
  - Scénario : deux paires de soldes opposés
    - *Étant donné* les soldes Anne +10,00 €, Bruno −10,00 €, Chloé +5,00 €, David −5,00 €
    - *Quand* les virements sont calculés
    - *Alors* il y en a 2 : Bruno → Anne 10,00 €, David → Chloé 5,00 €
  - Scénario : faire payer le plus gros débiteur au plus gros créancier ne suffit pas
    - *Étant donné* les soldes Anne +5,00 €, Bruno +4,00 €, Chloé −4,00 €, David −3,00 €, Emma −2,00 €
    - *Quand* les virements sont calculés
    - *Alors* il y en a 3 (et non 4) : Chloé → Bruno 4,00 €, David → Anne 3,00 €, Emma → Anne 2,00 €
  - Scénario : comparaison avec une recherche exhaustive
    - *Étant donné* chacun des 8 801 groupes de référence
    - *Quand* les virements sont calculés
    - *Alors* leur nombre est égal au minimum trouvé par une recherche exhaustive
- **Un participant ne fait que payer ou que recevoir**
  - Scénario : un solde nul
    - *Étant donné* les soldes Anne +10,00 €, Bruno 0,00 €, Chloé −10,00 €
    - *Quand* les virements sont calculés
    - *Alors* il y en a un seul : Chloé → Anne 10,00 €
  - Scénario : les groupes de référence
    - *Étant donné* chacun des 8 801 groupes de référence
    - *Quand* les virements sont calculés
    - *Alors* chaque virement part d'un participant au solde négatif vers un participant au solde positif, pour un montant supérieur à 0
- **Entre plusieurs listes minimales, l'ordre d'ajout décide**
  - Scénario : des soldes égaux
    - *Étant donné* les soldes Anne +10,00 €, Bruno +10,00 €, Chloé −10,00 €, David −10,00 €
    - *Quand* les virements sont calculés
    - *Alors* il y en a 2 : Chloé → Anne 10,00 €, David → Bruno 10,00 €
  - Scénario : les mêmes soldes, dans un autre ordre d'ajout
    - *Étant donné* les soldes Bruno +10,00 €, Anne +10,00 €, Chloé −10,00 €, David −10,00 €
    - *Quand* les virements sont calculés
    - *Alors* il y en a 2 : Chloé → Bruno 10,00 €, David → Anne 10,00 €
  - Scénario : un virement partagé
    - *Étant donné* les soldes Anne +10,00 €, Bruno +5,00 €, Chloé −8,00 €, David −7,00 €
    - *Quand* les virements sont calculés
    - *Alors* il y en a 3 : Chloé → Anne 8,00 €, David → Anne 2,00 €, David → Bruno 5,00 €
  - Scénario : l'ordre d'ajout passe avant les soldes opposés
    - *Étant donné* les soldes Anne +0,02 €, Bruno +0,01 €, Chloé −0,01 €, David −0,01 €, Emma −0,01 €
    - *Quand* les virements sont calculés
    - *Alors* il y en a 3 : Chloé → Anne 0,01 €, David → Anne 0,01 €, Emma → Bruno 0,01 €

*Mise à jour*

Dans chaque critère, la page n'est pas rechargée.

- **Les virements changent dès qu'une dépense est créée, modifiée ou supprimée**
  - Scénario : création
    - *Étant donné* un groupe contenant « Anne » et « Bruno », sans dépense
    - *Quand* l'utilisateur crée une dépense de 20,00 € payée par Anne
    - *Alors* la zone Remboursements affiche « Bruno doit 10,00 € à Anne »
    - *Et* le texte `aucun-remboursement` a disparu
  - Scénario : montant modifié
    - *Étant donné* le même groupe et une dépense de 20,00 € payée par Anne
    - *Quand* l'utilisateur remplace son montant par « 30 » et valide
    - *Alors* la zone Remboursements affiche seulement « Bruno doit 15,00 € à Anne »
  - Scénario : payeur modifié
    - *Étant donné* le même groupe et une dépense de 20,00 € payée par Anne
    - *Quand* l'utilisateur remplace son payeur par Bruno et valide
    - *Alors* la zone Remboursements affiche seulement « Anne doit 10,00 € à Bruno »
  - Scénario : suppression de la dernière dépense
    - *Étant donné* le même groupe et, pour seule dépense, 20,00 € payés par Anne
    - *Quand* l'utilisateur la supprime et confirme
    - *Alors* la zone Remboursements affiche seulement le texte `aucun-remboursement`
- **Les virements changent dès qu'un participant est ajouté ou retiré**
  - Scénario : ajout
    - *Étant donné* un groupe contenant « Anne » et « Bruno », et une dépense de 30,00 € payée par Anne
    - *Quand* l'utilisateur ajoute « Chloé »
    - *Alors* la zone Remboursements affiche « Bruno doit 10,00 € à Anne », puis « Chloé doit 10,00 € à Anne »
  - Scénario : retrait
    - *Étant donné* un groupe contenant « Anne », « Bruno » et « Chloé », et une dépense de 30,00 € payée par Anne
    - *Quand* l'utilisateur retire Chloé et confirme
    - *Alors* la zone Remboursements affiche seulement « Bruno doit 15,00 € à Anne »
- **Renommer un participant change son nom dans les virements, sans changer ni les montants ni l'ordre**
  - *Étant donné* un groupe contenant « Anne », « Bruno » et « Chloé », ajoutés dans cet ordre, et une dépense de 30,00 € payée par Anne
  - *Quand* l'utilisateur renomme Bruno en « Zoé »
  - *Alors* la zone Remboursements affiche « Zoé doit 10,00 € à Anne », puis « Chloé doit 10,00 € à Anne »
- **Les virements restent affichés et inchangés tant que rien n'est enregistré**

  Dans chaque scénario, le groupe contient « Anne » et « Bruno », avec pour seule dépense 20,00 € payés par Anne.
  - Scénario : création refusée
    - *Étant donné* un formulaire de création rempli correctement, sauf le montant « abc »
    - *Quand* l'utilisateur clique sur « Ajouter la dépense »
    - *Alors* la zone Remboursements affiche toujours « Bruno doit 10,00 € à Anne »
  - Scénario : modification en cours, puis annulée
    - *Étant donné* la ligne de la dépense en modification
    - *Quand* l'utilisateur remplace le montant par « 50 », puis clique sur « Annuler »
    - *Alors* avant comme après le clic, la zone Remboursements affiche « Bruno doit 10,00 € à Anne »
  - Scénario : renommage en cours
    - *Étant donné* le renommage de Bruno ouvert
    - *Quand* l'utilisateur remplace le texte par « Benoît », sans cliquer sur « Valider »
    - *Alors* la zone Remboursements affiche toujours « Bruno doit 10,00 € à Anne »
  - Scénario : confirmation de retrait affichée
    - *Étant donné* aucune action ouverte
    - *Quand* l'utilisateur clique sur « Retirer » dans la ligne de Bruno, sans confirmer
    - *Alors* la zone Remboursements affiche toujours « Bruno doit 10,00 € à Anne »
  - Scénario : confirmation de suppression affichée
    - *Étant donné* aucune action ouverte
    - *Quand* l'utilisateur clique sur « Supprimer » dans la ligne de la dépense, sans confirmer
    - *Alors* la zone Remboursements affiche toujours « Bruno doit 10,00 € à Anne »

*Cas limites*

Comme pour *Calcul*, ces critères portent sur les valeurs calculées.

- **Un participant seul n'a aucun virement à faire**
  - *Étant donné* un groupe contenant seulement « Anne », et une dépense de 12,50 € payée par Anne
  - *Quand* les virements sont calculés
  - *Alors* il n'y en a aucun
- **Un virement d'un centime est proposé**
  - *Étant donné* un groupe contenant « Anne » et « Bruno », et une dépense de 0,02 € payée par Anne
  - *Quand* les virements sont calculés
  - *Alors* il y en a un seul : Bruno → Anne 0,01 €
- **Le montant d'un virement n'a pas de plafond**
  - *Étant donné* un groupe contenant « Anne » et « Bruno », et trois dépenses de 99 999,99 € payées par Anne
  - *Quand* les virements sont calculés
  - *Alors* il y en a un seul : Bruno → Anne 149 999,98 €

#### Pour les fonctionnalités suivantes

- **Fonctionnalité 5** :
  - les dépenses sont conservées après rechargement et font partie de l'export (libellé, montant, identifiant du payeur, date, rang de création) ;
  - l'ordre d'ajout des participants est conservé après rechargement et figure dans l'export : il décide qui reçoit les centimes restants et départage les listes de virements.

### 5. Sauvegarder et exporter

Conserver le groupe entre deux visites et pouvoir en télécharger une copie.

Critères d'acceptation provisoires :
- Toute modification est enregistrée automatiquement dans le navigateur ; après rechargement de la page, participants et dépenses sont identiques.
- Le bouton « Exporter » télécharge un fichier JSON contenant les participants et les dépenses, nommé `payshare-AAAA-MM-JJ.json`.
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
- Import d'un fichier : l'export sert de copie, il ne se recharge pas dans PayShare.

## Definition of Done

Le projet est fini quand :

1. Le site est publié sur GitHub Pages et fonctionne sans serveur ni compte, dans une version récente de Chrome, sur mobile et sur ordinateur. Firefox et Safari ne sont pas vérifiés.
2. Chaque critère d'acceptation validé est couvert par au moins un test qui passe avec `npm test`, sur trois niveaux :
   - **calcul et règles du groupe** (`node:test`) : parts, arrondis, soldes et remboursements, dont la comparaison avec une recherche exhaustive ; règles d'ajout, de renommage et de retrait des participants ; règles de création, de modification et de suppression des dépenses, et de validation de leurs champs ;
   - **interface** (Playwright) : chaque effet visible attendu est vérifié dans la page (ex. une dépense créée est bien présente dans la liste, un message d'erreur s'affiche pour un montant invalide, un clic sur « Afficher plus » affiche toutes les dépenses) ;
   - **parcours** (Playwright) : au moins un scénario de bout en bout, en largeur ordinateur et en largeur mobile — créer le groupe, saisir des dépenses, lire soldes et remboursements, recharger, puis exporter.
3. Le README explique ce que fait PayShare, donne le lien du site et la commande pour lancer les tests.

## Annexe — Textes de l'interface

Les tests d'interface vérifient ces textes mot pour mot, écrits en toutes lettres (sans les lire depuis le code). `{nom}` est remplacé par le nom du participant, `{libellé}` et `{date}` par le libellé et la date (JJ/MM/AAAA) de la dépense, `{débiteur}` et `{créancier}` par les noms de celui qui doit et de celui qui reçoit, `{montant}` par un montant au format « 1 234,50 € », précédé de son signe dans `solde`. Dans les textes F2, F3 et F4, l'espace entre les groupes de trois chiffres est une espace fine insécable (U+202F) ; celle avant « € », « ? » et « : », et celles à l'intérieur des guillemets « », sont des espaces insécables (U+00A0).

| Identifiant | Texte | Utilisé par |
|---|---|---|
| `aucun-participant` | Aucun participant pour l'instant. | F1 |
| `nom-vide` | Saisis un nom. | F1 |
| `nom-doublon` | Ce nom est déjà dans le groupe. | F1 |
| `nom-trop-long` | 20 caractères maximum. | F1 |
| `participants-max` | Le groupe compte déjà 5 participants, le maximum. | F1 |
| `confirmer-retrait` | Retirer {nom} du groupe ? Ses parts seront réparties entre les autres participants. | F1 |
| `formulaire-sans-participant` | Ajoute au moins un participant pour saisir une dépense. | F1 |
| `aucune-depense` | Aucune dépense pour l'instant. | F2 |
| `libelle-vide` | Saisis un libellé. | F2 |
| `libelle-trop-long` | 30 caractères maximum. | F2 |
| `montant-invalide` | Saisis un montant positif, avec au plus 2 décimales. | F2 |
| `montant-trop-grand` | 99 999,99 € maximum. | F2 |
| `payeur-manquant` | Choisis le payeur. | F2 |
| `date-vide` | Choisis une date. | F2 |
| `retrait-payeur-refuse` | {nom} a payé au moins une dépense : modifie ou supprime ces dépenses avant de retirer {nom}. | F2 |
| `confirmer-suppression` | Supprimer la dépense « {libellé} » du {date} ? | F2 |
| `afficher-plus` | Afficher plus | F2 |
| `afficher-moins` | Afficher moins | F2 |
| `solde` | Solde : {montant} | F3 |
| `total-paye` | Payé : {montant} | F3 |
| `part` | Part : {montant} | F3 |
| `virement` | {débiteur} doit {montant} à {créancier} | F4 |
| `aucun-remboursement` | Aucun remboursement nécessaire. | F4 |
