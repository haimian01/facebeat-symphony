// ═══════════════════════════════════════════════════════════════════════════════
// FaceBeat Symphony — Canvas 2D AR Stage & Holographic Rhythm Renderer
// Combines Music Maker's Fourier standing-wave glowing strings & hand skeletons
// with live AR facial reticles (mouth vocal ring, brow starlight, eye pulse,
// head-tilt arc), approach note choreography, and FFT audio-reactive backdrop.
// ═══════════════════════════════════════════════════════════════════════════════

import { INSTRUMENTS, clamp, lerp } from './audio-engine.js';
import {
  STAGE_W, STAGE_H, HAND_BONES,
  FACE_OVAL_IDX, LIP_OUTER_IDX, LIP_INNER_IDX, LEFT_EYE_IDX, RIGHT_EYE_IDX,
  LEFT_BROW_IDX, RIGHT_BROW_IDX,
} from './vision-tracker.js';
import { NOTE_META } from './songs.js';
import { APPROACH_TIME } from './game-engine.js';
import { AR3DEngine } from './ar-3d.js?v=crown3';

const IVORY = '#fbf6e9';
const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Avenir Next", system-ui, sans-serif';

function hexA(hex, a) {
  const clean = (hex || '#ffffff').replace('#', '');
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a, 0, 1)})`;
}

function mixHexA(hex, targetRgb, t, a = 1) {
  const clean = (hex || '#ff4d00').replace('#', '');
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const R = Math.round(r + (targetRgb[0] - r) * t);
  const G = Math.round(g + (targetRgb[1] - g) * t);
  const B = Math.round(b + (targetRgb[2] - b) * t);
  return `rgba(${R},${G},${B},${clamp(a, 0, 1)})`;
}

export class StageRenderer {
  constructor(canvas, engine) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.engine = engine;

    // Offscreen low-res buffer for silky zero-lag face-masked skin smoothing
    this._skinCv = document.createElement('canvas');
    this._skinCv.width = 320;
    this._skinCv.height = 180;
    this._skinCtx = this._skinCv.getContext('2d');

    // Street Arcade Rap Stage FX state (smooth mouth-reactive wave envelope + comic halftone pattern)
    this._arcadeWaveEnv = 0;
    this._arcadeHalftone = null;
    this._knitPattern = null;
    // Real-time Three.js WebGL2 PBR 3D AR engine (mask, bucket hat, chrome shades, gold crown & Cuban chains)
    this.ar3d = new AR3DEngine();
    // Fluid volumetric mouth fire puffs (organic rising/billowing fire simulation)
    this._flamePuffs = [];

    // Ambient celestial art texture (softly blended into non-camera stage)
    this.ambientArt = new Image();
    this.ambientReady = false;
    this.ambientArt.onload = () => { this.ambientReady = true; };
    this.ambientArt.src = './assets/hero-banner.jpg';

    // Ambient drifting celestial stardust motes
    this._motes = Array.from({ length: 42 }, (_, i) => ({
      x: ((i * 197.3) % 1) * STAGE_W,
      y: ((i * 83.7) % 1) * STAGE_H * 0.82,
      r: 1.2 + (i % 4) * 0.95,
      sp: 8 + (i % 5) * 4.5,
      phase: i * 0.9,
      col: ['#4ce4f7', '#ffc84d', '#c084fc', '#63f5b2'][i % 4],
    }));
  }

  label(text, x, y, size, color, align = 'center', weight = 600, outline = true) {
    const g = this.g;
    g.font = `${weight} ${size}px ${FONT}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    if (outline) {
      g.lineWidth = Math.max(3, size * 0.22);
      g.strokeStyle = 'rgba(5,7,12,0.88)';
      g.lineJoin = 'round';
      g.strokeText(text, x, y);
    }
    g.fillStyle = color;
    g.fillText(text, x, y);
  }

  drawStar(x, y, outerR, innerR, points = 4, rot = 0) {
    const g = this.g;
    g.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = rot + (i * Math.PI) / points;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
  }

  rrect(x, y, w, h, r) {
    const g = this.g;
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, r);
    else g.rect(x, y, w, h);
  }

  render(t, dt) {
    const g = this.g;
    const E = this.engine;
    const spec = E.audio.getSpectrumLevel();

    g.clearRect(0, 0, STAGE_W, STAGE_H);
    this._drawBackdrop(t, spec);
    this._drawSpectrumFooter(spec);

    // Face AR overlay (camera mesh OR procedural cyber-avatar in sim mode)
    this._drawFaceAR(t, dt, spec);

    if (E.appMode === 'game') {
      this._drawGameStage(t, spec);
    } else if (E.appMode === 'studio') {
      this._drawStudioStage(t);
    }

    this._drawSlashTrails(t);
    this._drawRipples(t);
    this._drawParticles();
    this._drawHands(t);
    this._drawPops(t);

    if (E.appMode === 'game') {
      this._drawGameHUD(t);
    } else if (E.appMode === 'studio') {
      this._drawStudioHUD(t);
    }

    // Live sensor telemetry bar (bottom-left) whenever playing or jamming
    if (E.appMode === 'game' || E.appMode === 'studio') {
      this._drawSensorMeters(t);
    }
  }

  _drawBackdrop(t, spec) {
    const g = this.g;
    const E = this.engine;
    const V = E.vision;
    const v = V.video;
    const fever = E.appMode === 'game' && E.game.feverLeft > 0;
    const pulse = E.appMode === 'game' ? E.game.beatPulse : spec.bass;

    if (V.mode === 'camera' && v && v.readyState >= 2) {
      const f = V.videoFit();
      this._drawCameraWithBeauty(v, f, V.face, t);

      // Studio dark tint + cinema vignette
      g.fillStyle = `rgba(6, 9, 16, ${E.settings.dim})`;
      g.fillRect(0, 0, STAGE_W, STAGE_H);
      const vig = g.createRadialGradient(STAGE_W * 0.5, STAGE_H * 0.45, STAGE_H * 0.28, STAGE_W * 0.5, STAGE_H * 0.5, STAGE_W * 0.66);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(4,6,12,0.56)');
      g.fillStyle = vig;
      g.fillRect(0, 0, STAGE_W, STAGE_H);
    } else {
      // Celestial cyber acoustic concert stage for Simulation / Menu mode
      const gr = g.createLinearGradient(0, 0, 0, STAGE_H);
      gr.addColorStop(0, '#050814');
      gr.addColorStop(0.52, '#0a1126');
      gr.addColorStop(1, '#100b20');
      g.fillStyle = gr;
      g.fillRect(0, 0, STAGE_W, STAGE_H);

      // Subtle atmospheric ambient artwork layer (soft luminous rings in deep space)
      if (this.ambientReady) {
        g.save();
        g.globalAlpha = 0.16 + spec.energy * 0.06;
        g.drawImage(this.ambientArt, 0, 0, STAGE_W, STAGE_H);
        g.restore();
        const veil = g.createRadialGradient(STAGE_W * 0.5, STAGE_H * 0.44, 60, STAGE_W * 0.5, STAGE_H * 0.5, STAGE_W * 0.62);
        veil.addColorStop(0, 'rgba(7, 11, 24, 0.55)');
        veil.addColorStop(0.65, 'rgba(6, 9, 20, 0.72)');
        veil.addColorStop(1, 'rgba(4, 6, 14, 0.94)');
        g.fillStyle = veil;
        g.fillRect(0, 0, STAGE_W, STAGE_H);
      }

      // Soft volumetric concert aurora spotlight shafts from top corners
      g.save();
      g.globalCompositeOperation = 'lighter';
      const beamA = 0.06 + pulse * 0.05;
      const beamL = g.createLinearGradient(160, 0, STAGE_W * 0.46, STAGE_H * 0.78);
      beamL.addColorStop(0, fever ? `rgba(255,200,77,${beamA * 1.5})` : `rgba(76,228,247,${beamA})`);
      beamL.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = beamL;
      g.beginPath();
      g.moveTo(40, 0); g.lineTo(340, 0); g.lineTo(STAGE_W * 0.62, STAGE_H); g.lineTo(140, STAGE_H);
      g.closePath(); g.fill();

      const beamR = g.createLinearGradient(STAGE_W - 160, 0, STAGE_W * 0.54, STAGE_H * 0.78);
      beamR.addColorStop(0, fever ? `rgba(255,100,139,${beamA * 1.4})` : `rgba(192,132,252,${beamA})`);
      beamR.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = beamR;
      g.beginPath();
      g.moveTo(STAGE_W - 340, 0); g.lineTo(STAGE_W - 40, 0); g.lineTo(STAGE_W - 140, STAGE_H); g.lineTo(STAGE_W * 0.38, STAGE_H);
      g.closePath(); g.fill();

      // Ambient beat-reactive radial sanctuary glow behind center stage
      const auraR = 270 + pulse * 120 + spec.energy * 100;
      const aura = g.createRadialGradient(STAGE_W * 0.5, STAGE_H * 0.44, 15, STAGE_W * 0.5, STAGE_H * 0.44, auraR);
      aura.addColorStop(0, fever ? 'rgba(255,200,77,0.24)' : 'rgba(76,228,247,0.16)');
      aura.addColorStop(0.55, fever ? 'rgba(255,100,139,0.12)' : 'rgba(192,132,252,0.08)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = aura;
      g.fillRect(0, 0, STAGE_W, STAGE_H);
      g.restore();

      // Subtle perspective synth grid & concentric acoustic reflection rings at floor
      g.save();
      g.strokeStyle = fever ? 'rgba(255,200,77,0.13)' : 'rgba(76,228,247,0.075)';
      g.lineWidth = 1;
      const horizonY = STAGE_H * 0.68;
      g.beginPath();
      for (let i = 0; i <= 8; i++) {
        const p = Math.pow(i / 8, 1.7);
        const y = lerp(horizonY, STAGE_H, p);
        g.moveTo(0, y);
        g.lineTo(STAGE_W, y);
      }
      for (let k = -8; k <= 8; k++) {
        const bx = STAGE_W * 0.5 + k * 140;
        const tx = STAGE_W * 0.5 + k * 38;
        g.moveTo(tx, horizonY);
        g.lineTo(bx, STAGE_H);
      }
      g.stroke();

      // Concentric glossy stage floor ellipses
      for (let r = 1; r <= 3; r++) {
        g.strokeStyle = hexA(fever ? '#ffc84d' : '#4ce4f7', 0.14 - r * 0.03 + pulse * 0.04);
        g.lineWidth = 1.4;
        g.beginPath();
        g.ellipse(STAGE_W * 0.5, STAGE_H * 0.80, 150 * r + pulse * 14, 24 * r, 0, 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();

      // Floating celestial stardust bokeh motes
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (const mo of this._motes) {
        const y = ((mo.y - t * mo.sp) % (STAGE_H * 0.84) + STAGE_H * 0.84) % (STAGE_H * 0.84);
        const x = mo.x + Math.sin(t * 0.7 + mo.phase) * 18;
        const tw = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.8 + mo.phase));
        g.fillStyle = hexA(mo.col, tw * 0.45);
        g.beginPath();
        g.arc(x, y, mo.r + pulse * 0.8, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }

    // Fever rainbow edge frame pulse
    if (fever) {
      const k = 0.25 + 0.2 * Math.sin(t * 10);
      g.save();
      g.strokeStyle = `rgba(255, 200, 77, ${k + 0.35})`;
      g.lineWidth = 10;
      g.strokeRect(5, 5, STAGE_W - 10, STAGE_H - 10);
      g.restore();
    }
  }

  _drawSpectrumFooter(spec) {
    if (!spec.bins || !spec.bins.length) return;
    const g = this.g;
    const count = 48;
    const barW = STAGE_W / count;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i++) {
      const val = spec.bins[i + 1] / 255;
      const h = val * 74;
      if (h < 2) continue;
      const hue = 185 + (i / count) * 140;
      g.fillStyle = `hsla(${hue}, 92%, 62%, ${0.14 + val * 0.24})`;
      g.fillRect(i * barW + 3, STAGE_H - h, barW - 6, h);
    }
    g.restore();
  }

  // ── Real-Time Face-Masked Beauty Engine (Skin Smoothing + Ring Light + Blush + Eye Sparkle + MV LUTs) ──
  _drawCameraWithBeauty(v, f, F, t) {
    const g = this.g;
    const B = this.engine.beauty;
    const lutFilters = {
      none: '',
      mvClean: 'contrast(1.05) saturate(1.06)',
      warmSunset: 'contrast(1.06) saturate(1.18) sepia(0.14)',
      cyberNeon: 'contrast(1.12) saturate(1.24) hue-rotate(-6deg)',
      vhs90s: 'contrast(1.08) saturate(0.92) sepia(0.22)',
    };
    const brightF = B.brighten > 0.01 ? `brightness(${(1 + B.brighten * 0.16).toFixed(3)}) ` : '';
    const baseFilter = (brightF + (lutFilters[B.lut] || '')).trim() || 'none';

    // 1. Base crisp mirrored camera frame
    g.save();
    try { g.filter = baseFilter; } catch (_) {}
    g.translate(STAGE_W, 0);
    g.scale(-1, 1);
    g.drawImage(v, f.ox, f.oy, f.vw * f.sc, f.vh * f.sc);
    try { g.filter = 'none'; } catch (_) {}
    g.restore();

    // 2. Face-Masked Bilateral-Style Skin Smoothing (smooths skin while keeping eyes, glasses & lips sharp!)
    if (B.smooth > 0.02 && F.present && F.lm) {
      const sc = this._skinCtx;
      const sw = this._skinCv.width, sh = this._skinCv.height;
      const sx = sw / STAGE_W, sy = sh / STAGE_H;
      sc.save();
      sc.clearRect(0, 0, sw, sh);
      const blurPx = (1.8 + B.smooth * 3.8).toFixed(2);
      try {
        sc.filter = `blur(${blurPx}px) brightness(${(1.02 + B.brighten * 0.08).toFixed(3)}) saturate(${(1.0 + B.rosy * 0.12).toFixed(2)})`;
      } catch (_) {}
      sc.translate(sw, 0);
      sc.scale(-1, 1);
      sc.drawImage(v, f.ox * sx, f.oy * sy, f.vw * f.sc * sx, f.vh * f.sc * sy);
      try { sc.filter = 'none'; } catch (_) {}
      sc.restore();

      const tracePoly = indices => {
        indices.forEach((idx, i) => {
          const p = F.lm[idx];
          if (!p) return;
          if (i === 0) g.moveTo(p.x, p.y);
          else g.lineTo(p.x, p.y);
        });
        g.closePath();
      };

      g.save();
      g.beginPath();
      // Face oval outer path minus sharp eye & lip cutouts (evenodd rule!)
      tracePoly(FACE_OVAL_IDX);
      tracePoly(LEFT_EYE_IDX);
      tracePoly(RIGHT_EYE_IDX);
      tracePoly(LIP_OUTER_IDX);
      g.clip('evenodd');
      g.globalAlpha = clamp(B.smooth * 0.64, 0, 0.72);
      g.drawImage(this._skinCv, 0, 0, STAGE_W, STAGE_H);
      g.restore();
    }

    // 3. Soft Studio Ring-Light Face Illumination (lifts shadows naturally)
    if (B.brighten > 0.02 && F.present) {
      const A = F.anchors;
      g.save();
      g.globalCompositeOperation = 'screen';
      const rl = g.createRadialGradient(A.faceCenter.x, A.faceCenter.y - A.faceRadius * 0.12, A.faceRadius * 0.1, A.faceCenter.x, A.faceCenter.y, A.faceRadius * 1.38);
      rl.addColorStop(0, `rgba(255, 246, 240, ${(B.brighten * 0.18).toFixed(3)})`);
      rl.addColorStop(0.65, `rgba(240, 246, 255, ${(B.brighten * 0.08).toFixed(3)})`);
      rl.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rl;
      g.beginPath();
      g.arc(A.faceCenter.x, A.faceCenter.y, A.faceRadius * 1.4, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // 4. Natural Rosy Cheek Blush + Subtle Healthy Lip Tint
    if (B.rosy > 0.02 && F.present) {
      const A = F.anchors;
      const br = A.faceRadius * 0.34;
      g.save();
      g.globalCompositeOperation = 'soft-light';
      for (const cp of [A.leftCheek, A.rightCheek]) {
        const bg = g.createRadialGradient(cp.x, cp.y, 2, cp.x, cp.y, br);
        bg.addColorStop(0, `rgba(255, 118, 138, ${(B.rosy * 0.42).toFixed(3)})`);
        bg.addColorStop(1, 'rgba(255, 118, 138, 0)');
        g.fillStyle = bg;
        g.beginPath(); g.arc(cp.x, cp.y, br, 0, Math.PI * 2); g.fill();
      }
      if (F.lm) {
        g.beginPath();
        LIP_OUTER_IDX.forEach((idx, i) => {
          const p = F.lm[idx];
          if (!p) return;
          if (i === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
        });
        g.closePath();
        g.fillStyle = `rgba(235, 88, 118, ${(B.rosy * 0.24).toFixed(3)})`;
        g.fill();
      }
      g.restore();
    }

    // 5. Studio Ring-Light Iris Catchlight Sparkles (exact 478-point iris centers!)
    if (B.eyeGlow > 0.02 && F.present && !F.active.blink) {
      const A = F.anchors;
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (const ip of [A.leftIris, A.rightIris]) {
        const r = clamp(A.interEye * 0.055, 2.5, 6);
        const cg = g.createRadialGradient(ip.x - r * 0.35, ip.y - r * 0.4, 0.5, ip.x, ip.y, r * 2.1);
        cg.addColorStop(0, `rgba(255, 255, 255, ${(B.eyeGlow * 0.65).toFixed(3)})`);
        cg.addColorStop(0.5, `rgba(190, 240, 255, ${(B.eyeGlow * 0.22).toFixed(3)})`);
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = cg;
        g.beginPath(); g.arc(ip.x, ip.y, r * 2.1, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }

    // 6. Optional MV Color LUT Atmospheric Overlay
    if (B.lut === 'warmSunset') {
      g.save();
      g.globalCompositeOperation = 'soft-light';
      const wg = g.createLinearGradient(0, 0, STAGE_W, STAGE_H);
      wg.addColorStop(0, 'rgba(255, 165, 85, 0.24)');
      wg.addColorStop(1, 'rgba(180, 65, 130, 0.22)');
      g.fillStyle = wg; g.fillRect(0, 0, STAGE_W, STAGE_H);
      g.restore();
    } else if (B.lut === 'cyberNeon') {
      g.save();
      g.globalCompositeOperation = 'screen';
      const cg = g.createLinearGradient(0, 0, STAGE_W, 0);
      cg.addColorStop(0, 'rgba(40, 210, 255, 0.14)');
      cg.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
      cg.addColorStop(1, 'rgba(255, 55, 150, 0.16)');
      g.fillStyle = cg; g.fillRect(0, 0, STAGE_W, STAGE_H);
      g.restore();
    } else if (B.lut === 'vhs90s') {
      g.save();
      g.fillStyle = 'rgba(255, 255, 255, 0.03)';
      for (let y = (Math.floor(t * 24) % 4); y < STAGE_H; y += 4) {
        g.fillRect(0, y, STAGE_W, 1);
      }
      g.restore();
    }
  }

  // ── AR Facial Mesh / Virtual Cyber Face + Hip-Hop AR Props + 5-Sense Gameplay Reticles ──
  _drawFaceAR(t, dt, spec) {
    const g = this.g;
    const E = this.engine;
    const V = E.vision;
    const F = V.face;
    if (!F.present) return;

    const A = F.anchors;
    const m = F.metrics;
    const fx = E.faceArFx;

    // 1. Optional Holographic Face Mesh (camera) OR Virtual Cyber Avatar (simulation)
    if (V.mode === 'camera' && F.lm && fx.mesh) {
      const drawLoop = (indices, close, stroke, width) => {
        g.beginPath();
        indices.forEach((idx, i) => {
          const p = F.lm[idx];
          if (!p) return;
          if (i === 0) g.moveTo(p.x, p.y);
          else g.lineTo(p.x, p.y);
        });
        if (close) g.closePath();
        g.strokeStyle = stroke;
        g.lineWidth = width;
        g.stroke();
      };
      drawLoop(FACE_OVAL_IDX, true, 'rgba(130, 225, 255, 0.22)', 1.4);
      drawLoop(LIP_OUTER_IDX, true, hexA(NOTE_META.mouth.color, 0.34 + m.mouth * 0.55), 1.8);
      drawLoop(LEFT_BROW_IDX, false, hexA(NOTE_META.brow.color, 0.4 + m.brow * 0.6), 2.2);
      drawLoop(RIGHT_BROW_IDX, false, hexA(NOTE_META.brow.color, 0.4 + m.brow * 0.6), 2.2);
      drawLoop(LEFT_EYE_IDX, true, hexA(NOTE_META.blink.color, 0.34 + m.blink * 0.55), 1.6);
      drawLoop(RIGHT_EYE_IDX, true, hexA(NOTE_META.blink.color, 0.34 + m.blink * 0.55), 1.6);
    } else if (V.mode === 'sim') {
      this._drawVirtualCyberFace(t, F, spec);
    }

    // 2. Stackable Beat-Reactive Hip-Hop AR Face Effects!
    this._drawRapperFaceFX(t, dt, F, spec);

    // 3. AR Functional Reticles (full targets in Game mode; clean reactive-only sonic FX in Studio mode)
    if (E.appMode !== 'game' && E.appMode !== 'studio') return;
    const isGame = E.appMode === 'game';

    // Mouth Sonic Vocal Ring (subtle clean vocal pulse in Studio when neither flame nor arcade is active)
    if (isGame) {
      const mr = 24 + m.mouth * 26 + spec.mid * 8;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = hexA(NOTE_META.mouth.color, F.active.mouth ? 0.92 : 0.36);
      g.lineWidth = F.active.mouth ? 3.2 : 1.8;
      g.beginPath();
      g.arc(A.mouthCenter.x, A.mouthCenter.y, mr, 0, Math.PI * 2);
      g.stroke();
      if (F.active.mouth) {
        g.fillStyle = hexA(NOTE_META.mouth.color, 0.16);
        g.fill();
      }
      g.restore();
    } else if (F.active.mouth && !fx.flame && !fx.arcade && !fx.mask) {
      // Clean soft dual sonic pulse rings around mouth (zero radial stick lines!)
      const intensity = clamp(m.mouth, 0.25, 1);
      const baseR = 44 + intensity * 48 + spec.mid * 20;
      g.save();
      g.globalCompositeOperation = 'screen';
      for (let rIdx = 0; rIdx < 2; rIdx++) {
        const ph = (t * 2.0 + rIdx * 0.5) % 1;
        const rr = baseR * (0.65 + ph * 0.95);
        g.strokeStyle = hexA(rIdx === 0 ? '#63f5b2' : '#4ce4f7', (1 - ph) * 0.58);
        g.lineWidth = 3.4 * (1 - ph * 0.6);
        g.beginPath(); g.arc(A.mouthCenter.x, A.mouthCenter.y, rr, 0, Math.PI * 2); g.stroke();
      }
      g.restore();
    }

    // Brow Starlight Arc
    if (isGame || F.active.brow) {
      const browGlow = F.active.brow ? 0.95 : 0.34;
      g.save();
      g.strokeStyle = hexA(NOTE_META.brow.color, browGlow);
      g.lineWidth = F.active.brow ? 3 : 1.6;
      g.beginPath();
      g.arc(A.browCenter.x, A.browCenter.y + 24, 48, -Math.PI * 0.78, -Math.PI * 0.22);
      g.stroke();
      this.drawStar(A.browCenter.x, A.browCenter.y - 4, F.active.brow ? 13 : 7, F.active.brow ? 5 : 3, 4, t * 1.4);
      g.fillStyle = hexA(NOTE_META.brow.color, browGlow);
      g.fill();
      g.restore();
    }

    // Eye Pulse Reticles (skip in Studio whenever eyewear, arcade stage, street mask or lasers are equipped!)
    if (isGame || (F.active.blink && !fx.shades && !fx.speedShades && !fx.lasers && !fx.arcade && !fx.mask)) {
      for (const eyePt of [A.leftEye, A.rightEye]) {
        g.save();
        g.strokeStyle = hexA(NOTE_META.blink.color, F.active.blink ? 0.95 : 0.32);
        g.lineWidth = F.active.blink ? 3 : 1.4;
        g.beginPath();
        g.arc(eyePt.x, eyePt.y, F.active.blink ? 22 : 17, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
    }

    // Head Tilt Arc (shown prominently when tilting)
    if (Math.abs(m.roll) > 0.16) {
      const dir = m.roll > 0 ? 1 : -1;
      const strength = clamp((Math.abs(m.roll) - 0.16) / 0.6, 0, 1);
      g.save();
      g.strokeStyle = hexA('#ff964f', 0.35 + strength * 0.6);
      g.lineWidth = 3.5;
      g.beginPath();
      const startA = dir > 0 ? -0.45 : Math.PI - 0.45;
      const endA = dir > 0 ? 0.45 : Math.PI + 0.45;
      g.arc(A.faceCenter.x, A.faceCenter.y, A.faceRadius + 24, startA, endA);
      g.stroke();
      const lx = A.faceCenter.x + dir * (A.faceRadius + 62);
      this.label(dir < 0 ? 'DARK ECHO' : 'THIN ECHO', lx, A.faceCenter.y, 12, '#ff964f', 'center', 700);
      g.restore();
    }
  }

  // ── Stackable Beat-Reactive Hip-Hop AR Face Effects ──
  _drawRapperFaceFX(t, dt, F, spec) {
    const g = this.g;
    const fx = this.engine.faceArFx;
    const A = F.anchors;
    const m = F.metrics;
    const roll = A.rollRad || 0;
    const ie = A.interEye || 110;
    const fr = A.faceRadius || 132;
    const bass = spec.bass || 0;

    // ── REAL-TIME NATIVE WEBGL2 PBR 3D AR + 3D GRILLZ + 3D PERSPECTIVE LASER EYES (6-DOF!) ──
    const use3D = !!(this.ar3d && this.ar3d.ready);
    const use3DFlame = !!(use3D && this.ar3d.fireReady);
    this.engine.has3DFlame = false; // Mouth flame restored to classic crisp V1 neon upward flame tongues!

    // PASS A: True 3D PBR Curved Horseshoe Grillz (Chrome or 24K Gold) clipped strictly inside real inner lips!
    if (use3D && (fx.visor || fx.goldGrillz) && (m.mouth > 0.05 || m.smile > 0.14)) {
      if (this.ar3d.renderGrillz(t, F, fx, spec)) {
        const mw = Math.max(A.mouthWidth || 72, 54);
        const mh = clamp(A.mouthHeight || 20, 10, 62);
        g.save();
        g.beginPath();
        if (F.lm && F.lm.length > 415) {
          // Exact real-time MediaPipe inner-lip aperture clip (real lips naturally overlap the 3D metal teeth!)
          LIP_INNER_IDX.forEach((idx, i) => {
            const p = F.lm[idx];
            if (i === 0) g.moveTo(p.x, p.y);
            else g.lineTo(p.x, p.y);
          });
          g.closePath();
        } else {
          // Sim-mode smooth curved mouth aperture clip (preserves canvas DPR transform!)
          g.ellipse(A.mouthCenter.x, A.mouthCenter.y, mw * 0.46, Math.max(10, mh * 0.62), roll, 0, Math.PI * 2);
        }
        g.clip();
        g.drawImage(this.ar3d.domElement, 0, 0, STAGE_W, STAGE_H);

        // Soft upper-lip interior cast shadow so 3D chrome/gold teeth sit naturally tucked beneath the real lip!
        const shY0 = A.mouthCenter.y - mh * 0.58;
        const shY1 = A.mouthCenter.y - mh * 0.08;
        const lipShadow = g.createLinearGradient(0, shY0, 0, shY1);
        lipShadow.addColorStop(0, 'rgba(12, 4, 6, 0.52)');
        lipShadow.addColorStop(1, 'rgba(12, 4, 6, 0)');
        g.fillStyle = lipShadow;
        g.fillRect(A.mouthCenter.x - mw * 0.65, shY0 - 6, mw * 1.3, (shY1 - shY0) + 8);
        g.restore();

        // Crisp subtle specular star glints gleaming off the 3D canines
        const isGold = !!fx.goldGrillz;
        g.save();
        g.translate(A.mouthCenter.x, A.mouthCenter.y - mh * 0.08);
        g.rotate(roll);
        g.globalCompositeOperation = 'lighter';
        for (const k of [-1, 1]) {
          const pulseS = 0.5 + 0.5 * Math.sin(t * 7.5 + k * 2.1);
          const starR = (9 + pulseS * 11) * clamp(0.65 + m.mouth * 0.55, 0.65, 1.25);
          this.drawStar(k * mw * 0.24, -mh * 0.04, starR, 1.8, 4, 0);
          g.fillStyle = isGold ? (k < 0 ? '#fff7cc' : '#ffd24d') : (k < 0 ? '#ffffff' : '#c8f0ff');
          g.fill();
        }
        g.restore();
      }
    }

    // PASS B: 3D PBR Headwear (with Invisible Head/Neck Occluder!), Shades, Crown, Chain & 3D Laser Eyes
    if (use3D && this.ar3d.render(t, F, fx, spec, {
      maskConfig: this.engine.maskConfig,
      crownConfig: this.engine.crownConfig,
      flameConfig: this.engine.flameConfig,
    })) {
      g.drawImage(this.ar3d.domElement, 0, 0, STAGE_W, STAGE_H);
    }

    // 2D Fallbacks ONLY while Three.js initializes (~100ms) or if WebGL is unavailable
    if (!use3D && fx.mask) {
      this._drawStreetMask(t, F, spec);
    }

    // 1. 👑 嘻哈皇冠 (2D fallback only)
    if (!use3D && fx.crown) {
      // Floating holographic 3D golden crown above forehead
      const hoverY = Math.sin(t * 3.4) * 6 - bass * 14;
      const cw = ie * 1.62, ch = ie * 0.80;
      g.save();
      g.translate(A.forehead.x, A.forehead.y - ch * 0.62 + hoverY);
      g.rotate(roll);
      g.shadowColor = '#ffc84d';
      g.shadowBlur = 18 + bass * 14;
      const cGrad = g.createLinearGradient(-cw * 0.5, -ch * 0.5, cw * 0.5, ch * 0.5);
      cGrad.addColorStop(0, '#ffe896');
      cGrad.addColorStop(0.45, '#ffc84d');
      cGrad.addColorStop(1, '#ff8e3c');
      g.fillStyle = cGrad;
      g.strokeStyle = '#fff6d6';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(-cw * 0.46, ch * 0.35);
      g.lineTo(-cw * 0.54, -ch * 0.28);
      g.lineTo(-cw * 0.22, ch * 0.04);
      g.lineTo(0, -ch * 0.54);
      g.lineTo(cw * 0.22, ch * 0.04);
      g.lineTo(cw * 0.54, -ch * 0.28);
      g.lineTo(cw * 0.46, ch * 0.35);
      g.closePath();
      g.fill();
      g.stroke();

      // Crown jewels
      const gems = [
        { x: 0, y: -ch * 0.12, r: 6.5, col: '#4ce4f7' },
        { x: -cw * 0.26, y: ch * 0.12, r: 4.8, col: '#ff4d6d' },
        { x: cw * 0.26, y: ch * 0.12, r: 4.8, col: '#ff4d6d' },
      ];
      for (const gm of gems) {
        g.fillStyle = gm.col;
        g.beginPath(); g.arc(gm.x, gm.y, gm.r, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(gm.x - 1.5, gm.y - 1.5, gm.r * 0.36, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }

    // 2. ⛓️ 黄金大链 (2D fallback only)
    if (!use3D && fx.chain) {
      const bounce = bass * 10;
      const neckY = A.chin.y + fr * 0.16 + bounce;
      const span = fr * 1.12;
      g.save();
      g.translate(A.chin.x, neckY);
      g.rotate(roll * 0.45);

      // Interlocking gold Cuban links along a draped catenary curve
      const links = 15;
      for (let i = 0; i <= links; i++) {
        const u = i / links;
        const lx = lerp(-span, span, u);
        const sag = Math.sin(u * Math.PI) * (fr * 0.40);
        const ang = Math.atan2(Math.cos(u * Math.PI) * (fr * 0.40) * Math.PI, span * 2);
        g.save();
        g.translate(lx, sag);
        g.rotate(ang);
        const lg = g.createLinearGradient(-10, -6, 10, 6);
        lg.addColorStop(0, '#fff2b2');
        lg.addColorStop(0.5, '#f5b027');
        lg.addColorStop(1, '#9e6208');
        g.fillStyle = lg;
        g.strokeStyle = '#ffe999';
        g.lineWidth = 1.6;
        this.rrect(-12, -7, 24, 14, 6);
        g.fill(); g.stroke();
        g.fillStyle = 'rgba(20, 12, 4, 0.55)';
        this.rrect(-5, -2.5, 10, 5, 2.5); g.fill();
        g.restore();
      }

      // Iced-out hexagonal "$" Hip-Hop pendant at bottom center (bolder iced-out presence!)
      const py = fr * 0.40 + 18;
      const pr = clamp(fr * 0.27, 26, 40) + bass * 6;
      g.save();
      g.translate(0, py);
      g.shadowColor = '#ffc84d';
      g.shadowBlur = 18;
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const px = Math.cos(a) * pr, qy = Math.sin(a) * pr;
        if (i === 0) g.moveTo(px, qy); else g.lineTo(px, qy);
      }
      g.closePath();
      const pg = g.createRadialGradient(-4, -6, 3, 0, 0, pr);
      pg.addColorStop(0, '#fff7cc');
      pg.addColorStop(0.55, '#ffc84d');
      pg.addColorStop(1, '#b86f09');
      g.fillStyle = pg; g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 2.2; g.stroke();
      this.label('$', 0, 2, Math.round(pr * 1.15), '#140c02', 'center', 900, false);
      // Twinkling diamond sparkle on medallion rim
      const spA = t * 2.6;
      this.drawStar(Math.cos(spA) * pr * 0.85, Math.sin(spA) * pr * 0.85, 8, 2.5, 4, t * 5);
      g.fillStyle = '#ffffff'; g.fill();
      g.restore();

      g.restore();
    }

    // 3A. 🕶️ 荆棘铬镜 (2D fallback only)
    if (!use3D && fx.shades) {
      const u = ie;
      const yawShift = (m.yaw || 0) * u * 0.08;
      g.save();
      g.translate(A.eyesMid.x + yawShift, A.eyesMid.y + u * 0.02);
      g.rotate(roll);

      // 3D Liquid-Chrome metallic reflection gradient (sky highlight -> dark chrome horizon -> silver bounce)
      const chromeGrad = g.createLinearGradient(0, -u * 0.56, 0, u * 0.44);
      chromeGrad.addColorStop(0.00, '#ffffff');
      chromeGrad.addColorStop(0.18, '#dce4ef');
      chromeGrad.addColorStop(0.42, '#4c5667');
      chromeGrad.addColorStop(0.54, '#141923');
      chromeGrad.addColorStop(0.76, '#aebbc9');
      chromeGrad.addColorStop(0.92, '#f1f6fd');
      chromeGrad.addColorStop(1.00, '#8d99aa');

      // Sculpted outer spiked liquid-chrome frame silhouette (with realistic face drop shadow)
      const traceOuterHalf = s => {
        g.moveTo(0, -u * 0.10);
        g.bezierCurveTo(s * u * 0.22, -u * 0.22, s * u * 0.68, -u * 0.30, s * u * 1.12, -u * 0.44);
        // Swept-back cyber wing chrome blade spikes (3 layered thorns!)
        g.lineTo(s * u * 1.46, -u * 0.54);
        g.quadraticCurveTo(s * u * 1.32, -u * 0.33, s * u * 1.24, -u * 0.23);
        g.lineTo(s * u * 1.42, -u * 0.16);
        g.quadraticCurveTo(s * u * 1.28, -u * 0.02, s * u * 1.17, u * 0.05);
        g.lineTo(s * u * 1.30, u * 0.17);
        g.bezierCurveTo(s * u * 1.06, u * 0.34, s * u * 0.62, u * 0.45, s * u * 0.25, u * 0.29);
        g.quadraticCurveTo(s * u * 0.11, u * 0.10, 0, u * 0.14);
      };

      g.save();
      g.shadowColor = 'rgba(0, 0, 0, 0.62)';
      g.shadowBlur = 16;
      g.shadowOffsetY = 6;
      g.fillStyle = chromeGrad;
      g.beginPath();
      traceOuterHalf(-1);
      traceOuterHalf(1);
      g.fill();
      g.restore();

      // Crisp dark gunmetal contour + liquid-silver specular edge bevel
      g.strokeStyle = '#0c1018';
      g.lineWidth = 2.0;
      g.beginPath();
      traceOuterHalf(-1);
      traceOuterHalf(1);
      g.stroke();

      // Razor specular top chrome glint along upper wing blades
      for (const s of [-1, 1]) {
        g.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(s * u * 0.14, -u * 0.14);
        g.bezierCurveTo(s * u * 0.56, -u * 0.26, s * u * 1.02, -u * 0.38, s * u * 1.40, -u * 0.50);
        g.stroke();

        // Sculpted chrome temple rib detail lines
        g.strokeStyle = 'rgba(18, 22, 32, 0.72)';
        g.lineWidth = 1.3;
        g.beginPath();
        g.moveTo(s * u * 1.12, -u * 0.34);
        g.lineTo(s * u * 1.34, -u * 0.43);
        g.moveTo(s * u * 1.10, -u * 0.10);
        g.lineTo(s * u * 1.32, -u * 0.14);
        g.stroke();
      }

      // Sculpted center bridge chrome X-bevel catchlight
      g.fillStyle = 'rgba(255, 255, 255, 0.82)';
      g.beginPath();
      g.moveTo(0, -u * 0.08);
      g.lineTo(u * 0.09, u * 0.01);
      g.lineTo(0, u * 0.09);
      g.lineTo(-u * 0.09, u * 0.01);
      g.closePath();
      g.fill();

      // Deep Smoked Obsidian-Crimson Tinted Wraparound Lenses
      for (const s of [-1, 1]) {
        g.save();
        g.beginPath();
        g.moveTo(s * u * 0.14, -u * 0.01);
        g.bezierCurveTo(s * u * 0.42, -u * 0.21, s * u * 0.84, -u * 0.28, s * u * 1.14, -u * 0.35);
        g.bezierCurveTo(s * u * 1.18, -u * 0.02, s * u * 0.96, u * 0.30, s * u * 0.54, u * 0.32);
        g.bezierCurveTo(s * u * 0.30, u * 0.31, s * u * 0.15, u * 0.17, s * u * 0.14, -u * 0.01);
        g.closePath();

        const lGrad = g.createLinearGradient(s * u * 0.15, -u * 0.32, s * u * 1.05, u * 0.32);
        lGrad.addColorStop(0.0, 'rgba(14, 6, 10, 0.90)');
        lGrad.addColorStop(0.42, 'rgba(84, 14, 24, 0.80)');
        lGrad.addColorStop(0.74, 'rgba(32, 8, 14, 0.88)');
        lGrad.addColorStop(1.0, 'rgba(10, 6, 10, 0.94)');
        g.fillStyle = lGrad;
        g.fill();

        // Recessed inner chrome rim bevel
        g.strokeStyle = 'rgba(22, 26, 36, 0.92)';
        g.lineWidth = 2.4;
        g.stroke();

        // Clipped curved studio gloss & liquid-chrome sheen sweep
        g.clip();
        // Crisp curved upper glass highlight
        const topGlint = g.createLinearGradient(0, -u * 0.34, 0, -u * 0.05);
        topGlint.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
        topGlint.addColorStop(1, 'rgba(255, 255, 255, 0)');
        g.fillStyle = topGlint;
        g.beginPath();
        g.ellipse(s * u * 0.68, -u * 0.22, u * 0.44, u * 0.13, s * -0.18, 0, Math.PI * 2);
        g.fill();

        // Clean animated silver light sweep across tinted glass
        const sweepU = ((t * 0.48) % 1.6) - 0.3;
        const sx = s * lerp(0.05, 1.25, sweepU) * u;
        g.fillStyle = 'rgba(255, 255, 255, 0.20)';
        g.beginPath();
        g.moveTo(sx, -u * 0.5);
        g.lineTo(sx + u * 0.16, -u * 0.5);
        g.lineTo(sx - u * 0.10, u * 0.5);
        g.lineTo(sx - u * 0.26, u * 0.5);
        g.closePath();
        g.fill();
        g.restore();

        // Sharp chrome inner claw/fang accents gripping the lower lens rim (signature Y2K thorn detail!)
        g.fillStyle = '#e5edf7';
        g.strokeStyle = '#151a24';
        g.lineWidth = 1.1;
        const fangs = [
          { bx: 0.42, by: 0.33, tx: 0.48, ty: 0.17 },
          { bx: 0.72, by: 0.29, tx: 0.74, ty: 0.14 },
          { bx: 0.98, by: 0.12, tx: 0.94, ty: -0.02 },
        ];
        for (const fg of fangs) {
          g.beginPath();
          g.moveTo(s * u * (fg.bx - 0.055), u * fg.by);
          g.lineTo(s * u * fg.tx, u * fg.ty);
          g.lineTo(s * u * (fg.bx + 0.055), u * (fg.by - 0.02));
          g.closePath();
          g.fill();
          g.stroke();
        }
      }
      g.restore();
    }

    // 3B. 🥽 疾速银镜 (2D fallback only)
    if (!use3D && fx.speedShades) {
      const u = ie;
      const yawShift = (m.yaw || 0) * u * 0.08;
      g.save();
      g.translate(A.eyesMid.x + yawShift, A.eyesMid.y + u * 0.02);
      g.rotate(roll);

      // Thick sculptural brushed satin-silver metallic gradient
      const silverGrad = g.createLinearGradient(0, -u * 0.40, 0, u * 0.42);
      silverGrad.addColorStop(0.00, '#f8fbff');
      silverGrad.addColorStop(0.22, '#d5dfec');
      silverGrad.addColorStop(0.48, '#8d99ac');
      silverGrad.addColorStop(0.68, '#535e70');
      silverGrad.addColorStop(0.88, '#cad4e3');
      silverGrad.addColorStop(1.00, '#eff5fd');

      const traceSpeedHalf = s => {
        g.moveTo(0, -u * 0.11);
        g.bezierCurveTo(s * u * 0.34, -u * 0.20, s * u * 0.88, -u * 0.36, s * u * 1.30, -u * 0.32);
        // Thick aerodynamic wraparound temple arm curving sleekly around cheekbones
        g.bezierCurveTo(s * u * 1.44, -u * 0.26, s * u * 1.42, u * 0.06, s * u * 1.16, u * 0.24);
        g.bezierCurveTo(s * u * 0.86, u * 0.42, s * u * 0.40, u * 0.43, s * u * 0.20, u * 0.23);
        g.quadraticCurveTo(s * u * 0.10, u * 0.07, 0, u * 0.09);
      };

      // Cast realistic soft shadow onto bridge & cheeks
      g.save();
      g.shadowColor = 'rgba(0, 0, 0, 0.56)';
      g.shadowBlur = 15;
      g.shadowOffsetY = 7;
      g.fillStyle = silverGrad;
      g.beginPath();
      traceSpeedHalf(-1);
      traceSpeedHalf(1);
      g.fill();
      g.restore();

      // Subtle dark metallic contour & 3D molded contour crease along brow/temple
      g.strokeStyle = 'rgba(26, 33, 46, 0.72)';
      g.lineWidth = 1.6;
      g.beginPath();
      traceSpeedHalf(-1);
      traceSpeedHalf(1);
      g.stroke();

      for (const s of [-1, 1]) {
        // Sculpted 3D top specular highlight ridge
        g.strokeStyle = 'rgba(255, 255, 255, 0.90)';
        g.lineWidth = 2.4;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(s * u * 0.10, -u * 0.11);
        g.bezierCurveTo(s * u * 0.48, -u * 0.21, s * u * 0.94, -u * 0.32, s * u * 1.28, -u * 0.28);
        g.stroke();

        // Aerodynamic sculpted side temple groove
        g.strokeStyle = 'rgba(65, 76, 94, 0.58)';
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(s * u * 1.24, -u * 0.16);
        g.quadraticCurveTo(s * u * 1.32, u * 0.02, s * u * 1.14, u * 0.16);
        g.stroke();

        // Deep glossy jet-black aerodynamic speed lens
        g.save();
        g.beginPath();
        g.moveTo(s * u * 0.16, -u * 0.01);
        g.bezierCurveTo(s * u * 0.42, -u * 0.16, s * u * 0.84, -u * 0.25, s * u * 1.14, -u * 0.18);
        g.bezierCurveTo(s * u * 1.19, u * 0.04, s * u * 0.92, u * 0.28, s * u * 0.52, u * 0.30);
        g.bezierCurveTo(s * u * 0.28, u * 0.30, s * u * 0.15, u * 0.16, s * u * 0.16, -u * 0.01);
        g.closePath();

        const blk = g.createLinearGradient(s * u * 0.2, -u * 0.26, s * u * 1.0, u * 0.30);
        blk.addColorStop(0.0, 'rgba(10, 13, 20, 0.95)');
        blk.addColorStop(0.45, 'rgba(30, 36, 48, 0.91)');
        blk.addColorStop(1.0, 'rgba(6, 8, 14, 0.97)');
        g.fillStyle = blk;
        g.fill();

        // Inner dark housing bevel shadow
        g.strokeStyle = 'rgba(0, 0, 0, 0.78)';
        g.lineWidth = 2.5;
        g.stroke();

        g.clip();
        // Curved studio sky specular reflection arc
        const sky = g.createLinearGradient(0, -u * 0.25, 0, u * 0.05);
        sky.addColorStop(0, 'rgba(235, 245, 255, 0.34)');
        sky.addColorStop(1, 'rgba(235, 245, 255, 0)');
        g.fillStyle = sky;
        g.beginPath();
        g.ellipse(s * u * 0.66, -u * 0.14, u * 0.42, u * 0.12, s * -0.14, 0, Math.PI * 2);
        g.fill();

        // Animated liquid sheen
        const swp = ((t * 0.42) % 1.8) - 0.4;
        const sx = s * lerp(0.08, 1.20, swp) * u;
        g.fillStyle = 'rgba(255, 255, 255, 0.18)';
        g.beginPath();
        g.moveTo(sx, -u * 0.4);
        g.lineTo(sx + u * 0.14, -u * 0.4);
        g.lineTo(sx - u * 0.08, u * 0.4);
        g.lineTo(sx - u * 0.22, u * 0.4);
        g.closePath();
        g.fill();
        g.restore();
      }
      g.restore();
    }

    // 4. 🔥 烈焰电眼 (Pure Blazing Crimson-Red / Molten Gold / White-Hot Cinema Laser Eyes — ZERO PURPLE!)
    if (fx.lasers) {
      const surge = clamp(
        0.70 + bass * 0.65 + (F.active.brow ? 0.55 : 0) + (F.active.mouth ? 0.48 : 0) + (F.active.blink ? 0.35 : 0),
        0.70, 1.65
      );
      const firingBeams = F.active.brow || m.mouth > 0.24 || bass > 0.32 || F.active.blink;

      g.save();
      g.globalCompositeOperation = 'lighter';

      for (let idx = 0; idx < 2; idx++) {
        const ip = idx === 0 ? A.leftIris : A.rightIris;
        const sideDir = idx === 0 ? -1 : 1;

        // 1) Crisp incandescent iris ignition (tight fiery crimson-orange-white — NO muddy purple halo!)
        const coreR = (13 + bass * 10) * Math.min(surge, 1.25);
        const ig = g.createRadialGradient(ip.x, ip.y, 1, ip.x, ip.y, coreR * 2.1);
        ig.addColorStop(0.00, '#ffffff');
        ig.addColorStop(0.24, '#fff2ad');
        ig.addColorStop(0.50, 'rgba(255, 68, 0, 0.88)');
        ig.addColorStop(0.80, 'rgba(215, 8, 0, 0.34)');
        ig.addColorStop(1.00, 'rgba(180, 0, 0, 0)');
        g.fillStyle = ig;
        g.beginPath(); g.arc(ip.x, ip.y, coreR * 2.1, 0, Math.PI * 2); g.fill();

        // 2) Crisp eye pupil anamorphic catchlight (compact when 3D perspective beams are active so 3D beams shine!)
        g.save();
        g.translate(ip.x, ip.y);
        g.rotate(roll);

        const streakLen = ie * (use3DFlame ? (0.42 + surge * 0.24) : (0.95 + surge * 0.85));
        // Outer scarlet blade
        const sgOuter = g.createLinearGradient(-streakLen, 0, streakLen, 0);
        sgOuter.addColorStop(0, 'rgba(255, 16, 0, 0)');
        sgOuter.addColorStop(0.35, 'rgba(255, 32, 0, 0.65)');
        sgOuter.addColorStop(0.50, 'rgba(255, 110, 0, 0.92)');
        sgOuter.addColorStop(0.65, 'rgba(255, 32, 0, 0.65)');
        sgOuter.addColorStop(1, 'rgba(255, 16, 0, 0)');
        g.strokeStyle = sgOuter;
        g.lineWidth = (use3DFlame ? 4.2 : 6.5) + bass * 3;
        g.beginPath(); g.moveTo(-streakLen, 0); g.lineTo(streakLen, 0); g.stroke();

        // Razor-thin blazing white-gold inner flare filament
        const coreLen = streakLen * 0.62;
        const sgCore = g.createLinearGradient(-coreLen, 0, coreLen, 0);
        sgCore.addColorStop(0, 'rgba(255, 230, 120, 0)');
        sgCore.addColorStop(0.5, '#ffffff');
        sgCore.addColorStop(1, 'rgba(255, 230, 120, 0)');
        g.strokeStyle = sgCore;
        g.lineWidth = 2.0;
        g.beginPath(); g.moveTo(-coreLen, 0); g.lineTo(coreLen, 0); g.stroke();

        // Sharp 4-point diamond starburst glint right on pupil (pure white + fiery gold, NO round blob!)
        const vLen = (use3DFlame ? 14 : 18) + surge * (use3DFlame ? 12 : 18);
        g.fillStyle = 'rgba(255, 195, 70, 0.78)';
        g.beginPath();
        g.moveTo(-streakLen * 0.42, 0); g.lineTo(0, -3.2); g.lineTo(streakLen * 0.42, 0); g.lineTo(0, 3.2);
        g.closePath(); g.fill();
        g.beginPath();
        g.moveTo(0, -vLen); g.lineTo(3.0, 0); g.lineTo(0, vLen); g.lineTo(-3.0, 0);
        g.closePath(); g.fill();

        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(0, 0, 5.0 + bass * 2.4, 0, Math.PI * 2); g.fill();
        g.restore();

        // 3) 2D fallback laser beams ONLY if WebGL2 3D perspective laser beams are unavailable!
        if (!use3DFlame && firingBeams) {
          // +0.38 rad from +PI/2 points down-left (left eye); -0.38 rad points down-right (right eye)
          const spread = -sideDir * (0.36 + Math.sin(t * 12 + idx) * 0.03);
          const beamAng = roll + Math.PI * 0.5 + spread;
          const beamLen = 300 + surge * 220;
          const bx = ip.x + Math.cos(beamAng) * beamLen;
          const by = ip.y + Math.sin(beamAng) * beamLen;

          const bOuter = g.createLinearGradient(ip.x, ip.y, bx, by);
          bOuter.addColorStop(0, 'rgba(255, 22, 0, 0.72)');
          bOuter.addColorStop(0.55, 'rgba(235, 10, 0, 0.36)');
          bOuter.addColorStop(1, 'rgba(200, 0, 0, 0)');
          g.strokeStyle = bOuter;
          g.lineWidth = 22 + bass * 16;
          g.lineCap = 'round';
          g.beginPath(); g.moveTo(ip.x, ip.y); g.lineTo(bx, by); g.stroke();

          const bMid = g.createLinearGradient(ip.x, ip.y, bx, by);
          bMid.addColorStop(0, 'rgba(255, 130, 15, 0.95)');
          bMid.addColorStop(0.5, 'rgba(255, 32, 0, 0.82)');
          bMid.addColorStop(1, 'rgba(255, 0, 0, 0)');
          g.strokeStyle = bMid;
          g.lineWidth = 8.5 + bass * 6;
          g.beginPath(); g.moveTo(ip.x, ip.y); g.lineTo(bx, by); g.stroke();

          const bCore = g.createLinearGradient(ip.x, ip.y, bx, by);
          bCore.addColorStop(0, '#ffffff');
          bCore.addColorStop(0.42, 'rgba(255, 238, 165, 0.92)');
          bCore.addColorStop(1, 'rgba(255, 140, 20, 0)');
          g.strokeStyle = bCore;
          g.lineWidth = 3.0 + bass * 2.2;
          g.beginPath(); g.moveTo(ip.x, ip.y); g.lineTo(bx, by); g.stroke();
        }
      }

      // Fiery molten-gold & crimson electric crackle across brows when raising brows (ZERO purple!)
      if (F.active.brow || m.brow > 0.34) {
        const x0 = A.leftEye.x - 32, x1 = A.rightEye.x + 32, by = A.browCenter.y;
        const pts = [];
        for (let k = 0; k <= 10; k++) {
          pts.push({
            x: lerp(x0, x1, k / 10),
            y: by + (k === 0 || k === 10 ? 0 : Math.sin(t * 52 + k * 2.7) * 16),
          });
        }
        g.strokeStyle = 'rgba(255, 45, 0, 0.85)';
        g.lineWidth = 6;
        g.beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.stroke();

        g.strokeStyle = '#fff0a8';
        g.lineWidth = 2.2;
        g.beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.stroke();
      }
      g.restore();
    }

    // 5. 🔥 喷火说唱 (Restored Original V1 Crisp Neon Flame Tongues + Mouth Glow!)
    if (fx.flame) {
      this._drawMouthFlame(t, dt || 0.016, F, spec);
    }

    // 6. 💎 铬银牙套 (2D fallback ONLY if WebGL2 3D PBR Grillz are unavailable)
    if (!use3D && fx.visor) {
      // Sculpted Y2K Liquid-Chrome Star Grillz + Diamond Glints when smiling or opening mouth!
      if (m.mouth > 0.08 || m.smile > 0.16) {
        const mw = Math.max(A.mouthWidth || 74, 64);
        const mh = clamp(A.mouthHeight || 20, 14, 56);
        g.save();
        g.translate(A.mouthCenter.x, A.mouthCenter.y - mh * 0.16);
        g.rotate(roll);

        const teeth = 6;
        const archW = mw * 0.86;
        const tw = archW / teeth;
        const th = clamp(mw * 0.19, 12, 22);
        const grillGrad = g.createLinearGradient(0, -th * 0.5, 0, th * 0.6);
        grillGrad.addColorStop(0.00, '#ffffff');
        grillGrad.addColorStop(0.30, '#cfd9e6');
        grillGrad.addColorStop(0.56, '#566275');
        grillGrad.addColorStop(0.82, '#e2ebf7');
        grillGrad.addColorStop(1.00, '#8d99ad');

        for (let i = 0; i < teeth; i++) {
          const tx = -archW * 0.5 + i * tw + tw * 0.06;
          const archDrop = Math.pow((i - (teeth - 1) * 0.5) / 2.6, 2) * 3.5;
          g.fillStyle = grillGrad;
          g.strokeStyle = '#141923';
          g.lineWidth = 1.4;
          this.rrect(tx, -th * 0.45 + archDrop, tw * 0.88, th, [3, 3, 5, 5]);
          g.fill();
          g.stroke();

          // Cute engraved Y2K metallic star on center-side chrome grillz teeth!
          if (i === 1 || i === 4) {
            this.drawStar(tx + tw * 0.44, archDrop + th * 0.05, tw * 0.24, tw * 0.10, 5, 0);
            g.fillStyle = '#181f2c';
            g.fill();
          }
        }

        // Clean crisp 4-point upright diamond lens-flare glints gleaming off the chrome grillz!
        g.globalCompositeOperation = 'lighter';
        for (let k = -1; k <= 1; k += 2) {
          const pulseS = 0.5 + 0.5 * Math.sin(t * 10 + k * 1.8);
          const gx = k * (archW * 0.30);
          const gy = -th * 0.12;
          const starR = (14 + pulseS * 16) * (0.85 + m.mouth * 0.45);
          this.drawStar(gx, gy, starR, 2.2, 4, 0);
          g.fillStyle = k < 0 ? '#ffffff' : '#ffe896';
          g.fill();
        }
        g.restore();
      }
    }

    // 7. 🕹️ 街机说唱舞台套装 (Arcade Rap Stage: Magenta Semi-Trans Goggles + Lemon Lightning Crown + Reactive Cheek/Mouth Jagged Wave + Comic Gold Chain)
    if (fx.arcade) {
      this._drawArcadeRapStage(t, F, spec);
    }
  }

  // ── 🔥 嘴部火焰 (Restored Original V1 Crisp Neon Upward Flame Tongues + User Size & Color Controls!) ──
  _drawMouthFlame(t, dt, F, spec) {
    const g = this.g;
    const fx = this.engine.faceArFx;
    const A = F.anchors;
    const m = F.metrics;
    const roll = A.rollRad || 0;
    if (!fx.flame || m.mouth <= 0.20) return;

    const fCfg = this.engine.flameConfig || { size: 1.0, flameColor: '#ff4d00' };
    const sz = clamp(fCfg.size ?? 1.0, 0.40, 1.80);
    const fHex = fCfg.flameColor || '#ff4d00';
    const intensity = clamp((m.mouth - 0.18) / 0.72, 0, 1);
    const mc = A.mouthCenter;

    g.save();
    g.globalCompositeOperation = 'lighter';

    // 1) Warm fiery radial glow halo right around the open mouth (exact original V1 feel!)
    const haloR = (44 + intensity * 65) * sz;
    const fg = g.createRadialGradient(mc.x, mc.y, 6, mc.x, mc.y, haloR);
    fg.addColorStop(0.00, mixHexA(fHex, [255, 250, 200], 0.76, 0.58 * intensity));
    fg.addColorStop(0.42, mixHexA(fHex, [255, 190, 90], 0.32, 0.42 * intensity));
    fg.addColorStop(1.00, mixHexA(fHex, [0, 0, 0], 0.15, 0));
    g.fillStyle = fg;
    g.beginPath();
    g.arc(mc.x, mc.y, haloR, 0, Math.PI * 2);
    g.fill();

    // 2) 5 stylized roaring neon flame tongues fanning cleanly upward from mouth (exact original V1!)
    const c0 = mixHexA(fHex, [255, 255, 230], 0.76, 1.0);
    const c1 = mixHexA(fHex, [255, 200, 95], 0.34, 0.96);
    const c2 = mixHexA(fHex, [0, 0, 0], 0.05, 0.0);
    const wMul = 0.55 + sz * 0.45;
    for (let i = -2; i <= 2; i++) {
      const ang = -Math.PI * 0.5 + roll + i * 0.36 + Math.sin(t * 22 + i) * 0.10;
      const flLen = (34 + intensity * 68) * (1 - Math.abs(i) * 0.16) * sz;
      const ox = mc.x + i * 7 * wMul;
      const oy = mc.y;
      const tipX = mc.x + Math.cos(ang) * flLen;
      const tipY = mc.y + Math.sin(ang) * flLen;
      const grad = g.createLinearGradient(ox, oy, tipX, tipY);
      grad.addColorStop(0.00, c0);
      grad.addColorStop(0.45, c1);
      grad.addColorStop(1.00, c2);
      g.strokeStyle = grad;
      g.lineWidth = (11 - Math.abs(i) * 1.6) * (0.5 + intensity * 0.6) * wMul;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(ox, oy);
      g.quadraticCurveTo(
        (mc.x + tipX) * 0.5 + Math.sin(t * 28 + i * 2) * 10 * sz,
        (mc.y + tipY) * 0.5,
        tipX, tipY
      );
      g.stroke();
    }

    g.restore();
  }

  // ── Cached Cream Ribbed Knit Texture for Streetwear Balaclava Mask ──
  _getKnitPattern() {
    if (this._knitPattern) return this._knitPattern;
    const tile = document.createElement('canvas');
    tile.width = 8;
    tile.height = 10;
    const c = tile.getContext('2d');
    // Subtle vertical knit rib groove + soft highlight ridge
    c.fillStyle = 'rgba(115, 106, 92, 0.14)';
    c.fillRect(0, 0, 2, 10);
    c.fillStyle = 'rgba(255, 253, 248, 0.20)';
    c.fillRect(3, 0, 2, 10);
    // Tiny knit V-stitch horizontal rhythm
    c.strokeStyle = 'rgba(105, 96, 82, 0.12)';
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(1, 3); c.lineTo(4, 5.5); c.lineTo(7, 3);
    c.moveTo(1, 8); c.lineTo(4, 10.5); c.lineTo(7, 8);
    c.stroke();
    this._knitPattern = this.g.createPattern(tile, 'repeat');
    return this._knitPattern;
  }

  // Minimal 4-way crossed-arrows geometric streetwear emblem
  _drawCrossedArrows(g, x, y, r, col = '#141416') {
    g.save();
    g.translate(x, y);
    g.strokeStyle = col;
    g.fillStyle = col;
    g.lineWidth = Math.max(2.2, r * 0.24);
    g.lineCap = 'square';
    g.beginPath();
    g.moveTo(-r * 0.78, -r * 0.78); g.lineTo(r * 0.78, r * 0.78);
    g.moveTo(r * 0.78, -r * 0.78); g.lineTo(-r * 0.78, r * 0.78);
    g.stroke();
    // 4 sharp directional arrowheads
    const head = r * 0.44;
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const hx = dx * r * 0.92, hy = dy * r * 0.92;
      g.beginPath();
      g.moveTo(hx, hy);
      g.lineTo(hx - dx * head, hy);
      g.lineTo(hx, hy - dy * head);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  // ── 🥷 潮流面罩套装 (Cream Ribbed Balaclava Ski-Mask + Canvas Bucket Hat + Slim Off-White Shades + Silver Cuban Chain) ──
  _drawStreetMask(t, F, spec) {
    const g = this.g;
    const A = F.anchors;
    const m = F.metrics;
    const roll = A.rollRad || 0;
    const ie = A.interEye || 110;
    const fr = A.faceRadius || 132;
    const bass = spec.bass || 0;
    const knitPat = this._getKnitPattern();

    // ── Layer 1: Ribbed Cream Turtleneck Collar + Snug Knitted Balaclava Mask (with Real Eye Cutouts!) ──
    g.save();
    g.translate(A.faceCenter.x, A.faceCenter.y);
    g.rotate(roll);

    // 1A) Stacked ribbed turtleneck folds hugging the neck below chin
    const neckTopY = fr * 0.88;
    const neckW = fr * 0.62;
    for (let fIdx = 2; fIdx >= 0; fIdx--) {
      const fy = neckTopY + fIdx * (fr * 0.14);
      const fw = neckW * (1.02 + fIdx * 0.08);
      const fh = fr * 0.19;
      const ng = g.createLinearGradient(-fw, fy, fw, fy + fh);
      ng.addColorStop(0.0, '#cdc5b7');
      ng.addColorStop(0.35, '#ebe6dc');
      ng.addColorStop(0.75, '#dad3c5');
      ng.addColorStop(1.0, '#afa698');
      g.fillStyle = ng;
      g.strokeStyle = 'rgba(92, 84, 72, 0.32)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.ellipse(0, fy, fw, fh * 0.62, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      if (knitPat) {
        g.save();
        g.clip();
        g.fillStyle = knitPat;
        g.fillRect(-fw, fy - fh, fw * 2, fh * 2);
        g.restore();
      }
    }

    // 1B) Snug cream knit balaclava head hood with precision evenodd eye-hole cutouts!
    const rx = fr * 1.04;
    const ry = fr * 1.08;
    // Transform real eye centers into faceCenter-rotated local space
    const cosR = Math.cos(-roll), sinR = Math.sin(-roll);
    const toLocal = pt => {
      const dx = pt.x - A.faceCenter.x, dy = pt.y - A.faceCenter.y;
      return { x: dx * cosR - dy * sinR, y: dx * sinR + dy * cosR };
    };
    const lEyeL = toLocal(A.leftEye);
    const rEyeL = toLocal(A.rightEye);
    const mouthL = toLocal(A.mouthCenter);
    const holeRx = ie * 0.35;
    const holeRy = ie * 0.33;

    const traceHood = () => {
      g.moveTo(0, -ry * 1.02);
      g.bezierCurveTo(rx * 0.92, -ry * 1.02, rx * 1.08, -ry * 0.25, rx * 1.00, ry * 0.36);
      g.bezierCurveTo(rx * 0.92, ry * 0.86, rx * 0.48, ry * 1.04, 0, ry * 1.03);
      g.bezierCurveTo(-rx * 0.48, ry * 1.04, -rx * 0.92, ry * 0.86, -rx * 1.00, ry * 0.36);
      g.bezierCurveTo(-rx * 1.08, -ry * 0.25, -rx * 0.92, -ry * 1.02, 0, -ry * 1.02);
      g.closePath();
    };
    const traceEyeHole = ep => {
      g.moveTo(ep.x + holeRx, ep.y - holeRy * 0.08);
      g.ellipse(ep.x, ep.y - holeRy * 0.08, holeRx, holeRy, 0, 0, Math.PI * 2);
    };

    g.save();
    g.beginPath();
    traceHood();
    traceEyeHole(lEyeL);
    traceEyeHole(rEyeL);

    // 3D studio soft-box spherical cream-knit gradient
    const hoodG = g.createRadialGradient(-rx * 0.24, -ry * 0.22, rx * 0.1, 0, ry * 0.06, rx * 1.25);
    hoodG.addColorStop(0.00, '#f7f4ed');
    hoodG.addColorStop(0.45, '#e6e0d5');
    hoodG.addColorStop(0.78, '#ccc4b5');
    hoodG.addColorStop(1.00, '#a39a8b');
    g.fillStyle = hoodG;
    g.fill('evenodd');

    // Clip to balaclava hood (preserving eye cutouts!) to apply ribbed knit fabric texture + subtle jaw talking fold
    g.clip('evenodd');
    if (knitPat) {
      g.fillStyle = knitPat;
      g.fillRect(-rx * 1.2, -ry * 1.2, rx * 2.4, ry * 2.4);
    }

    // Soft sculpted horizontal bridge fold right under eyes / across nose (signature cozy ski-mask crease!)
    const bridgeY = (lEyeL.y + rEyeL.y) * 0.5 + holeRy * 0.95;
    const creaseG = g.createLinearGradient(0, bridgeY - 12, 0, bridgeY + 22);
    creaseG.addColorStop(0, 'rgba(255, 253, 248, 0.42)');
    creaseG.addColorStop(0.5, 'rgba(130, 120, 105, 0.16)');
    creaseG.addColorStop(1, 'rgba(255, 253, 248, 0)');
    g.fillStyle = creaseG;
    g.beginPath();
    g.ellipse(0, bridgeY + 4, rx * 0.96, 22, 0, 0, Math.PI * 2);
    g.fill();

    // Subtle organic knit bulge/shadow pulse when opening mouth to rap!
    if (m.mouth > 0.10) {
      const mp = clamp(m.mouth, 0, 1);
      const mg = g.createRadialGradient(mouthL.x, mouthL.y + mp * 5, 4, mouthL.x, mouthL.y + mp * 5, 28 + mp * 26);
      mg.addColorStop(0, `rgba(115, 105, 92, ${0.24 * mp})`);
      mg.addColorStop(0.6, `rgba(255, 252, 246, ${0.18 * mp})`);
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = mg;
      g.beginPath();
      g.ellipse(mouthL.x, mouthL.y + mp * 5, 34 + mp * 18, 22 + mp * 22, 0, 0, Math.PI * 2);
      g.fill();
    }

    // Realistic cast shadow across upper forehead from the bucket hat brim above
    const hatShadY = -ry * 0.42;
    const bs = g.createLinearGradient(0, hatShadY - 35, 0, hatShadY + 34);
    bs.addColorStop(0, 'rgba(38, 34, 28, 0.58)');
    bs.addColorStop(0.65, 'rgba(38, 34, 28, 0.16)');
    bs.addColorStop(1, 'rgba(38, 34, 28, 0)');
    g.fillStyle = bs;
    g.fillRect(-rx * 1.2, hatShadY - 40, rx * 2.4, 80);
    g.restore();

    // Soft knitted fabric hem rim around both eye holes so eye cutouts look thick & real
    for (const ep of [lEyeL, rEyeL]) {
      g.strokeStyle = 'rgba(102, 93, 80, 0.45)';
      g.lineWidth = 3.2;
      g.beginPath();
      g.ellipse(ep.x, ep.y - holeRy * 0.08, holeRx, holeRy, 0, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = 'rgba(255, 252, 245, 0.52)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.ellipse(ep.x, ep.y - holeRy * 0.08, holeRx + 2.2, holeRy + 2.2, 0, 0, Math.PI * 2);
      g.stroke();
    }

    // Subtle soft contour around balaclava silhouette
    g.strokeStyle = 'rgba(110, 102, 90, 0.34)';
    g.lineWidth = 1.6;
    g.beginPath(); traceHood(); g.stroke();
    g.restore();

    // ── Layer 2: Heavy Brushed Silver Cuban Link Chain + "OFF-BEAT" Streetwear Neck Tag ──
    {
      const bounce = bass * 6;
      const chainY = A.chin.y + fr * 0.24 + bounce;
      const span = fr * 0.88;
      const sagAmp = fr * 0.28;
      g.save();
      g.translate(A.chin.x, chainY);
      g.rotate(roll * 0.45);

      const links = 12;
      for (let i = 0; i <= links; i++) {
        const u = i / links;
        const lx = lerp(-span, span, u);
        const sag = Math.sin(u * Math.PI) * sagAmp;
        const ang = Math.atan2(Math.cos(u * Math.PI) * sagAmp * Math.PI, span * 2);
        g.save();
        g.translate(lx, sag);
        g.rotate(ang);
        g.shadowColor = 'rgba(0, 0, 0, 0.35)';
        g.shadowBlur = 4;
        g.shadowOffsetY = 2;
        const sg = g.createLinearGradient(0, -7, 0, 7);
        sg.addColorStop(0.0, '#ffffff');
        sg.addColorStop(0.35, '#c4cdd9');
        sg.addColorStop(0.70, '#5a6372');
        sg.addColorStop(1.0, '#dce3ee');
        g.fillStyle = sg;
        g.strokeStyle = '#252a33';
        g.lineWidth = 1.2;
        this.rrect(-13, -6.5, 26, 13, 6);
        g.fill();
        g.stroke();
        g.fillStyle = '#2b303a';
        this.rrect(-6.5, -2.4, 13, 4.8, 2.4);
        g.fill();
        g.restore();
      }

      // Metallic silver streetwear bar charm centered at chain bottom
      g.save();
      g.translate(0, sagAmp + 5);
      g.shadowColor = 'rgba(0,0,0,0.45)';
      g.shadowBlur = 6;
      g.shadowOffsetY = 2;
      this.label('OFF-BEAT', 0, 0, Math.round(clamp(fr * 0.14, 14, 21)), '#eef3fa', 'center', 900, true);
      g.restore();
      g.restore();
    }

    // ── Layer 3: Sleek Off-White Thick Slim Rectangular Streetwear Shades ──
    {
      const u = ie;
      const yawShift = (m.yaw || 0) * u * 0.07;
      g.save();
      g.translate(A.eyesMid.x + yawShift, A.eyesMid.y + u * 0.04);
      g.rotate(roll);

      const totalW = u * 2.34;
      const frameH = u * 0.46;
      const lensW = u * 0.88;
      const lensH = u * 0.31;
      const bridgeGap = u * 0.14;

      // Cast subtle realistic shadow onto the cream knit balaclava
      g.save();
      g.shadowColor = 'rgba(30, 26, 20, 0.42)';
      g.shadowBlur = 10;
      g.shadowOffsetY = 5;

      // Sculpted thick off-white acetate rectangular wrap frame
      const fg = g.createLinearGradient(0, -frameH * 0.55, 0, frameH * 0.55);
      fg.addColorStop(0.0, '#fbf9f5');
      fg.addColorStop(0.45, '#eae4da');
      fg.addColorStop(1.0, '#cbc3b6');
      g.fillStyle = fg;

      const traceFrameOuter = () => {
        g.beginPath();
        // Sleek wide rectangular streetwear bar with subtle downward temple wrap
        g.moveTo(-totalW * 0.50, -frameH * 0.44);
        g.lineTo(totalW * 0.50, -frameH * 0.44);
        g.quadraticCurveTo(totalW * 0.54, -frameH * 0.42, totalW * 0.53, -frameH * 0.12);
        g.lineTo(totalW * 0.48, frameH * 0.32);
        g.quadraticCurveTo(totalW * 0.44, frameH * 0.50, bridgeGap * 0.72, frameH * 0.46);
        g.quadraticCurveTo(0, frameH * 0.10, -bridgeGap * 0.72, frameH * 0.46);
        g.quadraticCurveTo(-totalW * 0.44, frameH * 0.50, -totalW * 0.48, frameH * 0.32);
        g.lineTo(-totalW * 0.53, -frameH * 0.12);
        g.quadraticCurveTo(-totalW * 0.54, -frameH * 0.42, -totalW * 0.50, -frameH * 0.44);
        g.closePath();
      };
      traceFrameOuter();
      g.fill();
      g.restore();

      // Subtle ivory contour edge & crisp top highlight
      g.strokeStyle = 'rgba(118, 110, 98, 0.48)';
      g.lineWidth = 1.4;
      traceFrameOuter();
      g.stroke();

      g.strokeStyle = 'rgba(255, 255, 255, 0.90)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-totalW * 0.48, -frameH * 0.40);
      g.lineTo(totalW * 0.48, -frameH * 0.40);
      g.stroke();

      // Dark smoked slim rectangular glossy lenses (slightly translucent so hooded gaze still feels alive!)
      for (const s of [-1, 1]) {
        const lx = s < 0 ? (-bridgeGap * 0.5 - lensW) : (bridgeGap * 0.5);
        const ly = -lensH * 0.48;
        g.save();
        g.beginPath();
        this.rrect(lx, ly, lensW, lensH, [5, 5, 8, 8]);
        const lg = g.createLinearGradient(lx, ly, lx + lensW, ly + lensH);
        lg.addColorStop(0.0, 'rgba(12, 14, 18, 0.84)');
        lg.addColorStop(0.5, 'rgba(34, 38, 46, 0.72)');
        lg.addColorStop(1.0, 'rgba(10, 12, 16, 0.88)');
        g.fillStyle = lg;
        g.fill();
        g.strokeStyle = 'rgba(20, 22, 26, 0.85)';
        g.lineWidth = 1.8;
        g.stroke();

        // Crisp subtle glossy studio reflection stripe
        g.clip();
        g.fillStyle = 'rgba(255, 255, 255, 0.18)';
        g.beginPath();
        g.moveTo(lx + lensW * 0.16, ly - 4);
        g.lineTo(lx + lensW * 0.34, ly - 4);
        g.lineTo(lx + lensW * 0.18, ly + lensH + 4);
        g.lineTo(lx, ly + lensH + 4);
        g.closePath();
        g.fill();
        g.restore();

        // Tiny crisp black crossed-arrows streetwear print on outer temple corners
        this._drawCrossedArrows(g, s * (totalW * 0.455), -frameH * 0.10, u * 0.055, '#1a1a1d');
      }
      g.restore();
    }

    // ── Layer 4: Sculpted Cream Canvas Streetwear Bucket Hat (渔夫帽) ──
    {
      const brimW = fr * 2.52;
      const crownBotW = fr * 1.86;
      const crownTopW = fr * 1.48;
      const crownH = fr * 0.84;
      const brimH = fr * 0.44;
      // Gently clamp Y so the bucket hat crown always stays nicely visible inside top stage frame!
      const rawHatY = A.forehead.y + fr * 0.10 - bass * 3;
      const hatY = Math.max(crownH + 56, rawHatY);

      g.save();
      g.translate(A.forehead.x, hatY);
      g.rotate(roll * 0.92);

      // 4A) Underside dark shadow rim peeking under flaring bucket brim
      g.fillStyle = 'rgba(72, 65, 56, 0.65)';
      g.beginPath();
      g.ellipse(0, brimH * 0.16, brimW * 0.49, brimH * 0.42, 0, 0, Math.PI * 2);
      g.fill();

      // 4B) Tapered flat-top canvas bucket hat crown
      g.save();
      g.shadowColor = 'rgba(0, 0, 0, 0.28)';
      g.shadowBlur = 12;
      g.shadowOffsetY = 4;
      const crG = g.createLinearGradient(-crownBotW * 0.5, -crownH, crownBotW * 0.5, 0);
      crG.addColorStop(0.00, '#e5dfd4');
      crG.addColorStop(0.32, '#f5f2ea');
      crG.addColorStop(0.70, '#e2dbd0');
      crG.addColorStop(1.00, '#c2b9aa');
      g.fillStyle = crG;
      g.beginPath();
      g.moveTo(-crownBotW * 0.50, -brimH * 0.18);
      g.lineTo(-crownTopW * 0.48, -crownH * 0.86);
      g.quadraticCurveTo(-crownTopW * 0.44, -crownH, 0, -crownH * 1.02);
      g.quadraticCurveTo(crownTopW * 0.44, -crownH, crownTopW * 0.48, -crownH * 0.86);
      g.lineTo(crownBotW * 0.50, -brimH * 0.18);
      g.closePath();
      g.fill();
      g.restore();

      // Soft top crown seam & side panel vertical stitches
      g.strokeStyle = 'rgba(130, 120, 106, 0.34)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(-crownTopW * 0.44, -crownH * 0.86);
      g.quadraticCurveTo(0, -crownH * 0.78, crownTopW * 0.44, -crownH * 0.86);
      g.moveTo(-crownTopW * 0.32, -crownH * 0.84);
      g.lineTo(-crownBotW * 0.36, -brimH * 0.18);
      g.moveTo(crownTopW * 0.32, -crownH * 0.84);
      g.lineTo(crownBotW * 0.36, -brimH * 0.18);
      g.stroke();

      // Bold Black Crossed-Arrows Geometric Streetwear Emblem + "OFF-BEAT™" on Front Crown!
      const embY = -crownH * 0.56;
      this._drawCrossedArrows(g, 0, embY, fr * 0.145, '#161618');
      this.label('OFF-BEAT™', 0, embY + fr * 0.25, Math.round(clamp(fr * 0.13, 13, 19)), '#18181b', 'center', 800, false);

      // 4C) Wide Slanted Flaring Canvas Brim with 5 Signature Concentric Stitch Rows!
      const brimG = g.createLinearGradient(-brimW * 0.5, -brimH * 0.2, brimW * 0.5, brimH * 0.45);
      brimG.addColorStop(0.00, '#ccc4b6');
      brimG.addColorStop(0.28, '#f1ede4');
      brimG.addColorStop(0.65, '#e2dbd0');
      brimG.addColorStop(1.00, '#b5aca0');
      g.fillStyle = brimG;
      g.strokeStyle = 'rgba(110, 102, 88, 0.42)';
      g.lineWidth = 1.5;
      g.beginPath();
      // Upper brim attachment curve around crown base
      g.moveTo(-crownBotW * 0.50, -brimH * 0.22);
      g.quadraticCurveTo(0, -brimH * 0.42, crownBotW * 0.50, -brimH * 0.22);
      // Right slanted flaring wing
      g.quadraticCurveTo(brimW * 0.44, -brimH * 0.04, brimW * 0.50, brimH * 0.22);
      // Sweeping curved front brim lip arching gently across the brow!
      g.bezierCurveTo(brimW * 0.32, -brimH * 0.08, -brimW * 0.32, -brimH * 0.08, -brimW * 0.50, brimH * 0.22);
      // Left slanted flaring wing back to crown base
      g.quadraticCurveTo(-brimW * 0.44, -brimH * 0.04, -crownBotW * 0.50, -brimH * 0.22);
      g.closePath();
      g.fill();
      g.stroke();

      // 5 authentic concentric canvas top-stitching rows along the bucket brim!
      g.save();
      g.clip();
      g.strokeStyle = 'rgba(130, 120, 105, 0.34)';
      g.lineWidth = 1.05;
      g.setLineDash([4, 3]);
      for (let row = 1; row <= 5; row++) {
        const u = row / 6;
        const w = lerp(crownBotW * 0.50, brimW * 0.50, u);
        const yEdge = lerp(-brimH * 0.22, brimH * 0.22, u);
        const yMid = lerp(-brimH * 0.36, -brimH * 0.08, u);
        g.beginPath();
        g.moveTo(-w, yEdge);
        g.quadraticCurveTo(0, yMid, w, yEdge);
        g.stroke();
      }
      g.setLineDash([]);
      g.restore();

      g.restore();
    }
  }

  _getArcadeHalftone() {
    if (this._arcadeHalftone) return this._arcadeHalftone;
    const tile = document.createElement('canvas');
    tile.width = 10;
    tile.height = 10;
    const c = tile.getContext('2d');
    c.fillStyle = 'rgba(255, 233, 36, 0.85)';
    c.beginPath(); c.arc(2.5, 2.5, 1.55, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(7.5, 7.5, 1.55, 0, Math.PI * 2); c.fill();
    this._arcadeHalftone = this.g.createPattern(tile, 'repeat');
    return this._arcadeHalftone;
  }

  _drawArcadeRapStage(t, F, spec) {
    const g = this.g;
    const fx = this.engine.faceArFx;
    const A = F.anchors;
    const m = F.metrics;
    const roll = A.rollRad || 0;
    const ie = A.interEye || 110;
    const fr = A.faceRadius || 132;
    const bass = spec.bass || 0;
    const mid = spec.mid || 0;

    // Smooth mouth-driven envelope: fast attack on mouth open, elastic fallback to tucked cheek state!
    const mouthTarget = clamp((m.mouth - 0.08) / 0.56, 0, 1);
    const rate = mouthTarget > this._arcadeWaveEnv ? 0.42 : 0.16;
    this._arcadeWaveEnv = lerp(this._arcadeWaveEnv, mouthTarget, rate);
    const env = clamp(this._arcadeWaveEnv, 0, 1);

    const MAGENTA = '#ff0f9b';
    const LEMON = '#ffe924';
    const PLUM = '#22093e';

    // ── A. Arcade Comic Chunky Gold Chain along collarbone (skip if standalone gold chain is on) ──
    if (!fx.chain) {
      const bounce = bass * 8;
      const neckY = A.chin.y + fr * 0.24 + bounce;
      const span = fr * 1.38;
      const sagAmp = fr * 0.32;
      g.save();
      g.translate(A.chin.x, neckY);
      g.rotate(roll * 0.4);
      const links = 11;
      for (let i = 0; i <= links; i++) {
        const u = i / links;
        const lx = lerp(-span, span, u);
        const sag = Math.sin(u * Math.PI) * sagAmp;
        const ang = Math.atan2(Math.cos(u * Math.PI) * sagAmp * Math.PI, span * 2);
        g.save();
        g.translate(lx, sag);
        g.rotate(ang);
        // Thick comic dark ink outline
        g.fillStyle = '#180828';
        this.rrect(-22, -12, 44, 24, 11);
        g.fill();
        // Bold golden metallic comic rim
        const cg = g.createLinearGradient(0, -10, 0, 10);
        cg.addColorStop(0.0, '#fff48c');
        cg.addColorStop(0.45, '#f2b818');
        cg.addColorStop(1.0, '#9c5d06');
        g.fillStyle = cg;
        this.rrect(-19, -9.5, 38, 19, 8.5);
        g.fill();
        // Glossy deep plum-black link hollow
        g.fillStyle = '#1c0c2a';
        this.rrect(-11.5, -4.5, 23, 9, 4.5);
        g.fill();
        // Crisp comic top shine streak
        g.fillStyle = 'rgba(255, 255, 235, 0.72)';
        this.rrect(-11, -8, 14, 2.4, 1.2);
        g.fill();
        g.restore();
      }
      g.restore();
    }

    // ── B. Mouth-Corner Jagged Arcade Waveform (tucked on cheeks at rest -> explodes outward when mouth opens!) ──
    {
      const mw = Math.max(A.mouthWidth || 72, 62);
      const startOff = mw * (0.58 + env * 0.08);
      const waveSpan = lerp(fr * 0.44, fr * 1.52, env);
      const waveAmp = lerp(13, 86, env) * (1 + bass * 0.18 + mid * 0.14);

      // Expressive asymmetric jagged sawtooth profile (u: 0..1 outward from mouth corner, v: -1..+1)
      const profile = [
        [0.00,  0.00],
        [0.07, -0.24],
        [0.14,  0.22],
        [0.24, -0.68],
        [0.34,  0.54],
        [0.47, -1.00],
        [0.59,  0.86],
        [0.72, -0.58],
        [0.83,  0.34],
        [0.92, -0.18],
        [1.00,  0.02],
      ];

      g.save();
      g.translate(A.mouthCenter.x, A.mouthCenter.y + 2);
      g.rotate(roll);
      g.lineJoin = 'miter';
      g.miterLimit = 10;
      g.lineCap = 'round';

      for (const side of [-1, 1]) {
        const pts = profile.map(([u, v], k) => {
          const flutter = k === 0 || k === profile.length - 1
            ? 1
            : 1 + Math.sin(t * 22 + k * 1.9 + side * 1.3) * (0.07 + env * 0.15);
          return {
            x: side * (startOff + u * waveSpan),
            y: v * waveAmp * flutter,
          };
        });

        const traceWave = (ox = 0, oy = 0) => {
          g.beginPath();
          pts.forEach((p, idx) => (idx === 0 ? g.moveTo(p.x + ox, p.y + oy) : g.lineTo(p.x + ox, p.y + oy)));
        };

        // 1) Deep plum-violet comic drop shadow
        g.strokeStyle = 'rgba(74, 10, 132, 0.88)';
        g.lineWidth = lerp(5.5, 11.5, env);
        traceWave(side * 4, 8 + env * 4);
        g.stroke();

        // 2) Neon hot-magenta glowing jagged waveform
        g.save();
        g.shadowColor = MAGENTA;
        g.shadowBlur = 10 + env * 16;
        g.strokeStyle = MAGENTA;
        g.lineWidth = lerp(4.2, 9.2, env);
        traceWave(0, 0);
        g.stroke();
        g.restore();

        // 3) Crisp bright pink-white inner core filament
        g.strokeStyle = env > 0.35 ? '#ffb8eb' : '#ff72cb';
        g.lineWidth = lerp(1.5, 2.8, env);
        traceWave(0, 0);
        g.stroke();

        // 4) Lemon-yellow manga pop burst ticks flanking the outer wave tips on mouth open!
        const tickA = clamp((env - 0.20) / 0.45, 0, 1);
        if (tickA > 0.02) {
          g.save();
          g.globalAlpha = tickA;
          g.fillStyle = LEMON;
          g.strokeStyle = PLUM;
          g.lineWidth = 1.6;
          const tipX = side * (startOff + waveSpan * 0.82);
          const ticks = [
            { x: tipX, y: -waveAmp * 0.56, a: side > 0 ? -0.58 : Math.PI + 0.58, len: 26 * tickA + 10 },
            { x: tipX + side * 8, y: -waveAmp * 0.36, a: side > 0 ? -0.28 : Math.PI + 0.28, len: 20 * tickA + 8 },
            { x: side * (startOff + waveSpan * 0.54), y: waveAmp * 0.72, a: side > 0 ? 0.52 : Math.PI - 0.52, len: 22 * tickA + 8 },
          ];
          for (const tk of ticks) {
            g.save();
            g.translate(tk.x, tk.y);
            g.rotate(tk.a);
            g.beginPath();
            g.moveTo(0, -1.8);
            g.lineTo(tk.len, -4.2);
            g.lineTo(tk.len, 4.2);
            g.lineTo(0, 1.8);
            g.closePath();
            g.fill();
            g.stroke();
            g.restore();
          }
          g.restore();
        }
      }
      g.restore();
    }

    // ── C. Hot-Magenta Winged Semi-Transparent Visor Goggles (Eyes 100% Clear & Readable!) ──
    {
      const u = ie;
      const yawShift = (m.yaw || 0) * u * 0.08;
      g.save();
      g.translate(A.eyesMid.x + yawShift, A.eyesMid.y + u * 0.03);
      g.rotate(roll);
      g.lineJoin = 'miter';
      g.miterLimit = 8;

      // Outer aggressive upswept visor frame polygon (united across center V-bridge)
      const traceOuter = () => {
        g.moveTo(0, -u * 0.06);
        // Right top wing sweeping boldly outward & upward
        g.lineTo(u * 0.26, -u * 0.16);
        g.lineTo(u * 1.38, -u * 0.45);
        g.lineTo(u * 1.04, u * 0.28);
        g.lineTo(u * 0.26, u * 0.30);
        // Sharp trapezoid nose cutout
        g.lineTo(u * 0.12, u * 0.07);
        g.lineTo(-u * 0.12, u * 0.07);
        g.lineTo(-u * 0.26, u * 0.30);
        g.lineTo(-u * 1.04, u * 0.28);
        // Left top wing sweeping boldly outward & upward
        g.lineTo(-u * 1.38, -u * 0.45);
        g.lineTo(-u * 0.26, -u * 0.16);
        g.closePath();
      };

      const traceLens = s => {
        g.moveTo(s * u * 0.22, -u * 0.05);
        g.lineTo(s * u * 1.14, -u * 0.30);
        g.lineTo(s * u * 0.92, u * 0.17);
        g.lineTo(s * u * 0.31, u * 0.19);
        g.lineTo(s * u * 0.18, -u * 0.01);
        g.closePath();
      };

      // 1) Semi-transparent smoked violet-magenta tinted lenses (LOW opacity so eyes & gaze stay crystal clear!)
      for (const s of [-1, 1]) {
        g.save();
        g.beginPath();
        traceLens(s);
        const lg = g.createLinearGradient(0, -u * 0.30, 0, u * 0.22);
        lg.addColorStop(0.0, 'rgba(54, 10, 88, 0.38)');
        lg.addColorStop(0.5, 'rgba(182, 16, 134, 0.20)');
        lg.addColorStop(1.0, 'rgba(92, 14, 122, 0.34)');
        g.fillStyle = lg;
        g.fill();

        // Translucent glossy comic reflection streaks + subtle brow highlight arc (never blocks pupils!)
        g.clip();
        g.fillStyle = 'rgba(255, 255, 255, 0.14)';
        g.beginPath();
        g.moveTo(s * u * 0.34, -u * 0.36);
        g.lineTo(s * u * 0.56, -u * 0.36);
        g.lineTo(s * u * 0.30, u * 0.26);
        g.lineTo(s * u * 0.08, u * 0.26);
        g.closePath();
        g.fill();

        g.fillStyle = 'rgba(255, 190, 238, 0.12)';
        g.beginPath();
        g.moveTo(s * u * 0.74, -u * 0.36);
        g.lineTo(s * u * 0.86, -u * 0.36);
        g.lineTo(s * u * 0.64, u * 0.26);
        g.lineTo(s * u * 0.52, u * 0.26);
        g.closePath();
        g.fill();

        // Subtle curved electric-yellow inner upper highlight arc framing the eye
        g.strokeStyle = 'rgba(255, 233, 36, 0.58)';
        g.lineWidth = 2.0;
        g.beginPath();
        g.arc(s * u * 0.52, u * 0.05, u * 0.21, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
        g.restore();
      }

      // 2) Bold hollow Hot-Magenta arcade frame (evenodd cutout leaves lenses completely unobstructed!)
      g.save();
      g.shadowColor = MAGENTA;
      g.shadowBlur = 14 + bass * 8;
      g.beginPath();
      traceOuter();
      traceLens(-1);
      traceLens(1);
      const fg = g.createLinearGradient(0, -u * 0.45, 0, u * 0.32);
      fg.addColorStop(0.0, '#ff3eb5');
      fg.addColorStop(0.45, MAGENTA);
      fg.addColorStop(1.0, '#c8007a');
      g.fillStyle = fg;
      g.fill('evenodd');
      g.restore();

      // Crisp dark comic outer outline + inner recessed bezel stroke
      g.strokeStyle = PLUM;
      g.lineWidth = 2.4;
      g.beginPath(); traceOuter(); g.stroke();
      for (const s of [-1, 1]) {
        g.beginPath(); traceLens(s); g.stroke();
      }

      // 3) Electric Lemon-Yellow upswept wing tips + sharp V nose-bridge accent + manga temple whiskers!
      for (const s of [-1, 1]) {
        // Wing-tip lemon-yellow blade flash
        g.fillStyle = LEMON;
        g.strokeStyle = MAGENTA;
        g.lineWidth = 2.0;
        g.beginPath();
        g.moveTo(s * u * 1.06, -u * 0.35);
        g.lineTo(s * u * 1.46, -u * 0.49);
        g.lineTo(s * u * 1.24, -u * 0.20);
        g.lineTo(s * u * 1.14, -u * 0.27);
        g.closePath();
        g.fill();
        g.stroke();

        // Crisp hot-magenta speed whiskers flicking outward off outer temple
        g.fillStyle = MAGENTA;
        g.beginPath();
        g.moveTo(s * u * 1.24, -u * 0.14);
        g.lineTo(s * u * 1.54, -u * 0.18);
        g.lineTo(s * u * 1.20, -u * 0.04);
        g.closePath();
        g.fill();
      }

      // Iconic Lemon-Yellow nose-bridge V-arch highlight
      g.strokeStyle = LEMON;
      g.lineWidth = 4.5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-u * 0.22, u * 0.22);
      g.lineTo(-u * 0.11, u * 0.06);
      g.lineTo(u * 0.11, u * 0.06);
      g.lineTo(u * 0.22, u * 0.22);
      g.stroke();

      g.restore();
    }

    // ── D. Electric Lemon-Yellow Lightning Crown Pressing the Upper Frame Edge ──
    {
      const cw = ie * 2.26;
      const ch = ie * 1.12;
      // Anchor near forehead, softly clamped so its towering peak hugs/presses cleanly against the top stage edge!
      const rawY = A.forehead.y - ch * 0.36 - bass * 7 - env * 6;
      const crownY = Math.max(ch * 0.68 + 56, rawY);

      g.save();
      g.translate(A.forehead.x, crownY);
      g.rotate(roll * 0.85);
      g.lineJoin = 'miter';
      g.miterLimit = 10;

      // Exact 3-point sharp comic crown + asymmetric jagged lightning Z-step bottom edge!
      const traceCrown = () => {
        g.beginPath();
        g.moveTo(0, -ch * 0.68);                // Towering razor center peak
        g.lineTo(cw * 0.23, -ch * 0.08);        // Right valley
        g.lineTo(cw * 0.56, -ch * 0.36);        // Right upswept wing point
        g.lineTo(cw * 0.40, ch * 0.26);         // Right base
        // Signature jagged lightning notch along the lower brow edge
        g.lineTo(cw * 0.07, ch * 0.18);
        g.lineTo(cw * 0.14, ch * 0.05);
        g.lineTo(-cw * 0.08, ch * 0.14);
        g.lineTo(-cw * 0.42, ch * 0.26);        // Left base
        g.lineTo(-cw * 0.56, -ch * 0.36);       // Left upswept wing point
        g.lineTo(-cw * 0.23, -ch * 0.08);       // Left valley
        g.closePath();
      };

      // 1) Hot-magenta offset outer comic shadow rim
      g.save();
      g.translate(0, 4);
      g.strokeStyle = MAGENTA;
      g.lineWidth = 10;
      g.shadowColor = MAGENTA;
      g.shadowBlur = 12;
      traceCrown();
      g.stroke();
      g.restore();

      // 2) Deep arcade plum fill + clipped comic Ben-Day yellow halftone dots on lower wings
      g.save();
      traceCrown();
      const bodyGrad = g.createLinearGradient(0, -ch * 0.66, 0, ch * 0.28);
      bodyGrad.addColorStop(0.0, '#1e073a');
      bodyGrad.addColorStop(0.6, '#361160');
      bodyGrad.addColorStop(1.0, '#4c167d');
      g.fillStyle = bodyGrad;
      g.fill();

      g.clip();
      const pat = this._getArcadeHalftone();
      if (pat) {
        // Halftone shading strongest in lower-left & lower-right wings, fading softly upward
        g.save();
        g.globalAlpha = 0.68;
        g.fillStyle = pat;
        g.fillRect(-cw * 0.6, -ch * 0.14, cw * 1.2, ch * 0.48);
        // Dark center mask so the central lightning bolt stays crisp on dark plum
        const centerFade = g.createRadialGradient(0, -ch * 0.22, cw * 0.06, 0, -ch * 0.15, cw * 0.36);
        centerFade.addColorStop(0, 'rgba(34, 9, 62, 0.96)');
        centerFade.addColorStop(0.65, 'rgba(34, 9, 62, 0.55)');
        centerFade.addColorStop(1, 'rgba(34, 9, 62, 0)');
        g.fillStyle = centerFade;
        g.fillRect(-cw * 0.6, -ch * 0.7, cw * 1.2, ch);
        g.restore();
      }
      g.restore();

      // 3) Thick Electric Lemon-Yellow outer comic border
      g.save();
      g.shadowColor = 'rgba(255, 233, 36, 0.55)';
      g.shadowBlur = 8 + bass * 8;
      g.strokeStyle = LEMON;
      g.lineWidth = 5.4;
      traceCrown();
      g.stroke();
      g.restore();

      // 4) Iconic Central Electric Lemon-Yellow Lightning Bolt (⚡)
      const bs = 1 + bass * 0.12 + env * 0.08;
      g.save();
      g.translate(0, -ch * 0.17);
      g.scale(bs, bs);
      g.fillStyle = LEMON;
      g.shadowColor = LEMON;
      g.shadowBlur = 10;
      g.beginPath();
      g.moveTo(cw * 0.035, -ch * 0.24);
      g.lineTo(-cw * 0.075, ch * 0.03);
      g.lineTo(cw * 0.005, ch * 0.03);
      g.lineTo(-cw * 0.045, ch * 0.24);
      g.lineTo(cw * 0.085, -ch * 0.04);
      g.lineTo(cw * 0.002, -ch * 0.04);
      g.closePath();
      g.fill();
      g.restore();

      g.restore();
    }
  }

  _drawVirtualCyberFace(t, F, spec) {
    const g = this.g;
    const A = F.anchors;
    const m = F.metrics;
    const tiltRad = m.roll * 0.34;

    g.save();
    g.translate(A.faceCenter.x, A.faceCenter.y);
    g.rotate(tiltRad);

    // Outer rotating holographic sonic halo rings
    const haloR = A.faceRadius + 20 + spec.bass * 14;
    g.save();
    g.rotate(t * 0.18);
    g.strokeStyle = 'rgba(76, 228, 247, 0.22)';
    g.lineWidth = 1.6;
    g.setLineDash([14, 10, 4, 10]);
    g.beginPath();
    g.arc(0, 0, haloR, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.restore();

    g.save();
    g.rotate(-t * 0.12);
    g.strokeStyle = 'rgba(255, 200, 77, 0.14)';
    g.lineWidth = 1.2;
    g.setLineDash([24, 18]);
    g.beginPath();
    g.arc(0, 0, haloR + 12, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.restore();

    // Sculpted futuristic frosted-glass head with dual neon rim glow
    g.beginPath();
    g.ellipse(0, 0, 108, 134, 0, 0, Math.PI * 2);
    const faceFill = g.createRadialGradient(-18, -38, 16, 0, 10, 148);
    faceFill.addColorStop(0, 'rgba(42, 66, 118, 0.72)');
    faceFill.addColorStop(0.55, 'rgba(18, 28, 54, 0.82)');
    faceFill.addColorStop(1, 'rgba(7, 11, 24, 0.92)');
    g.fillStyle = faceFill;
    g.fill();

    const rimGrad = g.createLinearGradient(-110, -80, 110, 80);
    rimGrad.addColorStop(0, F.active.smile ? '#8ff0c0' : '#4ce4f7');
    rimGrad.addColorStop(0.5, 'rgba(192, 132, 252, 0.65)');
    rimGrad.addColorStop(1, '#ffc84d');
    g.strokeStyle = rimGrad;
    g.lineWidth = 2.6;
    g.stroke();

    // Subtle holographic facial meridian contour lines
    g.strokeStyle = 'rgba(130, 225, 255, 0.11)';
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(0, 0, 74, 126, 0, 0, Math.PI * 2);
    g.moveTo(-104, -18); g.quadraticCurveTo(0, -10, 104, -18);
    g.stroke();

    // Luxury Luminous Studio Headphones (with beat-reactive earcup LED strips!)
    const hpGrad = g.createLinearGradient(-122, -135, 122, -15);
    hpGrad.addColorStop(0, '#4ce4f7');
    hpGrad.addColorStop(0.5, '#ffe184');
    hpGrad.addColorStop(1, '#ff648b');
    g.strokeStyle = hpGrad;
    g.lineWidth = 5.5;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, -14, 122, Math.PI * 1.05, Math.PI * 1.95);
    g.stroke();

    const eqH = 14 + spec.bass * 26;
    for (const side of [-1, 1]) {
      const ex = side < 0 ? -130 : 106;
      g.fillStyle = 'rgba(15, 21, 38, 0.96)';
      g.strokeStyle = side < 0 ? '#4ce4f7' : '#ffc84d';
      g.lineWidth = 2.2;
      this.rrect(ex, -38, 24, 66, 11); g.fill(); g.stroke();
      // Glowing earcup LED pulse strip
      g.fillStyle = side < 0 ? '#4ce4f7' : '#ffc84d';
      this.rrect(ex + 9, -5 - eqH * 0.5, 6, eqH, 3); g.fill();
    }

    // Expressive Eyebrows (glowing arcs arching upwards with m.brow)
    const browLift = m.brow * 17;
    g.save();
    g.strokeStyle = F.active.brow ? '#ffe484' : 'rgba(255, 215, 130, 0.9)';
    g.shadowColor = '#ffc84d';
    g.shadowBlur = F.active.brow ? 14 : 4;
    g.lineWidth = 4.4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-76, -48 - browLift * 0.7);
    g.quadraticCurveTo(-50, -65 - browLift, -24, -50 - browLift * 0.6);
    g.moveTo(24, -50 - browLift * 0.6);
    g.quadraticCurveTo(50, -65 - browLift, 76, -48 - browLift * 0.7);
    g.stroke();
    g.restore();

    // Glowing Cyber Eyes (close smoothly when blinking)
    const eyeOpen = clamp(1 - m.blink * 0.94, 0.08, 1);
    for (const ex of [-50, 50]) {
      g.save();
      g.translate(ex, -20);
      g.fillStyle = F.active.blink ? '#c084fc' : '#e6f9ff';
      g.beginPath();
      g.ellipse(0, 0, 18, 13.5 * eyeOpen, 0, 0, Math.PI * 2);
      g.fill();
      if (eyeOpen > 0.28) {
        const irisG = g.createRadialGradient(0, 0, 1, 0, 0, 9.5);
        irisG.addColorStop(0, '#070d1f');
        irisG.addColorStop(0.55, '#194a85');
        irisG.addColorStop(1, '#4ce4f7');
        g.fillStyle = irisG;
        g.beginPath();
        g.arc(0, 0, 8.8 * eyeOpen, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#070d1f';
        g.beginPath();
        g.arc(0, 0, 4.2 * eyeOpen, 0, Math.PI * 2);
        g.fill();
        // Dual specular catchlights
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(3.2, -3.2 * eyeOpen, 2.6, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(180,245,255,0.85)';
        g.beginPath(); g.arc(-2.6, 2.2 * eyeOpen, 1.3, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }

    // Minimal crystalline nose bridge
    g.strokeStyle = 'rgba(165, 225, 255, 0.42)';
    g.lineWidth = 1.8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, -14);
    g.lineTo(-4.5, 17);
    g.quadraticCurveTo(0, 20, 4.5, 17);
    g.stroke();

    // Smile cheek bloom
    if (m.smile > 0.22) {
      const chG = g.createRadialGradient(-68, 28, 2, -68, 28, 22);
      chG.addColorStop(0, `rgba(255, 115, 165, ${m.smile * 0.45})`);
      chG.addColorStop(1, 'rgba(255, 115, 165, 0)');
      g.fillStyle = chG;
      g.beginPath(); g.arc(-68, 28, 22, 0, Math.PI * 2); g.fill();
      const chG2 = g.createRadialGradient(68, 28, 2, 68, 28, 22);
      chG2.addColorStop(0, `rgba(255, 115, 165, ${m.smile * 0.45})`);
      chG2.addColorStop(1, 'rgba(255, 115, 165, 0)');
      g.fillStyle = chG2;
      g.beginPath(); g.arc(68, 28, 22, 0, Math.PI * 2); g.fill();
    }

    // Expressive Mouth with live interior audio-reactive vocal waveform when open!
    const mw = 30 + m.smile * 12;
    const mh = 4 + m.mouth * 28;
    const smileCurve = m.smile * 14;
    if (m.mouth > 0.14) {
      const my = 58 + m.mouth * 6;
      g.beginPath();
      g.ellipse(0, my, mw * 0.88, mh, 0, 0, Math.PI * 2);
      g.fillStyle = hexA(NOTE_META.mouth.color, 0.22 + m.mouth * 0.42);
      g.fill();
      g.strokeStyle = NOTE_META.mouth.color;
      g.lineWidth = 3;
      g.stroke();

      // Interior dancing vocal synth sine ribbon
      g.save();
      g.beginPath();
      const wSpan = mw * 0.72;
      for (let i = -8; i <= 8; i++) {
        const u = i / 8;
        const wx = u * wSpan;
        const wy = my + Math.sin(u * 6 + t * 24) * (mh * 0.42) * (1 - u * u * 0.85);
        if (i === -8) g.moveTo(wx, wy); else g.lineTo(wx, wy);
      }
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.stroke();
      g.restore();
    } else {
      g.beginPath();
      g.moveTo(-mw, 56 - smileCurve * 0.35);
      g.quadraticCurveTo(0, 62 + smileCurve, mw, 56 - smileCurve * 0.35);
      g.strokeStyle = F.active.smile ? '#8ff0c0' : 'rgba(220, 242, 255, 0.88)';
      g.lineWidth = 3.2;
      g.lineCap = 'round';
      g.stroke();
    }

    g.restore();
  }

  // ── Music Maker Signature 4-Mode Standing-Wave Glowing Air String ──
  _drawString(s, t, showZoneNames = false) {
    const g = this.g;
    const E = this.engine;
    const col = E.stringColor(s);
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, L = Math.hypot(dx, dy) || 1;
    let nx = -dy / L, ny = dx / L;
    if (ny > 0) { nx = -nx; ny = -ny; }

    const age = t - s.vib.t0;
    const amp = s.vib.amp * Math.exp(-age * 3.1);
    const live = amp > 0.35;
    const pl = s.pull;
    const px = pl ? s.a.x + dx * pl.u + (dy / L) * pl.d : 0;
    const py = pl ? s.a.y + dy * pl.u - (dx / L) * pl.d : 0;

    const trace = k => {
      g.beginPath();
      if (pl) { g.moveTo(s.a.x, s.a.y); g.lineTo(px, py); g.lineTo(s.b.x, s.b.y); return; }
      if (!live) { g.moveTo(s.a.x, s.a.y); g.lineTo(s.b.x, s.b.y); return; }
      const N = 40, p = s.vib.pos;
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        let d = 0;
        for (let h = 1; h <= 4; h++) {
          d += Math.sin(h * Math.PI * p) / (h * h) * Math.sin(h * Math.PI * u) * Math.cos(h * age * 36);
        }
        d *= amp * 1.25 * k;
        const x = s.a.x + dx * u + nx * d;
        const y = s.a.y + dy * u + ny * d;
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
    };

    g.lineCap = 'round';
    g.save();
    g.globalCompositeOperation = 'lighter';
    const glow = live ? clamp(amp / 14, 0.25, 1) : 0.15;
    trace(1); g.strokeStyle = hexA(col, 0.14 + 0.2 * glow); g.lineWidth = 10 + 10 * glow; g.stroke();
    trace(1); g.strokeStyle = hexA(col, 0.32 + 0.35 * glow); g.lineWidth = 4 + 3 * glow; g.stroke();
    if (live) {
      g.strokeStyle = hexA(col, 0.25); g.lineWidth = 1.3;
      trace(-1); g.stroke(); trace(0.55); g.stroke(); trace(-0.55); g.stroke();
    }
    g.restore();

    trace(1); g.strokeStyle = IVORY; g.lineWidth = 2.1; g.stroke();

    // End caps
    g.strokeStyle = IVORY;
    g.lineWidth = 2.4;
    g.beginPath();
    for (const end of [s.a, s.b]) {
      g.moveTo(end.x - nx * 10, end.y - ny * 10);
      g.lineTo(end.x + nx * 10, end.y + ny * 10);
    }
    g.stroke();

    // Zone ticks & optional note labels (Studio mode)
    const n = E.stringZoneCount(s);
    g.strokeStyle = 'rgba(251,246,233,0.45)';
    g.lineWidth = 1.2;
    g.beginPath();
    for (let z = 1; z < n; z++) {
      const x = s.a.x + dx * z / n, y = s.a.y + dy * z / n;
      g.moveTo(x - nx * 5, y - ny * 5);
      g.lineTo(x + nx * 5, y + ny * 5);
    }
    g.stroke();

    // Flash highlight on just-played zone
    const fa = t - s.flash.t;
    if (s.flash.z >= 0 && fa < 0.32) {
      const u0 = s.flash.z / n, u1 = (s.flash.z + 1) / n;
      g.strokeStyle = hexA(col, 0.85 * (1 - fa / 0.32));
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(s.a.x + dx * u0, s.a.y + dy * u0);
      g.lineTo(s.a.x + dx * u1, s.a.y + dy * u1);
      g.stroke();
    }

    // Center instrument badge
    const mx = (s.a.x + s.b.x) * 0.5, my = (s.a.y + s.b.y) * 0.5;
    const instObj = INSTRUMENTS[s.inst] || { name: s.inst };
    if (s.role === 'left' || s.role === 'right') {
      const badgeY = Math.min(s.a.y, s.b.y) - 34;
      const badgeX = (s.a.x + s.b.x) * 0.5;
      const tag = s.role === 'left' ? `🤚 左弦 · ${instObj.name}` : `✋ 右弦 · ${instObj.name}`;
      this.label(tag, badgeX, badgeY, 15, col, 'center', 700);
      this.label(s.role === 'left' ? '左手划弦 / 键 A' : '右手划弦 / 键 D', badgeX, Math.max(s.a.y, s.b.y) + 28, 12, 'rgba(243,239,230,0.68)', 'center', 500);
    } else {
      g.fillStyle = 'rgba(8,10,16,0.9)';
      g.beginPath(); g.arc(mx, my, 18, 0, Math.PI * 2); g.fill();
      g.strokeStyle = col; g.lineWidth = 2; g.stroke();
      this.label(instObj.name, mx, my - 30, 13, col, 'center', 700);
      if (showZoneNames && E.settings.showLabels) {
        for (let z = 0; z < n; z++) {
          const u = (z + 0.5) / n;
          const info = E.stringZoneInfo(s, z);
          this.label(info.label, s.a.x + dx * u - nx * 16, s.a.y + dy * u - ny * 16, 11, 'rgba(251,246,233,0.85)', 'center', 500);
        }
      }
    }

    if (pl && s.bend) {
      g.fillStyle = col;
      g.beginPath(); g.arc(px, py, 6, 0, Math.PI * 2); g.fill();
      this.label((s.bend > 0 ? '+' : '−') + (Math.abs(s.bend) / 100).toFixed(1) + ' st', px + nx * 24, py + ny * 24, 13, col, 'center', 700);
    }
  }

  // ── Rhythm Game Stage: Air Strings + Incoming Multi-Modal Notes ──
  _drawGameStage(t) {
    const G = this.engine.game;
    if (!G.session) return;

    if (G.leftString) this._drawString(G.leftString, t, false);
    if (G.rightString) this._drawString(G.rightString, t, false);

    const songTime = G.songTime;
    const notes = G.session.notes;

    for (const n of notes) {
      if (n.state === 'hit' || n.state === 'missed') continue;
      const dtToHit = n.time - songTime;
      if (dtToHit > APPROACH_TIME) continue;
      if (n.state === 'pending' && dtToHit < -0.36) continue;

      const prog = clamp(1 - dtToHit / APPROACH_TIME, 0, 1.18); // 0 = spawn, 1 = exact hit moment
      const meta = NOTE_META[n.type];
      const target = this.engine.getNoteTargetPoint(n);

      if (n.type === 'handL' || n.type === 'handR') {
        this._drawHandNote(n, target, prog, meta);
      } else if (n.type === 'mouth' || n.type === 'mouthHold') {
        this._drawMouthNote(n, target, prog, meta, songTime);
      } else if (n.type === 'brow') {
        this._drawBrowNote(n, target, prog, meta, t);
      } else if (n.type === 'blink') {
        this._drawBlinkNote(n, prog, meta);
      } else if (n.type === 'tiltL' || n.type === 'tiltR') {
        this._drawTiltNote(n, target, prog, meta);
      }
    }
  }

  _drawHandNote(n, target, prog, meta) {
    const g = this.g;
    const isL = n.type === 'handL';
    // Approach smoothly from center-side outward to the virtual air string
    const startX = isL ? STAGE_W * 0.43 : STAGE_W * 0.57;
    const startY = target.y + (target.y < STAGE_H * 0.5 ? -36 : 36);
    const ease = Math.pow(clamp(prog, 0, 1), 1.35);
    const x = lerp(startX, target.x, ease);
    const y = lerp(startY, target.y, ease);

    // Subtle approach lane rail
    g.save();
    g.strokeStyle = hexA(meta.color, 0.16);
    g.lineWidth = 2;
    g.setLineDash([5, 7]);
    g.beginPath();
    g.moveTo(startX, startY);
    g.lineTo(target.x, target.y);
    g.stroke();
    g.setLineDash([]);

    // Precision shrinking approach ring at string target
    const ringR = lerp(52, 18, clamp(prog, 0, 1));
    const hot = prog > 0.88 && prog < 1.1;
    g.strokeStyle = hot ? '#ffffff' : hexA(meta.color, 0.45 + ease * 0.55);
    g.lineWidth = hot ? 3.8 : 2.2;
    g.beginPath();
    g.arc(target.x, target.y, ringR, 0, Math.PI * 2);
    g.stroke();

    // Glowing orb with comet trail
    g.globalCompositeOperation = 'lighter';
    const grad = g.createLinearGradient(lerp(startX, x, 0.72), lerp(startY, y, 0.72), x, y);
    grad.addColorStop(0, hexA(meta.color, 0));
    grad.addColorStop(1, hexA(meta.color, 0.82));
    g.strokeStyle = grad;
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(lerp(startX, x, 0.72), lerp(startY, y, 0.72));
    g.lineTo(x, y);
    g.stroke();

    g.fillStyle = meta.color;
    g.beginPath();
    g.arc(x, y, 14 + (hot ? 4 : 0), 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(x, y, 6.5, 0, Math.PI * 2);
    g.fill();
    g.restore();

    this.label(isL ? '← 划' : '划 →', target.x + (isL ? -46 : 46), target.y, 12, hexA(meta.color, 0.55 + ease * 0.45), 'center', 700);
  }

  _drawMouthNote(n, target, prog, meta, songTime) {
    const g = this.g;
    const isHold = n.type === 'mouthHold';
    const hot = prog > 0.88 && prog < 1.12;

    // If currently holding a sustained mouth note, draw vocal equalizer ring progress!
    if (n.state === 'holding') {
      const holdProg = clamp((songTime - n.time) / Math.max(n.dur, 0.2), 0, 1);
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = '#39f09c';
      g.lineWidth = 7;
      g.beginPath();
      g.arc(target.x, target.y, 54, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - holdProg));
      g.stroke();
      g.restore();
      this.label('🎤 保持张嘴!', target.x, target.y + 72, 16, '#39f09c', 'center', 700);
      return;
    }

    // Converging vocal ring around mouth + rising note bubble from bottom
    const ringR = lerp(112, 32, clamp(prog, 0, 1));
    const bubbleY = lerp(target.y + 150, target.y, Math.pow(clamp(prog, 0, 1), 1.25));
    g.save();
    g.strokeStyle = hot ? '#ffffff' : hexA(meta.color, 0.32 + clamp(prog, 0, 1) * 0.68);
    g.lineWidth = isHold ? 4.2 : 3;
    if (isHold) g.setLineDash([10, 6]);
    g.beginPath();
    g.arc(target.x, target.y, ringR, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);

    g.fillStyle = hexA(meta.color, 0.92);
    g.beginPath();
    g.arc(target.x, bubbleY, isHold ? 18 : 14, 0, Math.PI * 2);
    g.fill();
    g.restore();

    this.label(isHold ? '🎤 张嘴长唱' : '👄 张嘴吃音', target.x, bubbleY + (isHold ? 32 : 28), 13, meta.color, 'center', 700);
  }

  _drawBrowNote(n, target, prog, meta, t) {
    const g = this.g;
    const ease = Math.pow(clamp(prog, 0, 1), 1.3);
    const startY = Math.max(40, target.y - 165);
    const y = lerp(startY, target.y, ease);
    const ringR = lerp(68, 22, clamp(prog, 0, 1));
    const hot = prog > 0.88 && prog < 1.12;

    g.save();
    g.strokeStyle = hot ? '#ffffff' : hexA(meta.color, 0.35 + ease * 0.65);
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(target.x, target.y, ringR, 0, Math.PI * 2);
    g.stroke();

    g.globalCompositeOperation = 'lighter';
    this.drawStar(target.x, y, hot ? 24 : 18, hot ? 10 : 7, 4, t * 4);
    g.fillStyle = meta.color;
    g.fill();
    g.fillStyle = '#ffffff';
    this.drawStar(target.x, y, 8, 3.5, 4, t * 4);
    g.fill();
    g.restore();

    this.label('✨ 挑眉!', target.x, y - 28, 14, meta.color, 'center', 700);
  }

  _drawBlinkNote(n, prog, meta) {
    const g = this.g;
    const A = this.engine.vision.face.anchors;
    const ringR = lerp(74, 18, clamp(prog, 0, 1));
    const hot = prog > 0.88 && prog < 1.12;

    for (const eyePt of [A.leftEye, A.rightEye]) {
      g.save();
      g.strokeStyle = hot ? '#ffffff' : hexA(meta.color, 0.3 + clamp(prog, 0, 1) * 0.7);
      g.lineWidth = hot ? 4 : 2.6;
      g.beginPath();
      g.arc(eyePt.x, eyePt.y, ringR, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    this.label('👁 眨眼!', A.eyesMid.x, A.eyesMid.y - Math.min(ringR + 14, 62), 14, meta.color, 'center', 700);
  }

  _drawTiltNote(n, target, prog, meta) {
    const g = this.g;
    const A = this.engine.vision.face.anchors;
    const dir = n.type === 'tiltL' ? -1 : 1;
    const ease = clamp(prog, 0, 1);
    const r = lerp(A.faceRadius + 105, A.faceRadius + 24, ease);
    const hot = prog > 0.88 && prog < 1.12;

    g.save();
    g.strokeStyle = hot ? '#ffffff' : hexA(meta.color, 0.35 + ease * 0.65);
    g.lineWidth = hot ? 6 : 4;
    g.lineCap = 'round';
    g.beginPath();
    const sA = dir > 0 ? -0.52 : Math.PI - 0.52;
    const eA = dir > 0 ? 0.52 : Math.PI + 0.52;
    g.arc(A.faceCenter.x, A.faceCenter.y, r, sA, eA);
    g.stroke();
    g.restore();

    const lx = A.faceCenter.x + dir * (r + 36);
    this.label(dir < 0 ? '↙ 左歪头' : '↗ 右歪头', lx, A.faceCenter.y, 15, meta.color, 'center', 700);
  }

  // ── Free Jam Studio Stage ──
  _drawStudioStage(t) {
    const g = this.g;
    const S = this.engine.studio;
    for (const s of S.strings) {
      this._drawString(s, t, true);
    }

    // Two-hand stretch / mouse-drag preview string
    if (S.preview) {
      const p = S.preview;
      const len = Math.hypot(p.a.x - p.b.x, p.a.y - p.b.y);
      const minLen = p.source === 'hands' ? 125 : 80;
      const heldOk = p.source !== 'hands' || (t - (p.startedAt || 0) >= 0.20);
      const ok = len >= minLen && heldOk;
      const col = ok ? '#63f5b2' : '#ffc84d';
      const instName = INSTRUMENTS[S.selectedInst]?.name || S.selectedInst;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = hexA(col, ok ? 0.35 : 0.2);
      g.lineWidth = 10;
      g.beginPath(); g.moveTo(p.a.x, p.a.y); g.lineTo(p.b.x, p.b.y); g.stroke();
      g.restore();

      g.save();
      g.setLineDash([9, 7]);
      g.lineWidth = 3;
      g.strokeStyle = col;
      g.beginPath();
      g.moveTo(p.a.x, p.a.y);
      g.lineTo(p.b.x, p.b.y);
      g.stroke();
      g.restore();

      for (const e of [p.a, p.b]) {
        g.save();
        g.strokeStyle = col;
        g.lineWidth = 2.5;
        g.beginPath(); g.arc(e.x, e.y, 13 + Math.sin(t * 10) * 2.5, 0, Math.PI * 2); g.stroke();
        g.fillStyle = col;
        g.beginPath(); g.arc(e.x, e.y, 6, 0, Math.PI * 2); g.fill();
        g.restore();
      }
      const msg = ok ? `✨ 松开创建【${instName}】琴弦` : '👐 稳住并向两侧拉开双手…';
      this.label(msg, (p.a.x + p.b.x) / 2, (p.a.y + p.b.y) / 2 - 26, 15, col, 'center', 700);
    } else if (S.handCreate && this.engine.vision.mode === 'camera') {
      // Helpful cue ONLY when handCreate is explicitly enabled & 1 hand is steadily pinched > 0.45s
      const pinched = this.engine.vision.hands.filter(h => h.present && h.pinch && !h.nearFace && (!h.intent || h.intent === 'free') && t - h.pinchT > 0.45);
      if (pinched.length === 1) {
        const h = pinched[0];
        this.label('👌 已捏合 · 另一只手同时捏合拉开可建弦', h.cursor.x, h.cursor.y - 30, 12.5, '#ffc84d', 'center', 700);
      }
    }
  }

  // ── Shared Hands, Trails, Ripples, Particles, Pops ──
  _drawSlashTrails(t) {
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const tr of this.engine.slashTrails) {
      const k = clamp(1 - (t - tr.t) / 0.22, 0, 1);
      g.strokeStyle = hexA(tr.color, k * 0.72);
      g.lineWidth = 8 * k;
      g.beginPath();
      g.moveTo(tr.x0, tr.y0);
      g.lineTo(tr.x1, tr.y1);
      g.stroke();
    }
    g.restore();
  }

  _drawRipples(t) {
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const r of this.engine.ripples) {
      const k = clamp((t - r.t0) / r.dur, 0, 1);
      const rad = lerp(12, r.maxR, 1 - Math.pow(1 - k, 2.5));
      g.strokeStyle = hexA(r.color, (1 - k) * 0.85);
      g.lineWidth = r.lineWidth * (1 - k * 0.6);
      g.beginPath();
      g.arc(r.x, r.y, rad, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }

  _drawParticles() {
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const p of this.engine.particles) {
      const k = clamp(1 - p.age / p.life, 0, 1);
      g.strokeStyle = hexA(p.color, 0.92 * k);
      g.lineWidth = p.size;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      g.stroke();
    }
    g.restore();
  }

  _drawPops(t) {
    const g = this.g;
    for (const p of this.engine.pops) {
      const k = clamp((t - p.t0) / p.dur, 0, 1);
      g.save();
      g.globalAlpha = 1 - k * k;
      this.label(p.text, p.x, p.y - 36 * k, p.size, p.color, 'center', 700);
      g.restore();
    }
  }

  _drawHands(t) {
    const g = this.g;
    const E = this.engine;
    const sens = E.vision.settings.pinchSens;

    for (const h of E.vision.hands) {
      if (!h.present) continue;
      if (h.lm && E.settings.showSkeleton) {
        g.strokeStyle = 'rgba(251,246,233,0.36)';
        g.lineWidth = 1.8;
        g.lineCap = 'round';
        g.beginPath();
        for (const [a, b] of HAND_BONES) {
          g.moveTo(h.lm[a].x, h.lm[a].y);
          g.lineTo(h.lm[b].x, h.lm[b].y);
        }
        g.stroke();
        g.fillStyle = 'rgba(251,246,233,0.82)';
        for (let k = 0; k < 21; k++) {
          g.beginPath(); g.arc(h.lm[k].x, h.lm[k].y, 2.2, 0, Math.PI * 2); g.fill();
        }
      }

      // Glowing playing fingertip
      const sideCol = h.tip.x < STAGE_W * 0.5 ? NOTE_META.handL.color : NOTE_META.handR.color;
      g.save();
      g.strokeStyle = sideCol;
      g.lineWidth = 2.6;
      g.beginPath();
      g.arc(h.tip.x, h.tip.y, 10, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = hexA(sideCol, 0.35);
      g.fill();

      // Music Maker closing amber pinch ring (only shown in Studio mode when handCreate is ON or actively pinching)
      if (E.appMode === 'studio' && (E.studio.handCreate || h.pinch)) {
        const k = clamp(1 - (h.ratio - 0.30 * sens) / (0.55 * sens), 0, 1);
        const r = lerp(20, 8, k);
        g.strokeStyle = h.pinch ? '#ffc84d' : 'rgba(255,200,77,0.52)';
        g.lineWidth = h.pinch ? 3.5 : 1.5;
        g.beginPath();
        g.arc(h.cursor.x, h.cursor.y, r, 0, Math.PI * 2);
        g.stroke();
        if (h.pinch) {
          g.fillStyle = '#ffc84d';
          g.beginPath(); g.arc(h.cursor.x, h.cursor.y, 6, 0, Math.PI * 2); g.fill();
        }
      }
      g.restore();
    }
  }

  // ── Rhythm Game Canvas HUD ──
  _drawGameHUD(t) {
    const g = this.g;
    const E = this.engine;
    const G = E.game;
    if (!G.session) return;

    const { song, totalDuration } = G.session;

    // 1. Center Count-In (3 · 2 · 1)
    if (G.countdownNum > 0 && G.songTime >= 0) {
      this.label(String(G.countdownNum), STAGE_W * 0.5, STAGE_H * 0.44, 118, '#ffc84d', 'center', 800);
      this.label('准备就绪 · 跟着节拍舞动双手与五官!', STAGE_W * 0.5, STAGE_H * 0.57, 18, IVORY, 'center', 600);
    }

    // 2. Top-Center Song Progress & Section Banner
    const barW = 360, barH = 6;
    const bx = STAGE_W * 0.5 - barW * 0.5, by = 72;
    const progress = clamp(G.songTime / Math.max(totalDuration, 1), 0, 1);
    g.fillStyle = 'rgba(255,255,255,0.14)';
    this.rrect(bx, by, barW, barH, 3); g.fill();
    g.fillStyle = song.accent;
    this.rrect(bx, by, barW * progress, barH, 3); g.fill();
    this.label(`${song.title} · ${G.currentSection}`, STAGE_W * 0.5, by + 20, 13, 'rgba(243,239,230,0.82)', 'center', 600);

    // 3. Top-Right Score, Combo & Fever Gauge
    const rx = STAGE_W - 28;
    this.label(Math.round(G.score).toLocaleString(), rx, 92, 34, IVORY, 'right', 800);
    this.label('SCORE', rx, 66, 11, 'rgba(243,239,230,0.6)', 'right', 700);

    if (G.combo >= 2) {
      const pop = 1 + G.beatPulse * 0.1;
      g.save();
      g.translate(rx, 140);
      g.scale(pop, pop);
      this.label(`${G.combo} COMBO`, 0, 0, 24, G.feverLeft > 0 ? '#ffc84d' : '#4ce4f7', 'right', 800);
      g.restore();
    }
    const mult = E.getMultiplier();
    this.label(`倍率 ${mult}×${G.feverLeft > 0 ? ' · FEVER ' + G.feverLeft.toFixed(1) + 's' : ''}`, rx, 168, 13, G.feverLeft > 0 ? '#ffc84d' : '#7ef4b8', 'right', 700);

    // Fever Gauge Bar (top-left)
    const fx = 24, fy = 78, fw = 200, fh = 10;
    const fPct = G.feverLeft > 0 ? G.feverLeft / 8.0 : G.feverGauge / 100;
    this.label(G.feverLeft > 0 ? '🔥 FEVER 狂欢中!' : (G.feverGauge >= 100 ? '🔥 举起双手 / 微笑 / 按 F 爆发!' : 'FEVER 能量'), fx, fy - 14, 12, G.feverGauge >= 100 || G.feverLeft > 0 ? '#ffc84d' : 'rgba(243,239,230,0.72)', 'left', 700);
    g.fillStyle = 'rgba(255,255,255,0.14)';
    this.rrect(fx, fy, fw, fh, 5); g.fill();
    const fGrad = g.createLinearGradient(fx, fy, fx + fw, fy);
    fGrad.addColorStop(0, '#4ce4f7');
    fGrad.addColorStop(0.5, '#c084fc');
    fGrad.addColorStop(1, '#ffc84d');
    g.fillStyle = fGrad;
    this.rrect(fx, fy, fw * clamp(fPct, 0, 1), fh, 5); g.fill();

    // 4. Center-Top Judge Banner
    if (E.feedbackBanner && t - E.feedbackBanner.t0 < 0.72) {
      const k = (t - E.feedbackBanner.t0) / 0.72;
      const sc = k < 0.15 ? lerp(1.3, 1.0, k / 0.15) : 1.0;
      g.save();
      g.globalAlpha = clamp(1 - Math.max(0, k - 0.55) / 0.45, 0, 1);
      g.translate(STAGE_W * 0.5, 134);
      g.scale(sc, sc);
      this.label(E.feedbackBanner.text, 0, 0, 26, E.feedbackBanner.color, 'center', 800);
      g.restore();
    }
  }

  _drawStudioHUD(t) {
    const tr = this.engine.audio.transport;
    const S = this.engine.studio;
    const inst = INSTRUMENTS[S.selectedInst];
    const hint = this.engine.vision.mode === 'camera'
      ? (S.handCreate
          ? `👐 手势建弦已开：左右手同时捏合保持并拉开松手创建【${inst.name}】 · 食指划弦演奏 · 五官联动`
          : `食指划弦演奏 · 捏住弦身拉弯音 · 五官实时联动 · 点下方「👐 手势建弦」可开启双手凌空造弦`)
      : `鼠标拖拽画【${inst.name}】琴弦 · 划过琴弦演奏 · Space张嘴合唱 · W挑眉风铃 · S眨眼鼓点 · ←→歪头滤波`;
    this.label(hint, STAGE_W * 0.5, 76, 13.5, 'rgba(243,239,230,0.85)', 'center', 600);

    if (tr.rec) {
      const txt = tr.rec.phase === 'arm' ? '● 预备倒计时中…' : '● 正在录制循环轨…';
      this.label(txt, STAGE_W * 0.5, 104, 15, tr.rec.phase === 'rec' ? '#ff5a5f' : '#ffc84d', 'center', 700);
    }
  }

  // ── Live 5-Sense + Hand Sensor Telemetry Panel (Bottom-Left) ──
  _drawSensorMeters(t) {
    const g = this.g;
    const F = this.engine.vision.face;
    const m = F.metrics;
    const x0 = 18;
    const panelW = 224, panelH = 100;
    const y0 = this.engine.appMode === 'studio' ? STAGE_H - 252 : STAGE_H - 116;

    g.save();
    const bgG = g.createLinearGradient(x0, y0, x0, y0 + panelH);
    bgG.addColorStop(0, 'rgba(14, 21, 38, 0.84)');
    bgG.addColorStop(1, 'rgba(7, 10, 20, 0.88)');
    g.fillStyle = bgG;
    g.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    g.lineWidth = 1;
    this.rrect(x0, y0, panelW, panelH, 14);
    g.fill();
    g.stroke();

    // Subtle top specular hairline
    const hiG = g.createLinearGradient(x0 + 14, y0, x0 + panelW - 14, y0);
    hiG.addColorStop(0, 'rgba(76,228,247,0)');
    hiG.addColorStop(0.5, 'rgba(76,228,247,0.45)');
    hiG.addColorStop(1, 'rgba(255,200,77,0)');
    g.strokeStyle = hiG;
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x0 + 16, y0 + 0.6); g.lineTo(x0 + panelW - 16, y0 + 0.6); g.stroke();

    const rows = [
      { label: '👄 张嘴', val: m.mouth, active: F.active.mouth, col: NOTE_META.mouth.color },
      { label: '✨ 挑眉', val: m.brow, active: F.active.brow, col: NOTE_META.brow.color },
      { label: '👁 眨眼', val: m.blink, active: F.active.blink, col: NOTE_META.blink.color },
      { label: '🎧 歪头', val: Math.abs(m.roll), active: F.active.tiltLeft || F.active.tiltRight, col: '#ff964f' },
    ];
    rows.forEach((r, idx) => {
      const ry = y0 + 19 + idx * 20;
      this.label(r.label, x0 + 12, ry, 11.5, r.active ? r.col : 'rgba(243,239,230,0.8)', 'left', r.active ? 700 : 500, false);
      const bx = x0 + 74, bw = 134, bh = 6.5;
      g.fillStyle = 'rgba(255,255,255,0.1)';
      this.rrect(bx, ry - bh / 2, bw, bh, 4); g.fill();
      const fillW = bw * clamp(r.val, 0, 1);
      if (fillW > 1) {
        const fg = g.createLinearGradient(bx, ry, bx + bw, ry);
        fg.addColorStop(0, hexA(r.col, 0.65));
        fg.addColorStop(1, r.col);
        g.fillStyle = fg;
        this.rrect(bx, ry - bh / 2, fillW, bh, 4); g.fill();
        if (r.active) {
          g.fillStyle = '#ffffff';
          g.beginPath(); g.arc(bx + fillW, ry, 3.6, 0, Math.PI * 2); g.fill();
        }
      }
    });

    // Bottom-right quick legend in Game mode
    if (this.engine.appMode === 'game') {
      const lx = STAGE_W - 284, ly = STAGE_H - 98;
      g.fillStyle = 'rgba(10, 15, 28, 0.82)';
      g.strokeStyle = 'rgba(255, 255, 255, 0.13)';
      this.rrect(lx, ly, 266, 78, 14); g.fill(); g.stroke();
      const lines = this.engine.vision.mode === 'camera'
        ? [
            '🤚 左右手划弦  ·  👄 张嘴吃音/长唱',
            '✨ 挑眉星光  ·  👁 眨眼脉冲  ·  🎧 歪头滤波',
            '🔥 能量满时：举起双手 / 微笑 / 按 F',
          ]
        : [
            '键 A / D 左右划弦 · 鼠标划过琴弦',
            'Space 张嘴 · W 挑眉 · S 眨眼 · ←→ 歪头',
            '键 F 微笑 / 能量满触发 FEVER 2×',
          ];
      lines.forEach((txt, i) => {
        this.label(txt, lx + 12, ly + 19 + i * 20, 11.5, i === 2 ? '#ffc84d' : 'rgba(243,239,230,0.82)', 'left', 500, false);
      });
    }
    g.restore();
  }
}
