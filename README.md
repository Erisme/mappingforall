# mappingforall

Outil web pour créer et éditer des cartes mentales (mind maps), inspiré de
[FreeMind](https://freemind.sourceforge.io/wiki/index.php/Main_Page) pour les
fonctionnalités de base. Rendu SVG, sans backend : tout se passe dans le
navigateur, avec sauvegarde automatique en `localStorage`.

## Fonctionnalités

- Édition de la carte au clavier et à la souris :
  - `Tab` : ajouter un enfant au nœud sélectionné
  - `Entrée` : ajouter un frère
  - `Suppr` / `Retour arrière` : supprimer le nœud sélectionné
  - `F2` ou double-clic : renommer un nœud
  - Flèches : naviguer entre les nœuds
  - Glisser un nœud sur un autre pour le déplacer dans l'arborescence
  - Clic sur le `+`/`–` pour replier/déplier une branche
- Pan (glisser le fond) et zoom (molette ou boutons)
- Enregistrer / ouvrir une carte au format JSON
- **Importer un fichier Markdown (`.md`)** : les titres (`#`, `##`, ...) et
  les listes à puces imbriquées sont convertis automatiquement en carte
  mentale

## Démarrage

```bash
npm install
npm run dev
```

Puis ouvrir l'URL affichée (par défaut http://localhost:5173).

## Build

```bash
npm run build
npm run preview
```
