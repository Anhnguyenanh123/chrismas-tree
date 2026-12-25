(() => {
  'use strict';

  const TreeApp = (window.TreeApp = window.TreeApp || {});

  /** Anything that reads as "interactive" for the hover state. */
  const INTERACTIVE =
    'a[href], button, input, select, textarea, label, summary, [role="button"], [data-ui]';

  const IDLE_DELAY = 2.4;    // seconds of stillness before the ornament sleeps
  const MAX_SPARKS = 96;     // fixed pool: no allocation, no unbounded growth
  const SPARK_CHARS = ['\u00b7', '+', '*', '\u00b0'];
  const MONO = 'Consolas, "SFMono-Regular", Menlo, monospace';

  function media(query, fallback) {
    return window.matchMedia ? window.matchMedia(query).matches : fallback;
  }

  /**
   * A gold aura, a softly lagging ring and a trail of ASCII sparks that follow
   * the pointer. Purely decorative: it draws to its own canvas above the scene,
   * never takes input, and bows out entirely on touch-only or reduced-motion
   * setups so the native cursor and every existing gesture keep working.
   */
  TreeApp.createCursorFx = function createCursorFx(canvasEl) {
    const ctx = canvasEl && canvasEl.getContext ? canvasEl.getContext('2d') : null;

    // An effect that chases the cursor is exactly what a reduced-motion user
    // asked us not to do, and a touch screen has no cursor to chase.
    const enabled = !!ctx &&
      media('(hover: hover) and (pointer: fine)', true) &&
      !media('(prefers-reduced-motion: reduce)', false);

    if (!enabled) {
      if (canvasEl) canvasEl.style.display = 'none';
      return { resize() { }, step() { } };
    }

    let width = 1;
    let height = 1;
    let dpr = 1;

    let alpha = 0;      // master fade: 0 asleep, 1 fully lit
    let since = 0;      // seconds since the last pointer activity
    let hover = false;  // pointer is over an interactive element
    let press = 0;      // spike on click, decays back to 0
    let hidden = true;  // canvas pulled out of compositing while asleep

    const pointer = { x: 0, y: 0, has: false };
    const aura = { x: 0, y: 0 };
    const ring = { x: 0, y: 0, r: 20 };

    const sparks = new Array(MAX_SPARKS);
    for (let i = 0; i < MAX_SPARKS; i++) {
      sparks[i] = { alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, ch: '\u00b7' };
    }
    let sparkNext = 0;
    let sparkCount = 0;

    // Only the rectangle touched last frame is ever cleared, so the cost per
    // frame stays proportional to the ornament rather than to the viewport.
    const dirty = { x0: 0, y0: 0, x1: -1, y1: -1 };

    let glow = null; // pre-rendered radial sprite, blitted instead of re-gradiented

    function buildGlow() {
      const size = 128;
      const sprite = document.createElement('canvas');
      sprite.width = size;
      sprite.height = size;
      const g = sprite.getContext('2d');
      const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      grad.addColorStop(0, 'rgba(255, 236, 168, 1)');
      grad.addColorStop(0.28, 'rgba(255, 214, 96, 0.55)');
      grad.addColorStop(0.62, 'rgba(255, 186, 56, 0.16)');
      grad.addColorStop(1, 'rgba(255, 170, 40, 0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      glow = sprite;
    }

    function resize() {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvasEl.width = Math.floor(width * dpr);
      canvasEl.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      dirty.x1 = -1;
      dirty.y1 = -1;

      if (!glow) buildGlow();
      if (!pointer.has) {
        pointer.x = width / 2;
        pointer.y = height / 2;
        aura.x = pointer.x;
        aura.y = pointer.y;
        ring.x = pointer.x;
        ring.y = pointer.y;
      }
    }

    function isInteractive(el) {
      return !!(el && el.closest && el.closest(INTERACTIVE));
    }

    function spawn(x, y, spread) {
      const p = sparks[sparkNext];
      sparkNext = (sparkNext + 1) % MAX_SPARKS;
      if (!p.alive) sparkCount++;

      const ang = Math.random() * Math.PI * 2;
      const speed = spread * (0.35 + Math.random() * 0.65);
      p.alive = true;
      p.x = x + (Math.random() - 0.5) * 8;
      p.y = y + (Math.random() - 0.5) * 8;
      p.vx = Math.cos(ang) * speed;
      p.vy = Math.sin(ang) * speed - 8;
      p.max = 0.55 + Math.random() * 0.7;
      p.life = p.max;
      p.ch = SPARK_CHARS[(Math.random() * SPARK_CHARS.length) | 0];
    }

    function onMove(e) {
      if (e.pointerType === 'touch') return;

      const dist = Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y);
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      if (!pointer.has) {
        aura.x = ring.x = pointer.x;
        aura.y = ring.y = pointer.y;
        pointer.has = true;
      }
      since = 0;

      if (dist > 0.8) {
        const n = Math.min(3, Math.round(dist / 14));
        for (let i = 0; i < n; i++) spawn(ring.x, ring.y, 14);
      }
    }

    function onDown(e) {
      if (e.pointerType === 'touch') return;
      press = 1;
      since = 0;
      if (!pointer.has) {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        aura.x = ring.x = pointer.x;
        aura.y = ring.y = pointer.y;
        pointer.has = true;
      }
      for (let i = 0; i < 16; i++) spawn(e.clientX, e.clientY, 110);
    }

    function onOver(e) {
      hover = isInteractive(e.target);
      since = 0;
    }

    function onOut(e) {
      hover = isInteractive(e.relatedTarget);
      since = 0;
    }

    function onSleep() {
      pointer.has = false;
    }

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerover', onOver, { passive: true });
    window.addEventListener('pointerout', onOut, { passive: true });
    window.addEventListener('blur', onSleep);
    document.addEventListener('mouseleave', onSleep);

    function step(dt) {
      since += dt;
      if (press > 0) press = Math.max(0, press - dt * 3.2);

      if (pointer.has) {
        // Frame-rate independent easing: the aura snaps, the ring trails.
        const kAura = 1 - Math.exp(-24 * dt);
        const kRing = 1 - Math.exp(-11 * dt);
        aura.x += (pointer.x - aura.x) * kAura;
        aura.y += (pointer.y - aura.y) * kAura;
        ring.x += (pointer.x - ring.x) * kRing;
        ring.y += (pointer.y - ring.y) * kRing;
      }

      const target = pointer.has && since < IDLE_DELAY ? 1 : 0;
      alpha += (target - alpha) * (1 - Math.exp(-(target > alpha ? 9 : 3.4) * dt));

      const ringTarget = (hover ? 30 : 20) * (1 - press * 0.42) + 2.5;
      ring.r += (ringTarget - ring.r) * (1 - Math.exp(-16 * dt));

      for (let i = 0; i < MAX_SPARKS; i++) {
        const p = sparks[i];
        if (!p.alive) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.alive = false;
          sparkCount--;
          continue;
        }
        const drag = 1 - 1.6 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= drag;
        p.vy = p.vy * drag - 12 * dt;
      }

      draw();
    }

    function draw() {
      const lit = alpha > 0.004;
      if (!lit && sparkCount === 0) {
        if (dirty.x1 >= dirty.x0) {
          ctx.clearRect(dirty.x0, dirty.y0, dirty.x1 - dirty.x0, dirty.y1 - dirty.y0);
          dirty.x0 = 0;
          dirty.y0 = 0;
          dirty.x1 = -1;
          dirty.y1 = -1;
        }
        if (!hidden) {
          hidden = true;
          canvasEl.style.visibility = 'hidden';
        }
        return;
      }
      if (hidden) {
        hidden = false;
        canvasEl.style.visibility = '';
      }

      // Union of this frame's footprint and the last one, so the strip the
      // ornament just left behind is wiped without touching the whole canvas.
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      const mark = (cx, cy, r) => {
        if (cx - r < x0) x0 = cx - r;
        if (cy - r < y0) y0 = cy - r;
        if (cx + r > x1) x1 = cx + r;
        if (cy + r > y1) y1 = cy + r;
      };

      const glowR = (hover ? 96 : 76) * (1 + press * 0.22);
      if (lit) {
        mark(aura.x, aura.y, glowR);
        mark(ring.x, ring.y, ring.r + 6);
      }
      for (let i = 0; i < MAX_SPARKS; i++) {
        if (sparks[i].alive) mark(sparks[i].x, sparks[i].y, 10);
      }
      if (dirty.x1 >= dirty.x0) {
        if (dirty.x0 < x0) x0 = dirty.x0;
        if (dirty.y0 < y0) y0 = dirty.y0;
        if (dirty.x1 > x1) x1 = dirty.x1;
        if (dirty.y1 > y1) y1 = dirty.y1;
      }

      x0 = Math.max(0, Math.floor(x0));
      y0 = Math.max(0, Math.floor(y0));
      x1 = Math.min(width, Math.ceil(x1));
      y1 = Math.min(height, Math.ceil(y1));
      const w = x1 - x0;
      const h = y1 - y0;
      if (w <= 0 || h <= 0) return;
      ctx.clearRect(x0, y0, w, h);

      // Additive blending everywhere: nothing the ornament draws can darken or
      // occlude the scene underneath it.
      ctx.globalCompositeOperation = 'lighter';

      if (lit) {
        ctx.globalAlpha = alpha * (hover ? 0.5 : 0.34);
        ctx.drawImage(glow, aura.x - glowR, aura.y - glowR, glowR * 2, glowR * 2);

        ctx.globalAlpha = alpha * (hover ? 0.95 : 0.6);
        ctx.strokeStyle = hover ? 'rgba(255, 246, 200, 1)' : 'rgba(255, 226, 122, 1)';
        ctx.lineWidth = hover ? 1.8 : 1.2;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (sparkCount > 0) {
        ctx.font = '13px ' + MONO;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255, 234, 150, 1)';
        for (let i = 0; i < MAX_SPARKS; i++) {
          const p = sparks[i];
          if (!p.alive) continue;
          ctx.globalAlpha = alpha * Math.min(1, (p.life / p.max) * 1.6) * 0.85;
          ctx.fillText(p.ch, p.x, p.y);
        }
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      dirty.x0 = x0;
      dirty.y0 = y0;
      dirty.x1 = x1;
      dirty.y1 = y1;
    }

    return { resize, step };
  };
})();
