// ═══════════════════════════════════════════════════════════════════════════════
// FaceBeat Symphony — Main Application Controller
// ═══════════════════════════════════════════════════════════════════════════════

import {
  AudioEngine, INSTRUMENTS, INSTRUMENT_ORDER, VOCAL_TIMBRES, VOCAL_TIMBRE_ORDER,
  SAMPLE_FX_PRESETS, SAMPLE_FX_ORDER,
  NOTE_NAMES, SCALES, SCALE_ORDER, BEATS, BEAT_ORDER, PARTS, clamp,
} from './audio-engine.js';
import { VocalSampler } from './vocal-sampler.js';
import { VisionTracker, STAGE_W, STAGE_H } from './vision-tracker.js';
import { SONGS } from './songs.js';
import { GameEngine } from './game-engine.js';
import { StageRenderer } from './renderer.js?v=crown3';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const audio = new AudioEngine();
const sampler = new VocalSampler(audio);
const vision = new VisionTracker();
const engine = new GameEngine(audio, vision);
const canvas = $('#stage');
const renderer = new StageRenderer(canvas, engine);

// ── Toast & Modal Helpers ──
let toastTimer = null;
function toast(msg, ms = 2400) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
engine.onToast = msg => toast(msg, 2400);

function openModal(id) {
  $$('.modal.open').forEach(m => m.classList.remove('open'));
  const el = $('#' + id);
  if (el) el.classList.add('open');
}
function closeModal(id) {
  if (id === 'samplerModal' && sampler.recordingPad >= 0) sampler.stopRecording();
  const el = $('#' + id);
  if (el) el.classList.remove('open');
}
function closeAllModals() {
  if (sampler.recordingPad >= 0) sampler.stopRecording();
  $$('.modal.open').forEach(m => m.classList.remove('open'));
}
const hasOpenModal = () => !!$('.modal.open');

$$('[data-close]').forEach(btn => {
  btn.addEventListener('click', () => closeModal(btn.dataset.close));
});

// ── Mode Switching ──
function setModeUI(mode) {
  $('#tabGame').classList.toggle('active', mode === 'game');
  $('#tabStudio').classList.toggle('active', mode === 'studio');
  $('#studioDock').classList.toggle('hide', mode !== 'studio');
  if ($('#rapFxBar')) $('#rapFxBar').classList.toggle('hide', mode !== 'studio');
  $('#songsBtn').classList.toggle('hide', mode !== 'game');
  $('#restartBtn').classList.toggle('hide', mode !== 'game' || !engine.game.session);
}

function launchSong(songId) {
  closeAllModals();
  const s = SONGS.find(x => x.id === songId);
  if (s && s.defaultVocal && VOCAL_TIMBRES[s.defaultVocal]) {
    audio.vocalTimbre = s.defaultVocal;
    if ($('#vocalSelect')) $('#vocalSelect').value = s.defaultVocal;
  }
  engine.startSong(songId, summary => showResults(summary));
  setModeUI('game');
  if (s) toast(`🎵 开始演奏：${s.title} (${s.bpm} BPM)`);
}

function switchToStudio() {
  closeAllModals();
  engine.enterStudio();
  setModeUI('studio');
  refreshStudioUI();
  toast('🎹 已进入自由工坊：凌空拉弦 + 五官实时联动！');
}

// ── Build Album Cover Song Cards ──
function buildSongCards() {
  const grid = $('#songGrid');
  grid.innerHTML = '';
  for (const s of SONGS) {
    const btn = document.createElement('button');
    btn.className = 'song-card';
    btn.style.setProperty('--sc', s.accent);
    const lName = INSTRUMENTS[s.leftInst]?.name || s.leftInst;
    const rName = INSTRUMENTS[s.rightInst]?.name || s.rightInst;
    btn.innerHTML = `
      <div class="sc-cover-wrap">
        <img class="sc-cover" src="${s.cover}" alt="${s.title}">
        <div class="sc-cover-scrim"></div>
        <span class="sc-bpm-pill">${s.bpm} BPM · ${BEATS[s.beat].name}</span>
        <span class="sc-diff-pill">${s.diffLabel}</span>
        <span class="sc-play-badge">▶ 开始演奏</span>
      </div>
      <div class="sc-body">
        <div class="sc-title-row">
          <span class="sc-title">${s.title}</span>
          <span class="sc-sub">${s.subtitle}</span>
        </div>
        <div class="sc-meta">左弦 ${lName} · 右弦 ${rName}</div>
        <div class="sc-desc">${s.desc}</div>
      </div>
    `;
    btn.addEventListener('click', () => launchSong(s.id));
    grid.appendChild(btn);
  }
}

// ── Results Summary Modal ──
function showResults(sum) {
  $('#resRank').textContent = sum.rank;
  const rankColors = { S: '#ffc84d', A: '#4ce4f7', B: '#63f5b2', C: '#c084fc' };
  const rc = rankColors[sum.rank] || '#ffc84d';
  $('#resRank').style.color = rc;
  $('#resRank').style.borderColor = rc;

  $('#resSong').textContent = `${sum.song.title} · ${sum.song.subtitle}`;
  $('#resBadge').textContent = `🏅 ${sum.badge}`;
  $('#resDetail').textContent = `最大连击 ${sum.maxCombo} · 命中 ${sum.hits}/${sum.total} 个音符`;

  $('#resScore').textContent = sum.score.toLocaleString();
  $('#resAcc').textContent = `${sum.accuracy}%`;
  $('#resHandAcc').textContent = `${sum.handAcc}%`;
  $('#resFaceAcc').textContent = `${sum.faceAcc}%`;
  if ($('#resHandBar')) $('#resHandBar').style.width = `${sum.handAcc}%`;
  if ($('#resFaceBar')) $('#resFaceBar').style.width = `${sum.faceAcc}%`;

  const f = sum.featureHits;
  $('#resBreakdown').innerHTML = `
    判定统计：<b style="color:#ffc84d">PERFECT ${sum.counts.perfect}</b> · <b style="color:#4ce4f7">GREAT ${sum.counts.great}</b> · <b style="color:#63f5b2">GOOD ${sum.counts.good}</b> · MISS ${sum.counts.miss}<br>
    动作高光：🤚左弦 ${f.handL} · ✋右弦 ${f.handR} · 👄张嘴 ${f.mouth} · ✨挑眉 ${f.brow} · 👁眨眼 ${f.blink} · 🎧歪头 ${f.tilt}
  `;
  openModal('resultModal');
}

