# RTE — Constellation des controverses territoriales

[Comparer deux dates](https://zoruohorse.github.io/constellation_risques/#temps) · [Ouvrir les filtres de liens](https://zoruohorse.github.io/constellation_risques/#liens) · [Ouvrir les revendications](https://zoruohorse.github.io/constellation_risques/#revendications)

Application Canvas statique. La page s’ouvre localement depuis `index.html` ou sur GitHub Pages depuis la racine de la branche `main`.

## Qualification des liens

Dans les dispositions Réseau, Orbites et Dossiers, choisir **Objet de la contestation**, puis **Lien entre organisations**. Le bouton **Voir les liens** ouvre la liste filtrée et donne accès aux pièces. Le menu indique le nombre de positions par objet et le nombre de faits par nature de lien en tenant compte des autres filtres. Les positions peuvent cumuler plusieurs objets. Une relation ne reste visible que si les deux positions sont retenues dans le même dossier. En disposition Revendications, les filtres de liens sont remis à zéro, les motifs restant agrégés au dossier.

Le corpus regroupe les 18 dossiers initiaux, Bessé-sur-Braye, Cagny et Loire-sur-Rhône. Les anciennes versions d’une cartographie ne sont pas recomptées. Les éléments sectoriels relatifs à OpCore ne forment pas un site supplémentaire. Le contrôle porte sur les cartographies et leurs références. Les articles externes n’ont pas tous été revérifiés indépendamment.

## Lecture

- **Réseau** : forces de répulsion et ressorts pour les arêtes documentées, attracteurs souples par dossier. RTE reste fixé au centre.
- **Orbites** : organisation radiale autour de RTE ; les dossiers et les organisations s'écartent sur des anneaux. Les liens ne changent pas.
- **Dossiers** : regroupement par dossier avec rapprochement des organisations multi-dossiers, sans créer de relation supplémentaire.
- Survol : mettre en évidence les entités incidentes ; clic : isoler visuellement le voisinage et ouvrir la fiche. Pour une organisation, le focus inclut les liens des dossiers concernés vers RTE, sans créer d'arête directe.
- Cliquer une arête ouvre sa justification et les sources du corpus. Les étiquettes sont adaptatives pour réduire les chevauchements ; zoomer pour les lire lorsque nécessaire.
- Glisser un point pour le déplacer et le relâcher dans la simulation ; glisser le fond pour déplacer la vue. Molette et boutons +/− pour zoomer. Raccourci `/` pour la recherche ; Échap pour quitter le focus.
- Pause de la simulation, noms adaptatifs/tous/masqués, recherche, index, filtres par dossier, famille et nature de position ou de lien.
- Les organisations présentes dans plusieurs dossiers sont légèrement plus grandes et entourées d'un anneau. La taille des nœuds ne mesure pas leur influence ni leur dangerosité.

## Données

- 21 dossiers dont 6 de réseau et 15 de centres de données, 123 fiches collectives, 225 liens dont 136 positions ou mentions, 68 faits entre organisations et 21 rattachements à RTE.
- `data/meta.json` conserve les identifiants des fiches et relations d’origine dans `trace`, les objets dans `scopes`, la forme du lien dans `bond` et les références dans `sources`. Les fiches projets portent le dépôt et l’arbre Git de référence. Plusieurs faits peuvent relier les mêmes organisations.
- La qualification est éditoriale. Ajouter un fait uniquement sur preuve expresse. Distinguer une action annoncée, un recours commun et un soutien. L’objet industriel inclut les raccordements en projet, sans présumer leur réalisation. Les cas insuffisamment documentés disposent d’un filtre distinct.
- Voir [la synthèse](synthese.md) pour les résultats et les cas limites.

### Architecture

```
index.html
assets/css/style.css
assets/js/physics.js
assets/js/chronology.js
assets/js/app.js
assets/js/time.js
data/periods.js
data/meta.json
data/meta.js
data/timeline.js
data/arguments.js
scripts/smoke.cjs
synthese.md
.nojekyll
```

Le fichier `data/meta.json` est la donnée de référence. Si vous le mettez à jour, régénérez `data/meta.js` ainsi :

```bash
python3 -c 'import json; d=json.load(open("data/meta.json")); open("data/meta.js","w").write("window.RTE_META = "+json.dumps(d,ensure_ascii=False,separators=(",",":"))+";\n")'
```

Tests de stabilité et interactions simulées : `node scripts/smoke.cjs`. Un module Canvas local est facultatif pour générer un aperçu si disponible. Les tests ne nécessitent aucune dépendance au runtime de la cartographie.

## Comparer deux dates

Le bouton **Comparer** et le lien direct `#temps` ouvrent quatre vues. Les dates initiales sont le 30 septembre et le 31 décembre 2026. Si la chronologie est active, B reprend le repère courant et A remonte de 92 jours dans la limite des données. La comparaison porte sur tous les dossiers ou sur un dossier choisi. Les filtres de liens restent propres à la carte. Ouvrir la carte à A ou B réinitialise ces filtres.

- **Écarts A → B** compare deux instantanés cumulatifs. Le journal des nouveautés couvre les dates strictement postérieures à A, jusqu’à B incluse. Le total des liens entre organisations ne compte ni les positions ni les liens entre RTE et les projets.
- **Jalons et controverses** recense 43 jalons dans 20 dossiers. Les périodes, décisions et annonces restent distinctes. Les pages de la CNDP, de RTE, de Légifrance et des autorités locales sont complétées par des annonces de porteurs de projet. Deux pièces administratives reprises des dépôts sont signalées comme telles. Pour Bordeaux, aucun calendrier officiel exploitable n’a été retenu. Les six documents sur la constitution des groupes apparaissent à leur date de publication, avec la précision disponible dans leur texte.
- **Dernières expressions** utilise 75 expressions ou mobilisations datées dans 17 dossiers. Le seuil de récence est fixé à 90 jours calendaires inclus par défaut, modifiable à 30, 180 ou 365 jours. Le filtre s’applique à la date de la pièce relativement à B. Une même pièce peut citer plusieurs organisations. Un article rapporte parfois des propos plus anciens. Un dossier sans publication récente ne signale pas une absence d’activité.
- **Revendications** compare les thèmes explicitement associés aux entrées du journal. Un dossier ne compte qu’une fois par thème. Un thème nouveau désigne une première trace datée dans le dossier. La comparaison à organisation constante exige deux pièces publiées et attribuées chacune à une seule structure du même dossier. Les effectifs A et B sont indépendants des fiches de synthèse multiréférences de la vue principale Revendications. La colonne Total est l’union des dossiers du journal et du corpus thématique complet, non datés compris.

### Maintenance des dates

Le fichier `data/periods.js` contient les entrées éditoriales et leurs URL. Conserver les identifiants de dossier et d’organisation de `data/meta.json`, les codes de thèmes de `data/arguments.json` et la source exacte. Le champ `date` correspond au jalon, ou à la date de la pièce pour les expressions et les créations. Le champ `end` porte une fin annoncée. Le couple `extension` et `extendedEnd` active la prolongation à la date de décision. La date de consultation d’un dépôt ne date jamais un événement. Mettre les entrées dans l’ordre chronologique et lancer `node scripts/smoke.cjs` après mise à jour.

## Chronologie documentaire

Le bouton **Chronologie** (en haut du graphe) permet une lecture cumulative et animée. Lecture/pause, curseur, étapes précédente/suivante et vitesses 0,5× à 4×. Les nouveaux points sont brièvement entourés d'une impulsion lumineuse. Les modes Réseau / Orbites / Dossiers et les filtres restent disponibles. Un cran correspond à un repère daté où le réseau s'enrichit, et non à une durée constante.

- Dates : première référence spécifique au projet retenue dans les cartographies sources, indépendamment de la date de mise à jour du dépôt. Pour une position ou un lien, première preuve datable parmi ses références propres (champ date renseigné, date explicite dans une URL éditoriale ou date exacte citée dans le titre).
- Un projet n'apparaît qu'à partir de son repère. Une organisation apparaît après la première position/mention datable sur un projet visible. Une relation n'apparaît que si sa propre preuve est datée et ses deux extrémités visibles. La chronologie est cumulative : elle n'établit pas le maintien effectif d'une position dans le temps.
- **140 repères** du 14/10/2017 au 31/12/2026. 20 dossiers sur 21, 91 fiches sur 123 et 154 liens sur 225 disposent d’une date exploitable. Le bouton **Corpus complet** réintègre les éléments sans date. La chronologie fait apparaître les fiches à leur première source datable. La qualification consolidée ne reconstitue pas chaque évolution historique.
- Les fiches donnent la référence et sa méthode de datation. Une première trace dans ce corpus n'est ni la création de l'organisation, ni la date historique de lancement du projet, ni celle du début réel de la contestation. Les sources distantes n'ont pas été relues indépendamment lors de cette extension.

Les fichiers `data/timeline.json` et `data/timeline.js` contiennent les références temporelles (sans modifier les positions ni les relations de `data/meta.json`). `assets/js/chronology.js` construit les états cumulés. `scripts/build-timeline.py` reproduit le calcul à partir du fichier de consolidation brut des 21 cartographies exploitées (ce fichier source n'est pas incorporé à ce dépôt). Lancer `node scripts/smoke.cjs` pour vérifier la monotonie de la chronologie, les extrémités des arêtes, le défilement, le retour au corpus complet et les interactions préexistantes.

## Revendications : lecture des motifs

La disposition **Revendications** donne accès à une couche d'analyse complémentaire, au niveau des dossiers : RTE au centre, projets en disques, 12 thèmes en losanges. Les arêtes colorées matérialisent un motif explicitement rapporté dans une fiche source, et non une relation inter-associative. Les dossiers et thèmes peuvent être filtrés, les arêtes ouvrent les formulations et les références sources. La matrice interactive compare les dossiers par thème ; chaque cellule colorée est consultable.

- 103 formulations retenues dans 17 dossiers, 73 couples dossier–thème, 165 URLs distinctes. Les formulations peuvent partager une source ou un motif : leur nombre n'est ni un nombre de mobilisations ni un indicateur d'intensité.
- 9 axes initiaux, complétés par climat/émissions, nuisances/santé/risques perçus, utilité/sobriété. Une formulation peut relever de plusieurs axes.
- Les critiques, demandes d'information et réserves ne sont pas assimilées à un rejet du projet. Les préoccupations rapportées ne prouvent pas la matérialité des impacts évoqués.
- Quatre dossiers restent non qualifiés sur cette lecture : Bordeaux (absence d'URL probante), Montereau, Escaudain, Dunkerque/Loon-Plage (motifs locaux insuffisamment spécifiques dans le corpus retenu). Il ne s'agit pas de conclure à l'absence de contestation.
- Chronologie : les formulations sont visibles dès le premier repère existant égal ou postérieur à la date complète la plus ancienne renseignée dans leurs sources associées, sous réserve que leur dossier soit visible ; 48 formulations datables, 55 non datées. Les références postérieures et non datées ne s'affichent pas dans un état historique. « Corpus complet » permet de revenir à l'ensemble des formulations. Ces repères ne datent pas la naissance réelle des revendications.
- Pas de rapprochement automatique entre organisations, pas de qualification individuelle. Les sources sont celles des cartographies initiales, dont les arbres Git ont été vérifiés à l'identique du corpus consolidé ; les publications d'origine n'ont pas fait l'objet d'une nouvelle vérification indépendante.

### Maintenance des motifs

- `scripts/argument-selection.tsv` : sélection relue, identifiant exact de la fiche du dépôt d'origine, thèmes, qualification et reformulation.
- `scripts/build-arguments.py` : vérifie la présence de la fiche, le rattachement au dossier et l'existence de preuves URL (hors URLs à vérifier), puis génère `data/arguments.json` et `data/arguments.js`. Usage : `python3 scripts/build-arguments.py /path/to/corpus_meta.json`.
- Lancer `node scripts/smoke.cjs` après mise à jour pour vérifier les dispositions, filtres, fiches, matrice et chronologie.
