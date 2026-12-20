/* Page des mentions légales : défilement doux, sauf si le mouvement réduit est demandé. */
window.addEventListener('DOMContentLoaded', function () {
  if (!window.Lenis || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  new Lenis({ lerp: 0.1, autoRaf: true });
});
