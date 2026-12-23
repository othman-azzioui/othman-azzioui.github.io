/* =========================================================
   Othman Azzioui — interactions et animations
   GSAP + ScrollTrigger + MotionPath, Lenis pour le défilement.
   Seuls transform et opacity sont animés.
   ========================================================= */
(function () {
  'use strict';

  var d = document;
  var root = d.documentElement;
  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var G = window.gsap;
  var hasG = !!(G && window.ScrollTrigger);
  var motion = hasG && !reduceMQ.matches;
  var SVGNS = 'http://www.w3.org/2000/svg';

  window.__siteReady = true;
  if (/[?&]shot\b/.test(location.search)) root.classList.add('shot'); // capture des images de la scène
  // Sans GSAP (CDN bloqué) : on retire les états initiaux masqués.
  if (!hasG) root.classList.remove('js');
  if (hasG) G.registerPlugin(ScrollTrigger, window.MotionPathPlugin);

  /* ----- copier l'adresse e-mail (utile sans logiciel de messagerie) ----- */
  Array.prototype.forEach.call(d.querySelectorAll('[data-copy]'), function (btn) {
    var msg = btn.nextElementSibling;
    var timer;
    function done(text) {
      msg.textContent = text;
      clearTimeout(timer);
      timer = setTimeout(function () { msg.textContent = ''; }, 2500);
    }
    function fallback(value) {
      var ta = d.createElement('textarea');
      ta.value = value; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      d.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = d.execCommand('copy'); } catch (e) { ok = false; }
      d.body.removeChild(ta);
      return ok;
    }
    btn.addEventListener('click', function () {
      var value = btn.getAttribute('data-copy');
      var failText = 'Copie impossible : sélectionnez l\'adresse à la main.';
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(value).then(
          function () { done('Adresse copiée'); },
          function () { done(fallback(value) ? 'Adresse copiée' : failText); }
        );
      } else {
        done(fallback(value) ? 'Adresse copiée' : failText);
      }
    });
  });

  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  function svgEl(tag, attrs, parent) {
    var el = d.createElementNS(SVGNS, tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }
  // Pose un état sans animation (avec ou sans GSAP).
  function put(targets, vars) {
    if (hasG) { G.set(targets, vars); return; }
    (targets.length !== undefined ? Array.prototype.slice.call(targets) : [targets]).forEach(function (el) {
      if ('opacity' in vars) el.style.opacity = vars.opacity;
    });
  }
  // Anime si le mouvement est autorisé, sinon pose l'état final.
  function go(targets, vars) {
    if (motion) return G.to(targets, vars);
    var v = {}; for (var k in vars) if (k !== 'duration' && k !== 'ease' && k !== 'stagger' && k !== 'delay') v[k] = vars[k];
    put(targets, v);
    return null;
  }

  /* ---------- Lenis : défilement doux ---------- */
  var lenis = null;
  var barH = function () { return ($('.bar') || {}).offsetHeight || 60; };
  if (motion && window.Lenis) {
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1 });
    lenis.on('scroll', ScrollTrigger.update);
    ScrollTrigger.addEventListener('refresh', function () { lenis.resize(); }); // hauteur à jour après épinglage
    G.ticker.add(function (t) { lenis.raf(t * 1000); });
    G.ticker.lagSmoothing(0);
  }
  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      if (id.length < 2) return;
      var target = id === '#top' ? null : $(id);
      if (id !== '#top' && !target) return;
      e.preventDefault();
      if (target && target.fold && phone.matches) target.fold.set(true, false); // « projet détaillé plus bas »
      var y = target ? target.getBoundingClientRect().top + window.scrollY - barH() - 8 : 0;
      if (lenis) {
        lenis.scrollTo(y, { duration: 1.2 });
      } else {
        window.scrollTo({ top: y, behavior: reduceMQ.matches ? 'auto' : 'smooth' });
      }
      var focusEl = target || $('#top');
      if (focusEl) { focusEl.setAttribute('tabindex', '-1'); focusEl.focus({ preventScroll: true }); }
      history.replaceState(null, '', id);
    });
  });

  /* ---------- Anneaux pulsés (LED, étape à venir) ---------- */
  var rings = [];
  [$('.led'), $('.route-step.is-next')].forEach(function (host) {
    if (!host) return;
    var r = d.createElement('span'); r.className = 'ring'; r.setAttribute('aria-hidden', 'true');
    host.appendChild(r); rings.push(r);
  });
  if (motion) {
    rings.forEach(function (r, i) {
      G.fromTo(r, { scale: 0.6, opacity: 0.9 }, { scale: 1.7, opacity: 0, duration: 1.9, ease: 'power1.out', repeat: -1, delay: i * 0.6 });
    });
  }

  /* ---------- Ouverture : la scène 3D se joue seule au chargement, le texte arrive quand le réseau se déploie ---------- */
  var heroEl = $('.hero'), barEl = $('.bar');
  if (motion && heroEl) {
    var shown = false;
    var reveal = function () {
      if (shown) return; shown = true;
      G.set('.g-me', { autoAlpha: 1 });
      G.fromTo('.g-me .hero-id', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power2.out' });
      G.fromTo('.g-me .ln > span', { yPercent: 110 }, { yPercent: 0, duration: 1.1, stagger: 0.09, ease: 'expo.out', delay: 0.1 });
      G.fromTo(['.g-me .stage-lead', '.g-me .stage-facts', '.g-me .hero-cta'], { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.12, ease: 'power2.out', delay: 0.35 });
    };
    window.addEventListener('stage:formed', reveal);
    setTimeout(reveal, 4800);                         // si la 3D tarde ou ne se charge pas
    $$('.g-me a').forEach(function (a) { a.addEventListener('focus', reveal); }); // clavier : rien de caché sous le focus

    // Arrivée avec une ancre (#contact…) : sauter une fois les polices et la mise en page prêtes.
    if (location.hash.length > 1) {
      var hashTarget = location.hash === '#top' ? null : $(location.hash);
      var t0 = Date.now();
      var jump = function () {
        if (Date.now() - t0 > 4000) return; // l'utilisateur a pris la main
        ScrollTrigger.refresh();
        if (lenis) lenis.resize();
        var y = hashTarget ? hashTarget.getBoundingClientRect().top + window.scrollY - barH() - 8 : 0;
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
      };
      if (d.readyState === 'complete') setTimeout(jump, 0); else window.addEventListener('load', function () { setTimeout(jump, 0); });
      if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { setTimeout(jump, 80); });
    }
  }
  // La barre reste transparente tant que la scène sombre est dessous.
  if (heroEl && barEl) {
    barEl.classList.add('on-stage');
    // du texte passe sous la barre dès que la page défile : elle prend un fond
    var solid = function () { barEl.classList.toggle('is-scrolled', window.scrollY > 24); };
    window.addEventListener('scroll', solid, { passive: true }); solid();
    if (hasG) {
      ScrollTrigger.create({
        trigger: '.stage', start: 'top top', end: function () { return 'bottom top+=' + barH(); },
        // pas onToggle : il ne se déclenche pas quand on saute par-dessus l'ouverture (lien, rechargement plus bas)
        onLeave: function () { barEl.classList.remove('on-stage'); },
        onEnterBack: function () { barEl.classList.add('on-stage'); },
        onRefresh: function (st) { barEl.classList.toggle('on-stage', st.progress < 1); }
      });
    }
  }

  /* ---------- Navigation : section courante ---------- */
  if (hasG) {
    $$('.bar-nav a').forEach(function (a) {
      var sec = $(a.getAttribute('href'));
      if (!sec) return;
      ScrollTrigger.create({
        trigger: sec, start: 'top 45%', end: 'bottom 45%', endTrigger: a.hasAttribute('data-until') ? $(a.getAttribute('data-until')) : sec,
        onToggle: function (st) { if (st.isActive) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
      });
    });
  }

  /* ---------- Menus déroulants, sur téléphone seulement ----------
     Le HTML garde tout le contenu : sans JavaScript, ou sur un écran plus large, rien n'est replié. */
  var phone = window.matchMedia('(max-width: 600px)');
  function isShown(el) { return el.getClientRects().length > 0; }
  function tell(items, name) { items.forEach(function (el) { el.dispatchEvent(new CustomEvent(name)); }); }
  (function buildFolds() {
    var uid = 0, folds = [];
    function make(btn, items, openText, closeText) {
      var label = $('.fold-label', btn);
      items.forEach(function (el) { if (!el.id) el.id = 'pli-' + (++uid); el.classList.add('fold-item'); });
      btn.setAttribute('aria-controls', items.map(function (el) { return el.id; }).join(' '));
      btn.setAttribute('aria-expanded', 'false');
      var f = { items: items, open: false };
      f.set = function (open, animate) {
        if (open === f.open) return;
        f.open = open;
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (openText) label.textContent = open ? closeText : openText;
        items.forEach(function (el) { el.classList.toggle('is-open', open); });
        if (hasG) ScrollTrigger.refresh(); // la hauteur de la page vient de changer
        if (open && motion) {
          if (animate) G.fromTo(items, { opacity: 0, y: 14 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'power3.out', stagger: 0.05, overwrite: true });
          else G.set(items, { opacity: 1, y: 0, scale: 1, overwrite: true });
        }
        tell(items, open ? 'fold:show' : 'fold:hide');
      };
      btn.addEventListener('click', function () { f.set(!f.open, true); });
      folds.push(f);
      return f;
    }
    function button(cls, text) {
      var b = d.createElement('button'); b.type = 'button'; b.className = 'fold-btn ' + cls;
      var s = d.createElement('span'); s.className = 'fold-label'; s.textContent = text; b.appendChild(s);
      var c = d.createElement('span'); c.className = 'fold-chev'; c.setAttribute('aria-hidden', 'true'); b.appendChild(c);
      return b;
    }

    // Projets : le but et le résultat restent visibles, le schéma et les étapes se déplient.
    $$('.proj').forEach(function (p) {
      var openText = 'Voir le schéma et les étapes';
      var b = button('fold-more', openText), h = $('h2', p);
      if (!h.id) h.id = p.id + '-titre';
      b.setAttribute('aria-describedby', h.id);
      p.insertBefore(b, $('.viz', p));
      p.fold = make(b, [$('.viz', p), $('.proj-list', p), $('.proj-more', p)].filter(Boolean), openText, 'Masquer le schéma et les étapes');
    });
    // SDIS : les autres missions se déplient sous leur titre.
    $$('.sdis .dash').forEach(function (ul) {
      var openText = 'Voir les ' + $$('li', ul).length + ' autres missions';
      var b = button('fold-more', openText);
      ul.parentNode.insertBefore(b, ul);
      make(b, [ul], openText, 'Masquer les autres missions');
    });
    // Textes secondaires : le titre lui-même devient le bouton.
    var heads = $$('.why-item, .extra-wide').map(function (box) {
      var b = button('fold-head', '');
      make(b, $$('p', box));
      return { h: $('h3', box), b: b, label: $('.fold-label', b) };
    });
    function layout() {
      heads.forEach(function (x) {
        var on = phone.matches;
        if (on === x.h.contains(x.b)) return;
        if (!on) x.h.removeChild(x.b);
        var from = on ? x.h : x.label, to = on ? x.label : x.h;
        while (from.firstChild) to.appendChild(from.firstChild);
        if (on) x.h.appendChild(x.b);
      });
    }
    layout();
    root.classList.add('folds');

    function onChange() { // rotation du téléphone, fenêtre élargie
      layout();
      if (hasG) ScrollTrigger.refresh();
      folds.forEach(function (f) { if (f.items.some(isShown)) tell(f.items, 'fold:show'); });
    }
    if (phone.addEventListener) phone.addEventListener('change', onChange); else phone.addListener(onChange);

    // Arrivée par un lien direct vers un projet : il est déjà ouvert.
    var direct = /^#proj-/.test(location.hash) && $(location.hash);
    if (direct && direct.fold) direct.fold.set(true, false);
  })();

  /* ---------- Apparitions au défilement ---------- */
  if (motion) {
    var REVEAL = [
      '.case-title', '.sec > .wrap > .sec-title', '.profile-photo', '.need', '.engage-photos img', '.engage-group', '.contact-title'
    ].join(',');
    G.set(REVEAL, { opacity: 0, y: 28 });
    ScrollTrigger.batch(REVEAL, {
      start: 'top 90%', once: true, interval: 0.08,
      onEnter: function (batch) {
        // Après un saut (menu, ancre), tout ce qui est au-dessus de l'écran arrive dans le même lot :
        // on l'affiche d'un coup, sinon l'échelonnement fait attendre ce qui est vraiment visible.
        var seen = [], passed = [];
        batch.forEach(function (el) { (el.getBoundingClientRect().bottom > 0 ? seen : passed).push(el); });
        if (passed.length) G.set(passed, { opacity: 1, y: 0, overwrite: 'auto' });
        if (seen.length) G.to(seen, { opacity: 1, y: 0, duration: 0.85, ease: 'power3.out', stagger: 0.08, overwrite: 'auto' });
      }
    });
    // Les panneaux de schémas se posent avec un léger zoom.
    G.set('.viz', { opacity: 0, y: 40, scale: 0.985, transformOrigin: '50% 0%' });
    ScrollTrigger.batch('.viz', {
      start: 'top 88%', once: true,
      onEnter: function (batch) {
        G.to(batch, { opacity: 1, y: 0, scale: 1, duration: 1, ease: 'power3.out', overwrite: 'auto' });
      }
    });
    // La photo glisse un peu plus lentement que le texte.
    G.fromTo('.profile-photo', { yPercent: 6 }, {
      yPercent: -6, ease: 'none',
      scrollTrigger: { trigger: '.profile', start: 'top bottom', end: 'bottom top', scrub: true }
    });
  }

  /* ---------- Rythme de l'alternance : les quatre semaines se posent l'une après l'autre ---------- */
  if (motion) {
    G.fromTo('.wk', { scaleX: 0, transformOrigin: '0% 50%' }, { scaleX: 1, duration: 0.55, ease: 'power3.inOut', stagger: 0.22, scrollTrigger: { trigger: '.rhythm', start: 'top 85%', once: true } });
  }

  /* ---------- « Ce que demande votre poste » : les besoins cochés préparent un e-mail ----------
     Rien n'est envoyé ni enregistré : on écrit seulement deux liens mailto. */
  (function match() {
    var list = $('.needs'), bar = $('.match-bar');
    if (!list || !bar) return;
    var boxes = $$('input', list), state = $('.match-state', bar);
    var me = $('[data-mail="me"]', bar), fwd = $('[data-mail="fwd"]', bar);
    var direct = $$('a[href^="mailto:othman"]').filter(function (a) { return a !== me; });
    var SITE = 'https://othman-azzioui.fr/', NL = '\r\n';
    function text(el) { return el.textContent.replace(/\s+/g, ' ').trim(); }
    function mail(to, subject, lines) { return 'mailto:' + to + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lines.join(NL)); }
    function update() {
      var rows = boxes.filter(function (b) { return b.checked; }).map(function (b) {
        var li = b.parentNode; return { need: text($('label', li)), proof: text($('p', li)) };
      });
      var n = rows.length;
      state.textContent = n === 0 ? "Aucun besoin coché pour l'instant."
        : n === 1 ? '1 besoin coché, avec un exemple en face.' : n + ' besoins cochés, avec un exemple en face de chacun.';
      me.href = mail('othman.azzioui.pro@gmail.com', 'Alternance septembre 2027',
        ['Bonjour Othman,', '', 'Votre profil nous intéresse pour une alternance à partir de septembre 2027.', '']
          .concat(n ? ['Le poste demande notamment :'].concat(rows.map(function (r) { return '- ' + r.need; }), ['']) : [])
          .concat(['Entreprise : ', 'Ville : ', 'Quand vous appeler : ', '']));
      direct.forEach(function (a) { a.href = me.href; }); // tous les boutons d'e-mail gardent la sélection
      fwd.href = mail('', 'Profil pour une alternance : Othman Azzioui, systèmes et réseaux',
        ['Bonjour,', '', "Je te transmets le profil d'Othman Azzioui, titulaire d'un BTS SIO option SISR. Il cherche une alternance en licence pro Administrateur systèmes et réseaux à partir de septembre 2027 (3 semaines en entreprise, 1 semaine en formation), partout en France.", '']
          .concat(n ? ['Ce qui correspond à notre besoin :'].concat(rows.map(function (r) { return '- ' + r.need + ' : ' + r.proof; }), ['']) : [])
          .concat(['Site : ' + SITE, 'CV : ' + SITE + 'CV_Othman_Azzioui_Alternance_Administrateur.pdf', 'Contact : othman.azzioui.pro@gmail.com, 07 71 13 39 48', '']));
    }
    boxes.forEach(function (b) { b.addEventListener('change', update); });
    list.classList.add('is-ready');
    bar.hidden = false;
    update();
  })();

  /* ---------- Fenêtres de contact ----------
     Un lien mailto ne fait rien si l'ordinateur n'a pas d'application e-mail. On propose donc Gmail, Outlook
     ou la copie du message. Sur téléphone, les liens restent directs : une application répond toujours. */
  (function contactDialogs() {
    var mailD = $('#dlg-mail'), cardD = $('#dlg-card');
    if (!mailD || !cardD || typeof mailD.showModal !== 'function') return;
    var touch = window.matchMedia('(hover: none) and (pointer: coarse)');
    function open(dlg) {
      $('.dlg-msg', dlg).textContent = '';
      if (lenis) lenis.stop();
      dlg.showModal(); dlg.scrollTop = 0;
    }
    function parse(href) {
      var q = href.indexOf('?');
      var out = { to: decodeURIComponent(href.slice(7, q < 0 ? undefined : q)), subject: '', body: '' };
      if (q > -1) href.slice(q + 1).split('&').forEach(function (kv) {
        var i = kv.indexOf('=');
        out[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1));
      });
      return out;
    }
    function openMail(href) {
      var m = parse(href), e = encodeURIComponent;
      var out = '/mail/deeplink/compose?to=' + e(m.to) + '&subject=' + e(m.subject) + '&body=' + e(m.body);
      $('[data-web="gmail"]', mailD).href = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + e(m.to) + '&su=' + e(m.subject) + '&body=' + e(m.body);
      $('[data-web="office"]', mailD).href = 'https://outlook.office.com' + out;
      $('[data-web="live"]', mailD).href = 'https://outlook.live.com' + out;
      $('[data-web="app"]', mailD).href = href;
      $('.dlg-to', mailD).textContent = m.to ? 'Pour ' + m.to : 'Vous choisirez le destinataire dans le brouillon.';
      $('#dlg-text').value = (m.to ? 'À : ' + m.to + '\n' : '') + 'Objet : ' + m.subject + '\n\n' + m.body.replace(/\r\n/g, '\n');
      open(mailD);
    }
    d.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || touch.matches || e.defaultPrevented || a.closest('dialog')) return;
      var href = a.getAttribute('href');
      if (/^mailto:/.test(href)) { e.preventDefault(); openMail(href); }
      else if (/^tel:/.test(href) || /\.vcf$/.test(href)) { e.preventDefault(); open(cardD); }
    });
    [mailD, cardD].forEach(function (dlg) {
      dlg.addEventListener('close', function () { if (lenis) lenis.start(); });
      dlg.addEventListener('click', function (e) { // clic sur le fond : on ferme
        if (e.target !== dlg) return;
        var r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
      });
      $('[data-dlg-close]', dlg).addEventListener('click', function () { dlg.close(); });
      var btn = $('[data-dlg-copy]', dlg), field = $('#' + btn.getAttribute('data-dlg-copy')), msg = $('.dlg-msg', dlg);
      function manual() {
        field.focus(); field.select();
        var ok = false;
        try { ok = d.execCommand('copy'); } catch (err) { ok = false; }
        msg.textContent = ok ? 'Copié' : 'Texte sélectionné : faites Ctrl + C.';
      }
      btn.addEventListener('click', function () {
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(field.value).then(function () { msg.textContent = 'Copié'; }, manual);
        else manual();
      });
    });
  })();

  /* ---------- Barre « M'écrire / Appeler » sur téléphone ----------
     Elle apparaît une fois l'ouverture passée et s'efface quand le bloc contact est à l'écran. */
  (function dock() {
    var bar = $('.dock'), hero = $('.hero'), contact = $('#contact');
    if (!bar || !hero || !contact || !('IntersectionObserver' in window)) return;
    var pastHero = false, atContact = false;
    function update() { bar.classList.toggle('is-on', pastHero && !atContact); }
    new IntersectionObserver(function (es) { pastHero = !es[0].isIntersecting; update(); }, { threshold: 0 }).observe(hero);
    new IntersectionObserver(function (es) { atContact = es[0].isIntersecting; update(); }, { rootMargin: '0px 0px -30% 0px' }).observe(contact);
  })();

  /* ---------- Parcours : la ligne avance jusqu'à l'étape à venir ---------- */
  (function route() {
    var list = $('.route'), next = $('.route-step.is-next');
    if (!list || !next) return;
    var fill = d.createElement('span'); fill.className = 'route-fill'; fill.setAttribute('aria-hidden', 'true');
    list.insertBefore(fill, list.firstChild);
    function size() {
      var vertical = getComputedStyle(list).gridTemplateColumns.split(' ').length === 1;
      if (vertical) { fill.style.width = ''; fill.style.height = (next.offsetTop + 8) + 'px'; }
      else { fill.style.height = ''; fill.style.width = next.offsetLeft + 'px'; }
      return vertical;
    }
    var vertical = size();
    window.addEventListener('resize', function () { vertical = size(); put(fill, { scaleX: 1, scaleY: 1 }); });
    if (!motion) return;
    var axis = vertical ? 'scaleY' : 'scaleX';
    var from = {}; from[axis] = 0;
    // la ligne suit la lecture
    var to = { ease: 'none', scrollTrigger: { trigger: list, start: 'top 62%', endTrigger: next, end: 'top 56%', scrub: 0.4 } }; to[axis] = 1;
    G.fromTo(fill, from, to);
    // et chaque étape franchie envoie un ping dans le réseau 3D
    $$('.route-step', list).forEach(function (s) {
      ScrollTrigger.create({ trigger: s, start: 'top 60%', onEnter: function () { window.dispatchEvent(new Event('stage:ping')); } });
    });
  })();

  /* ---------- Carte SDIS : les 74 casernes équipées ---------- */
  (function mapViz() {
    var fig = $('.viz-map');
    if (!fig) return;
    var TARGET = 74;
    var g = $('.cas-g', fig), num = $('.viz-n', fig), btn = $('[data-replay]', fig);
    var on = $$('.cas-on', g); // le contour et les points sont dans le HTML
    on.forEach(function (c) {
      g.insertBefore(svgEl('circle', { class: 'cas', cx: c.getAttribute('cx'), cy: c.getAttribute('cy'), r: 3.4 }), g.firstChild);
    });
    // toucher ou survoler la carte : la ville du point le plus proche
    (function towns() {
      var svg = $('svg', fig), box = $('.town', fig), cur = null;
      function set(c) {
        if (c === cur) return;
        if (cur) cur.classList.remove('is-hi');
        cur = c; box.classList.toggle('is-on', !!c);
        if (!c) return;
        c.classList.add('is-hi');
        $('strong', box).textContent = c.getAttribute('data-n');
        $('span', box).textContent = c.getAttribute('data-km') + ' km du SDIS à vol d\'oiseau';
        var r = svg.getBoundingClientRect(), k = r.width / 300, x = c.getAttribute('cx') * k, y = c.getAttribute('cy') * k;
        x = Math.max(0, Math.min(x - box.offsetWidth / 2, r.width - box.offsetWidth));
        y = y - box.offsetHeight - 12; if (y < 0) y = c.getAttribute('cy') * k + 14;
        box.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      }
      function near(e) {
        var r = svg.getBoundingClientRect(), k = 300 / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k, best = 15 * 15, hit = null;
        on.forEach(function (c) { var dx = c.getAttribute('cx') - px, dy = c.getAttribute('cy') - py, q = dx * dx + dy * dy; if (q < best) { best = q; hit = c; } });
        set(hit);
      }
      svg.addEventListener('pointermove', near);
      svg.addEventListener('pointerdown', near);
      svg.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') set(null); });
    })();
    if (!motion) { btn.hidden = true; return; }

    var counter = { v: 0 };
    var tl = G.timeline({ paused: true });
    tl.fromTo(on, { opacity: 0, scale: 0, transformOrigin: '50% 50%' },
      { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(2.5)', stagger: 0.035 }, 0)
      .fromTo(counter, { v: 0 }, {
        v: TARGET, duration: 0.035 * (TARGET - 1) + 0.45, ease: 'none',
        onUpdate: function () { num.textContent = Math.round(counter.v); }
      }, 0);
    num.textContent = '0';
    var played = false;
    var first = function () { if (played || !isShown(fig)) return; played = true; tl.play(0); };
    ScrollTrigger.create({ trigger: fig, start: 'top 72%', onEnter: first });
    // passage de la scène 3D à la carte fixe (fenêtre rétrécie) : on montre l'état final
    window.addEventListener('stage:mode', function () { if (isShown(fig) && !played) { played = true; tl.progress(1); } });
    btn.addEventListener('click', function () { played = true; tl.play(0); });
  })();

  /* ---------- Serveur d'impression : quatre étapes ---------- */
  (function printViz() {
    var fig = $('.viz-print');
    if (!fig) return;
    var svg = $('svg', fig), linksG = $('.pr-links', fig), qG = $('.pr-queues', fig);
    var status = $('.viz-status', fig), lock = $('.gpo-lock', fig);
    var buttons = $$('.step', fig);
    var DEAD = [2, 5, 6];
    var MSG = [
      "Le serveur publie une liste de files d'impression, sans savoir lesquelles fonctionnent encore.",
      "Test de disponibilité de chaque imprimante déclarée : certaines ne répondent plus.",
      "Vérification sur place, bâtiment par bâtiment, pour confirmer l'état réel des imprimantes injoignables.",
      "Les files mortes sont supprimées du serveur et les GPO mises à jour pour qu'elles ne soient plus redéployées sur les postes."
    ];
    var Q = [];
    var narrow = window.matchMedia('(max-width: 600px)');
    var srvG = $('.pr-srv', fig), gpoG = $('.pr-gpo', fig);
    function build() {
    var tall = narrow.matches;
    // sur téléphone : serveur en haut, deux colonnes de files, GPO en bas
    svg.setAttribute('viewBox', tall ? '0 0 340 410' : '0 0 640 260');
    srvG.setAttribute('transform', tall ? 'translate(84 -82)' : '');
    gpoG.setAttribute('transform', tall ? 'translate(84 154)' : '');
    linksG.textContent = ''; qG.textContent = ''; Q = [];
    for (var i = 0; i < 8; i++) {
      var col = i < 4 ? 0 : 1, row = i % 4;
      var x, y, w, h = 38, link;
      if (tall) {
        x = col ? 178 : 16; y = 112 + row * 56; w = 146;
        // un tronc descend entre les deux colonnes, une dérivation entre dans chaque file
        link = svgEl('path', { class: 'pr-link', id: 'pr-l' + i, d: 'M170 82 L170 ' + (y + h / 2) + ' L' + (col ? 178 : 162) + ' ' + (y + h / 2) }, linksG);
      } else {
        x = col ? 450 : 270; y = 22 + row * 56; w = 160;
        link = svgEl('path', { class: 'pr-link', id: 'pr-l' + i, d: 'M152 130 C 210 130, 210 ' + (y + h / 2) + ', ' + (col ? 450 : 270) + ' ' + (y + h / 2) }, linksG);
        if (col) { // les files de droite passent derrière celles de gauche
          link.setAttribute('d', 'M152 130 C 200 130, 220 ' + (y + h / 2 + (row < 2 ? -28 : 28)) + ', 262 ' + (y + h / 2 + (row < 2 ? -28 : 28)) + ' L 440 ' + (y + h / 2 + (row < 2 ? -28 : 28)) + ' L 450 ' + (y + h / 2));
        }
      }
      var grp = svgEl('g', { class: 'q' }, qG);
      svgEl('rect', { class: 'q-box', x: x, y: y, width: w, height: h, rx: 3 }, grp);
      var lbl = svgEl('text', { class: 'q-label', x: x + 14, y: y + 23 }, grp); lbl.textContent = 'IMP-0' + (i + 1);
      var ok = svgEl('g', { class: 'q-ok' }, grp); svgEl('circle', { cx: x + w - 18, cy: y + h / 2, r: 5 }, ok);
      var ko = svgEl('g', { class: 'q-ko' }, grp); svgEl('path', { d: 'M' + (x + w - 23) + ' ' + (y + h / 2 - 5) + 'l10 10m0 -10l-10 10' }, ko);
      var chk = svgEl('g', { class: 'q-chk' }, grp);
      svgEl('circle', { cx: x + w - 18, cy: y + h / 2, r: 9 }, chk);
      svgEl('path', { d: 'M' + (x + w - 22) + ' ' + (y + h / 2 - 4) + 'l8 8m0 -8l-8 8' }, chk);
      var strike = svgEl('line', { class: 'q-strike', x1: x + 8, y1: y + h / 2, x2: x + w - 36, y2: y + h / 2 }, grp);
      Q.push({ grp: grp, link: link, ok: ok, ko: ko, chk: chk, strike: strike, dead: DEAD.indexOf(i) > -1 });
    }
    }
    build();
    var ping = svgEl('circle', { class: 'pkt', r: 3.5, cx: 0, cy: 0 }, svg);
    put(ping, { opacity: 0 });

    var current = 0, tl = null, userTook = false;
    function baseState() {
      if (tl) tl.kill();
      Q.forEach(function (q) {
        put([q.ok, q.ko, q.chk, q.strike], { opacity: 0 });
        put(q.grp, { opacity: 1, x: 0 });
        put(q.link, { opacity: 1 });
      });
      put(lock, { opacity: 0 });
      put(ping, { opacity: 0 });
    }
    function stateUpTo(n) {
      baseState();
      Q.forEach(function (q) {
        if (n >= 1) put(q.dead ? q.ko : q.ok, { opacity: 1 });
        if (n >= 2 && q.dead) { put(q.ko, { opacity: 0 }); put(q.chk, { opacity: 1 }); }
        if (n >= 3 && q.dead) { put(q.grp, { opacity: 0.12, x: 18 }); put(q.strike, { opacity: 1 }); put(q.link, { opacity: 0 }); }
      });
      if (n >= 3) put(lock, { opacity: 1, scale: 1 });
    }
    function show(n, animate) {
      current = n;
      buttons.forEach(function (b, k) { b.setAttribute('aria-pressed', k === n ? 'true' : 'false'); });
      status.textContent = MSG[n];
      if (!motion || !animate || n === 0) { stateUpTo(n); return; }
      stateUpTo(n - 1);
      tl = G.timeline();
      if (n === 1) {
        Q.forEach(function (q, k) {
          var at = k * 0.28;
          tl.set(ping, { opacity: 1 }, at)
            .to(ping, { duration: 0.42, ease: 'power1.inOut', motionPath: { path: q.link, align: q.link, alignOrigin: [0.5, 0.5] } }, at)
            .set(ping, { opacity: 0 }, at + 0.42)
            .fromTo(q.dead ? q.ko : q.ok, { opacity: 0, scale: 0.4, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(3)' }, at + 0.4);
        });
      } else if (n === 2) {
        Q.filter(function (q) { return q.dead; }).forEach(function (q, k) {
          tl.to(q.ko, { opacity: 0, duration: 0.2 }, k * 0.45)
            .fromTo(q.chk, { opacity: 0, scale: 1.6, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.45, ease: 'power3.out' }, k * 0.45 + 0.1);
        });
      } else if (n === 3) {
        var dead = Q.filter(function (q) { return q.dead; });
        tl.to(dead.map(function (q) { return q.strike; }), { opacity: 1, duration: 0.25, stagger: 0.15 }, 0)
          .to(dead.map(function (q) { return q.grp; }), { opacity: 0.12, x: 18, duration: 0.6, ease: 'power2.in', stagger: 0.15 }, 0.35)
          .to(dead.map(function (q) { return q.link; }), { opacity: 0, duration: 0.5, stagger: 0.15 }, 0.35)
          .fromTo(lock, { opacity: 0, scale: 0.4, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(2.5)' }, 1.1);
      }
    }
    buttons.forEach(function (b, k) {
      b.addEventListener('click', function () { userTook = true; if (auto) auto.kill(); show(k, true); });
    });
    show(0, false);
    // passage téléphone ↔ écran large : on redessine et on garde l'étape affichée
    var onNarrow = function () { build(); show(current, false); };
    if (narrow.addEventListener) narrow.addEventListener('change', onNarrow); else narrow.addListener(onNarrow);

    // Lecture automatique une fois, à la première apparition, tant que la personne n'a pas cliqué.
    var auto = null;
    if (motion) {
      var first = function () {
        if (userTook || auto || !isShown(fig)) return;
        auto = G.timeline()
          .call(function () { show(1, true); }, null, 0.3)
          .call(function () { show(2, true); }, null, 4.2)
          .call(function () { show(3, true); }, null, 6.6);
      };
      ScrollTrigger.create({ trigger: fig, start: 'top 65%', once: true, onEnter: first });
      fig.addEventListener('fold:show', first);
    }
  })();

  /* ---------- Domaine AD : bascule entre contrôleurs ---------- */
  (function adViz() {
    var fig = $('.viz-ad');
    if (!fig) return;
    var pkt = $('.pkt', fig), btn = $('[data-fail]', fig), status = $('.viz-status', fig);
    var dc1 = $('.n-dc1', fig);
    var downParts = [$('.node-down', dc1), $('.down-mark', dc1), $('.lk-dc1-down', fig)];
    var dc1Text = $$('text', dc1), normalLink = $('.lk-dc1', fig);
    var P = { dc1: $('#mp-dc1', fig), dc2: $('#mp-dc2', fig), fic: $('#mp-fic', fig) };
    var MSG = {
      ok: "Les deux contrôleurs se partagent l'authentification : chacun répond aux requêtes des postes.",
      ko: "DC-01 est hors service : DNS, DHCP et authentification basculent sur DC-02. Le domaine reste disponible et les utilisateurs ne voient rien."
    };
    var down = false, hop = 0, live = false, run = null;
    var adSvg = $('svg', fig), links = $$('.ad-links > *', fig), narrowAd = window.matchMedia('(max-width: 600px)');
    var VIA = 'M170 142 L170 204 L48 204 Q40 204 40 212 ';
    var L = {
      wide: {
        box: '0 0 640 300', cli: '', sw: '', srv: '',
        dc1: 'M152 150 L330 150 C 378 150, 384 68, 430 68', dc2: 'M152 150 L430 150', fic: 'M152 150 L330 150 C 378 150, 384 232, 430 232',
        lk: ['M330 150 C 378 150, 384 68, 430 68', 'M330 150 C 378 150, 384 68, 430 68', 'M330 150 L 430 150', 'M330 150 C 378 150, 384 232, 430 232', [152, 150, 250, 150]]
      },
      // sur téléphone : postes en haut, switch au milieu, les trois serveurs empilés le long d'un tronc
      tall: {
        box: '0 0 340 526', cli: 'translate(85 -72)', sw: 'translate(-120 54)', srv: 'translate(-355 250)',
        dc1: VIA + 'L40 310 Q40 318 48 318 L75 318', dc2: VIA + 'L40 392 Q40 400 48 400 L75 400', fic: VIA + 'L40 474 Q40 482 48 482 L75 482',
        lk: ['M40 300 L40 310 Q40 318 48 318 L75 318', 'M40 300 L40 310 Q40 318 48 318 L75 318', 'M130 204 L48 204 Q40 204 40 212 L40 392 Q40 400 48 400 L75 400', 'M40 392 L40 474 Q40 482 48 482 L75 482', [170, 142, 170, 182]]
      }
    };
    function layoutAd() {
      var k = narrowAd.matches ? L.tall : L.wide;
      adSvg.setAttribute('viewBox', k.box);
      $('.ad-clients', fig).setAttribute('transform', k.cli);
      $('.ad-sw', fig).setAttribute('transform', k.sw);
      $('.ad-servers', fig).setAttribute('transform', k.srv);
      P.dc1.setAttribute('d', k.dc1); P.dc2.setAttribute('d', k.dc2); P.fic.setAttribute('d', k.fic);
      links.forEach(function (el, i) {
        var v = k.lk[i];
        if (el.tagName.toLowerCase() === 'line') { el.setAttribute('x1', v[0]); el.setAttribute('y1', v[1]); el.setAttribute('x2', v[2]); el.setAttribute('y2', v[3]); }
        else el.setAttribute('d', v);
      });
    }
    layoutAd();
    if (narrowAd.addEventListener) narrowAd.addEventListener('change', layoutAd); else narrowAd.addListener(layoutAd);
    put(pkt, { opacity: 0 });
    put(downParts, { opacity: 0 });

    function pick() {
      hop++;
      if (hop % 3 === 0) return 'fic';
      if (down) return 'dc2';
      return hop % 2 === 0 ? 'dc2' : 'dc1';
    }
    function send() {
      if (!live) return;
      var path = P[pick()];
      run = G.timeline({ onComplete: function () { run = G.delayedCall(0.35, send); } })
        .set(pkt, { opacity: 0 })
        .to(pkt, { duration: 1.25, ease: 'none', motionPath: { path: path, align: path, alignOrigin: [0.5, 0.5] } }, 0)
        .to(pkt, { opacity: 1, duration: 0.12 }, 0)
        .to(pkt, { opacity: 0, duration: 0.15 }, 1.1);
    }
    if (motion) {
      var adST = null;
      var sync = function (st) {
        live = !!st && st.isActive && isShown(fig);
        if (live && !run) send();
        if (!live && run) { run.kill(); run = null; put(pkt, { opacity: 0 }); }
      };
      adST = ScrollTrigger.create({ trigger: fig, start: 'top 85%', end: 'bottom 10%', onToggle: sync });
      fig.addEventListener('fold:show', function () { sync(adST); });
      fig.addEventListener('fold:hide', function () { sync(adST); });
    }

    btn.addEventListener('click', function () {
      down = !down;
      btn.setAttribute('aria-pressed', down ? 'true' : 'false');
      btn.textContent = down ? 'Rétablir DC-01' : 'Simuler la panne de DC-01';
      status.textContent = down ? MSG.ko : MSG.ok;
      go(downParts, { opacity: down ? 1 : 0, duration: 0.35, ease: 'power2.out' });
      go(normalLink, { opacity: down ? 0 : 1, duration: 0.35 });
      go(dc1Text, { opacity: down ? 0.4 : 1, duration: 0.35 });
      if (motion && down) G.fromTo(dc1, { x: -3 }, { x: 0, duration: 0.4, ease: 'elastic.out(1, 0.3)' });
    });
  })();

  // Les polices modifient les hauteurs : on recalcule les déclencheurs.
  if (hasG && d.fonts && d.fonts.ready) d.fonts.ready.then(function () { ScrollTrigger.refresh(); });
})();
