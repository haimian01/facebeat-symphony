// ═══════════════════════════════════════════════════════════════════════════════
// FaceBeat Symphony — Live Microphone & File MPC Vocal Sampler (IndexedDB)
// Records real human voice ("要要切克闹 / 吆 / Check") or imports local audio
// files (.mp3/.wav/.m4a/.ogg), auto-trims silence, peak-normalizes for 0ms
// latency punch, generates waveform peaks, and persists across page reloads.
// ═══════════════════════════════════════════════════════════════════════════════

import { clamp, encodeWavBlob } from './audio-engine.js';

export const SAMPLER_PADS = [
  { id: 0, defaultLabel: '要要切克闹!', fallbackClip: 'chop_yoyocheck', color: '#ff4d6d', hint: '对着麦喊「要要切克闹！」' },
  { id: 1, defaultLabel: '吆! (Yo!)',   fallbackClip: 'chop_yao',       color: '#ffc84d', hint: '短促有力喊一声「吆！」' },
  { id: 2, defaultLabel: 'Check!',      fallbackClip: 'chop_check',     color: '#4ce4f7', hint: '脆生生喊「Check！」' },
  { id: 3, defaultLabel: 'Yeah!',       fallbackClip: 'chop_yeah',      color: '#63f5b2', hint: '自信拖尾喊「Yeah！」' },
  { id: 4, defaultLabel: 'Check It Out!', fallbackClip: 'chop_checkit', color: '#c084fc', hint: '节奏感念「Check it out！」' },
  { id: 5, defaultLabel: '自由采样',     fallbackClip: 'adlib_ayy',      color: '#ff964f', hint: '录任何口头禅或导入人声文件' },
];

const DB_NAME = 'facebeat-vocal-samples-v1';
const STORE_NAME = 'pads';
const MAX_REC_SEC = 3.5;
const MAX_IMPORT_SEC = 5.0;

// Trim leading/trailing silence + peak-normalize to 0.92 + anti-click fades
export function trimAndNormalizeBuffer(ctx, srcBuf, maxSec = MAX_IMPORT_SEC) {
  const sr = srcBuf.sampleRate;
  const numCh = srcBuf.numberOfChannels;
  const totalLen = srcBuf.length;
  if (!totalLen) return srcBuf;

  // Mix down mono envelope for reliable silence boundary detection
  const ch0 = srcBuf.getChannelData(0);
  const ch1 = numCh > 1 ? srcBuf.getChannelData(1) : null;

  let peak = 0;
  for (let i = 0; i < totalLen; i++) {
    const v = ch1 ? Math.max(Math.abs(ch0[i]), Math.abs(ch1[i])) : Math.abs(ch0[i]);
    if (v > peak) peak = v;
  }
  if (peak < 0.002) {
    // Near-silent recording; keep up to 0.4s so decode never creates a 0-length buffer
    const fallbackLen = Math.max(1, Math.min(totalLen, Math.floor(sr * 0.4)));
    const out = ctx.createBuffer(1, fallbackLen, sr);
    out.getChannelData(0).set(ch0.subarray(0, fallbackLen));
    return out;
  }

  // Adaptive threshold: catch true vocal onset without clipping consonants
  const startThresh = Math.max(0.016, peak * 0.055);
  const endThresh = Math.max(0.012, peak * 0.04);

  let start = 0;
  for (let i = 0; i < totalLen; i++) {
    const v = ch1 ? Math.max(Math.abs(ch0[i]), Math.abs(ch1[i])) : Math.abs(ch0[i]);
    if (v >= startThresh) { start = i; break; }
  }
  let end = totalLen - 1;
  for (let i = totalLen - 1; i >= start; i--) {
    const v = ch1 ? Math.max(Math.abs(ch0[i]), Math.abs(ch1[i])) : Math.abs(ch0[i]);
    if (v >= endThresh) { end = i; break; }
  }

  // Tiny pre-roll (10ms) and smooth release tail (40ms)
  start = Math.max(0, start - Math.floor(sr * 0.01));
  end = Math.min(totalLen, end + Math.floor(sr * 0.04));

  const maxSamples = Math.floor(sr * maxSec);
  if (end - start > maxSamples) end = start + maxSamples;
  const outLen = Math.max(Math.floor(sr * 0.08), end - start);
  const actualEnd = Math.min(totalLen, start + outLen);
  const finalLen = Math.max(1, actualEnd - start);

  // Peak-normalize mono output (clean centered vocal chop in the mix)
  const out = ctx.createBuffer(1, finalLen, sr);
  const dst = out.getChannelData(0);
  const gain = Math.min(8.0, 0.92 / peak);
  const fadeIn = Math.min(Math.floor(sr * 0.005), Math.floor(finalLen * 0.12));
  const fadeOut = Math.min(Math.floor(sr * 0.018), Math.floor(finalLen * 0.25));

  for (let i = 0; i < finalLen; i++) {
    const idx = start + i;
    const raw = ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx];
    let s = clamp(raw * gain, -0.98, 0.98);
    if (i < fadeIn) s *= i / Math.max(1, fadeIn);
    else if (i >= finalLen - fadeOut) s *= (finalLen - 1 - i) / Math.max(1, fadeOut);
    dst[i] = s;
  }
  return out;
}

