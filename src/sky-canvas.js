(() => {
  'use strict';

  const TreeApp = (window.TreeApp = window.TreeApp || {});
  const clamp = TreeApp.clamp;

  TreeApp.createSkyBackdrop = function createSkyBackdrop(canvasEl) {
    const ctx = canvasEl && canvasEl.getContext ? canvasEl.getContext('2d') : null;
    if (!ctx) {
      return {
        resize() {},
        step() {},
        getHotspots() { return []; },
        setHovered() {}
      };
    }

    let width = 0;
    let height = 0;
    let dpr = 1;
    let time = 0;

    let stars = [];
    let constellations = [];
    let brightStar = null;
    let mistWisps = [];
    let shootingStar = null;
    let nextMeteorIn = 2.5;
    let hoveredId = null;

    function buildStars() {
      const count = clamp(Math.round((width * height) / 11000), 45, 130);
      const glyphs = ['·', '.', '+', '*'];
      stars = Array.from({ length: count }, (_, i) => {
        const yBias = Math.pow(Math.random(), 1.15) * 0.78;
        const r = Math.random();
        const glyph = r < 0.72 ? (r < 0.38 ? glyphs[0] : glyphs[1]) : (r < 0.90 ? glyphs[2] : glyphs[3]);
        const isTiny = glyph === '·' || glyph === '.';
        return {
          x: ((i * 0.61803398875) % 1) * width + (Math.random() - 0.5) * 32,
          y: 12 + yBias * height,
          glyph,
          isTiny,
          driftSpeed: isTiny ? 1.4 + Math.random() * 2.4 : 0,
          phase: Math.random() * Math.PI * 2,
          freq: 0.7 + Math.random() * 1.9,
          baseAlpha: glyph === '*' || glyph === '+' ? 0.22 + Math.random() * 0.24 : 0.13 + Math.random() * 0.20,
          tint: Math.random() < 0.24 ? '255, 226, 122' : Math.random() < 0.55 ? '186, 222, 245' : '218, 236, 228',
          size: glyph === '*' ? 11 : glyph === '+' ? 10 : 9 + Math.floor(Math.random() * 2)
        };
      });

      // Two quiet constellations. One point in the first constellation is the
      // bright star (the findable secret) -- it carries a cross-flare.
      const rawConstellations = [
        [
          [0.10, 0.16],
          [0.15, 0.12],
          [0.20, 0.17],
          [0.25, 0.13],
          [0.28, 0.20],
          [0.22, 0.24],
          [0.18, 0.19]
        ],
        [
          [0.74, 0.26],
          [0.79, 0.22],
          [0.85, 0.25],
          [0.90, 0.30],
          [0.82, 0.33]
        ]
      ];

      constellations = rawConstellations.map((pts, ci) =>
        pts.map(([rx, ry]) => ({
          x: rx * width,
          y: ry * height,
          isBright: ci === 0 && false // filled below
        }))
      );

      // Mark the middle point of the first constellation as the bright star.
      const first = constellations[0];
      const brightIdx = Math.floor(first.length / 2);
      first[brightIdx].isBright = true;
      brightStar = first[brightIdx];
    }

    function resize() {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvasEl.width = Math.floor(width * dpr);
      canvasEl.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      buildStars();
    }

    function drawSkyGradient() {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#030605');
      grad.addColorStop(0.55, '#050907');
      grad.addColorStop(1, '#0c1813');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      const glowX = width * 0.5;
      const glowY = height * 0.44;
      const glowR = Math.max(180, Math.min(width, height) * 0.44);
      const treeGlow = ctx.createRadialGradient(glowX, glowY, glowR * 0.08, glowX, glowY, glowR);
      treeGlow.addColorStop(0, 'rgba(34, 128, 62, 0.13)');
      treeGlow.addColorStop(0.55, 'rgba(18, 72, 34, 0.05)');
      treeGlow.addColorStop(1, 'rgba(18, 72, 34, 0)');
      ctx.fillStyle = treeGlow;
      ctx.fillRect(0, 0, width, height);
    }

    function drawAurora() {
      const bands = [
        { yBase: height * 0.17, amp: 18, thick: height * 0.11, color: '46, 168, 74', alpha: 0.040, speed: 0.22, offset: 0.0 },
        { yBase: height * 0.23, amp: 14, thick: height * 0.09, color: '126, 203, 255', alpha: 0.032, speed: 0.17, offset: 1.8 }
      ];

      for (let bi = 0; bi < bands.length; bi++) {
        const b = bands[bi];
        const grad = ctx.createLinearGradient(0, b.yBase - b.thick, 0, b.yBase + b.thick);
        grad.addColorStop(0, `rgba(${b.color}, 0)`);
        grad.addColorStop(0.5, `rgba(${b.color}, ${b.alpha})`);
        grad.addColorStop(1, `rgba(${b.color}, 0)`);

        ctx.beginPath();
        const step = 36;
        for (let x = 0; x <= width + step; x += step) {
          const px = Math.min(width, x);
          const wave = Math.sin(px * 0.004 + time * b.speed + b.offset) * b.amp;
          const y = b.yBase - b.thick * 0.5 + wave;
          if (x === 0) ctx.moveTo(px, y);
          else ctx.lineTo(px, y);
        }
        for (let x = width; x >= 0; x -= step) {
          const wave = Math.sin(x * 0.004 + time * b.speed + b.offset + 0.6) * b.amp;
          const y = b.yBase + b.thick * 0.5 + wave;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }
    }

    function drawConstellations() {
      ctx.save();
      ctx.lineWidth = 0.8;
      for (let ci = 0; ci < constellations.length; ci++) {
        const chain = constellations[ci];
        if (width < 560 && ci === 1) continue;

        ctx.strokeStyle = 'rgba(176, 212, 224, 0.05)';
        ctx.beginPath();
        for (let i = 0; i < chain.length; i++) {
          const pt = chain[i];
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        for (let i = 0; i < chain.length; i++) {
          const pt = chain[i];
          const pulse = 0.25 + Math.sin(time * 1.1 + i + ci) * 0.10;
          if (pt.isBright) {
            const isHover = hoveredId === 'bright-star';
            const twinkle = isHover ? 0.95 : 0.55 + Math.sin(time * 1.6 + i) * 0.25;
            const arm = (isHover ? 9 : 5) + Math.sin(time * 1.6 + i) * 1.5;

            ctx.strokeStyle = `rgba(255, 230, 150, ${(twinkle * 0.6).toFixed(3)})`;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(pt.x - arm, pt.y);
            ctx.lineTo(pt.x + arm, pt.y);
            ctx.moveTo(pt.x, pt.y - arm);
            ctx.lineTo(pt.x, pt.y + arm);
            ctx.stroke();

            ctx.fillStyle = isHover ? 'rgba(255, 255, 255, 1)' : `rgba(255, 240, 180, ${twinkle.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, isHover ? 2.4 : 1.8, 0, Math.PI * 2);
            ctx.fill();

            if (isHover) {
              const g = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, 26);
              g.addColorStop(0, 'rgba(255, 230, 150, 0.35)');
              g.addColorStop(1, 'rgba(255, 230, 150, 0)');
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, 26, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            ctx.fillStyle = `rgba(210, 232, 240, ${pulse.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    function drawStars(dt) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (s.isTiny && dt > 0) {
          s.x += s.driftSpeed * dt;
          if (s.x > width + 8) s.x = -8;
        }
        const alpha = clamp(s.baseAlpha + Math.sin(time * s.freq + s.phase) * 0.11, 0.04, 0.54);
        ctx.font = `${s.size}px Consolas, "SFMono-Regular", Menlo, monospace`;
        ctx.fillStyle = `rgba(${s.tint}, ${alpha.toFixed(3)})`;
        ctx.fillText(s.glyph, s.x, s.y);
      }
    }

    function getMoonLayout() {
      return {
        x: width * (width < 600 ? 0.85 : 0.87),
        y: clamp(height * 0.14, 46, 125),
        r: width < 500 ? 14 : 18
      };
    }

    function drawMoon() {
      const { x: moonX, y: moonY, r: R } = getMoonLayout();
      const isHover = hoveredId === 'moon';

      ctx.save();
      ctx.translate(moonX, moonY);

      const halo = ctx.createRadialGradient(0, 0, R * 0.4, 0, 0, R * (isHover ? 5.5 : 4.2));
      halo.addColorStop(0, isHover ? 'rgba(255, 240, 180, 0.30)' : 'rgba(255, 226, 122, 0.18)');
      halo.addColorStop(0.45, 'rgba(255, 226, 122, 0.05)');
      halo.addColorStop(1, 'rgba(255, 226, 122, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, R * (isHover ? 5.5 : 4.2), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isHover ? 'rgba(30, 46, 38, 0.50)' : 'rgba(18, 32, 26, 0.42)';
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.96, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(-0.34);
      const d = R * 0.48;
      const R2 = R * 0.92;
      const ix = (R2 * R2 - R * R - d * d) / (2 * d);
      const iy = Math.sqrt(Math.max(0, R * R - ix * ix));
      const a1 = Math.atan2(iy, ix);
      const a2 = Math.atan2(iy, ix + d);

      ctx.fillStyle = isHover ? 'rgba(255, 250, 220, 0.98)' : 'rgba(255, 232, 148, 0.86)';
      ctx.beginPath();
      ctx.arc(0, 0, R, -a1, a1, false);
      ctx.arc(-d, 0, R2, a2, -a2, true);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    function updateAndDrawMeteor(dt) {
      if (!shootingStar) {
        nextMeteorIn -= dt;
        if (nextMeteorIn <= 0) {
          const fromLeft = Math.random() < 0.65;
          shootingStar = {
            x: width * (fromLeft ? 0.12 + Math.random() * 0.30 : 0.60 + Math.random() * 0.25),
            y: height * (0.06 + Math.random() * 0.16),
            vx: (fromLeft ? 1 : -1) * (240 + Math.random() * 110),
            vy: 85 + Math.random() * 55,
            life: 0,
            maxLife: 0.75 + Math.random() * 0.25
          };
          nextMeteorIn = 5.5 + Math.random() * 5.0;
        }
        return;
      }

      shootingStar.life += dt;
      if (shootingStar.life >= shootingStar.maxLife) {
        shootingStar = null;
        return;
      }

      shootingStar.x += shootingStar.vx * dt;
      shootingStar.y += shootingStar.vy * dt;

      const p = shootingStar.life / shootingStar.maxLife;
      const alpha = Math.sin(p * Math.PI) * 0.72;
      const tailX = shootingStar.x - shootingStar.vx * 0.18;
      const tailY = shootingStar.y - shootingStar.vy * 0.18;

      const grad = ctx.createLinearGradient(tailX, tailY, shootingStar.x, shootingStar.y);
      grad.addColorStop(0, 'rgba(202, 232, 255, 0)');
      grad.addColorStop(1, `rgba(236, 246, 255, ${alpha.toFixed(3)})`);

      ctx.save();
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(shootingStar.x, shootingStar.y);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 244, 200, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(shootingStar.x, shootingStar.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function updateAndDrawMist(dt) {
      for (let i = 0; i < mistWisps.length; i++) {
        const m = mistWisps[i];
        m.x += m.speed * dt;
        if (m.x - m.w > width) m.x = -m.w;

        const grad = ctx.createRadialGradient(m.x, m.y, 4, m.x, m.y, m.w * 0.5);
        grad.addColorStop(0, 'rgba(170, 210, 192, 0.032)');
        grad.addColorStop(1, 'rgba(170, 210, 192, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(m.x - m.w * 0.5, m.y - m.h, m.w, m.h * 2);
      }
    }

    function step(dt, clear = true) {
      time += dt;
      if (clear) {
        ctx.clearRect(0, 0, width, height);
      }
      drawSkyGradient();
      drawAurora();
      drawConstellations();
      drawStars(dt);
      drawMoon();
      updateAndDrawMeteor(dt);
      updateAndDrawMist(dt);
    }

    function setHovered(id) {
      hoveredId = id;
    }

    function getHotspots() {
      const spots = [];
      const moon = getMoonLayout();
      spots.push({
        id: 'moon',
        x: moon.x,
        y: moon.y,
        radius: Math.max(30, moon.r + 16),
        clue: 'Look up toward the crescent moon'
      });

      if (brightStar) {
        spots.push({
          id: 'bright-star',
          x: brightStar.x,
          y: brightStar.y,
          radius: 24,
          clue: 'Find the bright cross-shaped star in the constellation'
        });
      }
      return spots;
    }

    function getStats() {
      return { stars: stars.length, constellations: constellations.length };
    }

    return { resize, step, getHotspots, setHovered, getStats };
  };
})();
