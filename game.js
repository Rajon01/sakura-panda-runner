/**
 * Sakura Drift — 3D Panda Runner
 * Modular 3D Track-Chunk Conveyor Architecture (13-chunk queue, z = +40 to -440)
 * 6 Connected Japanese Biomes with 3-Chunk Physical Transitions,
 * Moving 3D Cars with Height-Aware Roof Vaults, Double-Jump 360 Trick,
 * Dynamic Canvas Panda Expressions, and Web Audio API Synthesis.
 */
(() => {
  "use strict";

  // =========================================================================
  // 1. CONFIGURATION & BIOME DEFINITIONS
  // =========================================================================
  const CONFIG = {
    LANES: [-3.2, 0, 3.2],
    ROAD_WIDTH: 10.6,
    CHUNK_LENGTH: 40,
    CHUNK_COUNT: 13,          // z = +40 down to z = -440
    START_Z: 40,
    LANE_LERP_SPEED: 14.5,
    GRAVITY: 29.0,
    HOP_VELOCITY: 12.2,       // Single jump peak ~2.56 (clears low obstacles cleanly)
    DOUBLE_HOP_MIN_VEL: 13.6, // Double jump peak ~4.3+ (clears moving car roofs!)
    DOUBLE_HOP_BOOST: 6.2,
    HOP_BUFFER_TIME: 0.14,
    BASE_SPEED: 26.0,
    MAX_SPEED: 62.0,
    SPEED_RAMP: 0.22,
    MAIN_BIOME_CHUNKS: 9,
    TRANSITION_CHUNKS: 3,
    TRICK_BONUS: 50,
    VAULT_BONUS: 30,
    STORAGE_BEST: "sakura_drift_best_score_v1",
    STORAGE_MUTE: "sakura_drift_muted_v1"
  };

  const GAME_STATE = {
    START: "start",
    PLAYING: "playing",
    PAUSED: "paused",
    GAMEOVER: "gameover"
  };

  const BIOMES = [
    {
      id: 0,
      name: "Sakura Tunnel",
      banner: "Entering Sakura Tunnel",
      sub: "BIOME 1 • 桜トンネル",
      skyTop: 0x281c42,
      skyMid: 0xc2625e,
      skyBot: 0xf4af72,
      fogColor: 0xd17c6d,
      fogDensity: 0.0052,
      hemiSky: 0xffe0ba,
      hemiGround: 0x472e4f,
      sunColor: 0xffcf94,
      sunIntensity: 1.15,
      starAlpha: 0.1,
      fujiScale: 0.85,
      speedBias: 0
    },
    {
      id: 1,
      name: "Japanese Village",
      banner: "Entering Japanese Village",
      sub: "BIOME 2 • 桜の里",
      skyTop: 0x3b76ad,
      skyMid: 0xf0ab99,
      skyBot: 0xffe4ad,
      fogColor: 0xe8b59e,
      fogDensity: 0.0036,
      hemiSky: 0xfff3de,
      hemiGround: 0x625245,
      sunColor: 0xffe5b0,
      sunIntensity: 1.32,
      starAlpha: 0.0,
      fujiScale: 1.0,
      speedBias: 2.0
    },
    {
      id: 2,
      name: "Japanese City",
      banner: "Entering Japanese City",
      sub: "BIOME 3 • 宵の街",
      skyTop: 0x0e1029,
      skyMid: 0x2b1e54,
      skyBot: 0x733066,
      fogColor: 0x241a42,
      fogDensity: 0.0044,
      hemiSky: 0x8a7be0,
      hemiGround: 0x1b1736,
      sunColor: 0xff8bc2,
      sunIntensity: 1.0,
      starAlpha: 0.65,
      fujiScale: 0.75,
      speedBias: 4.5
    },
    {
      id: 3,
      name: "Bamboo Shrine",
      banner: "Entering Bamboo Forest & Shrine",
      sub: "BIOME 4 • 竹林神社",
      skyTop: 0x285745,
      skyMid: 0x87ba77,
      skyBot: 0xf5e7aa,
      fogColor: 0x9ac27e,
      fogDensity: 0.0046,
      hemiSky: 0xf5ffd4,
      hemiGround: 0x2a452d,
      sunColor: 0xffefad,
      sunIntensity: 1.35,
      starAlpha: 0.0,
      fujiScale: 0.85,
      speedBias: 6.5
    },
    {
      id: 4,
      name: "Harbor & Red Bridge",
      banner: "Entering Coastal Harbor & Red Bridge",
      sub: "BIOME 5 • 赤橋港",
      skyTop: 0x254b78,
      skyMid: 0xe38872,
      skyBot: 0xffce8a,
      fogColor: 0xd49482,
      fogDensity: 0.0034,
      hemiSky: 0xffe3c4,
      hemiGround: 0x293f59,
      sunColor: 0xffcc85,
      sunIntensity: 1.25,
      starAlpha: 0.08,
      fujiScale: 1.0,
      speedBias: 8.5
    },
    {
      id: 5,
      name: "Mount Fuji Night",
      banner: "Entering Mount Fuji Lantern Night",
      sub: "BIOME 6 • 富士灯籠夜",
      skyTop: 0x090c24,
      skyMid: 0x281c4a,
      skyBot: 0x994b54,
      fogColor: 0x24193d,
      fogDensity: 0.0034,
      hemiSky: 0xffbe8c,
      hemiGround: 0x1c1530,
      sunColor: 0xffd194,
      sunIntensity: 1.08,
      starAlpha: 0.95,
      fujiScale: 1.65,
      speedBias: 10.5
    }
  ];

  // =========================================================================
  // 2. WEB AUDIO API SYNTHESIZER
  // =========================================================================
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = localStorage.getItem(CONFIG.STORAGE_MUTE) === "1";
      this.scale = [587.33, 659.25, 783.99, 880.0, 987.77, 1174.66, 1318.51];
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      localStorage.setItem(CONFIG.STORAGE_MUTE, this.muted ? "1" : "0");
      return this.muted;
    }

    playLaneSwitch() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.065);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }

    playHop() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    }

    playDoubleJump() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [783.99, 987.77, 1174.66, 1567.98].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + i * 0.05;
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.12, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    }

    playVault() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [659.25, 987.77].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + i * 0.06;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }

    playCarHorn() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [0, 0.11].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + offset;
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(440, t);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 1100;
        gain.gain.setValueAtTime(0.045, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.09);
      });
    }

    playCollect(combo = 0, isBonus = false) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freq = this.scale[combo % this.scale.length] * (isBonus ? 1.5 : 1.0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(isBonus ? 0.16 : 0.11, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isBonus ? 0.32 : 0.2));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
    }

    playCrash() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.32);
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);

      const bufferSize = Math.floor(ctx.sampleRate * 0.18);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 620;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.2, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
    }

    playBiomeEnter() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [587.33, 880.0, 1174.66].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.08;
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.1, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.48);
      });
    }
  }

  // =========================================================================
  // 3. PROCEDURAL CANVAS TEXTURES & SHARED ASSET REGISTRY
  // =========================================================================
  const TextureFactory = {
    makeTex(canvas, rx = 1, ry = 1) {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.encoding = THREE.sRGBEncoding;
      return tex;
    },

    createShadowTexture() {
      const c = document.createElement("canvas");
      c.width = 128; c.height = 128;
      const ctx = c.getContext("2d");
      const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
      grad.addColorStop(0, "rgba(18, 10, 24, 0.72)");
      grad.addColorStop(0.55, "rgba(18, 10, 24, 0.36)");
      grad.addColorStop(1, "rgba(18, 10, 24, 0.0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    },

    createTunnelFloorTexture() {
      const c = document.createElement("canvas");
      c.width = 512; c.height = 512;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#5c5361";
      ctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 64) {
        for (let x = 0; x < 512; x += 64) {
          const lum = ((x * 5 + y * 9) % 14) - 7;
          ctx.fillStyle = `rgb(${95 + lum}, ${86 + lum}, ${102 + lum})`;
          ctx.fillRect(x + 2, y + 2, 60, 60);
        }
      }
      // Subtle 3-lane track markers
      ctx.fillStyle = "rgba(255, 200, 160, 0.35)";
      ctx.fillRect(170, 0, 6, 512);
      ctx.fillRect(336, 0, 6, 512);
      ctx.fillStyle = "rgba(214, 72, 56, 0.75)";
      ctx.fillRect(0, 0, 18, 512);
      ctx.fillRect(494, 0, 18, 512);
      return this.makeTex(c, 1, 2);
    },

    createTunnelWallTexture() {
      const c = document.createElement("canvas");
      c.width = 512; c.height = 512;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#9c6240";
      ctx.fillRect(0, 0, 512, 512);
      for (let x = 0; x < 512; x += 64) {
        ctx.fillStyle = (x / 64) % 2 === 0 ? "#a66945" : "#8f5737";
        ctx.fillRect(x, 0, 61, 512);
        ctx.fillStyle = "#452315";
        ctx.fillRect(x + 61, 0, 3, 512);
      }
      return this.makeTex(c, 3, 1);
    },

    createVillageRoadTexture() {
      const c = document.createElement("canvas");
      c.width = 512; c.height = 512;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#bfa07a";
      ctx.fillRect(0, 0, 512, 512);
      // Warm stepping stone paths in each of the 3 lanes
      ctx.fillStyle = "#9e948c";
      [85, 256, 427].forEach((cx) => {
        for (let y = 32; y < 512; y += 84) {
          ctx.beginPath();
          ctx.ellipse(cx + (y % 168 === 32 ? -6 : 6), y, 42, 22, 0.05, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.fillStyle = "#6e9954";
      ctx.fillRect(0, 0, 26, 512);
      ctx.fillRect(486, 0, 26, 512);
      return this.makeTex(c, 1, 2);
    },

    createCityAsphaltTexture() {
      const c = document.createElement("canvas");
      c.width = 512; c.height = 512;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#2d3040";
      ctx.fillRect(0, 0, 512, 512);
      // Lane dashes
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
      for (let y = 16; y < 512; y += 84) {
        ctx.fillRect(168, y, 8, 44);
        ctx.fillRect(336, y, 8, 44);
      }
      // Side curbs & crosswalk bar at chunk front
      ctx.fillStyle = "#535870";
      ctx.fillRect(0, 0, 24, 512);
      ctx.fillRect(488, 0, 24, 512);
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      for (let x = 44; x < 460; x += 48) {
        ctx.fillRect(x, 12, 26, 36);
      }
      return this.makeTex(c, 1, 2);
    },

    createBuildingWindowTexture(accentHex) {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 512;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#1c1f36";
      ctx.fillRect(0, 0, 256, 512);
      for (let y = 24; y < 480; y += 44) {
        for (let x = 22; x < 230; x += 44) {
          const lit = ((x * 7 + y * 11) % 5) !== 0;
          ctx.fillStyle = lit ? (y % 88 === 24 ? "#ffe09c" : accentHex) : "#2a2f4f";
          ctx.fillRect(x, y, 28, 28);
        }
      }
      return this.makeTex(c, 1, 1);
    },

    createBambooRoadTexture() {
      const c = document.createElement("canvas");
      c.width = 512; c.height = 512;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#6c785d";
      ctx.fillRect(0, 0, 512, 512);
      // Flagstone pavers
      [85, 256, 427].forEach((cx) => {
        for (let y = 16; y < 512; y += 64) {
          ctx.fillStyle = "#8d9485";
          ctx.fillRect(cx - 52, y, 104, 50);
        }
      });
      ctx.fillStyle = "#568246";
      ctx.fillRect(0, 0, 28, 512);
      ctx.fillRect(484, 0, 28, 512);
      return this.makeTex(c, 1, 2);
    },

    createBridgeDeckTexture() {
      const c = document.createElement("canvas");
      c.width = 512; c.height = 512;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#875132";
      ctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 32) {
        ctx.fillStyle = (y / 32) % 2 === 0 ? "#945938" : "#784528";
        ctx.fillRect(0, y, 512, 29);
      }
      ctx.fillStyle = "rgba(245, 210, 150, 0.35)";
      ctx.fillRect(170, 0, 6, 512);
      ctx.fillRect(336, 0, 6, 512);
      ctx.fillStyle = "#c93b2e";
      ctx.fillRect(0, 0, 22, 512);
      ctx.fillRect(490, 0, 22, 512);
      return this.makeTex(c, 1, 2);
    },

    createNightMountainRoadTexture() {
      const c = document.createElement("canvas");
      c.width = 512; c.height = 512;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#3f3952";
      ctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 64) {
        for (let x = 0; x < 512; x += 64) {
          const lum = ((x * 5 + y * 9) % 12) - 6;
          ctx.fillStyle = `rgb(${68 + lum}, ${60 + lum}, ${90 + lum})`;
          ctx.fillRect(x + 2, y + 2, 60, 60);
        }
      }
      ctx.fillStyle = "rgba(255, 204, 120, 0.55)";
      ctx.fillRect(170, 0, 5, 512);
      ctx.fillRect(336, 0, 5, 512);
      ctx.fillRect(14, 0, 8, 512);
      ctx.fillRect(490, 0, 8, 512);
      return this.makeTex(c, 1, 2);
    },

    createPandaFaceTextures() {
      const makeFace = (mode) => {
        const canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, 512, 512);

        ctx.fillStyle = mode === "happyTrick" ? "rgba(255, 126, 174, 0.8)" : "rgba(255, 158, 193, 0.65)";
        ctx.beginPath();
        ctx.ellipse(118, 304, 44, 24, 0, 0, Math.PI * 2);
        ctx.ellipse(394, 304, 44, 24, 0, 0, Math.PI * 2);
        ctx.fill();

        if (mode === "normal") {
          [166, 346].forEach((ex) => {
            ctx.fillStyle = "#191216";
            ctx.beginPath();
            ctx.ellipse(ex, 232, 34, 40, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(ex - 10, 216, 12, 0, Math.PI * 2);
            ctx.arc(ex + 11, 244, 5.5, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.strokeStyle = "#3b2e2a";
          ctx.lineWidth = 9;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(237, 326, 19, 0.15 * Math.PI, 0.9 * Math.PI);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(275, 326, 19, 0.1 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        } else if (mode === "happyTrick") {
          ctx.strokeStyle = "#261a1e";
          ctx.lineWidth = 14;
          ctx.lineCap = "round";
          [166, 346].forEach((ex) => {
            ctx.beginPath();
            ctx.arc(ex, 248, 34, 1.15 * Math.PI, 1.85 * Math.PI);
            ctx.stroke();
          });
          ctx.fillStyle = "#ffd966";
          ctx.beginPath();
          ctx.arc(92, 224, 8, 0, Math.PI * 2);
          ctx.arc(420, 224, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#7a2c38";
          ctx.beginPath();
          ctx.arc(256, 324, 34, 0, Math.PI);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#ff8fa8";
          ctx.beginPath();
          ctx.ellipse(256, 346, 19, 10, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = "#261a1e";
          ctx.lineWidth = 10;
          ctx.lineCap = "round";
          [166, 346].forEach((ex) => {
            ctx.beginPath();
            for (let a = 0; a < Math.PI * 4.2; a += 0.25) {
              const rad = 2.6 * a;
              const px = ex + Math.cos(a) * rad;
              const py = 232 + Math.sin(a) * rad;
              if (a === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          });
          ctx.beginPath();
          ctx.moveTo(222, 340);
          ctx.quadraticCurveTo(239, 322, 256, 340);
          ctx.quadraticCurveTo(273, 358, 290, 340);
          ctx.stroke();
        }

        ctx.fillStyle = "#3b2e2a";
        ctx.beginPath();
        ctx.ellipse(256, 290, 22, 14, 0, 0, Math.PI * 2);
        ctx.fill();

        const tex = new THREE.CanvasTexture(canvas);
        tex.encoding = THREE.sRGBEncoding;
        tex.needsUpdate = true;
        return tex;
      };

      return {
        normal: makeFace("normal"),
        happyTrick: makeFace("happyTrick"),
        dizzy: makeFace("dizzy")
      };
    }
  };

  class SharedAssets {
    constructor() {
      const L = CONFIG.CHUNK_LENGTH;
      const W = CONFIG.ROAD_WIDTH;

      this.roadGeo = new THREE.BoxGeometry(W, 0.5, L);
      this.sideGrassGeo = new THREE.PlaneGeometry(46, L);
      this.sidewalkGeo = new THREE.BoxGeometry(3.8, 0.36, L);
      this.shadowGeo = new THREE.PlaneGeometry(1.9, 1.9);

      this.mats = {
        shadow: new THREE.MeshBasicMaterial({
          map: TextureFactory.createShadowTexture(),
          transparent: true,
          opacity: 0.45,
          depthWrite: false
        }),
        tunnelFloor: new THREE.MeshStandardMaterial({ map: TextureFactory.createTunnelFloorTexture(), roughness: 0.8 }),
        tunnelWall: new THREE.MeshStandardMaterial({ map: TextureFactory.createTunnelWallTexture(), roughness: 0.72, side: THREE.DoubleSide }),
        villageRoad: new THREE.MeshStandardMaterial({ map: TextureFactory.createVillageRoadTexture(), roughness: 0.88 }),
        cityRoad: new THREE.MeshStandardMaterial({ map: TextureFactory.createCityAsphaltTexture(), roughness: 0.55 }),
        bambooRoad: new THREE.MeshStandardMaterial({ map: TextureFactory.createBambooRoadTexture(), roughness: 0.84 }),
        bridgeRoad: new THREE.MeshStandardMaterial({ map: TextureFactory.createBridgeDeckTexture(), roughness: 0.7 }),
        nightRoad: new THREE.MeshStandardMaterial({ map: TextureFactory.createNightMountainRoadTexture(), roughness: 0.8 }),

        grass: new THREE.MeshStandardMaterial({ color: 0x6c9c53, roughness: 0.9 }),
        mossGround: new THREE.MeshStandardMaterial({ color: 0x456b3c, roughness: 0.92 }),
        oceanWater: new THREE.MeshStandardMaterial({ color: 0x1e5c8a, roughness: 0.18, metalness: 0.55 }),
        mountainSide: new THREE.MeshStandardMaterial({ color: 0x3b334f, roughness: 0.9 }),
        sidewalk: new THREE.MeshStandardMaterial({ color: 0x767a8a, roughness: 0.85 }),

        woodDark: new THREE.MeshStandardMaterial({ color: 0x542c1a, roughness: 0.78 }),
        woodWarm: new THREE.MeshStandardMaterial({ color: 0xa66e44, roughness: 0.7 }),
        lacquerRed: new THREE.MeshStandardMaterial({ color: 0xd13a2e, roughness: 0.35, metalness: 0.15 }),
        gold: new THREE.MeshStandardMaterial({ color: 0xf4c45c, roughness: 0.28, metalness: 0.55 }),
        stone: new THREE.MeshStandardMaterial({ color: 0x6c6878, roughness: 0.88 }),
        houseWall: new THREE.MeshStandardMaterial({ color: 0xead8c3, roughness: 0.8 }),
        houseRoof: new THREE.MeshStandardMaterial({ color: 0x3e3545, roughness: 0.72 }),
        shojiWarm: new THREE.MeshBasicMaterial({ color: 0xffd185 }),
        sakuraLeaves: new THREE.MeshStandardMaterial({ color: 0xffa6ca, emissive: 0x6b223f, emissiveIntensity: 0.18, roughness: 0.6 }),
        bamboo: new THREE.MeshStandardMaterial({ color: 0x5ca849, roughness: 0.55 }),
        bambooLight: new THREE.MeshStandardMaterial({ color: 0x8cc767, roughness: 0.55 }),
        steel: new THREE.MeshStandardMaterial({ color: 0x3f4354, roughness: 0.45, metalness: 0.6 }),
        neonCyan: new THREE.MeshBasicMaterial({ color: 0x43ebff }),
        neonPink: new THREE.MeshBasicMaterial({ color: 0xff5eb5 }),
        neonGold: new THREE.MeshBasicMaterial({ color: 0xffd25c }),
        lanternGlow: new THREE.MeshBasicMaterial({ color: 0xffc766 }),
        lanternRed: new THREE.MeshStandardMaterial({ color: 0xff593d, emissive: 0xff5429, emissiveIntensity: 0.65, roughness: 0.45 }),
        binGreen: new THREE.MeshStandardMaterial({ color: 0x3d7a5e, roughness: 0.5 }),
        coneOrange: new THREE.MeshStandardMaterial({ color: 0xff7033, roughness: 0.45 }),
        whitePaper: new THREE.MeshBasicMaterial({ color: 0xfff8ed }),
        rope: new THREE.MeshStandardMaterial({ color: 0xc9ab76, roughness: 0.85 }),

        bldgA: new THREE.MeshStandardMaterial({ map: TextureFactory.createBuildingWindowTexture("#6ee7ff"), roughness: 0.55 }),
        bldgB: new THREE.MeshStandardMaterial({ map: TextureFactory.createBuildingWindowTexture("#ff85c8"), roughness: 0.55 }),

        petalCoin: new THREE.MeshStandardMaterial({ color: 0xff9ec8, emissive: 0xff5e9c, emissiveIntensity: 0.55, roughness: 0.25, side: THREE.DoubleSide }),
        goldCoin: new THREE.MeshStandardMaterial({ color: 0xffd55c, emissive: 0xd98a1c, emissiveIntensity: 0.5, roughness: 0.22, metalness: 0.65 }),

        carColors: [
          new THREE.MeshStandardMaterial({ color: 0xe64b3c, roughness: 0.3, metalness: 0.25 }),
          new THREE.MeshStandardMaterial({ color: 0x3ba8c9, roughness: 0.3, metalness: 0.25 }),
          new THREE.MeshStandardMaterial({ color: 0xf0b840, roughness: 0.3, metalness: 0.25 }),
          new THREE.MeshStandardMaterial({ color: 0xebebe8, roughness: 0.3, metalness: 0.2 })
        ],
        carGlass: new THREE.MeshStandardMaterial({ color: 0x1d2536, roughness: 0.15, metalness: 0.6 }),
        tireDark: new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.85 }),
        hubcap: new THREE.MeshStandardMaterial({ color: 0xd0d4de, roughness: 0.3, metalness: 0.7 })
      };

      // Prebuilt reusable geometries
      this.geos = {
        coinDisc: new THREE.CylinderGeometry(0.42, 0.42, 0.1, 12),
        petalBlade: new THREE.CircleGeometry(0.24, 6),
        archWall: new THREE.CylinderGeometry(7.2, 7.2, L, 20, 1, true, Math.PI * 0.48, Math.PI * 1.04),
        archRib: new THREE.TorusGeometry(7.0, 0.22, 7, 20, Math.PI * 1.02),
        wheel: new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12)
      };
      this.geos.coinDisc.rotateX(Math.PI / 2);
      this.geos.archWall.rotateX(Math.PI / 2);
      this.geos.wheel.rotateZ(Math.PI / 2);
    }
  }

  // =========================================================================
  // 4. DISTANT SKY & HORIZON BACKDROP (MOUNT FUJI, SUN/MOON, STARS)
  // =========================================================================
  class BackdropScenery {
    constructor(scene) {
      this.group = new THREE.Group();
      scene.add(this.group);

      this.skyUniforms = {
        uTopColor: { value: new THREE.Color(BIOMES[0].skyTop) },
        uMidColor: { value: new THREE.Color(BIOMES[0].skyMid) },
        uBotColor: { value: new THREE.Color(BIOMES[0].skyBot) }
      };

      const skyMat = new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: `
          varying vec3 vLocalPos;
          void main() {
            vLocalPos = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uTopColor;
          uniform vec3 uMidColor;
          uniform vec3 uBotColor;
          varying vec3 vLocalPos;
          void main() {
            float h = clamp(vLocalPos.y, -0.25, 1.0);
            vec3 col = mix(uBotColor, uMidColor, smoothstep(-0.1, 0.15, h));
            col = mix(col, uTopColor, smoothstep(0.15, 0.58, h));
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
      this.group.add(new THREE.Mesh(new THREE.SphereGeometry(520, 32, 18), skyMat));

      // Night Starfield
      const starCount = 260;
      const starPositions = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.45;
        const rad = 460;
        starPositions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
        starPositions[i * 3 + 1] = rad * Math.cos(phi);
        starPositions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
      this.starsMat = new THREE.PointsMaterial({ color: 0xfff3d6, size: 2.3, transparent: true, opacity: 0.1, fog: false });
      this.group.add(new THREE.Points(starGeo, this.starsMat));

      // Glowing Sun / Moon
      this.sunMat = new THREE.MeshBasicMaterial({ color: 0xffe49e, fog: false });
      const sun = new THREE.Mesh(new THREE.CircleGeometry(30, 32), this.sunMat);
      sun.position.set(-55, 62, -420);
      this.group.add(sun);

      this.haloMat = new THREE.MeshBasicMaterial({ color: 0xff9e68, transparent: true, opacity: 0.25, fog: false });
      const halo = new THREE.Mesh(new THREE.CircleGeometry(54, 32), this.haloMat);
      halo.position.set(-55, 62, -422);
      this.group.add(halo);

      // Stylized Mount Fuji & Flanking Mountains
      this.fujiGroup = new THREE.Group();
      this.fujiGroup.position.set(16, -6, -395);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(132, 92, 18), new THREE.MeshBasicMaterial({ color: 0x3b2c4f, fog: false }));
      cone.scale.set(1.3, 1.0, 0.7);
      cone.position.y = 46;
      const snow = new THREE.Mesh(new THREE.ConeGeometry(44, 31, 18), new THREE.MeshBasicMaterial({ color: 0xfff0e6, fog: false }));
      snow.scale.set(1.31, 1.0, 0.71);
      snow.position.y = 77;
      this.fujiGroup.add(cone, snow);
      this.group.add(this.fujiGroup);

      [
        { x: -165, r: 100, h: 58, col: 0x4c3759 },
        { x: 175, r: 110, h: 62, col: 0x453154 }
      ].forEach((m) => {
        const ridge = new THREE.Mesh(new THREE.ConeGeometry(m.r, m.h, 7), new THREE.MeshBasicMaterial({ color: m.col, fog: false }));
        ridge.position.set(m.x, m.h * 0.45 - 6, -370);
        ridge.scale.set(1.4, 1.0, 0.5);
        this.group.add(ridge);
      });
    }

    update(biomeIdx, lerpAlpha) {
      const b = BIOMES[biomeIdx];
      this.skyUniforms.uTopColor.value.lerp(new THREE.Color(b.skyTop), lerpAlpha);
      this.skyUniforms.uMidColor.value.lerp(new THREE.Color(b.skyMid), lerpAlpha);
      this.skyUniforms.uBotColor.value.lerp(new THREE.Color(b.skyBot), lerpAlpha);

      const sunTarget = new THREE.Color(biomeIdx === 2 ? 0xffc6ea : biomeIdx === 5 ? 0xfff2cf : 0xffe49e);
      this.sunMat.color.lerp(sunTarget, lerpAlpha);
      const haloTarget = new THREE.Color(biomeIdx === 2 ? 0xa364ff : biomeIdx === 5 ? 0xffaa52 : 0xff9e68);
      this.haloMat.color.lerp(haloTarget, lerpAlpha);
      this.starsMat.opacity = THREE.MathUtils.lerp(this.starsMat.opacity, b.starAlpha, lerpAlpha);

      const s = THREE.MathUtils.lerp(this.fujiGroup.scale.x, b.fujiScale, lerpAlpha);
      this.fujiGroup.scale.setScalar(s);
    }
  }

  // =========================================================================
  // 5. MODULAR 3D TRACK-CHUNK FACTORY & BIOME QUEUE
  // =========================================================================
  class TrackChunkBuilder {
    constructor(assets) {
      this.assets = assets;
    }

    addContactShadow(parent, x, z, sx = 1.1, sz = 1.1) {
      const s = new THREE.Mesh(this.assets.geos.shadowGeo || this.assets.shadowGeo, this.assets.mats.shadow);
      s.rotation.x = -Math.PI / 2;
      s.position.set(x, 0.03, z);
      s.scale.set(sx, sz, 1);
      parent.add(s);
    }

    createChunk(spec, speed) {
      const { biomeId, nextBiomeId, isTransition, transitionStep, isTunnelExit, isTunnelEntrance, allowObstacles } = spec;
      const group = new THREE.Group();
      const obstacles = [];
      const cars = [];
      const coins = [];

      // Choose road material (for transitions, step smoothly from old surface to new surface)
      const visualBiome = isTransition && transitionStep >= 1 ? nextBiomeId : biomeId;
      const roadMats = [
        this.assets.mats.tunnelFloor,
        this.assets.mats.villageRoad,
        this.assets.mats.cityRoad,
        this.assets.mats.bambooRoad,
        this.assets.mats.bridgeRoad,
        this.assets.mats.nightRoad
      ];

      const road = new THREE.Mesh(this.assets.roadGeo, roadMats[visualBiome]);
      road.position.y = -0.25;
      group.add(road);

      // Build roadside 3D scenery for this chunk
      if (isTransition) {
        this.buildTransitionScenery(group, biomeId, nextBiomeId, transitionStep, isTunnelEntrance);
      } else {
        this.buildBiomeScenery(group, biomeId, isTunnelExit);
      }

      // Populate fair 3-lane obstacles, moving cars (Biome 3), and sakura coins
      if (allowObstacles) {
        this.populateChunkGameplay(group, visualBiome, isTransition, speed, obstacles, cars, coins);
      }

      return {
        group,
        biomeId,
        nextBiomeId,
        isTransition,
        transitionStep,
        obstacles,
        cars,
        coins
      };
    }

    buildTransitionScenery(group, fromId, toId, step, isTunnelEntrance) {
      const M = this.assets.mats;
      const L = CONFIG.CHUNK_LENGTH;
      const W = CONFIG.ROAD_WIDTH;

      // Ground skirt matching destination biome approach
      const groundMat = toId === 4 ? M.oceanWater : toId === 2 ? M.sidewalk : toId === 3 ? M.mossGround : toId === 5 ? M.mountainSide : M.grass;
      [-1, 1].forEach((side) => {
        const plane = new THREE.Mesh(this.assets.sideGrassGeo, groundMat);
        plane.rotation.x = -Math.PI / 2;
        plane.position.set(side * (W * 0.5 + 23), toId === 4 ? -1.4 : -0.04, 0);
        group.add(plane);
      });

      // Transition markers: fences/posts widening or narrowing cleanly into the next biome
      for (let z = -14; z <= 14; z += 14) {
        [-1, 1].forEach((side) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.3, 0.32), step === 2 && toId === 2 ? M.steel : M.woodWarm);
          post.position.set(side * 5.6, 0.65, z);
          group.add(post);
        });
      }

      // On the last connector chunk returning from Biome 6 -> Biome 1, build the physical Tunnel Entrance Arch!
      if (isTunnelEntrance) {
        const arch = this.buildPortalArch(M.stone, M.lacquerRed);
        arch.position.z = -16;
        group.add(arch);
      }
    }

    buildPortalArch(stoneMat, trimMat) {
      const arch = new THREE.Group();
      const postL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 6.8, 2.2), stoneMat);
      postL.position.set(-5.8, 3.4, 0);
      const postR = postL.clone();
      postR.position.x = 5.8;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(13.6, 1.6, 2.4), stoneMat);
      lintel.position.set(0, 6.6, 0);
      const crest = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.45, 2.6), trimMat);
      crest.position.set(0, 7.5, 0);
      arch.add(postL, postR, lintel, crest);
      return arch;
    }

    buildBiomeScenery(group, biomeId, isTunnelExit) {
      const M = this.assets.mats;
      const W = CONFIG.ROAD_WIDTH;

      if (biomeId === 0) {
        // BIOME 1: SAKURA TUNNEL — 3D arched tunnel walls, timber ribs, wall lamps, side ledges
        const tunnelShell = new THREE.Mesh(this.assets.geos.archWall, M.tunnelWall);
        tunnelShell.position.y = 0.0;
        group.add(tunnelShell);

        [-1, 1].forEach((side) => {
          const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, CONFIG.CHUNK_LENGTH), M.stone);
          ledge.position.set(side * 6.3, 0.12, 0);
          group.add(ledge);
        });

        for (let z = -15; z <= 15; z += 10) {
          const rib = new THREE.Mesh(this.assets.geos.archRib, M.woodDark);
          rib.rotation.z = -Math.PI * 0.01;
          rib.position.set(0, 0.0, z);
          group.add(rib);

          [-1, 1].forEach((side) => {
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), M.lanternGlow);
            lamp.position.set(side * 6.2, 3.6, z);
            group.add(lamp);
          });
        }

        if (isTunnelExit) {
          const exitArch = this.buildPortalArch(M.stone, M.gold);
          exitArch.position.z = -18;
          group.add(exitArch);
        }
      } else if (biomeId === 1) {
        // BIOME 2: JAPANESE VILLAGE — grass verges, 3D Minka houses, fences, sakura trees
        [-1, 1].forEach((side) => {
          const grass = new THREE.Mesh(this.assets.sideGrassGeo, M.grass);
          grass.rotation.x = -Math.PI / 2;
          grass.position.set(side * (W * 0.5 + 23), -0.02, 0);
          group.add(grass);

          // Wooden fence rail
          const fence = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, CONFIG.CHUNK_LENGTH), M.woodWarm);
          fence.position.set(side * 5.6, 0.4, 0);
          group.add(fence);

          // 3D Minka Wooden House
          const house = new THREE.Group();
          house.position.set(side * 9.8, 0, -6 * side);
          const body = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.8, 6.2), M.houseWall);
          body.position.y = 1.9;
          const timber = new THREE.Mesh(new THREE.BoxGeometry(5.15, 0.35, 6.35), M.woodDark);
          timber.position.y = 3.7;
          const shoji = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.8), M.shojiWarm);
          shoji.position.set(-side * 2.52, 1.8, 0);
          shoji.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.5, 4), M.houseRoof);
          roof.rotation.y = Math.PI * 0.25;
          roof.position.y = 5.05;
          house.add(body, timber, shoji, roof);
          group.add(house);

          // Blooming Sakura Tree
          const tree = new THREE.Group();
          tree.position.set(side * 8.2, 0, 10 * side);
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 3.4, 7), M.woodDark);
          trunk.position.y = 1.7;
          const crownA = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), M.sakuraLeaves);
          crownA.position.y = 3.9;
          const crownB = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 8), M.sakuraLeaves);
          crownB.position.set(-side * 0.9, 3.3, 0.4);
          tree.add(trunk, crownA, crownB);
          group.add(tree);
        });
      } else if (biomeId === 2) {
        // BIOME 3: JAPANESE CITY — sidewalks, multi-story buildings, abstract neon signs, streetlights
        [-1, 1].forEach((side) => {
          const sw = new THREE.Mesh(this.assets.sidewalkGeo, M.sidewalk);
          sw.position.set(side * (W * 0.5 + 1.9), 0.14, 0);
          group.add(sw);

          // Two multi-story buildings per side per chunk
          [-10, 10].forEach((bz, idx) => {
            const h = 14 + ((idx + (side > 0 ? 1 : 0)) % 3) * 5;
            const bldg = new THREE.Group();
            bldg.position.set(side * 10.4, 0, bz);
            const tower = new THREE.Mesh(
              new THREE.BoxGeometry(6.4, h, 14.5),
              (idx + (side > 0 ? 1 : 0)) % 2 === 0 ? M.bldgA : M.bldgB
            );
            tower.position.y = h * 0.5;
            bldg.add(tower);

            // Vertical abstract neon signboard (no text)
            const neonCol = (idx + (side > 0 ? 1 : 0)) % 2 === 0 ? M.neonCyan : M.neonPink;
            const sign = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5.2, 1.4), neonCol);
            sign.position.set(-side * 3.4, 6.2, 0);
            const ringSign = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.1, 6, 14), M.neonGold);
            ringSign.rotation.y = Math.PI / 2;
            ringSign.position.set(-side * 3.45, 9.8, 3.2);
            bldg.add(sign, ringSign);
            group.add(bldg);
          });

          // Streetlights
          [-12, 8].forEach((lz) => {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 5.8, 6), M.steel);
            pole.position.set(side * 5.8, 2.9, lz);
            const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.12), M.steel);
            arm.position.set(side * 5.2, 5.7, lz);
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), M.neonGold);
            bulb.position.set(side * 4.6, 5.55, lz);
            group.add(pole, arm, bulb);
          });
        });
      } else if (biomeId === 3) {
        // BIOME 4: BAMBOO FOREST & VERMILION SHRINE
        [-1, 1].forEach((side) => {
          const ground = new THREE.Mesh(this.assets.sideGrassGeo, M.mossGround);
          ground.rotation.x = -Math.PI / 2;
          ground.position.set(side * (W * 0.5 + 23), -0.02, 0);
          group.add(ground);

          // Dense clusters of tall segmented green bamboo stalks
          for (let z = -16; z <= 16; z += 6.4) {
            for (let k = 0; k < 2; k++) {
              const stalk = new THREE.Mesh(
                new THREE.CylinderGeometry(0.16, 0.22, 12.5 + k * 2, 7),
                k % 2 === 0 ? M.bamboo : M.bambooLight
              );
              stalk.position.set(side * (6.2 + k * 1.4 + ((z * 3) % 2)), 6.2, z + k * 1.2);
              stalk.rotation.z = side * 0.04;
              group.add(stalk);
            }
          }

          // Stone Toro Lantern
          const toro = new THREE.Group();
          toro.position.set(side * 5.9, 0, 0);
          const ped = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.5, 0.85), M.stone);
          ped.position.y = 0.75;
          const fire = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.55, 0.6), M.lanternGlow);
          fire.position.y = 1.75;
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.65, 4), M.stone);
          cap.rotation.y = Math.PI * 0.25;
          cap.position.y = 2.35;
          toro.add(ped, fire, cap);
          group.add(toro);
        });

        // Giant Vermilion Torii Gate arching over road
        const torii = new THREE.Group();
        torii.position.z = -8;
        const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 7.6, 8), M.lacquerRed);
        pL.position.set(-5.6, 3.8, 0);
        const pR = pL.clone();
        pR.position.x = 5.6;
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.55, 0.65), M.lacquerRed);
        topBeam.position.set(0, 7.5, 0);
        const subBeam = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.35, 0.45), M.lacquerRed);
        subBeam.position.set(0, 6.2, 0);
        torii.add(pL, pR, topBeam, subBeam);
        group.add(torii);
      } else if (biomeId === 4) {
        // BIOME 5: COASTAL HARBOR & RED BRIDGE
        [-1, 1].forEach((side) => {
          const ocean = new THREE.Mesh(this.assets.sideGrassGeo, M.oceanWater);
          ocean.rotation.x = -Math.PI / 2;
          ocean.position.set(side * (W * 0.5 + 23), -1.8, 0);
          group.add(ocean);

          // Wooden bridge railing & harbor posts
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, CONFIG.CHUNK_LENGTH), M.lacquerRed);
          rail.position.set(side * 5.4, 1.15, 0);
          group.add(rail);
          for (let z = -15; z <= 15; z += 10) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.25, 0.3), M.lacquerRed);
            post.position.set(side * 5.4, 0.62, z);
            group.add(post);
          }

          // Distant harbor boat / pier silhouette
          const boat = new THREE.Group();
          boat.position.set(side * 15.0, -1.5, side * 6);
          const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 5.4), M.woodWarm);
          const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.0, 2.2), M.houseWall);
          cabin.position.y = 0.85;
          boat.add(hull, cabin);
          group.add(boat);
        });

        // Tall Arched Red Bridge Truss Overhead
        const truss = new THREE.Group();
        const arch = new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.28, 6, 16, Math.PI * 0.88), M.lacquerRed);
        arch.rotation.z = Math.PI * 0.06;
        arch.position.y = 1.2;
        const cross = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.28, 0.34), M.lacquerRed);
        cross.position.y = 7.4;
        truss.add(arch, cross);
        group.add(truss);
      } else {
        // BIOME 6: MOUNT FUJI LANTERN NIGHT
        [-1, 1].forEach((side) => {
          const ground = new THREE.Mesh(this.assets.sideGrassGeo, M.mountainSide);
          ground.rotation.x = -Math.PI / 2;
          ground.position.set(side * (W * 0.5 + 23), -0.02, 0);
          group.add(ground);

          for (let z = -14; z <= 14; z += 14) {
            // Glowing lantern post along mountain road
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.1, 0.45), M.stone);
            post.position.set(side * 5.7, 1.05, z);
            const orb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), M.lanternGlow);
            orb.position.set(side * 5.7, 2.4, z);
            group.add(post, orb);

            // Floating festival sky-lantern
            const skyLan = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, 0.82, 8), M.lanternGlow);
            skyLan.position.set(side * (7.5 + (z === 0 ? 1.8 : 0)), 4.6 + (z > 0 ? 1.2 : 0), z);
            group.add(skyLan);
          }
        });
      }
    }

    buildObstacle(type, laneX, localZ) {
      const M = this.assets.mats;
      const g = new THREE.Group();
      g.position.set(laneX, 0, localZ);
      let halfW = 0.95;
      let halfD = 0.65;
      let height = 1.1;

      switch (type) {
        // Biome 1: Sakura Tunnel
        case "tunnel_stone_rail": {
          const block = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 0.85), M.stone);
          block.position.y = 0.47;
          const trim = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.9), M.gold);
          trim.position.y = 0.82;
          g.add(block, trim);
          height = 0.98;
          break;
        }
        case "tunnel_wood_barricade": {
          const pL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.15, 0.28), M.woodDark);
          pL.position.set(-0.95, 0.57, 0);
          const pR = pL.clone(); pR.position.x = 0.95;
          const bar = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.34, 0.26), M.lacquerRed);
          bar.position.y = 0.92;
          g.add(pL, pR, bar);
          height = 1.15;
          break;
        }
        case "tunnel_lantern_beam": {
          const pL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.7, 0.24), M.woodDark);
          pL.position.set(-0.95, 1.35, 0);
          const pR = pL.clone(); pR.position.x = 0.95;
          const top = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.25, 0.28), M.lacquerRed);
          top.position.y = 2.6;
          const lan = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), M.lanternRed);
          lan.scale.set(0.95, 1.3, 0.95);
          lan.position.y = 1.65;
          g.add(pL, pR, top, lan);
          height = 2.7;
          break;
        }

        // Biome 2: Japanese Village
        case "village_boulder": {
          const r1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 0), M.stone);
          r1.scale.set(1.05, 1.15, 0.9);
          r1.position.y = 0.95;
          const moss = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), M.bamboo);
          moss.scale.set(1.1, 0.4, 0.9);
          moss.position.y = 1.75;
          g.add(r1, moss);
          height = 2.05;
          halfD = 0.85;
          break;
        }
        case "village_bamboo_hurdle": {
          const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.1, 6), M.bamboo);
          pL.position.set(-0.95, 0.55, 0);
          const pR = pL.clone(); pR.position.x = 0.95;
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.35, 6), M.bambooLight);
          rail.rotation.z = Math.PI / 2;
          rail.position.y = 0.88;
          g.add(pL, pR, rail);
          height = 1.08;
          break;
        }
        case "village_handcart": {
          const bed = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.25, 1.6), M.woodWarm);
          bed.position.y = 0.65;
          const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.95, 10), M.woodDark);
          b1.position.set(-0.4, 1.22, 0);
          const b2 = b1.clone(); b2.position.x = 0.4;
          const wGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.16, 12);
          wGeo.rotateZ(Math.PI / 2);
          const wL = new THREE.Mesh(wGeo, M.woodDark); wL.position.set(-1.0, 0.48, 0);
          const wR = wL.clone(); wR.position.x = 1.0;
          g.add(bed, b1, b2, wL, wR);
          height = 1.75;
          halfD = 0.95;
          break;
        }

        // Biome 3: Japanese City
        case "city_dustbin": {
          [-0.48, 0.48].forEach((bx) => {
            const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 1.05, 10), M.binGreen);
            bin.position.set(bx, 0.52, 0);
            const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 10), M.steel);
            lid.position.set(bx, 1.08, 0);
            g.add(bin, lid);
          });
          height = 1.15;
          break;
        }
        case "city_rubble": {
          const r1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), M.stone);
          r1.position.set(-0.35, 0.58, 0);
          const r2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), M.sidewalk);
          r2.position.set(0.48, 0.44, 0.15);
          g.add(r1, r2);
          height = 1.1;
          break;
        }

        // Biome 4: Bamboo Forest & Shrine
        case "shrine_bamboo_log": {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 2.4, 10), M.bamboo);
          log.rotation.z = Math.PI / 2;
          log.position.y = 0.38;
          g.add(log);
          height = 0.85;
          break;
        }
        case "shrine_stone_pillar": {
          const p = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.55, 1.1), M.stone);
          p.position.y = 1.27;
          const shide = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.6), M.whitePaper);
          shide.position.set(0, 1.85, 0.58);
          g.add(p, shide);
          height = 2.55;
          halfD = 0.75;
          break;
        }
        case "shrine_red_hurdle": {
          const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.15, 8), M.lacquerRed);
          pL.position.set(-0.95, 0.57, 0);
          const pR = pL.clone(); pR.position.x = 0.95;
          const bar = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.28, 0.24), M.lacquerRed);
          bar.position.y = 0.95;
          g.add(pL, pR, bar);
          height = 1.15;
          break;
        }

        // Biome 5: Harbor & Red Bridge
        case "harbor_crates": {
          const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.4), M.woodWarm);
          c1.position.y = 0.6;
          const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.0, 1.05), M.woodDark);
          c2.position.set(0.1, 1.7, 0);
          c2.rotation.y = 0.2;
          g.add(c1, c2);
          height = 2.25;
          halfD = 0.85;
          break;
        }
        case "harbor_rope_barrier": {
          const bL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.95, 10), M.steel);
          bL.position.set(-0.9, 0.47, 0);
          const bR = bL.clone(); bR.position.x = 0.9;
          const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.9, 8), M.rope);
          rope.rotation.z = Math.PI / 2;
          rope.position.y = 0.72;
          g.add(bL, bR, rope);
          height = 1.0;
          break;
        }
        case "harbor_cones": {
          [-0.55, 0.55].forEach((cx) => {
            const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), M.steel);
            base.position.set(cx, 0.06, 0);
            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.95, 10), M.coneOrange);
            cone.position.set(cx, 0.55, 0);
            g.add(base, cone);
          });
          height = 1.05;
          break;
        }

        // Biome 6: Mount Fuji Lantern Night
        case "fuji_taiko_drum": {
          const standL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.35, 0.9), M.woodDark);
          standL.position.set(-0.75, 0.67, 0);
          const standR = standL.clone(); standR.position.x = 0.75;
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.1, 16), M.lacquerRed);
          drum.rotation.x = Math.PI / 2;
          drum.position.y = 1.35;
          const head = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.14, 16), M.whitePaper);
          head.rotation.x = Math.PI / 2;
          head.position.y = 1.35;
          g.add(standL, standR, drum, head);
          height = 2.15;
          halfD = 0.8;
          break;
        }
        case "fuji_lantern_pedestal": {
          const ped = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.3, 1.15), M.stone);
          ped.position.y = 0.65;
          const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.9, 0.95), M.lanternGlow);
          box.position.y = 1.75;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(1.0, 0.55, 4), M.stone);
          roof.rotation.y = Math.PI * 0.25;
          roof.position.y = 2.45;
          g.add(ped, box, roof);
          height = 2.65;
          halfD = 0.75;
          break;
        }
        case "fuji_rock":
        default: {
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), M.stone);
          rock.scale.set(1.15, 0.85, 0.9);
          rock.position.y = 0.72;
          g.add(rock);
          height = 1.25;
          break;
        }
      }

      this.addContactShadow(g, 0, 0, 1.15, 0.85);
      return { mesh: g, laneX, localZ, halfW, halfD, height };
    }

    buildMovingCar(laneIndex, worldZ, speed) {
      const M = this.assets.mats;
      const laneX = CONFIG.LANES[laneIndex];
      const bodyMat = M.carColors[Math.floor(Math.random() * M.carColors.length)];

      const g = new THREE.Group();
      g.position.set(laneX, 0, worldZ);

      // Lower body
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.95, 4.1), bodyMat);
      body.position.y = 0.78;
      // Cabin / windshield
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 2.35), M.carGlass);
      cabin.position.set(0, 1.56, -0.15);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 2.4), bodyMat);
      roof.position.set(0, 1.94, -0.15);
      // Glowing headlights facing +Z (toward player)
      const headL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.1), M.lanternGlow);
      headL.position.set(-0.62, 0.72, 2.06);
      const headR = headL.clone(); headR.position.x = 0.62;
      g.add(body, cabin, roof, headL, headR);

      // 4 spinning wheels
      const wheels = [];
      [
        [-1.04, 0.36, 1.28],
        [1.04, 0.36, 1.28],
        [-1.04, 0.36, -1.28],
        [1.04, 0.36, -1.28]
      ].forEach(([wx, wy, wz]) => {
        const wGroup = new THREE.Group();
        wGroup.position.set(wx, wy, wz);
        const tire = new THREE.Mesh(this.assets.geos.wheel, M.tireDark);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 8), M.hubcap);
        cap.rotation.z = Math.PI / 2;
        wGroup.add(tire, cap);
        g.add(wGroup);
        wheels.push(wGroup);
      });

      this.addContactShadow(g, 0, 0, 1.45, 2.35);

      return {
        mesh: g,
        wheels,
        laneIndex,
        x: laneX,
        z: worldZ,
        driveSpeed: 6.5 + Math.min(6.0, (speed - CONFIG.BASE_SPEED) * 0.22),
        vaulted: false,
        honked: false
      };
    }

    buildCoin(laneX, y, localZ, isBonus) {
      const M = this.assets.mats;
      const g = new THREE.Group();
      g.position.set(laneX, y, localZ);
      if (isBonus) {
        g.add(new THREE.Mesh(this.assets.geos.coinDisc, M.goldCoin));
      } else {
        for (let i = 0; i < 5; i++) {
          const p = new THREE.Mesh(this.assets.geos.petalBlade, M.petalCoin);
          const a = (i / 5) * Math.PI * 2;
          p.position.set(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0);
          p.rotation.z = a;
          g.add(p);
        }
      }
      return { mesh: g, laneX, y, localZ, isBonus, collected: false };
    }

    populateChunkGameplay(group, biomeId, isTransition, speed, obstacles, cars, coins) {
      const obstacleTable = [
        ["tunnel_stone_rail", "tunnel_wood_barricade", "tunnel_lantern_beam"],
        ["village_boulder", "village_bamboo_hurdle", "village_handcart"],
        ["city_dustbin", "city_rubble"],
        ["shrine_bamboo_log", "shrine_stone_pillar", "shrine_red_hurdle"],
        ["harbor_crates", "harbor_rope_barrier", "harbor_cones"],
        ["fuji_taiko_drum", "fuji_lantern_pedestal", "fuji_rock"]
      ];

      // 2 obstacle rows per chunk (z = -10 and z = +10)
      const rowZList = isTransition ? [0] : [-10, 10];
      rowZList.forEach((rz, rowIdx) => {
        const safeLane = Math.floor(Math.random() * 3);

        // In Biome 3 (Japanese City), spawn a MOVING 3D Car in one blocked lane ~60% of the time!
        let carLane = -1;
        if (biomeId === 2 && !isTransition && rowIdx === 0 && Math.random() < 0.72) {
          const choices = [0, 1, 2].filter((l) => l !== safeLane);
          carLane = choices[Math.floor(Math.random() * choices.length)];
          cars.push({ laneIndex: carLane, localZ: rz });
        }

        const otherLanes = [0, 1, 2].filter((l) => l !== safeLane && l !== carLane);
        const count = !isTransition && Math.random() < 0.55 ? otherLanes.length : Math.min(1, otherLanes.length);

        for (let i = 0; i < count; i++) {
          const lane = otherLanes[i];
          const pool = obstacleTable[biomeId];
          const type = pool[Math.floor(Math.random() * pool.length)];
          const obs = this.buildObstacle(type, CONFIG.LANES[lane], rz);
          group.add(obs.mesh);
          obstacles.push(obs);
        }

        // Spawn collectible sakura petals / gold coin along the safe lane
        const coinLaneX = CONFIG.LANES[safeLane];
        for (let k = -1; k <= 1; k++) {
          const isBonus = k === 1 && Math.random() < 0.25;
          const coin = this.buildCoin(coinLaneX, 0.85, rz + k * 3.4, isBonus);
          group.add(coin.mesh);
          coins.push(coin);
        }
      });
    }
  }

  // =========================================================================
  // 6. CHIBI PANDA CHARACTER (`pandaRoot`) + DYNAMIC EXPRESSIONS & TRICK
  // =========================================================================
  class PlayerCharacter {
    constructor(scene, assets) {
      this.assets = assets;
      this.pandaRoot = new THREE.Group();
      this.spinRig = new THREE.Group();
      this.pandaRoot.add(this.spinRig);
      scene.add(this.pandaRoot);

      // Contact shadow directly beneath panda
      this.shadow = new THREE.Mesh(assets.shadowGeo, assets.mats.shadow.clone());
      this.shadow.rotation.x = -Math.PI / 2;
      this.shadow.position.set(0, 0.04, 0);
      scene.add(this.shadow);

      this.faceTextures = TextureFactory.createPandaFaceTextures();
      this.currentExpression = "normal";
      this.buildModel();
      this.reset();
    }

    buildModel() {
      const creamFurMat = new THREE.MeshStandardMaterial({ color: 0xfaf0e1, roughness: 0.72 });
      const charcoalBrownMat = new THREE.MeshStandardMaterial({ color: 0x3b2e2a, roughness: 0.75 });
      const sakuraScarfMat = new THREE.MeshStandardMaterial({ color: 0xffb6cf, roughness: 0.58 });
      const bambooLeafMat = new THREE.MeshStandardMaterial({ color: 0x64c258, roughness: 0.45 });
      const bambooStemMat = new THREE.MeshStandardMaterial({ color: 0x4ca144, roughness: 0.55 });
      const bambooDeckMat = new THREE.MeshStandardMaterial({ color: 0xd9ba79, roughness: 0.55 });
      const bambooNodeMat = new THREE.MeshStandardMaterial({ color: 0xab8649, roughness: 0.65 });
      const lacquerWoodMat = new THREE.MeshStandardMaterial({ color: 0x7d231e, roughness: 0.24, metalness: 0.22 });
      const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xf2c45a, roughness: 0.28, metalness: 0.6 });

      // 1) Sleek Bamboo-and-Lacquered-Wood Sled (`sledGroup`)
      this.sledGroup = new THREE.Group();
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 1.56), bambooDeckMat);
      deck.position.y = 0.11;
      this.sledGroup.add(deck);

      for (let i = -2; i <= 2; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.015, 0.04), bambooNodeMat);
        rib.position.set(0, 0.16, i * 0.28);
        this.sledGroup.add(rib);
      }

      const deckNose = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 0.09, 16, 1, false, -Math.PI * 0.5, Math.PI),
        bambooDeckMat
      );
      deckNose.rotation.x = -0.36;
      deckNose.position.set(0, 0.22, -0.78);
      this.sledGroup.add(deckNose);

      const runnerGeo = new THREE.BoxGeometry(0.085, 0.09, 1.56);
      const runnerTipGeo = new THREE.TorusGeometry(0.19, 0.044, 8, 12, Math.PI * 0.55);
      const trimGeo = new THREE.BoxGeometry(0.032, 0.04, 1.54);

      [-1, 1].forEach((side) => {
        const rx = side * 0.44;
        const runner = new THREE.Mesh(runnerGeo, lacquerWoodMat);
        runner.position.set(rx, 0.055, 0.02);
        const tip = new THREE.Mesh(runnerTipGeo, lacquerWoodMat);
        tip.rotation.y = Math.PI / 2;
        tip.rotation.z = Math.PI * 0.95;
        tip.position.set(rx, 0.22, -0.76);
        const goldStrip = new THREE.Mesh(trimGeo, goldTrimMat);
        goldStrip.position.set(rx + side * 0.042, 0.11, 0);
        this.sledGroup.add(runner, tip, goldStrip);
      });
      this.spinRig.add(this.sledGroup);

      // 2) Chubby Panda Body (`bodyGroup`)
      this.bodyGroup = new THREE.Group();
      this.bodyGroup.position.y = 0.17;
      this.spinRig.add(this.bodyGroup);

      const torso = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 14), creamFurMat);
      torso.scale.set(1.08, 0.95, 0.96);
      torso.position.y = 0.36;
      this.bodyGroup.add(torso);

      [-1, 1].forEach((side) => {
        const legGroup = new THREE.Group();
        legGroup.position.set(side * 0.23, 0.12, -0.05);
        const legUpper = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), creamFurMat);
        const footTip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), charcoalBrownMat);
        footTip.scale.set(0.95, 0.72, 1.15);
        footTip.position.set(0, -0.03, -0.09);
        legGroup.add(legUpper, footTip);
        this.bodyGroup.add(legGroup);
      });

      this.armL = new THREE.Group();
      this.armL.position.set(-0.37, 0.42, -0.06);
      const armUpperL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), creamFurMat);
      armUpperL.scale.set(1.15, 0.82, 0.88);
      const pawTipL = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 10), charcoalBrownMat);
      pawTipL.position.set(-0.08, -0.03, -0.04);
      this.armL.add(armUpperL, pawTipL);
      this.armL.rotation.z = 0.35;

      this.armR = new THREE.Group();
      this.armR.position.set(0.37, 0.42, -0.06);
      const armUpperR = armUpperL.clone();
      const pawTipR = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 10), charcoalBrownMat);
      pawTipR.position.set(0.08, -0.03, -0.04);
      this.armR.add(armUpperR, pawTipR);
      this.armR.rotation.z = -0.35;
      this.bodyGroup.add(this.armL, this.armR);

      this.tail = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), charcoalBrownMat);
      this.tail.position.set(0, 0.24, 0.38);
      this.bodyGroup.add(this.tail);

      // 3) Big Round Head (`headGroup`) + Canvas Facial Texture Patch
      this.headGroup = new THREE.Group();
      this.headGroup.position.set(0, 0.88, -0.03);
      this.bodyGroup.add(this.headGroup);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 20, 16), creamFurMat);
      head.scale.set(1.12, 0.98, 1.02);
      this.headGroup.add(head);

      this.faceMat = new THREE.MeshBasicMaterial({ map: this.faceTextures.normal, transparent: true, alphaTest: 0.04 });
      const faceGeo = new THREE.SphereGeometry(0.446, 24, 18, Math.PI * 1.22, Math.PI * 0.56, Math.PI * 0.24, Math.PI * 0.52);
      this.faceMesh = new THREE.Mesh(faceGeo, this.faceMat);
      this.faceMesh.scale.set(1.12, 0.98, 1.02);
      this.headGroup.add(this.faceMesh);

      const earGeo = new THREE.SphereGeometry(0.145, 12, 10);
      const earL = new THREE.Mesh(earGeo, charcoalBrownMat);
      earL.scale.set(1.05, 1.0, 0.68);
      earL.position.set(-0.33, 0.35, 0.01);
      const earR = earL.clone(); earR.position.x = 0.33;
      this.headGroup.add(earL, earR);

      this.sproutGroup = new THREE.Group();
      this.sproutGroup.position.set(0, 0.42, 0.02);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.16, 6), bambooStemMat);
      stem.position.y = 0.08;
      const leafGeo = new THREE.SphereGeometry(0.09, 8, 6);
      const leafL = new THREE.Mesh(leafGeo, bambooLeafMat);
      leafL.scale.set(1.4, 0.28, 0.58);
      leafL.position.set(-0.09, 0.17, 0);
      leafL.rotation.set(0, 0.22, 0.38);
      const leafR = new THREE.Mesh(leafGeo, bambooLeafMat);
      leafR.scale.set(1.2, 0.26, 0.52);
      leafR.position.set(0.08, 0.15, 0.02);
      leafR.rotation.set(0, -0.25, -0.44);
      this.sproutGroup.add(stem, leafL, leafR);
      this.headGroup.add(this.sproutGroup);

      // 4) Sakura Scarf (`scarfTail`)
      const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.076, 10, 22), sakuraScarfMat);
      scarfCollar.rotation.x = Math.PI / 2;
      scarfCollar.position.set(0, 0.58, -0.01);
      const scarfKnot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), sakuraScarfMat);
      scarfKnot.position.set(0, 0.57, 0.27);
      this.bodyGroup.add(scarfCollar, scarfKnot);

      this.scarfTail = new THREE.Group();
      this.bodyGroup.add(this.scarfTail);

      this.scarfTailL = new THREE.Group();
      this.scarfTailL.position.set(-0.07, 0.57, 0.28);
      const tL1 = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.038, 0.36), sakuraScarfMat);
      tL1.position.set(-0.03, 0, 0.17);
      const tL2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.032, 0.28), sakuraScarfMat);
      tL2.position.set(-0.05, -0.01, 0.44);
      this.scarfTailL.add(tL1, tL2);
      this.scarfTailL.userData.tip = tL2;

      this.scarfTailR = new THREE.Group();
      this.scarfTailR.position.set(0.07, 0.55, 0.27);
      const tR1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.036, 0.32), sakuraScarfMat);
      tR1.position.set(0.03, 0, 0.15);
      const tR2 = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.03, 0.24), sakuraScarfMat);
      tR2.position.set(0.05, -0.01, 0.38);
      this.scarfTailR.add(tR1, tR2);
      this.scarfTailR.userData.tip = tR2;
      this.scarfTail.add(this.scarfTailL, this.scarfTailR);

      this.dizzyGroup = new THREE.Group();
      this.dizzyGroup.position.set(0, 1.48, 0);
      this.dizzyGroup.visible = false;
      const starGeo = new THREE.OctahedronGeometry(0.1, 0);
      const starMat = new THREE.MeshBasicMaterial({ color: 0xffd56b });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const st = new THREE.Mesh(starGeo, starMat);
        st.position.set(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4);
        this.dizzyGroup.add(st);
      }
      this.bodyGroup.add(this.dizzyGroup);

      this.pandaRoot.sledGroup = this.sledGroup;
      this.pandaRoot.bodyGroup = this.bodyGroup;
      this.pandaRoot.headGroup = this.headGroup;
      this.pandaRoot.scarfTail = this.scarfTail;
    }

    setExpression(mode) {
      if (this.currentExpression === mode) return;
      this.currentExpression = mode;
      this.faceMat.map = this.faceTextures[mode] || this.faceTextures.normal;
      this.faceMat.needsUpdate = true;
    }

    reset() {
      this.targetLane = 1;
      this.x = CONFIG.LANES[1];
      this.vx = 0;
      this.hopY = 0;
      this.hopVel = 0;
      this.grounded = true;
      this.jumpCount = 0;
      this.hopBuffer = 0;
      this.trickActive = false;
      this.trickTimer = 0;
      this.trickDuration = 0.66;
      this.trickBurstDone = false;
      this.squash = 1.0;
      this.crashTimer = 0;
      this.dizzyGroup.visible = false;
      this.spinRig.rotation.set(0, 0, 0);
      this.spinRig.scale.set(1, 1, 1);
      this.headGroup.rotation.set(0, 0, 0);
      this.pandaRoot.position.set(0, 0, 0);
      this.setExpression("normal");
    }

    shiftLane(delta) {
      const next = THREE.MathUtils.clamp(this.targetLane + delta, 0, 2);
      if (next !== this.targetLane) {
        this.targetLane = next;
        return true;
      }
      return false;
    }

    triggerJumpInput() {
      if (!this.grounded && this.jumpCount === 1) {
        this.jumpCount = 2;
        this.hopVel = Math.max(this.hopVel + CONFIG.DOUBLE_HOP_BOOST, CONFIG.DOUBLE_HOP_MIN_VEL);
        this.squash = 1.32;
        this.trickActive = true;
        this.trickTimer = 0;
        this.trickBurstDone = false;
        this.setExpression("happyTrick");
        return "doubleJump";
      }
      if (this.jumpCount === 0) {
        this.hopBuffer = CONFIG.HOP_BUFFER_TIME;
      }
      return null;
    }

    bounceRoofVault() {
      this.hopVel = Math.max(this.hopVel, 10.5);
      this.squash = 0.78;
    }

    triggerCrash() {
      this.crashTimer = 0.001;
      this.trickActive = false;
      this.dizzyGroup.visible = true;
      this.hopVel = 6.0;
      this.grounded = false;
      this.headGroup.rotation.y = 0;
      this.setExpression("dizzy");
    }

    update(dt, time, speedRatio, isCrashed) {
      let resultEvent = null;

      if (isCrashed) {
        this.crashTimer += dt;
        this.hopVel -= CONFIG.GRAVITY * dt;
        this.hopY = Math.max(0, this.hopY + this.hopVel * dt);
        this.spinRig.rotation.y = Math.min(Math.PI, this.crashTimer * 6.8);
        this.spinRig.rotation.z = Math.sin(this.crashTimer * 18) * 0.22;
        this.dizzyGroup.rotation.y = this.crashTimer * 7.5;
      } else {
        // Smooth 3-lane lateral interpolation
        const targetX = CONFIG.LANES[this.targetLane];
        const prevX = this.x;
        this.x = THREE.MathUtils.lerp(this.x, targetX, Math.min(1, dt * CONFIG.LANE_LERP_SPEED));
        this.vx = (this.x - prevX) / Math.max(dt, 0.001);

        if (this.hopBuffer > 0) {
          this.hopBuffer -= dt;
          if (this.grounded && this.jumpCount === 0) {
            this.hopVel = CONFIG.HOP_VELOCITY;
            this.grounded = false;
            this.jumpCount = 1;
            this.hopBuffer = 0;
            this.squash = 1.28;
            resultEvent = "hop";
          }
        }

        if (!this.grounded) {
          this.hopVel -= CONFIG.GRAVITY * dt;
          this.hopY += this.hopVel * dt;
          if (this.hopY <= 0) {
            this.hopY = 0;
            this.hopVel = 0;
            this.grounded = true;
            this.squash = 0.75;
            if (this.jumpCount === 2) {
              resultEvent = "trickLanded";
            }
            this.jumpCount = 0;
            this.trickActive = false;
            this.spinRig.rotation.y = 0;
            this.headGroup.rotation.y = 0;
            this.setExpression("normal");
          }
        }

        this.squash = THREE.MathUtils.lerp(this.squash, 1.0, Math.min(1, dt * 13));
        const invSq = 1 / Math.sqrt(this.squash);
        this.spinRig.scale.set(invSq, this.squash, invSq);

        // Realistic banking tilt on lane switch
        const targetBank = THREE.MathUtils.clamp(-this.vx * 0.032, -0.48, 0.48);
        this.spinRig.rotation.z = THREE.MathUtils.lerp(this.spinRig.rotation.z, targetBank, Math.min(1, dt * 15));
        const targetPitch = this.grounded ? 0 : THREE.MathUtils.clamp(this.hopVel * 0.028, -0.25, 0.34);
        this.spinRig.rotation.x = THREE.MathUtils.lerp(this.spinRig.rotation.x, targetPitch, Math.min(1, dt * 12));

        if (this.trickActive) {
          this.trickTimer += dt;
          const p = Math.min(1, this.trickTimer / this.trickDuration);
          const smoothP = p * p * (3 - 2 * p);
          const spinY = smoothP * Math.PI * 2;
          this.spinRig.rotation.y = spinY;

          let toCam = Math.PI - spinY;
          while (toCam > Math.PI) toCam -= Math.PI * 2;
          while (toCam < -Math.PI) toCam += Math.PI * 2;
          this.headGroup.rotation.y = THREE.MathUtils.clamp(toCam, -0.85, 0.85) * Math.sin(p * Math.PI);

          if (p >= 0.42 && !this.trickBurstDone) {
            this.trickBurstDone = true;
            resultEvent = resultEvent || "trickPeak";
          }
          if (p >= 1) {
            this.trickActive = false;
            this.spinRig.rotation.y = 0;
            this.headGroup.rotation.y = 0;
          }
        } else {
          this.spinRig.rotation.y = THREE.MathUtils.lerp(this.spinRig.rotation.y, targetBank * 0.4, Math.min(1, dt * 15));
          this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, 0, Math.min(1, dt * 15));
        }
      }

      // Expressive scarf, bamboo sprout, arms & tail flutter
      const flutter = 11 + speedRatio * 12;
      const steerBias = THREE.MathUtils.clamp(-this.vx * 0.015, -0.35, 0.35);

      this.scarfTailL.rotation.x = 0.16 + Math.sin(time * flutter) * 0.22;
      this.scarfTailL.rotation.y = steerBias + Math.cos(time * flutter * 0.85) * 0.2;
      this.scarfTailL.userData.tip.rotation.x = Math.sin(time * flutter - 0.8) * 0.28;

      this.scarfTailR.rotation.x = 0.2 + Math.cos(time * flutter * 1.1) * 0.24;
      this.scarfTailR.rotation.y = steerBias - Math.sin(time * flutter * 0.92) * 0.18;
      this.scarfTailR.userData.tip.rotation.x = Math.cos(time * flutter * 1.1 - 0.8) * 0.3;

      this.sproutGroup.rotation.z = steerBias * 0.7 + Math.sin(time * 5.2) * 0.08;
      this.sproutGroup.rotation.x = -0.1 - speedRatio * 0.18 + Math.cos(time * 6.0) * 0.06;

      this.armL.rotation.z = 0.35 + (this.grounded ? 0 : 0.28) + steerBias * 0.4;
      this.armR.rotation.z = -0.35 - (this.grounded ? 0 : 0.28) + steerBias * 0.4;
      this.tail.rotation.y = Math.sin(time * 7.5) * 0.28;

      this.pandaRoot.position.set(this.x, this.hopY, 0);

      // Update contact shadow below panda
      this.shadow.position.set(this.x, 0.04, 0);
      const shadowScale = Math.max(0.45, 1.0 - this.hopY * 0.11);
      this.shadow.scale.set(shadowScale, shadowScale, 1);
      this.shadow.material.opacity = Math.max(0.15, 0.48 - this.hopY * 0.07);

      return resultEvent;
    }
  }

  // =========================================================================
  // 7. POOLED PARTICLE SYSTEM (DRIFTING PETALS, SLED WISPS & SPARKLES)
  // =========================================================================
  class ParticleSystem {
    constructor(scene) {
      this.scene = scene;
      this.ambientPetals = [];
      this.activeParticles = [];
      this.pool = [];
      this.trailAccum = 0;

      const petalGeo = new THREE.PlaneGeometry(0.24, 0.15);
      this.ambientMat = new THREE.MeshBasicMaterial({
        color: 0xffb3d1,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82
      });

      for (let i = 0; i < 120; i++) {
        const mesh = new THREE.Mesh(petalGeo, this.ambientMat);
        this.resetAmbient(mesh, -Math.random() * 140);
        scene.add(mesh);
        this.ambientPetals.push({
          mesh,
          spinX: (Math.random() - 0.5) * 4,
          spinY: (Math.random() - 0.5) * 4,
          driftX: (Math.random() - 0.5) * 1.4,
          driftY: -0.5 - Math.random() * 1.0
        });
      }

      this.burstGeo = new THREE.PlaneGeometry(0.19, 0.13);
      this.starGeo = new THREE.OctahedronGeometry(0.12, 0);
      this.wispGeo = new THREE.PlaneGeometry(0.06, 0.85);
    }

    resetAmbient(mesh, zPos) {
      mesh.position.set((Math.random() - 0.5) * 18, 0.5 + Math.random() * 8.5, zPos);
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    }

    acquireParticle(geo, colorHex, initialOpacity) {
      let entry = this.pool.pop();
      if (!entry) {
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: initialOpacity
        });
        const mesh = new THREE.Mesh(geo, mat);
        this.scene.add(mesh);
        entry = { mesh, mat };
      } else {
        entry.mesh.geometry = geo;
        entry.mat.color.setHex(colorHex);
        entry.mat.opacity = initialOpacity;
        entry.mesh.visible = true;
      }
      entry.mesh.scale.set(1, 1, 1);
      entry.mesh.rotation.set(0, 0, 0);
      return entry;
    }

    releaseParticle(p) {
      p.mesh.visible = false;
      this.pool.push({ mesh: p.mesh, mat: p.mat });
    }

    spawnBurst(worldPos, count = 14, isGold = false, withStars = false) {
      for (let i = 0; i < count; i++) {
        const useStar = withStars && i % 2 === 0;
        const color = useStar || isGold ? 0xffe07d : 0xffbad7;
        const p = this.acquireParticle(useStar ? this.starGeo : this.burstGeo, color, 0.95);
        p.mesh.position.copy(worldPos);
        this.activeParticles.push({
          mesh: p.mesh,
          mat: p.mat,
          vx: (Math.random() - 0.5) * 8.5,
          vy: (Math.random() - 0.15) * 8.0,
          vz: (Math.random() - 0.5) * 6.0,
          gravity: 9.0,
          spin: 8.5,
          life: 0.48 + Math.random() * 0.24,
          maxLife: 0.72,
          isWisp: false
        });
      }
    }

    emitSledTrail(pos, speed, vx, isGrounded, dt) {
      this.trailAccum += dt * (18 + speed * 0.35);
      while (this.trailAccum >= 1) {
        this.trailAccum -= 1;
        const side = Math.random() < 0.5 ? -0.35 : 0.35;

        const petal = this.acquireParticle(this.burstGeo, Math.random() < 0.35 ? 0xffd1e3 : 0xffa6c9, 0.84);
        petal.mesh.position.set(pos.x + side, pos.y + 0.14, pos.z + 0.8);
        petal.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        this.activeParticles.push({
          mesh: petal.mesh,
          mat: petal.mat,
          vx: (Math.random() - 0.5) * 1.4 - vx * 0.1,
          vy: (isGrounded ? 1.2 : 0.3) + Math.random() * 0.9,
          vz: speed * 0.48 + Math.random() * 2.0,
          gravity: 0,
          spin: (Math.random() - 0.5) * 9,
          life: 0.52,
          maxLife: 0.52,
          isWisp: false
        });

        if (Math.random() < 0.6) {
          const wisp = this.acquireParticle(this.wispGeo, 0xfff0f6, 0.38);
          wisp.mesh.position.set(pos.x + side * 0.9, pos.y + 0.16, pos.z + 1.0);
          wisp.mesh.rotation.x = Math.PI / 2;
          this.activeParticles.push({
            mesh: wisp.mesh,
            mat: wisp.mat,
            vx: -vx * 0.05,
            vy: 0.35,
            vz: speed * 0.65,
            gravity: 0,
            spin: 0,
            life: 0.32,
            maxLife: 0.32,
            isWisp: true
          });
        }
      }
    }

    update(dt, speed, biomeId) {
      const targetColor = biomeId === 3 ? 0xc2f29b : biomeId === 5 ? 0xffe4a8 : 0xffb3d1;
      this.ambientMat.color.lerp(new THREE.Color(targetColor), Math.min(1, dt * 1.6));

      for (const p of this.ambientPetals) {
        p.mesh.position.z += speed * 0.85 * dt;
        p.mesh.position.x += p.driftX * dt;
        p.mesh.position.y += p.driftY * dt;
        p.mesh.rotation.x += p.spinX * dt;
        p.mesh.rotation.y += p.spinY * dt;
        if (p.mesh.position.z > 14 || p.mesh.position.y < 0.1) {
          this.resetAmbient(p.mesh, -120 - Math.random() * 35);
        }
      }

      for (let i = this.activeParticles.length - 1; i >= 0; i--) {
        const p = this.activeParticles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.releaseParticle(p);
          this.activeParticles.splice(i, 1);
          continue;
        }
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.vy -= p.gravity * dt;

        const ratio = p.life / p.maxLife;
        if (p.isWisp) {
          p.mat.opacity = 0.38 * ratio;
          p.mesh.scale.set(1 + (1 - ratio) * 0.5, 1 + (1 - ratio) * 0.5, 1);
        } else {
          p.mesh.rotation.x += p.spin * dt;
          p.mesh.rotation.y += p.spin * 0.7 * dt;
          p.mat.opacity = 0.88 * ratio;
          p.mesh.scale.setScalar(Math.max(0.15, ratio * 1.1));
        }
      }
    }
  }

  // =========================================================================
  // 8. MAIN GAME CONTROLLER (PHYSICAL CHUNK QUEUE & BIOME SCHEDULER)
  // =========================================================================
  class SakuraDriftGame {
    constructor() {
      this.container = document.getElementById("game-container");
      this.sound = new SoundEngine();

      this.state = GAME_STATE.START;
      this.score = 0;
      this.petals = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.bestScore = parseInt(localStorage.getItem(CONFIG.STORAGE_BEST) || "0", 10) || 0;
      this.speed = CONFIG.BASE_SPEED;
      this.time = 0;
      this.shakeTime = 0;

      this.chunkQueue = [];
      this.activeCars = [];
      this.activeBiomeId = 0;
      this.atmoBiomeId = 0;

      // Biome scheduler state
      this.schedBiome = 0;
      this.schedMainLeft = CONFIG.MAIN_BIOME_CHUNKS;
      this.schedTransLeft = 0;

      // Touch swipe state
      this.pointerStart = null;
      this.swipedThisGesture = false;

      this.cacheUI();
      this.initThree();
      this.bindEvents();
      this.syncBestUI();
      this.updateMuteIcon();

      // Build initial 13-chunk preview conveyor for Start Screen
      this.resetWorldQueue(true);

      this.lastFrameTime = performance.now();
      requestAnimationFrame((now) => this.loop(now));
    }

    cacheUI() {
      this.ui = {
        hud: document.getElementById("hud"),
        hudScore: document.getElementById("hud-score"),
        hudBest: document.getElementById("hud-best"),
        hudStage: document.getElementById("hud-stage"),
        hudPetals: document.getElementById("hud-petals"),
        hudSpeed: document.getElementById("hud-speed"),
        startBest: document.getElementById("start-best"),
        pauseScore: document.getElementById("pause-score"),
        pauseStage: document.getElementById("pause-stage"),
        overScore: document.getElementById("over-score"),
        overStage: document.getElementById("over-stage"),
        overBest: document.getElementById("over-best"),
        newRecord: document.getElementById("new-record-banner"),
        stageBanner: document.getElementById("stage-banner"),
        stageBannerSub: document.getElementById("stage-banner-sub"),
        stageBannerText: document.getElementById("stage-banner-text"),
        trickPopup: document.getElementById("trick-popup"),
        muteIcon: document.getElementById("mute-icon"),
        overlayStart: document.getElementById("overlay-start"),
        overlayPause: document.getElementById("overlay-pause"),
        overlayOver: document.getElementById("overlay-gameover"),
        btnStart: document.getElementById("btn-start"),
        btnResume: document.getElementById("btn-resume"),
        btnPause: document.getElementById("btn-pause"),
        btnPauseRestart: document.getElementById("btn-pause-restart"),
        btnRestart: document.getElementById("btn-restart"),
        btnMute: document.getElementById("btn-mute")
      };
    }

    initThree() {
      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(BIOMES[0].fogColor, BIOMES[0].fogDensity);

      this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 650);
      this.camera.position.set(0, 5.5, 10.5);
      this.camera.lookAt(0, 2.2, -15);

      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.container.appendChild(this.renderer.domElement);

      this.hemiLight = new THREE.HemisphereLight(BIOMES[0].hemiSky, BIOMES[0].hemiGround, 1.05);
      this.scene.add(this.hemiLight);

      this.sunLight = new THREE.DirectionalLight(BIOMES[0].sunColor, BIOMES[0].sunIntensity);
      this.sunLight.position.set(-20, 32, -25);
      this.scene.add(this.sunLight);

      this.fillLight = new THREE.PointLight(0xffa4be, 0.85, 34);
      this.fillLight.position.set(0, 3.0, 5);
      this.scene.add(this.fillLight);

      this.assets = new SharedAssets();
      this.chunkBuilder = new TrackChunkBuilder(this.assets);
      this.backdrop = new BackdropScenery(this.scene);
      this.player = new PlayerCharacter(this.scene, this.assets);
      this.particles = new ParticleSystem(this.scene);
    }

    bindEvents() {
      window.addEventListener("resize", () => this.onResize());

      window.addEventListener("keydown", (e) => {
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(e.code)) {
          e.preventDefault();
        }
        if (e.repeat) return;

        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          if (this.state === GAME_STATE.PLAYING && this.player.shiftLane(-1)) {
            this.sound.playLaneSwitch();
          }
        }
        if (e.code === "ArrowRight" || e.code === "KeyD") {
          if (this.state === GAME_STATE.PLAYING && this.player.shiftLane(1)) {
            this.sound.playLaneSwitch();
          }
        }

        if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
          if (this.state === GAME_STATE.START) {
            this.startGame();
          } else if (this.state === GAME_STATE.PLAYING) {
            this.handleJumpPress();
          } else if (this.state === GAME_STATE.GAMEOVER && e.code === "Space") {
            this.startGame();
          }
        }

        if (e.code === "Enter") {
          if (this.state === GAME_STATE.START || this.state === GAME_STATE.GAMEOVER) {
            this.startGame();
          } else if (this.state === GAME_STATE.PAUSED) {
            this.resumeGame();
          }
        }

        if (e.code === "KeyP" || e.code === "Escape") {
          if (this.state === GAME_STATE.PLAYING) this.pauseGame();
          else if (this.state === GAME_STATE.PAUSED) this.resumeGame();
        }

        if (e.code === "KeyR" && (this.state === GAME_STATE.GAMEOVER || this.state === GAME_STATE.PAUSED)) {
          this.startGame();
        }

        if (e.code === "KeyM") {
          this.toggleMute();
        }
      });

      // Mobile / Pointer Swipe L/R & Tap/Swipe-Up Jump
      const canvas = this.renderer.domElement;
      canvas.addEventListener("pointerdown", (e) => {
        if (this.state !== GAME_STATE.PLAYING) return;
        this.pointerStart = { x: e.clientX, y: e.clientY };
        this.swipedThisGesture = false;
      });

      canvas.addEventListener("pointermove", (e) => {
        if (!this.pointerStart || this.swipedThisGesture || this.state !== GAME_STATE.PLAYING) return;
        const dx = e.clientX - this.pointerStart.x;
        const dy = e.clientY - this.pointerStart.y;

        if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy)) {
          this.swipedThisGesture = true;
          if (this.player.shiftLane(dx > 0 ? 1 : -1)) {
            this.sound.playLaneSwitch();
          }
        } else if (dy < -32 && Math.abs(dy) > Math.abs(dx)) {
          this.swipedThisGesture = true;
          this.handleJumpPress();
        }
      });

      const endPointer = () => {
        if (this.pointerStart && !this.swipedThisGesture && this.state === GAME_STATE.PLAYING) {
          this.handleJumpPress();
        }
        this.pointerStart = null;
        this.swipedThisGesture = false;
      };
      canvas.addEventListener("pointerup", endPointer);
      canvas.addEventListener("pointercancel", endPointer);

      this.ui.btnStart.addEventListener("click", () => this.startGame());
      this.ui.btnResume.addEventListener("click", () => this.resumeGame());
      this.ui.btnPause.addEventListener("click", () => this.pauseGame());
      this.ui.btnPauseRestart.addEventListener("click", () => this.startGame());
      this.ui.btnRestart.addEventListener("click", () => this.startGame());
      this.ui.btnMute.addEventListener("click", () => this.toggleMute());

      document.addEventListener("visibilitychange", () => {
        if (document.hidden && this.state === GAME_STATE.PLAYING) {
          this.pauseGame();
        }
      });
    }

    handleJumpPress() {
      const res = this.player.triggerJumpInput();
      if (res === "doubleJump") {
        this.sound.playDoubleJump();
        this.particles.spawnBurst(this.player.pandaRoot.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 18, true, true);
      }
    }

    nextChunkSpec(allowObstacles = true) {
      if (this.schedMainLeft > 0) {
        const isLastTunnelChunk = this.schedBiome === 0 && this.schedMainLeft === 1;
        this.schedMainLeft--;
        if (this.schedMainLeft === 0) {
          this.schedTransLeft = CONFIG.TRANSITION_CHUNKS;
        }
        return {
          biomeId: this.schedBiome,
          nextBiomeId: (this.schedBiome + 1) % BIOMES.length,
          isTransition: false,
          transitionStep: 0,
          isTunnelExit: isLastTunnelChunk,
          isTunnelEntrance: false,
          allowObstacles
        };
      }

      const step = CONFIG.TRANSITION_CHUNKS - this.schedTransLeft;
      const nextBiome = (this.schedBiome + 1) % BIOMES.length;
      const isLastToTunnel = nextBiome === 0 && this.schedTransLeft === 1;
      this.schedTransLeft--;

      const spec = {
        biomeId: this.schedBiome,
        nextBiomeId: nextBiome,
        isTransition: true,
        transitionStep: step,
        isTunnelExit: false,
        isTunnelEntrance: isLastToTunnel,
        allowObstacles
      };

      if (this.schedTransLeft === 0) {
        this.schedBiome = nextBiome;
        this.schedMainLeft = CONFIG.MAIN_BIOME_CHUNKS;
      }
      return spec;
    }

    spawnChunkAt(zPos, allowObstacles) {
      const spec = this.nextChunkSpec(allowObstacles);
      const chunk = this.chunkBuilder.createChunk(spec, this.speed);
      chunk.group.position.z = zPos;
      this.scene.add(chunk.group);
      this.chunkQueue.push(chunk);

      // Materialize any moving city cars associated with this chunk into world activeCars
      for (const cSpec of chunk.cars) {
        const car = this.chunkBuilder.buildMovingCar(cSpec.laneIndex, zPos + cSpec.localZ, this.speed);
        this.scene.add(car.mesh);
        this.activeCars.push(car);
      }
    }

    resetWorldQueue(isPreview) {
      for (const ch of this.chunkQueue) {
        this.scene.remove(ch.group);
      }
      for (const car of this.activeCars) {
        this.scene.remove(car.mesh);
      }
      this.chunkQueue = [];
      this.activeCars = [];

      this.schedBiome = 0;
      this.schedMainLeft = CONFIG.MAIN_BIOME_CHUNKS;
      this.schedTransLeft = 0;
      this.activeBiomeId = 0;
      this.atmoBiomeId = 0;

      for (let i = 0; i < CONFIG.CHUNK_COUNT; i++) {
        const z = CONFIG.START_Z - i * CONFIG.CHUNK_LENGTH;
        const allowObs = !isPreview && i >= 2;
        this.spawnChunkAt(z, allowObs);
      }
    }

    onResize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    }

    toggleMute() {
      this.sound.toggleMute();
      this.updateMuteIcon();
    }

    updateMuteIcon() {
      this.ui.muteIcon.textContent = this.sound.muted ? "🔇" : "🔊";
    }

    syncBestUI() {
      this.ui.startBest.textContent = this.bestScore.toLocaleString();
      this.ui.hudBest.textContent = this.bestScore.toLocaleString();
    }

    setOverlayVisibility(state) {
      this.ui.overlayStart.classList.toggle("hidden", state !== GAME_STATE.START);
      this.ui.overlayPause.classList.toggle("hidden", state !== GAME_STATE.PAUSED);
      this.ui.overlayOver.classList.toggle("hidden", state !== GAME_STATE.GAMEOVER);
      this.ui.hud.classList.toggle("hidden", state === GAME_STATE.START);
    }

    showBiomeBanner(biomeIdx) {
      const b = BIOMES[biomeIdx];
      this.ui.stageBannerSub.textContent = b.sub;
      this.ui.stageBannerText.textContent = b.banner;
      this.ui.stageBanner.classList.remove("hidden");
      clearTimeout(this.bannerTimer);
      this.bannerTimer = setTimeout(() => {
        this.ui.stageBanner.classList.add("hidden");
      }, 2600);
    }

    showBonusPopup(text, isVault = false) {
      const el = this.ui.trickPopup;
      el.textContent = text;
      el.classList.remove("hidden", "animate", "vault");
      if (isVault) el.classList.add("vault");
      void el.offsetWidth;
      el.classList.add("animate");
      clearTimeout(this.trickPopupTimer);
      this.trickPopupTimer = setTimeout(() => {
        el.classList.add("hidden");
        el.classList.remove("animate", "vault");
      }, 1050);
    }

    startGame() {
      this.sound.ensureContext();
      this.state = GAME_STATE.PLAYING;
      this.score = 0;
      this.petals = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.speed = CONFIG.BASE_SPEED;
      this.shakeTime = 0;

      const b0 = BIOMES[0];
      this.scene.fog.color.setHex(b0.fogColor);
      this.scene.fog.density = b0.fogDensity;
      this.hemiLight.color.setHex(b0.hemiSky);
      this.hemiLight.groundColor.setHex(b0.hemiGround);
      this.sunLight.color.setHex(b0.sunColor);
      this.sunLight.intensity = b0.sunIntensity;
      this.backdrop.skyUniforms.uTopColor.value.setHex(b0.skyTop);
      this.backdrop.skyUniforms.uMidColor.value.setHex(b0.skyMid);
      this.backdrop.skyUniforms.uBotColor.value.setHex(b0.skyBot);
      this.backdrop.starsMat.opacity = b0.starAlpha;
      this.backdrop.fujiGroup.scale.setScalar(b0.fujiScale);

      this.player.reset();
      this.resetWorldQueue(false);

      this.ui.newRecord.classList.add("hidden");
      this.updateHUD();
      this.setOverlayVisibility(GAME_STATE.PLAYING);
      this.showBiomeBanner(0);
      this.sound.playBiomeEnter();
    }

    pauseGame() {
      if (this.state !== GAME_STATE.PLAYING) return;
      this.state = GAME_STATE.PAUSED;
      this.ui.pauseScore.textContent = Math.floor(this.score).toLocaleString();
      this.ui.pauseStage.textContent = BIOMES[this.activeBiomeId].name;
      this.setOverlayVisibility(GAME_STATE.PAUSED);
    }

    resumeGame() {
      if (this.state !== GAME_STATE.PAUSED) return;
      this.state = GAME_STATE.PLAYING;
      this.lastFrameTime = performance.now();
      this.setOverlayVisibility(GAME_STATE.PLAYING);
    }

    triggerGameOver() {
      this.state = GAME_STATE.GAMEOVER;
      this.shakeTime = 0.45;
      this.player.triggerCrash();
      this.particles.spawnBurst(this.player.pandaRoot.position.clone().add(new THREE.Vector3(0, 0.5, 0)), 24, false, true);
      this.sound.playCrash();

      const finalScore = Math.floor(this.score);
      const isNewRecord = finalScore > this.bestScore;
      if (isNewRecord) {
        this.bestScore = finalScore;
        localStorage.setItem(CONFIG.STORAGE_BEST, String(this.bestScore));
        this.syncBestUI();
      }

      this.ui.overScore.textContent = finalScore.toLocaleString();
      this.ui.overStage.textContent = BIOMES[this.activeBiomeId].name;
      this.ui.overBest.textContent = this.bestScore.toLocaleString();
      this.ui.newRecord.classList.toggle("hidden", !isNewRecord);

      setTimeout(() => {
        if (this.state === GAME_STATE.GAMEOVER) {
          this.setOverlayVisibility(GAME_STATE.GAMEOVER);
        }
      }, 520);
    }

    updateConveyorAndAtmosphere(dt, scrollDist, allowObstacles) {
      // Advance every chunk forward toward +Z
      for (const ch of this.chunkQueue) {
        ch.group.position.z += scrollDist;
      }

      // Recycle chunks that have passed behind the camera (> +60)
      while (this.chunkQueue.length > 0 && this.chunkQueue[0].group.position.z > CONFIG.START_Z + 22) {
        const passed = this.chunkQueue.shift();
        this.scene.remove(passed.group);
        const tailZ = this.chunkQueue[this.chunkQueue.length - 1].group.position.z - CONFIG.CHUNK_LENGTH;
        this.spawnChunkAt(tailZ, allowObstacles);
      }

      // Determine chunk currently under the player (z ≈ 0) for physical atmosphere & biome transitions
      let underChunk = this.chunkQueue[1] || this.chunkQueue[0];
      for (const ch of this.chunkQueue) {
        const cz = ch.group.position.z;
        if (cz - CONFIG.CHUNK_LENGTH * 0.5 <= 0 && cz + CONFIG.CHUNK_LENGTH * 0.5 >= 0) {
          underChunk = ch;
          break;
        }
      }

      if (underChunk) {
        // Begin blending atmosphere smoothly during transition chunks
        this.atmoBiomeId = underChunk.isTransition && underChunk.transitionStep >= 1
          ? underChunk.nextBiomeId
          : underChunk.biomeId;

        if (!underChunk.isTransition && underChunk.biomeId !== this.activeBiomeId) {
          this.activeBiomeId = underChunk.biomeId;
          if (this.state === GAME_STATE.PLAYING) {
            this.showBiomeBanner(this.activeBiomeId);
            this.sound.playBiomeEnter();
          }
        }
      }

      // Smooth 2.5s color/lighting blend
      const b = BIOMES[this.atmoBiomeId];
      const lerpAlpha = 1 - Math.exp(-dt * 1.65);
      this.scene.fog.color.lerp(new THREE.Color(b.fogColor), lerpAlpha);
      this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, b.fogDensity, lerpAlpha);
      this.hemiLight.color.lerp(new THREE.Color(b.hemiSky), lerpAlpha);
      this.hemiLight.groundColor.lerp(new THREE.Color(b.hemiGround), lerpAlpha);
      this.sunLight.color.lerp(new THREE.Color(b.sunColor), lerpAlpha);
      this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, b.sunIntensity, lerpAlpha);
      this.backdrop.update(this.atmoBiomeId, lerpAlpha);
    }

    checkCollisionsAndCollectibles(dt) {
      let collided = false;
      const pX = this.player.x;
      const pY = this.player.hopY;

      // 1) Check static obstacles & coins in chunks near z = 0
      for (const ch of this.chunkQueue) {
        const cz = ch.group.position.z;
        if (cz < -32 || cz > 32) continue;

        for (const obs of ch.obstacles) {
          const wz = cz + obs.localZ;
          if (Math.abs(wz) < obs.halfD + 0.45 && Math.abs(pX - obs.laneX) < obs.halfW + 0.35) {
            if (pY < obs.height * 0.88) {
              collided = true;
            }
          }
        }

        for (const coin of ch.coins) {
          if (coin.collected) continue;
          coin.mesh.rotation.y = this.time * 3.2 + coin.localZ * 0.2;
          const wz = cz + coin.localZ;
          if (Math.abs(wz) < 1.5 && Math.abs(pX - coin.laneX) < 1.25 && Math.abs((pY + 0.5) - coin.y) < 1.35) {
            coin.collected = true;
            coin.mesh.visible = false;
            const pts = coin.isBonus ? 50 : 15;
            this.score += pts;
            this.petals += coin.isBonus ? 5 : 1;
            this.sound.playCollect(this.combo, coin.isBonus);
            this.combo++;
            this.comboTimer = 1.6;
            this.particles.spawnBurst(new THREE.Vector3(coin.laneX, coin.y, wz), coin.isBonus ? 14 : 8, coin.isBonus, false);
          }
        }
      }

      // 2) Update Moving 3D City Cars & Height-Aware Car Vault Mechanic
      for (let i = this.activeCars.length - 1; i >= 0; i--) {
        const car = this.activeCars[i];
        car.z += (this.speed + car.driveSpeed) * dt;
        car.mesh.position.z = car.z;
        for (const w of car.wheels) {
          w.rotation.x += (this.speed + car.driveSpeed) * 0.65 * dt;
        }

        if (!car.honked && car.z > -62 && car.z < -40 && Math.abs(pX - car.x) < 1.8) {
          car.honked = true;
          this.sound.playCarHorn();
        }

        if (Math.abs(car.z) < 2.25 && Math.abs(pX - car.x) < 1.2) {
          if (pY >= 2.05) {
            // Cleanly vaulted high over car roof!
            if (!car.vaulted) {
              car.vaulted = true;
              this.score += CONFIG.VAULT_BONUS;
              this.showBonusPopup(`+${CONFIG.VAULT_BONUS} Car Vault!`, true);
              this.sound.playVault();
              this.particles.spawnBurst(this.player.pandaRoot.position.clone(), 14, true, true);
            }
          } else if (pY >= 1.55 && this.player.hopVel <= 2.5) {
            // Bounced right off the car roof!
            if (!car.vaulted) {
              car.vaulted = true;
              this.player.bounceRoofVault();
              this.score += CONFIG.VAULT_BONUS;
              this.showBonusPopup(`+${CONFIG.VAULT_BONUS} Car Vault!`, true);
              this.sound.playVault();
              this.particles.spawnBurst(this.player.pandaRoot.position.clone(), 14, true, true);
            }
          } else {
            collided = true;
          }
        }

        if (car.z > 28) {
          this.scene.remove(car.mesh);
          this.activeCars.splice(i, 1);
        }
      }

      return collided;
    }

    updateHUD() {
      this.ui.hudScore.textContent = Math.floor(this.score).toLocaleString();
      this.ui.hudPetals.textContent = this.petals.toLocaleString();
      this.ui.hudStage.textContent = BIOMES[this.activeBiomeId].name;
      this.ui.hudSpeed.textContent = `${(this.speed / CONFIG.BASE_SPEED).toFixed(1)}x`;
    }

    updateCamera(dt) {
      let camX = THREE.MathUtils.lerp(this.camera.position.x, this.player.x * 0.48, Math.min(1, dt * 8));
      let camY = 5.5 + this.player.hopY * 0.25;
      const camZ = 10.5;

      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        const amp = this.shakeTime * 0.7;
        camX += (Math.random() - 0.5) * amp;
        camY += (Math.random() - 0.5) * amp;
      }

      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(this.player.x * 0.35, 2.2 + this.player.hopY * 0.15, -15);
    }

    loop(now) {
      requestAnimationFrame((t) => this.loop(t));
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;

      if (this.state === GAME_STATE.PAUSED) {
        this.renderer.render(this.scene, this.camera);
        return;
      }

      this.time += dt;

      if (this.state === GAME_STATE.START) {
        this.updateConveyorAndAtmosphere(dt, 16 * dt, false);
        this.player.update(dt, this.time, 0.2, false);
        this.particles.emitSledTrail(this.player.pandaRoot.position, 16, 0, true, dt);
        this.particles.update(dt, 16, this.atmoBiomeId);
        this.updateCamera(dt);
        this.renderer.render(this.scene, this.camera);
        return;
      }

      if (this.state === GAME_STATE.PLAYING) {
        const bias = BIOMES[this.activeBiomeId].speedBias;
        this.speed = Math.min(CONFIG.MAX_SPEED, Math.max(CONFIG.BASE_SPEED + bias, this.speed + CONFIG.SPEED_RAMP * dt));
        const scrollDist = this.speed * dt;
        this.score += scrollDist * 1.4;

        if (this.comboTimer > 0) {
          this.comboTimer -= dt;
          if (this.comboTimer <= 0) this.combo = 0;
        }

        const speedRatio = (this.speed - CONFIG.BASE_SPEED) / (CONFIG.MAX_SPEED - CONFIG.BASE_SPEED);
        const event = this.player.update(dt, this.time, speedRatio, false);
        if (event === "hop") {
          this.sound.playHop();
        } else if (event === "trickPeak") {
          this.particles.spawnBurst(this.player.pandaRoot.position.clone().add(new THREE.Vector3(0, 0.9, 0)), 16, true, true);
        } else if (event === "trickLanded") {
          this.score += CONFIG.TRICK_BONUS;
          this.showBonusPopup(`+${CONFIG.TRICK_BONUS} Trick!`, false);
          this.sound.playCollect(5, true);
        }

        this.updateConveyorAndAtmosphere(dt, scrollDist, true);
        this.particles.emitSledTrail(
          this.player.pandaRoot.position,
          this.speed,
          this.player.vx,
          this.player.grounded,
          dt
        );
        this.particles.update(dt, this.speed, this.atmoBiomeId);

        const collided = this.checkCollisionsAndCollectibles(dt);
        this.updateHUD();
        this.updateCamera(dt);

        if (collided) {
          this.triggerGameOver();
        }
      } else if (this.state === GAME_STATE.GAMEOVER) {
        this.player.update(dt, this.time, 0, true);
        this.particles.update(dt, 4, this.atmoBiomeId);
        this.updateCamera(dt);
      }

      this.renderer.render(this.scene, this.camera);
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    new SakuraDriftGame();
  });
})();
