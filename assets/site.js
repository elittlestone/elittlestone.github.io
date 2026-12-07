// Ethan Littlestone, personal site. Theme toggle, scroll reveal, and the hero point field.
(function () {
  'use strict';
  var root = document.documentElement;
  var media = window.matchMedia('(prefers-color-scheme: light)');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  function currentTheme() {
    var t = root.getAttribute('data-theme');
    return t || (media.matches ? 'light' : 'dark');
  }

  // Theme toggle
  var toggle = document.querySelector('.theme-toggle');
  function labelToggle() {
    if (!toggle) return;
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    toggle.setAttribute('aria-label', 'Switch to ' + next + ' theme');
    toggle.setAttribute('title', 'Switch to ' + next + ' theme');
  }
  if (toggle) {
    toggle.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) {}
      labelToggle();
      field.recolor();
    });
  }
  media.addEventListener && media.addEventListener('change', function () { labelToggle(); field.recolor(); });
  labelToggle();

  // Nav border on scroll and current-section highlight
  var nav = document.querySelector('.nav');

  // Mobile menu: a disclosure button that shows and hides the section links.
  var menuBtn = document.querySelector('.nav__menu');
  var narrow = window.matchMedia('(max-width: 820px)');
  function setMenu(open, focusBtn) {
    if (!menuBtn) return;
    nav.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.querySelector('.nav__menu-label').textContent = open ? 'Close' : 'Menu';
    if (!open && focusBtn) menuBtn.focus();
  }
  if (menuBtn && nav) {
    menuBtn.hidden = false;
    menuBtn.addEventListener('click', function () { setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'); });
    nav.querySelectorAll('.nav__links a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) setMenu(false, true);
    });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('is-open') && !nav.contains(e.target)) setMenu(false);
    });
    narrow.addEventListener && narrow.addEventListener('change', function () { if (!narrow.matches) setMenu(false); });
  }
  function onScroll() { nav && nav.classList.toggle('is-scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  var links = Array.prototype.slice.call(document.querySelectorAll('.nav__links a'));
  if ('IntersectionObserver' in window && links.length) {
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting && byId[e.target.id]) {
          links.forEach(function (a) { a.removeAttribute('aria-current'); });
          byId[e.target.id].setAttribute('aria-current', 'true');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(byId).forEach(function (id) { var s = document.getElementById(id); if (s) spy.observe(s); });
  }

  // Scroll reveal
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce.matches) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('is-in'); });
  }

  // Hero point field: a few drifting clusters, like cells on a UMAP.
  var field = (function () {
    var canvas = document.querySelector('.hero__field');
    var noop = { recolor: function () {} };
    if (!canvas || !canvas.getContext) return noop;
    var ctx = canvas.getContext('2d');
    var W = 0, H = 0, dpr = 1, pts = [], clusters = [], running = false, visible = true, raf = 0, t0 = 0;
    var palettes = {
      dark: ['#5fd4c4', '#f2b35e', '#8fb3ff', '#e98aa8', '#9be38f', '#c7a6ff'],
      light: ['#0d8a7f', '#c27a14', '#3d6fd6', '#c2456d', '#3f9a3a', '#7b55c7']
    };
    var colors = palettes.dark;

    // Small seeded RNG so the layout is the same on every visit.
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    function gauss() { var u = rnd() || 1e-9, v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * v); }

    function build() {
      seed = 7; pts = []; clusters = [];
      var mobile = W < 700;
      // Clusters sit to the right on wide screens so the name stays clear.
      var centers = mobile
        ? [[.86,.09],[.60,.05],[.97,.34],[.92,.92],[.66,.97],[.36,.96]]
        : [[.62,.28],[.80,.22],[.90,.55],[.70,.70],[.52,.80],[.95,.86]];
      var base = Math.min(W, H);
      centers.forEach(function (c, i) {
        clusters.push({
          x: c[0] * W, y: c[1] * H,
          sx: base * (.05 + rnd() * .05), sy: base * (.03 + rnd() * .04),
          rot: rnd() * Math.PI, color: i
        });
      });
      var n = Math.round(Math.min(1100, (W * H) / 900));
      for (var k = 0; k < n; k++) {
        var cl = clusters[k % clusters.length];
        var gx = gauss() * cl.sx, gy = gauss() * cl.sy;
        var cr = Math.cos(cl.rot), sr = Math.sin(cl.rot);
        pts.push({
          bx: cl.x + gx * cr - gy * sr, by: cl.y + gx * sr + gy * cr,
          r: .8 + rnd() * 1.6, ph: rnd() * 6.283, sp: .15 + rnd() * .35,
          amp: 2 + rnd() * 5, c: cl.color, a: .35 + rnd() * .45
        });
      }
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, rect.width); H = Math.max(1, rect.height);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build(); draw(0);
    }

    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      var s = t / 1000;
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        var x = p.bx + Math.cos(s * p.sp + p.ph) * p.amp;
        var y = p.by + Math.sin(s * p.sp * 1.3 + p.ph) * p.amp;
        ctx.globalAlpha = p.a;
        ctx.fillStyle = colors[p.c];
        ctx.beginPath(); ctx.arc(x, y, p.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      if (!running) return;
      if (!t0) t0 = now;
      draw(now - t0);
      raf = requestAnimationFrame(frame);
    }
    function start() { if (running || reduce.matches || !visible || document.hidden) return; running = true; raf = requestAnimationFrame(frame); }
    function stop() { running = false; cancelAnimationFrame(raf); }

    function recolor() { colors = currentTheme() === 'light' ? palettes.light : palettes.dark; if (!running) draw(0); }

    recolor(); resize();
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 150); });
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; visible ? start() : stop(); }).observe(canvas);
    }
    reduce.addEventListener && reduce.addEventListener('change', function () { reduce.matches ? (stop(), draw(0)) : start(); });
    start();
    return { recolor: recolor };
  })();
})();
