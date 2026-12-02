// ═══════════════════════════════════════════════════════════════════════════════
// FaceBeat Symphony — 4 Handcrafted Multi-Modal Rhythm Tracks
// Note types:
//   handL     — 左手拨弦 (Cyan)      -> Left Virtual String
//   handR     — 右手拨弦 (Coral)     -> Right Virtual String
//   mouth     — 张嘴吃音 (Emerald)   -> Mouth Sonic Ring (single vocal/808 bite)
//   mouthHold — 张嘴合唱 (Emerald+)  -> Mouth Sustained Vocal/Lead (hold open!)
//   brow      — 挑眉星光 (Gold)      -> Brow Starlight Arc
//   blink     — 眨眼脉冲 (Violet)    -> Eye Pulse Reticles
//   tiltL     — 左歪头波 (Orange)    -> Head Tilt Left (Dark Filter + Echo)
//   tiltR     — 右歪头波 (Orange)    -> Head Tilt Right (Bright Filter + Echo)
// ═══════════════════════════════════════════════════════════════════════════════

import { SCALES, PROGS, scaleDegree } from './audio-engine.js';

export const NOTE_META = {
  handL:     { label: '左手拨弦', short: '左弦', color: '#4ce4f7', icon: '🤚', keyHint: 'A / 左手划弦', category: 'hand' },
  handR:     { label: '右手拨弦', short: '右弦', color: '#ff648b', icon: '✋', keyHint: 'D / 右手划弦', category: 'hand' },
  mouth:     { label: '张嘴吞音', short: '张嘴', color: '#63f5b2', icon: '👄', keyHint: 'Space / 张大嘴', category: 'face' },
  mouthHold: { label: '张嘴合唱', short: '长音', color: '#39f09c', icon: '🎤', keyHint: '按住Space / 持续张嘴', category: 'face' },
  brow:      { label: '挑眉星光', short: '挑眉', color: '#ffc84d', icon: '✨', keyHint: 'W / 挑高眉毛', category: 'face' },
  blink:     { label: '眨眼脉冲', short: '眨眼', color: '#c084fc', icon: '👁', keyHint: 'S / 眨眼', category: 'face' },
  tiltL:     { label: '左歪头滤镜', short: '左歪', color: '#ff964f', icon: '↙', keyHint: '← / 向左歪头', category: 'face' },
  tiltR:     { label: '右歪头滤镜', short: '右歪', color: '#ff964f', icon: '↗', keyHint: '→ / 向右歪头', category: 'face' },
};

// Build MIDI notes from song key, scale, bar chord degree, and scale step offset
function degreeMidi(song, bar, degOffset, oct = 4) {
  const sc = SCALES[song.scale];
  const parent = sc.parent;
  const chordDeg = PROGS[parent][bar % 4];
  return scaleDegree(parent, song.key, oct, chordDeg + degOffset);
}

function chordMidis(song, bar, oct = 3) {
  const sc = SCALES[song.scale];
  const parent = sc.parent;
  const chordDeg = PROGS[parent][bar % 4];
  return [0, 2, 4].map(d => scaleDegree(parent, song.key, oct, chordDeg + d));
}

function finalizeChart(song, rawNotes) {
  const spb = 60 / song.bpm;
  rawNotes.sort((a, b) => a.beat - b.beat);
  return rawNotes.map((n, idx) => ({
    id: idx + 1,
    beat: n.beat,
    time: n.beat * spb,
    durBeats: n.durBeats || 0,
    dur: (n.durBeats || 0) * spb,
    type: n.type,
    inst: n.inst,
    notes: n.notes || null,
    drum: n.drum || null,
    u: n.u != null ? n.u : 0.5,
    vel: n.vel || 0.85,
    vocalTimbre: n.vocalTimbre || null,
    section: n.section || '',
    state: 'pending', // pending | holding | hit | missed
    holdAcc: 0,
    judge: null,
  }));
}

