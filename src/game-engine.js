// ═══════════════════════════════════════════════════════════════════════════════
// FaceBeat Symphony — Core Rhythm Game & Free Jam Studio Engine
// Connects AudioEngine, VisionTracker, and Song Charts with:
//   - Sample-accurate audio clock rhythm judgment (Hand + 5 Facial Features)
//   - Music Maker's standing-wave Air Strings (stretch, pluck, bend, 24 insts)
//   - Live Facial FX Matrix in Free Jam Studio
//   - Combo, Fever, Particles, Shockwaves, Floating Feedback, & Video Recorder
// ═══════════════════════════════════════════════════════════════════════════════

import {
  INSTRUMENTS, VOCAL_TIMBRES, SCALES, PROGS, BEATS,
  scaleDegree, spell, clamp, lerp,
} from './audio-engine.js';
import { STAGE_W, STAGE_H } from './vision-tracker.js';
import { NOTE_META, createSongSession, SONGS } from './songs.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nowS = () => performance.now() / 1000;

function mixHex(hex, targetRgb, t) {
  const clean = (hex || '#ffd447').replace('#', '');
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const toH = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return '#' + toH(r + (targetRgb[0] - r) * t) + toH(g + (targetRgb[1] - g) * t) + toH(b + (targetRgb[2] - b) * t);
}

export const APPROACH_TIME = 1.75; // seconds notes travel before hitting target
const WIN_PERFECT = 0.125;
const WIN_GREAT   = 0.225;
const WIN_GOOD    = 0.335;
const WIN_MISS    = 0.355;

export class GameEngine {
  constructor(audio, vision) {
    this.audio = audio;
    this.vision = vision;

    // App mode: 'menu' | 'game' | 'studio'
    this.appMode = 'menu';
    this.onToast = null;

    // Rhythm game state
    this.game = {
      active: false,
      paused: false,
      finished: false,
      songId: SONGS[0].id,
      session: null,
      audioT0: 0,
      songTime: 0,
      lastStepScheduled: -1,
      beatPulse: 0,
      currentSection: '',
      score: 0,
      combo: 0,
      maxCombo: 0,
      feverGauge: 0, // 0..100
      feverLeft: 0,  // seconds remaining
      counts: { perfect: 0, great: 0, good: 0, miss: 0 },
      catCounts: { handHit: 0, handTotal: 0, faceHit: 0, faceTotal: 0 },
      featureHits: { handL: 0, handR: 0, mouth: 0, brow: 0, blink: 0, tilt: 0 },
      activeHolds: [], // currently held mouthHold notes with live audio voices
      tiltFxBoost: 0,
      tiltFxDir: 0,
      countdownNum: 0,
      leftString: null,
      rightString: null,
      onFinish: null,
    };

    // Free Jam Studio state (inherits Music Maker string manipulation + Face FX Matrix)
    this.studio = {
      strings: [],
      nextStringId: 1,
      selectedInst: 'guitar',
      handCreate: false, // Anti-accidental-trigger lock: enable via "👐 手势建弦" when stretching air strings
      preview: null, // two-hand stretch or mouse-drag preview { a, b }
      fx: null,      // air pad fx
      faceFx: {
        mouthVocal: true,
        browBell: true,
        blinkDrum: true,
        tiltFilter: true,
        smileShimmer: true,
        rapPack: false, // Rapper Face Mode: Brow->Phonk Cowbell, Blink->Trap Roll, Nod->808 Kick!
      },
      activeVocalVoices: [],
      lastFaceTrigger: { mouth: -9, brow: -9, blink: -9, smile: -9, nod: -9 },
      mouseDrag: null,
    };

    // Real-time Camera Beauty Filter Settings (offscreen face-masked skin smoothing + lighting + LUT)
    this.beauty = {
      preset: 'natural', // off | natural | studio | mvCold
      smooth: 0.48,      // 柔肤磨皮 0..1
      brighten: 0.30,    // 提亮美白 0..1
      rosy: 0.26,        // 红润气色 0..1
      eyeGlow: 0.45,     // 眼神高光 0..1
      lut: 'mvClean',    // none | mvClean | warmSunset | cyberNeon | vhs90s
    };

    // Stackable Beat-Reactive Hip-Hop AR Face Effects
    this.faceArFx = {
      arcade: false,      // 🕹️ 街机舞台 (玫红半透护目镜 + 柠黄闪电皇冠 + 嘴角张嘴锯齿声波 + 漫画粗金链)
      mask: false,        // 🥷 3D潮流面罩 (米白针织头套面罩 + 街头渔夫帽 + 窄框白墨镜 + 银古巴链)
      goldGrillz: false,  // 🦷 3D黄金牙套 (24K 立体弯曲黄金牙弓 + 嘴唇内廓遮罩)
      shades: false,      // 🕶️ 3D荆棘铬镜 (Y2K Liquid-Chrome Spiked Cyber Shades)
      speedShades: false, // 🥽 3D疾速银镜 (Y2K Sculpted Silver Speed Wraparound Shades)
      chain: false,       // ⛓️ 3D黄金大链
      crown: false,       // 👑 3D嘻哈皇冠
      flame: true,        // 🌋 3D透视嘴部火焰
      lasers: false,      // 🔥 烈焰电眼 (纯红金白炽镭射眼，零紫光)
      visor: false,       // 💎 3D铬银牙套 (真实3D弯曲牙弓 + 嘴唇内廓遮罩)
      mesh: false,        // 🌐 全息科技网格 (默认关闭保持清爽美颜画面)
    };

    // User-tunable 3D Streetwear Mask Fit Parameters (size, width ratio, vertical position)
    this.maskConfig = {
      scale: 1.18,    // 整体大小 0.70 .. 1.75 (default 1.18 covers full head & cheeks cleanly)
      width: 1.06,    // 宽窄比例 0.80 .. 1.40
      offsetY: 0.0,   // 上下位置 -0.35 .. +0.35
    };

    // User-tunable 3D Hip-Hop Crown Size & Position Parameters
    this.crownConfig = {
      scale: 1.12,    // 皇冠大小 0.55 .. 1.85
      offsetY: 0.0,   // 上下位置 -0.65 .. +0.85
      offsetX: 0.0,   // 左右位置 -0.45 .. +0.45
    };

    // User-tunable Classic V1 Mouth Flame Parameters (size, particle density, custom flame & particle colors)
    this.flameConfig = {
      preset: 'fire',           // fire | iceBlue | arcadePink | toxicGreen | solarGold | crimson | custom
      size: 1.00,               // 火焰大小 0.40 .. 1.80 (100% = exact original V1 size!)
      particleDensity: 1.00,    // 吐出粒子密度 0 .. 1.60
      flameColor: '#ff4d00',    // 火焰主色
      particleColor: '#ffd447', // 吐出粒子颜色
    };
    this.has3DFlame = false;

    // Shared visual effects pools
    this.particles = [];
    this.pops = [];       // floating note or judge text
    this.ripples = [];    // expanding circular shockwaves
    this.slashTrails = []; // glowing fingertip slash trails
    this.feedbackBanner = null; // center-top big judge flash

    // Settings
    this.settings = {
      dim: 0.24,
      showSkeleton: true,
      showFaceMesh: false,
      showLabels: true,
      quantize: true,
    };

    // Recording
    this.rec = {
      active: false,
      mr: null,
      chunks: [],
      t0: 0,
      blob: null,
      url: null,
    };

    this._initStudioStarterStrings();
  }