export function computeWaveformPeaks(audioBuffer, bars = 42) {
  const peaks = new Array(bars).fill(0.08);
  if (!audioBuffer || !audioBuffer.length) return peaks;
  const data = audioBuffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / bars));
  let maxP = 0.001;
  for (let b = 0; b < bars; b++) {
    let p = 0;
    const off = b * step;
    const end = Math.min(data.length, off + step);
    for (let i = off; i < end; i++) {
      const v = Math.abs(data[i]);
      if (v > p) p = v;
    }
    peaks[b] = p;
    if (p > maxP) maxP = p;
  }
  for (let b = 0; b < bars; b++) {
    peaks[b] = clamp(peaks[b] / maxP, 0.06, 1.0);
  }
  return peaks;
}

export class VocalSampler {
  constructor(audio) {
    this.audio = audio;
    this.pads = SAMPLER_PADS.map(p => ({
      id: p.id,
      label: p.defaultLabel,
      defaultLabel: p.defaultLabel,
      fallbackClip: p.fallbackClip,
      color: p.color,
      hint: p.hint,
      buffer: null,
      duration: 0,
      peaks: null,
      source: 'builtin', // 'builtin' | 'mic' | 'file'
    }));

    this.recordingPad = -1;
    this.recStartTime = 0;
    this.recLevel = 0;
    this._mediaRec = null;
    this._micStream = null;
    this._recChunks = [];
    this._recTimer = null;
    this._meterRaf = null;
    this._meterAnalyser = null;
    this._meterSource = null;
    this._dbPromise = null;
    this.onChange = null;
    this.onMeter = null;

    // Attach to AudioEngine so mouth/hype playback can access user samples seamlessly
    this.audio.attachSampler(this);
  }

  _notify() {
    if (this.onChange) this.onChange();
  }

  hasCustomSamples() {
    return this.pads.some(p => !!p.buffer);
  }

  customCount() {
    return this.pads.filter(p => !!p.buffer).length;
  }

  getPopulatedPads() {
    return this.pads.filter(p => !!p.buffer);
  }

