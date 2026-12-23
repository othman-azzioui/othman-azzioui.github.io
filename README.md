# Portfolio — Othman Azzioui

Site personnel : recherche d'une alternance en licence professionnelle Administrateur systèmes et réseaux, à partir de septembre 2027.

En ligne : https://othman-azzioui.fr/

## Contenu

Site statique, sans étape de compilation : il suffit de servir les fichiers tels quels.

- `index.html`, `styles.css`, `main.js` : la page et ses animations (GSAP, ScrollTrigger, Lenis)
- `hero3d.js` : la scène 3D (Three.js), un réseau de 74 sites qui devient la carte de la Sarthe au défilement
- `othman-azzioui.vcf` : fiche contact à enregistrer
- `mentions-legales.html`, `404.html` : pages annexes
- `vendor/` : bibliothèques hébergées sur le site (aucun appel à un service tiers)
- `fonts/` : polices Geist et Geist Mono
- `assets/` : photo et image de secours de la scène 3D

## Tester en local

Depuis ce dossier :

```
npx http-server -p 5173 -c-1
```

puis ouvrir http://localhost:5173/

## Publier avec GitHub Pages

1. Dans le dépôt : Settings → Pages.
2. Source : « Deploy from a branch », branche `main`, dossier `/ (root)`.
3. Pour le domaine othman-azzioui.fr : renseigner le domaine dans « Custom domain » (GitHub crée le fichier `CNAME`), puis faire pointer le DNS du domaine vers GitHub Pages.
