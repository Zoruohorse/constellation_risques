# RTE — Constellation des controverses territoriales

Visualisation Canvas interactive, sans CDN ni dépendance externe à l'exécution, des 19 dossiers de la consolidation méta du 30 décembre 2026.

## Déploiement GitHub Pages

1. Créer un dépôt, par exemple `constellation_rte`.
2. Décompresser l'archive et déposer **le contenu** à la racine du dépôt (le fichier `index.html` doit être à la racine, avec les dossiers `assets` et `data`).
3. Dans **Settings → Pages**, sélectionner **Deploy from a branch**, puis `main` et `/ (root)`.
4. Ouvrir le lien GitHub Pages une fois le déploiement terminé.

Pour un usage local, ouvrir `index.html`. Aucun serveur ni accès réseau n'est nécessaire pour l'affichage (les sources hypertextuelles restent externes). Une version autonome regroupant le CSS, le JavaScript et les données existe également.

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

- 1 point central RTE, 19 dossiers (6 ingénierie, 13 data centers), 112 fiches organisation/collectif.
- 188 arêtes : 125 positions/mentions par dossier, 44 relations interorganisationnelles documentées, 19 rattachements RTE–projet dont 2 analytiques en pointillé.
- Le corpus est repris **sans modification substantielle** de la précédente consolidation : les sources distantes n'ont pas fait l'objet d'une nouvelle vérification indépendante. Les deux rattachements de périmètre (Béthune, Bordeaux) ne prouvent pas un rôle opérationnel.
- Les arêtes des positions sont colorées par nature (opposition/mobilisation, recours, réserve, contexte), non par degré de menace. La proximité graphique n'est pas une mesure de coordination.
- La synthèse détaillée est dans `synthese.md`.

### Architecture

```
index.html
assets/css/style.css
assets/js/physics.js
assets/js/app.js
data/meta.json
data/meta.js
scripts/smoke.cjs
synthese.md
.nojekyll
```

Le fichier `data/meta.json` est la donnée de référence. Si vous le mettez à jour, régénérez `data/meta.js` ainsi :

```bash
python3 -c 'import json; d=json.load(open("data/meta.json")); open("data/meta.js","w").write("window.RTE_META = "+json.dumps(d,ensure_ascii=False,separators=(",",":"))+";\n")'
```

Tests de stabilité et interactions simulées : `node scripts/smoke.cjs`. Un module Canvas local est facultatif pour générer un aperçu si disponible. Les tests ne nécessitent aucune dépendance au runtime de la cartographie.
