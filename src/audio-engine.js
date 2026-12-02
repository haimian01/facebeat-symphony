// ═══════════════════════════════════════════════════════════════════════════════
// FaceBeat Symphony — Procedural Web Audio Engine
// Built upon the synthesis architecture of Hashem Al-Ghaili's Music Maker
// (Karplus-Strong physical string modeling, PeriodicWave, FM, Formant Voices,
//  procedural stereo convolution reverb, tempo-synced echo, 6 beat grooves,
//  and real-time facial expression modulation — zero external audio samples).
// ═══════════════════════════════════════════════════════════════════════════════

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

export function spell(pc, root, parent = 'major') {
  const rel = (root + ({ major: 0, minor: 3, dorian: 10, hijaz: 8 }[parent] || 0)) % 12;
  return ([5, 10, 3, 8, 1, 6].includes(rel) ? FLAT_NAMES : SHARP_NAMES)[((pc % 12) + 12) % 12];
}

export const SCALES = {
  major:    { name: '大调 Major',       short: 'Major',     steps: [0, 2, 4, 5, 7, 9, 11], parent: 'major' },
  minor:    { name: '小调 Minor',       short: 'Minor',     steps: [0, 2, 3, 5, 7, 8, 10], parent: 'minor' },
  pentamaj: { name: '大调五声 Maj Penta', short: 'Maj Penta', steps: [0, 2, 4, 7, 9],        parent: 'major' },
  pentamin: { name: '小调五声 Min Penta', short: 'Min Penta', steps: [0, 3, 5, 7, 10],       parent: 'minor' },
  blues:    { name: '布鲁斯 Blues',      short: 'Blues',     steps: [0, 3, 5, 6, 7, 10],    parent: 'minor' },
  dorian:   { name: '多利亚 Dorian',     short: 'Dorian',    steps: [0, 2, 3, 5, 7, 9, 10], parent: 'dorian' },
  hijaz:    { name: '希贾兹 Hijaz',      short: 'Hijaz',     steps: [0, 1, 4, 5, 7, 8, 10], parent: 'hijaz' },
};
export const SCALE_ORDER = ['major', 'minor', 'pentamaj', 'pentamin', 'blues', 'dorian', 'hijaz'];

export const PROGS = {
  major:  [0, 4, 5, 3],
  minor:  [0, 5, 2, 6],
  dorian: [0, 3, 0, 6],
  hijaz:  [0, 1, 0, 6],
};

export const DRUM_ZONES = [
  { id: 'kick', label: 'Kick' }, { id: 'snare', label: 'Snare' }, { id: 'hat', label: 'Hat' },
  { id: 'clap', label: 'Clap' }, { id: 'tomL', label: 'Low Tom' }, { id: 'tomH', label: 'High Tom' },
  { id: 'ohat', label: 'Open Hat' }, { id: 'rim', label: 'Rim' },
];
export const HAND_ZONES = [
  { id: 'dum', label: 'Dum' }, { id: 'tak', label: 'Tak' }, { id: 'ka', label: 'Ka' },
  { id: 'slap', label: 'Slap' }, { id: 'riq', label: 'Riq' }, { id: 'clap', label: 'Clap' },
  { id: 'cowbell', label: 'Cowbell' }, { id: 'shaker', label: 'Shaker' },
];

export const INSTRUMENTS = {
  guitar:    { name: '吉他',     en: 'Guitar',         color: '#ffd166', oct: 3 },
  egtr:      { name: '电吉他',   en: 'Electric Guitar', color: '#ff5d73', oct: 3 },
  harp:      { name: '竖琴',     en: 'Harp',           color: '#8ff0c0', oct: 4 },
  oud:       { name: '乌德琴',   en: 'Oud',            color: '#ff9e6b', oct: 3 },
  qanun:     { name: '卡农琴',   en: 'Qanun',          color: '#c9e265', oct: 4 },
  sitar:     { name: '西塔琴',   en: 'Sitar',          color: '#e6a0ff', oct: 3 },

  piano:     { name: '钢琴',     en: 'Piano',          color: '#dfeaff', oct: 3 },
  epiano:    { name: '电钢',     en: 'Electric Piano', color: '#9fb8ff', oct: 3 },
  organ:     { name: '管风琴',   en: 'Organ',          color: '#d9a877', oct: 3 },
  marimba:   { name: '马林巴',   en: 'Marimba',        color: '#f2b880', oct: 4 },
  kalimba:   { name: '卡林巴',   en: 'Kalimba',        color: '#7fe0d0', oct: 4 },
  steelpan:  { name: '钢鼓',     en: 'Steel Pan',      color: '#5fd4f4', oct: 4 },

  violin:    { name: '小提琴',   en: 'Violin',         color: '#ffa8c5', oct: 4 },
  cello:     { name: '大提琴',   en: 'Cello',          color: '#d98cb3', oct: 2 },
  strings:   { name: '弦乐群',   en: 'Strings',        color: '#ff8fd0', oct: 3 },
  flute:     { name: '长笛',     en: 'Flute',          color: '#9eeaff', oct: 4 },
  trumpet:   { name: '小号',     en: 'Trumpet',        color: '#f5b83d', oct: 4 },
  voices:    { name: '人声合唱', en: 'Voices',         color: '#d4c5ff', oct: 3 },

  bells:     { name: '风铃',     en: 'Bells',          color: '#fff59a', oct: 5 },
  synth:     { name: '合成器',   en: 'Synth',          color: '#6dff9c', oct: 4 },
  gfunk:     { name: 'G-Funk哨音', en: 'G-Funk Lead',  color: '#38f2ff', oct: 5 },
  phonkBell: { name: 'Phonk牛铃', en: 'Phonk Cowbell', color: '#ff4d6d', oct: 4 },
  bass:      { name: '贝斯',     en: 'Bass',           color: '#7aa8ff', oct: 1 },
  sub:       { name: '808低音',  en: '808 Bass',       color: '#5b8cff', oct: 1 },
  drums:     { name: '架子鼓',   en: 'Drums',          color: '#ff6b6b', oct: 0, kit: DRUM_ZONES },
  handdrums: { name: '手鼓',     en: 'Hand Drums',     color: '#ff8552', oct: 0, kit: HAND_ZONES },
};
export const INSTRUMENT_ORDER = Object.keys(INSTRUMENTS);
export const SUSTAINS = { organ: 1, violin: 1, cello: 1, strings: 1, flute: 1, trumpet: 1, voices: 1, synth: 1, gfunk: 1 };

// 5 Live Web Audio Hip-Hop Vocal FX Chains for User-Recorded / Imported Real Voice Samples
export const SAMPLE_FX_PRESETS = {
  mpc:       { id: 'mpc',       name: '📻 黑胶 MPC',   desc: '复古胶片中频 + 拍子回声', color: '#ff4d6d', rate: 1.0 },
  studio:    { id: 'studio',    name: '🎙️ 原声棚录',   desc: '清透干净原声 + 棚内混响', color: '#63f5b2', rate: 1.0 },
  megaphone: { id: 'megaphone', name: '📢 扩音喇叭',   desc: '现场 MC 喊麦大喇叭过载',  color: '#ffc84d', rate: 1.0 },
  drill:     { id: 'drill',     name: '🔊 低音恶魔',   desc: '压低音高暗黑 Phonk/Drill', color: '#c084fc', rate: 0.80 },
  chipmunk:  { id: 'chipmunk',  name: '✨ 高音切片',   desc: '经典灵魂说唱升调采样',    color: '#4ce4f7', rate: 1.26 },
};
export const SAMPLE_FX_ORDER = Object.keys(SAMPLE_FX_PRESETS);

