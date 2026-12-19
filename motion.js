/* D3 Motion runtime (inline, tanpa modul — aman untuk file:// dan GitHub Pages)
   Spring physics + magnetic buttons + odometer counters + stagger reveal. */
(function () {
  'use strict';

  const SPRING_PRESETS = {
    follow: { stiffness: 900, damping: 50 },
    settle: { stiffness: 280, damping: 22 },
    soft: { stiffness: 260, damping: 24 },
    lead: { stiffness: 620, damping: 36 },
    trail: { stiffness: 190, damping: 19 },
    pop: { stiffness: 520, damping: 16 },
    fade: { stiffness: 420, damping: 32 }
  };

  function createSpring(initial, preset) {
    const cfg = Object.assign({}, SPRING_PRESETS[preset || 'settle']);
    let x = initial || 0, v = 0, target = x;
    return {
      get value() { return x; },
      setTarget(next) { target = next; },
      snap(next) { x = next; target = next; v = 0; },
      step(dt) {
        const steps = Math.max(1, Math.ceil((dt || 1 / 60) / (1 / 120)));
        const h = (dt || 1 / 60) / steps;
        for (let i = 0; i < steps; i++) {
          const force = -cfg.stiffness * (x - target) - cfg.damping * v;
          v += force * h;
          x += v * h;
        }
        return x;
      }
    };
  }

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Odometer: angka menghitung naik dengan spring ---------- */
  function countTo(el, to, opts) {
    const dur = (opts && opts.dur) || 900;
    const suffix = (opts && opts.suffix) || '';
    const from = parseFloat(el.dataset.prev || '0') || 0;
    el.dataset.prev = String(to);
    if (reduceMotion || from === to) { el.textContent = to + suffix; return; }
    const start = performance.now();
    const sp = createSpring(from, 'soft');
    sp.setTarget(to);
    function frame(now) {
      const t = Math.min(1, (now - start) / dur);
      const val = t >= 1 ? to : Math.round(sp.step(1 / 60));
      el.textContent = val + suffix;
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- Magnetic button: pointer tracking spring-follow ---------- */
  function magnetic(el) {
    if (reduceMotion) return;
    const xSp = createSpring(0, 'follow');
    const ySp = createSpring(0, 'follow');
    let raf = null, active = false;
    function tick() {
      const x = xSp.step(1 / 60), y = ySp.step(1 / 60);
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      if (Math.abs(x) > 0.05 || Math.abs(y) > 0.05 || active) {
        raf = requestAnimationFrame(tick);
      } else {
        el.style.transform = '';
        raf = null;
      }
    }
    function start() { if (!raf) raf = requestAnimationFrame(tick); }
    el.addEventListener('pointermove', function (e) {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      xSp.setTarget(Math.max(-14, Math.min(14, dx * 0.18)));
      ySp.setTarget(Math.max(-10, Math.min(10, dy * 0.18)));
      active = true; start();
    });
    el.addEventListener('pointerleave', function () {
      xSp.setTarget(0); ySp.setTarget(0); active = false; start();
    });
  }

  /* ---------- Stagger reveal kartu ---------- */
  function reveal(root) {
    if (reduceMotion) return;
    const els = (root || document).querySelectorAll('[data-reveal]');
    els.forEach(function (el, i) {
      el.classList.remove('revealed');
      el.style.transitionDelay = Math.min(i * 45, 260) + 'ms';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { el.classList.add('revealed'); });
      });
    });
  }

  /* ---------- Checkbox pop ---------- */
  function popEl(el) {
    if (reduceMotion || !el || !el.animate) return;
    el.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(0.8)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }],
      { duration: 420, easing: 'cubic-bezier(.3,1.4,.5,1)' }
    );
  }

  window.D3Motion = {
    createSpring: createSpring,
    countTo: countTo,
    magnetic: magnetic,
    reveal: reveal,
    pop: popEl,
    reduceMotion: reduceMotion
  };
})();
