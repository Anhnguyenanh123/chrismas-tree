(() => {
  'use strict';

  const TreeApp = (window.TreeApp = window.TreeApp || {});
  const { autoSpinSpeed, initialTilt } = TreeApp.CONFIG;
  // Pointer interactions discover secrets without changing the automatic view.
  TreeApp.createInputController = function createInputController({ hintEl, onTap }) {
    let rotY = 0;
    const pointers = new Map();
    let hasFadedHint = false;
    let hadMultiTouch = false;

    function fadeHint() {
      if (!hasFadedHint) {
        hasFadedHint = true;
        hintEl.classList.add('hidden');
      }
    }
    function onPointerDown(e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      // Count UI touches too, so a pinch that starts on the hint is never a tap.
      if (pointers.size === 0) hadMultiTouch = false;
      else hadMultiTouch = true;
      const ui = Boolean(e.target && e.target.closest && e.target.closest('[data-ui]'));
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, distance: 0, ui });
      if (ui) return;
      try {
        document.documentElement.setPointerCapture(e.pointerId);
      } catch (_) { }
    }

    function onPointerMove(e) {
      const pointer = pointers.get(e.pointerId);
      if (!pointer) return;
      pointer.distance += Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y);
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    }

    function onPointerEnd(e) {
      const pointer = pointers.get(e.pointerId);
      if (!pointer) return;
      onPointerMove(e);
      pointers.delete(e.pointerId);
      if (!hadMultiTouch && !pointer.ui && pointer.distance <= 5 && e.type === 'pointerup' && onTap) {
        onTap(e.clientX, e.clientY);
        fadeHint();
      }
    }

    function blockZoom(e) {
      e.preventDefault();
    }

    function onKeyDown(e) {
      const zoomKeys = ['+', '=', '-', '_', '0', 'Add', 'Subtract'];
      const zoomCodes = ['Equal', 'Minus', 'Digit0', 'NumpadAdd', 'NumpadSubtract', 'Numpad0'];
      if ((e.ctrlKey || e.metaKey) && (zoomKeys.includes(e.key) || zoomCodes.includes(e.code))) {
        blockZoom(e);
      }
    }

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
    window.addEventListener('wheel', blockZoom, { passive: false, capture: true });
    window.addEventListener('keydown', onKeyDown, { capture: true });
    // Safari trackpad gestures do not always arrive as Ctrl+wheel.
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
      window.addEventListener(type, blockZoom, { passive: false });
    }
    window.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1) blockZoom(e);
    }, { passive: false });
    window.addEventListener('blur', () => {
      pointers.clear();
      hadMultiTouch = false;
    });

    function step(dt) {
      rotY = (rotY + autoSpinSpeed * dt) % (Math.PI * 2);
    }

    function getView() {
      return { rotX: initialTilt, rotY, zoom: 1 };
    }

    function setView(next) {
      if (Number.isFinite(next.rotY)) rotY = next.rotY % (Math.PI * 2);
    }

    return { step, getView, setView };
  };
})();