// ── Track 1: 霓虹初遇 (Neon Pulse — Lo-Fi · 92 BPM · 入门) ──
function buildNeonPulse(song) {
  const N = [];
  const add = (bar, subBeat, type, opts = {}) => {
    const beat = 4 + bar * 4 + subBeat; // 1-bar (4 beats) groove count-in
    N.push({ beat, type, ...opts });
  };

  for (let bar = 0; bar < song.bars; bar++) {
    const sec = bar < 4 ? '热身 · 手势起音' : bar < 8 ? '主歌 · 五官觉醒' : bar < 12 ? '副歌 · 颜手共鸣' : '终章 · 梦幻和声';
    if (bar < 4) {
      // Intro: gentle left/right harp & piano plucks + first mouth & brow taste
      add(bar, 0, 'handL', { inst: 'harp', notes: [degreeMidi(song, bar, 0, 4)], u: 0.35, section: sec });
      add(bar, 2, 'handR', { inst: 'epiano', notes: [degreeMidi(song, bar, 2, 4)], u: 0.62, section: sec });
      if (bar === 1 || bar === 3) {
        add(bar, 3, 'mouth', { inst: 'voices', notes: chordMidis(song, bar, 3), section: sec });
      }
      if (bar === 2) {
        add(bar, 3, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 4, 5)], section: sec });
      }
    } else if (bar < 8) {
      // Verse: introduce blink percussion + mouth sustain + alternating plucks
      add(bar, 0, 'handL', { inst: 'harp', notes: [degreeMidi(song, bar, 0, 4)], u: 0.28, section: sec });
      add(bar, 1, 'blink', { inst: 'drums', drum: 'rim', section: sec });
      add(bar, 2, 'handR', { inst: 'kalimba', notes: [degreeMidi(song, bar, 4, 4)], u: 0.72, section: sec });
      if (bar % 2 === 0) {
        add(bar, 3, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
      } else {
        add(bar, 2.5, 'mouthHold', { inst: 'voices', notes: chordMidis(song, bar, 3), durBeats: 1.5, section: sec });
      }
    } else if (bar < 12) {
      // Chorus: rich groove combining hands, mouth, brow, blink, and gentle tilt
      add(bar, 0, 'handL', { inst: 'harp', notes: [degreeMidi(song, bar, 0, 4), degreeMidi(song, bar, 2, 4)], u: 0.3, section: sec });
      add(bar, 1, 'handR', { inst: 'kalimba', notes: [degreeMidi(song, bar, 4, 4)], u: 0.65, section: sec });
      add(bar, 2, 'mouth', { inst: 'voices', notes: chordMidis(song, bar, 4), section: sec });
      add(bar, 3, 'blink', { inst: 'drums', drum: 'clap', section: sec });
      if (bar === 9) add(bar, 3.5, 'tiltL', { inst: 'synth', notes: [degreeMidi(song, bar, 2, 4)], section: sec });
      else if (bar === 11) add(bar, 3.5, 'tiltR', { inst: 'synth', notes: [degreeMidi(song, bar, 4, 4)], section: sec });
      else add(bar, 1.5, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
    } else {
      // Finale: expressive vocal sustain + cascading strings + starry finale
      add(bar, 0, 'handL', { inst: 'harp', notes: [degreeMidi(song, bar, 0, 4)], u: 0.25, section: sec });
      add(bar, 1, 'handR', { inst: 'epiano', notes: [degreeMidi(song, bar, 2, 4)], u: 0.55, section: sec });
      add(bar, 2, 'mouthHold', { inst: 'voices', notes: chordMidis(song, bar, 3), durBeats: 1.5, section: sec });
      if (bar === song.bars - 1) {
        add(bar, 3.5, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5), degreeMidi(song, bar, 9, 5)], section: sec });
      } else {
        add(bar, 1.5, 'blink', { inst: 'drums', drum: 'rim', section: sec });
      }
    }
  }
  return finalizeChart(song, N);
}

