(() => {
  'use strict';

  const TreeApp = (window.TreeApp = window.TreeApp || {});

  TreeApp.CONFIG = {
    colors: {
      foliageFill: '#175429',
      foliageEdge: '#2ea84a',
      lights: ['#ffd45a', '#ff5a6a', '#7ecbff'],
      trunk: '#5c381c',
      star: '#ffe27a',
      tinsel: ['#ffd45a', '#e8f0ff', '#ffe9b0', '#ff9ab0'],
      garland: '#ffe27a',
      accent: ['#ff5a6a', '#ffd45a', '#7ecbff']
    },
    chars: {
      foliageFill: ['.', '*'],
      foliageEdge: '#',
      lights: ['O', '@'],
      trunk: '|',
      star: '+',
      tinsel: ['~', '%', '^', '"', '`'],
      garland: '*',
      accent: ['o', '°', '·']
    },
    cameraDistance: 5.2,
    autoSpinSpeed: 0.35,
    blinkIntervalMs: 450,
    initialTilt: 0,
    goldenAngle: Math.PI * (3 - Math.sqrt(5)),
    seed: 20261225
  };

  /** Clamp a number within [min, max]. */
  TreeApp.clamp = function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  };

  /** Deterministic PRNG (Mulberry32) for consistent organic placement. */
  TreeApp.createRng = function createRng(seed) {
    let state = seed >>> 0;
    return function nextRandom() {
      state |= 0;
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
})();