// ── Build Free Jam Studio Controls ──
function buildStudioControls() {
  // 20 Mouth Vocal / Rap Timbres (5 Real Spoken Rap Packs + 7 Synth Rap + 8 Melodic Choir)
  const vocalSel = $('#vocalSelect');
  const spokenTimbres = VOCAL_TIMBRE_ORDER.filter(id => VOCAL_TIMBRES[id].group === 'spoken');
  const rapTimbres = VOCAL_TIMBRE_ORDER.filter(id => VOCAL_TIMBRES[id].group === 'rap');
  const choirTimbres = VOCAL_TIMBRE_ORDER.filter(id => VOCAL_TIMBRES[id].group === 'choir');
  const mkOpt = id => {
    const v = VOCAL_TIMBRES[id];
    return `<option value="${id}">${v.icon} ${v.name}</option>`;
  };
  vocalSel.innerHTML =
    `<optgroup label="🎙️ 真人采样 & 经典切克闹 (${spokenTimbres.length}套)">${spokenTimbres.map(mkOpt).join('')}</optgroup>` +
    `<optgroup label="🎤 说唱合成器玩法 (${rapTimbres.length}款)">${rapTimbres.map(mkOpt).join('')}</optgroup>` +
    `<optgroup label="✨ 旋律合唱人声 (${choirTimbres.length}款)">${choirTimbres.map(mkOpt).join('')}</optgroup>`;
  vocalSel.value = audio.vocalTimbre;
  const previewCurVocal = () => {
    const tid = vocalSel.value;
    const T = VOCAL_TIMBRES[tid];
    const key = engine.appMode === 'game' && engine.game.session ? engine.game.session.song.key : audio.transport.key;
    const scale = engine.appMode === 'game' && engine.game.session ? engine.game.session.song.scale : audio.transport.scale;
    const spokenLyric = audio.previewVocalTimbre(tid, key, scale);
    refreshSamplerUI();
    if (spokenLyric && T) toast(`🎙️ ${T.icon} ${spokenLyric}`, 2800);
    else if (T) toast(`👄 张嘴音色：${T.icon} ${T.name}`);
  };
  vocalSel.addEventListener('change', () => { vocalSel.blur(); previewCurVocal(); });
  $('#vocalPreviewBtn').addEventListener('click', () => { $('#vocalPreviewBtn').blur(); previewCurVocal(); });

  // 26 Instruments (including Phonk Cowbell & G-Funk Lead!)
  const instSel = $('#instSelect');
  instSel.innerHTML = INSTRUMENT_ORDER.map(id => {
    const it = INSTRUMENTS[id];
    return `<option value="${id}">${it.name} (${it.en})</option>`;
  }).join('');
  instSel.value = engine.studio.selectedInst;
  instSel.addEventListener('change', () => {
    instSel.blur();
    engine.studio.selectedInst = instSel.value;
    toast(`已选择乐器：${INSTRUMENTS[instSel.value].name}`);
  });

  // 12 Keys & 7 Scales
  const keySel = $('#keySelect');
  keySel.innerHTML = NOTE_NAMES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
  keySel.value = String(audio.transport.key);
  keySel.addEventListener('change', () => { keySel.blur(); audio.transport.key = Number(keySel.value); });

  const scaleSel = $('#scaleSelect');
  scaleSel.innerHTML = SCALE_ORDER.map(id => `<option value="${id}">${SCALES[id].name}</option>`).join('');
  scaleSel.value = audio.transport.scale;
  scaleSel.addEventListener('change', () => { scaleSel.blur(); audio.transport.scale = scaleSel.value; });

  // String buttons
  $('#addStrBtn').addEventListener('click', () => {
    const y = 175 + Math.random() * 320;
    const x1 = 150 + Math.random() * 260;
    const x2 = x1 + 320 + Math.random() * 340;
    const s = engine.addStudioString({ x: x1, y }, { x: Math.min(STAGE_W - 140, x2), y: y + (Math.random() - 0.5) * 60 });
    if (!s) toast('最多同时存在 8 条琴弦，可先清空或缩放删除一条。');
  });
  $('#resetStrBtn').addEventListener('click', () => { engine.resetStudioStrings(); toast('已恢复 3 条预设琴弦'); });
  $('#clearStrBtn').addEventListener('click', () => { engine.clearStudioStrings(); toast('已清空琴弦，拖动画布或双手捏合拉开即可创建新弦'); });

  // 12 Beat Styles: Grouped Select (8 Hip-Hop/Rap + 4 Electronic/World) + Prev/Next + 3 Quick Rap Chips
  const beatSel = $('#beatSelect');
  const rapBeats = BEAT_ORDER.filter(id => BEATS[id].group === 'rap');
  const grooveBeats = BEAT_ORDER.filter(id => BEATS[id].group !== 'rap');
  const mkBeatOpt = id => {
    const b = BEATS[id];
    return `<option value="${id}">${b.icon} ${b.name} · ${b.bpm} BPM</option>`;
  };
  beatSel.innerHTML =
    `<optgroup label="🔥 说唱 / Hip-Hop (${rapBeats.length}款)">${rapBeats.map(mkBeatOpt).join('')}</optgroup>` +
    `<optgroup label="✨ 电子 / 世界律动 (${grooveBeats.length}款)">${grooveBeats.map(mkBeatOpt).join('')}</optgroup>`;

  const selectBeat = id => {
    if (!BEATS[id]) return;
    audio.transport.beat = id;
    audio.transport.bpm = BEATS[id].bpm;
    audio.bpm = BEATS[id].bpm;
    // Enable chords/riff automatically on signature riff beats (Phonk Cowbell / West Coast G-Funk)
    if (BEATS[id].riff) audio.transport.parts.chords = true;
    refreshStudioUI();
    toast(`${BEATS[id].icon} 伴奏风格：${BEATS[id].name} (${BEATS[id].bpm} BPM)`);
  };
  beatSel.addEventListener('change', () => { beatSel.blur(); selectBeat(beatSel.value); });
  $('#beatPrevBtn').addEventListener('click', () => {
    const idx = BEAT_ORDER.indexOf(audio.transport.beat);
    selectBeat(BEAT_ORDER[(idx - 1 + BEAT_ORDER.length) % BEAT_ORDER.length]);
  });
  $('#beatNextBtn').addEventListener('click', () => {
    const idx = BEAT_ORDER.indexOf(audio.transport.beat);
    selectBeat(BEAT_ORDER[(idx + 1) % BEAT_ORDER.length]);
  });

  const quickRap = [
    { id: 'drill', label: 'Drill' },
    { id: 'phonk', label: 'Phonk' },
    { id: 'westcoast', label: 'G-Funk' },
  ];
  const quickWrap = $('#beatQuickChips');
  quickWrap.innerHTML = '';
  for (const q of quickRap) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.beat = q.id;
    b.textContent = q.label;
    b.addEventListener('click', () => selectBeat(q.id));
    quickWrap.appendChild(b);
  }

  // 5 Beat Parts Chips
  const partChips = $('#partChips');
  partChips.innerHTML = '';
  PARTS.forEach((p, idx) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.part = p;
    b.dataset.idx = idx;
    b.style.setProperty('--c', '#4ce4f7');
    b.addEventListener('click', () => {
      audio.transport.parts[p] = !audio.transport.parts[p];
      refreshStudioUI();
    });
    partChips.appendChild(b);
  });

  // 5 Facial FX Matrix Toggles
  const faceDefs = [
    { key: 'mouthVocal',   label: '👄 张嘴合唱', color: '#63f5b2' },
    { key: 'browBell',     label: '✨ 挑眉风铃', color: '#ffc84d' },
    { key: 'blinkDrum',    label: '👁 眨眼鼓点', color: '#c084fc' },
    { key: 'tiltFilter',   label: '🎧 歪头滤波', color: '#ff964f' },
    { key: 'smileShimmer', label: '😊 微笑琶音', color: '#8ff0c0' },
  ];
  const ffx = $('#faceFxChips');
  ffx.innerHTML = '';
  for (const fd of faceDefs) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.ffx = fd.key;
    b.style.setProperty('--c', fd.color);
    b.textContent = fd.label;
    b.addEventListener('click', () => {
      engine.studio.faceFx[fd.key] = !engine.studio.faceFx[fd.key];
      if (!engine.studio.faceFx.tiltFilter) audio.setFx(0, 0, 0);
      refreshStudioUI();
    });
    ffx.appendChild(b);
  }

  // Transport controls
  $('#playBeatBtn').addEventListener('click', () => {
    if (audio.transport.playing) audio.stopTransport();
    else audio.startTransport();
    refreshStudioUI();
  });
  $('#bpmDown').addEventListener('click', () => {
    audio.transport.bpm = clamp(audio.transport.bpm - 4, 60, 165);
    audio.bpm = audio.transport.bpm;
    refreshStudioUI();
  });
  $('#bpmUp').addEventListener('click', () => {
    audio.transport.bpm = clamp(audio.transport.bpm + 4, 60, 165);
    audio.bpm = audio.transport.bpm;
    refreshStudioUI();
  });
  $('#followBtn').addEventListener('click', () => {
    audio.transport.follow = !audio.transport.follow;
    refreshStudioUI();
  });
  $('#layerRecBtn').addEventListener('click', () => {
    audio.armLayer(() => refreshStudioUI());
    refreshStudioUI();
  });
  $('#undoLayerBtn').addEventListener('click', () => {
    audio.undoLayer();
    refreshStudioUI();
  });

  refreshStudioUI();
}

