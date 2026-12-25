(() => {
  'use strict';

  const TreeApp = (window.TreeApp = window.TreeApp || {});
  const { blinkIntervalMs } = TreeApp.CONFIG;

  function boot() {
    const snowEl = document.getElementById('snow');
    const cursorEl = document.getElementById('cursor-fx');
    const preEl = document.getElementById('tree');
    const hintEl = document.getElementById('hint');
    const wishesEl = document.getElementById('wishes');
    const wishLineEl = document.getElementById('wish-line');
    const hintBtnEl = document.getElementById('secret-hint-btn');

    const model = TreeApp.createTreeModel();
    const renderer = TreeApp.createGridRenderer(preEl, model);
    const sky = TreeApp.createSkyBackdrop(snowEl);
    const scene = TreeApp.createWinterScene(snowEl);
    const fireworks = TreeApp.createFireworks(snowEl);
    const snow = TreeApp.createSnowBackdrop(snowEl);
    const secrets = TreeApp.createSecretWishes({
      canvasEl: snowEl,
      wishesEl,
      wishLineEl,
      hintBtnEl,
      getHotspots: () => [
        renderer.getOrnamentTarget(),
        ...sky.getHotspots(),
        ...scene.getHotspots()
      ],
      summonSanta: scene.summonSanta,
      setHovered: (id) => {
        sky.setHovered(id);
        scene.setHovered(id);
        renderer.setHovered(id);
      },
      setSleighPaused: (paused) => scene.setSleighPaused(paused),
      onReveal: (spot) => fireworks.celebrate(spot.x, spot.y)
    });
    const input = TreeApp.createInputController({
      hintEl,
      onTap: secrets.handleTap
    });
    const cursorFx = TreeApp.createCursorFx(cursorEl);

    // The scene spreads its props over several depth tiers, so it needs to know
    // which parts of the viewport are already taken by the tree and the text.
    function measureUiBoxes() {
      const boxes = [];
      for (const el of [wishesEl, hintBtnEl]) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          boxes.push({ x: r.left, y: r.top, w: r.width, h: r.height });
        }
      }
      return boxes;
    }

    function measureTreeCone() {
      const r = preEl.getBoundingClientRect();
      return r.height > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
    }

    function handleResize() {
      sky.resize();
      renderer.rebuild();
      scene.resize({ avoid: measureUiBoxes(), tree: measureTreeCone() });
      fireworks.resize();
      snow.resize();
      cursorFx.resize();
    }

    window.addEventListener('resize', handleResize);
    handleResize();

    let blinkAcc = 0;
    let lastTime = performance.now();

    function tick(now) {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      blinkAcc += dt * 1000;
      if (blinkAcc >= blinkIntervalMs) {
        blinkAcc %= blinkIntervalMs;
        model.blinkLights();
      }

      sky.step(dt, true);
      // Scene first, then fireworks: the shared canvas paints mountains and
      // hills inside scene.step, so the shells must land on top of them or the
      // ridgelines would swallow the bursts.
      scene.step(dt, false);
      const lights = scene.takeFireworkLights();
      for (let i = 0; i < lights.length; i++) {
        fireworks.launch(lights[i].x, lights[i].y);
      }
      fireworks.step(dt);
      snow.step(dt, false);
      secrets.step(dt);
      input.step(dt);
      cursorFx.step(dt);
      const { rotX, rotY } = input.getView();
      renderer.render(rotX, rotY);

      requestAnimationFrame(tick);
    }

    sky.step(0, true);
    scene.step(0, false);
    fireworks.step(0);
    snow.step(0, false);
    secrets.step(0);
    const { rotX, rotY } = input.getView();
    renderer.render(rotX, rotY);
    requestAnimationFrame(tick);

    TreeApp.instance = { model, renderer, sky, scene, fireworks, snow, secrets, input, cursorFx };
  }

  boot();
})();
