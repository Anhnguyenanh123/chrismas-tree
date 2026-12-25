(() => {
  'use strict';

  const TreeApp = (window.TreeApp = window.TreeApp || {});

  const SECRET_CATALOG = [
    {
      id: 'santa',
      clue: 'catch the sleigh crossing the high sky',
      wishes: [
        "Well, you actually spotted Santa. Hope something good finds you this Christmas.",
        "Santa made a quick stop for you, Bạn Bi. Merry Christmas!"
      ]
    },
    {
      id: 'gift',
      clue: 'find the little gift left by the cottage',
      wishes: [
        "Found your present! Hope this Christmas brings you a few nice surprises.",
        "A little something for Bạn Bi. Hope you like what the new year has in store."
      ]
    },
    {
      id: 'bright-star',
      clue: 'find the bright star in the constellation',
      wishes: [
        "Nice find! Keep chasing whatever makes you happy.",
        "One star closer. Hope things work out the way you want them to, mate."
      ]
    },
    {
      id: 'ornament',
      clue: 'tap a colored O ornament on the tree',
      wishes: [
        "You found the ornament! Keep doing your thing and enjoy the little wins.",
        "A little Christmas sparkle for ya. Have a good one!"
      ]
    },
    {
      id: 'deer',
      clue: 'find a quiet deer on the hillside',
      wishes: [
        "Even the deer is taking a break. Hope you get some well-deserved rest too.",
        "Slow down, enjoy the holidays, and don't forget to have some fun."
      ]
    },
    {
      id: 'moon',
      clue: 'look up toward the crescent moon',
      wishes: [
        "A quiet Christmas night. Hope everything has been going well for you, Bạn Bi.",
        "You found the moon! That's one more little surprise unlocked. Merry Christmas!"
      ]
    }
  ];

  TreeApp.createSecretWishes = function createSecretWishes({
    canvasEl,
    wishesEl,
    wishLineEl,
    hintBtnEl,
    getHotspots,
    summonSanta,
    setHovered,
    setSleighPaused,
    onReveal
  }) {
    const ctx = canvasEl && canvasEl.getContext ? canvasEl.getContext('2d') : null;
    const byId = new Map(SECRET_CATALOG.map((item) => [item.id, item]));
    const discovered = new Set();
    const visitCounts = new Map();
    const bursts = [];

    let missCount = 0;
    let activeHint = null;
    let time = 0;
    let lastMouse = { x: -9999, y: -9999 };
    let currentHover = null;
    let sleighPauseTimer = 0;

    function updateHintControl(customLabel) {
      if (!hintBtnEl) return;
      const countText = `${discovered.size} of ${SECRET_CATALOG.length}`;
      if (customLabel) {
        hintBtnEl.textContent = `${customLabel} · ${countText}`;
      } else if (discovered.size >= SECRET_CATALOG.length) {
        hintBtnEl.textContent = countText;
      } else {
        hintBtnEl.textContent = `hint · ${countText}`;
      }
    }

    function replayWishAnimation() {
      if (!wishesEl || !wishesEl.classList) return;
      wishesEl.classList.remove('wish-reveal');
      if (wishesEl.offsetWidth !== undefined) {
        void wishesEl.offsetWidth;
      }
      wishesEl.classList.add('wish-reveal');
    }

    function spawnBurst(x, y) {
      const glyphs = ['+', '*', '·'];
      const colors = ['255, 226, 122', '126, 203, 255', '255, 90, 106'];
      for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const speed = 26 + Math.random() * 48;
        bursts.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 8,
          life: 0,
          maxLife: 0.72 + Math.random() * 0.32,
          glyph: glyphs[i % glyphs.length],
          color: colors[i % colors.length]
        });
      }
    }

    function revealSecret(spot) {
      const entry = byId.get(spot.id);
      if (!entry) return false;

      missCount = 0;
      const count = visitCounts.get(spot.id) || 0;
      visitCounts.set(spot.id, count + 1);
      discovered.add(spot.id);

      if (activeHint && activeHint.id === spot.id) {
        activeHint = null;
      }

      if (wishLineEl) {
        wishLineEl.textContent = entry.wishes[count % entry.wishes.length];
      }

      replayWishAnimation();
      spawnBurst(spot.x, spot.y);
      updateHintControl();

      // Let the scene throw fireworks at the spot that was just uncovered.
      if (onReveal) onReveal(spot, count);

      // The sleigh pauses when its wish is revealed, then resumes shortly after.
      if (spot.id === 'santa' && setSleighPaused) {
        setSleighPaused(true);
        sleighPauseTimer = 3.2;
      }

      return true;
    }

    function triggerHint() {
      const next = SECRET_CATALOG.find((item) => !discovered.has(item.id));
      if (!next) {
        activeHint = null;
        updateHintControl();
        return null;
      }

      if (next.id === 'santa' && summonSanta) {
        summonSanta();
      }

      activeHint = {
        id: next.id,
        clue: next.clue,
        timeLeft: 5.5
      };
      updateHintControl(next.clue);
      return activeHint;
    }

    function handleTap(x, y) {
      const spots = getHotspots ? getHotspots() : [];
      let closest = null;
      let closestDist = Infinity;

      for (let i = 0; i < spots.length; i++) {
        const spot = spots[i];
        const dist = Math.hypot(x - spot.x, y - spot.y);
        if (dist <= spot.radius && dist < closestDist) {
          closest = spot;
          closestDist = dist;
        }
      }

      if (closest) {
        return { hit: true, id: closest.id, found: revealSecret(closest) };
      }

      missCount++;
      if (discovered.size >= SECRET_CATALOG.length) {
        updateHintControl();
      } else if (missCount === 1) {
        updateHintControl('look around sky or ground');
      } else {
        triggerHint();
      }
      return { hit: false, missCount };
    }

    function updateHover() {
      if (!getHotspots) return;
      const spots = getHotspots();
      let found = null;
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        if (Math.hypot(lastMouse.x - s.x, lastMouse.y - s.y) <= s.radius) {
          found = s.id;
          break;
        }
      }
      if (found !== currentHover) {
        currentHover = found;
        if (setHovered) setHovered(found);
      }
    }

    function step(dt) {
      time += dt;

      if (sleighPauseTimer > 0) {
        sleighPauseTimer -= dt;
        if (sleighPauseTimer <= 0 && setSleighPaused) {
          setSleighPaused(false);
        }
      }

      updateHover();

      if (!ctx) return;

      if (activeHint) {
        activeHint.timeLeft -= dt;
        if (activeHint.timeLeft <= 0) {
          activeHint = null;
          updateHintControl();
        } else {
          const spots = getHotspots ? getHotspots() : [];
          const targets = spots.filter((s) => s.id === activeHint.id);
          const fade = Math.min(1, activeHint.timeLeft / 1.0);

          for (let i = 0; i < targets.length; i++) {
            const t = targets[i];
            const pulse = (Math.sin(time * 4.5) + 1) * 0.5;
            const r1 = 16 + pulse * 14;
            const r2 = 10 + (1 - pulse) * 8;

            ctx.save();
            ctx.strokeStyle = `rgba(255, 226, 122, ${(0.58 * fade * (1 - pulse * 0.45)).toFixed(3)})`;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(t.x, t.y, r1, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = `rgba(126, 203, 255, ${(0.35 * fade).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(t.x, t.y, r2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      if (bursts.length > 0) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '11px Consolas, "SFMono-Regular", Menlo, monospace';

        for (let i = bursts.length - 1; i >= 0; i--) {
          const b = bursts[i];
          b.life += dt;
          if (b.life >= b.maxLife) {
            bursts.splice(i, 1);
            continue;
          }
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.vy += 28 * dt;
          const alpha = (1 - b.life / b.maxLife) * 0.92;
          ctx.fillStyle = `rgba(${b.color}, ${alpha.toFixed(3)})`;
          ctx.fillText(b.glyph, b.x, b.y);
        }
      }
    }

    function onPointerMove(e) {
      lastMouse.x = e.clientX;
      lastMouse.y = e.clientY;
    }

    if (hintBtnEl && hintBtnEl.addEventListener) {
      hintBtnEl.addEventListener('click', (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        triggerHint();
      });
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });

    updateHintControl();

    return {
      handleTap,
      triggerHint,
      step,
      getProgress: () => ({ found: discovered.size, total: SECRET_CATALOG.length, activeHint })
    };
  };
})();