function refreshStudioUI() {
  const tr = audio.transport;
  const B = BEATS[tr.beat];
  $('#playBeatBtn').classList.toggle('on', tr.playing);
  $('#playBeatBtn').textContent = tr.playing ? '■ 停止' : '▶ 伴奏';
  $('#bpmVal').textContent = String(tr.bpm);
  $('#followBtn').classList.toggle('on', tr.follow);

  if ($('#beatSelect')) $('#beatSelect').value = tr.beat;
  $$('#beatQuickChips .chip').forEach(b => b.classList.toggle('on', b.dataset.beat === tr.beat));
  $$('#partChips .chip').forEach(b => {
    const p = b.dataset.part;
    b.textContent = B.labels[Number(b.dataset.idx)];
    b.classList.toggle('on', !!tr.parts[p]);
  });
  $$('#faceFxChips .chip').forEach(b => {
    b.classList.toggle('on', !!engine.studio.faceFx[b.dataset.ffx]);
  });

  const recBtn = $('#layerRecBtn');
  recBtn.classList.toggle('arming', !!(tr.rec && tr.rec.phase === 'arm'));
  recBtn.classList.toggle('recording', !!(tr.rec && tr.rec.phase === 'rec'));
  $('#layerRecLabel').textContent = !tr.rec ? '录循环' : tr.rec.phase === 'arm' ? '倒计时…' : '停止录制';
  $('#layerCount').textContent = `${tr.layers.length}轨`;
  if ($('#handCreateBtn')) {
    $('#handCreateBtn').classList.toggle('on', !!engine.studio.handCreate);
    $('#handCreateBtn').textContent = engine.studio.handCreate ? '👐 手势建弦:开' : '👐 手势建弦:关';
  }
  if ($('#sHandCreate')) $('#sHandCreate').checked = !!engine.studio.handCreate;
}

// ── Camera Toggle UI Sync ──
function refreshCamToggleUI() {
  const btn = $('#camToggleBtn');
  if (!btn) return;
  const isCam = vision.mode === 'camera';
  btn.classList.toggle('live', isCam);
  btn.textContent = isCam ? '📷 摄像头中' : '📷 开摄像头';
}

async function activateCameraFlow(onStatus = msg => toast(msg, 2600)) {
  const btn = $('#camToggleBtn');
  if (btn) btn.disabled = true;
  try {
    audio.init();
    await vision.startCamera($('#cam'), onStatus);
    refreshCamToggleUI();
    toast('📷 摄像头 + 手势五官识别已启动！', 3200);
    return true;
  } catch (err) {
    refreshCamToggleUI();
    toast('⚠️ ' + (err?.message || String(err)), 5000);
    throw err;
  } finally {
    if (btn) btn.disabled = false;
  }
}

$('#camToggleBtn').addEventListener('click', async () => {
  $('#camToggleBtn').blur();
  if (vision.mode === 'camera') {
    vision.startSimulation();
    refreshCamToggleUI();
    toast('已切换为键鼠模拟模式（可随时再点「📷 开摄像头」恢复）');
  } else {
    try {
      await activateCameraFlow(msg => toast(msg, 2400));
    } catch (_) {}
  }
});

// ── Top Bar & Start Modal Wiring ──
$('#startCamBtn').addEventListener('click', async () => {
  const status = $('#startStatus');
  $('#startCamBtn').disabled = true;
  $('#startSimBtn').disabled = true;
  try {
    await activateCameraFlow(msg => { status.textContent = msg; });
    closeAllModals();
    openModal('songsModal');
    setModeUI('game');
  } catch (err) {
    status.textContent = '摄像头启动失败：' + (err?.message || String(err));
    $('#startCamBtn').disabled = false;
    $('#startSimBtn').disabled = false;
  }
});

$('#startSimBtn').addEventListener('click', () => {
  audio.init();
  vision.startSimulation();
  refreshCamToggleUI();
  closeAllModals();
  openModal('songsModal');
  setModeUI('game');
  toast('⌨️ 已开启无摄像头模拟模式（可随时点击顶部「📷 开摄像头」切换）', 3800);
});

$('#tabGame').addEventListener('click', () => {
  if (vision.mode === 'idle') { openModal('startModal'); return; }
  audio.stopTransport();
  engine.stopStudioVoices();
  setModeUI('game');
  if (!engine.game.active) openModal('songsModal');
});

$('#tabStudio').addEventListener('click', () => {
  if (vision.mode === 'idle') {
    audio.init();
    vision.startSimulation();
  }
  switchToStudio();
});

$('#songsBtn').addEventListener('click', () => openModal('songsModal'));
$('#restartBtn').addEventListener('click', () => {
  if (engine.game.songId) launchSong(engine.game.songId);
});
$('#goStudioFromSongs').addEventListener('click', switchToStudio);

$('#resReplayBtn').addEventListener('click', () => launchSong(engine.game.songId));
$('#resNextBtn').addEventListener('click', () => {
  const idx = SONGS.findIndex(s => s.id === engine.game.songId);
  const next = SONGS[(idx + 1) % SONGS.length];
  launchSong(next.id);
});
$('#resStudioBtn').addEventListener('click', switchToStudio);

const doCalibrate = () => {
  vision.beginCalibration();
  toast('🎯 保持自然放松表情 1 秒，正在重新校准五官基线…');
};
$('#calibBtn').addEventListener('click', doCalibrate);
$('#calibInSetBtn').addEventListener('click', doCalibrate);

$('#helpBtn').addEventListener('click', () => openModal('helpModal'));
$('#settingsBtn').addEventListener('click', () => openModal('settingsModal'));

// Recording button
$('#recBtn').addEventListener('click', () => {
  const started = engine.toggleRecording(canvas, url => {
    $('#recBtn').classList.remove('recording');
    $('#recLabel').textContent = '录制';
    $('#takeVideo').src = url;
    openModal('saveModal');
  });
  $('#recBtn').classList.toggle('recording', started);
  $('#recLabel').textContent = started ? '停止录制' : '录制';
  if (started) toast('🔴 开始录制演出视频与合成音频…');
});

$('#downloadVidBtn').addEventListener('click', () => {
  if (!engine.rec.url) return;
  const a = document.createElement('a');
  a.href = engine.rec.url;
  a.download = `facebeat-symphony-${Date.now()}.webm`;
  a.click();
});

