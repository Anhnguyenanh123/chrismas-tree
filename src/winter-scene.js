(() => {
  'use strict';

  const TreeApp = (window.TreeApp = window.TreeApp || {});
  const clamp = TreeApp.clamp;

  // Wrapping papers for the decorative presents, in the scene's winter palette.
  const PRESENT_TONES = [
    { paper: 'rgba(196, 72, 86, 0.86)', edge: 'rgba(232, 132, 140, 0.92)' },
    { paper: 'rgba(44, 138, 84, 0.86)', edge: 'rgba(118, 200, 150, 0.92)' },
    { paper: 'rgba(84, 128, 196, 0.86)', edge: 'rgba(150, 184, 240, 0.92)' },
    { paper: 'rgba(206, 162, 72, 0.86)', edge: 'rgba(246, 214, 140, 0.92)' }
  ];

  TreeApp.createWinterScene = function createWinterScene(canvasEl) {
    const ctx = canvasEl && canvasEl.getContext ? canvasEl.getContext('2d') : null;
    if (!ctx) {
      return {
        resize() { },
        step() { },
        getHotspots() { return []; },
        setHovered() { },
        setSleighPaused() { },
        summonSanta() { },
        getStats() { return { props: 0, presents: 0, persons: 0, gifts: 0, campfires: 0 }; },
        takeFireworkLights() { return []; }
      };
    }

    let width = 0;
    let height = 0;
    let dpr = 1;
    let time = 0;

    let mountains = [];
    let hills = [];
    let tiers = [];
    let props = [];
    let smokePuffs = [];

    let hoveredId = null;

    // Two villagers are chosen each rebuild to walk out, trade a present and
    // stroll home, so the scene reads as inhabited rather than static.
    let pairA = null;
    let pairB = null;
    const exchange = {
      active: false,
      phase: 'idle',
      t: 0,
      nextIn: 9,
      receipt: false,
      ax: 0, ay: 0, bx: 0, by: 0, mx: 0, my: 0, gap: 24,
      present: { x: 0, y: 0 }
    };
    const exchangeSparks = [];

    // Villagers light rockets on a relaxed timer. The scene queues only the
    // launch points; app.js owns the fireworks layer and turns each request
    // into a ground-launched shell, so the two modules stay decoupled.
    const fireworkLights = [];
    let lightTimer = 5 + Math.random() * 4;

    // UI the props must not sit behind, plus the tree's cone, supplied by app.js.
    let avoidRects = [];
    let treeCone = null;

    const santa = {
      x: 0,
      y: 0,
      speed: 30,
      active: true,
      waitTimer: 0,
      paused: false,
      trail: []
    };

    function hillYAt(x, hill) {
      return (
        height * hill.baseRatio +
        Math.sin(x * hill.freq1 + hill.phase1) * hill.amp1 +
        Math.cos(x * hill.freq2 + hill.phase2) * hill.amp2
      );
    }

    /**
     * Vertical position inside a depth tier. `depth` runs from the tier's own
     * ridge line (0) toward the next ridge down (1), so a single tier can hold
     * props at a few different heights along its slope.
     */
    function tierYAt(x, tierIndex, depth) {
      const tier = tiers[tierIndex];
      const top = hillYAt(x, tier.ridge);
      const bottom = tier.below ? hillYAt(x, tier.below) : height * 0.97;
      const span = Math.max(bottom - top, height * 0.03);
      return top + span * depth + 2;
    }

    /**
     * Pick the two villagers that stand closest together; the exchange walks
     * the shorter distance and reads as neighbours trading gifts.
     */
    function chooseExchangePair() {
      pairA = null;
      pairB = null;
      const persons = [];
      for (let i = 0; i < props.length; i++) {
        if (props[i].kind === 'person') persons.push(props[i]);
      }
      let best = Infinity;
      for (let i = 0; i < persons.length; i++) {
        for (let j = i + 1; j < persons.length; j++) {
          const dx = persons[i].anchorX - persons[j].anchorX;
          const dy = (persons[i].anchorY - persons[j].anchorY) * 0.6;
          const d = dx * dx + dy * dy;
          if (d < best) {
            best = d;
            pairA = persons[i];
            pairB = persons[j];
          }
        }
      }
    }

    /**
     * Villagers take it in turns to set off a rocket. On a relaxed timer one
     * random villager is picked and a launch point is queued; app.js drains the
     * queue each frame and turns it into a ground-launched shell, so the scene
     * never touches the fireworks layer directly.
     */
    function updateFireworkLights(dt) {
      lightTimer -= dt;
      if (lightTimer > 0) return;
      lightTimer = 3 + Math.random() * 4;

      let who = null;
      let seen = 0;
      for (let i = 0; i < props.length; i++) {
        if (props[i].kind !== 'person') continue;
        seen++;
        if (Math.random() < 1 / seen) who = props[i];
      }
      if (!who) return;

      fireworkLights.push({
        x: who.x,
        y: height * 0.16 + Math.random() * height * 0.12
      });
      if (fireworkLights.length > 4) fireworkLights.shift();
    }

    function takeFireworkLights() {
      return fireworkLights.splice(0, fireworkLights.length);
    }

    function buildLandscape() {
      // Every wavelength is a fraction of the viewport width and every height a
      // fraction of the viewport height, so the same four ridgelines read the
      // same on a phone and on a desktop.
      const wl = (frac) => (2 * Math.PI) / (frac * width);

      // The ranges are deliberately tall: their upper slopes are what carry the
      // far hamlets up into the top half of the frame. Each ridgeline sits
      // wholly above the next so a nearer range never swallows a prop behind it.
      mountains = [
        {
          baseRatio: 0.22,
          freq1: wl(1.15), phase1: 0.55, amp1: height * 0.055,
          freq2: wl(0.44), phase2: 2.05, amp2: height * 0.018,
          fill: '#0a1310', rim: 'rgba(150, 188, 176, 0.10)', snow: 'rgba(210, 232, 222, 0.18)'
        },
        {
          baseRatio: 0.42,
          freq1: wl(0.95), phase1: 2.25, amp1: height * 0.052,
          freq2: wl(0.37), phase2: 0.85, amp2: height * 0.017,
          fill: '#0d1814', rim: 'rgba(168, 204, 190, 0.12)', snow: 'rgba(216, 236, 226, 0.22)'
        }
      ];

      hills = [
        {
          baseRatio: 0.64,
          freq1: wl(1.30), phase1: 0.60, amp1: height * 0.040,
          freq2: wl(0.50), phase2: 1.40, amp2: height * 0.014,
          fill: '#0c1610', rim: 'rgba(176, 212, 194, 0.16)'
        },
        {
          baseRatio: 0.85,
          freq1: wl(1.10), phase1: 2.30, amp1: height * 0.028,
          freq2: wl(0.42), phase2: 0.30, amp2: height * 0.010,
          fill: '#101d16', rim: 'rgba(196, 228, 214, 0.24)'
        }
      ];

      // Depth tiers. Each one hangs its props off a ridgeline: the props sit on
      // the slope between that ridge and the next one down. Because the ridges
      // are spaced evenly from 0.22h (far) to 0.85h (near), the four tiers
      // between them spread the props over four roughly equal vertical bands —
      // top quarter, upper middle, lower middle and tree line.
      tiers = [
        { ridge: mountains[0], below: mountains[1], scale: 0.74, fade: 0.50 },
        { ridge: mountains[1], below: hills[0], scale: 0.85, fade: 0.66 },
        { ridge: hills[0], below: hills[1], scale: 0.94, fade: 0.83 },
        { ridge: hills[1], below: null, scale: 1.00, fade: 1.00 }
      ];

      props = [];
      const fontSize = width < 480 ? 9 : width < 700 ? 10 : 11;

      // Character footprint of each prop, used for spacing and occlusion tests.
      const shapes = {
        pineTall: { rows: 6, cols: 7 },
        pineSmall: { rows: 5, cols: 5 },
        cabin: { rows: 5, cols: 7 },
        chalet: { rows: 5, cols: 9 },
        gift: { rows: 4, cols: 5 },
        present: { rows: 3, cols: 5 },
        deer: { rows: 4, cols: 9 },
        person: { rows: 5, cols: 5 },
        campfire: { rows: 3, cols: 5 }
      };
      const placed = [];

      // The horizontal runs of the frame that are still usable in a band of
      // screen rows once the tree cone and the UI text have been removed.
      function freeSpans(top, bottom, pad) {
        const cut = (spans, c0, c1) => {
          const out = [];
          for (let i = 0; i < spans.length; i++) {
            const a = spans[i][0];
            const b = spans[i][1];
            if (c1 <= a || c0 >= b) { out.push([a, b]); continue; }
            if (c0 > a) out.push([a, Math.min(c0, b)]);
            if (c1 < b) out.push([Math.max(c1, a), b]);
          }
          return out;
        };

        let spans = [[pad, width - pad]];

        for (let i = 0; i < avoidRects.length; i++) {
          const r = avoidRects[i];
          if (r.y >= bottom || r.y + r.h <= top) continue;
          spans = cut(spans, r.x, r.x + r.w);
        }

        if (treeCone && treeCone.height > 4 && top < treeCone.top + treeCone.height) {
          const base = treeCone.top + treeCone.height;
          const tb = clamp((Math.min(bottom, base) - treeCone.top) / treeCone.height, 0, 1);
          const tt = clamp((Math.max(top, treeCone.top) - treeCone.top) / treeCone.height, 0, 1);
          const hw = treeCone.width * 0.5 * Math.max(tb, tt);
          const cx = treeCone.left + treeCone.width * 0.5;
          spans = cut(spans, cx - hw, cx + hw);
        }

        return spans.filter((s) => s[1] - s[0] > 8);
      }

      function tooClose(x, y, halfW, propH, ignore) {
        for (let i = 0; i < placed.length; i++) {
          const p = placed[i];
          // `ignore` lets a present sit in the shadow of the very pine it is
          // tucked beside, while still clearing every other prop.
          if (ignore && p.ref === ignore) continue;
          // Two props may share a column only if their boxes stay clear of each
          // other; otherwise they need a real horizontal gap.
          if (halfW + p.halfW + 8 - Math.abs(x - p.x) <= 0) continue;
          if ((propH + p.propH) * 0.5 + 14 - Math.abs(y - p.y) <= 0) continue;
          return true;
        }
        return false;
      }

      /**
       * Place one prop. `side` is 'left' or 'right', `frac` walks across the
       * free run on that side (0 = against the tree / centre, 1 = the edge), and
       * `depth` slides it down the tier's slope. Blocked slots step further down
       * the slope so a prop is nudged into clear air instead of being dropped.
       */
      function addProp(kind, tierIndex, depth, side, frac, flip = false) {
        const shape = shapes[kind] || shapes.cabin;
        const tier = tiers[tierIndex];
        const fs = Math.max(7, Math.round(fontSize * tier.scale));
        const halfW = shape.cols * 0.5 * fs * 0.62;
        const propH = shape.rows * fs * 1.08;

        const depths = [depth, depth + 0.12, depth + 0.26, depth + 0.42, Math.max(0, depth - 0.12)];

        for (let d = 0; d < depths.length; d++) {
          const dep = depths[d];
          if (dep < 0 || dep > 0.95) continue;

          const probeY = tierYAt(width * 0.5, tierIndex, dep);
          const spans = freeSpans(probeY - propH, probeY + 4, 14);
          if (!spans.length) continue;

          // Left-leaning props read from the centre outward, right-leaning ones
          // from the outer edge inward, so both sides stay balanced.
          const ordered = side === 'left' ? spans : spans.slice().reverse();

          for (let s = 0; s < ordered.length; s++) {
            const span = ordered[s];
            const usable = span[1] - span[0] - 2 * halfW;
            if (usable <= 0) continue;

            const x = clamp(span[0] + halfW + frac * usable, span[0] + halfW, span[1] - halfW);
            const y = tierYAt(x, tierIndex, dep);
            if (y < 8 || y > height - 4) continue;

            const band = freeSpans(y - propH, y + 4, 14);
            const ok = band.some((b) => x - halfW >= b[0] - 1 && x + halfW <= b[1] + 1);
            if (!ok) continue;
            if (tooClose(x, y, halfW, propH)) continue;

            const propObj = {
              kind, x, y, fontSize: fs, flip, fade: tier.fade,
              smokeAcc: Math.random() * 0.6, anchorX: x, anchorY: y,
              // Decorrelates per-prop animation (campfire flicker) so neighbours
              // never pulse in lockstep.
              phase: Math.random() * Math.PI * 2
            };
            placed.push({ x, y, halfW, propH, ref: propObj });
            props.push(propObj);
            return true;
          }
        }
        return false;
      }

      /**
       * Tuck presents in beside the pines, as if they were left under the trees.
       * A present is anchored to one pine (that pine is excluded from the
       * spacing test, so the pair still reads as one little vignette) but must
       * clear every other prop and the tree cone.
       */
      function seedPresents() {
        const rng = TreeApp.createRng(20261225);
        const pines = props.filter((p) => p.kind === 'pineTall' || p.kind === 'pineSmall');
        const budget = width < 480 ? 2 : width < 700 ? 3 : 5;
        let made = 0;

        for (let i = 0; i < pines.length && made < budget; i++) {
          const pine = pines[i];
          const fs = Math.max(7, Math.round(pine.fontSize * 0.82));
          const halfW = shapes.present.cols * 0.5 * fs * 0.62;
          const propH = shapes.present.rows * fs * 1.08;
          const dir = rng() < 0.5 ? -1 : 1;
          const off = pine.fontSize * (2.2 + rng() * 1.4);
          const x = clamp(pine.x + dir * off, 12, width - 12);
          const y = pine.y;

          const band = freeSpans(y - propH, y + 4, 12);
          const clear = band.some((b) => x - halfW >= b[0] - 1 && x + halfW <= b[1] + 1);
          if (!clear) continue;
          if (tooClose(x, y, halfW, propH, pine)) continue;

          const propObj = {
            kind: 'present', x, y, fontSize: fs, flip: false, fade: pine.fade,
            smokeAcc: 0, tone: Math.floor(rng() * PRESENT_TONES.length),
            anchorX: x, anchorY: y
          };
          placed.push({ x, y, halfW, propH, ref: propObj });
          props.push(propObj);
          made++;
        }
      }

      function countKind(kind) {
        let n = 0;
        for (let i = 0; i < props.length; i++) if (props[i].kind === kind) n++;
        return n;
      }

      /**
       * Guarantee a fallback placement for a prop that must always exist: the
       * gift secret, and the pair of villagers that trade presents. Curated
       * slots can be crowded out on small viewports; this walks the near tiers,
       * deepening the search and preferring the roomiest span, so nothing the
       * scene depends on can silently go missing.
       */
      function placeFallback(kind, needed) {
        if (!needed()) return false;
        const shape = shapes[kind];
        const fs = Math.max(8, Math.round(fontSize * 0.9));
        const halfW = shape.cols * 0.5 * fs * 0.62;
        const propH = shape.rows * fs * 1.08;

        for (let ti = 3; ti >= 0; ti--) {
          for (let step = 0; step <= 6; step++) {
            const dep = 0.42 + step * 0.09;      // down toward the tree line
            const probeY = tierYAt(width * 0.5, ti, dep);
            const spans = freeSpans(probeY - propH, probeY + 4, 12)
              .slice()
              .sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));

            for (let i = 0; i < spans.length; i++) {
              const span = spans[i];
              const usable = span[1] - span[0] - 2 * halfW;
              if (usable < 0) continue;

              const x = clamp(span[0] + halfW + 0.5 * usable, span[0] + halfW, span[1] - halfW);
              const y = tierYAt(x, ti, dep);
              if (y < 8 || y > height - 6) continue;

              const band = freeSpans(y - propH, y + 4, 12);
              const ok = band.some((b) => x - halfW >= b[0] - 1 && x + halfW <= b[1] + 1);
              if (!ok || tooClose(x, y, halfW, propH)) continue;

              const propObj = {
                kind, x, y, fontSize: fs, flip: false,
                fade: tiers[ti].fade, smokeAcc: 0, anchorX: x, anchorY: y,
                phase: Math.random() * Math.PI * 2
              };
              placed.push({ x, y, halfW, propH, ref: propObj });
              props.push(propObj);
              return true;
            }
          }
        }
        return false;
      }

      if (width < 480) {
        // Tiny screens: eight-ish props, tucked left and right of the tree and
        // walked down from the far ridge to the tree line.
        addProp('pineSmall', 0, 0.03, 'left', 0.30);
        addProp('cabin', 0, 0.30, 'left', 0.80);
        addProp('pineTall', 0, 0.05, 'right', 0.30);
        addProp('pineSmall', 1, 0.22, 'left', 0.30);
        addProp('deer', 1, 0.30, 'right', 0.35);
        addProp('pineTall', 2, 0.28, 'left', 0.25);
        addProp('cabin', 2, 0.50, 'right', 0.30);
        addProp('gift', 2, 0.62, 'right', 0.75);
        addProp('pineTall', 3, 0.32, 'left', 0.30);
        addProp('person', 3, 0.44, 'left', 0.55);
        addProp('person', 3, 0.48, 'right', 0.35);
        addProp('person', 0, 0.20, 'right', 0.55);
        addProp('campfire', 3, 0.40, 'left', 0.34);
        addProp('person', 3, 0.40, 'left', 0.16);
        addProp('pineSmall', 3, 0.30, 'right', 0.90);
      } else if (width < 700) {
        // Phablets and small tablets.
        addProp('cabin', 0, 0.12, 'left', 0.20);
        addProp('pineSmall', 0, 0.30, 'left', 0.80);
        addProp('pineTall', 0, 0.10, 'right', 0.20);
        addProp('pineSmall', 1, 0.20, 'left', 0.25);
        addProp('person', 1, 0.42, 'left', 0.80);
        addProp('deer', 1, 0.20, 'right', 0.25);
        addProp('pineTall', 2, 0.25, 'left', 0.20);
        addProp('cabin', 2, 0.48, 'left', 0.70);
        addProp('gift', 2, 0.62, 'left', 0.95);
        addProp('deer', 2, 0.35, 'right', 0.30);
        addProp('pineTall', 3, 0.30, 'left', 0.25);
        addProp('chalet', 3, 0.55, 'right', 0.30);
        addProp('person', 3, 0.45, 'right', 0.72);
        addProp('person', 2, 0.30, 'right', 0.60);
        addProp('campfire', 2, 0.42, 'right', 0.34);
        addProp('person', 2, 0.42, 'right', 0.14);
        addProp('pineSmall', 3, 0.30, 'right', 0.92);
      } else {
        // Tablets, laptops and desktops: a full spread over all four tiers.
        addProp('pineSmall', 0, 0.06, 'left', 0.10);
        addProp('cabin', 0, 0.12, 'left', 0.55);
        addProp('person', 0, 0.34, 'left', 0.88);
        addProp('pineTall', 0, 0.08, 'right', 0.12);
        addProp('cabin', 0, 0.16, 'right', 0.60);
        addProp('person', 0, 0.22, 'right', 0.34);
        addProp('campfire', 0, 0.24, 'left', 0.30);
        addProp('person', 0, 0.24, 'left', 0.12);

        addProp('chalet', 1, 0.16, 'left', 0.12);
        addProp('person', 1, 0.34, 'left', 0.62);
        addProp('pineSmall', 1, 0.12, 'right', 0.20);
        addProp('person', 1, 0.38, 'right', 0.66);
        addProp('deer', 1, 0.24, 'right', 0.90);
        addProp('person', 1, 0.30, 'right', 0.42);
        addProp('campfire', 1, 0.30, 'left', 0.34);
        addProp('person', 1, 0.30, 'left', 0.16);

        addProp('pineTall', 2, 0.18, 'left', 0.10);
        addProp('cabin', 2, 0.40, 'left', 0.52);
        addProp('gift', 2, 0.56, 'left', 0.90);
        addProp('person', 2, 0.30, 'right', 0.14);
        addProp('deer', 2, 0.44, 'right', 0.62);
        addProp('pineSmall', 2, 0.60, 'right', 0.92);
        addProp('person', 2, 0.22, 'left', 0.30);
        addProp('campfire', 2, 0.50, 'left', 0.72);
        addProp('person', 2, 0.50, 'left', 0.56);

        addProp('pineSmall', 3, 0.22, 'left', 0.12);
        addProp('pineTall', 3, 0.50, 'left', 0.55);
        addProp('deer', 3, 0.34, 'left', 0.92);
        addProp('chalet', 3, 0.40, 'right', 0.20);
        addProp('pineTall', 3, 0.60, 'right', 0.78);
        addProp('person', 3, 0.28, 'right', 0.52);
        addProp('campfire', 3, 0.36, 'right', 0.70);
        addProp('person', 3, 0.36, 'right', 0.88);
      }

      seedPresents();
      placeFallback('gift', () => countKind('gift') === 0);
      // The campfire is a signature of the scene: keep at least one lit even if
      // the curated slots were crowded out (only on roomy viewports, where a
      // fire and its keeper fit without clutter).
      if (width >= 700) placeFallback('campfire', () => countKind('campfire') === 0);
      for (let i = 0; i < 2 && countKind('person') < 2; i++) {
        if (!placeFallback('person', () => true)) break;
      }
      chooseExchangePair();
    }

    function resize(ui) {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvasEl.width = Math.floor(width * dpr);
      canvasEl.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      avoidRects = (ui && ui.avoid) || [];
      treeCone = (ui && ui.tree) || null;

      buildLandscape();

      // Reset the villagers' trade so a rebuild never resumes mid-hand-off.
      exchange.active = false;
      exchange.phase = 'idle';
      exchange.nextIn = 9;
      exchangeSparks.length = 0;

      // Give the villagers a fresh, slightly random starting cadence.
      fireworkLights.length = 0;
      lightTimer = 2 + Math.random() * 3;

      santa.speed = clamp(width * 0.028, 22, 40);
      santa.y = clamp(height * 0.06, 26, 52);
      if (santa.x === 0 || santa.x > width + 220) {
        santa.x = width * 0.16;
      }
      santa.trail.length = 0;
    }

    function drawMountains() {
      for (let mi = 0; mi < mountains.length; mi++) {
        const m = mountains[mi];
        const step = 14;

        // Collect ridge points so we can cap the peaks with snow.
        const ridge = [];
        for (let x = 0; x <= width + step; x += step) {
          const px = Math.min(width, x);
          ridge.push({ x: px, y: hillYAt(px, m) });
        }

        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let i = 0; i < ridge.length; i++) {
          ctx.lineTo(ridge[i].x, ridge[i].y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle = m.fill;
        ctx.fill();

        // Faint ridge line.
        ctx.beginPath();
        for (let i = 0; i < ridge.length; i++) {
          if (i === 0) ctx.moveTo(ridge[i].x, ridge[i].y);
          else ctx.lineTo(ridge[i].x, ridge[i].y);
        }
        ctx.strokeStyle = m.rim;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Snow caps on the highest points of the range.
        ctx.fillStyle = m.snow;
        for (let i = 1; i < ridge.length - 1; i++) {
          const prev = ridge[i - 1];
          const cur = ridge[i];
          const next = ridge[i + 1];
          const isPeak = cur.y < prev.y && cur.y < next.y;
          if (isPeak) {
            const capHalf = 10 + mi * 3;
            const capTop = cur.y + 6;
            ctx.beginPath();
            ctx.moveTo(cur.x - capHalf, capTop + 6);
            ctx.lineTo(cur.x, capTop - 6);
            ctx.lineTo(cur.x + capHalf, capTop + 6);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    function drawHills() {
      for (let hi = 0; hi < hills.length; hi++) {
        const hill = hills[hi];
        const step = 16;

        ctx.beginPath();
        ctx.moveTo(0, height);

        // The front hill opens a small notch at the center so the tree trunk
        // can seat into it instead of floating above the ground line.
        const notchHalf = hi === hills.length - 1 ? 11 : 0;
        const centerX = width * 0.5;

        for (let x = 0; x <= width + step; x += step) {
          const px = Math.min(width, x);
          let py = hillYAt(px, hill);
          if (notchHalf > 0 && Math.abs(px - centerX) < notchHalf) {
            // Dip the ground line down so the trunk reads as planted.
            py += 10;
          }
          ctx.lineTo(px, py);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle = hill.fill;
        ctx.fill();

        ctx.beginPath();
        for (let x = 0; x <= width + step; x += step) {
          const px = Math.min(width, x);
          let py = hillYAt(px, hill);
          if (notchHalf > 0 && Math.abs(px - centerX) < notchHalf) {
            py += 10;
          }
          if (x === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = hill.rim;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    function drawAsciiLines(x, bottomY, fontSize, rows) {
      const lineH = fontSize * 1.08;
      ctx.font = `${fontSize}px Consolas, "SFMono-Regular", Menlo, monospace`;
      const measured = ctx.measureText ? ctx.measureText('M').width : 0;
      const cw = measured > 0 ? measured : fontSize * 0.6;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';

      for (let r = 0; r < rows.length; r++) {
        const row = rows[rows.length - 1 - r];
        const y = bottomY - r * lineH;
        const totalChars = row.reduce((acc, part) => acc + part.text.length, 0);
        let offsetChars = 0;
        for (let s = 0; s < row.length; s++) {
          const seg = row[s];
          const segCenterX = x + ((offsetChars + seg.text.length * 0.5) - totalChars * 0.5) * cw;
          ctx.fillStyle = seg.color;
          ctx.fillText(seg.text, segCenterX, y);
          offsetChars += seg.text.length;
        }
      }
    }

    function drawPine(prop, tall) {
      const snow = 'rgba(208, 228, 218, 0.58)';
      const green1 = 'rgba(31, 122, 58, 0.72)';
      const green2 = 'rgba(46, 168, 74, 0.68)';
      const trunk = 'rgba(138, 90, 50, 0.75)';

      const rows = tall
        ? [
          [{ text: '*', color: snow }],
          [{ text: '/', color: snow }, { text: '.', color: green2 }, { text: '\\', color: snow }],
          [{ text: '/', color: green2 }, { text: '###', color: green1 }, { text: '\\', color: green2 }],
          [{ text: '/', color: snow }, { text: '*#*%*', color: green2 }, { text: '\\', color: snow }],
          [{ text: '/', color: green1 }, { text: '#######', color: green1 }, { text: '\\', color: green1 }],
          [{ text: '|', color: trunk }]
        ]
        : [
          [{ text: '*', color: snow }],
          [{ text: '/', color: snow }, { text: '.', color: green2 }, { text: '\\', color: snow }],
          [{ text: '/', color: green2 }, { text: '###', color: green1 }, { text: '\\', color: green2 }],
          [{ text: '/', color: snow }, { text: '#####', color: green1 }, { text: '\\', color: snow }],
          [{ text: '|', color: trunk }]
        ];

      drawAsciiLines(prop.x, prop.y, prop.fontSize, rows);
    }

    function drawHouse(prop, wide, dt) {
      const roofSnow = 'rgba(216, 236, 226, 0.70)';
      const wall = 'rgba(138, 90, 50, 0.74)';
      const door = 'rgba(98, 64, 38, 0.85)';
      const glow = 'rgba(255, 212, 90, 0.92)';

      const grad = ctx.createRadialGradient(prop.x, prop.y - prop.fontSize * 1.4, 2, prop.x, prop.y - prop.fontSize * 1.2, prop.fontSize * 3.4);
      grad.addColorStop(0, 'rgba(255, 212, 90, 0.14)');
      grad.addColorStop(1, 'rgba(255, 212, 90, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(prop.x, prop.y - prop.fontSize * 1.2, prop.fontSize * 3.4, 0, Math.PI * 2);
      ctx.fill();

      const rows = wide
        ? [
          [{ text: '  _/^\\_  ', color: roofSnow }],
          [{ text: ' /_____\\ ', color: roofSnow }],
          [{ text: '/_______\\', color: roofSnow }],
          [{ text: '|', color: wall }, { text: '[#]', color: glow }, { text: ' ', color: wall }, { text: '[#]', color: glow }, { text: '|', color: wall }],
          [{ text: '|__', color: wall }, { text: '|_|', color: door }, { text: '__|', color: wall }]
        ]
        : [
          [{ text: '  /_\\  ', color: roofSnow }],
          [{ text: ' /___\\ ', color: roofSnow }],
          [{ text: '/_____\\', color: roofSnow }],
          [{ text: '| ', color: wall }, { text: '[#]', color: glow }, { text: ' |', color: wall }],
          [{ text: '|_', color: wall }, { text: '[]', color: door }, { text: '__|', color: wall }]
        ];

      drawAsciiLines(prop.x, prop.y, prop.fontSize, rows);

      prop.smokeAcc += dt;
      if (prop.smokeAcc >= 0.65) {
        prop.smokeAcc = 0;
        if (smokePuffs.length < 36) {
          smokePuffs.push({
            x: prop.x + prop.fontSize * (wide ? 0.5 : 0.2),
            y: prop.y - prop.fontSize * 5.2,
            vy: 10 + Math.random() * 6,
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 2.6 + Math.random() * 1.2,
            fade: prop.fade,
            glyph: Math.random() < 0.5 ? '~' : '°'
          });
        }
      }
    }

    function drawGift(prop) {
      const isHover = hoveredId === 'gift';
      const box = isHover ? 'rgba(255, 230, 130, 0.96)' : 'rgba(220, 70, 86, 0.86)';
      const ribbon = isHover ? 'rgba(255, 255, 255, 0.98)' : 'rgba(255, 212, 90, 0.92)';
      const bow = isHover ? 'rgba(255, 255, 255, 1)' : 'rgba(255, 90, 106, 0.92)';

      const rows = [
        [{ text: '/\\', color: bow }],
        [{ text: '[#]', color: ribbon }, { text: ' ', color: box }, { text: '[#]', color: ribbon }],
        [{ text: '=====', color: ribbon }],
        [{ text: '[', color: box }, { text: '#', color: ribbon }, { text: ']', color: box }]
      ];

      drawAsciiLines(prop.x, prop.y, prop.fontSize, rows);

      if (isHover) {
        ctx.save();
        const g = ctx.createRadialGradient(prop.x, prop.y - prop.fontSize * 1.5, 2, prop.x, prop.y - prop.fontSize * 1.5, prop.fontSize * 4);
        g.addColorStop(0, 'rgba(255, 230, 130, 0.20)');
        g.addColorStop(1, 'rgba(255, 230, 130, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(prop.x, prop.y - prop.fontSize * 1.5, prop.fontSize * 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    /** A decorative wrapped present, tucked in at the foot of a pine. */
    function drawPresent(prop) {
      const tone = PRESENT_TONES[prop.tone % PRESENT_TONES.length];
      const ribbon = 'rgba(255, 216, 96, 0.94)';
      const bow = 'rgba(255, 244, 190, 0.96)';

      const rows = [
        [{ text: ' /^\\ ', color: bow }],
        [{ text: '[', color: tone.edge }, { text: '=', color: tone.paper }, { text: '#', color: ribbon }, { text: '=', color: tone.paper }, { text: ']', color: tone.edge }],
        [{ text: '[', color: tone.edge }, { text: '=', color: tone.paper }, { text: '#', color: ribbon }, { text: '=', color: tone.paper }, { text: ']', color: tone.edge }]
      ];

      drawAsciiLines(prop.x, prop.y, prop.fontSize, rows);
    }

    function drawDeer(prop) {
      const isHover = hoveredId === 'deer';
      const coat = isHover ? 'rgba(255, 200, 140, 0.92)' : 'rgba(176, 126, 82, 0.72)';
      const antler = isHover ? 'rgba(255, 240, 210, 0.90)' : 'rgba(208, 186, 152, 0.58)';
      const nose = isHover ? 'rgba(255, 230, 150, 0.98)' : 'rgba(255, 212, 90, 0.65)';

      const rows = prop.flip
        ? [
          [{ text: '\\|/      ', color: antler }],
          [{ text: ' o\\__    ', color: coat }],
          [{ text: ' (____)  ', color: coat }],
          [{ text: '  |  |   ', color: coat }]
        ]
        : [
          [{ text: '      \\|/', color: antler }],
          [{ text: '    __/o ', color: nose }],
          [{ text: '  (____) ', color: coat }],
          [{ text: '   |  |  ', color: coat }]
        ];

      drawAsciiLines(prop.x, prop.y, prop.fontSize, rows);
    }

    function drawPerson(prop) {
      const coat = 'rgba(188, 60, 72, 0.82)';
      const coatAlt = 'rgba(60, 100, 160, 0.82)';
      const hat = 'rgba(60, 40, 30, 0.85)';
      const skin = 'rgba(232, 200, 168, 0.80)';
      const scarf = 'rgba(255, 212, 90, 0.82)';
      const snow = 'rgba(216, 236, 226, 0.70)';

      // Gentle idle bob; a livelier bounce while out trading presents. The
      // phase is keyed off the anchor so colour/rhythm never flicker as the
      // villager walks across the snow.
      const walking = exchange.active && (prop === pairA || prop === pairB);
      const bob = walking
        ? Math.abs(Math.sin(time * 9)) * 1.3 - 0.65
        : Math.sin(time * 1.8 + prop.anchorX * 0.03) * 0.6;
      const fs = prop.fontSize;

      const rows = prop.flip
        ? [
          [{ text: '  _  ', color: hat }],
          [{ text: ' (o) ', color: skin }],
          [{ text: '/|~\\ ', color: coat }],
          [{ text: ' | |  ', color: coat }],
          [{ text: '/   \\', color: snow }]
        ]
        : [
          [{ text: '  _  ', color: hat }],
          [{ text: ' (o) ', color: skin }],
          [{ text: ' /~|\\ ', color: coat }],
          [{ text: '  | |  ', color: coat }],
          [{ text: ' /   \\', color: snow }]
        ];

      // Vary coat color per person for a little village feel.
      const useAlt = Math.floor(prop.anchorX / 60) % 2 === 0;
      const coatColor = useAlt ? coatAlt : coat;
      for (let r = 0; r < rows.length; r++) {
        for (let s = 0; s < rows[r].length; s++) {
          if (rows[r][s].color === coat) rows[r][s].color = coatColor;
        }
      }

      drawAsciiLines(prop.x, prop.y + bob, fs, rows);
    }

    /**
     * A small campfire the villagers gather round. The light breathes: two
     * incommensurate sines (one slow, one fast) ride a per-prop phase, so the
     * glow flickers naturally and no two fires pulse together.
     */
    function drawCampfire(prop) {
      const fs = prop.fontSize;
      const flicker = clamp(
        0.72 + Math.sin(time * 9.3 + prop.phase) * 0.16 + Math.sin(time * 21.7 + prop.phase * 1.7) * 0.1,
        0.42,
        1
      );

      // Warm pool of light on the snow, its reach and brightness tied to the
      // flicker so the ground seems to be lit by the flames themselves.
      const glowR = fs * (3.4 + flicker * 1.8);
      const grad = ctx.createRadialGradient(prop.x, prop.y - fs * 0.7, 1, prop.x, prop.y - fs * 0.7, glowR);
      grad.addColorStop(0, `rgba(255, 176, 74, ${(0.22 * flicker).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(255, 138, 60, ${(0.10 * flicker).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 138, 60, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(prop.x, prop.y - fs * 0.7, glowR, 0, Math.PI * 2);
      ctx.fill();

      const log = 'rgba(96, 66, 42, 0.9)';
      const ember = `rgba(255, ${Math.round(150 + flicker * 60)}, 70, 0.92)`;
      const flameHot = `rgba(255, ${Math.round(196 + flicker * 46)}, 128, 0.96)`;
      const flameCool = 'rgba(255, 122, 52, 0.9)';

      const rows = [
        [{ text: '(', color: flameCool }, { text: '^', color: flameHot }, { text: ')', color: flameCool }],
        [{ text: '/', color: flameCool }, { text: '#', color: flameHot }, { text: '\\', color: flameCool }],
        [{ text: '=', color: log }, { text: '=', color: ember }, { text: '=', color: log }]
      ];

      drawAsciiLines(prop.x, prop.y, fs, rows);
    }

    function updateAndDrawSmoke(dt) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = smokePuffs.length - 1; i >= 0; i--) {
        const p = smokePuffs[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          smokePuffs.splice(i, 1);
          continue;
        }
        p.y -= p.vy * dt;
        p.x += Math.sin(time * 1.5 + p.phase) * 7 * dt;
        const progress = p.life / p.maxLife;
        const alpha = (1 - progress) * 0.28 * (p.fade === undefined ? 1 : p.fade);
        ctx.font = '10px Consolas, "SFMono-Regular", Menlo, monospace';
        ctx.fillStyle = `rgba(196, 216, 206, ${alpha.toFixed(3)})`;
        ctx.fillText(p.glyph, p.x, p.y);
      }
    }

    function spawnExchangeSparks(x, y) {
      for (let i = 0; i < 12; i++) {
        if (exchangeSparks.length >= 60) break;
        const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
        const sp = 20 + Math.random() * 40;
        exchangeSparks.push({
          x: x,
          y: y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp - 10,
          life: 0,
          maxLife: 0.5 + Math.random() * 0.4,
          glyph: Math.random() < 0.5 ? '+' : '·'
        });
      }
    }

    /**
     * Drive the two chosen villagers through approach → hand over → return.
     * Positions are written straight onto the props so the existing draw code
     * renders them, and restored to their anchors when the exchange ends.
     */
    function updateExchange(dt) {
      if (!pairA || !pairB) return;

      if (!exchange.active) {
        pairA.x = pairA.anchorX;
        pairA.y = pairA.anchorY;
        pairB.x = pairB.anchorX;
        pairB.y = pairB.anchorY;
        exchange.nextIn -= dt;
        if (exchange.nextIn <= 0) {
          exchange.active = true;
          exchange.phase = 'approach';
          exchange.t = 0;
          exchange.receipt = false;
          exchange.ax = pairA.anchorX;
          exchange.ay = pairA.anchorY;
          exchange.bx = pairB.anchorX;
          exchange.by = pairB.anchorY;
          exchange.mx = (exchange.ax + exchange.bx) * 0.5;
          exchange.my = (exchange.ay + exchange.by) * 0.5;
          exchange.gap = Math.max(26, pairA.fontSize * 3.2);
        }
        return;
      }

      exchange.t += dt;
      const ease = (u) => u * u * (3 - 2 * u);

      if (exchange.phase === 'approach') {
        const u = Math.min(1, exchange.t / 1.7);
        const e = ease(u);
        pairA.x = exchange.ax + (exchange.mx - exchange.gap - exchange.ax) * e;
        pairA.y = exchange.ay + (exchange.my - exchange.ay) * e;
        pairB.x = exchange.bx + (exchange.mx + exchange.gap - exchange.bx) * e;
        pairB.y = exchange.by + (exchange.my - exchange.by) * e;
        if (u >= 1) {
          exchange.phase = 'give';
          exchange.t = 0;
        }
      } else if (exchange.phase === 'give') {
        const u = Math.min(1, exchange.t / 1.15);
        // A small arc from giver to receiver makes the hand-off readable.
        exchange.present.x = pairA.x + (pairB.x - pairA.x) * u;
        const arcBase = (pairA.y + pairB.y) * 0.5 - pairA.fontSize * 2.4;
        exchange.present.y = arcBase - Math.sin(u * Math.PI) * pairA.fontSize * 1.8;
        if (u >= 1 && !exchange.receipt) {
          exchange.receipt = true;
          spawnExchangeSparks(pairB.x, arcBase);
        }
        if (u >= 1) {
          exchange.phase = 'return';
          exchange.t = 0;
        }
      } else if (exchange.phase === 'return') {
        const u = Math.min(1, exchange.t / 1.6);
        const e = ease(u);
        const startA = exchange.mx - exchange.gap;
        const startB = exchange.mx + exchange.gap;
        pairA.x = startA + (exchange.ax - startA) * e;
        pairA.y = exchange.my + (exchange.ay - exchange.my) * e;
        pairB.x = startB + (exchange.bx - startB) * e;
        pairB.y = exchange.my + (exchange.by - exchange.my) * e;
        if (u >= 1) {
          exchange.active = false;
          exchange.phase = 'idle';
          exchange.receipt = false;
          exchange.nextIn = 14 + Math.random() * 12;
          pairA.x = pairA.anchorX;
          pairA.y = pairA.anchorY;
          pairB.x = pairB.anchorX;
          pairB.y = pairB.anchorY;
        }
      }
    }

    function drawExchangePresent() {
      if (!exchange.active || exchange.phase !== 'give' || !pairA) return;
      const fs = Math.max(8, Math.round(pairA.fontSize * 0.92));
      const rows = [
        [{ text: ' /\\ ', color: 'rgba(255, 244, 190, 0.98)' }],
        [
          { text: '[', color: 'rgba(255, 240, 160, 0.98)' },
          { text: '#', color: 'rgba(255, 90, 106, 0.98)' },
          { text: ']', color: 'rgba(255, 240, 160, 0.98)' }
        ]
      ];
      drawAsciiLines(exchange.present.x, exchange.present.y, fs, rows);
    }

    function updateAndDrawExchangeSparks(dt) {
      if (exchangeSparks.length === 0) return;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '12px Consolas, "SFMono-Regular", Menlo, monospace';
      for (let i = exchangeSparks.length - 1; i >= 0; i--) {
        const s = exchangeSparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          exchangeSparks.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 30 * dt;
        const alpha = 1 - s.life / s.maxLife;
        ctx.fillStyle = `rgba(255, 236, 170, ${(alpha * 0.9).toFixed(3)})`;
        ctx.fillText(s.glyph, s.x, s.y);
      }
    }

    function updateAndDrawSanta(dt) {
      const isHover = hoveredId === 'santa';

      if (santa.active && !santa.paused) {
        santa.x += santa.speed * dt;
      }

      // Maintain a faint dotted trail behind the sleigh.
      if (santa.active && !santa.paused) {
        santa.trail.push({ x: santa.x, y: santa.y + Math.sin(time * 1.6) * 4 });
        if (santa.trail.length > 26) santa.trail.shift();
      }

      const bobY = santa.y + Math.sin(time * 1.6) * 4;

      // Draw dim dot trail first, behind the sleigh.
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < santa.trail.length; i++) {
        const t = santa.trail[i];
        const fade = (i / santa.trail.length) * 0.32;
        ctx.font = '10px Consolas, "SFMono-Regular", Menlo, monospace';
        ctx.fillStyle = `rgba(202, 226, 218, ${fade.toFixed(3)})`;
        ctx.fillText('.', t.x, t.y);
      }

      const fs = width < 520 ? 9 : 11;
      const gallop = Math.floor(time * 4) % 2 === 0;
      const sleighRed = isHover ? 'rgba(255, 120, 130, 1)' : 'rgba(255, 90, 106, 0.90)';
      const gold = isHover ? 'rgba(255, 240, 150, 1)' : 'rgba(255, 212, 90, 0.88)';
      const white = isHover ? 'rgba(255, 255, 255, 0.98)' : 'rgba(232, 242, 236, 0.82)';
      const reindeer = isHover ? 'rgba(255, 190, 140, 0.96)' : 'rgba(196, 148, 104, 0.84)';
      const faintTrace = 'rgba(202, 226, 218, 0.22)';

      const rows = [
        [
          { text: '  +             ', color: white },
          { text: '\\|/', color: gold },
          { text: '  ', color: faintTrace }
        ],
        [
          { text: ' ', color: white },
          { text: '[#]', color: gold },
          { text: 'o', color: sleighRed },
          { text: '         ', color: faintTrace },
          { text: '__/o', color: reindeer },
          { text: '*', color: sleighRed }
        ],
        [
          { text: '[====]', color: sleighRed },
          { text: '   . .  ', color: faintTrace },
          { text: '(____)', color: reindeer },
          { text: ' ', color: faintTrace }
        ],
        [
          { text: ' \\__/         ', color: gold },
          { text: gallop ? '/    \\' : '\\    /', color: reindeer },
          { text: ' ', color: faintTrace }
        ]
      ];

      drawAsciiLines(santa.x, bobY + fs * 2, fs, rows);

      if (isHover) {
        ctx.save();
        const g = ctx.createRadialGradient(santa.x, bobY, 2, santa.x, bobY, fs * 6);
        g.addColorStop(0, 'rgba(255, 230, 150, 0.22)');
        g.addColorStop(1, 'rgba(255, 230, 150, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(santa.x, bobY, fs * 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (santa.active && santa.x > width + 140) {
        santa.active = false;
        santa.waitTimer = 4.0;
        santa.trail.length = 0;
      } else if (!santa.active) {
        santa.waitTimer -= dt;
        if (santa.waitTimer <= 0) {
          santa.x = -120;
          santa.y = clamp(height * 0.06, 26, 52);
          santa.active = true;
          santa.paused = false;
          santa.trail.length = 0;
        }
      }
    }

    function step(dt, clear = false) {
      time += dt;
      if (clear) {
        ctx.clearRect(0, 0, width, height);
      }

      updateAndDrawSanta(dt);
      drawMountains();
      drawHills();

      updateExchange(dt);
      updateFireworkLights(dt);

      for (let i = 0; i < props.length; i++) {
        const prop = props[i];
        // Back tiers are hazed out for depth, but a hovered secret stays lit.
        const lit = (prop.kind === 'gift' && hoveredId === 'gift') || (prop.kind === 'deer' && hoveredId === 'deer');
        // Villagers out trading a present step to full opacity so the moment reads.
        const isActor = exchange.active && (prop === pairA || prop === pairB);
        ctx.globalAlpha = lit || isActor ? 1 : prop.fade;
        if (prop.kind === 'pineTall') drawPine(prop, true);
        else if (prop.kind === 'pineSmall') drawPine(prop, false);
        else if (prop.kind === 'cabin') drawHouse(prop, false, dt);
        else if (prop.kind === 'chalet') drawHouse(prop, true, dt);
        else if (prop.kind === 'gift') drawGift(prop);
        else if (prop.kind === 'present') drawPresent(prop);
        else if (prop.kind === 'deer') drawDeer(prop);
        else if (prop.kind === 'person') drawPerson(prop);
        else if (prop.kind === 'campfire') drawCampfire(prop);
      }
      ctx.globalAlpha = 1;

      updateAndDrawSmoke(dt);

      drawExchangePresent();
      updateAndDrawExchangeSparks(dt);
      ctx.globalAlpha = 1;
    }

    function getHotspots() {
      const spots = [];

      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p.kind === 'gift') {
          spots.push({
            id: 'gift',
            x: p.x,
            y: p.y - p.fontSize * 1.6,
            radius: 28,
            clue: 'Find the little gift left by the cottage'
          });
        } else if (p.kind === 'deer') {
          spots.push({
            id: 'deer',
            x: p.x,
            y: p.y - p.fontSize * 1.6,
            radius: 30,
            clue: 'Find a quiet deer resting on the snowbank'
          });
        }
      }

      if (santa.active && santa.x >= -40 && santa.x <= width + 40) {
        spots.push({
          id: 'santa',
          x: santa.x,
          y: santa.y + Math.sin(time * 1.6) * 4,
          radius: 46,
          clue: 'Catch the sleigh crossing the high sky'
        });
      }

      return spots;
    }

    function setHovered(id) {
      hoveredId = id;
    }

    function setSleighPaused(paused) {
      if (santa.active) {
        santa.paused = paused;
      }
    }

    function summonSanta() {
      if (!santa.active || santa.x < 0 || santa.x > width) {
        santa.x = width * 0.16;
        santa.y = clamp(height * 0.06, 26, 52);
        santa.active = true;
        santa.paused = false;
        santa.waitTimer = 0;
        santa.trail.length = 0;
      }
    }

    function getStats() {
      let presents = 0;
      let persons = 0;
      let gifts = 0;
      let campfires = 0;
      for (let i = 0; i < props.length; i++) {
        const k = props[i].kind;
        if (k === 'present') presents++;
        else if (k === 'person') persons++;
        else if (k === 'gift') gifts++;
        else if (k === 'campfire') campfires++;
      }
      return {
        props: props.length,
        presents,
        persons,
        gifts,
        campfires,
        hasExchangePair: !!(pairA && pairB),
        exchangeActive: exchange.active,
        exchangePhase: exchange.phase
      };
    }

    return { resize, step, getHotspots, setHovered, setSleighPaused, summonSanta, getStats, takeFireworkLights };
  };
})();
