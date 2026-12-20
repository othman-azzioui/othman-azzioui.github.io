/* Lancé avant l'affichage : les états initiaux masqués ne s'appliquent que si main.js prend le relais.
   Sans lui (fichier bloqué, ancien navigateur), tout s'affiche tel quel au bout de 4 secondes au plus. */
document.documentElement.classList.add('js');
setTimeout(function () { if (!window.__siteReady) document.documentElement.classList.remove('js'); }, 4000);