  // ── String Helpers (Music Maker physics & zone math) ──
  _makeString(a, b, opts = {}) {
    const s = {
      id: opts.id || this.studio.nextStringId++,
      a: { x: a.x, y: a.y },
      b: { x: b.x, y: b.y },
      inst: opts.inst || 'guitar',
      oct: opts.oct || 0,
      role: opts.role || 'free', // 'left' | 'right' | 'free'
      colorOverride: opts.colorOverride || null,
      vib: { amp: 0, t0: 0, pos: 0.5 },
      flash: { z: -1, t: -9 },
      track: {},
      last: {},
      voices: [],
      pull: null,
      bend: 0,
      born: nowS(),
      touched: nowS(),
    };
    return s;
  }

  _initStudioStarterStrings() {
    // Framed gracefully around the player's face so mouth & face stay 100% clear!
    this.studio.strings = [
      this._makeString({ x: 96, y: 195 }, { x: 382, y: 252 }, { inst: 'guitar' }),
      this._makeString({ x: 898, y: 252 }, { x: 1184, y: 195 }, { inst: 'harp' }),
      this._makeString({ x: 285, y: 564 }, { x: 995, y: 564 }, { inst: 'steelpan' }),
    ];
  }

  triggerRapFx(fxId) {
    const tr = this.audio.transport;
    const key = this.appMode === 'game' && this.game.session ? this.game.session.song.key : tr.key;
    const scale = this.appMode === 'game' && this.game.session ? this.game.session.song.scale : tr.scale;
    const spokenText = this.audio.playRapFx(fxId, key, scale);

    const A = this.vision.face.anchors;
    const meta = {
      airhorn:   { text: '📯 BWA-BWA-BWAAH!', col: '#ffc84d', pt: { x: STAGE_W * 0.5, y: 185 } },
      siren:     { text: '🚨 TRAP SIREN!',    col: '#ff4d6d', pt: { x: STAGE_W * 0.5, y: 185 } },
      scratch:   { text: '🎧 WIKKI-WAAH!',    col: '#c084fc', pt: A.mouthCenter },
      subDrop:   { text: '💥 808 DROP!',      col: '#38bdf8', pt: A.faceCenter },
      hypeShout: { text: `🗣️ ${spokenText || 'LET\'S GO!!'}`, col: '#63f5b2', pt: A.mouthCenter, dur: 1.4 },
    }[fxId];
    if (meta) {
      this.ripple(meta.pt, meta.col, 135, 4.5);
      this.burst(meta.pt, meta.col, 26, 330);
      this.popText({ x: meta.pt.x, y: meta.pt.y - 28 }, meta.text, meta.col, 23, meta.dur || 0.95);
    }
  }

  stringColor(s) {
    return s.colorOverride || (INSTRUMENTS[s.inst] ? INSTRUMENTS[s.inst].color : '#ffc84d');
  }

  stringZoneCount(s) {
    if (INSTRUMENTS[s.inst]?.kit) return 8;
    const len = dist(s.a, s.b);
    return clamp(Math.round(len / 56), 5, 11);
  }

  stringZoneInfo(s, z) {
    const inst = INSTRUMENTS[s.inst];
    if (inst?.kit) {
      const k = inst.kit[z % inst.kit.length];
      return { drum: k.id, label: k.label };
    }
    const tr = this.audio.transport;
    const sc = SCALES[tr.scale] || SCALES.pentamin;
    const oct = (inst ? inst.oct : 4) + (s.oct || 0);
    const baseMidi = 12 * (oct + 1) + tr.key;
    const degOff = tr.follow && tr.playing ? this.audio.chordDegNow() : 0;
    const steps = sc.steps;
    const stepIdx = z + degOff;
    const octShift = Math.floor(stepIdx / steps.length);
    const inScale = ((stepIdx % steps.length) + steps.length) % steps.length;
    const midi = baseMidi + octShift * 12 + steps[inScale];
    return { notes: [midi], label: spell(midi % 12, tr.key, sc.parent) };
  }

