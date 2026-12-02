// ═══════════════════════════════════════════════════════════════════════════════
// FaceBeat Symphony — Dual MediaPipe Vision Engine (HandLandmarker + FaceLandmarker)
// Inherits Music Maker's mirrored cover-fit projection, adaptive smoothing,
// scale-invariant pinch hysteresis, and expands it with 478-point Face Mesh +
// 52 ARKit Blendshapes (mouth, eyebrows, blink/wink, smile, head tilt/yaw)
// plus a full no-camera virtual avatar simulator for keyboard/mouse play.
// ═══════════════════════════════════════════════════════════════════════════════

import { clamp, lerp } from './audio-engine.js';

export const STAGE_W = 1280;
export const STAGE_H = 720;

export const HAND_BONES = [
  [0,1],[1,2],[2,3],[3,4],
  [0,5],[5,6],[6,7],[7,8],
  [5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],
  [13,17],[17,18],[18,19],[19,20],[0,17],
];

// MediaPipe FaceMesh 468/478 contour index tables
export const FACE_OVAL_IDX = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
export const LIP_OUTER_IDX = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
export const LIP_INNER_IDX = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
export const LEFT_EYE_IDX  = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
export const RIGHT_EYE_IDX = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398];
export const LEFT_BROW_IDX = [70, 63, 105, 66, 107];
export const RIGHT_BROW_IDX = [336, 296, 334, 293, 300];