// ── Settings Bindings ──
const bindRange = (id, cb) => {
  const el = $('#' + id);
  el.addEventListener('input', () => cb(parseFloat(el.value)));
};
bindRange('sMouth', v => { vision.settings.mouthSens = v; });
bindRange('sBrow',  v => { vision.settings.browSens = v; });
bindRange('sBlink', v => { vision.settings.blinkSens = v; });
bindRange('sTilt',  v => { vision.settings.tiltSens = v; });
bindRange('sPinch', v => { vision.settings.pinchSens = v; });
bindRange('sVol',   v => { audio.setVolume(v); });
bindRange('sDim',   v => { engine.settings.dim = v; });

$('#sFaceMesh').addEventListener('change', e => {
  engine.settings.showFaceMesh = e.target.checked;
  engine.faceArFx.mesh = e.target.checked;
  refreshBeautyUI();
});
$('#sSkel').addEventListener('change', e => { engine.settings.showSkeleton = e.target.checked; });
$('#sFaceHandGuard').addEventListener('change', e => {
  vision.settings.faceHandGuard = e.target.checked;
  toast(e.target.checked ? '🛡️ 已开启脸部/镜框区域手部防误触过滤' : '已关闭脸部区域手部过滤');
});
$('#sHandCreate').addEventListener('change', e => {
  engine.studio.handCreate = e.target.checked;
  if (!engine.studio.handCreate && engine.studio.preview && engine.studio.preview.source === 'hands') {
    engine.studio.preview = null;
  }
  refreshStudioUI();
  toast(engine.studio.handCreate
    ? '👐 已开启双手手势建弦：左右手同时稳稳捏合保持并拉开松手即可造弦'
    : '🔒 已关闭手势建弦（防误触锁定，专心拨弦演奏）');
});

// ── Live Beauty Filter, MV LUTs, Hip-Hop AR Face FX Drawer & DJ Soundboard ──
const BEAUTY_PRESETS = {
  off:     { label: '原图',     smooth: 0,    brighten: 0,    rosy: 0,    eyeGlow: 0,    lut: 'none' },
  natural: { label: '自然清透', smooth: 0.48, brighten: 0.30, rosy: 0.26, eyeGlow: 0.45, lut: 'mvClean' },
  studio:  { label: '质感磨皮', smooth: 0.78, brighten: 0.44, rosy: 0.34, eyeGlow: 0.65, lut: 'mvClean' },
  mvCold:  { label: 'MV冷白',   smooth: 0.68, brighten: 0.62, rosy: 0.20, eyeGlow: 0.72, lut: 'cyberNeon' },
};
const LUT_DEFS = [
  { id: 'none',       label: '原色' },
  { id: 'mvClean',    label: '质感MV' },
  { id: 'warmSunset', label: '西海岸日落' },
  { id: 'cyberNeon',  label: '赛博暗夜' },
  { id: 'vhs90s',     label: '90s复古' },
];
const AR_FX_DEFS = [
  { key: 'mask',        label: '🥷 3D潮流面罩', color: '#ede7dc' },
  { key: 'arcade',      label: '🕹️ 街机舞台', color: '#ff1493' },
  { key: 'shades',      label: '🕶️ 3D荆棘铬镜', color: '#e2ecf8' },
  { key: 'speedShades', label: '🥽 3D疾速银镜', color: '#b8c8dc' },
  { key: 'visor',       label: '💎 3D铬银牙套', color: '#4ce4f7' },
  { key: 'goldGrillz',  label: '🦷 3D黄金牙套', color: '#ffd24d' },
  { key: 'crown',       label: '👑 3D嘻哈皇冠', color: '#ffad3b' },
  { key: 'chain',       label: '⛓️ 3D黄金大链', color: '#ffc84d' },
  { key: 'flame',       label: '🔥 喷火说唱', color: '#ff6b2b' },
  { key: 'lasers',      label: '🔥 3D透视电眼', color: '#ff3b1f' },
  { key: 'mesh',        label: '🌐 科技网格', color: '#63f5b2' },
];
const FLAME_STYLES = [
  { id: 'dragon', label: '🐉 龙息喷火', color: '#ff6b2b' },
  { id: 'anime',  label: '⚡ 动漫烈焰', color: '#ff1493' },
  { id: 'plasma', label: '☄️ 能量龙卷', color: '#38bdf8' },
];
const FLAME_PRESETS = {
  fire:       { label: '烈焰红', flameColor: '#ff4d00', particleColor: '#ffd447' },
  iceBlue:    { label: '幽蓝炎', flameColor: '#00b4ff', particleColor: '#b8f4ff' },
  arcadePink: { label: '街机玫', flameColor: '#ff0f9b', particleColor: '#ffe924' },
  toxicGreen: { label: '毒液绿', flameColor: '#12e674', particleColor: '#e0ff5c' },
  solarGold:  { label: '白金焰', flameColor: '#ffaa00', particleColor: '#ffffff' },
  crimson:    { label: '猩红狱', flameColor: '#d6001c', particleColor: '#ff6e26' },
};

function refreshBeautyUI() {
  const B = engine.beauty;
  const MC = engine.maskConfig;
  const CC = engine.crownConfig;
  const FC = engine.flameConfig;
  $('#bSmooth').value = B.smooth;
  $('#bBright').value = B.brighten;
  $('#bRosy').value = B.rosy;
  $('#bEye').value = B.eyeGlow;
  $$('#beautyPresetChips .chip').forEach(b => b.classList.toggle('on', b.dataset.preset === B.preset));
  $$('#lutChips .chip').forEach(b => b.classList.toggle('on', b.dataset.lut === B.lut));
  $$('#arFxChips .chip').forEach(b => b.classList.toggle('on', !!engine.faceArFx[b.dataset.arfx]));
  if ($('#mScale')) {
    $('#mScale').value = MC.scale;
    $('#mScaleVal').textContent = `${Math.round(MC.scale * 100)}%`;
  }
  if ($('#mWidth')) {
    $('#mWidth').value = MC.width;
    $('#mWidthVal').textContent = `${Math.round(MC.width * 100)}%`;
  }
  if ($('#mOffY')) {
    $('#mOffY').value = MC.offsetY;
    const pct = Math.round(MC.offsetY * 100);
    $('#mOffYVal').textContent = pct > 0 ? `+${pct}%` : `${pct}%`;
  }
  if ($('#cScale')) {
    $('#cScale').value = CC.scale;
    $('#cScaleVal').textContent = `${Math.round(CC.scale * 100)}%`;
  }
  if ($('#cOffY')) {
    $('#cOffY').value = CC.offsetY;
    const pct = Math.round(CC.offsetY * 100);
    $('#cOffYVal').textContent = pct > 0 ? `+${pct}%` : `${pct}%`;
  }
  if ($('#cOffX')) {
    $('#cOffX').value = CC.offsetX;
    const pct = Math.round(CC.offsetX * 100);
    $('#cOffXVal').textContent = pct > 0 ? `+${pct}%` : `${pct}%`;
  }
  if ($('#fSize')) {
    $('#fSize').value = FC.size;
    $('#fSizeVal').textContent = `${Math.round(FC.size * 100)}%`;
  }
  if ($('#fDensity')) {
    $('#fDensity').value = FC.particleDensity;
    $('#fDensityVal').textContent = `${Math.round(FC.particleDensity * 100)}%`;
  }
  if ($('#fFlameColor')) $('#fFlameColor').value = FC.flameColor;
  if ($('#fParticleColor')) $('#fParticleColor').value = FC.particleColor;
  $$('#flameStyleChips .chip').forEach(b => b.classList.toggle('on', b.dataset.fstyle === FC.style));
  $$('#flamePresetChips .chip').forEach(b => b.classList.toggle('on', b.dataset.fpreset === FC.preset));
  if ($('#sFaceMesh')) $('#sFaceMesh').checked = !!engine.faceArFx.mesh;
  if ($('#rapPackBtn')) $('#rapPackBtn').classList.toggle('on', !!engine.studio.faceFx.rapPack);
}

