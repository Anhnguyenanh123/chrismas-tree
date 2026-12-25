(() => {
  'use strict';

  const TreeApp = (window.TreeApp = window.TreeApp || {});
  const clamp = TreeApp.clamp;

  // Palette matches the tree lights and the winter scene accents.
  const PALETTE = [
    '255, 226, 122', // gold
    '255, 90, 106',  // red
    '126, 203, 255', // blue
    '140, 226, 150', // green
    '236, 246, 255', // white
    '214, 140, 255', // violet
    '120, 240, 230', // cyan
    '255, 168, 96',  // amber
    '255, 140, 200'  // pink
  ];
  const GLYPHS = ['.', '*', '+', '·', 'o', 'x'];

  // Each shell picks a shape so no two bursts look alike.
  const BURST_STYLES = ['ring', 'willow', 'palm', 'chrys'];

  /**
   * ASCII fireworks drawn in the sky layer. Rockets rise from the ground, burst
   * into a shower of particles that fall under gravity and fade, and the whole
   * system idles at zero cost while nothing is in flight.
   */
  TreeApp.createFireworks = function createFireworks(canvasEl) {
    const ctx = canvasEl && canvasEl.getContext ? canvasEl.getContext('2d') : null;
    if (!ctx) {
      return { resize() { }, step() { }, launch() { }, celebrate() { }, getActiveCount() { return 0; } };
    }

    let width = 0;
    let height = 0;

    const rockets = [];
    const particles = [];
    // Higher pools let the busier cadence fill the sky, while the caps still
    // bound the per-frame glyph count so the display never turns into clutter.
    const MAX_ROCKETS = 10;
    const MAX_PARTICLES = 1300;
    let nextAmbient = 6;

    function pickColor() {
      return PALETTE[(Math.random() * PALETTE.length) | 0];
    }

    function resize() {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      // A resize only changes the sky bounds; in-flight sparks keep flying.
    }

    /** Send a rocket up from the ground that bursts near `targetY`. */
    function launch(x, targetY, color) {
      if (rockets.length >= MAX_ROCKETS) return;
      rockets.push({
        x: clamp(x, 24, width - 24),
        y: height + 6,
        vy: -(height * 0.52 + Math.random() * height * 0.14),
        targetY: clamp(targetY, height * 0.08, height * 0.46),
        color: color || pickColor(),
        style: BURST_STYLES[(Math.random() * BURST_STYLES.length) | 0],
        trailAcc: 0
      });
    }

    /**
     * Burst at a point. `style` shapes the shower so each reveal reads
     * differently: an even ring, a slow drooping willow, a handful of thick
     * palm fronds, or a dense chrysanthemum sphere.
     */
    function burst(x, y, color, size, style) {
      const palette = color || pickColor();
      const count = Math.min(size || 72, MAX_PARTICLES - particles.length);
      const kind = style || 'ring';

      for (let i = 0; i < count; i++) {
        const t = i / count;
        let ang;
        let speed;
        let maxLife;
        let gravity = 46;

        if (kind === 'willow') {
          ang = t * Math.PI * 2 + Math.random() * 0.25;
          speed = 42 + Math.random() * 46;
          maxLife = 1.5 + Math.random() * 0.9;
          gravity = 74;
        } else if (kind === 'palm') {
          // Seven thick fronds rather than an even wash of sparks.
          ang = ((i % 7) / 7) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
          speed = 90 + Math.random() * 70;
          maxLife = 1.1 + Math.random() * 0.6;
        } else if (kind === 'chrys') {
          ang = Math.random() * Math.PI * 2;
          speed = 28 + Math.random() * 112;
          maxLife = 1.0 + Math.random() * 0.7;
        } else {
          ang = t * Math.PI * 2 + Math.random() * 0.12;
          speed = 70 + Math.random() * 96;
          maxLife = 0.85 + Math.random() * 0.7;
        }

        particles.push({
          x: x,
          y: y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          life: 0,
          maxLife: maxLife,
          // A quarter of the sparks take a contrasting colour for sparkle.
          color: Math.random() < 0.25 ? pickColor() : palette,
          glyph: GLYPHS[(Math.random() * GLYPHS.length) | 0],
          size: kind === 'palm' ? 13 + Math.floor(Math.random() * 3) : 10 + Math.floor(Math.random() * 4),
          gravity: gravity
        });
      }
    }

    /**
     * A celebratory display for a discovered secret. Both shells are launched
     * from the ground and climb to the secret's height before bursting, so the
     * payoff reads as a firework rising out of the scene rather than a flash
     * appearing in mid-air.
     */
    function celebrate(x, y) {
      const bx = clamp(x, 40, width - 40);
      launch(bx, y, null);
      for (let i = 0; i < 2; i++) {
        const ox = (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 110);
        const oy = -(30 + Math.random() * 80);
        launch(clamp(bx + ox, 40, width - 40), y + oy, null);
      }
    }

    function updateRockets(dt) {
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.y += r.vy * dt;
        if (r.y <= r.targetY) {
          burst(r.x, r.targetY, r.color, 70, r.style);
          rockets.splice(i, 1);
        }
      }
    }

    function updateAndDrawParticles(dt) {
      if (particles.length === 0) return;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - 1.1 * dt;
        p.vy = p.vy * (1 - 1.1 * dt) + (p.gravity || 46) * dt;

        const progress = p.life / p.maxLife;
        // Twinkle on the way down so the shower shimmers rather than slides.
        const twinkle = 0.65 + Math.sin(p.life * 26 + p.x * 0.2) * 0.35;
        const alpha = (1 - progress) * twinkle;
        ctx.font = `${p.size}px Consolas, "SFMono-Regular", Menlo, monospace`;
        ctx.fillStyle = `rgba(${p.color}, ${alpha.toFixed(3)})`;
        ctx.fillText(p.glyph, p.x, p.y);
      }
    }

    function drawRockets() {
      if (rockets.length === 0) return;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '11px Consolas, "SFMono-Regular", Menlo, monospace';
      for (let i = 0; i < rockets.length; i++) {
        const r = rockets[i];
        ctx.fillStyle = 'rgba(255, 244, 210, 0.85)';
        ctx.fillText('|', r.x, r.y);
        // Short fading plume trailing the rocket.
        for (let t = 1; t <= 3; t++) {
          const a = 0.34 * (1 - t / 4);
          ctx.fillStyle = `rgba(255, 226, 150, ${a.toFixed(3)})`;
          ctx.fillText('·', r.x, r.y + t * 7);
        }
      }
    }

    /** Ambient display on a brisk but bounded cadence, with extra shells often. */
    function scheduleAmbient(dt) {
      nextAmbient -= dt;
      if (nextAmbient > 0) return;
      nextAmbient = 8 + Math.random() * 7;
      launch(width * (0.14 + Math.random() * 0.72), height * (0.14 + Math.random() * 0.26));
      if (Math.random() < 0.55 && rockets.length < MAX_ROCKETS) {
        launch(width * (0.14 + Math.random() * 0.72), height * (0.16 + Math.random() * 0.24));
      }
      if (Math.random() < 0.22 && rockets.length < MAX_ROCKETS) {
        launch(width * (0.14 + Math.random() * 0.72), height * (0.18 + Math.random() * 0.22));
      }
    }

    function step(dt) {
      scheduleAmbient(dt);
      updateRockets(dt);
      drawRockets();
      updateAndDrawParticles(dt);
    }

    function getActiveCount() {
      return rockets.length + particles.length;
    }

    return { resize, step, launch, celebrate, burst, getActiveCount };
  };
})();