  // ── Visual FX Emitters ──
  burst(p, color, n = 14, speed = 220) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.28 + Math.random() * 0.78);
      this.particles.push({
        x: p.x, y: p.y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 24,
        life: 0.35 + Math.random() * 0.48,
        age: 0,
        color,
        size: 1.6 + Math.random() * 2.4,
      });
    }
    if (this.particles.length > 480) this.particles.splice(0, this.particles.length - 480);
  }

  ripple(p, color, maxR = 76, lineWidth = 3.5) {
    this.ripples.push({ x: p.x, y: p.y, color, maxR, lineWidth, t0: nowS(), dur: 0.45 });
    if (this.ripples.length > 40) this.ripples.shift();
  }

  popText(p, text, color, size = 18, dur = 0.85) {
    this.pops.push({ x: p.x, y: p.y, text, color, size, t0: nowS(), dur });
    if (this.pops.length > 32) this.pops.shift();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODE 1: RHYTHM ARCADE GAME
  // ═══════════════════════════════════════════════════════════════════════════
  startSong(songId, onFinish = null) {
    this.audio.init();
    this.audio.stopTransport();
    this.audio.setFx(0, 0, 0);
    this.stopStudioVoices();

    const session = createSongSession(songId);
    const { song } = session;
    this.audio.bpm = song.bpm;

    const G = this.game;
    G.songId = song.id;
    G.session = session;
    G.active = true;
    G.paused = false;
    G.finished = false;
    G.audioT0 = this.audio.ctx.currentTime + 0.14;
    G.songTime = -0.14;
    G.lastStepScheduled = -1;
    G.beatPulse = 0;
    G.currentSection = '准备就绪 · 跟随节拍';
    G.score = 0;
    G.combo = 0;
    G.maxCombo = 0;
    G.feverGauge = 0;
    G.feverLeft = 0;
    G.counts = { perfect: 0, great: 0, good: 0, miss: 0 };
    G.catCounts = { handHit: 0, handTotal: 0, faceHit: 0, faceTotal: 0 };
    G.featureHits = { handL: 0, handR: 0, mouth: 0, brow: 0, blink: 0, tilt: 0 };
    G.activeHolds = [];
    G.tiltFxBoost = 0;
    G.tiltFxDir = 0;
    G.countdownNum = 4;
    G.onFinish = onFinish;

    for (const n of session.notes) {
      if (NOTE_META[n.type].category === 'hand') G.catCounts.handTotal++;
      else G.catCounts.faceTotal++;
    }

    // Create Left & Right Neon Virtual Air Strings framing the player's face
    G.leftString = this._makeString(
      { x: 225, y: 170 }, { x: 178, y: 520 },
      { id: 'gameL', inst: song.leftInst, role: 'left', colorOverride: NOTE_META.handL.color }
    );
    G.rightString = this._makeString(
      { x: STAGE_W - 225, y: 170 }, { x: STAGE_W - 178, y: 520 },
      { id: 'gameR', inst: song.rightInst, role: 'right', colorOverride: NOTE_META.handR.color }
    );

    this.appMode = 'game';
    this.pops = [];
    this.ripples = [];
    this.particles = [];
    this.feedbackBanner = null;
  }

  stopSong() {
    const G = this.game;
    G.active = false;
    for (const h of G.activeHolds) {
      for (const v of h.voices) this.audio.releaseVoice(v);
    }
    G.activeHolds = [];
    this.audio.setFx(0, 0, 0);
  }

  enterStudio() {
    this.stopSong();
    this.audio.init();
    this.pops = [];
    this.ripples = [];
    this.particles = [];
    this.feedbackBanner = null;
    this.appMode = 'studio';
  }

  stopStudioVoices() {
    for (const v of this.studio.activeVocalVoices) this.audio.releaseVoice(v);
    this.studio.activeVocalVoices = [];
  }

  // Triggered externally by keyboard A/D or internally by hand crossing
  triggerHandSlash(side, u = 0.5) {
    if (this.appMode !== 'game' || !this.game.active || this.game.finished) return;
    const s = side === 'left' ? this.game.leftString : this.game.rightString;
    const type = side === 'left' ? 'handL' : 'handR';
    const t = nowS();
    s.vib = { amp: 18, t0: t, pos: clamp(u, 0.15, 0.85) };
    const hitPt = { x: lerp(s.a.x, s.b.x, u), y: lerp(s.a.y, s.b.y, u) };

    const matched = this._tryJudgeNote(type, hitPt);
    if (!matched) {
      // Freeplay harmonic pluck so swiping strings always feels alive & musical!
      const { song } = this.game.session;
      const bar = Math.max(0, Math.floor((this.game.songTime * song.bpm / 60 - 4) / 4));
      const sc = SCALES[song.scale];
      const deg = PROGS[sc.parent][bar % 4] + Math.round((1 - u) * 5);
      const midi = scaleDegree(sc.parent, song.key, side === 'left' ? 3 : 4, deg);
      this.audio.playNote(s.inst, midi, this.audio.ctx.currentTime, 0.52);
      this.burst(hitPt, this.stringColor(s), 8, 150);
    }
  }

  activateFever() {
    const G = this.game;
    if (!G.active || G.feverGauge < 100 || G.feverLeft > 0) return false;
    G.feverGauge = 0;
    G.feverLeft = 8.0;
    this.audio.playGameSfx('fever');
    this.feedbackBanner = { text: 'FEVER 狂欢 2×!', color: '#ffc84d', t0: nowS() };
    this.burst({ x: STAGE_W * 0.5, y: STAGE_H * 0.45 }, '#ffc84d', 42, 420);
    this.burst({ x: STAGE_W * 0.5, y: STAGE_H * 0.45 }, '#4ce4f7', 28, 360);
    return true;
  }

  update(t, dt) {
    this.vision.update(t, dt);

    // Update particles (supports buoyant rising fire embers with gentle curl sway!)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) { this.particles.splice(i, 1); continue; }
      const grav = p.gravity !== undefined ? p.gravity : 240;
      p.vy += grav * dt;
      if (p.sway) {
        p.vx += Math.sin(t * p.swayFreq + p.swayPhase) * p.sway * dt;
      }
      p.vx *= p.drag || 0.982;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.pops = this.pops.filter(p => t - p.t0 < p.dur);
    this.ripples = this.ripples.filter(r => t - r.t0 < r.dur);
    this.slashTrails = this.slashTrails.filter(tr => t - tr.t < 0.22);

    // Record glowing fingertip trails
    for (const h of this.vision.hands) {
      if (h.present && h.speed > 180) {
        this.slashTrails.push({
          x0: h.prevTip.x, y0: h.prevTip.y,
          x1: h.tip.x, y1: h.tip.y,
          color: h.tip.x < STAGE_W * 0.5 ? NOTE_META.handL.color : NOTE_META.handR.color,
          t,
        });
      }
    }

    if (this.appMode === 'game') {
      this._updateGame(t, dt);
    } else if (this.appMode === 'studio') {
      this._updateStudio(t, dt);
    }
  }

  _updateGame(t, dt) {
    const G = this.game;
    if (!G.active || G.paused || G.finished || !this.audio.ctx) return;

    const { song, notes, totalDuration } = G.session;
    const spb = 60 / song.bpm;
    const sd = spb / 4; // 16th-note step duration

    G.songTime = this.audio.ctx.currentTime - G.audioT0;
    const currentBeat = G.songTime / spb;
    G.beatPulse = Math.max(0, 1 - ((Math.max(0, currentBeat) % 1) * 3.2));

    // Count-in indicator (beats 0..4)
    if (currentBeat < 4) {
      const n = Math.max(1, Math.ceil(4 - currentBeat));
      if (n !== G.countdownNum && currentBeat >= 0) {
        G.countdownNum = n;
      }
    } else {
      G.countdownNum = 0;
    }

    // Lookahead scheduler for backing rhythm track
    const lookaheadSteps = Math.floor((G.songTime + 0.14) / sd);
    while (G.lastStepScheduled < lookaheadSteps) {
      G.lastStepScheduled++;
      const step = G.lastStepScheduled;
      if (step < 0) continue;
      const stepAudioTime = G.audioT0 + step * sd;
      if (step < 16) {
        // Count-in bar ticks on quarter beats + soft hi-hat pulse
        if (step % 4 === 0) {
          this.audio.playDrum('tick', stepAudioTime, step === 12 ? 0.9 : 0.65, this.audio.sfx);
        } else if (step % 2 === 0) {
          this.audio.playDrum('hat', stepAudioTime, 0.2, this.audio.beat);
        }
      } else {
        const songStep = step - 16;
        const bar = Math.floor(songStep / 16);
        if (bar < song.bars) {
          this.audio.scheduleBeatStep(songStep, stepAudioTime, {
            beatId: song.beat,
            key: song.key,
            scale: song.scale,
            parts: song.backingParts(bar),
            bpm: song.bpm,
            dest: this.audio.beat,
          });
        }
      }
    }

    // Update current section name
    for (const n of notes) {
      if (n.time <= G.songTime + 0.8 && n.section) G.currentSection = n.section;
    }

    // Fever timer + both-palms-open / smile trigger
    if (G.feverLeft > 0) {
      G.feverLeft = Math.max(0, G.feverLeft - dt);
    } else if (G.feverGauge >= 100) {
      const bothPalms = this.vision.hands[0].palmOpen && this.vision.hands[1].palmOpen;
      if (bothPalms || this.vision.face.edges.smileUp) {
        this.activateFever();
      }
    }

    // Continuous facial audio modulation (Mouth Wah + Smile Shimmer + Head Tilt Filter)
    const F = this.vision.face;
    G.tiltFxBoost = Math.max(0, G.tiltFxBoost - dt * 1.4);
    const effectiveTilt = Math.abs(F.metrics.roll) > 0.24 ? F.metrics.roll : G.tiltFxDir * G.tiltFxBoost;
    this.audio.setFaceMod({
      mouth: F.metrics.mouth,
      smile: F.metrics.smile + (G.feverLeft > 0 ? 0.35 : 0),
      tilt: effectiveTilt,
      enableTiltFx: true,
      bpm: song.bpm,
    });

    // 1. Hand String Crossing & Swipe Detection
    this._checkGameHandStrings(t);

    // 2. Facial Feature Triggers
    const A = F.anchors;
    if (F.edges.mouthDown) {
      const hitHold = this._tryStartMouthHold(A.mouthCenter);
      if (!hitHold) this._tryJudgeNote('mouth', A.mouthCenter);
    }
    if (F.edges.browUp) {
      this._tryJudgeNote('brow', A.browCenter);
    }
    if (F.edges.blink) {
      this._tryJudgeNote('blink', A.eyesMid);
    }
    if (F.edges.tiltLeft) {
      G.tiltFxBoost = 0.85; G.tiltFxDir = -1;
      this._tryJudgeNote('tiltL', { x: A.faceCenter.x - 120, y: A.faceCenter.y });
    }
    if (F.edges.tiltRight) {
      G.tiltFxBoost = 0.85; G.tiltFxDir = 1;
      this._tryJudgeNote('tiltR', { x: A.faceCenter.x + 120, y: A.faceCenter.y });
    }

    // 3. Sustained Mouth-Hold Notes (continue while mouth stays open!)
    for (let i = G.activeHolds.length - 1; i >= 0; i--) {
      const h = G.activeHolds[i];
      const note = h.note;
      const endTime = note.time + note.dur;
      const mouthStillOpen = F.active.mouth || F.metrics.mouth > 0.16;

      // Live vowel formant morphing!
      for (const v of h.voices) this.audio.morphVoiceMouth(v, F.metrics.mouth);

      if (mouthStillOpen && G.songTime < endTime) {
        h.acc += dt;
        if (h.acc >= 0.12) {
          h.acc -= 0.12;
          const mult = this.getMultiplier();
          G.score += 35 * mult;
          G.feverGauge = Math.min(100, G.feverGauge + 1.5);
          this.burst(A.mouthCenter, NOTE_META.mouthHold.color, 3, 120);
        }
      } else {
        // Release vocal voice
        for (const v of h.voices) this.audio.releaseVoice(v);
        const completion = clamp((G.songTime - note.time) / Math.max(note.dur, 0.2), 0, 1);
        note.state = 'hit';
        if (completion >= 0.65) {
          this.popText({ x: A.mouthCenter.x, y: A.mouthCenter.y - 36 }, '合唱完成 +150', '#39f09c', 18);
          G.score += 150 * this.getMultiplier();
          this.ripple(A.mouthCenter, '#39f09c', 95, 4);
        }
        G.activeHolds.splice(i, 1);
      }
    }

    // 4. Check for Missed Notes
    for (const n of notes) {
      if (n.state === 'pending' && G.songTime - n.time > WIN_MISS) {
        n.state = 'missed';
        n.judge = 'miss';
        G.counts.miss++;
        G.combo = 0;
        this.audio.playGameSfx('miss');
        const targetPt = this.getNoteTargetPoint(n);
        this.popText(targetPt, 'MISS', '#ff5a5f', 17);
        this.feedbackBanner = { text: 'MISS', color: '#ff5a5f', t0: t };
      }
    }

    // 5. End of Song Check
    if (G.songTime >= totalDuration) {
      G.finished = true;
      G.active = false;
      this.audio.setFx(0, 0, 0);
      for (const h of G.activeHolds) {
        for (const v of h.voices) this.audio.releaseVoice(v);
      }
      G.activeHolds = [];
      if (G.onFinish) G.onFinish(this.getGameSummary());
    }
  }

  _checkGameHandStrings(t) {
    const G = this.game;
    const strings = [G.leftString, G.rightString];

    // Collect active pointers (hands + mouse in sim mode)
    const pointers = [];
    this.vision.hands.forEach((h, idx) => {
      if (!h.present) return;
      const tid = h.trackId || 0;
      pointers.push({ id: `h${idx}-${tid}`, x: h.tip.x, y: h.tip.y, speed: h.speed });
      // Also check middle finger tip (landmark 12) for effortless natural wave-plucks
      if (h.lm && h.lm[12]) {
        pointers.push({ id: `h${idx}-${tid}-m`, x: h.lm[12].x, y: h.lm[12].y, speed: h.speed });
      }
    });
    const m = this.vision.mouse;
    if (this.vision.mode === 'sim' && m.inside) {
      const mSpeed = dist({ x: m.x, y: m.y }, { x: m.px, y: m.py }) * 60;
      pointers.push({ id: 'mouse', x: m.x, y: m.y, speed: mSpeed });
    }

    for (const s of strings) {
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
      const L2 = dx * dx + dy * dy || 1, L = Math.sqrt(L2);

      for (const P of pointers) {
        const d = ((P.x - s.a.x) * dy - (P.y - s.a.y) * dx) / L;
        const up = ((P.x - s.a.x) * dx + (P.y - s.a.y) * dy) / L2;
        const side = d > 0 ? 1 : -1;
        const tr = s.track[P.id];
        const next = { side, d, x: P.x, y: P.y, t };
        s.track[P.id] = next;

        // Method A: Music Maker exact side-crossing sweep
        let crossed = false;
        let hitU = clamp(up, 0.1, 0.9);
        if (tr && t - tr.t < 0.4 && tr.side !== side && Math.abs(d) >= 3 && Math.abs(tr.d) >= 3) {
          const k = tr.d / (tr.d - d);
          const ix = lerp(tr.x, P.x, k), iy = lerp(tr.y, P.y, k);
          const iu = ((ix - s.a.x) * dx + (iy - s.a.y) * dy) / L2;
          if (iu >= -0.08 && iu <= 1.08) {
            crossed = true;
            hitU = clamp(iu, 0.08, 0.92);
          }
        }
        // Method B: Fast energetic swipe inside generous string zone (great for camera latency)
        const fastNear = Math.abs(d) < 62 && up >= -0.05 && up <= 1.05 && P.speed > 680;

        if ((crossed || fastNear) && t - (s.last[P.id] || -9) > 0.14) {
          s.last[P.id] = t;
          this.triggerHandSlash(s.role, hitU);
        }
      }
    }
  }

  _tryStartMouthHold(pt) {
    const G = this.game;
    const { notes } = G.session;
    let best = null, bestAbs = Infinity;
    for (const n of notes) {
      if (n.state !== 'pending' || n.type !== 'mouthHold') continue;
      const err = Math.abs(G.songTime - n.time);
      if (err <= WIN_GOOD && err < bestAbs) {
        best = n;
        bestAbs = err;
      }
    }
    if (!best) return false;
    best.state = 'holding';
    const tid = best.vocalTimbre || this.audio.vocalTimbre || 'angelChoir';
    const T = VOCAL_TIMBRES[tid];
    const isMonoRap = best.inst === 'voices' && T && (T.rapMode === 'beatbox' || T.rapMode === 'scratch' || T.rapMode === 'autotune');
    const playNotes = isMonoRap && best.notes ? best.notes.slice(0, 1) : best.notes;
    const voices = this.audio.playEvent(
      { inst: best.inst, notes: playNotes, vel: best.vel },
      this.audio.ctx.currentTime,
      this.audio.music,
      { held: true, vocalTimbre: tid }
    );
    G.activeHolds.push({ note: best, voices, acc: 0 });
    this._awardHit(best, bestAbs, pt, true);
    return true;
  }

  _tryJudgeNote(type, hitPt) {
    const G = this.game;
    const { notes } = G.session;
    let best = null, bestAbs = Infinity;
    for (const n of notes) {
      if (n.state !== 'pending' || n.type !== type) continue;
      const err = Math.abs(G.songTime - n.time);
      if (err <= WIN_GOOD && err < bestAbs) {
        best = n;
        bestAbs = err;
      }
    }
    if (!best) return false;

    best.state = 'hit';
    const tid = best.vocalTimbre || this.audio.vocalTimbre || 'angelChoir';
    const T = VOCAL_TIMBRES[tid];
    const isMonoRap = best.inst === 'voices' && T && (T.rapMode === 'beatbox' || T.rapMode === 'scratch' || T.rapMode === 'autotune');
    const playNotes = isMonoRap && best.notes ? best.notes.slice(0, 1) : best.notes;
    // Play the musical note via Music Maker's procedural synth!
    this.audio.playEvent(
      { inst: best.inst, notes: playNotes, drum: best.drum, vel: best.vel },
      this.audio.ctx.currentTime,
      this.audio.music,
      best.inst === 'voices' ? { vocalTimbre: tid } : null
    );
    this._awardHit(best, bestAbs, hitPt, false);
    return true;
  }

  _awardHit(note, absErr, pt, isHoldStart) {
    const G = this.game;
    const t = nowS();
    let judge, basePts, col;
    if (absErr <= WIN_PERFECT) {
      judge = 'PERFECT'; basePts = 300; col = '#ffc84d'; G.counts.perfect++;
    } else if (absErr <= WIN_GREAT) {
      judge = 'GREAT'; basePts = 200; col = '#4ce4f7'; G.counts.great++;
    } else {
      judge = 'GOOD'; basePts = 100; col = '#7ef4b8'; G.counts.good++;
    }

    note.judge = judge.toLowerCase();
    G.combo++;
    if (G.combo > G.maxCombo) G.maxCombo = G.combo;
    const mult = this.getMultiplier();
    G.score += basePts * mult;
    if (G.feverLeft <= 0) {
      G.feverGauge = Math.min(100, G.feverGauge + (judge === 'PERFECT' ? 11 : 7));
    }

    const meta = NOTE_META[note.type];
    if (meta.category === 'hand') G.catCounts.handHit++;
    else G.catCounts.faceHit++;

    if (note.type === 'handL') G.featureHits.handL++;
    else if (note.type === 'handR') G.featureHits.handR++;
    else if (note.type === 'mouth' || note.type === 'mouthHold') G.featureHits.mouth++;
    else if (note.type === 'brow') G.featureHits.brow++;
    else if (note.type === 'blink') G.featureHits.blink++;
    else if (note.type === 'tiltL' || note.type === 'tiltR') G.featureHits.tilt++;

    this.burst(pt, meta.color, judge === 'PERFECT' ? 22 : 14, judge === 'PERFECT' ? 310 : 220);
    this.ripple(pt, meta.color, judge === 'PERFECT' ? 86 : 64, judge === 'PERFECT' ? 4 : 2.6);
    this.popText({ x: pt.x, y: pt.y - 24 }, isHoldStart ? '张嘴保持!' : judge, col, judge === 'PERFECT' ? 22 : 18);
    this.feedbackBanner = { text: `${judge}${G.combo >= 3 ? ` · ${G.combo} COMBO` : ''}`, color: col, t0: t };
  }

  getMultiplier() {
    const G = this.game;
    const base = G.combo >= 24 ? 4 : G.combo >= 12 ? 3 : G.combo >= 5 ? 2 : 1;
    return G.feverLeft > 0 ? base * 2 : base;
  }

  getNoteTargetPoint(note) {
    const G = this.game;
    const A = this.vision.face.anchors;
    if (note.type === 'handL' && G.leftString) {
      return {
        x: lerp(G.leftString.a.x, G.leftString.b.x, note.u),
        y: lerp(G.leftString.a.y, G.leftString.b.y, note.u),
      };
    }
    if (note.type === 'handR' && G.rightString) {
      return {
        x: lerp(G.rightString.a.x, G.rightString.b.x, note.u),
        y: lerp(G.rightString.a.y, G.rightString.b.y, note.u),
      };
    }
    if (note.type === 'mouth' || note.type === 'mouthHold') return { ...A.mouthCenter };
    if (note.type === 'brow') return { ...A.browCenter };
    if (note.type === 'blink') return { ...A.eyesMid };
    if (note.type === 'tiltL') return { x: A.faceCenter.x - A.faceRadius * 1.08, y: A.faceCenter.y - 16 };
    if (note.type === 'tiltR') return { x: A.faceCenter.x + A.faceRadius * 1.08, y: A.faceCenter.y - 16 };
    return { x: STAGE_W * 0.5, y: STAGE_H * 0.5 };
  }

  getGameSummary() {
    const G = this.game;
    const total = Math.max(1, G.session.notes.length);
    const hits = G.counts.perfect + G.counts.great + G.counts.good;
    const acc = Math.round((G.counts.perfect * 100 + G.counts.great * 75 + G.counts.good * 45) / total);
    const handAcc = G.catCounts.handTotal ? Math.round((G.catCounts.handHit / G.catCounts.handTotal) * 100) : 100;
    const faceAcc = G.catCounts.faceTotal ? Math.round((G.catCounts.faceHit / G.catCounts.faceTotal) * 100) : 100;

    let rank = 'C';
    if (acc >= 92 && G.counts.miss <= 2) rank = 'S';
    else if (acc >= 80) rank = 'A';
    else if (acc >= 62) rank = 'B';

    // Fun title based on strongest performance
    let badge = '律动新星';
    if (rank === 'S') badge = '颜手交响宗师';
    else if (faceAcc >= handAcc + 12) badge = '表情管理大师';
    else if (handAcc >= faceAcc + 12) badge = '空中弦乐魔术师';
    else if (G.maxCombo >= 15) badge = '连击节拍狂人';

    return {
      song: G.session.song,
      score: Math.round(G.score),
      rank,
      badge,
      accuracy: acc,
      handAcc,
      faceAcc,
      maxCombo: G.maxCombo,
      hits,
      total,
      counts: { ...G.counts },
      featureHits: { ...G.featureHits },
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODE 2: FREE JAM STUDIO (Music Maker Air Strings + Face FX Matrix)
  // ═══════════════════════════════════════════════════════════════════════════
  addStudioString(p, q, inst = null) {
    if (this.studio.strings.length >= 8) return null;
    const s = this._makeString(p, q, { inst: inst || this.studio.selectedInst });
    this.studio.strings.push(s);
    const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    this.burst(mid, this.stringColor(s), 18, 170);
    this.ripple(mid, this.stringColor(s), 70, 3);
    return s;
  }

  clearStudioStrings() {
    this.studio.strings = [];
  }

  resetStudioStrings() {
    this._initStudioStarterStrings();
  }

  pluckStudioString(s, u, vel = 0.78) {
    this.audio.init();
    const n = this.stringZoneCount(s);
    const z = clamp(Math.floor(u * n), 0, n - 1);
    const info = this.stringZoneInfo(s, z);
    const ev = info.drum
      ? { inst: s.inst, drum: info.drum, vel }
      : { inst: s.inst, notes: info.notes, vel };

    const vs = this.audio.playEvent(ev, this.audio.ctx.currentTime, this.audio.music);
    for (const v of vs) {
      if (s.bend) this.audio.bendVoice(v, s.bend, 0.001);
      s.voices.push(v);
    }
    if (s.voices.length > 10) s.voices.splice(0, s.voices.length - 10);
    this.audio.captureEvent(ev, this.settings.quantize);

    const t = nowS();
    s.vib = { amp: 7 + 16 * vel, t0: t, pos: clamp(u, 0.08, 0.92) };
    s.flash = { z, t };
    s.touched = t;
    const p = { x: lerp(s.a.x, s.b.x, u), y: lerp(s.a.y, s.b.y, u) };
    this.burst(p, this.stringColor(s), Math.round(7 + 12 * vel), 120 + 220 * vel);
    this.popText({ x: p.x, y: p.y - 16 }, info.label, this.stringColor(s), 16);
  }

  _notify(msg) {
    if (this.onToast) this.onToast(msg);
  }

  _commitHandPreview(otherHand = null, t = nowS()) {
    const S = this.studio;
    const pv = S.preview;
    if (!pv || pv.source !== 'hands') return;
    S.preview = null;
    if (otherHand && otherHand.pinch) otherHand.intent = 'used';

    // Require deliberate hold duration & both hands still tracked to prevent glitch commits
    const heldDur = t - (pv.startedAt || t);
    if (!otherHand || !otherHand.present || heldDur < 0.20) {
      return;
    }

    const curD = dist(pv.a, pv.b);
    const pA = curD >= 125 ? pv.a : (pv.lastA || pv.a);
    const pB = curD >= 125 ? pv.b : (pv.lastB || pv.b);
    const finalD = dist(pA, pB);

    if (finalD < 125) {
      if (finalD >= 70 && heldDur >= 0.30) {
        this._notify('👐 双手再向两侧拉开一点再松手，即可创建琴弦！');
      }
      return;
    }
    if (S.strings.length >= 8) {
      this._notify('最多同时存在 8 条琴弦，可先清空或将某条弦两端缩拢删除');
      return;
    }
    const created = this.addStudioString(pA, pB);
    if (created) {
      this.pluckStudioString(created, 0.5, 0.56);
      const name = INSTRUMENTS[created.inst]?.name || created.inst;
      this._notify(`✨ 已凌空创建【${name}】琴弦！`);
    }
  }

  _updateStudio(t, dt) {
    const S = this.studio;
    const F = this.vision.face;
    const A = F.anchors;
    const tr = this.audio.transport;

    // 1. Live Facial Audio Modulation (Mouth Wah + Smile Shimmer + Head Tilt DJ Filter)
    this.audio.setFaceMod({
      mouth: S.faceFx.mouthVocal ? F.metrics.mouth : 0,
      smile: S.faceFx.smileShimmer ? F.metrics.smile : 0,
      tilt: S.faceFx.tiltFilter ? F.metrics.roll : 0,
      enableTiltFx: S.faceFx.tiltFilter && !S.fx,
      bpm: tr.bpm,
    });

    // 2. Facial Musical Triggers in Free Jam Studio
    const parent = SCALES[tr.scale]?.parent || 'minor';
    const deg = this.audio.chordDegNow();

    // Mouth Open -> Real-Voice MPC Sampler / Snappy Hip-Hop Chops / Synth Rap / Choir
    if (S.faceFx.mouthVocal) {
      if (F.edges.mouthDown && t - S.lastFaceTrigger.mouth > 0.20) {
        S.lastFaceTrigger.mouth = t;
        this.audio.init();
        const tid = this.audio.vocalTimbre || 'mpcChops';
        const T = VOCAL_TIMBRES[tid] || VOCAL_TIMBRES.mpcChops;

        if (T.rapMode === 'userSample') {
          this.stopStudioVoices();
          const res = this.audio.playNextUserSample({ vel: 0.96, dest: this.audio.music });
          S.activeVocalVoices = res && res.voice ? [res.voice] : [];
          const label = res ? `${res.isCustom ? '🎙️' : '🎤'} ${res.label}` : `${T.icon} ${T.short}`;
          if (!this.faceArFx.mask && !this.faceArFx.flame) {
            this.ripple(A.mouthCenter, T.color, 160, 4.8);
            this.burst(A.mouthCenter, T.color, 24, 320);
          }
          this.popText({ x: A.mouthCenter.x, y: A.mouthCenter.y - 52 }, label, T.color, 25, 1.5);
          if (res && !res.isCustom && !this._samplerHintShown) {
            this._samplerHintShown = true;
            if (this.onToast) this.onToast('🎙️ 还未录制真人采样，暂用内置切克闹（点顶部「🎙️ 采样」录自己声音！）');
          }
        } else if (T.rapMode === 'spoken' && T.clips) {
          // Snappy Hip-Hop MPC Vocal Chops ("要要，切克闹！" / "吆！" / "Check!" / "Yo!")
          this.stopStudioVoices();
          const res = this.audio.playSpokenPack(tid, { vel: 0.96, dest: this.audio.music });
          S.activeVocalVoices = res && res.voice ? [res.voice] : [];
          const lyric = res && res.clip ? `${T.icon} ${res.clip.text}` : `${T.icon} ${T.short}`;
          if (!this.faceArFx.mask && !this.faceArFx.flame) {
            this.ripple(A.mouthCenter, T.color, 155, 4.6);
            this.burst(A.mouthCenter, T.color, 22, 310);
          }
          this.popText({ x: A.mouthCenter.x, y: A.mouthCenter.y - 52 }, lyric, T.color, 25, 1.45);
        } else {
          this.stopStudioVoices();
          const isMono = T.rapMode === 'beatbox' || T.rapMode === 'scratch' || T.rapMode === 'autotune';
          const isPower = tid === 'throatDrone' || tid === 'sub808Voice' || tid === 'rapAdlib';
          const chord = isMono
            ? [scaleDegree(parent, tr.key, 3, deg)]
            : isPower
              ? [0, 4].map(d => scaleDegree(parent, tr.key, 3, deg + d))
              : [0, 2, 4].map(d => scaleDegree(parent, tr.key, 3, deg + d));
          S.activeVocalVoices = this.audio.playEvent(
            { inst: 'voices', notes: chord, vel: 0.78 },
            this.audio.ctx.currentTime,
            this.audio.music,
            { held: true, vocalTimbre: tid }
          );
          const adlibs = ['AYY!!', 'YUH!!', 'SKRRT!!', 'WOAH!!', 'YEAH!!', 'FIRE!!'];
          const popLabel = T.rapMode === 'adlib'
            ? `${T.icon} ${adlibs[Math.floor(Math.random() * adlibs.length)]}`
            : `${T.icon} ${T.short}`;
          if (!this.faceArFx.mask && !this.faceArFx.flame) {
            this.ripple(A.mouthCenter, T.color, 165, 5.2);
            this.ripple(A.mouthCenter, '#ffffff', 110, 3.0);
            this.burst(A.mouthCenter, T.color, 26, 360);
          }
          this.popText({ x: A.mouthCenter.x, y: A.mouthCenter.y - 46 }, popLabel, T.color, 26);
        }
      }
      if (S.activeVocalVoices.length > 0) {
        const isSpoken = S.activeVocalVoices[0]?.rapMode === 'spoken';
        for (const v of S.activeVocalVoices) this.audio.morphVoiceMouth(v, F.metrics.mouth);
        // Let spoken rap bars finish naturally instead of cutting sentences mid-word on mouth close!
        if (!isSpoken && !F.active.mouth && F.metrics.mouth < 0.14) {
          this.stopStudioVoices();
        }
      }
    } else if (S.activeVocalVoices.length > 0) {
      this.stopStudioVoices();
    }

    // Restored Original V1 Rising Fire Embers when flame AR effect is active & mouth is open!
    if (this.faceArFx.flame && F.metrics.mouth > 0.26) {
      const fc = this.flameConfig;
      const sz = clamp(fc.size ?? 1.0, 0.40, 1.80);
      const dens = clamp(fc.particleDensity ?? 1.0, 0, 1.60);
      if (dens > 0 && Math.random() < clamp(0.72 * dens, 0, 1)) {
        const pBase = fc.particleColor || '#ffd447';
        const fBase = fc.flameColor || '#ff4d00';
        const fCols = [fBase, mixHex(fBase, [255, 200, 90], 0.45), pBase, mixHex(pBase, [255, 255, 255], 0.55)];
        const count = Math.max(1, Math.round(2 * dens));
        for (let i = 0; i < count; i++) {
          const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
          const spd = (95 + Math.random() * 190 * F.metrics.mouth) * (0.65 + sz * 0.35);
          this.particles.push({
            x: A.mouthCenter.x + (Math.random() - 0.5) * 26 * sz,
            y: A.mouthCenter.y + (Math.random() - 0.5) * 14,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 65 * sz,
            life: 0.28 + Math.random() * 0.30,
            age: 0,
            color: fCols[Math.floor(Math.random() * fCols.length)],
            size: (3.2 + Math.random() * 3.8) * (0.65 + sz * 0.35),
          });
        }
      }
    }

    // Sizzling red-gold sparks shooting off blazing crimson laser eyes (ZERO purple!)
    if (this.faceArFx.lasers && (F.active.brow || F.active.blink || F.metrics.mouth > 0.30 || Math.random() < 0.35)) {
      const lCols = ['#ff1a00', '#ff5500', '#ffae00', '#ffffff'];
      for (const ip of [A.leftIris, A.rightIris]) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 210;
        this.particles.push({
          x: ip.x + (Math.random() - 0.5) * 8,
          y: ip.y + (Math.random() - 0.5) * 6,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.18 + Math.random() * 0.22,
          age: 0,
          color: lCols[Math.floor(Math.random() * lCols.length)],
          size: 2.4 + Math.random() * 3.4,
        });
      }
    }

    // Eyebrow Raise -> High Bells OR Rap Mode Phonk Cowbell / Brass Hit!
    if (S.faceFx.browBell && F.edges.browUp && t - S.lastFaceTrigger.brow > 0.22) {
      S.lastFaceTrigger.brow = t;
      this.audio.init();
      const rapOn = S.faceFx.rapPack;
      const midi = scaleDegree(parent, tr.key, rapOn ? 4 : 5, deg + [0, 2, 4][Math.floor(Math.random() * 3)]);
      const ev = { inst: rapOn ? 'phonkBell' : 'bells', notes: [midi], vel: rapOn ? 0.88 : 0.78 };
      this.audio.playEvent(ev, this.audio.ctx.currentTime, this.audio.music);
      this.audio.captureEvent(ev, this.settings.quantize);
      this.burst(A.browCenter, rapOn ? '#ff4d6d' : '#ffc84d', 18, 220);
      this.popText({ x: A.browCenter.x, y: A.browCenter.y - 20 }, (rapOn ? '🔔 牛铃 ' : '✨ ') + spell(midi % 12, tr.key, parent), rapOn ? '#ff4d6d' : '#ffc84d', 16);
    }

    // Eye Blink -> Crisp Percussion OR Rap Mode Rapid 32nd Hi-Hat Roll / Clap!
    if (S.faceFx.blinkDrum && F.edges.blink && t - S.lastFaceTrigger.blink > 0.18) {
      S.lastFaceTrigger.blink = t;
      this.audio.init();
      if (S.faceFx.rapPack) {
        const now = this.audio.ctx.currentTime;
        const gap = clamp(60 / Math.max(tr.bpm, 80) / 8, 0.045, 0.09);
        this.audio.playDrum('hat', now, 0.62, this.audio.music);
        this.audio.playDrum('hat', now + gap, 0.5, this.audio.music);
        this.audio.playDrum('clap', now + gap * 2, 0.78, this.audio.music);
        this.ripple(A.eyesMid, '#c084fc', 74, 3);
        this.popText({ x: A.eyesMid.x, y: A.eyesMid.y - 24 }, '⚡ TRAP ROLL', '#c084fc', 15);
      } else {
        const drum = F.edges.winkLeft ? 'ohat' : F.edges.winkRight ? 'clap' : (tr.beat === 'maqsum' ? 'tak' : 'rim');
        const ev = { inst: 'drums', drum, vel: 0.8 };
        this.audio.playEvent(ev, this.audio.ctx.currentTime, this.audio.music);
        this.audio.captureEvent(ev, this.settings.quantize);
        this.ripple(A.eyesMid, '#c084fc', 64, 2.5);
        this.popText({ x: A.eyesMid.x, y: A.eyesMid.y - 24 }, drum.toUpperCase(), '#c084fc', 14);
      }
    }

    // Hip-Hop Head Nod -> Booming 808 Sub Kick Drop!
    if (F.edges.nod && t - S.lastFaceTrigger.nod > 0.34) {
      S.lastFaceTrigger.nod = t;
      this.audio.init();
      const now = this.audio.ctx.currentTime;
      const bassMidi = scaleDegree(parent, tr.key, 1, deg);
      this.audio.playDrum('kick', now, 0.96, this.audio.music);
      this.audio.playNote(S.faceFx.rapPack ? 'subGlide' : 'sub', bassMidi, now, 0.88, this.audio.music, 0.72);
      this.ripple(A.faceCenter, '#38bdf8', A.faceRadius + 75, 4);
      this.popText({ x: A.faceCenter.x, y: A.forehead.y - 18 }, '💥 点头 808!', '#38bdf8', 17);
    }

    // Smile Peak -> Shimmering Harp Arpeggio OR Rap Mode DJ Scratch Hype!
    if (S.faceFx.smileShimmer && F.edges.smileUp && t - S.lastFaceTrigger.smile > 0.9) {
      S.lastFaceTrigger.smile = t;
      this.audio.init();
      if (S.faceFx.rapPack) {
        this.audio.playRapFx('scratch', tr.key, tr.scale);
        this.burst(A.faceCenter, '#ffc84d', 24, 240);
        this.popText({ x: A.faceCenter.x, y: A.faceCenter.y - 84 }, '😎 微笑搓碟!', '#ffc84d', 17);
      } else {
        const arp = [0, 2, 4, 7].map(d => scaleDegree(parent, tr.key, 4, deg + d));
        arp.forEach((m, i) => this.audio.playNote('harp', m, this.audio.ctx.currentTime + i * 0.05, 0.55));
        this.burst(A.faceCenter, '#8ff0c0', 20, 210);
        this.popText({ x: A.faceCenter.x, y: A.faceCenter.y - 80 }, '😊 微笑琶音', '#8ff0c0', 16);
      }
    }

    // 3. Music Maker Two-Hand Stretch-to-Create (guarded by handCreate toggle + strict stability) + Single-Hand Pluck & Bend
    const [h0, h1] = this.vision.hands;
    if (this.vision.mode === 'camera' || (this.vision.mode === 'sim' && !S.mouseDrag)) {
      for (let j = 0; j < 2; j++) {
        const h = this.vision.hands[j];
        // Cleanly cancel active gestures if hand tracking dropped out (never commit ghost strings!)
        if (h.lostDrop) {
          if (h.intent === 'grab' && h.grab) {
            h.grab.s.pull = null;
            h.grab.s.bend = 0;
          }
          if (S.preview && S.preview.source === 'hands') {
            S.preview = null;
          }
          h.intent = null;
          h.drag = null;
          h.grab = null;
          continue;
        }
        if (h.pinchDownEdge) {
          const other = this.vision.hands[1 - j];
          const otherPinching = S.handCreate && other && other.present && other.pinch && other.intent !== 'used' && !other.nearFace;
          if (otherPinching) {
            h.intent = 'free';
          } else {
            const ep = this._nearestEndpoint(h.cursor, 30);
            const body = !ep ? this._nearestBody(h.cursor, 16) : null;
            if (ep) { h.intent = 'drag'; h.drag = ep; }
            else if (body) { h.intent = 'grab'; h.grab = body; }
            else { h.intent = 'free'; }
          }
        }
        if (h.pinchUpEdge) {
          if (h.intent === 'create' && S.preview && S.preview.source === 'hands') {
            this._commitHandPreview(this.vision.hands[1 - j], t);
          } else if (h.intent === 'drag' && h.drag) {
            if (t - h.pinchT >= 0.25 && dist(h.drag.s.a, h.drag.s.b) < 55) {
              S.strings = S.strings.filter(x => x !== h.drag.s);
              this._notify('已删除琴弦');
            }
          } else if (h.intent === 'grab' && h.grab) {
            this._releasePull(h.grab);
          }
          h.intent = null;
          h.drag = null;
          h.grab = null;
        }
      }

      // Two-hand string creation: ONLY when user explicitly enabled handCreate + deliberate dual hold!
      const distinctHands = !(h0.handedness && h1.handedness && h0.handedness === h1.handedness);
      const bothPinchDur = Math.min(t - h0.pinchT, t - h1.pinchT);
      const canStretch = h => h && h.present && h.streak >= 4 && h.pinch && !h.nearFace && (
        !h.intent || h.intent === 'free' || h.intent === 'create'
      );

      if (S.handCreate && distinctHands && canStretch(h0) && canStretch(h1) && bothPinchDur >= 0.25) {
        h0.intent = 'create';
        h1.intent = 'create';
        const a = { ...h0.cursor }, b = { ...h1.cursor };
        const d = dist(a, b);
        if (!S.preview || S.preview.source !== 'hands') {
          S.preview = {
            a, b,
            startedAt: t,
            lastA: d >= 125 ? a : null,
            lastB: d >= 125 ? b : null,
            source: 'hands',
          };
        } else {
          S.preview.a = a;
          S.preview.b = b;
          if (d >= 125) { S.preview.lastA = a; S.preview.lastB = b; }
        }
      } else if (S.preview && S.preview.source === 'hands' && (!S.handCreate || !h0.present || !h0.pinch || !h1.present || !h1.pinch || !distinctHands)) {
        // Silent cancel on dropout/toggle-off — NEVER commit accidental strings on tracking loss!
        S.preview = null;
        if (h0.intent === 'create') h0.intent = null;
        if (h1.intent === 'create') h1.intent = null;
      }

      // Active single-hand drags & bends
      for (const h of this.vision.hands) {
        if (!h.present || !h.pinch) continue;
        if (h.intent === 'drag' && h.drag) {
          h.drag.s[h.drag.end] = { ...h.cursor };
          h.drag.s.touched = t;
        }
        if (h.intent === 'grab' && h.grab) {
          this._pullString(h.grab, h.cursor);
        }
      }
    }

    // Sweep open fingertips (and mouse) across studio strings
    const pointers = [];
    this.vision.hands.forEach((h, idx) => {
      if (h.present && !h.pinch && t - h.lastRelease > 0.22) {
        pointers.push({ id: `sh${idx}-${h.trackId || 0}`, x: h.tip.x, y: h.tip.y });
      }
    });
    const m = this.vision.mouse;
    if (m.inside && !m.down) {
      pointers.push({ id: 'smouse', x: m.x, y: m.y });
    }
    this._sweepStudioStrings(pointers, t);
  }

  _sweepStudioStrings(pointers, t) {
    if (this.studio.preview) return;
    for (const s of this.studio.strings) {
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
      const L2 = dx * dx + dy * dy;
      if (L2 < 10) continue;
      const L = Math.sqrt(L2);
      for (const P of pointers) {
        const d = ((P.x - s.a.x) * dy - (P.y - s.a.y) * dx) / L;
        if (Math.abs(d) < 3) continue;
        const side = d > 0 ? 1 : -1;
        const tr = s.track[P.id];
        const next = { side, d, x: P.x, y: P.y, t };
        s.track[P.id] = next;
        if (!tr || t - tr.t > 0.4 || tr.side === side || t - s.born < 0.3) continue;
        const k = tr.d / (tr.d - d);
        const ix = lerp(tr.x, P.x, k), iy = lerp(tr.y, P.y, k);
        const u = ((ix - s.a.x) * dx + (iy - s.a.y) * dy) / L2;
        if (u < 0 || u > 1) continue;
        if (t - (s.last[P.id] || -9) < 0.11) continue;
        s.last[P.id] = t;
        const speed = Math.hypot(P.x - tr.x, P.y - tr.y) / Math.max(t - tr.t, 0.008);
        this.pluckStudioString(s, u, clamp(0.35 + speed / 2500, 0.35, 1));
      }
    }
  }

  _nearestEndpoint(p, r) {
    let best = null, bd = r;
    for (const s of this.studio.strings) {
      for (const end of ['a', 'b']) {
        const d = dist(p, s[end]);
        if (d < bd) { bd = d; best = { s, end }; }
      }
    }
    return best;
  }

  _nearestBody(p, r) {
    let best = null, bd = r;
    for (const s of this.studio.strings) {
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, L2 = dx * dx + dy * dy || 1;
      const u = ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / L2;
      if (u < 0.08 || u > 0.92) continue;
      const d = Math.hypot(p.x - (s.a.x + dx * u), p.y - (s.a.y + dy * u));
      if (d < bd) { bd = d; best = { s, u }; }
    }
    return best;
  }

  _pullString(g, p) {
    const s = g.s, dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, L = Math.hypot(dx, dy) || 1;
    const d = clamp(((p.x - s.a.x) * dy - (p.y - s.a.y) * dx) / L, -85, 85);
    s.pull = { u: g.u, d };
    const up = (dx / L) > 0 ? -1 : 1;
    s.bend = Math.abs(d) < 8 ? 0 : up * (d / 85) * 200;
    for (const v of s.voices) this.audio.bendVoice(v, s.bend);
  }

  _releasePull(g) {
    const s = g.s, pl = s.pull;
    s.pull = null;
    const d = pl ? Math.abs(pl.d) : 0;
    s.bend = 0;
    for (const v of s.voices) this.audio.bendVoice(v, 0);
    if (d >= 16) {
      this.pluckStudioString(s, g.u, clamp(0.45 + d / 85 * 0.55, 0.45, 1));
    }
  }

  // Mouse interaction handlers for Free Jam Studio (draw / move / bend strings)
  onStudioPointerDown(p) {
    if (this.appMode !== 'studio') return;
    this.audio.init();
    const ep = this._nearestEndpoint(p, 18);
    if (ep) { this.studio.mouseDrag = { type: 'end', ep }; return; }
    const body = this._nearestBody(p, 10);
    if (body) { this.studio.mouseDrag = { type: 'grab', g: body }; return; }
    this.studio.mouseDrag = { type: 'new', from: { ...p } };
  }

  onStudioPointerMove(p) {
    const d = this.studio.mouseDrag;
    if (!d) return;
    if (d.type === 'new' && dist(p, d.from) > 14) {
      this.studio.preview = { a: d.from, b: { ...p }, source: 'mouse' };
    } else if (d.type === 'end') {
      d.ep.s[d.ep.end] = { ...p };
    } else if (d.type === 'grab') {
      this._pullString(d.g, p);
    }
  }

  onStudioPointerUp() {
    const d = this.studio.mouseDrag;
    this.studio.mouseDrag = null;
    if (!d) return;
    if (d.type === 'new') {
      const pv = this.studio.preview;
      this.studio.preview = null;
      if (pv && dist(pv.a, pv.b) >= 75) {
        const s = this.addStudioString(pv.a, pv.b);
        if (s) this.pluckStudioString(s, 0.5, 0.55);
      }
    } else if (d.type === 'end') {
      if (dist(d.ep.s.a, d.ep.s.b) < 50) {
        this.studio.strings = this.studio.strings.filter(x => x !== d.ep.s);
      }
    } else if (d.type === 'grab') {
      this._releasePull(d.g);
    }
  }

  // ── Video + Audio Performance Recorder (Canvas + Web Audio MediaStream) ──
  toggleRecording(canvasEl, onFinished) {
    if (this.rec.active) {
      this.rec.active = false;
      try { this.rec.mr.stop(); } catch (_) {}
      return false;
    }
    this.audio.init();
    const vStream = canvasEl.captureStream(30);
    const aTracks = this.audio.recDest ? this.audio.recDest.stream.getAudioTracks() : [];
    const combined = new MediaStream([...vStream.getVideoTracks(), ...aTracks]);
    const mimes = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mimeType = mimes.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
    const mr = new MediaRecorder(combined, mimeType ? { mimeType } : undefined);
    this.rec.chunks = [];
    this.rec.mr = mr;
    this.rec.t0 = nowS();
    this.rec.active = true;

    mr.ondataavailable = e => { if (e.data && e.data.size > 0) this.rec.chunks.push(e.data); };
    mr.onstop = () => {
      this.rec.active = false;
      if (this.rec.url) URL.revokeObjectURL(this.rec.url);
      this.rec.blob = new Blob(this.rec.chunks, { type: mimeType || 'video/webm' });
      this.rec.url = URL.createObjectURL(this.rec.blob);
      if (onFinished) onFinished(this.rec.url, this.rec.blob);
    };
    mr.start(250);
    return true;
  }
}
