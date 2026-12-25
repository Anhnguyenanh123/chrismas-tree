(() => {
  'use strict';

  const TreeApp = (window.TreeApp = window.TreeApp || {});
  const { colors, chars, goldenAngle, seed } = TreeApp.CONFIG;

  function addFoliageTiers(points, tierBuckets, rand) {
    // Three distinct boughs separated by a one-row gap of empty space.
    // Radii step down so each bough reads as a separate tier of the cone.
    const tiers = [
      { yBase: -0.86, yTop: -0.34, rBase: 1.00, rTop: 0.62, count: 520 },
      { yBase: -0.26, yTop:  0.30, rBase: 0.55, rTop: 0.30, count: 340 },
      { yBase:  0.38, yTop:  0.92, rBase: 0.24, rTop: 0.00, count: 200 }
    ];

    const tinselChars = chars.tinsel;
    const tinselColors = colors.tinsel;
    const rimChars = ['#', '*', '~'];
    const accentChars = chars.accent;
    const accentColors = colors.accent;

    for (let ti = 0; ti < tiers.length; ti++) {
      const tier = tiers[ti];
      const height = tier.yTop - tier.yBase;
      const isTopTier = ti === tiers.length - 1;
      const bucket = [];
      tierBuckets.push(bucket);

      for (let k = 0; k < tier.count; k++) {
        const u = (k + 0.5) / tier.count;
        const hRaw = u < 0.26
          ? (u / 0.26) * 0.16 + (rand() - 0.5) * 0.014
          : 0.14 + ((u - 0.26) / 0.74) * 0.86 + (rand() - 0.5) * 0.015;
        const h = TreeApp.clamp(hRaw, 0, 1);

        const radialFactor = isTopTier
          ? 0.74 + 0.26 * Math.sqrt(rand())
          : 0.95 + 0.05 * Math.sqrt(rand());

        const rSurface = tier.rBase + (tier.rTop - tier.rBase) * h;
        const r = Math.max(0, rSurface * radialFactor + (rand() - 0.5) * 0.006);
        const theta = k * goldenAngle + ti * 1.41 + (rand() - 0.5) * 0.08;

        const x = r * Math.cos(theta);
        const z = r * Math.sin(theta);
        const y = tier.yBase + h * height + (rand() - 0.5) * 0.008;

        const isRim = h < 0.12 && radialFactor > 0.96;

        // Decoration layers: rim, tinsel, accent, then plain fill.
        let ch, color;
        if (isRim) {
          // Mix of edge glyphs so the silhouette feels textured, not a flat line.
          ch = rimChars[Math.floor(rand() * rimChars.length)];
          color = colors.foliageEdge;
        } else {
          const roll = rand();
          if (roll < 0.12) {
            // Tinsel: bright shimmering strands in gold/silver/pink.
            ch = tinselChars[Math.floor(rand() * tinselChars.length)];
            color = tinselColors[Math.floor(rand() * tinselColors.length)];
          } else if (roll < 0.18) {
            // Tiny warm accents scattered through the needles (not the glowing O ornaments).
            ch = accentChars[Math.floor(rand() * accentChars.length)];
            color = accentColors[Math.floor(rand() * accentColors.length)];
          } else {
            ch = rand() < 0.62 ? chars.foliageFill[0] : chars.foliageFill[1];
            color = colors.foliageFill;
          }
        }

        const idx = points.length;
        points.push({
          x,
          y,
          z,
          ch,
          color,
          kind: 'foliage',
          isRim
        });

        // Only the outermost surface of each bough can host an ornament.
        if (!isRim && radialFactor > 0.975 && h > 0.16 && h < 0.82) {
          bucket.push(idx);
        }
      }
    }
  }

  /**
   * Add a spiral garland of bright `*` wrapping each bough at mid-height,
   * sitting just proud of the foliage so it reads as draped decoration.
   */
  function addGarland(points, rand) {
    const tiers = [
      { yBase: -0.86, yTop: -0.34, rBase: 1.00, rTop: 0.62 },
      { yBase: -0.26, yTop:  0.30, rBase: 0.55, rTop: 0.30 },
      { yBase:  0.38, yTop:  0.92, rBase: 0.24, rTop: 0.00 }
    ];

    const garlandColor = colors.garland;
    const perTier = [60, 42, 26];

    for (let ti = 0; ti < tiers.length; ti++) {
      const tier = tiers[ti];
      const height = tier.yTop - tier.yBase;
      // Two gentle wraps around the bough at its fattest section.
      const wraps = 2.0 + ti * 0.3;
      const count = perTier[ti];
      for (let k = 0; k < count; k++) {
        const u = (k + 0.5) / count;
        const h = 0.30 + u * 0.45; // stay in the middle band of the bough
        const rSurface = tier.rBase + (tier.rTop - tier.rBase) * h;
        const r = rSurface * 0.94;
        const theta = u * wraps * Math.PI * 2 + ti * 1.7;

        points.push({
          x: r * Math.cos(theta),
          y: tier.yBase + h * height,
          z: r * Math.sin(theta),
          ch: chars.garland,
          color: garlandColor,
          kind: 'foliage',
          isRim: false
        });
      }
    }
  }

  function attachLights(points, tierBuckets, rand) {
    // Rare ornaments: one or two per bough, strictly on the outer edge, 'O' only.
    const perTierTargets = [2, 1, 1];
    const lights = [];
    let colorIdx = 0;

    for (let ti = 0; ti < tierBuckets.length; ti++) {
      const candidates = tierBuckets[ti];
      const want = Math.min(perTierTargets[ti], candidates.length);
      if (want === 0) continue;

      candidates.sort((a, b) => Math.atan2(points[a].z, points[a].x) - Math.atan2(points[b].z, points[b].x));
      const step = candidates.length / want;
      const offset = rand() * step;

      for (let i = 0; i < want; i++) {
        const pickPos = Math.floor((offset + i * step) % candidates.length);
        const idx = candidates[pickPos];
        const pt = points[idx];

        const rHoriz = Math.hypot(pt.x, pt.z);
        if (rHoriz > 0.01) {
          pt.x *= 1.03;
          pt.z *= 1.03;
        }

        const lightColor = colors.lights[colorIdx % colors.lights.length];
        colorIdx++;
        const on = rand() < 0.82;

        lights.push({
          index: idx,
          leafCh: pt.ch,
          leafColor: pt.color,
          lightCh: 'O',
          lightColor,
          on
        });

        if (on) {
          pt.ch = 'O';
          pt.color = lightColor;
          pt.kind = 'light';
        }
      }
    }

    return lights;
  }

  function addTrunk(points, rand) {
    // Trunk extends well below the boughs so it seats into the hill.
    const trunkCount = 130;
    const yMin = -1.85;
    const yMax = -0.81;
    const radius = 0.085;

    for (let k = 0; k < trunkCount; k++) {
      const u = (k + 0.5) / trunkCount;
      const y = yMin + u * (yMax - yMin);
      const r = radius * (0.90 + 0.10 * rand());
      const theta = k * goldenAngle;

      points.push({
        x: r * Math.cos(theta),
        y,
        z: r * Math.sin(theta),
        ch: chars.trunk,
        color: colors.trunk,
        kind: 'trunk',
        isRim: false
      });
    }
  }

  function addStar(points) {
    const starY = 1.14;
    const offsets = [
      { dx:  0.00,  dy:  0.17, dz:  0.00 },
      { dx:  0.00,  dy:  0.09, dz:  0.00 },
      { dx:  0.045, dy:  0.08, dz:  0.00 },
      { dx: -0.045, dy:  0.08, dz:  0.00 },
      { dx:  0.00,  dy:  0.00, dz:  0.00 },
      { dx:  0.045, dy:  0.00, dz:  0.00 },
      { dx: -0.045, dy:  0.00, dz:  0.00 },
      { dx:  0.095, dy:  0.00, dz:  0.00 },
      { dx: -0.095, dy:  0.00, dz:  0.00 },
      { dx:  0.00,  dy:  0.00, dz:  0.045 },
      { dx:  0.00,  dy:  0.00, dz: -0.045 },
      { dx:  0.00,  dy:  0.00, dz:  0.095 },
      { dx:  0.00,  dy:  0.00, dz: -0.095 },
      { dx:  0.00,  dy: -0.08, dz:  0.00 },
      { dx:  0.00,  dy: -0.15, dz:  0.00 }
    ];

    for (let i = 0; i < offsets.length; i++) {
      const s = offsets[i];
      points.push({
        x: s.dx,
        y: starY + s.dy,
        z: s.dz,
        ch: chars.star,
        color: colors.star,
        kind: 'star',
        isRim: false
      });
    }
  }

  function centerAndMeasure(points) {
    let foliageMinY = Infinity;
    let foliageMaxY = -Infinity;
    let minY = Infinity;
    let maxHorizR = 0;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p.y < minY) minY = p.y;
      const hr = Math.hypot(p.x, p.z);
      if (hr > maxHorizR) maxHorizR = hr;

      // Size the tree on foliage + lights + star only, so the extra trunk
      // length can spill past the lower bound and seat into the hill.
      if (p.kind !== 'trunk') {
        if (p.y < foliageMinY) foliageMinY = p.y;
        if (p.y > foliageMaxY) foliageMaxY = p.y;
      }
    }

    // Center the foliage (and star) vertically; trunk hangs below.
    const foliageMid = (foliageMinY + foliageMaxY) * 0.5;
    for (let i = 0; i < points.length; i++) {
      points[i].y -= foliageMid;
    }

    const maxAbsY = (foliageMaxY - foliageMinY) * 0.5;

    return { maxAbsY, maxHorizR };
  }

  TreeApp.createTreeModel = function createTreeModel() {
    const rand = TreeApp.createRng(seed);
    const points = [];
    const tierBuckets = [];

    addFoliageTiers(points, tierBuckets, rand);
    const lights = attachLights(points, tierBuckets, rand);
    addGarland(points, rand);
    addTrunk(points, rand);
    addStar(points);

    const { maxAbsY, maxHorizR } = centerAndMeasure(points);

    // The secret ornament is the first light placed on the bottom bough.
    const secretOrnamentIndex = lights.length > 0 ? lights[0].index : -1;

    function blinkLights() {
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        if (Math.random() < 0.30) {
          l.on = Math.random() < 0.74;
          const pt = points[l.index];
          pt.ch = l.on ? l.lightCh : l.leafCh;
          pt.color = l.on ? l.lightColor : l.leafColor;
          pt.kind = l.on ? 'light' : 'foliage';
        }
      }
    }

    return { points, lights, maxAbsY, maxHorizR, secretOrnamentIndex, blinkLights };
  };
})();