const LOCAL_MP_BASE = new URL('../assets/mediapipe/', import.meta.url).href;
const TRACKER_PATHS = {
  bundle:    LOCAL_MP_BASE + 'vision_bundle.mjs',
  wasm:      LOCAL_MP_BASE + 'wasm',
  handModel: LOCAL_MP_BASE + 'hand_landmarker.task',
  faceModel: LOCAL_MP_BASE + 'face_landmarker.task',
};
const TRACKER_CDN_FALLBACK = {
  bundle:    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
  wasm:      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
  handModel: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  faceModel: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function makeHandSlot() {
  return {
    lm: null,
    raw0: null,
    present: false,
    streak: 0,
    trackId: 0,
    handedness: '',
    score: 0,
    nearFace: false,
    lostDrop: false,
    seen: 0,
    pinch: false,
    pinchDownEdge: false,
    pinchUpEdge: false,
    pc: 0,
    ratio: 1,
    cursor: { x: 0, y: 0 },
    tip: { x: 0, y: 0 },
    prevTip: { x: 0, y: 0 },
    speed: 0,
    palmOpen: false,
    intent: null,
    pinchT: 0,
    pinchStart: null,
    drag: null,
    grab: null,
    lastRelease: -9,
  };
}

export class VisionTracker {
  constructor() {
    this.mode = 'idle'; // idle | camera | sim
    this.video = null;
    this.handTracker = null;
    this.faceTracker = null;
    this.delegate = { hand: '', face: '' };
    this.lastVT = -1;
    this.lastTsMs = 0;
    this.frames = 0;
    this.fpsT = 0;
    this.trackFps = 0;

    // Sensitivity settings (user-tunable)
    this.settings = {
      pinchSens: 1.0,
      mouthSens: 1.0,
      browSens: 1.0,
      blinkSens: 1.0,
      tiltSens: 1.0,
      faceHandGuard: true,
    };
    this._nextHandTrackId = 1;

    // Baseline neutral calibration
    this.baseline = { mouth: 0.04, brow: 0.06, smile: 0.05, roll: 0 };
    this._calibSamples = [];
    this._calibrating = false;

    // Hand state (2 slots)
    this.hands = [makeHandSlot(), makeHandSlot()];

    // Face state (anchors + smoothed metrics + edge triggers)
    this.face = this._createDefaultFace();

    // Virtual / keyboard-mouse simulation state
    this.keys = new Set();
    this.mouse = { x: STAGE_W * 0.5, y: STAGE_H * 0.5, px: STAGE_W * 0.5, py: STAGE_H * 0.5, down: false, inside: false, shift: false };
    this._simSlashL = 0;
    this._simSlashR = 0;
    this._simPinchL = false;
    this._simPinchR = false;
  }

  _createDefaultFace() {
    return {
      present: false,
      seen: 0,
      lm: null,
      // Anchor points in 1280x720 stage coordinates
      anchors: {
        faceCenter: { x: STAGE_W * 0.5, y: STAGE_H * 0.44 },
        faceRadius: 138,
        forehead: { x: STAGE_W * 0.5, y: STAGE_H * 0.26 },
        chin: { x: STAGE_W * 0.5, y: STAGE_H * 0.625 },
        leftCheek: { x: STAGE_W * 0.435, y: STAGE_H * 0.49 },
        rightCheek: { x: STAGE_W * 0.565, y: STAGE_H * 0.49 },
        mouthCenter: { x: STAGE_W * 0.5, y: STAGE_H * 0.545 },
        mouthWidth: 74,
        mouthHeight: 16,
        leftEye: { x: STAGE_W * 0.452, y: STAGE_H * 0.415 },
        rightEye: { x: STAGE_W * 0.548, y: STAGE_H * 0.415 },
        leftIris: { x: STAGE_W * 0.452, y: STAGE_H * 0.415 },
        rightIris: { x: STAGE_W * 0.548, y: STAGE_H * 0.415 },
        eyesMid: { x: STAGE_W * 0.5, y: STAGE_H * 0.415 },
        interEye: 112,
        rollRad: 0,
        browCenter: { x: STAGE_W * 0.5, y: STAGE_H * 0.345 },
        noseTip: { x: STAGE_W * 0.5, y: STAGE_H * 0.475 },
      },
      // True 3D Head Orientation (radians for Three.js YXZ order: +yaw turns right, +pitch nods down, -roll tilts CW)
      pose: { pitch: 0, yaw: 0, roll: 0 },
      // Smoothed normalized expression metrics (0..1, roll/yaw -1..1)
      raw: { mouth: 0, brow: 0, blinkL: 0, blinkR: 0, smile: 0, pucker: 0, roll: 0, yaw: 0 },
      metrics: { mouth: 0, brow: 0, blinkL: 0, blinkR: 0, blink: 0, smile: 0, pucker: 0, roll: 0, yaw: 0 },
      // Active latched boolean states (hysteresis)
      active: {
        mouth: false,
        brow: false,
        blink: false,
        blinkL: false,
        blinkR: false,
        smile: false,
        tiltLeft: false,
        tiltRight: false,
      },
      // Single-frame rising edge events
      edges: {
        mouthDown: false,
        mouthUp: false,
        browUp: false,
        blink: false,
        winkLeft: false,
        winkRight: false,
        smileUp: false,
        tiltLeft: false,
        tiltRight: false,
        nod: false,
      },
      cooldowns: { mouth: -9, brow: -9, blink: -9, tilt: -9, smile: -9, nod: -9 },
      _prevNoseY: null,
      _nodVel: 0,
    };
  }

  async startCamera(videoEl, onStatus = () => {}) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('当前浏览器环境不支持摄像头接口，请使用 Chrome / Edge 在 HTTPS 环境下打开');
    }
    onStatus('正在请求摄像头权限…');
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
    } catch (firstErr) {
      // Fallback to unconstrained video if device rejects 1280x720 or facingMode
      if (firstErr?.name === 'OverconstrainedError' || firstErr?.name === 'ConstraintNotSatisfiedError') {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } else if (firstErr?.name === 'NotAllowedError' || firstErr?.name === 'PermissionDeniedError') {
        throw new Error('摄像头权限被拒绝：请在浏览器地址栏允许摄像头权限后重试');
      } else if (firstErr?.name === 'NotFoundError' || firstErr?.name === 'DevicesNotFoundError') {
        throw new Error('未检测到可用摄像头设备，请检查系统摄像头连接。');
      } else if (firstErr?.name === 'NotReadableError') {
        throw new Error('摄像头正被其他应用或另一个标签页占用，请关闭占用后重试。');
      } else {
        throw firstErr;
      }
    }

    // Stop any previous stream before attaching the new one
    this.stopCameraStream();
    this.video = videoEl;
    videoEl.srcObject = stream;
    videoEl.muted = true;
    videoEl.playsInline = true;
    await videoEl.play();

    // Immediately switch to camera mode so the user sees their live feed right away!
    this.lastVT = -1;
    this.mode = 'camera';
    this.face = this._createDefaultFace();
    this.hands = [makeHandSlot(), makeHandSlot()];

    // Load MediaPipe models (prefer self-hosted local assets, fall back to CDN if unavailable)
    if (!this._wasmFiles) {
      onStatus('摄像头已开启！正在加载 MediaPipe 视觉引擎…');
      try {
        this._visionMod = this._visionMod || await import(TRACKER_PATHS.bundle);
        this._wasmFiles = await this._visionMod.FilesetResolver.forVisionTasks(TRACKER_PATHS.wasm);
      } catch (_) {
        this._visionMod = await import(TRACKER_CDN_FALLBACK.bundle);
        this._wasmFiles = await this._visionMod.FilesetResolver.forVisionTasks(TRACKER_CDN_FALLBACK.wasm);
      }
    }
    const vision = this._visionMod;
    const files = this._wasmFiles;

    if (!this.handTracker) {
      onStatus('正在加载手势识别模型 (HandLandmarker)…');
      const mkHand = (modelPath, delegate) => vision.HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: modelPath, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.72,
        minHandPresenceConfidence: 0.70,
        minTrackingConfidence: 0.65,
      });
      const handAttempts = [
        [TRACKER_PATHS.handModel, 'GPU'],
        [TRACKER_PATHS.handModel, 'CPU'],
        [TRACKER_CDN_FALLBACK.handModel, 'GPU'],
        [TRACKER_CDN_FALLBACK.handModel, 'CPU'],
      ];
      let lastErr = null;
      for (const [mPath, del] of handAttempts) {
        try {
          this.handTracker = await mkHand(mPath, del);
          this.delegate.hand = del;
          lastErr = null;
          break;
        } catch (err) { lastErr = err; }
      }
      if (!this.handTracker && lastErr) throw lastErr;
    }

    if (!this.faceTracker) {
      onStatus('正在加载五官表情模型 (FaceLandmarker)…');
      const mkFace = (modelPath, delegate) => vision.FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: modelPath, delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.48,
        minFacePresenceConfidence: 0.48,
        minTrackingConfidence: 0.48,
      });
      const faceAttempts = [
        [TRACKER_PATHS.faceModel, 'GPU'],
        [TRACKER_PATHS.faceModel, 'CPU'],
        [TRACKER_CDN_FALLBACK.faceModel, 'GPU'],
        [TRACKER_CDN_FALLBACK.faceModel, 'CPU'],
      ];
      let lastErr = null;
      for (const [mPath, del] of faceAttempts) {
        try {
          this.faceTracker = await mkFace(mPath, del);
          this.delegate.face = del;
          lastErr = null;
          break;
        } catch (err) { lastErr = err; }
      }
      if (!this.faceTracker && lastErr) throw lastErr;
    }

    this.beginCalibration();
    onStatus('识别引擎就绪！');
  }

  stopCameraStream() {
    if (this.video && this.video.srcObject) {
      try {
        for (const tr of this.video.srcObject.getTracks()) tr.stop();
      } catch (_) {}
      this.video.srcObject = null;
    }
  }

  startSimulation() {
    this.stopCameraStream();
    this.mode = 'sim';
    this.face = this._createDefaultFace();
    this.face.present = true;
    this.hands = [makeHandSlot(), makeHandSlot()];
  }

  beginCalibration() {
    this._calibSamples = [];
    this._calibrating = true;
  }

  videoFit() {
    const v = this.video;
    const vw = (v && v.videoWidth) || STAGE_W;
    const vh = (v && v.videoHeight) || STAGE_H;
    const sc = Math.max(STAGE_W / vw, STAGE_H / vh);
    return { vw, vh, sc, ox: (STAGE_W - vw * sc) / 2, oy: (STAGE_H - vh * sc) / 2 };
  }

  _clearEdges() {
    const e = this.face.edges;
    for (const k in e) e[k] = false;
    for (const h of this.hands) {
      h.pinchDownEdge = false;
      h.pinchUpEdge = false;
      h.lostDrop = false;
    }
  }

  triggerKeySlash(side) {
    if (side === 'left') this._simSlashL = 0.24;
    if (side === 'right') this._simSlashR = 0.24;
  }

  triggerKeyNod() {
    this._simNodPending = true;
  }

  update(t, dt) {
    this._clearEdges();
    if (this._simNodPending) {
      this._simNodPending = false;
      this.face.edges.nod = true;
    }
    if (this.mode === 'camera') {
      this._updateCamera(t, dt);
      // Allow keyboard hybrid triggers even in camera mode!
      this._applyKeyboardHybrid(t, dt);
    } else if (this.mode === 'sim') {
      this._updateSimulation(t, dt);
    }
  }

  _updateCamera(t, dt) {
    const v = this.video;
    if (!v || v.readyState < 2 || v.currentTime === this.lastVT) return;
    this.lastVT = v.currentTime;

    const ts = Math.max(Math.round(performance.now()), this.lastTsMs + 1);
    this.lastTsMs = ts;
    const f = this.videoFit();
    const mapPt = p => ({ x: STAGE_W - (p.x * f.vw * f.sc + f.ox), y: p.y * f.vh * f.sc + f.oy, z: p.z || 0 });

    this.frames++;
    if (t - this.fpsT > 1) {
      this.trackFps = Math.round(this.frames / (t - this.fpsT));
      this.frames = 0;
      this.fpsT = t;
    }

    // 1. FaceLandmarker FIRST so same-frame face bounds power ghost-hand suppression!
    if (this.faceTracker) {
      try {
        const res = this.faceTracker.detectForVideo(v, ts);
        const lmRaw = res.faceLandmarks && res.faceLandmarks[0];
        const bsRaw = res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories;
        const matRaw = res.facialTransformationMatrixes && res.facialTransformationMatrixes[0] && res.facialTransformationMatrixes[0].data;
        if (lmRaw) {
          const lm = lmRaw.map(mapPt);
          this._processFace(lm, bsRaw || [], t, matRaw || null);
        } else if (this.face.present && t - this.face.seen > 0.45) {
          this.face.present = false;
        }
      } catch (err) {
        console.warn('FaceLandmarker frame error:', err);
      }
    }

    // 2. HandLandmarker with confidence, anatomical & face-region ghost suppression
    if (this.handTracker) {
      try {
        const res = this.handTracker.detectForVideo(v, ts);
        const rawLms = res.landmarks || [];
        const rawHnd = res.handednesses || [];
        const dets = [];
        for (let i = 0; i < rawLms.length; i++) {
          const lm = rawLms[i].map(mapPt);
          const h0 = rawHnd[i] && rawHnd[i][0];
          const score = h0 && typeof h0.score === 'number' ? h0.score : 1.0;
          const side = h0 ? h0.categoryName : '';
          if (this._isPlausibleHand(lm, score)) {
            dets.push({ lm, score, side });
          }
        }
        this._processHands(dets, t, dt);
      } catch (err) {
        console.warn('HandLandmarker frame error:', err);
      }
    }
  }

  _inFaceEllipse(pt, scaleX = 1.08, scaleY = 1.15) {
    if (!this.face.present || !pt) return false;
    const fc = this.face.anchors.faceCenter;
    const fr = Math.max(this.face.anchors.faceRadius || 125, 65);
    const dx = (pt.x - fc.x) / (fr * scaleX);
    const dy = (pt.y - fc.y) / (fr * scaleY);
    return (dx * dx + dy * dy) <= 1.0;
  }

  // Reject face/cheek/ear/glasses ghost hands & distorted low-confidence skeletons
  _isPlausibleHand(lm, score) {
    if (!lm || lm.length < 21) return false;
    if (score < 0.75) return false;

    const palmLen = dist(lm[0], lm[9]);
    const palmWid = dist(lm[5], lm[17]);
    if (palmLen < 42 || palmLen > 420 || palmWid < 18) return false;
    const aspect = palmWid / palmLen;
    if (aspect < 0.16 || aspect > 1.45) return false;

    // Knuckle-to-wrist distances must be anatomically consistent (kills ear/glasses distortions)
    const d5 = dist(lm[0], lm[5]);
    const d9 = palmLen;
    const d13 = dist(lm[0], lm[13]);
    const d17 = dist(lm[0], lm[17]);
    const maxK = Math.max(d5, d9, d13, d17);
    const minK = Math.max(Math.min(d5, d9, d13, d17), 1);
    if (maxK / minK > 2.25) return false;

    // Finger & bounding box sanity checks
    if (dist(lm[5], lm[8]) > palmLen * 2.05 || dist(lm[9], lm[12]) > palmLen * 2.15) return false;
    const maxReach = Math.max(dist(lm[0], lm[4]), dist(lm[0], lm[8]), dist(lm[0], lm[12]));
    if (maxReach < palmLen * 0.85) return false;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let k = 0; k < 21; k++) {
      const p = lm[k];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    if ((maxX - minX) * (maxY - minY) < 2400) return false;

    // Cross-model Face/Cheek/Ear/Glasses Ghost Suppression
    if (this.settings.faceHandGuard && this.face.present) {
      const palmPts = [lm[0], lm[5], lm[9], lm[13], lm[17]];
      let palmInFace = 0;
      for (const p of palmPts) {
        if (this._inFaceEllipse(p, 1.12, 1.16)) palmInFace++;
      }
      const wristCenterIn = this._inFaceEllipse(lm[0], 1.12, 1.16) && this._inFaceEllipse(lm[9], 1.12, 1.16);
      const tipsInFace = this._inFaceEllipse(lm[4], 1.06, 1.10) && this._inFaceEllipse(lm[8], 1.06, 1.10);
      if (palmInFace >= 3 || (wristCenterIn && tipsInFace)) return false;
      if (palmInFace >= 2 || wristCenterIn) {
        const fr = this.face.anchors.faceRadius || 130;
        if (score < 0.96 || palmLen < fr * 0.62) return false;
      }
    }
    return true;
  }

  // Anti-scramble handedness-aware bipartite tracking + 3-frame confirmation + clean pinch hysteresis
  _processHands(dets, t, dt) {
    const slots = this.hands;
    // Highest-confidence detections take priority when deduplicating
    dets.sort((a, b) => b.score - a.score);
    const D = [];
    for (const d of dets) {
      const dup = D.some(e =>
        dist(e.lm[9], d.lm[9]) < 95 ||
        (dist(e.lm[0], d.lm[0]) < 85 && dist(e.lm[8], d.lm[8]) < 95) ||
        (e.side && d.side && e.side === d.side && dist(e.lm[9], d.lm[9]) < 190)
      );
      if (!dup) D.push(d);
    }
    D.length = Math.min(D.length, 2);

    const taken = [false, false], assign = [null, null], dUsed = [];
    const pairs = [];
    D.forEach((d, i) => slots.forEach((h, j) => {
      if (h.streak > 0 && h.raw0) {
        const dd = dist(d.lm[0], h.raw0);
        if (dd <= 260) {
          const sidePen = h.handedness && d.side && h.handedness !== d.side ? 220 : 0;
          pairs.push({ i, j, cost: dd + sidePen });
        }
      }
    }));
    pairs.sort((a, b) => a.cost - b.cost);
    for (const p of pairs) {
      if (dUsed[p.i] || taken[p.j]) continue;
      assign[p.j] = D[p.i];
      taken[p.j] = true;
      dUsed[p.i] = true;
    }
    D.forEach((d, i) => {
      if (dUsed[i]) return;
      const j = !taken[0] ? 0 : !taken[1] ? 1 : -1;
      if (j < 0) return;
      assign[j] = d;
      taken[j] = true;
      const h = slots[j];
      h.lm = null;
      h.streak = 0;
      h.present = false;
      h.pinch = false;
      h.pc = 0;
      h.intent = null;
      h.drag = null;
      h.grab = null;
      h.trackId = ++this._nextHandTrackId;
    });

    for (let j = 0; j < 2; j++) {
      const h = slots[j];
      const d = assign[j];
      if (!d) {
        if (!h.present) {
          h.streak = 0;
          h.lm = null;
          h.raw0 = null;
          h.handedness = '';
          continue;
        }
        const grace = h.pinch ? 0.22 : 0.16;
        if (t - h.seen > grace) {
          // Mark tracking dropout (do NOT emit pinchUpEdge so dropouts never accidentally create strings!)
          h.lostDrop = true;
          h.present = false;
          h.streak = 0;
          h.lm = null;
          h.raw0 = null;
          h.handedness = '';
          h.score = 0;
          h.nearFace = false;
          h.pinch = false;
          h.pc = 0;
          h.palmOpen = false;
        }
        continue;
      }
      const stepDt = Math.max(h.seen ? t - h.seen : dt || 0.033, 0.008);
      h.raw0 = d.lm[0];
      h.score = d.score;
      if (d.side) h.handedness = d.side;
      h.streak++;
      if (!h.lm) {
        h.lm = d.lm.map(p => ({ ...p }));
        h.prevTip = { ...d.lm[8] };
      } else {
        h.prevTip = { ...h.lm[8] };
        for (let k = 0; k < 21; k++) {
          const a = clamp(dist(d.lm[k], h.lm[k]) / 22, 0.28, 0.85);
          h.lm[k].x += a * (d.lm[k].x - h.lm[k].x);
          h.lm[k].y += a * (d.lm[k].y - h.lm[k].y);
        }
      }
      h.seen = t;
      const lm = h.lm;
      h.cursor = { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 };
      h.tip = { x: lm[8].x, y: lm[8].y };

      // 3-frame entry confirmation eliminates 1-2 frame ghost flashes
      const wasPresent = h.present;
      h.present = h.streak >= 3;
      if (!h.present) {
        h.speed = 0;
        continue;
      }
      if (!wasPresent) {
        h.prevTip = { ...h.tip };
      }
      h.speed = dist(h.tip, h.prevTip) / stepDt;

      // Flag if hand is hovering over the expanded face/glasses zone (blocks accidental pinches near face)
      h.nearFace = this.settings.faceHandGuard && this.face.present && (
        this._inFaceEllipse(lm[0], 1.18, 1.22) ||
        this._inFaceEllipse(lm[9], 1.18, 1.22) ||
        (this._inFaceEllipse(lm[4], 1.12, 1.16) && this._inFaceEllipse(lm[8], 1.12, 1.16))
      );

      const size = Math.max(dist(lm[0], lm[9]), dist(lm[5], lm[17]) * 1.25, 1);
      // True thumb-tip to index-tip distance (eliminates false pinches on relaxed/angled hands)
      const pinchDist = dist(lm[4], lm[8]);
      h.ratio = pinchDist / size;

      const sens = this.settings.pinchSens;
      const down = 0.30 * sens, up = 0.46 * sens;
      const validPinchPose = !h.nearFace && dist(lm[8], lm[0]) > size * 0.62 && dist(lm[4], lm[0]) > size * 0.58;
      if (!h.pinch) {
        if (h.ratio < down && validPinchPose) {
          if (++h.pc >= 3) {
            h.pinch = true;
            h.pc = 0;
            h.pinchDownEdge = true;
            h.pinchT = t;
            h.pinchStart = { ...h.cursor };
          }
        } else h.pc = 0;
      } else {
        if (h.ratio > up || h.nearFace) {
          if (++h.pc >= 2) {
            h.pinch = false;
            h.pc = 0;
            h.pinchUpEdge = true;
            h.lastRelease = t;
          }
        } else h.pc = 0;
      }

      // Open palm raised detection (for Fever activation)
      const extCount =
        (dist(lm[8], lm[0]) > dist(lm[6], lm[0]) * 1.12 ? 1 : 0) +
        (dist(lm[12], lm[0]) > dist(lm[10], lm[0]) * 1.12 ? 1 : 0) +
        (dist(lm[16], lm[0]) > dist(lm[14], lm[0]) * 1.12 ? 1 : 0) +
        (dist(lm[20], lm[0]) > dist(lm[18], lm[0]) * 1.12 ? 1 : 0);
      h.palmOpen = !h.pinch && !h.nearFace && extCount >= 4 && lm[9].y < STAGE_H * 0.62;
    }
  }

  _processFace(lm, categories, t, matRaw = null) {
    const F = this.face;
    F.present = true;
    F.seen = t;
    F.lm = lm;

    // Extract blendshapes dictionary
    const bs = {};
    for (const c of categories) bs[c.categoryName] = c.score;

    // Compute exact AR anchors in mirrored canvas coordinates
    const pLeftOuter = lm[33], pLeftInner = lm[133];
    const pRightInner = lm[362], pRightOuter = lm[263];
    const eyeA = { x: (pLeftOuter.x + pLeftInner.x) * 0.5, y: (pLeftOuter.y + pLeftInner.y) * 0.5 };
    const eyeB = { x: (pRightInner.x + pRightOuter.x) * 0.5, y: (pRightInner.y + pRightOuter.y) * 0.5 };
    // Sort visually so leftEye is always left on screen
    const leftEye = eyeA.x < eyeB.x ? eyeA : eyeB;
    const rightEye = eyeA.x < eyeB.x ? eyeB : eyeA;
    const eyesMid = { x: (leftEye.x + rightEye.x) * 0.5, y: (leftEye.y + rightEye.y) * 0.5 };
    const interEye = Math.max(dist(leftEye, rightEye), 30);

    const upperLip = lm[13], lowerLip = lm[14];
    const lipL = lm[61], lipR = lm[291];
    const mouthCenter = { x: (upperLip.x + lowerLip.x) * 0.5, y: (upperLip.y + lowerLip.y) * 0.5 };
    const mouthWidth = Math.max(dist(lipL, lipR), 28);
    const mouthGap = dist(upperLip, lowerLip);
    const browCenter = {
      x: (lm[105].x + lm[334].x) * 0.5,
      y: Math.min(lm[105].y, lm[334].y) - interEye * 0.12,
    };
    const noseTip = lm[1];
    const forehead = lm[10], chin = lm[152];
    const cheekA = lm[205] || leftEye, cheekB = lm[425] || rightEye;
    const leftCheek = cheekA.x < cheekB.x ? cheekA : cheekB;
    const rightCheek = cheekA.x < cheekB.x ? cheekB : cheekA;
    // Exact 478-point iris centers (468 & 473) sorted visually left/right
    const irisA = lm[468] || eyeA, irisB = lm[473] || eyeB;
    const leftIris = irisA.x < irisB.x ? irisA : irisB;
    const rightIris = irisA.x < irisB.x ? irisB : irisA;
    const faceCenter = { x: (forehead.x + chin.x) * 0.5, y: (forehead.y + chin.y) * 0.5 };
    const faceRadius = Math.max(dist(forehead, chin) * 0.54, 70);

    // Smooth anchors slightly for silky AR HUD stability
    const smoothPt = (dst, src, k = 0.45) => { dst.x = lerp(dst.x, src.x, k); dst.y = lerp(dst.y, src.y, k); };
    smoothPt(F.anchors.leftEye, leftEye, 0.55);
    smoothPt(F.anchors.rightEye, rightEye, 0.55);
    smoothPt(F.anchors.leftIris, leftIris, 0.62);
    smoothPt(F.anchors.rightIris, rightIris, 0.62);
    smoothPt(F.anchors.eyesMid, eyesMid, 0.55);
    smoothPt(F.anchors.forehead, forehead, 0.52);
    smoothPt(F.anchors.chin, chin, 0.52);
    smoothPt(F.anchors.leftCheek, leftCheek, 0.48);
    smoothPt(F.anchors.rightCheek, rightCheek, 0.48);
    smoothPt(F.anchors.mouthCenter, mouthCenter, 0.55);
    smoothPt(F.anchors.browCenter, browCenter, 0.52);
    smoothPt(F.anchors.noseTip, noseTip, 0.55);
    smoothPt(F.anchors.faceCenter, faceCenter, 0.45);
    F.anchors.faceRadius = lerp(F.anchors.faceRadius, faceRadius, 0.35);
    F.anchors.interEye = lerp(F.anchors.interEye, interEye, 0.45);
    F.anchors.mouthWidth = lerp(F.anchors.mouthWidth, mouthWidth, 0.4);
    F.anchors.mouthHeight = lerp(F.anchors.mouthHeight, Math.max(mouthGap, 12), 0.5);

    // Head roll, yaw & pitch (true 3D 6-DOF head pose for WebGL Three.js AR models!)
    const rollRad = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);
    F.anchors.rollRad = lerp(F.anchors.rollRad, rollRad, 0.45);
    const rawRoll = clamp(rollRad / 0.38, -1.2, 1.2);
    const earL = lm[234] || leftCheek, earR = lm[454] || rightCheek;
    const earMidX = (earL.x + earR.x) * 0.5;
    const earMidY = (earL.y + earR.y) * 0.5;
    const faceW = Math.max(Math.abs(earR.x - earL.x), interEye * 1.45);
    const rawYaw = clamp((noseTip.x - earMidX) / (faceW * 0.34), -1.1, 1.1);
    const rawPitchNorm = clamp(((noseTip.y - earMidY) - faceRadius * 0.12) / (faceRadius * 0.46), -0.95, 0.95);

    // Fuse MediaPipe 4x4 transformation matrix (when available) with sign-safe mirrored landmarks!
    let targetYaw = rawYaw * 0.78;
    let targetPitch = rawPitchNorm * 0.56;
    if (matRaw && matRaw.length === 16) {
      // Column-major 4x4 matrix from FaceLandmarker (before selfie horizontal mirror)
      const r02 = matRaw[8], r12 = matRaw[9], r22 = matRaw[10];
      const matYaw = -Math.atan2(r02, r22); // mirror horizontally so +yaw turns right on screen
      const matPitch = Math.asin(clamp(-r12, -0.92, 0.92));
      if (Number.isFinite(matYaw) && Number.isFinite(matPitch)) {
        targetYaw = clamp(matYaw * 0.85 + targetYaw * 0.15, -1.05, 1.05);
        targetPitch = clamp(matPitch * 0.85 + targetPitch * 0.15, -0.75, 0.75);
      }
    }
    F.pose.yaw = lerp(F.pose.yaw, targetYaw, 0.42);
    F.pose.pitch = lerp(F.pose.pitch, targetPitch, 0.42);
    F.pose.roll = lerp(F.pose.roll, -rollRad, 0.45);

    // Hip-Hop Head Nod detector (sharp downward nod impulse relative to face scale!)
    if (F._prevNoseY != null) {
      const dyNorm = (noseTip.y - F._prevNoseY) / Math.max(faceRadius, 60);
      F._nodVel = lerp(F._nodVel, dyNorm, 0.6);
      if (dyNorm > 0.085 && t - F.cooldowns.nod > 0.34) {
        F.edges.nod = true;
        F.cooldowns.nod = t;
      }
    }
    F._prevNoseY = noseTip.y;

    // Combine ARKit blendshapes with geometric landmark fallback
    const mar = clamp((mouthGap / mouthWidth - 0.08) / 0.52, 0, 1);
    const rawMouth = Math.max(bs.jawOpen || 0, mar * 0.88);
    const rawBrow = Math.max(
      bs.browInnerUp || 0,
      ((bs.browOuterUpLeft || 0) + (bs.browOuterUpRight || 0)) * 0.58
    );
    const rawBlinkL = bs.eyeBlinkLeft || 0;
    const rawBlinkR = bs.eyeBlinkRight || 0;
    const rawSmile = ((bs.mouthSmileLeft || 0) + (bs.mouthSmileRight || 0)) * 0.5;
    const rawPucker = bs.mouthPucker || 0;

    F.raw = { mouth: rawMouth, brow: rawBrow, blinkL: rawBlinkL, blinkR: rawBlinkR, smile: rawSmile, pucker: rawPucker, roll: rawRoll, yaw: rawYaw };

    // Neutral calibration collection (first ~24 stable frames)
    if (this._calibrating) {
      this._calibSamples.push({ mouth: rawMouth, brow: rawBrow, smile: rawSmile, roll: rawRoll });
      if (this._calibSamples.length >= 22) {
        const avg = k => this._calibSamples.reduce((s, x) => s + x[k], 0) / this._calibSamples.length;
        this.baseline.mouth = clamp(avg('mouth'), 0, 0.18);
        this.baseline.brow = clamp(avg('brow'), 0, 0.25);
        this.baseline.smile = clamp(avg('smile'), 0, 0.25);
        this.baseline.roll = clamp(avg('roll'), -0.25, 0.25);
        this._calibrating = false;
      }
    }

    // Apply baseline subtraction + responsiveness smoothing
    const calMouth = clamp((rawMouth - this.baseline.mouth * 0.7) / Math.max(0.42, 1 - this.baseline.mouth), 0, 1);
    const calBrow = clamp((rawBrow - this.baseline.brow * 0.85) / Math.max(0.35, 0.65 - this.baseline.brow * 0.5), 0, 1);
    const calSmile = clamp((rawSmile - this.baseline.smile * 0.75) / 0.65, 0, 1);
    const calRoll = clamp(rawRoll - this.baseline.roll, -1, 1);

    const m = F.metrics;
    m.mouth  = lerp(m.mouth, calMouth, 0.55);
    m.brow   = lerp(m.brow, calBrow, 0.52);
    m.blinkL = lerp(m.blinkL, rawBlinkL, 0.65);
    m.blinkR = lerp(m.blinkR, rawBlinkR, 0.65);
    m.blink  = Math.max(m.blinkL, m.blinkR);
    m.smile  = lerp(m.smile, calSmile, 0.35);
    m.pucker = lerp(m.pucker, rawPucker, 0.45);
    m.roll   = lerp(m.roll, calRoll, 0.36);
    m.yaw    = lerp(m.yaw, rawYaw, 0.36);

    this._evaluateFaceTriggers(t);
  }

  _evaluateFaceTriggers(t) {
    const F = this.face;
    const m = F.metrics;
    const a = F.active;
    const e = F.edges;
    const cd = F.cooldowns;

    // 1. Mouth Open (hysteresis)
    const mOn = clamp(0.28 / this.settings.mouthSens, 0.12, 0.55);
    const mOff = mOn * 0.68;
    if (!a.mouth && m.mouth > mOn && t - cd.mouth > 0.14) {
      a.mouth = true;
      e.mouthDown = true;
      cd.mouth = t;
    } else if (a.mouth && m.mouth < mOff) {
      a.mouth = false;
      e.mouthUp = true;
    }

    // 2. Eyebrow Raise (hysteresis)
    const bOn = clamp(0.32 / this.settings.browSens, 0.14, 0.62);
    const bOff = bOn * 0.62;
    if (!a.brow && m.brow > bOn && t - cd.brow > 0.18) {
      a.brow = true;
      e.browUp = true;
      cd.brow = t;
    } else if (a.brow && m.brow < bOff) {
      a.brow = false;
    }

    // 3. Eye Blink / Wink (hysteresis + anti-flutter)
    const blOn = clamp(0.42 / this.settings.blinkSens, 0.22, 0.72);
    const blOff = blOn * 0.58;
    const anyBlink = m.blink > blOn;
    if (!a.blink && anyBlink && t - cd.blink > 0.16) {
      a.blink = true;
      e.blink = true;
      cd.blink = t;
      if (m.blinkL > blOn && m.blinkR < blOff * 1.1) e.winkLeft = true;
      if (m.blinkR > blOn && m.blinkL < blOff * 1.1) e.winkRight = true;
    } else if (a.blink && m.blink < blOff) {
      a.blink = false;
    }

    // 4. Smile
    if (!a.smile && m.smile > 0.48 && t - cd.smile > 0.4) {
      a.smile = true;
      e.smileUp = true;
      cd.smile = t;
    } else if (a.smile && m.smile < 0.30) {
      a.smile = false;
    }

    // 5. Head Tilt Left / Right
    const tOn = clamp(0.32 / this.settings.tiltSens, 0.16, 0.62);
    const tOff = tOn * 0.62;
    if (!a.tiltLeft && m.roll < -tOn && t - cd.tilt > 0.24) {
      a.tiltLeft = true;
      e.tiltLeft = true;
      cd.tilt = t;
    } else if (a.tiltLeft && m.roll > -tOff) {
      a.tiltLeft = false;
    }
    if (!a.tiltRight && m.roll > tOn && t - cd.tilt > 0.24) {
      a.tiltRight = true;
      e.tiltRight = true;
      cd.tilt = t;
    } else if (a.tiltRight && m.roll < tOff) {
      a.tiltRight = false;
    }
  }

  // Hybrid keyboard triggers in camera mode (helpful for debugging or accessibility)
  _applyKeyboardHybrid(t, dt) {
    const F = this.face;
    if (this.keys.has('Space') || this.keys.has('KeyJ')) {
      F.metrics.mouth = Math.max(F.metrics.mouth, 0.85);
      if (!F.active.mouth) { F.active.mouth = true; F.edges.mouthDown = true; }
    }
    if (this.keys.has('KeyW') || this.keys.has('KeyI')) {
      F.metrics.brow = Math.max(F.metrics.brow, 0.88);
      if (!F.active.brow) { F.active.brow = true; F.edges.browUp = true; }
    }
    if (this.keys.has('KeyS') || this.keys.has('KeyK')) {
      F.metrics.blink = Math.max(F.metrics.blink, 0.92);
      if (!F.active.blink) { F.active.blink = true; F.edges.blink = true; }
    }
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyZ')) {
      F.metrics.roll = -0.78;
      if (!F.active.tiltLeft) { F.active.tiltLeft = true; F.edges.tiltLeft = true; }
    }
    if (this.keys.has('ArrowRight') || this.keys.has('KeyC')) {
      F.metrics.roll = 0.78;
      if (!F.active.tiltRight) { F.active.tiltRight = true; F.edges.tiltRight = true; }
    }
    this._simSlashL = Math.max(0, this._simSlashL - dt);
    this._simSlashR = Math.max(0, this._simSlashR - dt);
  }

  // Full Virtual Face + Virtual Hands simulation for no-camera play
  _updateSimulation(t, dt) {
    const F = this.face;
    F.present = true;
    F.seen = t;
    const m = F.metrics;

    const targetMouth = (this.keys.has('Space') || this.keys.has('KeyJ')) ? 0.92 : 0.04;
    const targetBrow  = (this.keys.has('KeyW') || this.keys.has('KeyI')) ? 0.92 : 0.04;
    const targetBlink = (this.keys.has('KeyS') || this.keys.has('KeyK')) ? 0.95 : 0.02;
    const targetSmile = this.keys.has('KeyF') ? 0.9 : 0.08;
    const targetRoll  = (this.keys.has('ArrowLeft') || this.keys.has('KeyZ')) ? -0.78
                      : (this.keys.has('ArrowRight') || this.keys.has('KeyC')) ? 0.78 : 0;

    m.mouth  = lerp(m.mouth, targetMouth, clamp(dt * 18, 0.25, 1));
    m.brow   = lerp(m.brow, targetBrow, clamp(dt * 18, 0.25, 1));
    m.blink  = lerp(m.blink, targetBlink, clamp(dt * 24, 0.35, 1));
    m.blinkL = m.blink;
    m.blinkR = m.blink;
    m.smile  = lerp(m.smile, targetSmile, clamp(dt * 12, 0.2, 1));
    m.roll   = lerp(m.roll, targetRoll, clamp(dt * 14, 0.2, 1));

    // Gentle living idle motion on virtual avatar anchors
    const bob = Math.sin(t * 2.1) * 5;
    const cx = STAGE_W * 0.5 + m.roll * 26;
    const cy = STAGE_H * 0.44 + bob;
    const tiltRad = m.roll * 0.34;
    const cos = Math.cos(tiltRad), sin = Math.sin(tiltRad);
    const rot = (dx, dy) => ({ x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos });

    F.anchors.faceCenter = { x: cx, y: cy };
    F.anchors.faceRadius = 132;
    F.anchors.forehead = rot(0, -124);
    F.anchors.chin = rot(0, 128);
    F.anchors.leftCheek = rot(-66, 26);
    F.anchors.rightCheek = rot(66, 26);
    F.anchors.leftEye = rot(-52, -20);
    F.anchors.rightEye = rot(52, -20);
    F.anchors.leftIris = rot(-52, -20);
    F.anchors.rightIris = rot(52, -20);
    F.anchors.eyesMid = rot(0, -20);
    F.anchors.interEye = 104;
    F.anchors.rollRad = tiltRad;
    F.anchors.browCenter = rot(0, -68 - m.brow * 14);
    F.anchors.noseTip = rot(0, 14);
    F.anchors.mouthCenter = rot(0, 62 + m.mouth * 8);
    F.anchors.mouthWidth = 68 + m.smile * 16;
    F.anchors.mouthHeight = 14 + m.mouth * 42;

    // Gentle living 3D head motion in Simulation Mode so 3D PBR masks/shades show true depth & parallax!
    const mouseYaw = this.mouse.inside ? clamp((this.mouse.x - STAGE_W * 0.5) / (STAGE_W * 0.5) * 0.28, -0.32, 0.32) : 0;
    const mousePitch = this.mouse.inside ? clamp((this.mouse.y - STAGE_H * 0.5) / (STAGE_H * 0.5) * 0.14, -0.18, 0.18) : 0;
    F.pose.yaw = lerp(F.pose.yaw, Math.sin(t * 0.85) * 0.22 + mouseYaw, 0.12);
    F.pose.pitch = lerp(F.pose.pitch, Math.cos(t * 0.65) * 0.06 + mousePitch - m.brow * 0.08, 0.12);
    F.pose.roll = lerp(F.pose.roll, -tiltRad, 0.25);

    this._evaluateFaceTriggers(t);

    // Virtual hands driven by A/D slash + Q/E pinch + Mouse
    this._simSlashL = Math.max(0, this._simSlashL - dt);
    this._simSlashR = Math.max(0, this._simSlashR - dt);

    const hL = this.hands[0], hR = this.hands[1];
    const slashProgL = this._simSlashL > 0 ? 1 - this._simSlashL / 0.24 : 0;
    const slashProgR = this._simSlashR > 0 ? 1 - this._simSlashR / 0.24 : 0;

    // Left virtual hand
    hL.present = true;
    hL.streak = 10;
    hL.trackId = 1;
    hL.handedness = 'Left';
    hL.score = 1;
    hL.nearFace = false;
    hL.seen = t;
    hL.prevTip = { ...hL.tip };
    const lx = this._simSlashL > 0 ? lerp(110, 355, slashProgL) : 210 + Math.sin(t * 2.4) * 14;
    const ly = this._simSlashL > 0 ? lerp(290, 440, slashProgL) : 370 + Math.cos(t * 1.9) * 16;
    hL.tip = { x: lx, y: ly };
    hL.cursor = { x: lx, y: ly };
    hL.speed = dist(hL.tip, hL.prevTip) / Math.max(dt, 0.016);
    const pL = this.keys.has('KeyQ');
    if (pL && !hL.pinch) { hL.pinchDownEdge = true; hL.pinchT = t; }
    if (!pL && hL.pinch) { hL.pinchUpEdge = true; hL.lastRelease = t; }
    hL.pinch = pL;
    hL.ratio = pL ? 0.16 : 0.72;
    hL.palmOpen = this.keys.has('KeyF');

    // Right virtual hand (tracks mouse when inside canvas, or KeyD slash)
    hR.present = true;
    hR.streak = 10;
    hR.trackId = 2;
    hR.handedness = 'Right';
    hR.score = 1;
    hR.nearFace = false;
    hR.seen = t;
    hR.prevTip = { ...hR.tip };
    let rx, ry;
    if (this._simSlashR > 0) {
      rx = lerp(STAGE_W - 110, STAGE_W - 355, slashProgR);
      ry = lerp(290, 440, slashProgR);
    } else if (this.mouse.inside) {
      rx = this.mouse.x;
      ry = this.mouse.y;
    } else {
      rx = STAGE_W - 210 - Math.sin(t * 2.4) * 14;
      ry = 370 + Math.cos(t * 1.9) * 16;
    }
    hR.tip = { x: rx, y: ry };
    hR.cursor = { x: rx, y: ry };
    hR.speed = dist(hR.tip, hR.prevTip) / Math.max(dt, 0.016);
    const pR = this.keys.has('KeyE');
    if (pR && !hR.pinch) { hR.pinchDownEdge = true; hR.pinchT = t; }
    if (!pR && hR.pinch) { hR.pinchUpEdge = true; hR.lastRelease = t; }
    hR.pinch = pR;
    hR.ratio = pR ? 0.16 : 0.72;
    hR.palmOpen = this.keys.has('KeyF');
  }
}