// ── Track 2: 丝路幻弦 (Silk Road Mirage — Maqsum Hijaz · 104 BPM · 进阶) ──
function buildSilkMirage(song) {
  const N = [];
  const add = (bar, subBeat, type, opts = {}) => {
    N.push({ beat: 4 + bar * 4 + subBeat, type, ...opts });
  };
  const riffL = [0, 1, 2, 1];
  const riffR = [4, 3, 2, 5];

  for (let bar = 0; bar < song.bars; bar++) {
    const sec = bar < 4 ? '大漠序曲 · 乌德独奏' : bar < 10 ? '丝路律动 · 手鼓与眨眼' : bar < 16 ? '高潮 · 西塔琴与吟唱' : '星夜余韵';
    const dL = riffL[bar % riffL.length];
    const dR = riffR[bar % riffR.length];

    if (bar < 4) {
      add(bar, 0, 'handL', { inst: 'oud', notes: [degreeMidi(song, bar, dL, 3)], u: 0.32, section: sec });
      add(bar, 1.5, 'handR', { inst: 'qanun', notes: [degreeMidi(song, bar, dR, 4)], u: 0.68, section: sec });
      add(bar, 3, 'blink', { inst: 'handdrums', drum: 'tak', section: sec });
      if (bar === 3) add(bar, 2, 'mouth', { inst: 'flute', notes: [degreeMidi(song, bar, 4, 4)], section: sec });
    } else if (bar < 10) {
      add(bar, 0, 'handL', { inst: 'oud', notes: [degreeMidi(song, bar, dL, 3)], u: 0.25 + (bar % 3) * 0.18, section: sec });
      add(bar, 1, 'blink', { inst: 'handdrums', drum: 'tak', section: sec });
      add(bar, 2, 'handR', { inst: 'qanun', notes: [degreeMidi(song, bar, dR, 4)], u: 0.72 - (bar % 2) * 0.2, section: sec });
      if (bar % 2 === 0) {
        add(bar, 3, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
      } else {
        add(bar, 2.5, 'mouthHold', { inst: 'flute', notes: [degreeMidi(song, bar, 4, 4)], durBeats: 1.25, section: sec });
      }
      if (bar === 7) add(bar, 3.5, 'tiltR', { inst: 'sitar', notes: [degreeMidi(song, bar, 5, 3)], section: sec });
    } else if (bar < 16) {
      add(bar, 0, 'handL', { inst: 'sitar', notes: [degreeMidi(song, bar, dL, 3)], u: 0.3, section: sec });
      add(bar, 0.75, 'handR', { inst: 'qanun', notes: [degreeMidi(song, bar, dR, 4)], u: 0.7, section: sec });
      add(bar, 1.5, 'blink', { inst: 'handdrums', drum: 'riq', section: sec });
      add(bar, 2, 'mouth', { inst: 'voices', notes: chordMidis(song, bar, 3), section: sec });
      add(bar, 3, 'handL', { inst: 'oud', notes: [degreeMidi(song, bar, dL + 2, 3)], u: 0.58, section: sec });
      if (bar % 2 === 0) add(bar, 3.5, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
      else add(bar, 3.5, bar % 4 === 1 ? 'tiltL' : 'tiltR', { inst: 'sitar', notes: [degreeMidi(song, bar, 3, 4)], section: sec });
    } else {
      add(bar, 0, 'handL', { inst: 'oud', notes: [degreeMidi(song, bar, 0, 3)], u: 0.4, section: sec });
      add(bar, 1.5, 'mouthHold', { inst: 'voices', notes: chordMidis(song, bar, 3), durBeats: 2.0, section: sec });
      add(bar, 3.5, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
    }
  }
  return finalizeChart(song, N);
}

// ── Track 3: 赛博狂潮 (Cyber Synthwave — House · 120 BPM · 挑战) ──
function buildCyberWave(song) {
  const N = [];
  const add = (bar, subBeat, type, opts = {}) => {
    N.push({ beat: 4 + bar * 4 + subBeat, type, ...opts });
  };

  for (let bar = 0; bar < song.bars; bar++) {
    const sec = bar < 4 ? '启动序列' : bar < 12 ? '霓虹加速 · 四拍律动' : bar < 20 ? '过载狂欢 · 颜手连击' : '超新星收尾';
    if (bar < 4) {
      add(bar, 0, 'handL', { inst: 'synth', notes: [degreeMidi(song, bar, 0, 4)], u: 0.3, section: sec });
      add(bar, 2, 'handR', { inst: 'steelpan', notes: [degreeMidi(song, bar, 4, 4)], u: 0.7, section: sec });
      add(bar, 3, 'blink', { inst: 'drums', drum: 'clap', section: sec });
    } else if (bar < 12) {
      add(bar, 0, 'handL', { inst: 'synth', notes: [degreeMidi(song, bar, (bar % 4), 4)], u: 0.25 + (bar % 3) * 0.2, section: sec });
      add(bar, 1, 'blink', { inst: 'drums', drum: 'clap', section: sec });
      add(bar, 1.5, 'handR', { inst: 'steelpan', notes: [degreeMidi(song, bar, 4 + (bar % 2), 4)], u: 0.72, section: sec });
      add(bar, 2.5, 'mouth', { inst: 'trumpet', notes: [degreeMidi(song, bar, 2, 4)], section: sec });
      if (bar % 2 === 0) add(bar, 3.5, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
      else add(bar, 3.25, bar % 4 === 1 ? 'tiltL' : 'tiltR', { inst: 'synth', notes: [degreeMidi(song, bar, 5, 4)], section: sec });
    } else if (bar < 20) {
      // High-energy peak
      add(bar, 0, 'handL', { inst: 'synth', notes: [degreeMidi(song, bar, 0, 4)], u: 0.24, section: sec });
      add(bar, 0.5, 'handR', { inst: 'steelpan', notes: [degreeMidi(song, bar, 2, 4)], u: 0.76, section: sec });
      add(bar, 1, 'blink', { inst: 'drums', drum: 'clap', section: sec });
      if (bar % 4 === 0) {
        add(bar, 2, 'mouthHold', { inst: 'voices', notes: chordMidis(song, bar, 4), durBeats: 1.75, section: sec });
      } else {
        add(bar, 2, 'mouth', { inst: 'synth', notes: chordMidis(song, bar, 3), section: sec });
        add(bar, 2.5, 'handL', { inst: 'guitar', notes: [degreeMidi(song, bar, 4, 4)], u: 0.6, section: sec });
        add(bar, 3, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
        add(bar, 3.5, 'handR', { inst: 'steelpan', notes: [degreeMidi(song, bar, 5, 4)], u: 0.42, section: sec });
      }
      if (bar === 15) add(bar, 3.5, 'tiltL', { inst: 'synth', notes: [degreeMidi(song, bar, 6, 4)], section: sec });
      if (bar === 19) add(bar, 3.5, 'tiltR', { inst: 'synth', notes: [degreeMidi(song, bar, 7, 4)], section: sec });
    } else {
      add(bar, 0, 'handL', { inst: 'synth', notes: [degreeMidi(song, bar, 0, 4)], u: 0.35, section: sec });
      add(bar, 1, 'handR', { inst: 'steelpan', notes: [degreeMidi(song, bar, 4, 4)], u: 0.65, section: sec });
      add(bar, 2, 'mouthHold', { inst: 'voices', notes: chordMidis(song, bar, 4), durBeats: 1.5, section: sec });
      add(bar, 3.5, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
    }
  }
  return finalizeChart(song, N);
}

// ── Track 4: 街头律动 (Trap Bounce — Trap · 132 BPM · 大师) ──
function buildTrapBounce(song) {
  const N = [];
  const add = (bar, subBeat, type, opts = {}) => {
    N.push({ beat: 4 + bar * 4 + subBeat, type, ...opts });
  };

  for (let bar = 0; bar < song.bars; bar++) {
    const sec = bar < 4 ? '低音集结' : bar < 12 ? '808 冲击 · 疾风拨弦' : bar < 20 ? '大师段落 · 全五官狂飙' : '终极绝杀';
    if (bar < 4) {
      add(bar, 0, 'mouth', { inst: 'sub', notes: [degreeMidi(song, bar, 0, 1)], section: sec });
      add(bar, 1.5, 'handL', { inst: 'marimba', notes: [degreeMidi(song, bar, 2, 4)], u: 0.4, section: sec });
      add(bar, 2.5, 'handR', { inst: 'egtr', notes: [degreeMidi(song, bar, 4, 3)], u: 0.65, section: sec });
      add(bar, 3.5, 'blink', { inst: 'drums', drum: 'hat', section: sec });
    } else if (bar < 12) {
      add(bar, 0, 'mouth', { inst: 'sub', notes: [degreeMidi(song, bar, 0, 1)], section: sec });
      add(bar, 0.75, 'handL', { inst: 'egtr', notes: [degreeMidi(song, bar, 2, 3)], u: 0.28, section: sec });
      add(bar, 1.5, 'handR', { inst: 'marimba', notes: [degreeMidi(song, bar, 4, 4)], u: 0.72, section: sec });
      add(bar, 2, 'blink', { inst: 'drums', drum: 'snare', section: sec });
      add(bar, 2.75, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
      add(bar, 3.25, 'handL', { inst: 'marimba', notes: [degreeMidi(song, bar, 3, 4)], u: 0.6, section: sec });
      if (bar % 4 === 3) add(bar, 3.75, 'tiltL', { inst: 'synth', notes: [degreeMidi(song, bar, 5, 4)], section: sec });
    } else if (bar < 20) {
      add(bar, 0, 'mouth', { inst: 'sub', notes: [degreeMidi(song, bar, 0, 1)], section: sec });
      add(bar, 0.5, 'handL', { inst: 'egtr', notes: [degreeMidi(song, bar, 1, 3)], u: 0.24, section: sec });
      add(bar, 1.0, 'handR', { inst: 'egtr', notes: [degreeMidi(song, bar, 3, 3)], u: 0.76, section: sec });
      add(bar, 1.5, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 6, 5)], section: sec });
      add(bar, 2.0, 'blink', { inst: 'drums', drum: 'clap', section: sec });
      if (bar % 4 === 2) {
        add(bar, 2.5, 'mouthHold', { inst: 'voices', notes: chordMidis(song, bar, 3), durBeats: 1.5, section: sec });
      } else {
        add(bar, 2.5, 'handL', { inst: 'marimba', notes: [degreeMidi(song, bar, 4, 4)], u: 0.52, section: sec });
        add(bar, 3.0, 'handR', { inst: 'synth', notes: [degreeMidi(song, bar, 5, 4)], u: 0.44, section: sec });
        add(bar, 3.5, bar % 2 === 0 ? 'tiltR' : 'tiltL', { inst: 'synth', notes: [degreeMidi(song, bar, 7, 4)], section: sec });
      }
    } else {
      add(bar, 0, 'mouth', { inst: 'sub', notes: [degreeMidi(song, bar, 0, 1)], section: sec });
      add(bar, 1, 'handL', { inst: 'egtr', notes: [degreeMidi(song, bar, 0, 3), degreeMidi(song, bar, 4, 3)], u: 0.35, section: sec });
      add(bar, 2, 'handR', { inst: 'egtr', notes: [degreeMidi(song, bar, 2, 3), degreeMidi(song, bar, 5, 3)], u: 0.65, section: sec });
      add(bar, 3, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
    }
  }
  return finalizeChart(song, N);
}

// ── Track 5: 暗夜漂移 (Drift Phonk — 128 BPM · ★★★☆ 挑战) ──
function buildDriftPhonk(song) {
  const N = [];
  const add = (bar, subBeat, type, opts = {}) => {
    N.push({ beat: 4 + bar * 4 + subBeat, type, ...opts });
  };
  const cowbellMel = [0, 2, 4, 5, 4, 2, 0, 3];

  for (let bar = 0; bar < song.bars; bar++) {
    const sec = bar < 4 ? '引擎点火 · 牛铃入场' : bar < 12 ? '孟菲斯漂移 · 切片喊麦' : bar < 18 ? '极速弯道 · 全速狂飙' : '尾灯余晖';
    const d0 = cowbellMel[bar % cowbellMel.length];
    const d1 = cowbellMel[(bar + 2) % cowbellMel.length];

    if (bar < 4) {
      add(bar, 0, 'handL', { inst: 'phonkBell', notes: [degreeMidi(song, bar, d0, 4)], u: 0.3, section: sec });
      add(bar, 1.5, 'handR', { inst: 'phonkBell', notes: [degreeMidi(song, bar, d1, 4)], u: 0.72, section: sec });
      add(bar, 3, 'mouth', { inst: 'voices', notes: chordMidis(song, bar, 3), vocalTimbre: 'rapAdlib', section: sec });
    } else if (bar < 12) {
      add(bar, 0, 'handL', { inst: 'phonkBell', notes: [degreeMidi(song, bar, d0, 4)], u: 0.25 + (bar % 3) * 0.18, section: sec });
      add(bar, 1, 'blink', { inst: 'drums', drum: 'snare', section: sec });
      add(bar, 1.75, 'handR', { inst: 'egtr', notes: [degreeMidi(song, bar, d1, 3)], u: 0.7, section: sec });
      if (bar % 2 === 0) {
        add(bar, 2.5, 'mouthHold', { inst: 'voices', notes: chordMidis(song, bar, 3), durBeats: 1.25, vocalTimbre: 'phonkChop', section: sec });
      } else {
        add(bar, 2.5, 'mouth', { inst: 'voices', notes: [degreeMidi(song, bar, 0, 3)], vocalTimbre: 'rapAdlib', section: sec });
        add(bar, 3.25, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
      }
      if (bar === 7 || bar === 11) add(bar, 3.5, bar === 7 ? 'tiltL' : 'tiltR', { inst: 'subGlide', notes: [degreeMidi(song, bar, 0, 1)], section: sec });
    } else if (bar < 18) {
      add(bar, 0, 'handL', { inst: 'phonkBell', notes: [degreeMidi(song, bar, d0, 4)], u: 0.24, section: sec });
      add(bar, 0.75, 'handR', { inst: 'phonkBell', notes: [degreeMidi(song, bar, d1, 4)], u: 0.76, section: sec });
      add(bar, 1.5, 'blink', { inst: 'drums', drum: 'snare', section: sec });
      add(bar, 2, 'mouth', { inst: 'voices', notes: [degreeMidi(song, bar, 0, 3)], vocalTimbre: 'rapAdlib', section: sec });
      add(bar, 2.75, 'handL', { inst: 'egtr', notes: [degreeMidi(song, bar, d0 + 2, 3)], u: 0.55, section: sec });
      if (bar % 2 === 0) add(bar, 3.5, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
      else add(bar, 3.5, bar % 4 === 1 ? 'tiltR' : 'tiltL', { inst: 'phonkBell', notes: [degreeMidi(song, bar, 5, 4)], section: sec });
    } else {
      add(bar, 0, 'handL', { inst: 'phonkBell', notes: [degreeMidi(song, bar, 0, 4)], u: 0.35, section: sec });
      add(bar, 1.5, 'mouthHold', { inst: 'voices', notes: chordMidis(song, bar, 3), durBeats: 2.0, vocalTimbre: 'phonkChop', section: sec });
      add(bar, 3.5, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
    }
  }
  return finalizeChart(song, N);
}

// ── Track 6: 雾都说唱 (Midnight Drill — UK Drill · 142 BPM · ★★★★ 大师) ──
function buildMidnightDrill(song) {
  const N = [];
  const add = (bar, subBeat, type, opts = {}) => {
    N.push({ beat: 4 + bar * 4 + subBeat, type, ...opts });
  };

  for (let bar = 0; bar < song.bars; bar++) {
    const sec = bar < 4 ? '雾都前奏 · 暗黑钢琴' : bar < 12 ? 'UK Drill · 808滑音与Auto-Tune' : bar < 20 ? '巅峰 Cypher · 嘴部Beatbox连击' : '绝杀收尾';
    if (bar < 4) {
      add(bar, 0, 'handL', { inst: 'piano', notes: [degreeMidi(song, bar, 0, 3), degreeMidi(song, bar, 2, 3)], u: 0.35, section: sec });
      add(bar, 2, 'handR', { inst: 'gfunk', notes: [degreeMidi(song, bar, 4, 4)], u: 0.65, section: sec });
      add(bar, 3, 'blink', { inst: 'drums', drum: 'snare', section: sec });
    } else if (bar < 12) {
      add(bar, 0, 'handL', { inst: 'piano', notes: [degreeMidi(song, bar, 0, 3)], u: 0.28, section: sec });
      add(bar, 1.25, 'handR', { inst: 'synth', notes: [degreeMidi(song, bar, 3, 4)], u: 0.72, section: sec });
      add(bar, 2, 'blink', { inst: 'drums', drum: 'snare', section: sec });
      if (bar % 2 === 0) {
        add(bar, 2.5, 'mouthHold', { inst: 'voices', notes: [degreeMidi(song, bar, 0, 3)], durBeats: 1.5, vocalTimbre: 'autoTuneRap', section: sec });
      } else {
        add(bar, 2.75, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
        add(bar, 3.5, 'tiltL', { inst: 'subGlide', notes: [degreeMidi(song, bar, 0, 1)], section: sec });
      }
    } else if (bar < 20) {
      add(bar, 0, 'handL', { inst: 'piano', notes: [degreeMidi(song, bar, 0, 3), degreeMidi(song, bar, 4, 3)], u: 0.24, section: sec });
      add(bar, 0.75, 'handR', { inst: 'gfunk', notes: [degreeMidi(song, bar, 5, 4)], u: 0.76, section: sec });
      add(bar, 1.5, 'blink', { inst: 'drums', drum: 'snare', section: sec });
      if (bar % 4 === 0) {
        add(bar, 2, 'mouthHold', { inst: 'voices', notes: [degreeMidi(song, bar, 0, 3)], durBeats: 1.75, vocalTimbre: 'beatboxMouth', section: sec });
      } else if (bar % 4 === 2) {
        add(bar, 2, 'mouthHold', { inst: 'voices', notes: [degreeMidi(song, bar, 2, 3)], durBeats: 1.75, vocalTimbre: 'autoTuneRap', section: sec });
      } else {
        add(bar, 2, 'mouth', { inst: 'voices', notes: [degreeMidi(song, bar, 0, 3)], vocalTimbre: 'rapAdlib', section: sec });
        add(bar, 2.75, 'handL', { inst: 'egtr', notes: [degreeMidi(song, bar, 3, 3)], u: 0.56, section: sec });
        add(bar, 3.5, bar % 2 === 1 ? 'tiltR' : 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
      }
    } else {
      add(bar, 0, 'handL', { inst: 'piano', notes: chordMidis(song, bar, 3), u: 0.35, section: sec });
      add(bar, 1.5, 'mouthHold', { inst: 'voices', notes: [degreeMidi(song, bar, 0, 3)], durBeats: 1.75, vocalTimbre: 'autoTuneRap', section: sec });
      add(bar, 3.5, 'brow', { inst: 'bells', notes: [degreeMidi(song, bar, 7, 5)], section: sec });
    }
  }
  return finalizeChart(song, N);
}

export const SONGS = [
  {
    id: 'neon-pulse',
    title: '霓虹初遇',
    subtitle: 'Neon Pulse',
    desc: 'Lo-Fi 慵懒节拍 · 竖琴与电钢交织，最适合初体验手势拨弦与张嘴合唱',
    difficulty: 1,
    diffLabel: '★☆☆☆ 入门',
    bpm: 92,
    beat: 'lofi',
    key: 9, // A
    scale: 'pentamin',
    bars: 16,
    leftInst: 'harp',
    rightInst: 'epiano',
    accent: '#4ce4f7',
    cover: './assets/cover-neon-pulse.svg',
    backingParts: bar => ({
      kick: bar >= 0,
      hats: bar >= 1,
      snare: bar >= 2,
      bass: bar >= 4,
      chords: bar >= 4,
    }),
    build: buildNeonPulse,
  },
  {
    id: 'silk-mirage',
    title: '丝路幻弦',
    subtitle: 'Silk Road Mirage',
    desc: '致敬原作 Maqsum 律动 · 乌德琴、卡农琴与西塔琴，结合眨眼手鼓与长笛吟唱',
    difficulty: 2,
    diffLabel: '★★☆☆ 进阶',
    bpm: 104,
    beat: 'maqsum',
    key: 2, // D
    scale: 'hijaz',
    bars: 18,
    leftInst: 'oud',
    rightInst: 'qanun',
    accent: '#ffc84d',
    cover: './assets/cover-silk-mirage.jpg',
    backingParts: bar => ({
      kick: bar >= 0,
      hats: bar >= 2,
      snare: bar >= 3,
      bass: bar >= 4,
      chords: bar >= 6,
    }),
    build: buildSilkMirage,
  },
  {
    id: 'cyber-wave',
    title: '赛博狂潮',
    subtitle: 'Cyber Synthwave',
    desc: '120 BPM House 舞曲 · 合成器、钢鼓与全五官爆发连击',
    difficulty: 3,
    diffLabel: '★★★☆ 挑战',
    bpm: 120,
    beat: 'house',
    key: 0, // C
    scale: 'dorian',
    bars: 22,
    leftInst: 'synth',
    rightInst: 'steelpan',
    accent: '#ff648b',
    cover: './assets/cover-cyber-wave.jpg',
    backingParts: bar => ({
      kick: bar >= 0,
      hats: bar >= 1,
      snare: bar >= 2,
      bass: bar >= 4,
      chords: bar >= 4,
    }),
    build: buildCyberWave,
  },
  {
    id: 'trap-bounce',
    title: '街头律动',
    subtitle: 'Trap Bounce',
    desc: '132 BPM Trap 极限挑战 · 808 张嘴重低音、失真电吉他与高频五官协作',
    difficulty: 4,
    diffLabel: '★★★★ 大师',
    bpm: 132,
    beat: 'trap',
    key: 6, // F#
    scale: 'blues',
    bars: 22,
    leftInst: 'egtr',
    rightInst: 'marimba',
    accent: '#c084fc',
    cover: './assets/cover-trap-bounce.svg',
    backingParts: bar => ({
      kick: bar >= 0,
      hats: bar >= 1,
      snare: bar >= 2,
      bass: bar >= 4,
      chords: bar >= 8,
    }),
    build: buildTrapBounce,
  },
  {
    id: 'drift-phonk',
    title: '暗夜漂移',
    subtitle: 'Drift Phonk',
    desc: '128 BPM 孟菲斯 Phonk · 招牌牛铃旋律、808 滑音与张嘴切片喊麦',
    difficulty: 3,
    diffLabel: '★★★☆ 挑战',
    bpm: 128,
    beat: 'phonk',
    key: 4, // E
    scale: 'minor',
    bars: 20,
    leftInst: 'phonkBell',
    rightInst: 'egtr',
    accent: '#ff2e63',
    cover: './assets/cover-drift-phonk.svg',
    defaultVocal: 'phonkChop',
    backingParts: bar => ({
      kick: bar >= 0,
      hats: bar >= 1,
      snare: bar >= 2,
      bass: bar >= 4,
      chords: bar >= 4,
    }),
    build: buildDriftPhonk,
  },
  {
    id: 'midnight-drill',
    title: '雾都说唱',
    subtitle: 'Midnight Drill',
    desc: '142 BPM UK Drill · 切分军鼓、808滑音、Auto-Tune旋律说唱与嘴部Beatbox',
    difficulty: 4,
    diffLabel: '★★★★ 大师',
    bpm: 142,
    beat: 'drill',
    key: 1, // C#
    scale: 'minor',
    bars: 22,
    leftInst: 'piano',
    rightInst: 'gfunk',
    accent: '#38bdf8',
    cover: './assets/cover-midnight-drill.svg',
    defaultVocal: 'autoTuneRap',
    backingParts: bar => ({
      kick: bar >= 0,
      hats: bar >= 1,
      snare: bar >= 2,
      bass: bar >= 4,
      chords: bar >= 4,
    }),
    build: buildMidnightDrill,
  },
];

export function createSongSession(songId) {
  const song = SONGS.find(s => s.id === songId) || SONGS[0];
  const notes = song.build(song);
  const totalBeats = 4 + song.bars * 4 + 2;
  const totalDuration = totalBeats * (60 / song.bpm);
  return { song, notes, totalBeats, totalDuration };
}