function buildBeautyAndRapControls() {
  // Toggle live floating drawer
  const toggleBeauty = force => {
    const dr = $('#beautyDrawer');
    const open = typeof force === 'boolean' ? force : !dr.classList.contains('open');
    dr.classList.toggle('open', open);
    $('#beautyBtn').classList.toggle('open', open);
  };
  $('#beautyBtn').addEventListener('click', () => { $('#beautyBtn').blur(); toggleBeauty(); });
  $('#closeBeautyBtn').addEventListener('click', () => toggleBeauty(false));

  // 4 Beauty Presets
  const bpWrap = $('#beautyPresetChips');
  bpWrap.innerHTML = '';
  for (const [id, cfg] of Object.entries(BEAUTY_PRESETS)) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.preset = id;
    b.style.setProperty('--c', '#ffa8c5');
    b.textContent = cfg.label;
    b.addEventListener('click', () => {
      Object.assign(engine.beauty, { preset: id, smooth: cfg.smooth, brighten: cfg.brighten, rosy: cfg.rosy, eyeGlow: cfg.eyeGlow, lut: cfg.lut });
      refreshBeautyUI();
      toast(`✨ 美颜方案：${cfg.label}`);
    });
    bpWrap.appendChild(b);
  }

  // 4 Beauty Sliders
  const bindBeautySlider = (id, key) => {
    $('#' + id).addEventListener('input', e => {
      engine.beauty[key] = parseFloat(e.target.value);
      engine.beauty.preset = 'custom';
      $$('#beautyPresetChips .chip').forEach(b => b.classList.remove('on'));
    });
  };
  bindBeautySlider('bSmooth', 'smooth');
  bindBeautySlider('bBright', 'brighten');
  bindBeautySlider('bRosy', 'rosy');
  bindBeautySlider('bEye', 'eyeGlow');

  // 5 MV Color LUTs
  const lutWrap = $('#lutChips');
  lutWrap.innerHTML = '';
  for (const l of LUT_DEFS) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.lut = l.id;
    b.style.setProperty('--c', '#4ce4f7');
    b.textContent = l.label;
    b.addEventListener('click', () => {
      engine.beauty.lut = l.id;
      refreshBeautyUI();
    });
    lutWrap.appendChild(b);
  }

  // 10 Stackable Hip-Hop AR Face Effects (full-stage suites & eyewear mutually exclusive so nothing overlaps awkwardly)
  const arWrap = $('#arFxChips');
  arWrap.innerHTML = '';
  for (const def of AR_FX_DEFS) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.arfx = def.key;
    b.style.setProperty('--c', def.color);
    b.textContent = def.label;
    b.addEventListener('click', () => {
      const next = !engine.faceArFx[def.key];
      engine.faceArFx[def.key] = next;
      // Keep full masks/suites, eyewear & grillz cleanly mutually exclusive
      if (next && def.key === 'arcade') {
        Object.assign(engine.faceArFx, { mask: false, shades: false, speedShades: false, crown: false, flame: false, chain: false });
      } else if (next && def.key === 'mask') {
        Object.assign(engine.faceArFx, { arcade: false, shades: false, speedShades: false, crown: false, chain: false, visor: false, goldGrillz: false });
      } else if (next && def.key === 'shades') {
        Object.assign(engine.faceArFx, { speedShades: false, arcade: false, mask: false });
      } else if (next && def.key === 'speedShades') {
        Object.assign(engine.faceArFx, { shades: false, arcade: false, mask: false });
      } else if (next && def.key === 'visor') {
        Object.assign(engine.faceArFx, { goldGrillz: false, mask: false });
      } else if (next && def.key === 'goldGrillz') {
        Object.assign(engine.faceArFx, { visor: false, mask: false });
      } else if (next && def.key === 'crown') {
        Object.assign(engine.faceArFx, { mask: false, arcade: false });
      }
      refreshBeautyUI();
    });
    arWrap.appendChild(b);
  }

  $('#arcadeSetBtn').addEventListener('click', () => {
    Object.assign(engine.faceArFx, {
      arcade: true, mask: false, shades: false, speedShades: false, chain: false,
      crown: false, flame: false, lasers: false, visor: false, goldGrillz: false, mesh: false,
    });
    refreshBeautyUI();
    engine.triggerRapFx('scratch');
    toast('🕹️ 已装备【街机说唱舞台】：玫红半透护目镜 + 柠黄闪电皇冠 + 嘴角锯齿声波！');
  });

  $('#maskSetBtn').addEventListener('click', () => {
    Object.assign(engine.faceArFx, {
      arcade: false, mask: true, shades: false, speedShades: false, chain: false,
      crown: false, flame: false, lasers: false, visor: false, goldGrillz: false, mesh: false,
    });
    refreshBeautyUI();
    engine.triggerRapFx('hypeShout');
    toast('🥷 已装备【潮流渔夫帽面罩】：米白针织头套 + 街头渔夫帽 + 窄框白墨镜 + 银古巴链！');
  });

  $('#rapFullSetBtn').addEventListener('click', () => {
    Object.assign(engine.faceArFx, {
      arcade: false, mask: false, shades: true, speedShades: false, chain: true, crown: true,
      flame: true, lasers: false, visor: true, goldGrillz: false, mesh: false,
    });
    refreshBeautyUI();
    engine.triggerRapFx('airhorn');
    toast('🔥 已装备 3D Y2K 满配：3D荆棘铬镜 + 3D金链 + 3D皇冠 + 3D透视火焰 + 3D铬银牙套！');
  });
  $('#clearArFxBtn').addEventListener('click', () => {
    for (const k in engine.faceArFx) engine.faceArFx[k] = false;
    refreshBeautyUI();
    toast('已清空面部 AR 特效');
  });

  // Mouth Flame Customizer (Classic V1 Flame + 6 Color Presets + Size & Particle Density sliders + Color Pickers)
  const fsWrap = $('#flameStyleChips');
  if (fsWrap) {
    fsWrap.innerHTML = '';
    for (const st of FLAME_STYLES) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.dataset.fstyle = st.id;
      b.style.setProperty('--c', st.color);
      b.textContent = st.label;
      b.addEventListener('click', () => {
        engine.flameConfig.style = st.id;
        engine.faceArFx.flame = true;
        refreshBeautyUI();
        toast(`🔥 火焰样式：${st.label}`);
      });
      fsWrap.appendChild(b);
    }
  }

  const fpWrap = $('#flamePresetChips');
  fpWrap.innerHTML = '';
  for (const [id, cfg] of Object.entries(FLAME_PRESETS)) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.fpreset = id;
    b.style.setProperty('--c', cfg.flameColor);
    b.textContent = cfg.label;
    b.addEventListener('click', () => {
      engine.flameConfig.preset = id;
      engine.flameConfig.flameColor = cfg.flameColor;
      engine.flameConfig.particleColor = cfg.particleColor;
      engine.faceArFx.flame = true;
      refreshBeautyUI();
      toast(`🔥 火焰配色：${cfg.label}`);
    });
    fpWrap.appendChild(b);
  }
  $('#fSize').addEventListener('input', e => {
    engine.flameConfig.size = parseFloat(e.target.value);
    $('#fSizeVal').textContent = `${Math.round(engine.flameConfig.size * 100)}%`;
    if (!engine.faceArFx.flame) { engine.faceArFx.flame = true; refreshBeautyUI(); }
  });
  $('#fDensity').addEventListener('input', e => {
    engine.flameConfig.particleDensity = parseFloat(e.target.value);
    $('#fDensityVal').textContent = `${Math.round(engine.flameConfig.particleDensity * 100)}%`;
    if (!engine.faceArFx.flame) { engine.faceArFx.flame = true; refreshBeautyUI(); }
  });
  $('#fFlameColor').addEventListener('input', e => {
    engine.flameConfig.flameColor = e.target.value;
    engine.flameConfig.preset = 'custom';
    engine.faceArFx.flame = true;
    refreshBeautyUI();
  });
  $('#fParticleColor').addEventListener('input', e => {
    engine.flameConfig.particleColor = e.target.value;
    engine.flameConfig.preset = 'custom';
    engine.faceArFx.flame = true;
    refreshBeautyUI();
  });

  // 3D Mask Size, Width & Vertical Offset Controls
  const ensureHeadwearOn = () => {
    if (!engine.faceArFx.mask) {
      Object.assign(engine.faceArFx, { mask: true, arcade: false, shades: false, speedShades: false, crown: false, chain: false, visor: false, goldGrillz: false });
      refreshBeautyUI();
    }
  };
  if ($('#mScale')) {
    $('#mScale').addEventListener('input', e => {
      engine.maskConfig.scale = parseFloat(e.target.value);
      $('#mScaleVal').textContent = `${Math.round(engine.maskConfig.scale * 100)}%`;
      ensureHeadwearOn();
    });
  }
  if ($('#mWidth')) {
    $('#mWidth').addEventListener('input', e => {
      engine.maskConfig.width = parseFloat(e.target.value);
      $('#mWidthVal').textContent = `${Math.round(engine.maskConfig.width * 100)}%`;
      ensureHeadwearOn();
    });
  }
  if ($('#mOffY')) {
    $('#mOffY').addEventListener('input', e => {
      engine.maskConfig.offsetY = parseFloat(e.target.value);
      const pct = Math.round(engine.maskConfig.offsetY * 100);
      $('#mOffYVal').textContent = pct > 0 ? `+${pct}%` : `${pct}%`;
      ensureHeadwearOn();
    });
  }
  if ($('#resetMaskSizeBtn')) {
    $('#resetMaskSizeBtn').addEventListener('click', () => {
      Object.assign(engine.maskConfig, { scale: 1.18, width: 1.06, offsetY: 0.0 });
      refreshBeautyUI();
      toast('🥷 已重置 3D 面罩默认尺寸 (118% · 宽106%)');
    });
  }

  // 3D Hip-Hop Crown Size, Vertical & Horizontal Position Controls (auto-enables 3D crown for live preview!)
  const ensureCrownOn = () => {
    if (!engine.faceArFx.crown) {
      Object.assign(engine.faceArFx, { crown: true, mask: false, arcade: false });
      refreshBeautyUI();
    }
  };
  if ($('#cScale')) {
    $('#cScale').addEventListener('input', e => {
      engine.crownConfig.scale = parseFloat(e.target.value);
      $('#cScaleVal').textContent = `${Math.round(engine.crownConfig.scale * 100)}%`;
      ensureCrownOn();
    });
  }
  if ($('#cOffY')) {
    $('#cOffY').addEventListener('input', e => {
      engine.crownConfig.offsetY = parseFloat(e.target.value);
      const pct = Math.round(engine.crownConfig.offsetY * 100);
      $('#cOffYVal').textContent = pct > 0 ? `+${pct}%` : `${pct}%`;
      ensureCrownOn();
    });
  }
  if ($('#cOffX')) {
    $('#cOffX').addEventListener('input', e => {
      engine.crownConfig.offsetX = parseFloat(e.target.value);
      const pct = Math.round(engine.crownConfig.offsetX * 100);
      $('#cOffXVal').textContent = pct > 0 ? `+${pct}%` : `${pct}%`;
      ensureCrownOn();
    });
  }
  if ($('#resetCrownBtn')) {
    $('#resetCrownBtn').addEventListener('click', () => {
      Object.assign(engine.crownConfig, { scale: 1.12, offsetY: 0.0, offsetX: 0.0 });
      refreshBeautyUI();
      toast('👑 已重置 3D 皇冠默认大小与位置 (112%)');
    });
  }

  // 5 Hip-Hop DJ Soundboard Instant FX Pads
  $$('[data-rapfx]').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.blur();
      engine.triggerRapFx(btn.dataset.rapfx);
    });
  });

  // Rapper Face Pack toggle (Brow->Phonk Cowbell, Blink->Trap Roll, Smile->Scratch, Nod->808 Kick!)
  $('#rapPackBtn').addEventListener('click', () => {
    $('#rapPackBtn').blur();
    engine.studio.faceFx.rapPack = !engine.studio.faceFx.rapPack;
    refreshBeautyUI();
    toast(engine.studio.faceFx.rapPack
      ? '🎤 已开启说唱五官连招：挑眉牛铃 · 眨眼Trap滚奏 · 微笑搓碟 · 点头808！'
      : '已切换回旋律五官模式');
  });

  // Two-Hand Gesture String Creation toggle (anti-accidental-creation guard)
  $('#handCreateBtn').addEventListener('click', () => {
    $('#handCreateBtn').blur();
    engine.studio.handCreate = !engine.studio.handCreate;
    if (!engine.studio.handCreate && engine.studio.preview && engine.studio.preview.source === 'hands') {
      engine.studio.preview = null;
    }
    refreshStudioUI();
    toast(engine.studio.handCreate
      ? '👐 已开启双手手势建弦：左右手远离面部同时捏合保持 0.3 秒并拉开松手即可造弦'
      : '🔒 已关闭手势建弦（防误触锁定，平时可点「+ 添加琴弦」或鼠标拖动画弦）', 3200);
  });

  refreshBeautyUI();
}