// 19 expressive mouth-reactive timbres: 1 User Real-Voice MPC Sampler + 3 Snappy Hip-Hop Chop Packs (18 clips) + 7 Synth Rap + 8 Choir
export const VOCAL_TIMBRES = {
  // ── 🎙️ 真人采样 & 经典切克闹切片 (4套) ──
  userSamples: {
    group: 'spoken', name: '我的真人采样', icon: '🎙️', short: '真人采样', color: '#63f5b2',
    rapMode: 'userSample', revSend: 0.26, gain: 1.32,
    clips: [],
  },
  mpcChops: {
    group: 'spoken', name: '切克闹 (要要/吆/Check)', icon: '🎤', short: '切克闹', color: '#ff4d6d',
    rapMode: 'spoken', revSend: 0.28, gain: 1.32,
    clips: [
      { id: 'chop_yoyocheck', text: '要要，切克闹！' },
      { id: 'chop_yao',       text: '吆！' },
      { id: 'chop_check',     text: 'Check!' },
      { id: 'chop_yo',        text: 'Yo!' },
      { id: 'chop_checkit',   text: 'Check it out!' },
      { id: 'chop_yeah',      text: 'Yeah!' },
      { id: 'chop_onetwo',    text: 'One, two!' },
      { id: 'chop_comeon',    text: 'Come on!' },
    ],
  },
  hypeChops: {
    group: 'spoken', name: '喊麦垫音 (Ayy/炸场)', icon: '🔥', short: '喊麦垫音', color: '#ffc84d',
    rapMode: 'spoken', revSend: 0.34, gain: 1.34,
    clips: [
      { id: 'adlib_ayy',      text: 'Ayy!' },
      { id: 'adlib_uh',       text: 'Uh!' },
      { id: 'adlib_hey',      text: 'Hey!' },
      { id: 'adlib_letsgo',   text: 'Let\'s go!' },
      { id: 'adlib_zhachang', text: '炸场！' },
      { id: 'adlib_skrrt',    text: 'Skrrt!' },
    ],
  },
  darkChops: {
    group: 'spoken', name: '地下低音 (Phonk/Drill)', icon: '🌑', short: '地下切片', color: '#c084fc',
    rapMode: 'spoken', revSend: 0.32, gain: 1.35,
    clips: [
      { id: 'dark_yo',   text: 'Yo, check!' },
      { id: 'dark_yeah', text: 'Yeah, uh!' },
      { id: 'dark_drop', text: 'Drop it!' },
      { id: 'dark_move', text: 'Move!' },
    ],
  },

  // ── 🎤 说唱合成器嘴部玩法 (7款) ──
  autoTuneRap: {
    group: 'rap', name: 'Auto-Tune 旋律说唱', icon: '🎤', short: 'Auto-Tune', color: '#38bdf8',
    osc: 'sawtooth', detunes: [-4, 4], octShift: 0, vibRate: 5.2, vibDepth: 4, breath: 0.025, attack: 0.014, gain: 0.44,
    rapMode: 'autotune',
    formants: [
      { lo: 420, hi: 980, q: 9.5, level: 1.1 },
      { lo: 980, hi: 2150, q: 10.5, level: 0.88 },
      { lo: 2650, hi: 3350, q: 8.5, level: 0.54 },
    ],
  },
  rapAdlib: {
    group: 'rap', name: '喊麦 Ad-Lib (AYY!)', icon: '🗣️', short: 'AYY! 喊麦', color: '#ff5d73',
    osc: 'sawtooth', detunes: [-11, 0, 11], octShift: 0, vibRate: 6.4, vibDepth: 8, breath: 0.09, attack: 0.008, gain: 0.48,
    rapMode: 'adlib',
    formants: [
      { lo: 560, hi: 960, q: 7.5, level: 1.15 },
      { lo: 1200, hi: 2200, q: 8.5, level: 0.85 },
      { lo: 2550, hi: 3250, q: 7.5, level: 0.55 },
    ],
  },
  beatboxMouth: {
    group: 'rap', name: '嘴部 Beatbox 人声鼓', icon: '🥁', short: 'Beatbox', color: '#ffc84d',
    osc: 'sine', detunes: [0], octShift: 0, vibRate: 4, vibDepth: 0, breath: 0, attack: 0.005, gain: 0.6,
    rapMode: 'beatbox',
    formants: [
      { lo: 240, hi: 1100, q: 4, level: 1.0 },
      { lo: 700, hi: 2600, q: 5, level: 0.7 },
      { lo: 1800, hi: 4800, q: 4, level: 0.5 },
    ],
  },
  phonkChop: {
    group: 'rap', name: 'Phonk 孟菲斯切片', icon: '📼', short: 'Phonk切片', color: '#ff2e63',
    osc: 'sawtooth', detunes: [-14, 0, 14], octShift: -5, vibRate: 4.5, vibDepth: 10, breath: 0.06, attack: 0.015, gain: 0.46,
    rapMode: 'phonkchop',
    formants: [
      { lo: 340, hi: 780, q: 8, level: 1.1 },
      { lo: 860, hi: 1680, q: 9, level: 0.88 },
      { lo: 1950, hi: 2550, q: 7, level: 0.35 },
    ],
  },
  djScratch: {
    group: 'rap', name: '嘴部搓碟 Scratch', icon: '🎧', short: 'DJ搓碟', color: '#c084fc',
    osc: 'sawtooth', detunes: [-7, 7], octShift: 5, vibRate: 5, vibDepth: 2, breath: 0.05, attack: 0.01, gain: 0.48,
    rapMode: 'scratch',
    formants: [
      { lo: 300, hi: 1150, q: 11, level: 1.2 },
      { lo: 820, hi: 2550, q: 12, level: 0.95 },
      { lo: 2100, hi: 3400, q: 9, level: 0.5 },
    ],
  },
  rageSynthVocal: {
    group: 'rap', name: '暗黑电音说唱 Rage', icon: '⚡', short: 'Rage电音', color: '#f472b6',
    osc: 'sawtooth', detunes: [-16, -6, 6, 16], octShift: 0, vibRate: 6.8, vibDepth: 12, breath: 0.02, attack: 0.012, gain: 0.44,
    extra: 'pulse', rapMode: 'autotune',
    formants: [
      { lo: 320, hi: 1080, q: 10, level: 1.18 },
      { lo: 860, hi: 2450, q: 11, level: 0.95 },
      { lo: 2400, hi: 3600, q: 8, level: 0.6 },
    ],
  },
  hiphopBrass: {
    group: 'rap', name: '嘻哈史诗铜管 Brass', icon: '🎺', short: '史诗铜管', color: '#fbbf24',
    osc: 'sawtooth', detunes: [-12, -4, 4, 12], octShift: -12, vibRate: 5.0, vibDepth: 6, breath: 0.04, attack: 0.02, gain: 0.5,
    extra: 'sub808',
    formants: [
      { lo: 380, hi: 920, q: 4.5, level: 1.2 },
      { lo: 880, hi: 1850, q: 5.5, level: 0.9 },
      { lo: 1950, hi: 3100, q: 5, level: 0.62 },
    ],
  },

  // ── ✨ 旋律合唱人声 (8款) ──
  angelChoir: {
    group: 'choir', name: '天使圣咏', icon: '👼', short: '圣咏合唱', color: '#63f5b2',
    osc: 'sawtooth', detunes: [-10, 0, 10], octShift: 0, vibRate: 4.8, vibDepth: 9, breath: 0.055, attack: 0.11, gain: 0.36,
    formants: [
      { lo: 340, hi: 860, q: 7, level: 1.0 },
      { lo: 780, hi: 1460, q: 8, level: 0.65 },
      { lo: 2450, hi: 3100, q: 9, level: 0.32 },
    ],
  },
  operaSoprano: {
    group: 'choir', name: '歌剧女高音', icon: '🎭', short: '女高音', color: '#ffa8c5',
    osc: 'sawtooth', detunes: [-5, 5], octShift: 12, vibRate: 6.1, vibDepth: 19, breath: 0.04, attack: 0.08, gain: 0.34,
    formants: [
      { lo: 420, hi: 980, q: 8.5, level: 0.95 },
      { lo: 950, hi: 1850, q: 9.5, level: 0.68 },
      { lo: 2750, hi: 3350, q: 7.5, level: 0.56 },
    ],
  },
  cyberTalkbox: {
    group: 'choir', name: '赛博Talkbox', icon: '🤖', short: 'Talkbox', color: '#4ce4f7',
    osc: 'sawtooth', detunes: [-6, 0, 6], octShift: 0, vibRate: 5.5, vibDepth: 5, breath: 0.015, attack: 0.025, gain: 0.42,
    extra: 'pulse',
    formants: [
      { lo: 280, hi: 920, q: 11.5, level: 1.15 },
      { lo: 680, hi: 2250, q: 12.5, level: 0.92 },
      { lo: 2100, hi: 3200, q: 10, level: 0.44 },
    ],
  },
  warmHum: {
    group: 'choir', name: '慵懒哼唱', icon: '🌙', short: '暖声哼唱', color: '#f2b880',
    osc: 'triangle', detunes: [-7, 0, 7], octShift: 0, vibRate: 4.2, vibDepth: 6, breath: 0.035, attack: 0.14, gain: 0.52,
    extra: 'warmSaw',
    formants: [
      { lo: 260, hi: 620, q: 5.5, level: 1.1 },
      { lo: 620, hi: 1150, q: 6.5, level: 0.55 },
      { lo: 1850, hi: 2450, q: 7, level: 0.22 },
    ],
  },
  gospelOrgan: {
    group: 'choir', name: '福音圣殿', icon: '⛪', short: '福音合唱', color: '#ffc84d',
    osc: 'sawtooth', detunes: [-12, -3, 4, 13], octShift: 0, vibRate: 5.9, vibDepth: 11, breath: 0.04, attack: 0.07, gain: 0.32,
    extra: 'organ',
    formants: [
      { lo: 450, hi: 880, q: 6.5, level: 1.0 },
      { lo: 920, hi: 1580, q: 7.5, level: 0.7 },
      { lo: 2500, hi: 3150, q: 8, level: 0.4 },
    ],
  },
  throatDrone: {
    group: 'choir', name: '呼麦泛音', icon: '🏔️', short: '呼麦泛音', color: '#ff9e6b',
    osc: 'sawtooth', detunes: [-4, 4], octShift: -12, vibRate: 3.4, vibDepth: 4, breath: 0.03, attack: 0.09, gain: 0.44,
    extra: 'drone',
    formants: [
      { lo: 220, hi: 480, q: 6, level: 0.85 },
      { lo: 650, hi: 2550, q: 18, level: 1.45 },
      { lo: 1650, hi: 3400, q: 14, level: 0.52 },
    ],
  },
  etherealFlute: {
    group: 'choir', name: '空灵笛韵', icon: '🍃', short: '空灵笛声', color: '#9eeaff',
    osc: 'triangle', detunes: [-4, 4], octShift: 12, vibRate: 5.2, vibDepth: 10, breath: 0.14, attack: 0.075, gain: 0.46,
    extra: 'fluteSine',
    formants: [
      { lo: 520, hi: 1150, q: 5, level: 0.9 },
      { lo: 1200, hi: 2400, q: 6, level: 0.65 },
      { lo: 2600, hi: 3800, q: 6, level: 0.38 },
    ],
  },
  sub808Voice: {
    group: 'choir', name: '808 说话低音', icon: '🔥', short: '808怒吼', color: '#c084fc',
    osc: 'sawtooth', detunes: [-8, 8], octShift: -12, vibRate: 5.0, vibDepth: 7, breath: 0.01, attack: 0.02, gain: 0.45,
    extra: 'sub808',
    formants: [
      { lo: 180, hi: 760, q: 9, level: 1.15 },
      { lo: 520, hi: 1950, q: 10.5, level: 0.95 },
      { lo: 1500, hi: 2700, q: 8, level: 0.4 },
    ],
  },
};
export const VOCAL_TIMBRE_ORDER = Object.keys(VOCAL_TIMBRES);

// 12 Beat Styles: 8 Hip-Hop/Rap Subgenres + 4 Electronic/World Grooves
// Pattern legend: x = hit, X = accent, o = open hat, r = rapid 32nd hi-hat roll
// Bass legend: 0 root, 3 third, 5 fifth, 8 octave, ^ = sliding 808 octave glide!
export const BEATS = {
  // ── 🔥 说唱 / Hip-Hop (8款) ──
  drill: {
    group: 'rap', name: 'UK Drill', icon: '🔥', bpm: 142, swing: 0,
    labels: ['底鼓', '军鼓', '三连镲', '808滑音', '钢琴'],
    kick:   ['X--------x--x---', 'X-----x----x----'],
    snare:  ['--------X-----X-', '--------X----x--'],
    hats:   ['x--x--x-x--x--r-', 'x--x--r-x--x-xr-'],
    bass:   ['0--------0--^-5-', '0-----0----^--8-'],
    chords: ['x---------x-----', 'x-----x---------'],
    chordInst: 'piano', bassInst: 'sub', chordLen: 0.7,
  },
  phonk: {
    group: 'rap', name: 'Drift Phonk', icon: '🏎️', bpm: 128, swing: 0,
    labels: ['底鼓', '军鼓', '踩镲', '808', '牛铃'],
    kick:   ['X---x--X--x-----', 'X---x--X---x-x--'],
    snare:  ['----X-------X---'],
    hats:   ['x-x-x-r-x-x-x-r-', 'x-x-r-x-x-x-r-xx'],
    bass:   ['0---0--0--5-----', '0---0--0---3-^--'],
    chords: ['x---------------'],
    riff:   ['0--2--4-0--5--4-', '0--2--4-7--5--2-'],
    riffInst: 'phonkBell', riffOct: 4,
    chordInst: 'phonkBell', bassInst: 'sub', chordLen: 0.45,
  },
  trap: {
    group: 'rap', name: 'Trap', icon: '⚡', bpm: 132, swing: 0,
    labels: ['底鼓', '军鼓', '踩镲', '808', '钟声'],
    kick:   ['X------x--x-----', 'X-----x---x--x--'],
    snare:  ['--------X-------'],
    hats:   ['x-x-x-x-r-x-x-rx', 'x-x-r-x-x-x-r-xx'],
    bass:   ['0------0--0-----', '0-----0---0--5--'],
    chords: ['x---------------'],
    chordInst: 'bells', bassInst: 'sub', chordLen: 1,
  },
  boombap: {
    group: 'rap', name: 'Boom Bap', icon: '🎙️', bpm: 88, swing: 0.16,
    labels: ['底鼓', '军鼓', '踩镲', '贝斯', '钢琴'],
    kick:   ['X-----x---x-----', 'X-----x--x-x----'],
    snare:  ['----X-------X---'],
    hats:   ['x-x-x-x-x-x-x-x-'],
    bass:   ['0-----0---0-----', '0-----0--0-5----'],
    chords: ['x--x------x-----'],
    chordInst: 'piano', bassInst: 'bass', chordLen: 0.6,
  },
  westcoast: {
    group: 'rap', name: 'West Coast G-Funk', icon: '🌴', bpm: 94, swing: 0.12,
    labels: ['底鼓', '拍手', '踩镲', 'Funk', '哨音'],
    kick:   ['X--x----X-x-----', 'X--x---x--x--x--'],
    snare:  ['----X-------X---'],
    hats:   ['x-x-x-o-x-x-x-o-'],
    bass:   ['0--0---35-0--5-8', '0--0--3-5---3-0-'],
    chords: ['x-------x-------'],
    riff:   ['7-----5-4-------', '7-----9-7---5---'],
    riffInst: 'gfunk', riffOct: 5,
    chordInst: 'keys', bassInst: 'bass', chordLen: 0.75, snareAs: 'clap',
  },
  oldschool: {
    group: 'rap', name: 'Old School Break', icon: '📻', bpm: 96, swing: 0.14,
    labels: ['底鼓', '军鼓', '踩镲', '贝斯', '铜管'],
    kick:   ['X--x--X---x-X---', 'X--x--X--x--X---'],
    snare:  ['----X--x----X--x', '----X--x-x--X---'],
    hats:   ['x-x-x-o-x-x-x-x-'],
    bass:   ['0--0--0---3-5---', '0--0--3--5--8---'],
    chords: ['x-----x---x-----'],
    chordInst: 'trumpet', bassInst: 'bass', chordLen: 0.35,
  },
  rage: {
    group: 'rap', name: 'Rage Hyper-Trap', icon: '🌋', bpm: 148, swing: 0,
    labels: ['底鼓', '拍手', '极速镲', '808', '合成器'],
    kick:   ['X---X---X--x-x--', 'X--x--X---X--x--'],
    snare:  ['--------X-------'],
    hats:   ['x-r-x-x-r-x-r-x-', 'r-x-x-r-x-r-x-r-'],
    bass:   ['0---0---0--^-5--', '0--0--0---^--8--'],
    chords: ['x---x---x---x---', 'x--x--x---x-----'],
    chordInst: 'synth', bassInst: 'sub', chordLen: 0.5, snareAs: 'clap',
  },
  jersey: {
    group: 'rap', name: 'Jersey Club Rap', icon: '👟', bpm: 138, swing: 0,
    labels: ['五连踢', '拍手', '踩镲', '808', '电钢'],
    kick:   ['X---X---X--X--X-', 'X---X---X--X-xX-'],
    snare:  ['----X-------X---'],
    hats:   ['--x---x---x--x--', '--o---x---o--xx-'],
    bass:   ['0---0---0--5--8-', '0---0---0--3--5-'],
    chords: ['x---x---x--x--x-'],
    chordInst: 'keys', bassInst: 'sub', chordLen: 0.28, snareAs: 'clap',
  },
  afrotrap: {
    group: 'rap', name: 'Afro-Trap Bounce', icon: '🌍', bpm: 112, swing: 0.08,
    labels: ['底鼓', '手鼓', '沙锤', '808', '马林巴'],
    kick:   ['X--x--X---x-----', 'X--x--X--x--x---'],
    snare:  ['---x--x----x--x-'],
    hats:   ['x-x-x-o-x-x-r-x-'],
    bass:   ['0--0--0---5-3---', '0--0--5--3--0---'],
    chords: ['x---------------'],
    riff:   ['0--2-4--2--5-4--', '0--2-4--7--5-2--'],
    riffInst: 'marimba', riffOct: 4,
    chordInst: 'marimba', bassInst: 'sub', chordLen: 0.4, snareAs: 'rim', hatAs: 'shaker',
  },
  darktrap: {
    group: 'rap', name: 'Dark Cinematic Rap', icon: '🦇', bpm: 136, swing: 0,
    labels: ['核爆鼓', '军鼓', '三连镲', '808滑音', '史诗弦'],
    kick:   ['X------x---x----', 'X-----x--x---x--'],
    snare:  ['--------X-------'],
    hats:   ['x-x-r-x-x-x-r-xx', 'x-r-x-x-r-x-x-rx'],
    bass:   ['0------0---^-5--', '0-----0--^---8--'],
    chords: ['x-------x-------'],
    chordInst: 'strings', bassInst: 'sub', chordLen: 1.25,
  },

  // ── ✨ 电子 / 氛围 / 世界律动 (4款) ──
  lofi: {
    group: 'groove', name: 'Lo-Fi Chill', icon: '🌙', bpm: 92, swing: 0.18,
    labels: ['底鼓', '军鼓', '踩镲', '贝斯', '和弦'],
    kick: ['X-----x-x-------', 'X-----x---x--x--'],
    snare: ['----x-------x---'],
    hats: ['x-x-x-x-x-x-x-x-'],
    bass: ['0-------0--5----', '0-------0-----3-'],
    chords: ['x-------x-------'],
    chordInst: 'keys', bassInst: 'bass', chordLen: 1.3, seventh: true,
  },
  house: {
    group: 'groove', name: 'House 舞曲', icon: '🪩', bpm: 120, swing: 0,
    labels: ['底鼓', '拍手', '踩镲', '贝斯', '和弦'],
    kick: ['X---X---X---X---'],
    snare: ['----X-------X---'],
    hats: ['--o---o---o---o-', '--o---o---o--xo-'],
    bass: ['--0--0-0--0--0-8'],
    chords: ['x--x--x---x--x--'],
    chordInst: 'keys', bassInst: 'bass', chordLen: 0.35, snareAs: 'clap',
  },
  dembow: {
    group: 'groove', name: 'Dembow 拉丁', icon: '💃', bpm: 98, swing: 0,
    labels: ['底鼓', '军鼓', '踩镲', '贝斯', '吉他'],
    kick: ['X---X---X---X---'],
    snare: ['---x--x----x--x-'],
    hats: ['x-x-x-x-x-x-x-x-'],
    bass: ['0-----0-0-----5-'],
    chords: ['x-----x---x-----'],
    chordInst: 'guitar', bassInst: 'bass', chordLen: 1,
  },
  maqsum: {
    group: 'groove', name: 'Maqsum 中东', icon: '🕌', bpm: 104, swing: 0,
    labels: ['Dum', 'Tak', 'Riq', '贝斯', '乌德'],
    kick: ['X-------X-------'],
    snare: ['--X---X-----X---', '--X---X-----X-x-'],
    hats: ['x-xxx-xxx-xxx-xx'],
    bass: ['0-------0-----5-'],
    chords: ['x-------------x-'],
    chordInst: 'oud', bassInst: 'bass', chordLen: 1,
    kickAs: 'dum', snareAs: 'tak', hatAs: 'riq',
  },
};
export const BEAT_ORDER = [
  'drill', 'phonk', 'trap', 'boombap', 'westcoast', 'oldschool', 'rage', 'jersey', 'afrotrap', 'darktrap',
  'lofi', 'house', 'dembow', 'maqsum',
];
export const PARTS = ['kick', 'snare', 'hats', 'bass', 'chords'];

