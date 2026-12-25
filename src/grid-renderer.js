(() => {
  'use strict';

  const TreeApp = (window.TreeApp = window.TreeApp || {});
  const { cameraDistance, colors, chars } = TreeApp.CONFIG;
  const clamp = TreeApp.clamp;

  /**
   * Create the depth-buffered 3D-to-ASCII `<pre>` grid renderer with crisp silhouette edges.
   */
  TreeApp.createGridRenderer = function createGridRenderer(preEl, model) {
    let cols = 70;
    let rows = 40;
    let charAspect = 0.6;
    let baseScale = 12;
    const minZoom = 1;
    const maxZoom = 1;
    let lastOrnamentCol = 34.5;
    let lastOrnamentRow = 20;
    let hoveredId = null;

    let zBuf = new Float32Array(cols * rows);
    let chBuf = new Array(cols * rows);
    let colBuf = new Array(cols * rows);
    let kindBuf = new Uint8Array(cols * rows); // 0=empty, 1=foliage, 2=light, 3=trunk, 4=star

    function measureCharAspect() {
      const probe = document.createElement('span');
      probe.style.position = 'fixed';
      probe.style.visibility = 'hidden';
      probe.style.top = '-9999px';
      probe.style.left = '-9999px';
      probe.style.fontFamily = getComputedStyle(preEl).fontFamily;
      probe.style.fontSize = '20px';
      probe.style.lineHeight = '1';
      probe.style.whiteSpace = 'pre';
      probe.textContent = 'MMMMMMMMMM\nMMMMMMMMMM\nMMMMMMMMMM\nMMMMMMMMMM\nMMMMMMMMMM';
      document.body.appendChild(probe);
      const rect = probe.getBoundingClientRect();
      document.body.removeChild(probe);
      const cw = rect.width / 10;
      const ch = rect.height / 5;
      if (cw > 0 && ch > 0) {
        charAspect = cw / ch;
      }
    }

    /**
     * Vertical space claimed by everything stacked around the tree — wish
     * panel, hint plaque, flex gaps, stage padding — measured from the live
     * DOM so the art keeps its footing when breakpoints change type sizes.
     */
    function measureReservedHeight() {
      const stage = preEl.parentElement;
      if (!stage || !stage.children) return 96;

      let reserved = 0;
      const children = stage.children;
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child === preEl) continue;
        const cs = getComputedStyle(child);
        reserved += child.getBoundingClientRect().height || 0;
        reserved += parseFloat(cs.marginTop) || 0;
        reserved += parseFloat(cs.marginBottom) || 0;
      }

      const stageCs = getComputedStyle(stage);
      reserved += (parseFloat(stageCs.paddingTop) || 0) + (parseFloat(stageCs.paddingBottom) || 0);
      reserved += (parseFloat(stageCs.rowGap) || 0) * Math.max(0, children.length - 1);
      return reserved;
    }

    function rebuild() {
      measureCharAspect();

      // Body padding carries the safe-area insets on notched devices.
      const bodyCs = getComputedStyle(document.body);
      const bodyPadV = (parseFloat(bodyCs.paddingTop) || 0) + (parseFloat(bodyCs.paddingBottom) || 0);

      const availW = window.innerWidth * 0.94;
      const availH = Math.max(180, window.innerHeight - bodyPadV - measureReservedHeight()) * 0.96;
      const targetCols = 70;
      const targetRows = 40;
      const idealFont = Math.min(availW / (targetCols * charAspect), availH / targetRows);

      let fontSize;
      if (idealFont >= 12) {
        cols = targetCols;
        rows = targetRows;
        fontSize = Math.min(21, idealFont);
      } else {
        fontSize = clamp(Math.min(availW / (44 * charAspect), availH / 32), 9.5, 14.5);
        cols = clamp(Math.floor(availW / (fontSize * charAspect)), 34, targetCols);
        const maxPortraitRows = Math.max(26, Math.round(cols * charAspect * 1.48));
        rows = clamp(Math.floor(availH / fontSize), 24, Math.min(44, maxPortraitRows));
      }

      preEl.style.fontSize = fontSize.toFixed(2) + 'px';
      // Colored spans round text widths differently as their contents rotate.
      const renderedFontSize = Number(fontSize.toFixed(2));
      preEl.style.width = (cols * renderedFontSize * charAspect).toFixed(2) + 'px';
      preEl.style.height = (rows * renderedFontSize).toFixed(2) + 'px';
      preEl.style.flexShrink = '0';

      const size = cols * rows;
      zBuf = new Float32Array(size);
      chBuf = new Array(size);
      colBuf = new Array(size);
      kindBuf = new Uint8Array(size);

      const maxYBound = model.maxAbsY * 1.04;
      const maxXBound = model.maxHorizR * (cameraDistance / (cameraDistance - model.maxHorizR)) * 1.02;

      const halfRows = (rows - 1) * 0.5;
      const halfColsInRowUnits = ((cols - 1) * 0.5) * charAspect;

      baseScale = Math.min((halfRows * 0.78) / maxYBound, (halfColsInRowUnits * 0.82) / maxXBound);

    }

    function setHovered(id) {
      hoveredId = id;
    }

    function render(rotX, rotY) {
      zBuf.fill(-Infinity);
      chBuf.fill(' ');
      colBuf.fill('');
      kindBuf.fill(0);

      const points = model.points;
      const sinY = Math.sin(rotY);
      const cosY = Math.cos(rotY);
      const sinX = Math.sin(rotX);
      const cosX = Math.cos(rotX);

      const halfCols = (cols - 1) * 0.5;
      const halfRows = (rows - 1) * 0.5;
      // Orthographic projection keeps scale independent of depth and rotation.
      const projectionScale = baseScale;

      const isOrnamentHovered = hoveredId === 'ornament';

      for (let i = 0; i < points.length; i++) {
        const p = points[i];

        const x1 = p.x * cosY + p.z * sinY;
        const z1 = -p.x * sinY + p.z * cosY;
        const y2 = p.y * cosX - z1 * sinX;
        const z2 = p.y * sinX + z1 * cosX;

        const col = Math.round(halfCols + (x1 * projectionScale) / charAspect);
        const row = Math.round(halfRows - y2 * projectionScale);

        // Track the secret ornament's screen position for the hotspot.
        if (i === model.secretOrnamentIndex && col >= 0 && col < cols && row >= 0 && row < rows) {
          lastOrnamentCol = col;
          lastOrnamentRow = row;
        }

        if (col >= 0 && col < cols && row >= 0 && row < rows) {
          const idx = row * cols + col;
          // Ornaments sit slightly proud of quiet needles so rare bright lights never flicker behind fill
          const effectiveZ = p.kind === 'light' ? z2 + 0.08 : z2;
          if (effectiveZ > zBuf[idx]) {
            zBuf[idx] = effectiveZ;
            chBuf[idx] = p.ch;
            colBuf[idx] = p.color;
            kindBuf[idx] = p.kind === 'foliage' ? 1 : p.kind === 'light' ? 2 : p.kind === 'trunk' ? 3 : 4;
          }
        }
      }

      // Brighten the secret ornament when hovered: lift its color and force glow.
      if (isOrnamentHovered && model.secretOrnamentIndex >= 0) {
        const pt = points[model.secretOrnamentIndex];
        const x1 = pt.x * cosY + pt.z * sinY;
        const z1 = -pt.x * sinY + pt.z * cosY;
        const y2 = pt.y * cosX - z1 * sinX;
        const col = Math.round(halfCols + (x1 * projectionScale) / charAspect);
        const row = Math.round(halfRows - y2 * projectionScale);
        if (col >= 0 && col < cols && row >= 0 && row < rows) {
          const idx = row * cols + col;
          chBuf[idx] = 'O';
          colBuf[idx] = '#ffffff';
          kindBuf[idx] = 2;
        }
      }

      // Highlight the outer left/right silhouette boundary of foliage rows with dense bright edge chars
      for (let r = 0; r < rows; r++) {
        const rowOffset = r * cols;
        for (let c = 0; c < cols; c++) {
          const idx = rowOffset + c;
          if (kindBuf[idx] !== 1) continue;
          const leftEmpty = c === 0 || (kindBuf[idx - 1] !== 1 && kindBuf[idx - 1] !== 2);
          const rightEmpty = c === cols - 1 || (kindBuf[idx + 1] !== 1 && kindBuf[idx + 1] !== 2);
          if (leftEmpty || rightEmpty) {
            chBuf[idx] = chars.foliageEdge;
            colBuf[idx] = colors.foliageEdge;
          }
        }
      }

      const lines = new Array(rows);
      for (let r = 0; r < rows; r++) {
        const rowOffset = r * cols;
        let line = '';
        let c = 0;

        while (c < cols) {
          const color = colBuf[rowOffset + c];
          const isGlow = kindBuf[rowOffset + c] === 2 || kindBuf[rowOffset + c] === 4;
          if (!color) {
            let end = c + 1;
            while (end < cols && !colBuf[rowOffset + end]) end++;
            line += ' '.repeat(end - c);
            c = end;
          } else {
            let seg = chBuf[rowOffset + c];
            let end = c + 1;
            while (
              end < cols &&
              colBuf[rowOffset + end] === color &&
              (kindBuf[rowOffset + end] === 2 || kindBuf[rowOffset + end] === 4) === isGlow
            ) {
              seg += chBuf[rowOffset + end];
              end++;
            }
            const cls = isGlow ? ' class="glow"' : '';
            line += `<span${cls} style="color:${color}">${seg}</span>`;
            c = end;
          }
        }
        lines[r] = line;
      }

      preEl.innerHTML = lines.join('\n');
    }

    function getZoomBounds() {
      return { minZoom, maxZoom };
    }

    function getOrnamentTarget() {
      const rect = preEl.getBoundingClientRect ? preEl.getBoundingClientRect() : null;
      if (!rect || rect.width <= 0 || rect.height <= 0) {
        return {
          id: 'ornament',
          x: window.innerWidth * 0.5,
          y: window.innerHeight * 0.55,
          radius: 30,
          clue: 'Tap a colored O ornament on the outer edge of the tree'
        };
      }
      const x = rect.left + ((lastOrnamentCol + 0.5) / cols) * rect.width;
      const y = rect.top + ((lastOrnamentRow + 0.5) / rows) * rect.height;
      return {
        id: 'ornament',
        x,
        y,
        radius: 26,
        clue: 'Tap a colored O ornament on the outer edge of the tree'
      };
    }

    function getMetrics() {
      return { cols, rows, baseScale, charAspect, minZoom, maxZoom };
    }

    return { rebuild, render, setHovered, getZoomBounds, getOrnamentTarget, getMetrics };
  };
})();