// ── Real Human Voice MPC Vocal Sampler UI (Mic Recording + Local Audio File Import) ──
let _importTargetPad = 0;
const _padFlashTimers = new Map();

function drawPadWaveform(cvs, pad, isRec = false, recLevel = 0) {
  if (!cvs) return;
  const ctx = cvs.getContext('2d');
  const w = cvs.width, h = cvs.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle center reference line
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  const bars = 42;
  const gap = 2;
  const bw = Math.max(2, (w - gap * (bars + 1)) / bars);

  if (isRec) {
    const now = performance.now() * 0.012;
    for (let i = 0; i < bars; i++) {
      const wave = 0.22 + 0.78 * Math.abs(Math.sin(now + i * 0.42));
      const amp = clamp(0.12 + recLevel * wave * 0.92, 0.08, 0.96);
      const bh = Math.max(4, amp * (h - 10));
      const x = gap + i * (bw + gap);
      const y = (h - bh) * 0.5;
      ctx.fillStyle = '#ff5a5f';
      ctx.fillRect(x, y, bw, bh);
    }
    return;
  }

  const hasCustom = !!pad.buffer && Array.isArray(pad.peaks);
  const peaks = hasCustom
    ? pad.peaks
    : Array.from({ length: bars }, (_, i) => {
        const u = i / (bars - 1);
        const env = Math.sin(u * Math.PI);
        return 0.14 + env * (0.28 + 0.24 * Math.abs(Math.sin(i * 0.85 + pad.id * 1.7)));
      });

  ctx.fillStyle = hasCustom ? pad.color : 'rgba(180, 200, 235, 0.26)';
  for (let i = 0; i < Math.min(bars, peaks.length); i++) {
    const bh = Math.max(3, peaks[i] * (h - 10));
    const x = gap + i * (bw + gap);
    const y = (h - bh) * 0.5;
    ctx.fillRect(x, y, bw, bh);
  }
}