  // ── IndexedDB Persistence ──
  _openDB() {
    if (this._dbPromise) return this._dbPromise;
    this._dbPromise = new Promise(resolve => {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
    return this._dbPromise;
  }

  async _savePadDB(pad, wavBlob) {
    const db = await this._openDB();
    if (!db) return;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put({
          id: pad.id,
          label: pad.label,
          source: pad.source,
          duration: pad.duration,
          peaks: pad.peaks,
          wavBlob,
          updatedAt: Date.now(),
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) { resolve(false); }
    });
  }

  async _deletePadDB(padId) {
    const db = await this._openDB();
    if (!db) return;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(padId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) { resolve(false); }
    });
  }

  async restoreFromDB() {
    const db = await this._openDB();
    if (!db) return 0;
    const rows = await new Promise(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (_) { resolve([]); }
    });
    if (!rows.length) return 0;

    // Decode saved blobs lazily when AudioContext is initialized, or right now via OfflineAudioContext
    let loaded = 0;
    for (const row of rows) {
      const pad = this.pads[row.id];
      if (!pad || !row.wavBlob) continue;
      pad.label = row.label || pad.defaultLabel;
      pad.source = row.source || 'mic';
      pad.duration = row.duration || 0;
      pad.peaks = row.peaks || null;
      pad._pendingBlob = row.wavBlob;
      loaded++;
    }
    if (loaded > 0) {
      await this.decodePendingBlobs();
      this._notify();
    }
    return loaded;
  }

  async decodePendingBlobs() {
    const pending = this.pads.filter(p => p._pendingBlob && !p.buffer);
    if (!pending.length) return;
    // Decode using OfflineAudioContext so restoring doesn't require a user gesture first
    let decodeCtx = this.audio.ctx;
    if (!decodeCtx) {
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (OAC) decodeCtx = new OAC(1, 44100, 44100);
      else decodeCtx = this.audio.init();
    }
    for (const pad of pending) {
      try {
        const arr = await pad._pendingBlob.arrayBuffer();
        const buf = await decodeCtx.decodeAudioData(arr.slice(0));
        pad.buffer = buf;
        pad.duration = buf.duration;
        if (!pad.peaks) pad.peaks = computeWaveformPeaks(buf);
        pad._pendingBlob = null;
      } catch (err) {
        console.warn('Failed to decode saved vocal pad:', pad.id, err);
      }
    }
  }

  // ── Direct AudioBuffer ingestion (used by mic recording, file import & automated verification) ──
  async setPadBuffer(padIdx, rawBuffer, { label = null, source = 'file', maxSec = MAX_IMPORT_SEC } = {}) {
    const pad = this.pads[padIdx];
    if (!pad || !rawBuffer) return null;
    const ctx = this.audio.init();
    const trimmed = trimAndNormalizeBuffer(ctx, rawBuffer, maxSec);
    pad.buffer = trimmed;
    pad.duration = trimmed.duration;
    pad.peaks = computeWaveformPeaks(trimmed);
    pad.source = source;
    if (label && label.trim()) pad.label = label.trim().slice(0, 18);
    pad._pendingBlob = null;

    const wavBlob = encodeWavBlob(trimmed);
    await this._savePadDB(pad, wavBlob);
    this._notify();
    return pad;
  }

  // ── Local Audio File Import (.mp3 / .wav / .m4a / .ogg / .webm) ──
  async importFile(padIdx, file) {
    const pad = this.pads[padIdx];
    if (!pad || !file) return null;
    const ctx = this.audio.init();
    const arr = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr.slice(0));
    const cleanName = (file.name || '').replace(/\.[^/.]+$/, '').trim().slice(0, 16);
    // Keep preset label on pads 0..4 unless user imported into Pad 5 ("自由采样")
    const nextLabel = padIdx === 5 && cleanName ? cleanName : pad.label;
    return this.setPadBuffer(padIdx, decoded, { label: nextLabel, source: 'file', maxSec: MAX_IMPORT_SEC });
  }

  // ── Live Microphone Recording ──
  async startRecording(padIdx) {
    if (this.recordingPad >= 0) {
      await this.stopRecording();
      return { stopped: true };
    }
    const pad = this.pads[padIdx];
    if (!pad) return { error: '无效采样槽位' };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('当前浏览器不支持麦克风录音，请使用 Chrome/Edge 或点击「📁 导入」本地音频');
    }
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('当前浏览器不支持 MediaRecorder 录音，请点击「📁 导入」本地音频');
    }

    const ctx = this.audio.init();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this._micStream = stream;

    // Live voice level meter while recording
    try {
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      src.connect(an);
      this._meterSource = src;
      this._meterAnalyser = an;
      const buf = new Uint8Array(an.frequencyBinCount);
      const tickMeter = () => {
        if (this.recordingPad < 0) return;
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const d = (buf[i] - 128) / 128;
          sum += d * d;
        }
        this.recLevel = clamp(Math.sqrt(sum / buf.length) * 4.5, 0, 1);
        const elapsed = (performance.now() - this.recStartTime) / 1000;
        if (this.onMeter) this.onMeter(this.recordingPad, this.recLevel, Math.max(0, MAX_REC_SEC - elapsed));
        this._meterRaf = requestAnimationFrame(tickMeter);
      };
      this._meterRaf = requestAnimationFrame(tickMeter);
    } catch (_) {}

    const mimes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    const mimeType = mimes.find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
    const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

    this._recChunks = [];
    this._mediaRec = mr;
    this.recordingPad = padIdx;
    this.recStartTime = performance.now();

    mr.ondataavailable = e => {
      if (e.data && e.data.size > 0) this._recChunks.push(e.data);
    };

    const finishedPromise = new Promise(resolve => {
      mr.onstop = async () => {
        const recPadIdx = padIdx;
        const chunks = this._recChunks.slice();
        this._cleanupRecResources();
        try {
          const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
          if (blob.size < 200) {
            this._notify();
            resolve(null);
            return;
          }
          const arr = await blob.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          const updated = await this.setPadBuffer(recPadIdx, decoded, { source: 'mic', maxSec: MAX_REC_SEC });
          resolve(updated);
        } catch (err) {
          console.warn('Mic vocal decode failed:', err);
          this._notify();
          resolve(null);
        }
      };
    });
    this._recFinishedPromise = finishedPromise;

    mr.start();
    this._notify();

    // Auto-stop at MAX_REC_SEC so sample stays snappy
    this._recTimer = setTimeout(() => {
      if (this.recordingPad === padIdx) this.stopRecording();
    }, MAX_REC_SEC * 1000);

    return { started: true, finished: finishedPromise };
  }

  async stopRecording() {
    clearTimeout(this._recTimer);
    this._recTimer = null;
    const mr = this._mediaRec;
    const p = this._recFinishedPromise;
    if (mr && mr.state !== 'inactive') {
      try { mr.stop(); } catch (_) {}
    } else {
      this._cleanupRecResources();
      this._notify();
    }
    return p ? await p : null;
  }

  _cleanupRecResources() {
    clearTimeout(this._recTimer);
    this._recTimer = null;
    if (this._meterRaf) cancelAnimationFrame(this._meterRaf);
    this._meterRaf = null;
    if (this._meterSource) {
      try { this._meterSource.disconnect(); } catch (_) {}
      this._meterSource = null;
    }
    this._meterAnalyser = null;
    if (this._micStream) {
      for (const tr of this._micStream.getTracks()) {
        try { tr.stop(); } catch (_) {}
      }
      this._micStream = null;
    }
    this._mediaRec = null;
    this.recordingPad = -1;
    this.recLevel = 0;
  }

  async renamePad(padIdx, label) {
    const pad = this.pads[padIdx];
    if (!pad) return;
    const clean = (label || '').trim().slice(0, 18) || pad.defaultLabel;
    pad.label = clean;
    if (pad.buffer) {
      await this._savePadDB(pad, encodeWavBlob(pad.buffer));
    }
    this._notify();
  }

  async clearPad(padIdx) {
    const pad = this.pads[padIdx];
    if (!pad) return;
    pad.buffer = null;
    pad.duration = 0;
    pad.peaks = null;
    pad.source = 'builtin';
    pad.label = pad.defaultLabel;
    pad._pendingBlob = null;
    await this._deletePadDB(padIdx);
    this._notify();
  }

  async clearAll() {
    if (this.recordingPad >= 0) await this.stopRecording();
    for (const p of this.pads) {
      p.buffer = null;
      p.duration = 0;
      p.peaks = null;
      p.source = 'builtin';
      p.label = p.defaultLabel;
      p._pendingBlob = null;
      await this._deletePadDB(p.id);
    }
    this._notify();
  }
}
