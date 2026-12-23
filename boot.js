/* Lancé avant l'affichage : les états initiaux masqués ne s'appliquent que si main.js prend le relais.
   Sans lui (fichier bloqué, ancien navigateur), tout s'affiche tel quel au bout de 4 secondes au plus. */
document.documentElement.classList.add('js');
// ordinateur, mouvement autorisé : la scène 3D accompagne le texte du SDIS (hero3d.js retire la classe si la 3D échoue)
if (matchMedia('(min-width: 901px)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('stage-live');
setTimeout(function () {
  if (!window.__siteReady) document.documentElement.classList.remove('js');
  if (!window.__stageReady) document.documentElement.classList.remove('stage-live');
}, 4000);
