(() => {
  "use strict";

  const STORAGE_KEY = "ember_pyrometer_best_score_v1";
  const PROGRESS_KEY = "ember_pyrometer_progress_v1";

  // DOM elements
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const cubeGridWrap = document.getElementById("cube-grid-wrap");
  const cubeGridEl = document.getElementById("cube-grid");
  const celebrationBanner = document.getElementById("celebration-banner");
  const heatMetersEl = document.getElementById("heat-meters");
  const barDeepRed = document.getElementById("bar-deep-red");
  const barOrange = document.getElementById("bar-orange");
  const barYellow = document.getElementById("bar-yellow");
  const barWhiteHot = document.getElementById("bar-white-hot");
  const tempDeepRed = document.getElementById("temp-deep-red");
  const tempOrange = document.getElementById("temp-orange");
  const tempYellow = document.getElementById("temp-yellow");
  const tempWhiteHot = document.getElementById("temp-white-hot");
  const hudLevelName = document.getElementById("hud-level-name");
  const hudScore = document.getElementById("hud-score");
  const hudCombo = document.getElementById("hud-combo");
  const hudWave = document.getElementById("hud-wave");
  const hudActions = document.getElementById("hud-actions");
  const hudShift = document.getElementById("hud-shift");
  const hudMatched = document.getElementById("hud-matched");
  const hudCharcoal = document.getElementById("hud-charcoal");
  const hudStabilityPct = document.getElementById("hud-stability-pct");
  const hudStabilityBar = document.getElementById("hud-stability-bar");
  const hudHeatPct = document.getElementById("hud-heat-pct");
  const hudHeatBar = document.getElementById("hud-heat-bar");

  const screenStart = document.getElementById("screen-start");
  const screenInstructions = document.getElementById("screen-instructions");
  const screenLevels = document.getElementById("screen-levels");
  const screenSettings = document.getElementById("screen-settings");
  const screenVictory = document.getElementById("screen-victory");
  const screenPause = document.getElementById("screen-pause");
  const screenGameover = document.getElementById("screen-gameover");

  const startBestScore = document.getElementById("start-best-score");
  const finalScore = document.getElementById("final-score");
  const finalBest = document.getElementById("final-best");
  const finalPeakTemp = document.getElementById("final-peak-temp");
  const finalCombo = document.getElementById("final-combo");
  const gameoverReason = document.getElementById("gameover-reason");

  const btnStart = document.getElementById("btn-start");
  const btnResume = document.getElementById("btn-resume");
  const btnRestartPause = document.getElementById("btn-restart-pause");
  const btnRestart = document.getElementById("btn-restart");
  const btnPause = document.getElementById("btn-pause");
  const btnPauseHome = document.getElementById("btn-pause-home");
  const btnMute = document.getElementById("btn-mute");
  const btnVent = document.getElementById("btn-vent");
  const btnOpenLevels = document.getElementById("btn-open-levels");
  const btnCloseLevels = document.getElementById("btn-close-levels");
  const btnOpenInstructions = document.getElementById("btn-open-instructions");
  const btnCloseInstructions = document.getElementById("btn-close-instructions");
  const btnOpenSettings = document.getElementById("btn-open-settings");
  const btnCloseSettings = document.getElementById("btn-close-settings");
  const btnToggleMusic = document.getElementById("btn-toggle-music");
  const btnToggleSfx = document.getElementById("btn-toggle-sfx");
  const btnNextLevel = document.getElementById("btn-next-level");
  const btnVictoryHome = document.getElementById("btn-victory-home");
  const victoryScore = document.getElementById("victory-score");
  const victoryCombo = document.getElementById("victory-combo");
  const victoryText = document.getElementById("victory-text");

  // Web Audio synthesizer (no external assets required)
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.musicEnabled = true;
      this.musicTimer = null;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (this.musicEnabled && !this.musicTimer) {
        this.startMusic();
      }
    }

    startMusic() {
      if (this.musicTimer || !this.ctx || !this.musicEnabled) return;
      const notes = [110, 146.83, 164.81, 220, 164.81, 146.83];
      let step = 0;
      this.musicTimer = setInterval(() => {
        if (!this.musicEnabled || this.muted || state.mode !== "playing") return;
        const freq = notes[step % notes.length];
        step++;
        this.playTone(freq, 0.55, "sine", 0.025);
      }, 650);
    }

    stopMusic() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }

    playTone(freq, duration, type = "sine", gainVal = 0.08, slideTo = null) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    harvest(temp) {
      const base = 320 + Math.min(900, (temp - 400) * 0.6);
      this.playTone(base, 0.14, "triangle", 0.1, base * 1.45);
    }

    slagHit() {
      this.playTone(150, 0.22, "sawtooth", 0.12, 70);
    }

    vent() {
      this.playTone(420, 0.28, "sine", 0.09, 140);
    }

    overheat() {
      this.playTone(220, 0.35, "square", 0.08, 110);
    }
  }

  const sfx = new SoundEngine();

  // Game state
  const state = {
    mode: "start", // 'start' | 'playing' | 'paused' | 'gameover'
    width: 0,
    height: 0,
    dpr: 1,
    score: 0,
    bestScore: Number(localStorage.getItem(STORAGE_KEY) || 0),
    combo: 1,
    maxCombo: 1,
    peakTemp: 0,
    wave: 1,
    elapsed: 0,
    actions: 0,
    matched: 0,
    charcoal: 0,
    stability: 100,
    sensorHeat: 0,
    heatBands: {
      deepRed: 15,
      orange: 15,
      yellow: 15,
      whiteHot: 15,
    },
    overheatedTimer: 0,
    spawnTimer: 0,
    shake: 0,
    pointer: {
      x: 0,
      y: 0,
      active: false,
      hoveredEmber: null,
    },
    embers: [],
    particles: [],
    floatingTexts: [],
    bgSparks: [],
  };

  const defaultProgress = { unlockedLevel: 1, completed: {} };
  let progress = defaultProgress;
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
    if (saved && typeof saved.unlockedLevel === "number") {
      progress = { unlockedLevel: saved.unlockedLevel, completed: saved.completed || {} };
    }
  } catch (_) {}

  function saveProgress() {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  }

  function refreshLevelButtons() {
    const levelNames = ["LEVEL 1 — FIRST SPARK", "LEVEL 2 — BURNING FURNACE", "LEVEL 3 — WHITE-HOT INFERNO"];
    document.querySelectorAll(".level-select-btn").forEach((btn) => {
      const lvl = Number(btn.dataset.level || 1);
      const isUnlocked = lvl <= progress.unlockedLevel;
      const compScore = progress.completed[lvl];
      btn.disabled = !isUnlocked;
      btn.style.opacity = isUnlocked ? "1" : "0.45";
      btn.style.cursor = isUnlocked ? "pointer" : "not-allowed";
      if (!isUnlocked) {
        btn.textContent = `🔒 ${levelNames[lvl - 1]}`;
      } else if (compScore !== undefined) {
        btn.textContent = `✓ ${levelNames[lvl - 1]} · COMPLETED (${compScore.toLocaleString()} pts)`;
      } else {
        btn.textContent = levelNames[lvl - 1];
      }
    });
  }

  startBestScore.textContent = state.bestScore.toLocaleString();
  refreshLevelButtons();

  // Resize handling with DPR
  function resize() {
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    if (!state.pointer.active) {
      state.pointer.x = state.width * 0.5;
      state.pointer.y = state.height * 0.5;
    }
  }
  window.addEventListener("resize", resize);
  resize();

  // Background ambient furnace sparks
  function initBgSparks() {
    state.bgSparks = [];
    for (let i = 0; i < 45; i++) {
      state.bgSparks.push({
        x: Math.random() * state.width,
        y: Math.random() * state.height,
        r: 0.8 + Math.random() * 1.8,
        vy: 15 + Math.random() * 35,
        alpha: 0.15 + Math.random() * 0.35,
      });
    }
  }
  initBgSparks();

  // Ember factory
  function spawnEmber() {
    const roll = Math.random();
    const waveBoost = Math.min(0.2, (state.wave - 1) * 0.025);
    let type = "warm";
    let temp = 520 + Math.random() * 330;
    let radius = 18 + Math.random() * 8;
    let points = 100;
    let speed = 70 + Math.random() * 45 + state.wave * 6;
    let color = "#ff6b2b";
    let coreColor = "#ffb703";

    if (roll < 0.16 + waveBoost * 0.4) {
      type = "slag";
      temp = 180 + Math.random() * 90;
      radius = 17 + Math.random() * 7;
      points = 0;
      speed = 65 + Math.random() * 40 + state.wave * 4;
      color = "#4b4453";
      coreColor = "#756c80";
    } else if (roll > 0.84 - waveBoost * 0.5) {
      type = "plasma";
      temp = 1320 + Math.random() * 280;
      radius = 15 + Math.random() * 5;
      points = 500;
      speed = 115 + Math.random() * 55 + state.wave * 8;
      color = "#ffd166";
      coreColor = "#fffdf2";
    } else if (roll > 0.55) {
      type = "hot";
      temp = 900 + Math.random() * 350;
      radius = 16 + Math.random() * 7;
      points = 250;
      speed = 90 + Math.random() * 45 + state.wave * 7;
      color = "#ff9f1c";
      coreColor = "#ffe699";
    }

    const margin = Math.max(40, radius + 20);
    state.embers.push({
      x: margin + Math.random() * Math.max(40, state.width - margin * 2),
      y: state.height + radius + 10,
      vx: (Math.random() - 0.5) * 32,
      vy: -speed,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 14 + Math.random() * 22,
      radius,
      type,
      temp: Math.round(temp),
      points,
      color,
      coreColor,
      pulse: Math.random() * Math.PI * 2,
    });
  }

  function spawnBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 60 + Math.random() * 180;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        r: 2 + Math.random() * 3,
        color,
      });
    }
  }

  function addFloatingText(x, y, text, color) {
    state.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  const LEVEL_NAMES = [
    "First Spark",
    "Burning Furnace",
    "White-hot Inferno",
    "Dragonfire Kiln",
    "Sunsteel Foundry",
    "Volcanic Spire",
  ];

  function updateHud() {
    const levelName = LEVEL_NAMES[Math.min(LEVEL_NAMES.length - 1, state.wave - 1)];
    hudLevelName.textContent = `LEVEL ${state.wave} · ${levelName}`;
    hudScore.textContent = state.score.toLocaleString();
    hudCombo.textContent = `x${state.combo}`;
    hudWave.textContent = String(state.wave);
    hudActions.textContent = state.actions.toLocaleString();
    const shiftSec = Math.max(1, Math.ceil(22 - (state.elapsed % 22)));
    hudShift.textContent = `${shiftSec}s`;
    const matchTarget = state.wave * 15;
    hudMatched.textContent = `${state.matched} / ${matchTarget}`;
    const charcoalTarget = state.wave === 1 ? 0 : 4 + state.wave * 2;
    hudCharcoal.textContent = state.wave === 1 ? "0 / 0" : `${state.charcoal} / ${charcoalTarget}`;

    const stab = Math.max(0, Math.round(state.stability));
    hudStabilityPct.textContent = `${stab}%`;
    hudStabilityBar.style.width = `${stab}%`;

    const heat = Math.min(100, Math.max(0, Math.round(state.sensorHeat)));
    hudHeatPct.textContent = state.overheatedTimer > 0 ? "JAMMED" : `${heat}%`;
    hudHeatBar.style.width = `${heat}%`;

    const hb = state.heatBands;
    barDeepRed.style.width = `${Math.round(hb.deepRed)}%`;
    barOrange.style.width = `${Math.round(hb.orange)}%`;
    barYellow.style.width = `${Math.round(hb.yellow)}%`;
    barWhiteHot.style.width = `${Math.round(hb.whiteHot)}%`;

    tempDeepRed.textContent = `${Math.round(500 + (hb.deepRed / 100) * 250)}°C`;
    tempOrange.textContent = `${Math.round(750 + (hb.orange / 100) * 300)}°C`;
    tempYellow.textContent = `${Math.round(1050 + (hb.yellow / 100) * 250)}°C`;
    tempWhiteHot.textContent = `${Math.round(1300 + (hb.whiteHot / 100) * 350)}°C`;
  }

  function resetGame() {
    state.score = 0;
    state.combo = 1;
    state.maxCombo = 1;
    state.peakTemp = 0;
    state.wave = 1;
    state.elapsed = 0;
    state.actions = 0;
    state.matched = 0;
    state.charcoal = 0;
    state.stability = 100;
    state.sensorHeat = 0;
    state.heatBands = { deepRed: 15, orange: 15, yellow: 15, whiteHot: 15 };
    state.overheatedTimer = 0;
    state.spawnTimer = 0.2;
    state.shake = 0;
    state.embers = [];
    state.particles = [];
    state.floatingTexts = [];
    buildCubeGrid();
    updateHud();
  }

  const CUBE_TYPES = [
    { name: "triangle", cls: "cube-red", band: "deepRed", temp: 620, color: "#fff0f0", svg: '<polygon points="16,4 28,26 4,26" fill="currentColor"/>' },
    { name: "circle", cls: "cube-orange", band: "orange", temp: 900, color: "#fff4e6", svg: '<circle cx="16" cy="16" r="10" fill="currentColor"/>' },
    { name: "square", cls: "cube-yellow", band: "yellow", temp: 1150, color: "#3a2400", svg: '<rect x="6" y="6" width="20" height="20" rx="2" fill="currentColor"/>' },
    { name: "diamond", cls: "cube-white", band: "whiteHot", temp: 1420, color: "#3a2400", svg: '<polygon points="16,3 29,16 16,29 3,16" fill="currentColor"/>' },
  ];

  const GRID_SIZE = 6;
  let board = new Array(36).fill(0);
  let selectedIndex = null;
  let isSwapping = false;
  let chainDepth = 0;
  let validActions = 0;
  let gravityDir = 0; // 0: Down, 1: Left, 2: Up, 3: Right (90deg clockwise)

  const CHARCOAL_TYPE = {
    name: "charcoal",
    cls: "cube-charcoal",
    color: "#ff8c24",
    svg: '<path d="M10 6 L22 8 L26 18 L18 26 L8 23 L5 13 Z" fill="currentColor" opacity="0.85"/>',
  };

  const BOMB_TYPE = {
    name: "bomb",
    cls: "cube-bomb",
    color: "#ffe9a8",
    svg: '<circle cx="16" cy="18" r="8" fill="currentColor"/><path d="M16 10 L19 5 L23 6" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round"/>',
  };

  const LIGHTNING_TYPE = {
    name: "lightning",
    cls: "cube-lightning",
    color: "#2b1200",
    svg: '<polygon points="18,3 8,18 16,18 13,29 24,14 16,14" fill="currentColor"/>',
  };

  function renderCubeCell(btn, typeIdx) {
    if (typeIdx === 4) {
      btn.className = `forge-cube ${CHARCOAL_TYPE.cls}`;
      btn.setAttribute("aria-label", "charcoal obstacle");
      btn.innerHTML = `<svg viewBox="0 0 32 32" style="color:${CHARCOAL_TYPE.color}">${CHARCOAL_TYPE.svg}</svg>`;
      return;
    }
    if (typeIdx === 5) {
      btn.className = `forge-cube ${BOMB_TYPE.cls}`;
      btn.setAttribute("aria-label", "bomb power-up");
      btn.innerHTML = `<svg viewBox="0 0 32 32" style="color:${BOMB_TYPE.color}">${BOMB_TYPE.svg}</svg>`;
      return;
    }
    if (typeIdx === 6) {
      btn.className = `forge-cube ${LIGHTNING_TYPE.cls}`;
      btn.setAttribute("aria-label", "lightning colour-clear power-up");
      btn.innerHTML = `<svg viewBox="0 0 32 32" style="color:${LIGHTNING_TYPE.color}">${LIGHTNING_TYPE.svg}</svg>`;
      return;
    }
    const type = CUBE_TYPES[typeIdx];
    btn.className = `forge-cube ${type.cls}${selectedIndex === Number(btn.dataset.index) ? " selected" : ""}`;
    btn.setAttribute("aria-label", `${type.name} cube`);
    btn.innerHTML = `<svg viewBox="0 0 32 32" style="color:${type.color}">${type.svg}</svg>`;
  }

  function renderBoard() {
    const buttons = cubeGridEl.children;
    for (let i = 0; i < 36; i++) {
      if (buttons[i]) renderCubeCell(buttons[i], board[i]);
    }
  }

  function findMatches() {
    const matched = new Set();
    // Horizontal
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE - 2; c++) {
        const i = r * GRID_SIZE + c;
        const t = board[i];
        if (t !== null && t < 4 && board[i + 1] === t && board[i + 2] === t) {
          matched.add(i);
          matched.add(i + 1);
          matched.add(i + 2);
        }
      }
    }
    // Vertical
    for (let c = 0; c < GRID_SIZE; c++) {
      for (let r = 0; r < GRID_SIZE - 2; r++) {
        const i = r * GRID_SIZE + c;
        const t = board[i];
        if (t !== null && t < 4 && board[i + GRID_SIZE] === t && board[i + GRID_SIZE * 2] === t) {
          matched.add(i);
          matched.add(i + GRID_SIZE);
          matched.add(i + GRID_SIZE * 2);
        }
      }
    }
    return matched;
  }

  const CELEBRATION_WORDS = [
    "NICE!",
    "GREAT!",
    "SUPER!",
    "AMAZING!",
    "FANTASTIC!",
    "INCREDIBLE!",
    "UNBELIEVABLE!",
  ];

  function showCelebration(combo, matchCount, chain) {
    if (!celebrationBanner) return;
    const idx = Math.min(
      CELEBRATION_WORDS.length - 1,
      Math.max(0, combo - 2 + (matchCount >= 4 ? 1 : 0) + Math.max(0, chain - 1))
    );
    const prefix = chain > 1 ? `CHAIN x${chain} · ` : "";
    celebrationBanner.textContent = `${prefix}${CELEBRATION_WORDS[idx]}`;
    celebrationBanner.classList.remove("show", "mega");
    if (combo >= 4 || chain >= 2 || matchCount >= 4) {
      celebrationBanner.classList.add("mega");
    }
    void celebrationBanner.offsetWidth;
    celebrationBanner.classList.add("show");
  }

  function randomTileType() {
    // Level 1 (First Spark): no active charcoal obstacles
    if (state.wave === 1) {
      return Math.floor(Math.random() * CUBE_TYPES.length);
    }
    // Level 3+ (White-hot Inferno): faster charcoal challenges (18% chance); Level 2: 14%
    const charcoalRate = state.wave >= 3 ? 0.18 : 0.14;
    return Math.random() < charcoalRate ? 4 : Math.floor(Math.random() * CUBE_TYPES.length);
  }

  function applyGravityAndRefill() {
    const fallenIndices = new Set();
    if (gravityDir === 0) {
      // Down
      for (let c = 0; c < GRID_SIZE; c++) {
        let write = GRID_SIZE - 1;
        for (let r = GRID_SIZE - 1; r >= 0; r--) {
          const idx = r * GRID_SIZE + c;
          if (board[idx] !== null) {
            if (write !== r) fallenIndices.add(write * GRID_SIZE + c);
            board[write * GRID_SIZE + c] = board[idx];
            write--;
          }
        }
        while (write >= 0) {
          const t = write * GRID_SIZE + c;
          board[t] = randomTileType();
          fallenIndices.add(t);
          write--;
        }
      }
    } else if (gravityDir === 1) {
      // Left
      for (let r = 0; r < GRID_SIZE; r++) {
        let write = 0;
        for (let c = 0; c < GRID_SIZE; c++) {
          const idx = r * GRID_SIZE + c;
          if (board[idx] !== null) {
            if (write !== c) fallenIndices.add(r * GRID_SIZE + write);
            board[r * GRID_SIZE + write] = board[idx];
            write++;
          }
        }
        while (write < GRID_SIZE) {
          const t = r * GRID_SIZE + write;
          board[t] = randomTileType();
          fallenIndices.add(t);
          write++;
        }
      }
    } else if (gravityDir === 2) {
      // Up
      for (let c = 0; c < GRID_SIZE; c++) {
        let write = 0;
        for (let r = 0; r < GRID_SIZE; r++) {
          const idx = r * GRID_SIZE + c;
          if (board[idx] !== null) {
            if (write !== r) fallenIndices.add(write * GRID_SIZE + c);
            board[write * GRID_SIZE + c] = board[idx];
            write++;
          }
        }
        while (write < GRID_SIZE) {
          const t = write * GRID_SIZE + c;
          board[t] = randomTileType();
          fallenIndices.add(t);
          write++;
        }
      }
    } else {
      // Right
      for (let r = 0; r < GRID_SIZE; r++) {
        let write = GRID_SIZE - 1;
        for (let c = GRID_SIZE - 1; c >= 0; c--) {
          const idx = r * GRID_SIZE + c;
          if (board[idx] !== null) {
            if (write !== c) fallenIndices.add(r * GRID_SIZE + write);
            board[r * GRID_SIZE + write] = board[idx];
            write--;
          }
        }
        while (write >= 0) {
          const t = r * GRID_SIZE + write;
          board[t] = randomTileType();
          fallenIndices.add(t);
          write--;
        }
      }
    }
    return fallenIndices;
  }

  function resolveMatches() {
    const matches = findMatches();
    if (matches.size === 0) {
      isSwapping = false;
      chainDepth = 0;
      const matchTarget = state.wave * 15;
      if (state.matched >= matchTarget) {
        showVictory();
      }
      return;
    }

    chainDepth += 1;
    state.matched += matches.size;
    const baseScore = matches.size * 50 * state.combo;
    const sizeBonus = matches.size > 3 ? (matches.size - 3) * 75 * state.combo : 0;
    const chainBonus = chainDepth > 1 ? chainDepth * 100 * state.combo : 0;
    const infernoBonus = state.wave >= 3 ? Math.round((baseScore + sizeBonus) * 0.5) : 0;
    const totalGained = baseScore + sizeBonus + chainBonus + infernoBonus;

    state.score += totalGained;
    state.combo = Math.min(12, state.combo + 1);
    state.maxCombo = Math.max(state.maxCombo, state.combo);

    const buttons = cubeGridEl.children;
    let maxTemp = 620;
    const heatedBands = new Set();
    for (const idx of matches) {
      const type = CUBE_TYPES[board[idx]];
      if (type) {
        maxTemp = Math.max(maxTemp, type.temp);
        const primaryGain = 14 + (chainDepth - 1) * 4;
        state.heatBands[type.band] = Math.min(100, state.heatBands[type.band] + primaryGain);
        heatedBands.add(type.band);

        // Radiant kiln heat transfer across neighboring thermal bands
        if (type.band === "whiteHot") {
          state.heatBands.yellow = Math.min(100, state.heatBands.yellow + 6);
          state.heatBands.orange = Math.min(100, state.heatBands.orange + 3);
        } else if (type.band === "yellow") {
          state.heatBands.orange = Math.min(100, state.heatBands.orange + 5);
          state.heatBands.whiteHot = Math.min(100, state.heatBands.whiteHot + 3);
        } else if (type.band === "orange") {
          state.heatBands.deepRed = Math.min(100, state.heatBands.deepRed + 4);
          state.heatBands.yellow = Math.min(100, state.heatBands.yellow + 3);
        } else if (type.band === "deepRed") {
          state.heatBands.orange = Math.min(100, state.heatBands.orange + 4);
        }
      }
      if (buttons[idx]) {
        buttons[idx].classList.add("matched-glow");
      }
    }

    const bandCardMap = {
      deepRed: ".band-red",
      orange: ".band-orange",
      yellow: ".band-yellow",
      whiteHot: ".band-white",
    };
    for (const band of heatedBands) {
      const card = heatMetersEl.querySelector(bandCardMap[band]);
      if (card) {
        card.classList.add("heating");
        setTimeout(() => card.classList.remove("heating"), 320);
      }
    }
    // Collect adjacent charcoal obstacles when nearby cubes match
    const charcoalCleared = new Set();
    for (const idx of matches) {
      const r = Math.floor(idx / GRID_SIZE);
      const c = idx % GRID_SIZE;
      const neighbors = [
        r > 0 ? (r - 1) * GRID_SIZE + c : -1,
        r < GRID_SIZE - 1 ? (r + 1) * GRID_SIZE + c : -1,
        c > 0 ? r * GRID_SIZE + (c - 1) : -1,
        c < GRID_SIZE - 1 ? r * GRID_SIZE + (c + 1) : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && board[n] === 4) {
          charcoalCleared.add(n);
        }
      }
    }

    if (charcoalCleared.size > 0) {
      state.charcoal += charcoalCleared.size;
      state.score += charcoalCleared.size * 150 * state.combo;
      state.shake = 5;
      for (const cIdx of charcoalCleared) {
        matches.add(cIdx);
        if (buttons[cIdx]) buttons[cIdx].classList.add("matched-glow");
      }
      addFloatingText(state.width * 0.5, state.height * 0.42, `+${charcoalCleared.size} CHARCOAL!`, "#ff8c24");
      const target = 4 + state.wave * 2;
      if (state.charcoal >= target) {
        state.score += 500;
        addFloatingText(state.width * 0.5, state.height * 0.3, "CHARCOAL TARGET MET! +500", "#ffd470");
      }
    }

    state.peakTemp = Math.max(state.peakTemp, maxTemp);
    sfx.harvest(maxTemp);
    showCelebration(state.combo, matches.size, chainDepth);
    addFloatingText(state.width * 0.5, state.height * 0.36, `+${totalGained.toLocaleString()}`, "#ffd166");
    updateHud();

    // Wait for disappearing glow animation, then drop & generate new cubes
    const spawnPowerUpIdx = matches.size >= 4 ? [...matches][0] : -1;
    const spawnPowerUpType = matches.size >= 5 ? 6 : matches.size === 4 ? 5 : null;

    setTimeout(() => {
      for (const idx of matches) {
        board[idx] = null;
      }
      if (spawnPowerUpIdx >= 0 && spawnPowerUpType !== null) {
        board[spawnPowerUpIdx] = spawnPowerUpType;
        addFloatingText(
          state.width * 0.5,
          state.height * 0.25,
          spawnPowerUpType === 6 ? "LIGHTNING CUBE FORGED!" : "BOMB CUBE FORGED!",
          "#fff4c8"
        );
      }

      const fallenIndices = applyGravityAndRefill();

      renderBoard();
      for (const idx of fallenIndices) {
        if (buttons[idx]) {
          buttons[idx].classList.remove("falling");
          void buttons[idx].offsetWidth;
          buttons[idx].classList.add("falling");
        }
      }

      setTimeout(resolveMatches, 240);
    }, 220);
  }

  function areAdjacent(a, b) {
    const r1 = Math.floor(a / GRID_SIZE);
    const c1 = a % GRID_SIZE;
    const r2 = Math.floor(b / GRID_SIZE);
    const c2 = b % GRID_SIZE;
    return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
  }

  function triggerPowerUp(index) {
    const type = board[index];
    const buttons = cubeGridEl.children;
    isSwapping = true;
    state.actions += 1;

    const cleared = new Set([index]);
    if (type === 5) {
      // Bomb: 3x3 area blast
      const r0 = Math.floor(index / GRID_SIZE);
      const c0 = index % GRID_SIZE;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r0 + dr;
          const nc = c0 + dc;
          if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE) {
            cleared.add(nr * GRID_SIZE + nc);
          }
        }
      }
      state.score += 350 * state.combo;
      state.shake = 12;
      sfx.harvest(1500);
      addFloatingText(state.width * 0.5, state.height * 0.35, `BOMB BLAST! +${350 * state.combo}`, "#ff8c24");
    } else if (type === 6) {
      // Lightning: clear all cubes of the most common colour
      const counts = [0, 0, 0, 0];
      for (let i = 0; i < 36; i++) {
        if (board[i] >= 0 && board[i] < 4) counts[board[i]]++;
      }
      const targetColor = counts.indexOf(Math.max(...counts));
      for (let i = 0; i < 36; i++) {
        if (board[i] === targetColor) cleared.add(i);
      }
      state.score += 600 * state.combo;
      state.shake = 10;
      sfx.harvest(1650);
      addFloatingText(state.width * 0.5, state.height * 0.35, `LIGHTNING CLEAR! +${600 * state.combo}`, "#fff4c8");
    }

    state.matched += cleared.size;
    for (const idx of cleared) {
      if (buttons[idx]) buttons[idx].classList.add("matched-glow");
    }
    updateHud();

    setTimeout(() => {
      for (const idx of cleared) board[idx] = null;
      const fallenIndices = applyGravityAndRefill();
      renderBoard();
      for (const idx of fallenIndices) {
        if (buttons[idx]) {
          buttons[idx].classList.remove("falling");
          void buttons[idx].offsetWidth;
          buttons[idx].classList.add("falling");
        }
      }
      setTimeout(resolveMatches, 240);
    }, 220);
  }

  function handleCubeClick(index) {
    if (state.mode !== "playing" || isSwapping) return;
    if (board[index] === 5 || board[index] === 6) {
      sfx.init();
      triggerPowerUp(index);
      return;
    }
    if (board[index] === 4) {
      addFloatingText(state.width * 0.5, state.height * 0.45, "MATCH ADJACENT CUBES TO CRACK CHARCOAL!", "#ff8c24");
      return;
    }
    sfx.init();

    if (selectedIndex === null) {
      selectedIndex = index;
      renderBoard();
      return;
    }

    if (selectedIndex === index) {
      selectedIndex = null;
      renderBoard();
      return;
    }

    if (!areAdjacent(selectedIndex, index)) {
      selectedIndex = index;
      renderBoard();
      return;
    }

    // Perform adjacent swap
    const first = selectedIndex;
    const second = index;
    selectedIndex = null;
    isSwapping = true;
    state.actions += 1;

    [board[first], board[second]] = [board[second], board[first]];
    renderBoard();

    const matches = findMatches();
    if (matches.size > 0) {
      validActions += 1;
      if (validActions % 5 === 0) {
        gravityDir = (gravityDir + 1) % 4;
        cubeGridEl.classList.add("gravity-shift");
        cubeGridEl.style.transform = `rotate(${gravityDir * 90}deg)`;
        setTimeout(() => {
          cubeGridEl.style.transform = "";
          cubeGridEl.classList.remove("gravity-shift");
        }, 450);
        addFloatingText(state.width * 0.5, state.height * 0.28, "GRAVITY SHIFTED 90°!", "#ffd470");
      }
      setTimeout(resolveMatches, 140);
    } else {
      // Invalid swap: flash & automatically reverse
      const buttons = cubeGridEl.children;
      if (buttons[first]) buttons[first].classList.add("invalid-swap");
      if (buttons[second]) buttons[second].classList.add("invalid-swap");
      sfx.slagHit();
      setTimeout(() => {
        [board[first], board[second]] = [board[second], board[first]];
        renderBoard();
        isSwapping = false;
      }, 240);
    }
    updateHud();
  }

  function buildCubeGrid() {
    cubeGridEl.innerHTML = "";
    selectedIndex = null;
    isSwapping = false;
    validActions = 0;
    gravityDir = 0;
    cubeGridEl.style.transform = "";

    for (let i = 0; i < 36; i++) {
      let typeIdx;
      do {
        typeIdx = Math.floor(Math.random() * CUBE_TYPES.length);
        board[i] = typeIdx;
      } while (
        (i % GRID_SIZE >= 2 && board[i - 1] === typeIdx && board[i - 2] === typeIdx) ||
        (i >= GRID_SIZE * 2 && board[i - GRID_SIZE] === typeIdx && board[i - GRID_SIZE * 2] === typeIdx)
      );

      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.index = String(i);
      btn.addEventListener("click", () => handleCubeClick(i));
      cubeGridEl.appendChild(btn);
    }
    renderBoard();
  }

  function startGame(startLevel = 1) {
    sfx.init();
    resetGame();
    state.wave = startLevel;
    state.mode = "playing";
    screenStart.classList.add("hidden");
    screenInstructions.classList.add("hidden");
    screenLevels.classList.add("hidden");
    screenSettings.classList.add("hidden");
    screenVictory.classList.add("hidden");
    screenPause.classList.add("hidden");
    screenGameover.classList.add("hidden");
    hud.classList.remove("hidden");
    cubeGridWrap.classList.remove("hidden");
    heatMetersEl.classList.remove("hidden");
    updateHud();
  }

  function showVictory() {
    state.mode = "victory";
    const prevBest = progress.completed[state.wave] || 0;
    progress.completed[state.wave] = Math.max(prevBest, state.score);
    if (state.wave >= progress.unlockedLevel && state.wave < 3) {
      progress.unlockedLevel = state.wave + 1;
    }
    saveProgress();
    refreshLevelButtons();

    hud.classList.add("hidden");
    cubeGridWrap.classList.add("hidden");
    heatMetersEl.classList.add("hidden");
    screenVictory.classList.remove("hidden");
    victoryScore.textContent = state.score.toLocaleString();
    victoryCombo.textContent = `x${state.maxCombo}`;
    const levelName = LEVEL_NAMES[Math.min(LEVEL_NAMES.length - 1, state.wave - 1)];
    victoryText.textContent = `Level ${state.wave}: ${levelName} completed!`;
    if (state.wave < 3) {
      btnNextLevel.style.display = "inline-block";
      btnNextLevel.textContent = `NEXT LEVEL: LEVEL ${state.wave + 1}`;
    } else {
      btnNextLevel.style.display = "none";
    }
  }

  function pauseGame() {
    if (state.mode !== "playing") return;
    state.mode = "paused";
    screenPause.classList.remove("hidden");
  }

  function resumeGame() {
    if (state.mode !== "paused") return;
    state.mode = "playing";
    screenPause.classList.add("hidden");
  }

  function endGame(reason) {
    state.mode = "gameover";
    hud.classList.add("hidden");
    cubeGridWrap.classList.add("hidden");
    heatMetersEl.classList.add("hidden");
    screenPause.classList.add("hidden");
    screenGameover.classList.remove("hidden");

    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      localStorage.setItem(STORAGE_KEY, String(state.bestScore));
    }

    finalScore.textContent = state.score.toLocaleString();
    finalBest.textContent = state.bestScore.toLocaleString();
    finalPeakTemp.textContent = `${state.peakTemp.toLocaleString()}°C`;
    finalCombo.textContent = `x${state.maxCombo}`;
    gameoverReason.textContent = reason;
    const defaultProgress = { unlockedLevel: 1, completed: {} };
  let progress = defaultProgress;
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
    if (saved && typeof saved.unlockedLevel === "number") {
      progress = { unlockedLevel: saved.unlockedLevel, completed: saved.completed || {} };
    }
  } catch (_) {}

  function saveProgress() {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  }

  function refreshLevelButtons() {
    const levelNames = ["LEVEL 1 — FIRST SPARK", "LEVEL 2 — BURNING FURNACE", "LEVEL 3 — WHITE-HOT INFERNO"];
    document.querySelectorAll(".level-select-btn").forEach((btn) => {
      const lvl = Number(btn.dataset.level || 1);
      const isUnlocked = lvl <= progress.unlockedLevel;
      const compScore = progress.completed[lvl];
      btn.disabled = !isUnlocked;
      btn.style.opacity = isUnlocked ? "1" : "0.45";
      btn.style.cursor = isUnlocked ? "pointer" : "not-allowed";
      if (!isUnlocked) {
        btn.textContent = `🔒 ${levelNames[lvl - 1]}`;
      } else if (compScore !== undefined) {
        btn.textContent = `✓ ${levelNames[lvl - 1]} · COMPLETED (${compScore.toLocaleString()} pts)`;
      } else {
        btn.textContent = levelNames[lvl - 1];
      }
    });
  }

  startBestScore.textContent = state.bestScore.toLocaleString();
  refreshLevelButtons();
  }

  function ventSensor() {
    if (state.mode !== "playing") return;
    if (state.sensorHeat <= 2 && state.overheatedTimer <= 0) return;
    state.actions += 1;
    state.sensorHeat = Math.max(0, state.sensorHeat - 48);
    state.overheatedTimer = 0;
    sfx.vent();
    spawnBurst(state.pointer.x, state.pointer.y, "#74c0fc", 12);
    addFloatingText(state.pointer.x, state.pointer.y - 24, "VENTED", "#74c0fc");
    updateHud();
  }

  function harvestAt(x, y) {
    if (state.mode !== "playing") return;
    if (state.overheatedTimer > 0) {
      addFloatingText(x, y - 20, "SENSOR JAMMED!", "#ff4757");
      return;
    }

    state.actions += 1;

    // Find closest ember within generous pyrometer reticle radius
    let targetIdx = -1;
    let bestDist = Infinity;
    for (let i = state.embers.length - 1; i >= 0; i--) {
      const e = state.embers[i];
      const dx = e.x - x;
      const dy = e.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist <= e.radius + 22 && dist < bestDist) {
        bestDist = dist;
        targetIdx = i;
      }
    }

    if (targetIdx === -1) {
      // Missed shot slightly heats sensor and resets combo
      state.sensorHeat = Math.min(100, state.sensorHeat + 6);
      state.combo = 1;
      updateHud();
      return;
    }

    const ember = state.embers[targetIdx];
    state.embers.splice(targetIdx, 1);

    if (ember.type === "slag") {
      state.charcoal += 1;
      state.combo = 1;
      state.stability = Math.max(0, state.stability - 14);
      state.sensorHeat = Math.min(100, state.sensorHeat + 24);
      state.shake = 10;
      sfx.slagHit();
      spawnBurst(ember.x, ember.y, "#8a8191", 14);
      addFloatingText(ember.x, ember.y, "SLAG! -14%", "#ff6b6b");
    } else {
      const gained = ember.points * state.combo;
      state.score += gained;
      state.matched += 1;
      state.combo = Math.min(12, state.combo + 1);
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      state.peakTemp = Math.max(state.peakTemp, ember.temp);
      state.stability = Math.min(100, state.stability + (ember.type === "plasma" ? 4 : 1.5));
      state.sensorHeat = Math.min(100, state.sensorHeat + (ember.type === "plasma" ? 16 : 9));
      sfx.harvest(ember.temp);
      if (ember.temp < 750) {
        state.heatBands.deepRed = Math.min(100, state.heatBands.deepRed + 24);
      } else if (ember.temp < 1050) {
        state.heatBands.orange = Math.min(100, state.heatBands.orange + 26);
      } else if (ember.temp < 1300) {
        state.heatBands.yellow = Math.min(100, state.heatBands.yellow + 28);
      } else {
        state.heatBands.whiteHot = Math.min(100, state.heatBands.whiteHot + 32);
      }
      spawnBurst(ember.x, ember.y, ember.coreColor, 16);
      addFloatingText(ember.x, ember.y, `+${gained} (${ember.temp}°C)`, ember.coreColor);
    }

    if (state.sensorHeat >= 100) {
      state.overheatedTimer = 2.2;
      state.shake = 8;
      sfx.overheat();
      addFloatingText(state.pointer.x, state.pointer.y - 30, "OVERHEAT! PRESS SPACE", "#ff4757");
    }

    if (state.stability <= 0) {
      endGame("Furnace stability collapsed from thermal shock.");
      return;
    }

    updateHud();
  }

  // Input listeners
  canvas.addEventListener("pointermove", (e) => {
    state.pointer.x = e.clientX;
    state.pointer.y = e.clientY;
    state.pointer.active = true;
  });

  canvas.addEventListener("pointerdown", (e) => {
    sfx.init();
    state.pointer.x = e.clientX;
    state.pointer.y = e.clientY;
    state.pointer.active = true;

    if (e.button === 2) {
      ventSensor();
      return;
    }
    harvestAt(e.clientX, e.clientY);
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      ventSensor();
    } else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      if (state.mode === "playing") pauseGame();
      else if (state.mode === "paused") resumeGame();
    } else if (e.key === "m" || e.key === "M") {
      toggleMute();
    }
  });

  function toggleMute() {
    sfx.muted = !sfx.muted;
    btnMute.textContent = sfx.muted ? "🔇" : "🔊";
  }

  btnStart.addEventListener("click", () => startGame(1));
  btnResume.addEventListener("click", resumeGame);
  btnRestartPause.addEventListener("click", () => startGame(state.wave));
  btnRestart.addEventListener("click", () => startGame(1));
  btnPause.addEventListener("click", () => {
    if (state.mode === "playing") pauseGame();
    else if (state.mode === "paused") resumeGame();
  });
  btnMute.addEventListener("click", toggleMute);
  btnVent.addEventListener("click", ventSensor);

  btnOpenInstructions.addEventListener("click", () => {
    screenStart.classList.add("hidden");
    screenInstructions.classList.remove("hidden");
  });
  btnCloseInstructions.addEventListener("click", () => {
    screenInstructions.classList.add("hidden");
    screenStart.classList.remove("hidden");
  });

  btnOpenLevels.addEventListener("click", () => {
    refreshLevelButtons();
    screenStart.classList.add("hidden");
    screenLevels.classList.remove("hidden");
  });
  btnPauseHome.addEventListener("click", () => {
    state.mode = "start";
    screenPause.classList.add("hidden");
    hud.classList.add("hidden");
    cubeGridWrap.classList.add("hidden");
    heatMetersEl.classList.add("hidden");
    screenStart.classList.remove("hidden");
  });
  btnCloseLevels.addEventListener("click", () => {
    screenLevels.classList.add("hidden");
    screenStart.classList.remove("hidden");
  });
  document.querySelectorAll(".level-select-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lvl = Number(btn.dataset.level || 1);
      startGame(lvl);
    });
  });

  btnOpenSettings.addEventListener("click", () => {
    screenStart.classList.add("hidden");
    screenSettings.classList.remove("hidden");
  });
  btnCloseSettings.addEventListener("click", () => {
    screenSettings.classList.add("hidden");
    screenStart.classList.remove("hidden");
  });
  btnToggleMusic.addEventListener("click", () => {
    sfx.musicEnabled = !sfx.musicEnabled;
    btnToggleMusic.textContent = `BACKGROUND MUSIC: ${sfx.musicEnabled ? "ON" : "OFF"}`;
  });
  btnToggleSfx.addEventListener("click", () => {
    toggleMute();
    btnToggleSfx.textContent = `SOUND EFFECTS: ${sfx.muted ? "OFF" : "ON"}`;
  });

  btnNextLevel.addEventListener("click", () => {
    startGame(state.wave + 1);
  });
  btnVictoryHome.addEventListener("click", () => {
    screenVictory.classList.add("hidden");
    screenStart.classList.remove("hidden");
  });

  // Main update loop
  function update(dt) {
    // Always animate background sparks
    for (const s of state.bgSparks) {
      s.y -= s.vy * dt;
      if (s.y < -10) {
        s.y = state.height + 10;
        s.x = Math.random() * state.width;
      }
    }

    if (state.mode !== "playing") return;

    state.elapsed += dt;

    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 28);
    }

    // Passive sensor cooling
    if (state.overheatedTimer > 0) {
      state.overheatedTimer = Math.max(0, state.overheatedTimer - dt);
      if (state.overheatedTimer === 0) {
        state.sensorHeat = 45;
      }
    } else {
      state.sensorHeat = Math.max(0, state.sensorHeat - dt * 11);
    }

    // Gentle cooling of the 4 thermal band meters (faster in Level 2+, intense in Level 3+: White-hot Inferno)
    const coolBoost = state.wave >= 3 ? 3.0 : state.wave >= 2 ? 1.5 : 0;
    state.heatBands.deepRed = Math.max(10, state.heatBands.deepRed - dt * (6 + coolBoost));
    state.heatBands.orange = Math.max(10, state.heatBands.orange - dt * (6.5 + coolBoost));
    state.heatBands.yellow = Math.max(10, state.heatBands.yellow - dt * (7 + coolBoost));
    state.heatBands.whiteHot = Math.max(10, state.heatBands.whiteHot - dt * (7.5 + coolBoost));

    // Spawn embers
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnEmber();
      const baseInterval = Math.max(0.32, 1.05 - state.wave * 0.065);
      state.spawnTimer = baseInterval * (0.7 + Math.random() * 0.6);
    }

    // Update embers & find hovered ember
    let hovered = null;
    let hoveredDist = Infinity;

    for (let i = state.embers.length - 1; i >= 0; i--) {
      const e = state.embers[i];
      e.swayPhase += dt * 2.2;
      e.pulse += dt * 5;
      e.x += (e.vx + Math.sin(e.swayPhase) * e.swayAmp) * dt;
      e.y += e.vy * dt;

      // Keep inside horizontal bounds
      if (e.x < e.radius + 10) e.x = e.radius + 10;
      if (e.x > state.width - e.radius - 10) e.x = state.width - e.radius - 10;

      const dist = Math.hypot(e.x - state.pointer.x, e.y - state.pointer.y);
      if (dist <= e.radius + 26 && dist < hoveredDist) {
        hoveredDist = dist;
        hovered = e;
      }

      // Escaped top of furnace
      if (e.y < -e.radius - 20) {
        state.embers.splice(i, 1);
        if (e.type === "plasma") {
          state.stability = Math.max(0, state.stability - 15);
          state.combo = 1;
          addFloatingText(e.x, 48, "PLASMA ESCAPED! -15%", "#ff4757");
        } else if (e.type === "hot") {
          state.stability = Math.max(0, state.stability - 6);
        }
        if (state.stability <= 0) {
          endGame("Too many high-energy embers escaped the chamber.");
          return;
        }
      }
    }

    state.pointer.hoveredEmber = hovered;

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }

    // Update floating texts
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 36 * dt;
      if (ft.life <= 0) {
        state.floatingTexts.splice(i, 1);
      }
    }

    updateHud();
  }

  // Render loop
  function render() {
    ctx.save();
    if (state.shake > 0) {
      const sx = (Math.random() - 0.5) * state.shake;
      const sy = (Math.random() - 0.5) * state.shake;
      ctx.translate(sx, sy);
    }

    // Furnace chamber background gradient
    const bgGrad = ctx.createRadialGradient(
      state.width * 0.5,
      state.height * 1.05,
      40,
      state.width * 0.5,
      state.height * 0.7,
      Math.max(state.width, state.height) * 0.9
    );
    bgGrad.addColorStop(0, "#3d1608");
    bgGrad.addColorStop(0.45, "#190b0b");
    bgGrad.addColorStop(1, "#070508");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, state.width, state.height);

    // Ambient sparks
    for (const s of state.bgSparks) {
      ctx.fillStyle = `rgba(255, 160, 70, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Embers
    for (const e of state.embers) {
      const glowR = e.radius * (1.8 + Math.sin(e.pulse) * 0.15);
      if (e.type !== "slag") {
        const g = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, glowR);
        g.addColorStop(0, e.coreColor);
        g.addColorStop(0.45, e.color);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(e.x, e.y, glowR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = e.coreColor;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius * 0.68, 0, Math.PI * 2);
      ctx.fill();

      if (e.type === "slag") {
        ctx.strokeStyle = "#8a8191";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Particles
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating texts
    ctx.font = "700 13px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    for (const ft of state.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // Optical Pyrometer Reticle
    if (state.mode === "playing") {
      const px = state.pointer.x;
      const py = state.pointer.y;
      const hovered = state.pointer.hoveredEmber;
      const reticleColor =
        state.overheatedTimer > 0
          ? "#ff4757"
          : hovered
          ? hovered.type === "slag"
            ? "#ff6b6b"
            : "#ffd166"
          : "#74c0fc";

      ctx.strokeStyle = reticleColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 24, 0, Math.PI * 2);
      ctx.stroke();

      // Crosshair ticks
      ctx.beginPath();
      ctx.moveTo(px - 32, py);
      ctx.lineTo(px - 18, py);
      ctx.moveTo(px + 18, py);
      ctx.lineTo(px + 32, py);
      ctx.moveTo(px, py - 32);
      ctx.lineTo(px, py - 18);
      ctx.moveTo(px, py + 18);
      ctx.lineTo(px, py + 32);
      ctx.stroke();

      // Live temperature readout next to reticle
      if (hovered) {
        ctx.fillStyle = "rgba(12, 9, 14, 0.85)";
        ctx.strokeStyle = reticleColor;
        ctx.lineWidth = 1;
        const label = `${hovered.temp}°C`;
        ctx.fillRect(px + 28, py - 24, 68, 22);
        ctx.strokeRect(px + 28, py - 24, 68, 22);
        ctx.fillStyle = reticleColor;
        ctx.font = "700 12px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(label, px + 62, py - 9);
      }
    }

    ctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