function flashSamplerPad(padIdx) {
  const card = $(`#samplerPadGrid .sampler-pad[data-pad="${padIdx}"]`);
  if (!card) return;
  card.classList.add('playing');
  clearTimeout(_padFlashTimers.get(padIdx));
  _padFlashTimers.set(padIdx, setTimeout(() => card.classList.remove('playing'), 220));
}

function triggerSamplerPadPlay(padIdx) {
  const res = audio.playUserSamplePad(padIdx, { vel: 0.98 });
  flashSamplerPad(padIdx);
  if (res) {
    const fxName = SAMPLE_FX_PRESETS[audio.sampleFx]?.name || '';
    toast(res.isCustom ? `🎙️ ${res.label} · ${fxName}` : `🎤 ${res.label}（内置示例，点「● 录音」可换你的真声）`, 2000);
  }
}

function switchVocalToUserSamples(silent = false) {
  audio.vocalTimbre = 'userSamples';
  if ($('#vocalSelect')) $('#vocalSelect').value = 'userSamples';
  if (!silent) toast('🎙️ 已切换为【我的真人采样】—— 现在张嘴或按 5 都会喊你自己的真实声音！', 3200);
}

function refreshSamplerUI() {
  const count = sampler.customCount();
  const badge = $('#samplerCountBadge');
  if (badge) badge.textContent = `已录 ${count} / ${sampler.pads.length} 轨`;

  const topBtn = $('#samplerBtn');
  if (topBtn) {
    topBtn.classList.toggle('has-samples', count > 0);
    topBtn.textContent = count > 0 ? `🎙️ 采样(${count})` : '🎙️ 采样';
  }
  const rapBtn = $('#rapSamplerBtn');
  if (rapBtn) {
    rapBtn.classList.toggle('on', count > 0 && audio.vocalTimbre === 'userSamples');
    rapBtn.textContent = count > 0 ? `🎙️ 真声(${count})` : '🎙️ 录真声';
  }

  $$('#samplerFxChips .chip').forEach(b => {
    b.classList.toggle('on', b.dataset.sfx === audio.sampleFx);
  });

  for (const pad of sampler.pads) {
    const card = $(`#samplerPadGrid .sampler-pad[data-pad="${pad.id}"]`);
    if (!card) continue;
    const isRec = sampler.recordingPad === pad.id;
    const hasCustom = !!pad.buffer;
    card.classList.toggle('custom', hasCustom);
    card.classList.toggle('recording', isRec);

    const status = card.querySelector('.sp-status');
    if (status) {
      if (isRec) status.textContent = '● 正在录音…';
      else if (hasCustom) status.textContent = `${pad.source === 'mic' ? '真人实录' : '本地导入'} · ${pad.duration.toFixed(2)}s`;
      else status.textContent = '内置切克闹';
    }

    const inp = card.querySelector('.sp-title-input');
    if (inp && document.activeElement !== inp) inp.value = pad.label;

    const hint = card.querySelector('.sp-wave-hint');
    if (hint) {
      if (isRec) hint.textContent = '🎤 请对着麦克风喊出来…';
      else if (hasCustom) hint.textContent = '';
      else hint.textContent = '点击试听 · 录自己真声替换';
    }

    const recBtn = card.querySelector('.sp-rec-btn');
    if (recBtn) {
      recBtn.classList.toggle('active', isRec);
      recBtn.textContent = isRec ? '■ 停止' : '● 录音';
    }

    const clrBtn = card.querySelector('.sp-clr-btn');
    if (clrBtn) clrBtn.disabled = !hasCustom;

    const waveCvs = card.querySelector('.sp-wave-canvas');
    drawPadWaveform(waveCvs, pad, isRec, sampler.recLevel);
  }
}

