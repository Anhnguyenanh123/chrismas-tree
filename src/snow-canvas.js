(() => {
  'use strict';

  const TreeApp = (window.TreeApp = window.TreeApp || {});
  const clamp = TreeApp.clamp;

  /**
   * Create a subtle full-viewport falling snow backdrop on a `<canvas>`.
   */
  TreeApp.createSnowBackdrop = function createSnowBackdrop(canvasEl) {
    const ctx = canvasEl && canvasEl.getContext ? canvasEl.getContext('2d') : null;
    if (!ctx) {
      return {
        resize() {},
        step() {},
        getFlakeCount() { return 0; }
      };
    }

    const GLYPHS = ['·', '.', '*'];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let time = 0;
    let flakes = [];

    function makeFlake(randomY) {
      const layer = Math.random();
      const isAscii = layer > 0.86;
      const depth = layer < 0.5 ? 0 : layer < 0.86 ? 1 : 2;

      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -12 - Math.random() * 24,
        speed: depth === 0 ? 14 + Math.random() * 14 : depth === 1 ? 24 + Math.random() * 18 : 32 + Math.random() * 20,
        driftAmp: 6 + Math.random() * 14,
        driftFreq: 0.4 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
        radius: depth === 0 ? 0.9 + Math.random() * 0.7 : 1.3 + Math.random() * 1.1,
        alpha: depth === 0 ? 0.14 + Math.random() * 0.14 : depth === 1 ? 0.22 + Math.random() * 0.18 : 0.20 + Math.random() * 0.18,
        tint: Math.random() < 0.22 ? '126, 203, 255' : '216, 234, 224',
        glyph: isAscii ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : null,
        fontSize: 10 + Math.floor(Math.random() * 4)
      };
    }

    function resize() {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvasEl.width = Math.floor(width * dpr);
      canvasEl.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = clamp(Math.round((width * height) / 28000), 18, 46);
      if (flakes.length === 0) {
        flakes = Array.from({ length: targetCount }, () => makeFlake(true));
      } else if (flakes.length < targetCount) {
        while (flakes.length < targetCount) {
          flakes.push(makeFlake(true));
        }
      } else if (flakes.length > targetCount) {
        flakes.length = targetCount;
      }

      for (let i = 0; i < flakes.length; i++) {
        if (flakes[i].x > width) flakes[i].x = Math.random() * width;
        if (flakes[i].y > height) flakes[i].y = Math.random() * height;
      }
    }

    function step(dt, clear = true) {
      time += dt;
      if (clear) {
        ctx.clearRect(0, 0, width, height);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speed * dt;
        const sway = Math.sin(time * f.driftFreq + f.phase) * f.driftAmp * dt;
        f.x += sway;

        if (f.y > height + 14) {
          f.y = -10;
          f.x = Math.random() * width;
        }
        if (f.x < -14) f.x = width + 14;
        else if (f.x > width + 14) f.x = -14;

        ctx.fillStyle = `rgba(${f.tint}, ${f.alpha.toFixed(3)})`;
        if (f.glyph) {
          ctx.font = `${f.fontSize}px Consolas, "SFMono-Regular", Menlo, monospace`;
          ctx.fillText(f.glyph, f.x, f.y);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function getFlakeCount() {
      return flakes.length;
    }

    return { resize, step, getFlakeCount };
  };
})();