export function scaleDegree(parent, root, oct, d) {
  const steps = SCALES[parent].steps;
  return 12 * (oct + 1) + root + 12 * Math.floor(d / steps.length) + steps[((d % steps.length) + steps.length) % steps.length];
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.ks = new Map();
    this.waves = {};
    this.masterVol = 0.88;
    this.bpm = 100;
    this.vocalTimbre = 'mpcChops';
    this.sampleFx = 'mpc';
    this.sampler = null;
    this.faceMod = { mouth: 0, smile: 0, tilt: 0, brow: 0 };
    this._vc = null;

    // Real Human Spoken Rap Vocal & Live MPC Sampler cache + cursors
    this.vocalBuffers = new Map();
    this._vocalLoading = new Map();
    this._packCursor = {};
    this._activeSpoken = null;
    this._hypeCursor = 0;
    this._userSampleCursor = 0;
    this._vocalsPreloaded = false;

    // Transport for Free Jam Studio
    this.transport = {
      playing: false,
      beat: 'lofi',
      bpm: 92,
      key: 9, // A
      scale: 'pentamin',
      parts: { kick: true, snare: true, hats: true, bass: true, chords: false },
      step: 0,
      stepTime: 0,
      lastStep: -1,
      lastStepTime: 0,
      timer: null,
      loopBars: 2,
      layers: [],
      rec: null,
      nextLayerId: 1,
      follow: true,
    };
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.ctx.resume();
      return this.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;

    const master = this.master = ctx.createGain();
    master.gain.value = this.masterVol;

    const out = this.out = ctx.createGain();
    out.gain.value = 0.92;

    // Performance FX filters (Air Pad + Head Tilt + Mouth Wah)
    const hp = this.hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 22;
    hp.Q.value = 0.8;

    const lp = this.lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 20000;
    lp.Q.value = 0.9;

    // Facial Wah / Formant Presence Filter on live bus
    const wah = this.wah = ctx.createBiquadFilter();
    wah.type = 'peaking';
    wah.frequency.value = 1200;
    wah.Q.value = 2.4;
    wah.gain.value = 0;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;

    master.connect(hp);
    hp.connect(lp);
    lp.connect(comp);
    comp.connect(out);
    out.connect(ctx.destination);

    // Tempo-synced stereo echo
    this.echoSend = ctx.createGain();
    this.echoSend.gain.value = 0;
    this.echoDelay = ctx.createDelay(2);
    this.echoDelay.delayTime.value = 0.36;
    const fb = ctx.createGain();
    fb.gain.value = 0.42;
    master.connect(this.echoSend);
    this.echoSend.connect(this.echoDelay);
    this.echoDelay.connect(fb);
    fb.connect(this.echoDelay);
    this.echoDelay.connect(hp);

    // Analyser for real-time audio spectrum & beat-reactive visuals
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.78;
    out.connect(this.analyser);
    this._freqData = new Uint8Array(this.analyser.frequencyBinCount);

    // Recording tap
    this.recDest = ctx.createMediaStreamDestination();
    out.connect(this.recDest);

    // Buses
    const makeBus = v => {
      const b = ctx.createGain();
      b.gain.value = v;
      b.connect(master);
      return b;
    };
    this.music = ctx.createGain();
    this.music.gain.value = 0.92;
    this.music.connect(wah);
    wah.connect(master);

    this.beat = makeBus(0.76);
    this.layers = makeBus(0.84);
    this.sfx = makeBus(0.58);

    // Procedural stereo convolution reverb (2.2s smooth studio tail)
    const conv = ctx.createConvolver();
    const irLen = Math.floor(ctx.sampleRate * 2.2);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lpf = 0;
      for (let i = 0; i < irLen; i++) {
        const t = i / irLen;
        lpf += 0.35 * ((Math.random() * 2 - 1) - lpf);
        d[i] = lpf * Math.pow(1 - t, 2.5) * (i < 380 ? i / 380 : 1);
      }
    }
    conv.buffer = ir;
    this.revOut = ctx.createGain();
    this.revOut.gain.value = 0.85;
    conv.connect(this.revOut);
    this.revOut.connect(master);
    this.reverb = conv;

    // White noise buffer
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;

    // Custom PeriodicWaves (Piano, Electric Piano, Drawbar Organ)
    const mkWave = a => ctx.createPeriodicWave(new Float32Array(a.length), new Float32Array(a));
    this.waves.piano = mkWave([0, 1, 0.52, 0.3, 0.19, 0.12, 0.085, 0.06, 0.04, 0.03, 0.02, 0.014]);
    this.waves.keys  = mkWave([0, 1, 0.3, 0.1, 0.16, 0.03, 0.05]);
    this.waves.organ = mkWave([0, 0.22, 0.9, 0, 0.55, 0, 0.3, 0, 0.2]);

    this.ready = true;
    // Start preloading snappy Hip-Hop vocal chops in the background right away (~160KB total)
    if (!this._vocalsPreloaded) {
      this._vocalsPreloaded = true;
      this.preloadAllVocals();
    }
    if (this.sampler) {
      this.sampler.decodePendingBlobs();
    }
    return ctx;
  }

  attachSampler(sampler) {
    this.sampler = sampler;
  }

  // ── Real Human Spoken Rap Vocal Loader & Zero-Latency Web Audio Player ──
  async loadVocalClip(clipId) {
    if (!clipId) return null;
    if (this.vocalBuffers.has(clipId)) return this.vocalBuffers.get(clipId);
    if (this._vocalLoading.has(clipId)) return this._vocalLoading.get(clipId);
    const p = (async () => {
      try {
        const res = await fetch(`./assets/vocals/${clipId}.mp3`);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const ctx = this.init();
        const buf = await ctx.decodeAudioData(arr);
        this.vocalBuffers.set(clipId, buf);
        return buf;
      } catch (err) {
        console.warn('Vocal clip load failed:', clipId, err);
        return null;
      } finally {
        this._vocalLoading.delete(clipId);
      }
    })();
    this._vocalLoading.set(clipId, p);
    return p;
  }

  preloadVocalPack(packId) {
    const T = VOCAL_TIMBRES[packId];
    if (!T || !T.clips) return;
    for (const c of T.clips) this.loadVocalClip(c.id);
  }

  preloadAllVocals() {
    // Prioritize currently selected pack first (and mpcChops for sampler fallback), then remaining chop packs
    this.preloadVocalPack(this.vocalTimbre);
    this.preloadVocalPack('mpcChops');
    for (const id of VOCAL_TIMBRE_ORDER) {
      if (VOCAL_TIMBRES[id].group === 'spoken' && id !== this.vocalTimbre && id !== 'mpcChops') {
        this.preloadVocalPack(id);
      }
    }
  }

  stopSpokenVocal(fadeSec = 0.04) {
    const cur = this._activeSpoken;
    if (!cur || !this.ctx) return;
    this._activeSpoken = null;
    const t = this.ctx.currentTime;
    try {
      cur.gain.gain.cancelScheduledValues(t);
      cur.gain.gain.setTargetAtTime(0.0001, t, fadeSec);
      cur.src.stop(t + fadeSec * 4 + 0.03);
    } catch (_) {}
  }

  playSpokenClip(clipObj, packCfg = {}, opts = {}) {
    const ctx = this.init();
    const clipId = clipObj.id;
    const dest = opts.dest || this.music;

    const launch = buf => {
      if (!buf || !this.ctx) return null;
      if (!opts.allowOverlap) this.stopSpokenVocal(0.035);
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      // Subtle tempo-adaptive cadence scaling when beat BPM is faster/slower (stays natural!)
      const bpmRatio = clamp(this.bpm / 118, 0.90, 1.14);
      src.playbackRate.value = opts.rate || bpmRatio;

      // Live mouth-modulated presence EQ (opening mouth wider brightens rap vocal presence!)
      const eq = this.ctx.createBiquadFilter();
      eq.type = 'peaking';
      eq.frequency.value = 2800;
      eq.Q.value = 1.1;
      eq.gain.value = 2.0 + clamp(this.faceMod.mouth || 0.5, 0, 1) * 4.5;

      const g = this.ctx.createGain();
      g.gain.value = (packCfg.gain || 1.25) * (opts.vel || 0.92);

      src.connect(eq);
      eq.connect(g);
      g.connect(dest);

      if (this.reverb && (packCfg.revSend || 0.25) > 0) {
        const revG = this.ctx.createGain();
        revG.gain.value = packCfg.revSend || 0.25;
        g.connect(revG);
        revG.connect(this.reverb);
      }

      const handle = { src, gain: g, eq, rapMode: 'spoken', clip: clipObj, srcs: [src], gate: null };
      if (!opts.allowOverlap) this._activeSpoken = handle;
      src.onended = () => {
        if (this._activeSpoken === handle) this._activeSpoken = null;
      };
      src.start(t);
      return handle;
    };

    const cached = this.vocalBuffers.get(clipId);
    if (cached) {
      return { voice: launch(cached), clip: clipObj };
    }
    // Kick off async decode and play immediately once decoded (~20ms on localhost)
    this.loadVocalClip(clipId).then(buf => { if (buf) launch(buf); });
    return { voice: null, clip: clipObj };
  }

  playSpokenPack(packId, opts = {}) {
    const T = VOCAL_TIMBRES[packId];
    if (!T || !T.clips || !T.clips.length) return null;
    const idx = (this._packCursor[packId] || 0) % T.clips.length;
    this._packCursor[packId] = (idx + 1) % T.clips.length;
    const clip = T.clips[idx];
    return this.playSpokenClip(clip, T, opts);
  }

  // ── Live Real-Human MPC Vocal Sampler Playback with 5 Hip-Hop DSP FX Chains ──
  playSampleBuffer(buf, label = '真人采样', fxId = this.sampleFx, opts = {}) {
    if (!buf) return null;
    const ctx = this.init();
    const dest = opts.dest || this.music;
    if (!opts.allowOverlap) this.stopSpokenVocal(0.03);

    const t = ctx.currentTime;
    const fx = SAMPLE_FX_PRESETS[fxId] || SAMPLE_FX_PRESETS.mpc;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opts.rate || fx.rate || 1.0;

    let node = src;
    let liveEq = null;
    let revSendAmt = 0.24;
    let slapSendAmt = 0;
    let outGain = 1.25;

    if (fx.id === 'mpc') {
      // Classic Akai MPC-3000 Vinyl Chop chain: warm bandpass + punchy 2.6k presence + soft tape sat + slapback dub echo
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 185; hp.Q.value = 0.7;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6400; lp.Q.value = 0.7;
      const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 2600; pk.Q.value = 1.1; pk.gain.value = 4.2;
      const sh = ctx.createWaveShaper();
      const curve = new Float32Array(257);
      for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 1.65) * 0.96;
      sh.curve = curve;
      node.connect(hp); hp.connect(pk); pk.connect(lp); lp.connect(sh);
      node = sh;
      liveEq = pk;
      revSendAmt = 0.26;
      slapSendAmt = 0.34;
      outGain = 1.32;
    } else if (fx.id === 'megaphone') {
      // Live MC Megaphone / Radio Shout FX
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 540; hp.Q.value = 1.1;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2850; lp.Q.value = 1.4;
      const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1450; pk.Q.value = 1.8; pk.gain.value = 6.5;
      const sh = ctx.createWaveShaper();
      const curve = new Float32Array(257);
      for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 3.4) * 0.88;
      sh.curve = curve;
      node.connect(hp); hp.connect(pk); pk.connect(lp); lp.connect(sh);
      node = sh;
      liveEq = pk;
      revSendAmt = 0.32;
      slapSendAmt = 0.40;
      outGain = 1.15;
    } else if (fx.id === 'drill') {
      // Dark Pitched-Down Underground Phonk / Drill Voice
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 110;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
      const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1650; pk.Q.value = 1.0; pk.gain.value = 3.5;
      node.connect(hp); hp.connect(pk); pk.connect(lp);
      node = lp;
      liveEq = pk;
      revSendAmt = 0.38;
      slapSendAmt = 0.28;
      outGain = 1.36;
    } else if (fx.id === 'chipmunk') {
      // Pitched-Up Kanye/Trap Soul Vocal Chop
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 260;
      const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 3200; pk.Q.value = 1.2; pk.gain.value = 3.5;
      node.connect(hp); hp.connect(pk);
      node = pk;
      liveEq = pk;
      revSendAmt = 0.30;
      slapSendAmt = 0.36;
      outGain = 1.22;
    } else {
      // Clean Studio Vocal ('studio')
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
      const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 3000; pk.Q.value = 0.9; pk.gain.value = 2.8;
      node.connect(hp); hp.connect(pk);
      node = pk;
      liveEq = pk;
      revSendAmt = 0.20;
      slapSendAmt = 0.14;
      outGain = 1.30;
    }

    const g = ctx.createGain();
    g.gain.value = outGain * (opts.vel || 0.95);
    node.connect(g);
    g.connect(dest);

    // Tempo-synced slapback dub echo tail for authentic Hip-Hop sampler bounce
    if (slapSendAmt > 0) {
      const del = ctx.createDelay(1.0);
      del.delayTime.value = clamp(60 / Math.max(this.bpm, 60) * 0.375, 0.13, 0.28);
      const fb = ctx.createGain(); fb.gain.value = 0.26;
      const lpD = ctx.createBiquadFilter(); lpD.type = 'lowpass'; lpD.frequency.value = 2400;
      const wet = ctx.createGain(); wet.gain.value = slapSendAmt;
      g.connect(del);
      del.connect(lpD);
      lpD.connect(wet);
      lpD.connect(fb);
      fb.connect(del);
      wet.connect(dest);
    }

    if (this.reverb && revSendAmt > 0) {
      const revG = ctx.createGain();
      revG.gain.value = revSendAmt;
      g.connect(revG);
      revG.connect(this.reverb);
    }

    const handle = { src, gain: g, eq: liveEq, rapMode: 'spoken', clip: { id: 'user_sample', text: label }, srcs: [src], gate: null };
    if (!opts.allowOverlap) this._activeSpoken = handle;
    src.onended = () => {
      if (this._activeSpoken === handle) this._activeSpoken = null;
    };
    src.start(t);
    return handle;
  }

  playUserSamplePad(padIdx, opts = {}) {
    const pad = this.sampler?.pads?.[padIdx];
    if (!pad) return null;
    if (pad.buffer) {
      const voice = this.playSampleBuffer(pad.buffer, pad.label, this.sampleFx, opts);
      return { voice, label: pad.label, isCustom: true, padIdx };
    }
    // Empty pad falls back to its labeled built-in MPC chop so every pad always makes punchy sound!
    const fallback = { id: pad.fallbackClip, text: pad.label };
    const res = this.playSpokenClip(fallback, VOCAL_TIMBRES.mpcChops, opts);
    return { voice: res?.voice || null, label: pad.label, isCustom: false, padIdx };
  }

  playNextUserSample(opts = {}) {
    const populated = this.sampler ? this.sampler.getPopulatedPads() : [];
    if (populated.length > 0) {
      const pad = populated[this._userSampleCursor % populated.length];
      this._userSampleCursor = (this._userSampleCursor + 1) % populated.length;
      const voice = this.playSampleBuffer(pad.buffer, pad.label, this.sampleFx, opts);
      return { voice, label: pad.label, isCustom: true, padIdx: pad.id };
    }
    // Graceful fallback to snappy built-in "要要切克闹 / 吆 / Check" pack if user hasn't recorded yet
    const res = this.playSpokenPack('mpcChops', opts);
    return { voice: res?.voice || null, label: res?.clip?.text || '要要，切克闹！', isCustom: false, padIdx: -1 };
  }

  setVolume(v) {
    this.masterVol = clamp(v, 0, 1);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.masterVol, this.ctx.currentTime, 0.03);
    }
  }

  getSpectrumLevel() {
    if (!this.analyser) return { bass: 0, mid: 0, high: 0, energy: 0, bins: [] };
    this.analyser.getByteFrequencyData(this._freqData);
    const d = this._freqData;
    let b = 0, m = 0, h = 0;
    for (let i = 0; i < 8; i++) b += d[i];
    for (let i = 8; i < 32; i++) m += d[i];
    for (let i = 32; i < 72; i++) h += d[i];
    const bass = b / (8 * 255);
    const mid = m / (24 * 255);
    const high = h / (40 * 255);
    return { bass, mid, high, energy: (bass * 0.5 + mid * 0.35 + high * 0.15), bins: d };
  }

  // Real-time Air FX (hand air pad or head tilt!)
  setFx(dark, thin, echo, bpm = this.bpm) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.lp.frequency.setTargetAtTime(20000 * Math.pow(0.022, clamp(dark, 0, 1)), t, 0.05);
    this.hp.frequency.setTargetAtTime(22 * Math.pow(75, clamp(thin, 0, 1)), t, 0.05);
    this.echoSend.gain.setTargetAtTime(clamp(echo, 0, 1) * 0.68, t, 0.05);
    this.echoDelay.delayTime.setTargetAtTime(clamp(60 / Math.max(bpm, 50) * 0.75, 0.1, 1.4), t, 0.1);
  }

  // Continuous Facial Audio Modulation (Mouth Wah, Smile Reverb Shimmer, Head Tilt FX)
  setFaceMod({ mouth = 0, smile = 0, tilt = 0, enableTiltFx = false, bpm = this.bpm }) {
    this.faceMod = { mouth, smile, tilt };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;

    // Mouth opens resonant vocal wah filter (420 Hz -> 2800 Hz)
    const wahFreq = 420 + clamp(mouth, 0, 1) * 2400;
    const wahGain = clamp(mouth, 0, 1) * 7.5;
    this.wah.frequency.setTargetAtTime(wahFreq, t, 0.035);
    this.wah.gain.setTargetAtTime(wahGain, t, 0.045);

    // Smile gently expands studio reverb shimmer
    this.revOut.gain.setTargetAtTime(0.8 + clamp(smile, 0, 1) * 0.48, t, 0.08);

    if (enableTiltFx) {
      const absTilt = Math.abs(tilt);
      const active = clamp((absTilt - 0.18) / 0.65, 0, 1);
      const dark = tilt < -0.18 ? active * 0.72 : 0;
      const thin = tilt > 0.18 ? active * 0.65 : 0;
      const echo = active * 0.72;
      this.setFx(dark, thin, echo, bpm);
    }
  }

  instBus(id, dest) {
    dest = dest || this.music;
    const cache = dest._buses || (dest._buses = {});
    if (cache[id]) return cache[id];
    const ctx = this.ctx;
    const cfg = {
      guitar: { gain: 0.8, rev: 0.18 }, piano: { gain: 0.78, rev: 0.22 }, harp: { gain: 0.85, rev: 0.32 },
      oud: { gain: 0.88, rev: 0.16 }, bass: { gain: 1.0, rev: 0.03, lp: 1400 }, strings: { gain: 0.54, rev: 0.36 },
      flute: { gain: 0.64, rev: 0.34 }, bells: { gain: 0.54, rev: 0.42 }, drums: { gain: 0.92, rev: 0.07 },
      keys: { gain: 0.56, rev: 0.24 }, sub: { gain: 0.95, rev: 0 },
      egtr: { gain: 0.44, rev: 0.22, drive: 7, lp: 3600 }, qanun: { gain: 0.82, rev: 0.26 }, sitar: { gain: 0.74, rev: 0.28, peak: 2700 },
      organ: { gain: 0.74, rev: 0.26 }, marimba: { gain: 0.88, rev: 0.22 }, kalimba: { gain: 0.86, rev: 0.3 },
      steelpan: { gain: 0.82, rev: 0.3 }, violin: { gain: 0.56, rev: 0.32 }, cello: { gain: 0.72, rev: 0.3 },
      trumpet: { gain: 0.8, rev: 0.28 }, voices: { gain: 1.95, rev: 0.42 }, synth: { gain: 0.46, rev: 0.24 },
      phonkBell: { gain: 0.72, rev: 0.16, drive: 2.8, peak: 1150 },
      gfunk: { gain: 0.56, rev: 0.34, lp: 4600 },
      subGlide: { gain: 1.0, rev: 0, lp: 900 },
    }[id] || { gain: 0.72, rev: 0.18 };

    const inp = ctx.createGain();
    inp.gain.value = cfg.gain;
    let tail = inp;
    if (cfg.drive) {
      const pre = ctx.createGain();
      pre.gain.value = cfg.drive;
      const sh = ctx.createWaveShaper();
      const c = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) {
        const x = i / 512 - 1;
        c[i] = Math.tanh(x * 1.6) * 0.8;
      }
      sh.curve = c;
      sh.oversample = '2x';
      tail.connect(pre);
      pre.connect(sh);
      tail = sh;
    }
    if (cfg.peak) {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = cfg.peak;
      f.Q.value = 1.2;
      f.gain.value = 7;
      tail.connect(f);
      tail = f;
    }
    if (cfg.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cfg.lp;
      tail.connect(f);
      tail = f;
    }
    tail.connect(dest);
    if (cfg.rev) {
      const s = ctx.createGain();
      s.gain.value = cfg.rev;
      tail.connect(s);
      s.connect(this.reverb);
    }
    return (cache[id] = inp);
  }

  // Karplus-Strong physical string model (cached per instrument + MIDI note)
  ksBuffer(id, midi) {
    const key = id + ':' + midi;
    const hit = this.ks.get(key);
    if (hit) return hit;
    const P = {
      guitar: { dur: 2.5, bright: 0.62, pick: 0.2,  t60: 3.4 },
      harp:   { dur: 3.0, bright: 0.34, pick: 0.48, t60: 5.0 },
      oud:    { dur: 1.7, bright: 0.85, pick: 0.11, t60: 1.9, det: [-6, 6] },
      bass:   { dur: 2.2, bright: 0.24, pick: 0.3,  t60: 3.0 },
      egtr:   { dur: 2.8, bright: 0.7,  pick: 0.14, t60: 4.8 },
      qanun:  { dur: 2.3, bright: 0.9,  pick: 0.08, t60: 2.8, det: [-7, 0, 7] },
      sitar:  { dur: 3.0, bright: 0.95, pick: 0.06, t60: 4.5, buzz: true },
    }[id];
    const ctx = this.ctx, sr = ctx.sampleRate, n = Math.floor(sr * P.dur);
    const data = new Float32Array(n);
    const render = (freq, gain) => {
      const period = sr / freq;
      let N = Math.floor(period - 0.5), frac = period - 0.5 - N;
      if (frac < 0.1) { N -= 1; frac += 1; }
      if (N < 2) N = 2;
      const C = (1 - frac) / (1 + frac);
      const dl = new Float32Array(N);
      let lp = 0;
      for (let i = 0; i < N; i++) { lp += P.bright * ((Math.random() * 2 - 1) - lp); dl[i] = lp; }
      const off = Math.max(1, Math.round(P.pick * N));
      const ex = dl.slice();
      let peak = 1e-6;
      for (let i = 0; i < N; i++) { dl[i] = ex[i] - ex[(i - off + N) % N]; peak = Math.max(peak, Math.abs(dl[i])); }
      for (let i = 0; i < N; i++) dl[i] /= peak;
      const decay = Math.pow(0.001, 1 / (freq * P.t60));
      let idx = 0, prev = 0, apx = 0, apy = 0;
      for (let i = 0; i < n; i++) {
        const x = dl[idx];
        const avg = P.buzz && x < 0 ? 0.9 * x + 0.1 * prev : 0.5 * (x + prev);
        prev = x;
        const y = C * avg + apx - C * apy;
        apx = avg;
        apy = y;
        dl[idx] = y * decay;
        data[i] += x * gain;
        if (++idx >= N) idx = 0;
      }
    };
    const f = midiHz(midi);
    if (P.det) for (const c of P.det) render(f * Math.pow(2, c / 1200), 1 / P.det.length + 0.1);
    else render(f, 1);

    let peak = 1e-6;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(data[i]));
    const fade = Math.floor(sr * 0.05);
    for (let i = 0; i < n; i++) {
      let g = 0.85 / peak;
      if (i > n - fade) g *= (n - i) / fade;
      data[i] *= g;
    }
    const buf = ctx.createBuffer(1, n, sr);
    buf.getChannelData(0).set(data);
    if (this.ks.size > 260) this.ks.delete(this.ks.keys().next().value);
    this.ks.set(key, buf);
    return buf;
  }

  _env(param, t, pts) {
    param.cancelScheduledValues(t);
    param.setValueAtTime(pts[0][1], t + pts[0][0]);
    for (let i = 1; i < pts.length; i++) {
      const [dt, v, kind] = pts[i];
      if (kind === 'exp') param.exponentialRampToValueAtTime(Math.max(v, 1e-4), t + dt);
      else param.linearRampToValueAtTime(v, t + dt);
    }
  }

  _noiseSrc(t, dur) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
    if (this._vc) this._vc.push(s);
    return s;
  }

  _oscAt(type, freq, t, dur) {
    const o = this.ctx.createOscillator();
    if (typeof type === 'string') o.type = type;
    else o.setPeriodicWave(type);
    o.frequency.value = freq;
    o.start(t);
    o.stop(t + dur + 0.05);
    if (this._vc) this._vc.push(o);
    return o;
  }

  playNote(id, midi, t, vel = 0.8, dest = null, len = 1, o = null) {
    if (!this.ctx) return null;
    t = Math.max(t, this.ctx.currentTime);
    vel = clamp(vel, 0.05, 1);
    if (id === 'epiano') id = 'keys';
    const bus = this.instBus(id, dest || this.music);
    const held = !!(o && o.held);
    let out = bus, gate = null;
    if (held) {
      gate = this.ctx.createGain();
      gate.connect(bus);
      out = gate;
    }
    const hs = held ? 24 : o && o.holdSec;
    const H = base => (hs != null ? Math.max(hs, 0.08) : base * (len || 1));
    const srcs = this._vc = [];
    let vocalData = null;
    try {
      vocalData = this._buildVoice(id, midi, t, vel, out, len, H, o);
    } finally {
      this._vc = null;
    }
    return {
      srcs,
      gate,
      t,
      formants: vocalData ? vocalData.filters : null,
      formantSpec: vocalData ? vocalData.spec : null,
      rapMode: vocalData ? vocalData.rapMode : null,
      pitchOscs: vocalData ? vocalData.pitchOscs : null,
      baseHz: vocalData ? vocalData.baseHz : null,
      beatboxFilter: vocalData ? vocalData.beatboxFilter : null,
      cleanup: vocalData ? vocalData.cleanup : null,
      prevMouth: this.faceMod.mouth || 0.5,
      lastStepIdx: -1,
    };
  }

  releaseVoice(v) {
    if (!v || !this.ctx) return;
    if (v.cleanup) { try { v.cleanup(); } catch (_) {} v.cleanup = null; }
    const t = this.ctx.currentTime;
    if (v.gate) v.gate.gain.setTargetAtTime(0, t, 0.06);
    for (const s of v.srcs) {
      try { s.stop(t + 0.5); } catch (_) {}
    }
  }

  bendVoice(v, cents, glide = 0.025) {
    if (!v || !this.ctx) return;
    const t = this.ctx.currentTime;
    for (const s of v.srcs) {
      if (!s.detune) continue;
      if (s._d0 == null) s._d0 = s.detune.value;
      s.detune.cancelScheduledValues(t);
      s.detune.setTargetAtTime(s._d0 + cents, t, glide);
    }
  }

  // Morph vocal choir & rap mouth modes live according to mouth openness
  morphVoiceMouth(v, mouthOpen) {
    if (!v || !this.ctx) return;
    const t = this.ctx.currentTime;
    const m = clamp(mouthOpen, 0, 1);

    // 1. Standard & Rap Formant Vowel Sweep
    if (v.formants) {
      const spec = v.formantSpec || VOCAL_TIMBRES.angelChoir.formants;
      for (let i = 0; i < v.formants.length && i < spec.length; i++) {
        const fr = lerp(spec[i].lo, spec[i].hi, m);
        v.formants[i].frequency.setTargetAtTime(fr, t, 0.025);
      }
    }

    // 2. Auto-Tune Rap: quantized hard-tuned pitch snap up minor pentatonic steps as jaw opens!
    if (v.rapMode === 'autotune' && v.pitchOscs && v.baseHz) {
      const steps = [0, 3, 5, 7, 10, 12]; // hard-tuned minor pentatonic semitones
      const idx = clamp(Math.floor(m * steps.length), 0, steps.length - 1);
      if (idx !== v.lastStepIdx) {
        v.lastStepIdx = idx;
        const targetHz = v.baseHz * Math.pow(2, steps[idx] / 12);
        for (const osc of v.pitchOscs) {
          osc.frequency.cancelScheduledValues(t);
          osc.frequency.setTargetAtTime(targetHz, t, 0.012); // signature 12ms hard Auto-Tune snap!
        }
      }
    }

    // 3. DJ Scratch: jaw position + jaw movement velocity literally scratch pitch forward & backward!
    if (v.rapMode === 'scratch' && v.pitchOscs && v.baseHz) {
      const dm = clamp((m - (v.prevMouth ?? m)) * 8.5, -1.3, 1.3);
      const ratio = clamp(0.65 + m * 1.15 + dm * 0.75, 0.35, 2.75);
      for (const osc of v.pitchOscs) {
        osc.frequency.setTargetAtTime(v.baseHz * ratio, t, 0.016);
      }
    }

    // 4. Mouth Beatbox: mouth cavity filter opens bright ("bm-bm" -> "BAP-TS-KAA!")
    if (v.rapMode === 'beatbox' && v.beatboxFilter) {
      v.beatboxFilter.frequency.setTargetAtTime(lerp(520, 6800, m), t, 0.03);
    }

    // 5. Real Spoken Rap Vocal: mouth openness boosts crisp studio vocal presence
    if (v.rapMode === 'spoken' && v.eq) {
      v.eq.gain.setTargetAtTime(1.5 + m * 6.5, t, 0.04);
      v.eq.frequency.setTargetAtTime(lerp(1900, 3400, m), t, 0.04);
    }

    v.prevMouth = m;
  }

  // Play a short expressive preview sweeping mouth openness when switching vocal / rap timbre
  previewVocalTimbre(timbreId, key = 9, scale = 'pentamin') {
    this.init();
    this.vocalTimbre = VOCAL_TIMBRES[timbreId] ? timbreId : 'mpcChops';
    const T = VOCAL_TIMBRES[this.vocalTimbre];

    // User's Own Real-Voice MPC Sampler Pack
    if (T.rapMode === 'userSample') {
      const res = this.playNextUserSample({ vel: 0.96 });
      if (!res) return null;
      return res.isCustom
        ? `${res.label}（真人采样）`
        : `${res.label}（点「🎙️ 采样」录自己真声！）`;
    }

    // Snappy Hip-Hop Vocal Chop Pack -> immediately play the next crisp chop!
    if (T.rapMode === 'spoken' && T.clips) {
      const res = this.playSpokenPack(this.vocalTimbre, { vel: 0.96 });
      return res ? res.clip.text : null;
    }

    const parent = SCALES[scale]?.parent || 'minor';
    const isSingle = T.rapMode === 'beatbox' || T.rapMode === 'scratch' || T.rapMode === 'autotune';
    const notes = isSingle
      ? [scaleDegree(parent, key, 3, 0)]
      : [0, 2, 4].map(d => scaleDegree(parent, key, 3, d));
    const t0 = this.ctx.currentTime;
    const vs = notes.map((m, i) =>
      this.playNote('voices', m, t0 + i * 0.025, 0.78, this.music, 1, {
        holdSec: T.rapMode === 'beatbox' ? 0.95 : 0.78,
        vocalTimbre: this.vocalTimbre,
      })
    ).filter(Boolean);

    // Animate mouth sweep so user hears Auto-Tune stepping, DJ scratching, Beatbox filtering, or Choir morphing!
    const steps = 12;
    for (let k = 0; k <= steps; k++) {
      setTimeout(() => {
        const openVal = T.rapMode === 'scratch'
          ? 0.2 + Math.abs(Math.sin(k * 1.15)) * 0.78
          : 0.14 + Math.sin((k / steps) * Math.PI) * 0.84;
        for (const v of vs) this.morphVoiceMouth(v, openVal);
      }, k * 65);
    }
    setTimeout(() => { for (const v of vs) this.releaseVoice(v); }, T.rapMode === 'beatbox' ? 980 : 880);
    return null;
  }

  _buildVoice(id, midi, t, vel, out, len, H, o = null) {
    const ctx = this.ctx;
    const f = midiHz(midi);

    if (['guitar', 'harp', 'oud', 'bass', 'egtr', 'qanun', 'sitar'].includes(id)) {
      const s = ctx.createBufferSource();
      s.buffer = this.ksBuffer(id, midi);
      this._vc.push(s);
      const g = ctx.createGain();
      g.gain.value = 0.25 + 0.75 * vel;
      s.connect(g);
      g.connect(out);
      s.start(t);
      if (id === 'bass') {
        const o = this._oscAt('sine', f, t, 0.9), og = ctx.createGain();
        this._env(og.gain, t, [[0, 0], [0.01, 0.5 * vel], [0.9, 0.0001, 'exp']]);
        o.connect(og); og.connect(out);
      }
      return null;
    }
    if (id === 'piano' || id === 'keys') {
      const dur = clamp(3.0 - (midi - 36) * 0.03, 1.1, 3.0) * (len || 1);
      const g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 0.4;
      this._env(lp.frequency, t, [[0, Math.min(11000, f * 5 + 2500 * vel + 600)], [dur * 0.6, Math.max(500, f * 1.6), 'exp']]);
      this._env(g.gain, t, [[0, 0], [0.005, 0.55 * vel], [0.12, 0.3 * vel, 'exp'], [dur, 0.0001, 'exp']]);
      const wave = id === 'keys' ? this.waves.keys : this.waves.piano;
      const o1 = this._oscAt(wave, f, t, dur), o2 = this._oscAt(wave, f * 1.0018, t, dur);
      const g2 = ctx.createGain(); g2.gain.value = 0.6;
      o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(out);
      if (id === 'piano') {
        const n = this._noiseSrc(t, 0.04), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
        bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.8;
        this._env(ng.gain, t, [[0, 0.18 * vel], [0.035, 0.0001, 'exp']]);
        n.connect(bp); bp.connect(ng); ng.connect(out);
      }
      return null;
    }
    if (id === 'strings') {
      const hold = H(0.95), dur = hold + 0.8;
      const g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1100 + 2400 * vel; lp.Q.value = 0.6;
      this._env(g.gain, t, [[0, 0], [0.09, 0.3 * vel], [hold, 0.24 * vel], [dur, 0.0001, 'exp']]);
      const lfo = this._oscAt('sine', 5.3, t, dur), lg = ctx.createGain();
      this._env(lg.gain, t, [[0, 0], [0.25, 0], [0.6, 7]]);
      lfo.connect(lg);
      for (const d of [-9, 0, 8]) {
        const o = this._oscAt('sawtooth', f, t, dur);
        o.detune.value = d; lg.connect(o.detune); o.connect(lp);
      }
      lp.connect(g); g.connect(out);
      return null;
    }
    if (id === 'flute') {
      const hold = H(0.5), dur = hold + 0.3;
      const g = ctx.createGain();
      this._env(g.gain, t, [[0, 0], [0.05, 0.5 * vel], [hold, 0.42 * vel], [dur, 0.0001, 'exp']]);
      const lfo = this._oscAt('sine', 5, t, dur), lg = ctx.createGain();
      this._env(lg.gain, t, [[0, 0], [0.18, 0], [0.45, 9]]);
      lfo.connect(lg);
      const o1 = this._oscAt('sine', f, t, dur), o2 = this._oscAt('triangle', f * 2, t, dur), g2 = ctx.createGain();
      g2.gain.value = 0.13;
      lg.connect(o1.detune); lg.connect(o2.detune);
      o1.connect(g); o2.connect(g2); g2.connect(g);
      const n = this._noiseSrc(t, dur), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = Math.min(9000, f * 2.2); bp.Q.value = 1.6;
      this._env(ng.gain, t, [[0, 0.45], [0.07, 0.1, 'exp'], [dur, 0.05]]);
      n.connect(bp); bp.connect(ng); ng.connect(g);
      g.connect(out);
      return null;
    }
    if (id === 'bells') {
      const dur = 2.6;
      const g = ctx.createGain();
      this._env(g.gain, t, [[0, 0], [0.003, 0.5 * vel], [dur, 0.0001, 'exp']]);
      const car = this._oscAt('sine', f, t, dur), mod = this._oscAt('sine', f * 3.51, t, dur), mg = ctx.createGain();
      this._env(mg.gain, t, [[0, f * (1.2 + 2 * vel)], [1.1, f * 0.15, 'exp']]);
      mod.connect(mg); mg.connect(car.frequency);
      const p2 = this._oscAt('sine', f * 2.76, t, 0.9), pg = ctx.createGain();
      this._env(pg.gain, t, [[0, 0.16 * vel], [0.8, 0.0001, 'exp']]);
      car.connect(g); p2.connect(pg); pg.connect(g); g.connect(out);
      return null;
    }
    if (id === 'organ') {
      const hold = H(0.55), dur = hold + 0.14;
      const g = ctx.createGain(), trem = ctx.createGain();
      this._env(g.gain, t, [[0, 0], [0.012, 0.5 * vel], [hold, 0.5 * vel], [dur, 0.0001, 'exp']]);
      const o = this._oscAt(this.waves.organ, f / 2, t, dur);
      const lfo = this._oscAt('sine', 6.2, t, dur), lg = ctx.createGain();
      lg.gain.value = 0.12; trem.gain.value = 0.88;
      lfo.connect(lg); lg.connect(trem.gain);
      o.connect(trem); trem.connect(g); g.connect(out);
      return null;
    }
    if (id === 'marimba' || id === 'kalimba') {
      const M = id === 'marimba';
      const g = ctx.createGain(); g.gain.value = 1; g.connect(out);
      const part = (mult, level, decay) => {
        const o = this._oscAt('sine', f * mult, t, decay), pg = ctx.createGain();
        this._env(pg.gain, t, [[0, 0], [0.002, level * vel], [decay, 0.0001, 'exp']]);
        o.connect(pg); pg.connect(g);
      };
      if (M) { part(1, 0.6, 0.9); part(4, 0.22, 0.14); part(10, 0.07, 0.04); }
      else { part(1, 0.6, 1.7); part(2, 0.08, 0.5); part(5.4, 0.16, 0.09); part(8.9, 0.05, 0.04); }
      return null;
    }
    if (id === 'steelpan') {
      const dur = 1.5;
      const g = ctx.createGain();
      this._env(g.gain, t, [[0, 0], [0.004, 0.5 * vel], [0.2, 0.26 * vel, 'exp'], [dur, 0.0001, 'exp']]);
      const car = this._oscAt('sine', f, t, dur), mod = this._oscAt('sine', f * 2, t, dur), mg = ctx.createGain();
      this._env(car.frequency, t, [[0, f * 1.012], [0.05, f, 'exp']]);
      this._env(mg.gain, t, [[0, f * (1.4 + 1.6 * vel)], [0.3, f * 0.18, 'exp']]);
      mod.connect(mg); mg.connect(car.frequency);
      const p2 = this._oscAt('sine', f * 2.005, t, 0.7), pg = ctx.createGain();
      this._env(pg.gain, t, [[0, 0.2 * vel], [0.7, 0.0001, 'exp']]);
      car.connect(g); p2.connect(pg); pg.connect(g); g.connect(out);
      return null;
    }
    if (id === 'violin' || id === 'cello') {
      const V = id === 'violin';
      const hold = H(0.55), dur = hold + 0.24;
      const g = ctx.createGain();
      this._env(g.gain, t, [[0, 0], [0.07, 0.36 * vel], [hold, 0.3 * vel], [dur, 0.0001, 'exp']]);
      const lfo = this._oscAt('sine', V ? 5.8 : 5.1, t, dur), lg = ctx.createGain();
      this._env(lg.gain, t, [[0, 0], [0.16, 0], [0.4, V ? 14 : 9]]);
      lfo.connect(lg);
      let node = ctx.createGain();
      for (const d of [0, 5]) { const o = this._oscAt('sawtooth', f, t, dur); o.detune.value = d; lg.connect(o.detune); o.connect(node); }
      for (const [fr, gain] of (V ? [[520, 6], [1150, 4], [2900, 6]] : [[230, 6], [600, 5], [1500, 4]])) {
        const b = ctx.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = fr; b.Q.value = 2.2; b.gain.value = gain;
        node.connect(b); node = b;
      }
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = (V ? 4800 : 2600) + 1500 * vel;
      node.connect(lp); lp.connect(g);
      const n = this._noiseSrc(t, dur), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = V ? 3200 : 1800; bp.Q.value = 0.7;
      this._env(ng.gain, t, [[0, 0.05], [0.1, 0.012, 'exp'], [dur, 0.008]]);
      n.connect(bp); bp.connect(ng); ng.connect(g);
      g.connect(out);
      return null;
    }
    if (id === 'trumpet') {
      const hold = H(0.4), dur = hold + 0.13;
      const g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 1.4;
      this._env(lp.frequency, t, [[0, f * 1.2], [0.05, Math.min(9000, f * (4 + 4 * vel))], [hold, Math.min(8000, f * 4)], [dur, f * 1.5]]);
      this._env(g.gain, t, [[0, 0], [0.03, 0.4 * vel], [hold, 0.34 * vel], [dur, 0.0001, 'exp']]);
      const lfo = this._oscAt('sine', 5.4, t, dur), lg = ctx.createGain();
      this._env(lg.gain, t, [[0, 0], [0.22, 0], [0.42, 8]]);
      lfo.connect(lg);
      const o1 = this._oscAt('sawtooth', f, t, dur), o2 = this._oscAt('square', f, t, dur), g2 = ctx.createGain();
      g2.gain.value = 0.25; lg.connect(o1.detune); lg.connect(o2.detune);
      this._env(o1.detune, t, [[0, -35], [0.045, 0]]);
      o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(out);
      return null;
    }
    if (id === 'voices') {
      const tid = (o && o.vocalTimbre) || this.vocalTimbre || 'angelChoir';
      const P = VOCAL_TIMBRES[tid] || VOCAL_TIMBRES.angelChoir;
      const vf = midiHz(clamp(midi + (P.octShift || 0), 28, 96));
      const hold = H(0.85), dur = hold + 0.65;

      // ── Special Rap Mode: Mouth Beatbox Engine (live tempo-synced human percussion!) ──
      if (P.rapMode === 'beatbox') {
        const bbFilter = ctx.createBiquadFilter();
        bbFilter.type = 'lowpass';
        bbFilter.frequency.value = lerp(700, 6200, clamp(this.faceMod.mouth || 0.6, 0, 1));
        bbFilter.Q.value = 1.6;
        const bbGain = ctx.createGain();
        bbGain.gain.value = 0.72 * vel;
        bbFilter.connect(bbGain);
        bbGain.connect(out);

        // Vocalized beatbox hit generator ("Bm!", "Ts!", "Pf/Ka!", "Bap!")
        const fireHit = kind => {
          if (!this.ctx) return;
          const now = this.ctx.currentTime;
          if (kind === 'B') {
            // Mouth Kick "BOOM" (sub lip thump + brief vocal click)
            const o1 = this.ctx.createOscillator(), og = this.ctx.createGain();
            o1.type = 'sine';
            this._env(o1.frequency, now, [[0, 175], [0.075, 48, 'exp']]);
            this._env(og.gain, now, [[0, 1.0], [0.22, 0.0001, 'exp']]);
            o1.connect(og); og.connect(bbFilter);
            o1.start(now); o1.stop(now + 0.25);
            const n = this.ctx.createBufferSource(), f1 = this.ctx.createBiquadFilter(), ng = this.ctx.createGain();
            n.buffer = this.noise; f1.type = 'bandpass'; f1.frequency.value = 720; f1.Q.value = 2.2;
            this._env(ng.gain, now, [[0, 0.42], [0.025, 0.0001, 'exp']]);
            n.connect(f1); f1.connect(ng); ng.connect(bbFilter);
            n.start(now, Math.random()); n.stop(now + 0.04);
          } else if (kind === 'K') {
            // Mouth Snare "PF-KAA!" (tight rim-like vocal burst + airy tail)
            const o2 = this.ctx.createOscillator(), og = this.ctx.createGain();
            o2.type = 'triangle';
            this._env(o2.frequency, now, [[0, 290], [0.045, 165, 'exp']]);
            this._env(og.gain, now, [[0, 0.55], [0.1, 0.0001, 'exp']]);
            o2.connect(og); og.connect(bbFilter);
            o2.start(now); o2.stop(now + 0.12);
            const n = this.ctx.createBufferSource(), bp = this.ctx.createBiquadFilter(), ng = this.ctx.createGain();
            n.buffer = this.noise; bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 1.1;
            this._env(ng.gain, now, [[0, 0.82], [0.13, 0.0001, 'exp']]);
            n.connect(bp); bp.connect(ng); ng.connect(bbFilter);
            n.start(now, Math.random()); n.stop(now + 0.15);
          } else {
            // Mouth Hi-Hat "TS!"
            const n = this.ctx.createBufferSource(), hp = this.ctx.createBiquadFilter(), ng = this.ctx.createGain();
            n.buffer = this.noise; hp.type = 'highpass'; hp.frequency.value = 5400;
            this._env(ng.gain, now, [[0, 0.45], [0.045, 0.0001, 'exp']]);
            n.connect(hp); hp.connect(ng); ng.connect(bbFilter);
            n.start(now, Math.random()); n.stop(now + 0.06);
          }
        };

        const pattern = ['B', 't', 'K', 't', 'B', 'B', 'K', 't'];
        let stepIdx = 0;
        fireHit(pattern[stepIdx++ % pattern.length]);
        const stepMs = clamp((60 / Math.max(this.bpm, 75)) * 250, 95, 220); // crisp 16th-note beatbox cadence!
        let timer = null;
        if (hold > 0.25) {
          timer = setInterval(() => { fireHit(pattern[stepIdx++ % pattern.length]); }, stepMs);
        }
        const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };
        setTimeout(stopTimer, Math.min(dur * 1000, 12000));
        return { filters: null, spec: P.formants, rapMode: 'beatbox', beatboxFilter: bbFilter, cleanup: stopTimer };
      }

      const g = ctx.createGain();
      const pitchOscs = [];
      const src = ctx.createGain();
      const lfo = this._oscAt('sine', P.vibRate, t, dur), lg = ctx.createGain();
      this._env(lg.gain, t, [[0, 0], [0.16, 0], [0.45, P.vibDepth]]);
      lfo.connect(lg);

      for (const d of P.detunes) {
        const osc = this._oscAt(P.osc, vf, t, dur);
        osc.detune.value = d;
        lg.connect(osc.detune);
        osc.connect(src);
        pitchOscs.push(osc);
      }

      // ── Rap Mode Specific Character Envelopes & Processing ──
      if (P.rapMode === 'autotune') {
        this._env(g.gain, t, [[0, 0], [0.014, P.gain * vel], [hold, P.gain * 0.88 * vel], [dur, 0.0001, 'exp']]);
        // Hard-tuned Travis Scott / T-Pain pitch snap from below into exact scale pitch!
        for (const osc of pitchOscs) {
          this._env(osc.frequency, t, [[0, vf * 0.89], [0.026, vf, 'exp']]);
        }
      } else if (P.rapMode === 'adlib') {
        // Punchy "AYY! / YUH!" hype-man vocal drop + warm grit + stereo tempo dub delay!
        const aDur = Math.min(dur, 0.42);
        this._env(g.gain, t, [[0, 0], [0.008, P.gain * 1.15 * vel], [0.14, P.gain * 0.68 * vel, 'exp'], [aDur, 0.0001, 'exp']]);
        for (const osc of pitchOscs) {
          this._env(osc.frequency, t, [[0, vf * 1.18], [0.06, vf, 'exp'], [aDur, vf * 0.84, 'exp']]);
        }
        // Built-in dub delay echo ("AYY... ayy... ayy...")
        const del = ctx.createDelay(1.2);
        del.delayTime.value = clamp((60 / Math.max(this.bpm, 75)) * 0.5, 0.16, 0.45);
        const fb = ctx.createGain(); fb.gain.value = 0.46;
        const wet = ctx.createGain(); wet.gain.value = 0.55;
        const hpD = ctx.createBiquadFilter(); hpD.type = 'bandpass'; hpD.frequency.value = 1400; hpD.Q.value = 1.2;
        g.connect(del); del.connect(hpD); hpD.connect(fb); fb.connect(del); hpD.connect(wet); wet.connect(out);
      } else if (P.rapMode === 'phonkchop') {
        // Gritty Memphis VHS cassette vocal + rhythmic 1/8th-note gate chopper synced to BPM!
        this._env(g.gain, t, [[0, 0], [0.015, P.gain * vel], [hold, P.gain * 0.9 * vel], [dur, 0.0001, 'exp']]);
        const chop = ctx.createGain();
        chop.gain.value = 0.55;
        const chopHz = clamp((this.bpm / 60) * 2, 2.2, 6.0); // 1/8th note chop!
        const chopLfo = this._oscAt('square', chopHz, t, dur);
        const chopDepth = ctx.createGain(); chopDepth.gain.value = 0.45;
        chopLfo.connect(chopDepth); chopDepth.connect(chop.gain);
        // Tape grit soft clipper
        const sh = ctx.createWaveShaper(), curve = new Float32Array(257);
        for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 3.2);
        sh.curve = curve;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1150; bp.Q.value = 1.1;
        g.connect(chop); chop.connect(sh); sh.connect(bp); bp.connect(out);
        // Attach formants into g and return early (since g connects via chop->sh->bp->out)
        const m = clamp(this.faceMod.mouth || 0.55, 0, 1);
        const filters = [];
        for (const spec of P.formants) {
          const b = ctx.createBiquadFilter(), bg = ctx.createGain();
          b.type = 'bandpass'; b.frequency.value = lerp(spec.lo, spec.hi, m); b.Q.value = spec.q; bg.gain.value = spec.level;
          src.connect(b); b.connect(bg); bg.connect(g);
          filters.push(b);
        }
        return { filters, spec: P.formants, rapMode: 'phonkchop', pitchOscs, baseHz: vf };
      } else if (P.rapMode === 'scratch') {
        // Vinyl turntable scratch ("wikki-wikki-WAAH!") with initial forward/back flick
        this._env(g.gain, t, [[0, 0], [0.01, P.gain * vel], [hold, P.gain * 0.85 * vel], [dur, 0.0001, 'exp']]);
        for (const osc of pitchOscs) {
          this._env(osc.frequency, t, [[0, vf * 0.72], [0.07, vf * 1.65, 'exp'], [0.16, vf * 0.85, 'exp'], [0.24, vf * 1.25, 'exp']]);
        }
      } else {
        this._env(g.gain, t, [[0, 0], [P.attack, P.gain * vel], [hold, P.gain * 0.85 * vel], [dur, 0.0001, 'exp']]);
      }

      // Melodic Timbre Extra Layers
      if (P.extra === 'pulse') {
        const sq = this._oscAt('square', vf * 0.5, t, dur), sqg = ctx.createGain();
        sqg.gain.value = 0.42; sq.connect(sqg); sqg.connect(src);
      } else if (P.extra === 'warmSaw') {
        const sw = this._oscAt('sawtooth', vf, t, dur), swg = ctx.createGain();
        swg.gain.value = 0.35; lg.connect(sw.detune); sw.connect(swg); swg.connect(src);
      } else if (P.extra === 'organ') {
        const og = this._oscAt(this.waves.organ, vf, t, dur), ogg = ctx.createGain();
        ogg.gain.value = 0.4; og.connect(ogg); og.connect(g);
      } else if (P.extra === 'drone') {
        const dr = this._oscAt('sawtooth', vf * 0.5, t, dur), drg = ctx.createGain();
        drg.gain.value = 0.55; dr.connect(drg); drg.connect(src);
      } else if (P.extra === 'fluteSine') {
        const fs = this._oscAt('sine', vf, t, dur), fsg = ctx.createGain();
        fsg.gain.value = 0.48; lg.connect(fs.detune); fs.connect(fsg); fsg.connect(g);
      } else if (P.extra === 'sub808') {
        const sb = this._oscAt('sine', vf, t, dur), sh = ctx.createWaveShaper();
        const curve = new Float32Array(257);
        for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 2.4);
        sh.curve = curve;
        const sbg = ctx.createGain(); sbg.gain.value = 0.55;
        sb.connect(sh); sh.connect(sbg); sbg.connect(g);
      }

      if (P.breath > 0) {
        const n = this._noiseSrc(t, dur), ng = ctx.createGain();
        ng.gain.value = P.breath;
        n.connect(ng); ng.connect(src);
      }

      const m = clamp(this.faceMod.mouth || 0.55, 0, 1);
      const filters = [];
      for (const spec of P.formants) {
        const b = ctx.createBiquadFilter(), bg = ctx.createGain();
        b.type = 'bandpass';
        b.frequency.value = lerp(spec.lo, spec.hi, m);
        b.Q.value = spec.q;
        bg.gain.value = spec.level;
        src.connect(b); b.connect(bg); bg.connect(g);
        filters.push(b);
      }
      g.connect(out);
      return { filters, spec: P.formants, rapMode: P.rapMode || null, pitchOscs, baseHz: vf };
    }
    if (id === 'phonkBell') {
      // Iconic pitched Memphis TR-808 Cowbell melody voice!
      const dur = 0.52 * (len || 1);
      const g = ctx.createGain(), bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = Math.min(6000, f * 1.45); bp.Q.value = 2.6;
      this._env(g.gain, t, [[0, 0], [0.003, 0.62 * vel], [0.08, 0.28 * vel, 'exp'], [dur, 0.0001, 'exp']]);
      const o1 = this._oscAt('square', f, t, dur);
      const o2 = this._oscAt('square', f * 1.496, t, dur);
      const g2 = ctx.createGain(); g2.gain.value = 0.72;
      o1.connect(bp); o2.connect(g2); g2.connect(bp); bp.connect(g); g.connect(out);
      return null;
    }
    if (id === 'gfunk') {
      // Classic 90s West Coast G-Funk high whistling sine+triangle lead with lazy glide & vibrato
      const hold = H(0.5), dur = hold + 0.28;
      const g = ctx.createGain();
      this._env(g.gain, t, [[0, 0], [0.04, 0.44 * vel], [hold, 0.36 * vel], [dur, 0.0001, 'exp']]);
      const lfo = this._oscAt('sine', 5.6, t, dur), lg = ctx.createGain();
      this._env(lg.gain, t, [[0, 0], [0.16, 0], [0.42, 16]]);
      lfo.connect(lg);
      const o1 = this._oscAt('sine', f, t, dur), o2 = this._oscAt('triangle', f, t, dur), g2 = ctx.createGain();
      g2.gain.value = 0.24;
      this._env(o1.frequency, t, [[0, f * 0.94], [0.075, f, 'exp']]);
      this._env(o2.frequency, t, [[0, f * 0.94], [0.075, f, 'exp']]);
      lg.connect(o1.detune); lg.connect(o2.detune);
      o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
      return null;
    }
    if (id === 'subGlide') {
      // Menacing UK Drill / Rage sliding 808 octave glide!
      const dur = 0.75 * (len || 1);
      const g = ctx.createGain();
      this._env(g.gain, t, [[0, 0], [0.008, 0.95 * vel], [dur, 0.0001, 'exp']]);
      const o = this._oscAt('sine', f, t, dur);
      this._env(o.frequency, t, [[0, f], [0.09, f * 2.0, 'exp'], [0.24, f * 1.498, 'exp'], [dur, f, 'exp']]);
      const sh = ctx.createWaveShaper(), c = new Float32Array(257);
      for (let i = 0; i < 257; i++) c[i] = Math.tanh((i / 128 - 1) * 2.8);
      sh.curve = c;
      o.connect(sh); sh.connect(g); g.connect(out);
      return null;
    }
    if (id === 'synth') {
      const hold = H(0.32), dur = hold + 0.16;
      const g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 6.5;
      this._env(lp.frequency, t, [[0, Math.min(12000, f * (5 + 7 * vel))], [0.22, Math.min(9000, f * 2.2), 'exp']]);
      this._env(g.gain, t, [[0, 0], [0.005, 0.44 * vel], [0.14, 0.3 * vel, 'exp'], [hold, 0.25 * vel], [dur, 0.0001, 'exp']]);
      const o1 = this._oscAt('sawtooth', f, t, dur), o2 = this._oscAt('square', f, t, dur), g2 = ctx.createGain();
      o2.detune.value = 9; g2.gain.value = 0.5;
      o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(out);
      return null;
    }
    if (id === 'sub') {
      const dur = 0.9 * (len || 1);
      const g = ctx.createGain();
      this._env(g.gain, t, [[0, 0], [0.008, 0.9 * vel], [dur, 0.0001, 'exp']]);
      const o = this._oscAt('sine', f, t, dur);
      this._env(o.frequency, t, [[0, f * 2.2], [0.05, f, 'exp']]);
      const sh = ctx.createWaveShaper(), c = new Float32Array(257);
      for (let i = 0; i < 257; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 2.2); }
      sh.curve = c;
      o.connect(sh); sh.connect(g); g.connect(out);
      return null;
    }
    return null;
  }

  playDrum(name, t, vel = 0.85, dest = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    t = Math.max(t, ctx.currentTime);
    vel = clamp(vel, 0.05, 1);
    const out = this.instBus('drums', dest || this.music);
    const g = ctx.createGain();
    g.connect(out);

    const tone = (type, f0, f1, sweep, dur, level) => {
      const o = this._oscAt(type, f0, t, dur), og = ctx.createGain();
      this._env(o.frequency, t, [[0, f0], [sweep, f1, 'exp']]);
      this._env(og.gain, t, [[0, level * vel], [dur, 0.0001, 'exp']]);
      o.connect(og); og.connect(g);
    };
    const noise = (type, freq, q, dur, level, at = 0) => {
      const n = this._noiseSrc(t + at, dur), f = ctx.createBiquadFilter(), ng = ctx.createGain();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      this._env(ng.gain, t + at, [[0, level * vel], [dur, 0.0001, 'exp']]);
      n.connect(f); f.connect(ng); ng.connect(g);
    };

    switch (name) {
      case 'kick':    tone('sine', 155, 44, 0.11, 0.42, 1.0); noise('lowpass', 2500, 0.5, 0.012, 0.35); break;
      case 'snare':   noise('highpass', 1300, 0.6, 0.19, 0.6); tone('triangle', 200, 165, 0.05, 0.11, 0.45); break;
      case 'hat':     noise('highpass', 7800, 0.8, 0.045, 0.32); break;
      case 'ohat':    noise('highpass', 7200, 0.8, 0.3, 0.28); break;
      case 'clap':    noise('bandpass', 1500, 1.1, 0.02, 0.5); noise('bandpass', 1500, 1.1, 0.02, 0.5, 0.012);
                      noise('bandpass', 1500, 1.1, 0.16, 0.55, 0.026); break;
      case 'tomL':    tone('sine', 135, 82, 0.2, 0.34, 0.85); break;
      case 'tomH':    tone('sine', 215, 140, 0.16, 0.28, 0.8); break;
      case 'rim':     tone('triangle', 1750, 1700, 0.01, 0.03, 0.44); noise('bandpass', 2400, 3, 0.02, 0.32); break;
      case 'dum':     tone('sine', 98, 58, 0.09, 0.3, 1.0); noise('lowpass', 900, 0.5, 0.02, 0.4); break;
      case 'tak':     noise('bandpass', 3300, 1.6, 0.04, 0.72); tone('sine', 790, 760, 0.02, 0.06, 0.24); break;
      case 'riq':     noise('highpass', 6200, 1.2, 0.06, 0.24); break;
      case 'ka':      noise('bandpass', 2300, 1.4, 0.035, 0.48); break;
      case 'slap':    noise('bandpass', 1700, 0.9, 0.07, 0.75); tone('sine', 420, 300, 0.03, 0.06, 0.3); break;
      case 'shaker':  noise('highpass', 5200, 0.9, 0.11, 0.22); break;
      case 'cowbell': {
        const bp = ctx.createBiquadFilter(), cg = ctx.createGain();
        bp.type = 'bandpass'; bp.frequency.value = 800; bp.Q.value = 2.5;
        this._env(cg.gain, t, [[0, 0.5 * vel], [0.28, 0.0001, 'exp']]);
        this._oscAt('square', 540, t, 0.3).connect(bp);
        this._oscAt('square', 808, t, 0.3).connect(bp);
        bp.connect(cg); cg.connect(g);
        break;
      }
      case 'tick':    tone('triangle', 1500, 1480, 0.01, 0.04, 0.45); break;
    }
  }

  playEvent(ev, t, dest = null, o = null) {
    if (!this.ctx) return [];
    if (ev.drum) {
      this.playDrum(ev.drum, t, ev.vel || 0.85, dest);
      return [];
    }
    if (ev.inst === 'voices') {
      const tid = (o && o.vocalTimbre) || this.vocalTimbre || 'mpcChops';
      const T = VOCAL_TIMBRES[tid];
      if (T && T.rapMode === 'userSample') {
        const res = this.playNextUserSample({ vel: ev.vel || 0.94, dest: dest || this.music });
        return res && res.voice ? [res.voice] : [];
      }
      if (T && T.rapMode === 'spoken') {
        const res = this.playSpokenPack(tid, { vel: ev.vel || 0.94, dest: dest || this.music });
        return res && res.voice ? [res.voice] : [];
      }
    }
    const notes = ev.down ? ev.notes.slice().reverse() : ev.notes;
    const opts = o || (ev.hold ? { holdSec: ev.hold } : null);
    return notes
      .map((m, i) => this.playNote(ev.inst, m, t + i * 0.022, (ev.vel || 0.8) * (notes.length > 1 ? 0.8 : 1), dest, 1, opts))
      .filter(Boolean);
  }

  // Subtle rhythm game UI feedback SFX
  playGameSfx(type) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (type === 'fever') {
      [72, 76, 79, 84].forEach((m, i) => this.playNote('bells', m, t + i * 0.055, 0.65, this.sfx));
    } else if (type === 'miss') {
      const o = this._oscAt('triangle', 140, t, 0.16);
      const g = this.ctx.createGain();
      this._env(o.frequency, t, [[0, 140], [0.14, 78, 'exp']]);
      this._env(g.gain, t, [[0, 0.16], [0.15, 0.0001, 'exp']]);
      o.connect(g); g.connect(this.sfx);
    } else if (type === 'countdown') {
      this.playDrum('tick', t, 0.7, this.sfx);
    } else if (type === 'go') {
      this.playNote('bells', 76, t, 0.6, this.sfx);
      this.playNote('bells', 83, t + 0.05, 0.65, this.sfx);
    } else if (type === 'tilt') {
      this.playNote('synth', 69, t, 0.45, this.sfx, 0.45);
    }
  }

  // ── Pure Web Audio Hip-Hop DJ Soundboard FX (Airhorn, Siren, Scratch, 808 Drop, Hype Call) ──
  playRapFx(fxId, key = 9, scale = 'minor') {
    this.init();
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const out = this.music;

    if (fxId === 'airhorn') {
      // Iconic Reggae/Hip-Hop Triple-Stutter Airhorn ("BWA-BWA-BWAAAAH!")
      const bursts = [[0, 0.085], [0.115, 0.085], [0.23, 0.72]];
      for (const [off, dur] of bursts) {
        const g = ctx.createGain();
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 1550; bp.Q.value = 1.4;
        this._env(g.gain, t + off, [[0, 0], [0.012, 0.34], [dur * 0.75, 0.28], [dur, 0.0001, 'exp']]);
        for (const freq of [392, 493.88, 587.33, 783.99]) {
          for (const det of [-14, 14]) {
            const o = ctx.createOscillator();
            o.type = 'sawtooth';
            o.frequency.setValueAtTime(freq * 0.92, t + off);
            o.frequency.exponentialRampToValueAtTime(freq, t + off + 0.03);
            o.detune.value = det;
            o.connect(bp);
            o.start(t + off); o.stop(t + off + dur + 0.06);
          }
        }
        bp.connect(g); g.connect(out);
        const rev = ctx.createGain(); rev.gain.value = 0.45; g.connect(rev); rev.connect(this.reverb);
      }
      return;
    }

    if (fxId === 'siren') {
      // Trap / Dub DJ Siren Sweep
      const dur = 0.95;
      const g = ctx.createGain();
      this._env(g.gain, t, [[0, 0], [0.03, 0.32], [dur * 0.78, 0.25], [dur, 0.0001, 'exp']]);
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2800; lp.Q.value = 4;
      this._env(o.frequency, t, [[0, 440], [0.35, 1320, 'exp'], [0.68, 520, 'exp'], [dur, 1180, 'exp']]);
      o.connect(lp); lp.connect(g); g.connect(out);
      const rev = ctx.createGain(); rev.gain.value = 0.5; g.connect(rev); rev.connect(this.reverb);
      o.start(t); o.stop(t + dur + 0.05);
      return;
    }

    if (fxId === 'scratch') {
      // Crisp 3-flick Hip-Hop Vinyl Turntable Scratch ("Wikki-Wikki-WAAH!")
      const flicks = [[0, 0.11, 220, 660], [0.125, 0.11, 580, 195], [0.25, 0.28, 240, 820]];
      for (const [off, dur, f0, f1] of flicks) {
        const g = ctx.createGain(), bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.Q.value = 6.5;
        this._env(bp.frequency, t + off, [[0, f0 * 2.2], [dur, f1 * 2.1, 'exp']]);
        this._env(g.gain, t + off, [[0, 0], [0.01, 0.46], [dur, 0.0001, 'exp']]);
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        this._env(o.frequency, t + off, [[0, f0], [dur, f1, 'exp']]);
        o.connect(bp); bp.connect(g); g.connect(out);
        o.start(t + off); o.stop(t + off + dur + 0.04);
      }
      return;
    }

    if (fxId === 'subDrop') {
      // Massive Chest-Rattling 808 Sub Impact Drop!
      const dur = 1.25;
      const g = ctx.createGain();
      this._env(g.gain, t, [[0, 0], [0.008, 0.95], [0.25, 0.72, 'exp'], [dur, 0.0001, 'exp']]);
      const o = ctx.createOscillator(); o.type = 'sine';
      this._env(o.frequency, t, [[0, 145], [0.16, 48, 'exp'], [dur, 29, 'exp']]);
      const sh = ctx.createWaveShaper(), c = new Float32Array(257);
      for (let i = 0; i < 257; i++) c[i] = Math.tanh((i / 128 - 1) * 3.0);
      sh.curve = c;
      o.connect(sh); sh.connect(g); g.connect(out);
      o.start(t); o.stop(t + dur + 0.05);
      return;
    }

    if (fxId === 'hypeShout') {
      // If user recorded/imported their own real voice samples, shout THEIR real voice first!
      if (this.sampler && this.sampler.hasCustomSamples()) {
        const res = this.playNextUserSample({ vel: 0.98, dest: out });
        return res ? res.label : '要要，切克闹！';
      }
      // Otherwise cycle crisp MPC-3000 "要要切克闹 / 吆 / Check / Yo / Ayy / 炸场" chops!
      const hypePool = [
        VOCAL_TIMBRES.mpcChops.clips[0],  // 要要，切克闹！
        VOCAL_TIMBRES.mpcChops.clips[1],  // 吆！
        VOCAL_TIMBRES.mpcChops.clips[2],  // Check!
        VOCAL_TIMBRES.mpcChops.clips[3],  // Yo!
        VOCAL_TIMBRES.hypeChops.clips[0], // Ayy!
        VOCAL_TIMBRES.hypeChops.clips[4], // 炸场！
        VOCAL_TIMBRES.hypeChops.clips[5], // Skrrt!
      ];
      const clip = hypePool[this._hypeCursor++ % hypePool.length];
      this.playSpokenClip(clip, { gain: 1.38, revSend: 0.34 }, { vel: 0.96, dest: out });
      return clip.text;
    }
  }

  // Schedule a single 16th-note beat step (used both by Free Jam Transport & Rhythm Game Backing)
  scheduleBeatStep(step, t, { beatId, key, scale, parts, bpm, dest = null }) {
    const B = BEATS[beatId] || BEATS.lofi;
    const bar = Math.floor(step / 16), s = step % 16;
    const sd = 60 / bpm / 4;
    const sw = s % 2 ? B.swing * sd : 0;
    const at = t + sw;
    const parent = SCALES[scale]?.parent || 'minor';
    const deg = PROGS[parent][bar % 4];
    const pat = arr => arr[bar % arr.length][s];
    const d = dest || this.beat;

    if (parts.kick) {
      const c = pat(B.kick);
      if (c !== '-') this.playDrum(B.kickAs || 'kick', at, c === 'X' ? 0.92 : 0.62, d);
    }
    if (parts.snare) {
      const c = pat(B.snare);
      if (c !== '-') this.playDrum(B.snareAs || 'snare', at, c === 'X' ? 0.88 : 0.56, d);
    }
    if (parts.hats) {
      const c = pat(B.hats);
      if (c === 'r') {
        // Rapid 32nd-note Trap / UK Drill / Phonk hi-hat roll!
        const hName = B.hatAs || 'hat';
        this.playDrum(hName, at, 0.48, d);
        this.playDrum(hName, at + sd * 0.5, 0.34, d);
      } else if (c !== '-') {
        this.playDrum(c === 'o' ? 'ohat' : (B.hatAs || 'hat'), at, c === 'X' ? 0.65 : 0.36, d);
      }
    }
    if (parts.bass) {
      const c = pat(B.bass);
      if (c === '^') {
        // UK Drill / Rage sliding 808 octave glide!
        this.playNote('subGlide', scaleDegree(parent, key, 1, deg), at, 0.88, d, 0.85);
      } else if (c !== '-') {
        const off = { '0': 0, '3': 2, '5': 4, '8': 7 }[c] || 0;
        this.playNote(B.bassInst || 'bass', scaleDegree(parent, key, 1, deg + off), at, 0.82, d, 0.85);
      }
    }
    if (parts.chords) {
      if (B.riff) {
        const rc = pat(B.riff);
        if (rc && rc !== '-') {
          const stepDeg = Number(rc);
          if (!Number.isNaN(stepDeg)) {
            this.playNote(B.riffInst || 'phonkBell', scaleDegree(parent, key, B.riffOct || 4, deg + stepDeg), at, 0.58, d, 0.72);
          }
        }
      }
      if (pat(B.chords) !== '-' && (!B.riff || B.chordInst !== B.riffInst)) {
        const notes = [0, 2, 4].map(n => scaleDegree(parent, key, 3, deg + n));
        if (B.seventh) notes.push(scaleDegree(parent, key, 3, deg + 6));
        notes.forEach((m, i) => this.playNote(B.chordInst || 'keys', m, at + i * 0.015, 0.34, d, B.chordLen || 0.9));
      }
    }
  }

  // ── Free Jam Studio Transport & Looper ──
  stepDur() {
    return 60 / this.transport.bpm / 4;
  }

  chordDegNow() {
    const tr = this.transport;
    const parent = SCALES[tr.scale]?.parent || 'minor';
    const bar = tr.playing ? Math.floor(Math.max(0, tr.lastStep) / 16) : 0;
    return PROGS[parent][bar % 4];
  }

  startTransport(onStep = null) {
    this.init();
    const tr = this.transport;
    if (tr.playing) return;
    tr.playing = true;
    tr.step = 0;
    tr.lastStep = -1;
    tr.stepTime = this.ctx.currentTime + 0.06;
    this.bpm = tr.bpm;

    const tick = () => {
      if (!tr.playing) return;
      const horizon = this.ctx.currentTime + 0.14;
      while (tr.stepTime < horizon) {
        this._scheduleTransportStep(tr.step, tr.stepTime);
        tr.lastStep = tr.step;
        tr.lastStepTime = tr.stepTime;
        if (onStep) onStep(tr.step, tr.stepTime);
        tr.step++;
        tr.stepTime += this.stepDur();
      }
    };
    tick();
    tr.timer = setInterval(tick, 25);
  }

  stopTransport() {
    const tr = this.transport;
    tr.playing = false;
    clearInterval(tr.timer);
    tr.timer = null;
    tr.rec = null;
  }

  _scheduleTransportStep(step, t) {
    const tr = this.transport;
    const sd = this.stepDur();
    this.scheduleBeatStep(step, t, {
      beatId: tr.beat,
      key: tr.key,
      scale: tr.scale,
      parts: tr.parts,
      bpm: tr.bpm,
      dest: this.beat,
    });

    // Replay loop layers
    for (const L of tr.layers) {
      if (L.muted) continue;
      const pos = ((step - L.offset) % L.len + L.len) % L.len;
      for (const ev of L.events) {
        const st = Math.floor(ev.step) % L.len;
        if (st === pos) {
          this.playEvent(ev, t + (ev.step - Math.floor(ev.step)) * sd, this.layers);
        }
      }
    }

    // Layer recording state machine (arm -> count-in -> record -> finish)
    const r = tr.rec;
    if (r) {
      if (r.phase === 'arm') {
        if (step >= r.startStep) {
          r.phase = 'rec';
        } else if (step % 4 === 0) {
          this.playDrum('tick', t, 0.65, this.sfx);
        }
      } else if (r.phase === 'rec' && step >= r.startStep + r.len) {
        this.finishLayer();
      }
    }
  }

  stepAt(time) {
    const tr = this.transport;
    if (!tr.playing || tr.lastStep < 0) return 0;
    return tr.lastStep + (time - tr.lastStepTime) / this.stepDur();
  }

  armLayer(onStateChange) {
    this.init();
    const tr = this.transport;
    if (!tr.playing) this.startTransport();
    if (tr.rec) {
      if (tr.rec.phase === 'rec') this.finishLayer();
      else tr.rec = null;
      if (onStateChange) onStateChange();
      return;
    }
    const len = tr.loopBars * 16;
    const nextBar = Math.ceil((tr.step + 2) / 16) * 16;
    tr.rec = { phase: 'arm', startStep: nextBar, len, events: [], onStateChange };
    if (onStateChange) onStateChange();
  }

  captureEvent(ev, quantize = true) {
    const tr = this.transport;
    if (!tr.rec || tr.rec.phase !== 'rec' || !this.ctx) return null;
    let rel = this.stepAt(this.ctx.currentTime) - tr.rec.startStep;
    if (rel < -0.5 || rel >= tr.rec.len) return null;
    if (quantize) rel = Math.round(rel * 2) / 2;
    const copy = Object.assign({ step: ((rel % tr.rec.len) + tr.rec.len) % tr.rec.len }, ev);
    tr.rec.events.push(copy);
    return copy;
  }

  finishLayer() {
    const tr = this.transport;
    const r = tr.rec;
    if (!r) return;
    tr.rec = null;
    if (r.events.length > 0 && tr.layers.length < 8) {
      tr.layers.push({
        id: tr.nextLayerId++,
        len: r.len,
        offset: r.startStep,
        events: r.events,
        muted: false,
        inst: r.events[0]?.inst || 'guitar',
      });
    }
    if (r.onStateChange) r.onStateChange();
  }

  removeLayer(id) {
    this.transport.layers = this.transport.layers.filter(l => l.id !== id);
  }

  undoLayer() {
    this.transport.layers.pop();
  }
}

// Encode float32 stereo/mono PCM to downloadable WAV Blob
export function encodeWavBlob(audioBuffer) {
  const numCh = audioBuffer.numberOfChannels;
  const sr = audioBuffer.sampleRate;
  const len = audioBuffer.length;
  const dataBytes = len * numCh * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, numCh, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * numCh * 2, true);
  v.setUint16(32, numCh * 2, true);
  v.setUint16(34, 16, true);
  writeStr(36, 'data');
  v.setUint32(40, dataBytes, true);
  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = clamp(audioBuffer.getChannelData(c)[i], -1, 1);
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}