function buildSamplerControls() {
  const openSampler = () => {
    audio.init();
    sampler.decodePendingBlobs().then(() => refreshSamplerUI());
    refreshSamplerUI();
    openModal('samplerModal');
  };
  if ($('#samplerBtn')) $('#samplerBtn').addEventListener('click', () => { $('#samplerBtn').blur(); openSampler(); });
  if ($('#rapSamplerBtn')) $('#rapSamplerBtn').addEventListener('click', () => { $('#rapSamplerBtn').blur(); openSampler(); });

  // 5 Live Hip-Hop Vocal FX Presets
  const fxWrap = $('#samplerFxChips');
  if (fxWrap) {
    fxWrap.innerHTML = '';
    for (const id of SAMPLE_FX_ORDER) {
      const cfg = SAMPLE_FX_PRESETS[id];
      const b = document.createElement('button');
      b.className = 'chip';
      b.dataset.sfx = id;
      b.style.setProperty('--c', cfg.color);
      b.title = cfg.desc;
      b.textContent = cfg.name;
      b.addEventListener('click', () => {
        audio.sampleFx = id;
        refreshSamplerUI();
        const firstCustom = sampler.pads.find(p => !!p.buffer);
        triggerSamplerPadPlay(firstCustom ? firstCustom.id : 0);
      });
      fxWrap.appendChild(b);
    }
  }

  // 6 Tactile MPC Sampler Pads
  const grid = $('#samplerPadGrid');
  if (grid) {
    grid.innerHTML = '';
    for (const pad of sampler.pads) {
      const card = document.createElement('div');
      card.className = 'sampler-pad';
      card.dataset.pad = String(pad.id);
      card.style.setProperty('--pc', pad.color);
      card.innerHTML = `
        <div class="sp-top">
          <span class="sp-num">PAD ${pad.id + 1}</span>
          <span class="sp-status">内置切克闹</span>
        </div>
        <input class="sp-title-input" type="text" maxlength="18" value="${pad.label}" aria-label="采样垫 ${pad.id + 1} 名称">
        <button type="button" class="sp-wave-btn" title="点击立即试听 PAD ${pad.id + 1}（键盘 ${pad.id + 1}）">
          <canvas class="sp-wave-canvas" width="224" height="40"></canvas>
          <span class="sp-wave-hint">点击试听 · 录自己真声替换</span>
        </button>
        <div class="sp-actions">
          <button type="button" class="sp-rec-btn" title="${pad.hint}">● 录音</button>
          <button type="button" class="sp-imp-btn" title="从电脑导入 mp3 / wav / m4a 真人声样本">📁 导入</button>
          <button type="button" class="sp-mini-btn sp-play-btn" title="试听">▶</button>
          <button type="button" class="sp-mini-btn sp-clr-btn" title="清空此槽位" disabled>×</button>
        </div>
      `;

      const titleInp = card.querySelector('.sp-title-input');
      titleInp.addEventListener('change', () => sampler.renamePad(pad.id, titleInp.value));

      const waveBtn = card.querySelector('.sp-wave-btn');
      waveBtn.addEventListener('click', () => triggerSamplerPadPlay(pad.id));

      const playBtn = card.querySelector('.sp-play-btn');
      playBtn.addEventListener('click', () => triggerSamplerPadPlay(pad.id));

      const recBtn = card.querySelector('.sp-rec-btn');
      recBtn.addEventListener('click', async () => {
        if (sampler.recordingPad === pad.id) {
          const updated = await sampler.stopRecording();
          if (updated) {
            switchVocalToUserSamples(true);
            triggerSamplerPadPlay(pad.id);
            toast(`✅ PAD ${pad.id + 1}「${updated.label}」真人采样已保存并自动切静音！（${updated.duration.toFixed(2)}s）`, 3200);
          }
          refreshSamplerUI();
          return;
        }
        try {
          if (sampler.recordingPad >= 0) await sampler.stopRecording();
          const res = await sampler.startRecording(pad.id);
          refreshSamplerUI();
          toast(`🔴 正在录制 PAD ${pad.id + 1}（${pad.hint}），喊完点「■ 停止」`, 2600);
          if (res && res.finished) {
            res.finished.then(updated => {
              if (updated) {
                switchVocalToUserSamples(true);
                triggerSamplerPadPlay(pad.id);
                toast(`✅ PAD ${pad.id + 1}「${updated.label}」真人采样完成！（${updated.duration.toFixed(2)}s，张嘴即可触发）`, 3200);
              }
              refreshSamplerUI();
            });
          }
        } catch (err) {
          toast('⚠️ ' + (err?.message || '无法访问麦克风，请检查浏览器权限或点「📁 导入」本地音频'), 4200);
          refreshSamplerUI();
        }
      });

      const impBtn = card.querySelector('.sp-imp-btn');
      impBtn.addEventListener('click', () => {
        _importTargetPad = pad.id;
        const fi = $('#samplerFileInput');
        if (fi) { fi.value = ''; fi.click(); }
      });

      const clrBtn = card.querySelector('.sp-clr-btn');
      clrBtn.addEventListener('click', async () => {
        await sampler.clearPad(pad.id);
        toast(`已清空 PAD ${pad.id + 1}，恢复内置切克闹`);
        refreshSamplerUI();
      });

      grid.appendChild(card);
    }
  }

  // File input handler for importing local real vocal clips (.mp3/.wav/.m4a/.ogg)
  const fileInp = $('#samplerFileInput');
  if (fileInp) {
    fileInp.addEventListener('change', async () => {
      const file = fileInp.files && fileInp.files[0];
      if (!file) return;
      try {
        const updated = await sampler.importFile(_importTargetPad, file);
        if (updated) {
          switchVocalToUserSamples(true);
          triggerSamplerPadPlay(_importTargetPad);
          toast(`✅ 已导入真人采样到 PAD ${_importTargetPad + 1}「${updated.label}」（${updated.duration.toFixed(2)}s）`, 3200);
        }
      } catch (err) {
        toast('⚠️ 音频文件解码失败，请尝试常见 mp3 / wav / m4a 格式', 3600);
      } finally {
        refreshSamplerUI();
      }
    });
  }

  if ($('#useMySamplesBtn')) {
    $('#useMySamplesBtn').addEventListener('click', () => {
      switchVocalToUserSamples(false);
      closeModal('samplerModal');
      audio.previewVocalTimbre('userSamples');
    });
  }

  if ($('#clearAllSamplesBtn')) {
    $('#clearAllSamplesBtn').addEventListener('click', async () => {
      await sampler.clearAll();
      toast('已清空全部自定义真人采样');
      refreshSamplerUI();
    });
  }

  sampler.onChange = () => refreshSamplerUI();
  sampler.onMeter = (padIdx, level, remSec) => {
    const card = $(`#samplerPadGrid .sampler-pad[data-pad="${padIdx}"]`);
    if (!card) return;
    const st = card.querySelector('.sp-status');
    if (st) st.textContent = `● 录音中 ${remSec.toFixed(1)}s`;
    const cvs = card.querySelector('.sp-wave-canvas');
    drawPadWaveform(cvs, sampler.pads[padIdx], true, level);
  };

  // Restore any previously recorded/imported real-voice pads from IndexedDB on load
  sampler.restoreFromDB().then(n => {
    refreshSamplerUI();
    if (n > 0) {
      // Auto-select user's own real samples if they already recorded some in a previous visit!
      switchVocalToUserSamples(true);
    }
  });
}

// ── Pointer & Keyboard Input (Works in Sim Mode + Hybrid Assist in Camera Mode) ──
function stageCoords(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * STAGE_W,
    y: ((e.clientY - r.top) / r.height) * STAGE_H,
  };
}

canvas.addEventListener('pointerdown', e => {
  audio.init();
  const p = stageCoords(e);
  vision.mouse.px = vision.mouse.x = p.x;
  vision.mouse.py = vision.mouse.y = p.y;
  vision.mouse.down = true;
  vision.mouse.inside = true;
  if (engine.appMode === 'studio') engine.onStudioPointerDown(p);
});

canvas.addEventListener('pointermove', e => {
  const p = stageCoords(e);
  vision.mouse.px = vision.mouse.x;
  vision.mouse.py = vision.mouse.y;
  vision.mouse.x = p.x;
  vision.mouse.y = p.y;
  vision.mouse.inside = true;
  if (engine.appMode === 'studio' && vision.mouse.down) engine.onStudioPointerMove(p);
});

const onPtrUp = () => {
  vision.mouse.down = false;
  if (engine.appMode === 'studio') engine.onStudioPointerUp();
};
window.addEventListener('pointerup', onPtrUp);
canvas.addEventListener('pointerleave', () => {
  if (!vision.mouse.down) vision.mouse.inside = false;
});

window.addEventListener('keydown', e => {
  if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (e.code === 'Escape') {
    closeAllModals();
    $('#beautyDrawer').classList.remove('open');
    $('#beautyBtn').classList.remove('open');
    return;
  }
  // When MPC Sampler Modal is open, keys 1-6 directly audition Pads 1-6!
  if ($('#samplerModal') && $('#samplerModal').classList.contains('open')) {
    const m = /^Digit([1-6])$/.exec(e.code);
    if (m) {
      triggerSamplerPadPlay(Number(m[1]) - 1);
      return;
    }
    return;
  }
  if (hasOpenModal()) return;

  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
    e.preventDefault();
  }
  const firstPress = !vision.keys.has(e.code);
  vision.keys.add(e.code);

  if (!firstPress) return;
  if (e.code === 'KeyA') {
    vision.triggerKeySlash('left');
    engine.triggerHandSlash('left', 0.35 + Math.random() * 0.35);
  } else if (e.code === 'KeyD') {
    vision.triggerKeySlash('right');
    engine.triggerHandSlash('right', 0.35 + Math.random() * 0.35);
  } else if (e.code === 'KeyF') {
    if (engine.appMode === 'game' && engine.game.feverGauge >= 100) {
      engine.activateFever();
    }
  } else if (e.code === 'KeyN') {
    // Simulate Hip-Hop head nod 808 kick drop
    vision.triggerKeyNod();
  } else if (e.code === 'Digit1') {
    engine.triggerRapFx('airhorn');
  } else if (e.code === 'Digit2') {
    engine.triggerRapFx('siren');
  } else if (e.code === 'Digit3') {
    engine.triggerRapFx('scratch');
  } else if (e.code === 'Digit4') {
    engine.triggerRapFx('subDrop');
  } else if (e.code === 'Digit5') {
    engine.triggerRapFx('hypeShout');
  }
});

window.addEventListener('keyup', e => {
  vision.keys.delete(e.code);
});

// ── Init & 60 FPS Loop ──
buildSongCards();
buildStudioControls();
buildBeautyAndRapControls();
buildSamplerControls();
refreshCamToggleUI();

let lastT = performance.now() / 1000;
function loop() {
  const t = performance.now() / 1000;
  const dt = Math.min(t - lastT, 0.05);
  lastT = t;

  engine.update(t, dt);
  renderer.render(t, dt);

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
