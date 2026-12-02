// HERO BREAKER (01.12) — комикс-битемап. Продолжение INK CAT: Кэт крушит зарвавшихся супергероев.
// Меню, гардероб и газета — разметка поверх холста; бой — холст 1280×720 логических точек, уровень — страница комикса
// из панелей (в панели свои полы и лестницы, между панелями — переход через «поле» страницы).
// Спрайты рисовал ChatGPT, режет и пакует build_hb.py → assets/manifest.json + атласы <имя>.json/.webp.
// У кадра: прямоугольник в атласе, якорь (ступни), рамка тела b и «дальняя точка» r (кулак/стопа) — по ней удар.
'use strict';
(() => {
  const W = 1280, H = 720, V = (document.currentScript.src.split('v=')[1] || '1');
  const cv = document.getElementById('c'), cx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  let DPR = 1, SC = 1, OX = 0, OY = 0, SW = 0, SH = 0;
  function resize() {
    SW = innerWidth; SH = innerHeight; DPR = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(SW * DPR); cv.height = Math.round(SH * DPR);
    SC = Math.min(SW / W, SH / H); OX = (SW - W * SC) / 2; OY = (SH - H * SC) / 2;
  }
  addEventListener('resize', resize); resize();
  const FONT = '"HB", "Impact", "Arial Black", sans-serif';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // ---------- сохранение и настройки ----------
  const SAVE_KEY = 'heroBreaker1';
  // в APK localStorage WebView может потерять последние записи — копия в SharedPreferences (мост HBSave)
  let stored = null;
  try { stored = localStorage.getItem(SAVE_KEY); } catch (e) {}
  if (!stored && window.HBSave) { try { stored = JSON.parse(HBSave.all())[SAVE_KEY] || null; } catch (e) {} }
  const SAVE = Object.assign({ won: {}, equip: { block: 'bracers', sup: 'claws' }, cont: null, best: 0,
                               opt: { sfx: true, music: true, voice: true, shake: true } }, JSON.parse(stored || '{}'));
  const save = () => { const j = JSON.stringify(SAVE); try { localStorage.setItem(SAVE_KEY, j); } catch (e) {} try { if (window.HBSave) HBSave.set(SAVE_KEY, j); } catch (e) {} };

  // ---------- загрузка ----------
  const A = {}, BG = {}, IMG = {};
  let MAN = { atlases: {}, bgs: {}, images: {}, voice: {}, music: {} };
  const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  async function load() {
    try { MAN = Object.assign(MAN, await (await fetch('assets/manifest.json?v=' + V)).json()); } catch (e) { console.warn('нет manifest', e); }
    const jobs = [];
    let done = 0;
    const step = p => p.then(r => { done++; $('loadBar').style.width = Math.round(100 * done / Math.max(1, jobs.length)) + '%'; return r; });
    for (const [k, f] of Object.entries(MAN.atlases || {}))
      jobs.push(step(fetch('assets/' + f + '?v=' + V).then(r => r.json()).then(async d => { d.img = await img('assets/' + d.image + '?v=' + V); A[k] = d; })));
    for (const [k, b] of Object.entries(MAN.bgs || {}))
      jobs.push(step(img('assets/' + b.image + '?v=' + V).then(i => { BG[k] = Object.assign({ img: i }, b); })));
    for (const [k, f] of Object.entries(MAN.images || {}))
      if (!/\.(mp4|webm)$/.test(f)) jobs.push(step(img('assets/' + f + '?v=' + V).then(i => { IMG[k] = i; }).catch(() => {})));
    await Promise.all(jobs.map(j => j.catch(e => console.warn(e))));
    if (A.heroK && A.hero) {             // 02.12: кадры роликов Kling — свой атлас, рисуются как листы героини
      const ks = A.heroK.scale / A.hero.scale;
      for (const [s, fl] of Object.entries(A.heroK.sheets))
        A.hero.sheets[s] = fl.map(f => ({ x: f.x, y: f.y, w: f.w, h: f.h, img: A.heroK.img, dw: f.w * ks, dh: f.h * ks,
                                          ax: f.ax * ks, ay: f.ay * ks, r: f.r.map(v => v * ks), b: f.b.map(v => v * ks) }));
    }
    kfxLoad();
    try { await document.fonts.load('40px HB'); } catch (e) {}
  }
  const has = (at, s) => !!(A[at] && A[at].sheets[s] && A[at].sheets[s].length);
  function frame(at, s, i) { const a = A[at]; if (!a) return null; const sh = a.sheets[s]; return sh ? sh[clamp(i, 0, sh.length - 1)] : null; }
  const asset = f => 'assets/' + f + '?v=' + V;

  // ---------- звук: синтез ударов, музыка и голоса — файлы ----------
  let AC = null;
  function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); }
  function noise(d) { const b = AC.createBuffer(1, Math.ceil(AC.sampleRate * d), AC.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; const s = AC.createBufferSource(); s.buffer = b; return s; }
  function tone(type, f0, f1, d, vol) { const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.02); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.05); }
  function nburst(type, freq, d, vol) { const t = AC.currentTime, n = noise(d), f = AC.createBiquadFilter(), g = AC.createGain(); f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); n.connect(f); f.connect(g); g.connect(AC.destination); n.start(t); n.stop(t + d + 0.01); }
  function snd(kind) {
    if (!AC || !SAVE.opt.sfx) return;
    if (kind === 'whoosh') { const t = AC.currentTime, n = noise(0.16), f = AC.createBiquadFilter(), g = AC.createGain(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(2400, t + 0.14); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); n.connect(f); f.connect(g); g.connect(AC.destination); n.start(t); n.stop(t + 0.17); }
    else if (kind === 'hit') { tone('sine', 190, 42, 0.13, 0.5); nburst('lowpass', 2600, 0.07, 0.35); }
    else if (kind === 'heavy') { tone('sine', 150, 38, 0.22, 0.7); nburst('lowpass', 1800, 0.09, 0.5); }
    else if (kind === 'block') nburst('highpass', 2500, 0.08, 0.3);
    else if (kind === 'clang') { tone('triangle', 1400, 900, 0.18, 0.18); nburst('highpass', 3500, 0.12, 0.25); }
    else if (kind === 'land' || kind === 'jump') nburst('lowpass', kind === 'land' ? 500 : 900, 0.1, 0.25);
    else if (kind === 'ko') tone('triangle', 420, 70, 0.7, 0.3);
    else if (kind === 'super') { tone('sawtooth', 220, 880, 0.25, 0.12); tone('square', 110, 440, 0.3, 0.06); }
    else if (kind === 'boom') { tone('sine', 90, 30, 0.5, 0.8); nburst('lowpass', 900, 0.5, 0.6); }
    else if (kind === 'pick') tone('square', 660, 990, 0.08, 0.08);
    else if (kind === 'coin') { tone('square', 990, 1320, 0.06, 0.07); setTimeout(() => AC && tone('square', 1320, 1760, 0.08, 0.07), 70); }
    else if (kind === 'eat') { tone('triangle', 400, 700, 0.12, 0.15); }
    else if (kind === 'slip') { tone('sine', 900, 200, 0.35, 0.2); }
    else if (kind === 'break') { nburst('bandpass', 700, 0.25, 0.5); }
    else if (kind === 'ui') tone('square', 520, 780, 0.05, 0.06);
    else if (kind === 'turn') nburst('highpass', 1200, 0.25, 0.15);
  }
  // 02.12: звуки ударов и шагов из роликов Kling (assets/kfx, Web Audio — без задержки)
  const KFX = {};
  function kfxLoad() {
    for (const [k, f] of Object.entries(MAN.kfx || {}))
      fetch(asset(f)).then(r => r.arrayBuffer()).then(b => { audio(); return AC && AC.decodeAudioData(b); }).then(buf => { if (buf) KFX[k] = buf; }).catch(() => {});
  }
  function kfx(k, vol) {
    if (!AC || !SAVE.opt.sfx || !KFX[k]) return false;
    const src = AC.createBufferSource(), g = AC.createGain(); src.buffer = KFX[k]; g.gain.value = vol || 0.8;
    src.connect(g); g.connect(AC.destination); src.start(); return true;
  }
  const VO = {};
  function voice(id) {
    if (!SAVE.opt.voice || !MAN.voice || !MAN.voice[id]) return 0;
    let a = VO[id]; if (!a) { a = VO[id] = new Audio(asset(MAN.voice[id])); a.volume = 0.95; }
    try { a.currentTime = 0; a.play().catch(() => {}); } catch (e) {}
    return 1;
  }
  let MUS = null, musKey = '';
  function music(key) {
    if (musKey === key && MUS) { if (SAVE.opt.music && MUS.paused) MUS.play().catch(() => {}); return; }
    if (MUS) { MUS.pause(); MUS = null; }
    musKey = key;
    const f = MAN.music && MAN.music[key]; if (!f) return;
    MUS = new Audio(asset(f)); MUS.loop = true; MUS.volume = key === 'menu' ? 0.45 : 0.38;
    if (SAVE.opt.music) MUS.play().catch(() => {});
  }
  function musicOn(on) { if (!MUS) return; if (on) MUS.play().catch(() => {}); else MUS.pause(); }

  // ---------- снаряжение ----------
  // icon — номер иконки в листе icons (ChatGPT): 0 когти, 1 наручи, 2 щит, 3 молот, 4 лассо, 5 трезубец, 6 перчатка,
  // 7 лук, 8 бумеранг, 9 огненный меч, 10 плащ, 11 кольцо
  const ITEMS = [
    { id: 'bracers', slot: 'block', icon: 1, name: 'Наручи Кэт', desc: 'Обычный блок предплечьями. Держит удары спереди, низкие — только в приседе.' },
    { id: 'shieldB', slot: 'block', icon: 2, need: 'cap', name: 'Щит Капитана', desc: 'Трофей главы 1. Держит всё спереди — и верх, и низ, отбивает мячи и снаряды назад. Блок в последний миг — ПАРИРОВАНИЕ: враг оглушён.' },
    { id: 'cape', slot: 'block', icon: 10, need: 'x2', name: '???' }, { id: 'ring', slot: 'block', icon: 11, need: 'x3', name: '???' },
    { id: 'gauntlet', slot: 'block', icon: 6, need: 'x4', name: '???' }, { id: 'trident', slot: 'block', icon: 5, need: 'x5', name: '???' },
    { id: 'claws', slot: 'sup', icon: 0, name: 'Кошачьи когти', desc: 'Супер I — «Когти»: рывок через полэкрана и три удара когтями. Супер II и III — вихрь и пантера — есть всегда.' },
    { id: 'shieldS', slot: 'sup', icon: 2, need: 'cap', name: 'Бросок щита', desc: 'Трофей главы 1. Супер I — щит летит рикошетом сквозь всех врагов на пути и возвращается в руку.' },
    { id: 'hammer', slot: 'sup', icon: 3, need: 'x2', name: '???' }, { id: 'lasso', slot: 'sup', icon: 4, need: 'x3', name: '???' },
    { id: 'bow', slot: 'sup', icon: 7, need: 'x4', name: '???' }, { id: 'sword', slot: 'sup', icon: 9, need: 'x5', name: '???' },
  ];
  const owned = it => !it.need || !!SAVE.won[it.need];
  const equip = slot => { const id = SAVE.equip[slot]; const it = ITEMS.find(i => i.id === id); return it && owned(it) ? id : (slot === 'block' ? 'bracers' : 'claws'); };

  // ---------- персонажи ----------
  const HERO = {
    atlas: 'hero', speed: 260, jumpV: 1000, hp: 140, r: 46, name: 'КЭТ',
    anim: {
      idle: { s: 'hero_kidle', f: [0], all: true, pp: true, fps: 6, alt: { s: 'hero_stance', f: [0, 1, 2, 3, 2, 1], fps: 8, all: false, pp: false } },   // 02.12: стойка из ролика Kling — дыхание, ноги на месте
      walk: { s: 'hero_kwalk', f: [0], all: true, fps: 12, steps: [0.2, 0.7], alt: { s: 'hero_walk', f: [0, 1, 2, 3, 4, 5, 6, 7], all: false } },   // 02.12: шаг из ролика Kling — все кадры листа
      block: { s: 'hero_stance', f: [4] }, cblock: { s: 'hero_stance', f: [5] }, crouch: { s: 'hero_low', f: [0], alt: { s: 'hero_stance', f: [5] } },
      sblock: { s: 'hero_shield', f: [0], alt: { s: 'hero_stance', f: [4] } },
      prep: { s: 'hero_jump', f: [0] }, rise: { s: 'hero_jump', f: [1, 2], fps: 10 }, peak: { s: 'hero_jump', f: [3] }, fall: { s: 'hero_jump', f: [4] }, land: { s: 'hero_jump', f: [5] },
      hurtHi: { s: 'hero_hurt', f: [0] }, hurtLo: { s: 'hero_hurt', f: [1] }, fly: { s: 'hero_hurt', f: [2] }, down: { s: 'hero_hurt', f: [3] }, getup: { s: 'hero_hurt', f: [4, 5], fps: 5 },
      win: { s: 'hero_win', f: [0, 1, 2, 3], fps: 2.5, alt: { s: 'hero_stance', f: [0] } }, dizzy: { s: 'hero_win', f: [4], alt: { s: 'hero_hurt', f: [3] } },
      taunt: { s: 'hero_win', f: [3, 1], fps: 3 }, climb: { s: 'hero_climb', f: [0, 1, 2, 3], fps: 8, alt: { s: 'hero_jump', f: [3] } },
      hold: { s: 'hero_grab', f: [1], alt: { s: 'hero_stance', f: [4] } }, carry: { s: 'hero_grab', f: [4], alt: { s: 'hero_stance', f: [4] } },
      fiesta: { s: 'hero_win', f: [1, 2], fps: 4 },
    },
    move: {
      jab:   { s: 'hero_kjab', f: [0, 1], seg: [3, 6], alt: { s: 'hero_punch', f: [0, 1], seg: null }, t: [0.05, 0.13], act: [1], dmg: 6, stun: 0.3, push: 40, fx: 0, next: { P: 'cross', K: 'kick' } },
      cross: { s: 'hero_kcross', f: [2, 3], seg: [3, 6], alt: { s: 'hero_punch', f: [2, 3], seg: null }, t: [0.06, 0.15], act: [1], dmg: 8, stun: 0.32, push: 55, fx: 1, next: { P: 'hook', K: 'kick' } },
      hook:  { s: 'hero_khook', f: [4, 5], seg: [3, 3], alt: { s: 'hero_punch', f: [4, 5], seg: null }, t: [0.08, 0.24], act: [1], dmg: 13, kd: [240, -560], heavy: true, fx: 3 },
      kick:  { s: 'hero_kkick', f: [0, 1, 2], seg: [3, 4, 4], alt: { s: 'hero_kick', f: [0, 1, 2], seg: null }, t: [0.07, 0.15, 0.1], act: [1], dmg: 10, stun: 0.34, push: 95, fx: 2, next: { K: 'round', P: 'jab' } },
      round: { s: 'hero_kround', f: [3, 4, 5], seg: [3, 5, 6], alt: { s: 'hero_kick', f: [3, 4, 5], seg: null }, t: [0.09, 0.17, 0.13], act: [1], dmg: 13, kd: [330, -430], heavy: true, fx: 4 },
      back:  { s: 'hero_kspin', f: [3, 4, 5], seg: [1, 2, 2], alt: { s: 'hero_kick', f: [3, 4, 5], seg: null }, t: [0.06, 0.17, 0.13], act: [1], dmg: 14, kd: [380, -380], heavy: true, fx: 4, turn: true },
      lowP:  { s: 'hero_klow', f: [0, 1], seg: [3, 7], alt: { s: 'hero_low', f: [0, 1], seg: null }, t: [0.05, 0.14], act: [1], dmg: 5, stun: 0.26, push: 30, fx: 0, crouch: true, low: true, next: { P: 'lowP', K: 'sweep' } },
      sweep: { s: 'hero_low', f: [2, 3, 4, 5], t: [0.08, 0.17, 0.12, 0.1], act: [1], dmg: 9, kd: [90, -260], fx: 5, crouch: true, low: true },
      upper: { s: 'hero_kupper', f: [0, 1, 2], seg: [2, 5, 6], t: [0.07, 0.16, 0.2], act: [1, 2], dmg: 14, kd: [110, -820], rise: -560, heavy: true, fx: 3, launch: true, alt: { s: 'hero_upper', f: [0, 1, 2], seg: null } },
      dashP: { s: 'hero_upper', f: [3, 4, 5], t: [0.07, 0.18, 0.14], act: [1], dmg: 12, kd: [300, -300], dash: 1100, fx: 4, claws: true, alt: { s: 'hero_punch', f: [2, 3, 3] } },
      airK:  { s: 'hero_air', f: [0, 1, 2], t: [0.06, 0.45, 0.1], act: [1], dmg: 11, stun: 0.4, push: 120, fx: 2, air: true, alt: { s: 'hero_kick', f: [0, 1, 1] } },
      airP:  { s: 'hero_air', f: [3, 4, 5], t: [0.06, 0.2, 0.12], act: [1], dmg: 9, stun: 0.36, push: 60, fx: 0, air: true, alt: { s: 'hero_punch', f: [2, 3, 3] } },
      star:  { s: 'hero_air', f: [3, 4, 5], t: [0.05, 0.5, 0.12], act: [1], dmg: 15, kd: [150, -300], heavy: true, fx: 3, air: true, dive: true, alt: { s: 'hero_kick', f: [0, 1, 1] } },
      // супер-удары
      claws: { s: 'hero_upper', f: [3, 4, 5], t: [0.16, 0.24, 0.2], act: [1, 2], dmg: 26, kd: [430, -420], dash: 1000, heavy: true, fx: 4, claws: true, sup: 1, alt: { s: 'hero_kick', f: [3, 4, 5] } },
      sthrow: { s: 'hero_shield', f: [2, 3, 3, 4], t: [0.14, 0.18, 0.5, 0.15], act: [], sup: 1, throwShield: 1, alt: { s: 'hero_grab', f: [4, 5, 5, 0] } },
      tornado: { s: 'hero_super2', f: [0, 1, 2, 3, 2, 3, 4, 5], t: [0.18, 0.1, 0.09, 0.09, 0.09, 0.09, 0.18, 0.2], act: [1, 2, 3, 4, 5, 6], dmg: 7, radius: 210, sup: 2, heavy: true, fx: 5, multi: true, alt: { s: 'hero_kick', f: [3, 4, 3, 4, 3, 4, 4, 5] } },
      panther: { s: 'hero_super3', f: [0, 1, 2, 3, 4, 5], t: [0.3, 0.3, 0.2, 0.25, 0.4, 0.3], act: [], sup: 3, panther: true, alt: { s: 'hero_upper', f: [3, 3, 4, 4, 5, 5] } },
      // захват и броски
      knee:  { s: 'hero_kknee', f: [0, 1], seg: [3, 2], t: [0.14, 0.12], act: [0], dmg: 6, stun: 0.6, push: 0, fx: 1, grabbed: true, alt: { s: 'hero_grab', f: [2, 1], seg: null } },
      gthrow: { s: 'hero_grab', f: [3, 3], t: [0.18, 0.2], act: [], gthrow: true, alt: { s: 'hero_punch', f: [4, 5] } },
      lift:  { s: 'hero_grab', f: [0, 4], t: [0.1, 0.12], act: [], lift: true, alt: { s: 'hero_stance', f: [5, 4] } },
      toss:  { s: 'hero_grab', f: [5, 5], t: [0.12, 0.16], act: [], toss: true, alt: { s: 'hero_punch', f: [3, 3] } },
      shake: { s: 'hero_win', f: [1, 2, 1, 2], t: [0.15, 0.15, 0.15, 0.2], act: [], fiesta: true },
    },
  };
  // 02.12: темп героини — две цифры. Удары медленнее в ATK_SLOW раз (кадры роликов видно, у врагов есть окно),
  // урон и оглушение — во столько же раз больше (врагов бить столько же раз, серия не разваливается). Ходьба быстрее в WALK_FAST.
  const ATK_SLOW = 1.6, WALK_FAST = 1.3;
  for (const k of ['jab', 'cross', 'hook', 'kick', 'round', 'back', 'lowP', 'sweep', 'upper', 'dashP', 'knee']) {
    const m = HERO.move[k]; if (!m) continue;
    m.t = m.t.map(v => v * ATK_SLOW);
    if (m.dmg) m.dmg = Math.round(m.dmg * ATK_SLOW);
    if (m.stun) m.stun = +(m.stun * ATK_SLOW).toFixed(2);
  }
  HERO.speed *= WALK_FAST; HERO.anim.walk.fps *= WALK_FAST;
  const COMBOS = [
    { seq: ['jab', 'cross', 'kick', 'round'], name: 'КОШАЧИЙ ШКВАЛ', bonus: 0.35 },
    { seq: ['jab', 'cross', 'hook'], name: 'ТРОЙКА', bonus: 0.2 },
    { seq: ['kick', 'round'], name: 'ДВОЙНАЯ НОГА', bonus: 0.12 },
    { seq: ['upper', 'airK'], name: 'ЖОНГЛЁР', bonus: 0.3 }, { seq: ['upper', 'airP'], name: 'ЖОНГЛЁР', bonus: 0.3 },
    { seq: ['upper', 'star'], name: 'ПАДАЮЩАЯ ЗВЕЗДА', bonus: 0.35 },
    { seq: ['lowP', 'lowP', 'sweep'], name: 'ПОДСЕЧКА', bonus: 0.15 },
    { seq: ['knee', 'knee', 'gthrow'], name: 'КОЛЕНО-БРОСОК', bonus: 0.25 },
    { seq: ['dashP', 'upper'], name: 'РЫВОК-АППЕРКОТ', bonus: 0.25 },
    { seq: ['sweep', 'star'], name: 'ДОБИВАНИЕ', bonus: 0.2 },
  ];

  // враги: листы *_move (0-1 стойка, 2-5 шаг), *_atk (0-2 приём А, 3-5 приём Б), *_hurt (0 лицо, 1 живот, 2 полёт, 3 лёжа, 4 встаёт, 5 оглушён)
  function foeAnim(p) {
    return { idle: { s: p + '_move', f: [0, 1], fps: 3 }, walk: { s: p + '_move', f: [2, 3, 4, 5], fps: 8 }, hurtHi: { s: p + '_hurt', f: [0] }, hurtLo: { s: p + '_hurt', f: [1] },
             fly: { s: p + '_hurt', f: [2] }, down: { s: p + '_hurt', f: [3] }, getup: { s: p + '_hurt', f: [4] }, dizzy: { s: p + '_hurt', f: [5] }, dance: { s: p + '_move', f: [0, 1], fps: 6 } };
  }
  const FOES = {
    A: { atlas: 'enA', speed: 150, hp: 55, r: 46, score: 500, name: 'РИПДЖО', anim: foeAnim('enA'), h: 300,
         move: { swipe: { s: 'enA_atk', f: [0, 1, 2], t: [0.34, 0.16, 0.32], act: [1], dmg: 8, stun: 0.35, push: 70, fx: 1, close: true },
                 lunge: { s: 'enA_atk', f: [3, 4, 5], t: [0.42, 0.34, 0.3], act: [1], dmg: 11, kd: [320, -300], dash: 560, fx: 2 } },
         ai: { reach: 150, far: 420, think: [0.35, 1.0], pick: m => (m.dist > 260 ? 'lunge' : 'swipe') } },
    B: { atlas: 'enB', speed: 105, hp: 140, r: 58, score: 1200, armor: 9, name: 'ГОРХАУНД', anim: foeAnim('enB'), h: 350,
         move: { smash: { s: 'enB_atk', f: [0, 1, 2], t: [0.55, 0.2, 0.4], act: [1], dmg: 16, kd: [380, -380], heavy: true, fx: 4, close: true },
                 charge: { s: 'enB_atk', f: [3, 4, 5], t: [0.5, 0.45, 0.35], act: [1], dmg: 14, kd: [460, -300], dash: 620, heavy: true, fx: 3 } },
         ai: { reach: 175, far: 460, think: [0.6, 1.4], pick: m => (m.dist > 300 ? 'charge' : 'smash') } },
    F: { atlas: 'enF', speed: 175, hp: 48, r: 46, score: 600, name: 'ХУЛИГАН', anim: foeAnim('enF'), h: 300, fb: 'enA',
         move: { kickBall: { s: 'enF_atk', f: [0, 1, 2], t: [0.4, 0.12, 0.3], act: [], spawn: 'ball', fx: 2 },
                 header: { s: 'enF_atk', f: [3, 4, 5], t: [0.36, 0.34, 0.4], act: [1], dmg: 10, kd: [300, -320], dash: 700, fx: 2 } },
         ai: { reach: 160, far: 640, keep: [300, 470], think: [0.6, 1.4], pick: m => (m.dist > 280 ? 'kickBall' : Math.random() < 0.6 ? 'header' : 'kickBall') } },
    D: { atlas: 'enD', speed: 90, hp: 170, r: 62, score: 1500, armor: 10, name: 'БУМБО', anim: foeAnim('enD'), h: 360, fb: 'enB',
         move: { slam: { s: 'enD_atk', f: [0, 1, 2], t: [0.6, 0.18, 0.45], act: [], shock: 1, fx: 4 },
                 belly: { s: 'enD_atk', f: [3, 4, 5], t: [0.45, 0.3, 0.4], act: [1], dmg: 13, kd: [520, -260], dash: 480, heavy: true, fx: 3, close: true } },
         ai: { reach: 190, far: 560, think: [0.8, 1.6], pick: m => (m.dist > 230 ? 'slam' : Math.random() < 0.7 ? 'belly' : 'slam') } },
    C: { atlas: 'enC', speed: 210, hp: 28, r: 40, score: 300, name: 'КАПИБАРИСТ', anim: foeAnim('enC'), h: 210, fb: 'enA', small: true,
         move: { roll: { s: 'enC_atk', f: [0, 1, 2], t: [0.32, 0.25, 0.45], act: [1, 2], dmg: 8, kd: [260, -300], dash: 820, low: true, fx: 5 },
                 bite: { s: 'enC_atk', f: [3, 4, 5], t: [0.3, 0.26, 0.3], act: [1], dmg: 7, stun: 0.35, push: 60, jump: -620, dash: 420, fx: 1 } },
         ai: { reach: 140, far: 520, think: [0.4, 1.1], pick: m => (m.dist > 220 ? 'roll' : 'bite') } },
    CAP: { atlas: 'boss', speed: 150, hp: 520, r: 64, score: 10000, name: 'КАПИТАН ЮЖНАЯ АМЕРИКА', boss: true, h: 400, fb: 'enB',
           anim: { idle: { s: 'boss_move', f: [0, 1], fps: 2.5 }, walk: { s: 'boss_move', f: [2, 3, 4, 5], fps: 7 }, hurtHi: { s: 'boss_hurt', f: [0] }, hurtLo: { s: 'boss_hurt', f: [1] },
                   fly: { s: 'boss_hurt', f: [2] }, down: { s: 'boss_hurt', f: [3] }, getup: { s: 'boss_hurt', f: [4] }, dizzy: { s: 'boss_hurt', f: [4] }, cry: { s: 'boss_hurt', f: [5] },
                   bare: { s: 'boss_atk', f: [3] }, taunt: { s: 'boss_special', f: [5] } },
           move: { bash: { s: 'boss_atk', f: [0, 1, 5], t: [0.4, 0.2, 0.35], act: [1], dmg: 15, kd: [420, -360], heavy: true, fx: 4, close: true },
                   throwS: { s: 'boss_atk', f: [2, 3], t: [0.45, 0.25], act: [], spawn: 'capShield', fx: 2 },
                   catchS: { s: 'boss_atk', f: [4, 5], t: [0.2, 0.25], act: [] },
                   charge: { s: 'boss_special', f: [0, 1, 1], t: [0.5, 0.4, 0.3], act: [1, 2], dmg: 17, kd: [520, -320], dash: 900, heavy: true, fx: 3, line: 'cap_charge' },
                   leap: { s: 'boss_special', f: [2, 3, 3], t: [0.45, 0.25, 0.4], act: [], jump: -900, dash: 420, slam: 1, fx: 4 },
                   whistle: { s: 'boss_special', f: [4, 4, 5], t: [0.5, 0.5, 0.4], act: [], call: 2, line: 'cap_call' } },
           ai: { reach: 200, far: 900, think: [0.5, 1.2] } },
  };

  // 02.12: сколько кадров в листе (листы роликов Kling — сколько нарезано, столько и играет)
  function sheetLen(at, s) { return A[at] && A[at].sheets[s] ? A[at].sheets[s].length : 0; }
  // кадр удара: фаза j (логический кадр — тайминги и попадание прежние) занимает свою долю кадров листа (seg)
  function segFrame(f, m) {
    const n = sheetLen(f.atlas(), m.s), seg = m.seg, j = clamp(f.fi, 0, seg.length - 1);
    if (!n) return m.f[j];
    const tot = seg.reduce((x, y) => x + y, 0);
    let s0 = 0; for (let q = 0; q < j; q++) s0 += seg[q];
    const a0 = Math.min(n - 1, Math.round(s0 * n / tot)), a1 = Math.max(a0 + 1, Math.round((s0 + seg[j]) * n / tot));
    const p = clamp(f.ft / (m.t[j] || 0.1), 0, 0.999);
    return clamp(a0 + Math.floor(p * (a1 - a0)), 0, n - 1);
  }
  function atlasOf(def) { return A[def.atlas] ? def.atlas : (def.fb && A[def.fb] ? def.fb : def.atlas); }
  function animOf(def, key) {
    const a = def.anim[key] || def.move[key];
    if (!a) return null;
    const at = atlasOf(def);
    if (at === def.atlas) {
      if (has(at, a.s)) return a;
      if (a.alt && has(at, a.alt.s)) return Object.assign({}, a, a.alt);
      const idle = def.anim.idle;
      return Object.assign({}, a, { s: idle.s, f: a.f.map(() => idle.f[0]) });
    }
    // запасной атлас (лист врага ещё не нарисован): берём похожие листы
    const p = at, map = { move: '_move', atk: '_atk', hurt: '_hurt', special: '_atk' };
    const kind = (a.s.match(/_(move|atk|hurt|special)$/) || [])[1] || 'move';
    return Object.assign({}, a, { s: p + map[kind], f: a.f.map(i => clamp(i, 0, 5)) });
  }

  class Fighter {
    constructor(def, x, y, dir, isHero) {
      Object.assign(this, { def, x, y, vx: 0, vy: 0, dir, hero: !!isHero, hp: def.hp, st: 'idle', t: 0, ft: 0, fi: 0,
                            mv: null, hitDone: new Set(), stun: 0, inv: 0, flash: 0, air: false, airUsed: false, dead: false,
                            fade: 1, think: rnd(0.4, 1), spawnT: 0, queued: null, dropT: 0, shield: true, dance: 0, held: null, carry: null });
    }
    get grounded() { return !this.air; }
    // 03.12 (нашла «обезьяна»): номер кадра удара (fi/ft) принадлежит удару — смена состояния его не обнуляет. Раньше апперкот из прыжка:
    // приземление → set('land') → fi=0 → удар заново подбрасывал → бесконечные подскоки, Кэт не слушалась
    set(st) { if (this.st !== st) { this.st = st; this.t = 0; if (!this.mv) { this.ft = 0; this.fi = 0; } } }
    atlas() { return atlasOf(this.def); }
    cur() {
      const def = this.def;
      if (this.mv) { const m = animOf(def, this.mv); return [m.s, m.seg ? segFrame(this, m) : m.f[clamp(this.fi, 0, m.f.length - 1)]]; }
      let st = this.st;
      if (def.boss && !this.shield && (st === 'idle' || st === 'walk')) st = 'bare';
      if (this.hero && this.carry && (st === 'idle' || st === 'walk')) st = 'carry';
      if (this.hero && this.held && st === 'idle') st = 'hold';
      if (this.hero && st === 'block' && equip('block') === 'shieldB') st = 'sblock';
      const a = animOf(def, st) || animOf(def, 'idle');
      const n = a.all ? sheetLen(this.atlas(), a.s) : a.f.length;
      const m = a.pp && n > 2 ? 2 * n - 2 : n;                    // pp: туда и обратно (дыхание без скачка на стыке)
      let k = m > 1 ? Math.floor(this.t * (a.fps || 8)) % m : 0; if (k >= n) k = m - k;
      return [a.s, a.all ? k : a.f[k]];
    }
    fr() { const [s, i] = this.cur(); return frame(this.atlas(), s, i); }
    k() { const a = A[this.atlas()]; if (!a) return 1; let k = a.scale; if (this.def.fb && this.atlas() === this.def.fb) k *= (this.def.h || 300) / (FOES[this.def.fb === 'enA' ? 'A' : 'B'].h); return k; }
    box() {
      const f = this.fr(), k = this.k();
      const hh = this.def.h || 300;
      if (!f) return [this.x - 50, this.y - hh, this.x + 50, this.y];
      let x0 = f.b[0] * k, x1 = f.b[2] * k; const w = x1 - x0; x0 += w * 0.12; x1 -= w * 0.12;
      return this.dir > 0 ? [this.x + x0, this.y + f.b[1] * k, this.x + x1, this.y + f.b[3] * k]
                          : [this.x - x1, this.y + f.b[1] * k, this.x - x0, this.y + f.b[3] * k];
    }
    reach() { const f = this.fr(), k = this.k(); if (!f) return [this.x + this.dir * 110, this.y - (this.def.h || 300) * 0.6]; return [this.x + this.dir * f.r[0] * k, this.y + f.r[1] * k]; }
    start(name) {
      const m = animOf(this.def, name); if (!m) return false;
      if (m.turn) this.dir = -this.dir;
      this.mv = name; this.fi = 0; this.ft = 0; this.hitDone.clear(); this.queued = null; this.multiT = 0;
      if (!m.air) this.vx = 0;
      if (m.line) say(this, m.line);
      if (!(this.hero && kfx(name))) snd('whoosh');
      return true;
    }
    onFrame(m) {
      if (this.fi === 1 && m.dash) this.vx = this.dir * m.dash;
      if (this.fi === 1 && m.rise) { this.vy = m.rise; this.air = true; }
      if (this.fi === 1 && m.jump) { this.vy = m.jump; this.air = true; }
      if (this.fi === 1 && m.dive) { this.vy = 1300; this.vx = this.dir * 260; }
      if (this.fi === 1 && m.spawn) spawnShot(this, m.spawn);
      if (this.fi === 1 && m.shock) shockwave(this, 1);
      if (this.fi === 1 && m.call) { for (let k = 0; k < m.call; k++) spawnFoe('C', true); }
      if (this.fi === 1 && m.throwShield) spawnShot(this, 'heroShield');
      if (this.fi === 2 && m.panther) panther(this);
      if (this.fi === 1 && m.gthrow) groundThrow(this);
      if (this.fi === 1 && m.lift) liftProp(this);
      if (this.fi === 1 && m.toss) tossProp(this);
      if (this.fi === 1 && m.fiesta) fiesta(this);
    }
  }

  // ---------- мир 1: Сан-Капитан (страница комикса) ----------
  // Панель: rect — место на странице; floors — полы в координатах панели; ladders — лестницы; exit — куда ведёт край.
  // Волна — список врагов 'буква[@номер пола]'. Предметы: crate, barrel, ball, coconut, banana, can, coxinha, acai, maracas, coins, rocket.
  const CHAPTERS = {
    1: { name: 'ГЛАВА 1 · САН-КАПИТАН', boss: 'cap', music: 'level', panels: [
      { id: 'street', bg: 'bg_favela', rect: [0, 470, 1280, 720], cap: 'САН-КАПИТАН. НИЖНИЙ ГОРОД. ЗДЕСЬ ГЕРОЕВ ЛЮБЯТ… ПОКА.',
        tip: 'Подходи и бей: P — рука, K — нога. Три руки подряд — «Тройка».', tipT: 'Подходи и бей: РУКА и НОГА. Три РУКИ подряд — «Тройка».',
        props: [['crate', 980], ['banana', 640], ['coxinha', 1150]], waves: [['C', 'C'], ['F']], exit: { r: 'stairs' } },
      { id: 'stairs', bg: 'bg_stairs', rect: [1330, 40, 720, 1080], tall: true, cap: 'ФАВЕЛА. ВВЕРХ ПО ЛЕСТНИЦЕ, ТАМ ШУМНО.',
        tip: 'У лестницы жми ↑ — Кэт полезет наверх. ↓ + прыжок — спрыгнуть с площадки.', tipT: 'У лестницы джойстик вверх — Кэт полезет. Джойстик вниз + ПРЫЖОК — спрыгнуть.',
        floors: [[0, 720, 0.905], [0, 720, 0.50]], ladders: [[0.168, 0.50, 0.905]],   // по картинке bg_stairs: лестница слева, площадка и балкон на 0.50
        props: [['coconut', 330, 0], ['can', 140, 1]], waves: [['C', 'C', 'C'], ['D@1']], exit: { r: 'roofs', rFloor: 1 } },
      { id: 'roofs', bg: 'bg_rooftops', rect: [2100, 40, 1280, 720], cap: 'КРЫШИ. ФАНАТЫ КАПИТАНА НЕ СПЯТ.',
        tip: 'Оглушённого врага хватай: E, потом P — колено, K — бросок. Мяч бей ногой.', tipT: 'Оглушённого врага хватай: ВЗЯТЬ, потом РУКА — колено, НОГА — бросок. Мяч бей НОГОЙ.',
        props: [['ball', 520], ['maracas', 860], ['crate', 1080], ['banana', 300]], waves: [['F', 'F'], ['C', 'D']], exit: { r: 'carnival', drop: true } },
      { id: 'carnival', bg: 'bg_carnival', rect: [2100, 800, 1280, 720], cap: 'ВНИЗ, НА КАРНАВАЛ! ПЛОХОЕ ВРЕМЯ ДЛЯ ДРАКИ. ДЛЯ НИХ.',
        tip: 'Ракету и бочку подними E и брось P. Шкала супер-удара: чем больше делений, тем сильнее супер.', tipT: 'Ракету и бочку: ВЗЯТЬ, потом РУКА — бросок. Чем больше делений шкалы, тем сильнее СУПЕР.',
        props: [['rocket', 420], ['barrel', 980], ['acai', 1180], ['banana', 700], ['coins', 560]], waves: [['A', 'C', 'C'], ['B', 'F']], exit: { r: 'tower' } },
      { id: 'tower', bg: 'bg_boss', rect: [3430, 420, 1280, 720], cap: 'БАШНЯ КАПИТАНА. ВОТ ОН — ГЕРОЙ НАРОДА.', boss: 'CAP',
        tip: 'Щит держит удары спереди: бей снизу (↓+K), в прыжке или со спины. Пока щит летит — Капитан открыт!', tipT: 'Щит держит удары спереди: джойстик вниз + НОГА, в прыжке или со спины. Пока щит летит — Капитан открыт!',
        props: [['coxinha', 160], ['can', 1160]], waves: [] },
    ] },
  };
  const PAGE = { w: 4740, h: 1560 };

  // ---------- состояние игры ----------
  const G = { mode: 'boot', ch: null, P: null, pi: 0, hero: null, foes: [], props: [], shots: [], fx: [], pops: [], balloons: [],
              freeze: 0, shake: 0, score: 0, combo: 0, comboT: 0, chain: [], meter: 0, msg: '', msgT: 0, tipT: 0, cam: { x: 0, y: 0, z: 1 },
              camFrom: null, camT: 1, trans: 0, slow: 0, flash: 0, bossDef: null, endT: 0, dance: 0, lastE: 0, t: 0, comboName: '', comboNameT: 0 };
  const panelOf = i => G.ch.panels[i];
  function floorsOf(p) {
    const [, , w, h] = p.rect;
    if (p.floors) return p.floors.map(([x0, x1, y]) => ({ x0, x1, y: y * h }));
    const f = BG[p.bg] ? BG[p.bg].floor : 0.86;
    return [{ x0: -400, x1: w + 400, y: f * h }];
  }
  function laddersOf(p) { const [, , w, h] = p.rect; return (p.ladders || []).map(([x, y0, y1]) => ({ x: x * w, y0: y0 * h, y1: y1 * h })); }
  function groundAt(f, x, y) {
    let best = null;
    for (const fl of G.floors) {
      if (x < fl.x0 || x > fl.x1) continue;
      if (fl.y < y - 4) continue;                       // пол выше ступней — не наш
      if (f.dropT > 0 && fl === f.dropFloor) continue;
      if (best === null || fl.y < best.y) best = fl;
    }
    return best;
  }

  // ---------- старт главы ----------
  function startChapter(n, fromPanel) {
    G.ch = CHAPTERS[n]; G.chN = n;
    G.score = fromPanel ? (SAVE.cont && SAVE.cont.score) || 0 : 0;
    G.meter = fromPanel ? (SAVE.cont && SAVE.cont.meter) || 0 : 0;
    G.hero = new Fighter(HERO, 0, 0, 1, true);
    if (fromPanel && SAVE.cont && SAVE.cont.hp) G.hero.hp = SAVE.cont.hp;
    G.mode = 'play'; G.t = 0; G.endT = 0; G.combo = 0; G.chain = [];
    enterPanel(fromPanel || 0, null, true);
    music(G.ch.panels[G.pi].boss ? 'boss' : 'level');
    voice(fromPanel ? 'cat_go' : 'cat_start');
    if (!fromPanel) say(G.hero, null, 'Ну что, герои. Доигрались.', 2.6);
  }
  function enterPanel(i, from, instant) {
    G.pi = i; G.P = panelOf(i);
    G.floors = floorsOf(G.P); G.ladders = laddersOf(G.P);
    const h = G.hero, [, , pw, ph] = G.P.rect;
    G.foes = []; G.shots = []; G.fx = []; G.pops = []; G.balloons = G.balloons.filter(b => b.f === h);
    G.props = (G.P.props || []).map(([k, x, fi]) => ({ k, x, y: G.floors[fi || 0] ? G.floors[fi || 0].y : G.floors[0].y, vy: 0, hp: k === 'crate' ? 2 : k === 'barrel' ? 3 : 1, t: rnd(0, 6) }));
    G.wave = 0; G.waveT = 1.0;
    if (from === 'drop') { h.x = 220; h.y = -120; h.vy = 300; h.air = true; h.set('fall'); }
    else if (from === 'left') { h.x = 90; h.y = G.floors[0].y; h.air = false; h.set('idle'); }
    else { h.x = G.P.tall ? 120 : 200; h.y = G.floors[0].y; h.air = false; h.set('idle'); }
    h.vx = 0; h.dir = 1; h.mv = null; h.held = null; h.carry = null;
    G.msg = G.P.cap; G.msgT = 3.4; G.tipT = 9;
    G.bossDef = null;
    if (G.P.boss) {
      const b = new Fighter(FOES[G.P.boss], pw - 280, G.floors[0].y, -1, false);
      b.spawnT = 0.01; b.think = 2.6; b.calls = [0.66, 0.33];
      G.foes.push(b); G.bossDef = b;
      setTimeout(() => { if (G.bossDef === b) { voice('cap_intro'); say(b, null, 'Во имя Южной Америки! Сдавайся, кошечка!', 3); } }, 600);
      setTimeout(() => { if (G.bossDef === b && !b.dead) { voice('cat_next'); say(G.hero, null, 'Кто следующий? Ах да — ты.', 2.2); } }, 3500);
      music('boss');
    }
    if (!instant) { G.camFrom = Object.assign({}, G.cam); G.camT = 0; snd('turn'); } else G.camT = 1;
    SAVE.cont = { ch: G.chN, panel: i, score: G.score, meter: G.meter, hp: Math.max(60, h.hp) }; save();
  }
  function camTarget() {
    const [px, py, pw, ph] = G.P.rect, h = G.hero;
    const z = G.P.tall ? Math.min(1, (W - 260) / pw, H / 760) : Math.min((W - 70) / pw, (H - 50) / ph);
    const vh = H / z;
    let y = py + ph / 2;
    if (ph > vh - 40) y = clamp(py + h.y - 120, py + vh / 2 - 26, py + ph - vh / 2 + 26);
    return { x: px + pw / 2, y, z };
  }

  function spawnFoe(kind, called) {
    const [k, fl] = kind.split('@');
    const def = FOES[k]; if (!def) return;
    const floor = G.floors[+fl || 0] || G.floors[0];
    const [, , pw] = G.P.rect, h = G.hero;
    let x = called ? (Math.random() < 0.5 ? 60 : pw - 60) : clamp(h.x + (Math.random() < 0.6 ? 1 : -1) * rnd(380, 560), 90, pw - 90);
    if (Math.abs(x - h.x) < 220) x = clamp(h.x + 420 * (x > h.x ? 1 : -1), 90, pw - 90);
    x = clamp(x, Math.max(90, floor.x0 + 60), Math.min(pw - 90, floor.x1 - 60));
    const f = new Fighter(def, x, floor.y, x > h.x ? -1 : 1, false);
    f.spawnT = 0.7; f.think = rnd(0.8, 1.4);
    G.foes.push(f);
    for (let n = 0; n < 14; n++) G.fx.push({ k: 'ink', x: x + rnd(-60, 60), y: floor.y - rnd(20, 260), vx: rnd(-200, 200), vy: rnd(-260, 40), t: 0, d: rnd(0.4, 0.8), r: rnd(6, 16) });
    if (k === 'C' && Math.random() < 0.4) voice('capy_squeak');
  }
  const alive = () => G.foes.filter(f => !f.dead);
  function panelClear() { const P = G.P; return G.wave >= (P.waves || []).length && !alive().length; }

  // ---------- реплики-пузыри ----------
  const LINES = { cat_next: 'Кто следующий?', cat_go: 'Дальше!', cat_boring: 'Скукота.', cat_is_all: 'И это всё?', cat_kratos: 'Кратос бы уже закончил.',
                  cat_take: 'Получай!', cat_meow: 'Мяу!', cat_super1: 'Когти!', cat_super2: 'Кошачий вихрь!', cat_super3: 'Чернильная пантера!', cat_hurt: 'Ай!',
                  cat_ko: 'Нет… ещё рано…', cat_win: 'Герои доигрались!', cat_yum: 'Ням.', cat_slip: 'Кто разбросал бананы?!', cat_shield: 'Теперь щит мой.', cat_combo: 'Красиво!',
                  cap_intro: 'Во имя Южной Америки!', cap_shield: 'Мой щит!', cap_call: 'Капибары, ко мне!', cap_charge: 'Вперёд!', cap_hurt: 'Ох!', cap_lose: 'Мама… она забрала мой щит…',
                  fan_goal: 'Гооол!', capy_squeak: 'Капи-капи!' };
  function say(f, id, text, d) {
    if (id) voice(id);
    const t = text || LINES[id]; if (!t || !f) return;
    G.balloons = G.balloons.filter(b => b.f !== f);
    G.balloons.push({ f, text: t, t: 0, d: d || 1.8 });
  }
  let quipT = 6;

  // ---------- ввод ----------
  const K = {}, PR = {}, TAPS = [];
  const keymap = { ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', ArrowUp: 'U', KeyW: 'U', ArrowDown: 'D', KeyS: 'D',
                   Space: 'J', KeyJ: 'P', KeyZ: 'P', KeyK: 'K', KeyX: 'K', KeyL: 'B', KeyC: 'B', KeyI: 'S', KeyU: 'S', KeyV: 'S', KeyE: 'E', KeyF: 'E', Escape: 'ESC', Enter: 'START' };
  addEventListener('keydown', e => {
    const k = keymap[e.code]; if (!k) return;
    if (G.mode === 'play') e.preventDefault();
    if (!K[k]) { PR[k] = true; if (k === 'L' || k === 'R') TAPS.push([k, performance.now()]); }
    K[k] = true; audio();
    if (k === 'ESC' && G.mode === 'play') pause(true);
  });
  addEventListener('keyup', e => { const k = keymap[e.code]; if (k) K[k] = false; });
  const BTN = [ { k: 'P', label: 'РУКА', dx: -205, dy: -78, r: 41 }, { k: 'K', label: 'НОГА', dx: -108, dy: -116, r: 41 },
                { k: 'J', label: 'ПРЫЖОК', dx: -104, dy: -218, r: 35 }, { k: 'B', label: 'БЛОК', dx: -200, dy: -180, r: 33 },
                { k: 'S', label: 'СУПЕР', dx: -296, dy: -70, r: 34 }, { k: 'E', label: 'ВЗЯТЬ', dx: -300, dy: -168, r: 29, ctx: true } ];
  const touches = new Map();
  let stick = null;
  function inset() { return { l: Math.max(22, SW * 0.03), r: SW - Math.max(22, SW * 0.03), b: SH - Math.max(14, SH * 0.03), t: Math.max(12, SH * 0.03) }; }
  const bm = () => Math.min(1.05, Math.max(0.72, SH / 430));
  function btnAt(x, y) {
    const s = inset(), m = bm();
    for (const b of BTN) { if (b.ctx && !ctxReady()) continue; const bx = s.r + b.dx * m, by = s.b + b.dy * m; if (Math.hypot(x - bx, y - by) < b.r * m * 1.25) return b.k; }
    return null;
  }
  window.HB_BTNS = () => { const s = inset(), m = bm(); return BTN.map(b => ({ k: b.k, x: s.r + b.dx * m, y: s.b + b.dy * m, r: b.r * m, on: !b.ctx || ctxReady() })).concat([{ k: 'PAUSE', x: s.r - 35, y: s.t + 30, r: 25, on: true }]); };   // 03.12: для бота-«пальцев»
  function pauseBtnAt(x, y) { const s = inset(); return x > s.r - 70 && y < s.t + 62; }
  function stickDirs() {
    const was = { L: K.L, R: K.R };
    K.L = K.R = K.U = K.D = false;
    if (!stick || stick.dx === undefined) return;
    const dz = 18; if (stick.dx < -dz) K.L = true; if (stick.dx > dz) K.R = true; if (stick.dy < -dz * 1.8) K.U = true; if (stick.dy > dz * 1.8) K.D = true;
    for (const k of ['L', 'R']) if (K[k] && !was[k]) { PR[k] = true; TAPS.push([k, performance.now()]); }
  }
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); audio();
    if (G.mode !== 'play') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pauseBtnAt(e.clientX, e.clientY)) { pause(true); return; }
    const b = btnAt(e.clientX, e.clientY);
    if (b) { touches.set(e.pointerId, { btn: b }); PR[b] = true; K[b] = true; return; }
    if (e.clientX < SW * 0.5) { stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 }; touches.set(e.pointerId, { stick: true }); stickDirs(); }
  }, { passive: false });
  cv.addEventListener('pointermove', e => {
    const t = touches.get(e.pointerId); if (!t) return;
    if (t.stick && stick) { stick.dx = clamp(e.clientX - stick.x0, -70, 70); stick.dy = clamp(e.clientY - stick.y0, -70, 70); stickDirs(); }
    else if (t.btn) { const b = btnAt(e.clientX, e.clientY); if (b !== t.btn) { K[t.btn] = false; if (b) { PR[b] = true; K[b] = true; } t.btn = b; } }
  });
  function up(e) { const t = touches.get(e.pointerId); if (!t) return; if (t.stick) { stick = null; stickDirs(); } else if (t.btn) K[t.btn] = false; touches.delete(e.pointerId); }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  function doubleTap(k) { const now = performance.now(), l = TAPS.filter(([kk, t]) => kk === k && now - t < 320); return l.length >= 2; }

  // ---------- логика героини ----------
  const DT = 1 / 60, GRAV = 2900;
  function nearProp(h, kinds, dist) {
    let best = null, bd = dist || 110;
    for (const p of G.props) { if (!kinds.includes(p.k) || p.held || Math.abs(p.y - h.y) > 40) continue; const d = Math.abs(p.x - h.x); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  function grabbable(h) {
    return alive().find(f => !f.def.boss && !f.def.small !== undefined && Math.abs(f.x - h.x) < 130 && Math.abs(f.y - h.y) < 40 && f.spawnT <= 0 && !f.air &&
                             (f.st === 'dizzy' || f.st === 'hurtHi' || f.st === 'hurtLo' || f.dance > 0));
  }
  function ctxReady() { const h = G.hero; return !!(h && !h.dead && (h.carry || h.held || nearProp(h, ['crate', 'barrel', 'coconut', 'rocket', 'maracas', 'banana']) || grabbable(h))); }
  function nearLadder(h) { return G.ladders.find(l => Math.abs(h.x - l.x) < 46 && h.y >= l.y0 - 6 && h.y <= l.y1 + 6); }

  function heroControl(h, dt) {
    if (h.dead || G.mode !== 'play' || G.camT < 1 || G.endT > 0) return;
    if (h.stun > 0 || ['hurtHi', 'hurtLo', 'fly', 'down', 'getup', 'dizzy'].includes(h.st) && !h.mv) return;
    const pr = k => PR[k], hold = k => K[k];
    const dirIn = (hold('R') ? 1 : 0) - (hold('L') ? 1 : 0);
    // лестница
    if (h.st === 'climb') {
      const l = h.ladder, v = (hold('D') ? 1 : 0) - (hold('U') ? 1 : 0);
      h.vx = 0; h.y += v * 230 * dt; h.climbing = v !== 0;
      if (h.y <= l.y0) { h.y = l.y0; h.set('idle'); h.ladder = null; }
      else if (h.y >= l.y1) { h.y = l.y1; h.set('idle'); h.ladder = null; }
      else if (pr('J')) { h.set('fall'); h.air = true; h.vy = -300; h.vx = dirIn * 220; h.ladder = null; }
      return;
    }
    if (h.mv) {
      const m = animOf(HERO, h.mv);
      if (m.next) { for (const b of ['P', 'K']) if (pr(b) && m.next[b]) h.queued = m.next[b]; }
      if (m.grabbed) { if (pr('P')) h.queued = 'knee'; if (pr('K') || pr('E')) h.queued = 'gthrow'; }
      return;
    }
    // держит врага
    if (h.held) {
      const f = h.held;
      if (f.dead || !G.foes.includes(f)) { h.held = null; return; }
      f.x = h.x + h.dir * 70; f.y = h.y; f.stun = Math.max(f.stun, 0.2); f.vx = 0;
      h.holdT = (h.holdT || 0) + dt;
      if (pr('P')) { h.start('knee'); return; }
      if (pr('K') || pr('E') || h.holdT > 2.2) { if (dirIn) h.dir = dirIn; h.start('gthrow'); return; }
      return;
    }
    if (!h.grounded) {
      if (!h.airUsed && pr('K') && hold('D')) { h.airUsed = true; h.start('star'); }
      else if (!h.airUsed && pr('K')) { h.airUsed = true; h.start('airK'); }
      else if (!h.airUsed && pr('P')) { h.airUsed = true; h.start('airP'); }
      return;
    }
    if (h.st === 'prep' || h.st === 'land') return;
    // несёт предмет
    if (h.carry) {
      if (pr('P') || pr('E') || pr('K')) { if (dirIn) h.dir = dirIn; h.start('toss'); return; }
      if (dirIn) { h.dir = dirIn; h.vx = dirIn * HERO.speed * 0.7; h.set('walk'); } else { h.vx = 0; h.set('idle'); }
      return;
    }
    if (pr('S') && G.meter >= 1) {
      const lvl = Math.floor(G.meter); G.meter -= lvl;
      if (dirIn) h.dir = dirIn;
      const name = lvl >= 3 ? 'panther' : lvl === 2 ? 'tornado' : equip('sup') === 'shieldS' ? 'sthrow' : 'claws';
      h.start(name); snd('super'); G.shake = 0.3; G.flash = 0.5; G.superLvl = lvl; G.superT = 1.1;
      voice(lvl >= 3 ? 'cat_super3' : lvl === 2 ? 'cat_super2' : 'cat_super1');
      say(h, null, LINES[lvl >= 3 ? 'cat_super3' : lvl === 2 ? 'cat_super2' : 'cat_super1'], 1.2);
      return;
    }
    if (pr('E')) {
      const g = grabbable(h);
      if (g) { h.held = g; h.holdT = 0; g.mv = null; g.dir = -h.dir; g.set('hurtHi'); g.stun = 2.5; g.dance = 0; h.dir = g.x > h.x ? 1 : -1; snd('pick'); return; }
      const p = nearProp(h, ['crate', 'barrel', 'coconut', 'rocket', 'maracas', 'banana']);
      if (p) { h.dir = p.x > h.x ? 1 : -1; h.pickTarget = p; h.start(p.k === 'maracas' ? 'shake' : 'lift'); return; }
    }
    if (pr('P')) {
      if (dirIn) h.dir = dirIn;
      if (dirIn && doubleTap(dirIn > 0 ? 'R' : 'L')) { h.start('dashP'); TAPS.length = 0; return; }
      h.start(hold('D') ? 'lowP' : hold('U') ? 'upper' : 'jab'); return;
    }
    if (pr('K')) {
      const ball = nearProp(h, ['ball'], 120);
      if (ball && !hold('D')) { kickBall(h, ball); h.start('kick'); return; }
      if (dirIn && dirIn !== h.dir) { h.start('back'); return; }
      if (dirIn) h.dir = dirIn;
      h.start(hold('D') ? 'sweep' : 'kick'); return;
    }
    const lad = nearLadder(h);
    if (lad && ((hold('U') && h.y > lad.y0 + 10) || (hold('D') && h.y < lad.y1 - 10 && Math.abs(h.y - lad.y0) < 10))) {
      h.set('climb'); h.ladder = lad; h.x = lad.x; h.vx = 0; return;
    }
    if (pr('J')) {
      if (hold('D')) { const g = groundAt(h, h.x, h.y); if (g && g !== G.floors[0] && G.floors.indexOf(g) > 0) { h.dropT = 0.35; h.dropFloor = g; h.air = true; h.vy = 80; h.set('fall'); return; } }
      h.set('prep'); h.jdir = dirIn; return;
    }
    if (hold('B')) { h.set(hold('D') ? 'cblock' : 'block'); if (!h.blockT0 || h.st !== 'block' && h.st !== 'cblock') h.blockT0 = G.t; h.vx = 0; return; }
    h.blockT0 = 0;
    if (hold('D')) { h.set('crouch'); h.vx = 0; return; }
    if (dirIn) { h.dir = dirIn; h.vx = dirIn * HERO.speed; h.set('walk'); } else { h.vx = 0; if (h.st !== 'taunt' || h.t > 1.5) h.set('idle'); }
  }

  // ---------- ИИ ----------
  function foeAI(f, dt) {
    const h = G.hero;
    if (f.dead || f.spawnT > 0 || f.mv || f.stun > 0 || f.dance > 0 || ['hurtHi', 'hurtLo', 'fly', 'down', 'getup', 'dizzy', 'cry'].includes(f.st)) return;
    if (G.endT > 0) { f.vx = 0; f.set('idle'); return; }
    if (h.dead) { f.vx = 0; f.set('idle'); return; }
    const sameFloor = Math.abs(h.y - f.y) < 60;
    const dist = Math.abs(h.x - f.x), ai = f.def.ai;
    f.dir = h.x > f.x ? 1 : -1;
    f.think -= dt;
    if (f.def.boss) return bossAI(f, dt, dist);
    if (!sameFloor) { f.vx = 0; f.set('idle'); return; }
    const near = alive().filter(o => !o.def.boss).sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x));
    const rank = near.indexOf(f);
    const keep = ai.keep;
    const want = keep ? (dist < keep[0] ? keep[0] : dist > keep[1] ? keep[1] : dist) : rank === 0 ? ai.reach * 0.9 : ai.reach + 120 + rank * 60;
    if (f.think <= 0 && (rank <= 1 || keep) && dist < ai.far) {
      const name = ai.pick({ dist });
      const m = f.def.move[name];
      if (!m.close || dist < ai.reach * 1.1) { f.vx = 0; f.start(name); f.think = rnd(...ai.think) * (rank ? 1.5 : 1); return; }
    }
    if (dist > want + 25) { f.vx = f.dir * f.def.speed; f.set('walk'); }
    else if (dist < want - 50) { f.vx = -f.dir * f.def.speed * 0.6; f.set('walk'); }
    else { f.vx = 0; f.set('idle'); }
  }
  function bossAI(b, dt, dist) {
    const h = G.hero;
    if (b.waitShield) { b.vx = 0; b.set('idle'); return; }
    for (const th of b.calls) if (b.hp / b.def.hp < th) { b.calls = b.calls.filter(x => x !== th); b.start('whistle'); b.think = 1.2; return; }
    if (b.think <= 0) {
      let name;
      if (dist < 230) name = Math.random() < 0.65 ? 'bash' : 'leap';
      else if (dist < 560) name = pick(['throwS', 'throwS', 'charge', 'leap']);
      else name = pick(['throwS', 'charge']);
      if (b.hp / b.def.hp < 0.4 && Math.random() < 0.3) name = 'leap';
      b.start(name); b.think = rnd(...b.def.ai.think) * (b.hp / b.def.hp < 0.4 ? 0.7 : 1);
      return;
    }
    const want = 260;
    if (dist > want + 30) { b.vx = b.dir * b.def.speed; b.set('walk'); }
    else if (dist < 150) { b.vx = -b.dir * b.def.speed * 0.5; b.set('walk'); }
    else { b.vx = 0; b.set('idle'); }
  }

  // ---------- шаг бойца ----------
  function stepFighter(f, dt) {
    f.t += dt;
    if (f.hero && !f.mv && f.st === 'walk' && f.grounded) {      // 02.12: шаги из ролика Kling — когда нога встаёт на землю
      const a = animOf(f.def, 'walk'), n = a.all ? sheetLen(f.atlas(), a.s) : 0;
      if (n && a.steps) {
        const k = Math.floor(f.t * (a.fps || 8)) % n;
        if (k !== f.stepK && a.steps.some(q => Math.round(q * n) % n === k)) kfx('step', 0.45);
        f.stepK = k;
      }
    } f.inv = Math.max(0, f.inv - dt); f.flash = Math.max(0, f.flash - dt * 4); f.dropT = Math.max(0, f.dropT - dt);
    if (f.spawnT > 0) { f.spawnT -= dt; return; }
    if (f.dance > 0) { f.dance -= dt; f.vx = 0; f.set('dance'); if (f.dance <= 0) f.set('idle'); }
    if (f.stun > 0) { f.stun -= dt; if (f.stun <= 0 && (f.st === 'hurtHi' || f.st === 'hurtLo')) f.set(Math.random() < 0.25 && !f.hero ? 'dizzy' : 'idle'), f.st === 'dizzy' && (f.stun = 1.1); }
    if (f.st === 'climb') return;
    if (f.mv) {
      const m = animOf(f.def, f.mv);
      f.ft += dt;
      const dur = m.t[clamp(f.fi, 0, m.t.length - 1)];
      if (m.air && f.fi === 1 && f.air && m.t[1] > 0.3) { /* удар в прыжке держится до земли */ }
      else if (f.ft >= dur) {
        f.ft -= dur; f.fi++;
        if (m.multi) f.hitDone.clear();
        if (f.queued && f.fi > Math.max(-1, ...m.act)) { const q = f.queued; f.mv = null; f.start(q); return; }
        if (f.fi < m.f.length) f.onFrame(m);
        if (f.fi >= m.f.length) {
          f.mv = null; f.hitDone.clear();
          if (f.queued) { const q = f.queued; f.start(q); }
          else f.set(m.crouch && f.hero && K.D ? 'crouch' : f.def.boss && f.waitShield ? 'idle' : 'idle');
        }
      }
      if (f.mv && m.dash && f.fi >= 2) f.vx *= 0.82;
      if (f.mv && m.act.includes(f.fi)) attack(f, m);
    }
    if (f.st === 'prep') { f.vx = 0; if (f.t > 0.07) { f.vy = -HERO.jumpV; f.vx = (f.jdir || 0) * HERO.speed * 1.15; f.air = true; f.airUsed = false; f.set('rise'); snd('jump'); } }
    if (f.st === 'land' && f.t > 0.1) f.set('idle');
    if (f.st === 'down' && f.t > (f.dead ? 99 : 0.65)) { f.set('getup'); f.inv = 0.6; }
    if (f.st === 'getup' && f.t > 0.42) { f.set(f.hero ? 'idle' : (Math.random() < 0.3 ? 'dizzy' : 'idle')); if (f.st === 'dizzy') f.stun = 0.9; }
    if (f.st === 'dizzy' && f.stun <= 0 && f.dance <= 0) f.set('idle');
    // физика: полы панели
    const [, , pw] = G.P.rect;
    if (f.held && f.hero) {} // держит — стоит
    const g = groundAt(f, f.x, f.y);
    if (!f.air && (!g || g.y > f.y + 2)) { f.air = true; f.vy = Math.max(f.vy, 0); }
    if (f.air) {
      f.vy += GRAV * dt; const ny = f.y + f.vy * dt; f.x += f.vx * dt;
      if (!f.mv && f.st !== 'fly' && f.hero) f.set(f.vy < -250 ? 'rise' : f.vy < 150 ? 'peak' : 'fall');
      const gg = groundAt(f, f.x, f.y);
      if (gg && f.vy >= 0 && ny >= gg.y) {
        f.y = gg.y; f.vy = 0; f.air = false;
        if (f.st === 'fly') { f.set('down'); f.vx = 0; G.shake = Math.max(G.shake, 0.12); snd('land'); dust(f.x, f.y, 10); if (f.thrown) { f.thrown = false; } }
        else if (f.mv && animOf(f.def, f.mv).air) { f.mv = null; f.set('land'); f.vx = 0; dust(f.x, f.y, 6); snd('land'); if (f.hero && f.lastAir === 'star') shockwave(f, 0.6); }
        else if (f.mv && (animOf(f.def, f.mv).slam)) { shockwave(f, 2); G.shake = 0.35; f.vx = 0; }
        else if (f.hero) { f.set('land'); f.vx = 0; dust(f.x, f.y, 5); snd('land'); }
        else f.vx = 0;
      } else f.y = ny;
      if (f.y > G.P.rect[3] + 200) { f.y = G.floors[0].y; f.air = false; f.vy = 0; }        // упал за край — вернуть
    } else {
      f.x += f.vx * dt;
      if (['hurtHi', 'hurtLo'].includes(f.st)) f.vx *= 0.86;
      if (f.mv && f.hero) f.lastAir = null;
    }
    if (f.hero && f.mv) f.lastAir = f.mv;
    // банановая кожура
    if (!f.air && !f.mv && Math.abs(f.vx) > 40) {
      const b = G.props.find(p => p.k === 'banana' && !p.held && Math.abs(p.x - f.x) < 34 && Math.abs(p.y - f.y) < 20);
      if (b && !(f.def.boss && Math.random() < 0.5)) { G.props = G.props.filter(p => p !== b); slip(f); }
    }
    const exit = G.P.exit || {};
    const canLeave = f.hero && panelClear() && G.mode === 'play';
    const left = 40, right = pw - 40;
    if (canLeave && exit.r && f.x > pw - 60 && (exit.rFloor === undefined || Math.abs(f.y - G.floors[exit.rFloor].y) < 20)) {
      const to = G.ch.panels.findIndex(p => p.id === exit.r); if (to >= 0) { enterPanel(to, exit.drop ? 'drop' : 'left'); return; }
    }
    f.x = clamp(f.x, left, right);
  }
  function slip(f) {
    f.mv = null; f.vx = f.dir * 260; f.vy = -520; f.air = true; f.set('fly'); f.stun = 0; f.hp -= f.hero ? 4 : 8; snd('slip');
    G.pops.push({ text: 'ШЛЁП!', x: f.x, y: f.y - 200, t: 0, rot: rnd(-0.3, 0.3) });
    if (f.hero) say(f, 'cat_slip'); else if (Math.random() < 0.5) setTimeout(() => say(G.hero, 'cat_boring'), 600);
    if (f.hp <= 0 && !f.hero) killFoe(f);
  }

  // ---------- удары ----------
  function attack(f, m) {
    if (m.radius) {            // вихрь: всё вокруг
      for (const o of alive()) { if (f.hitDone.has(o) || o.spawnT > 0 || o.inv > 0 || o === f) continue; if (Math.abs(o.x - f.x) < m.radius && Math.abs(o.y - f.y) < 140) { f.hitDone.add(o); const last = f.fi >= 6; hit(f, o, Object.assign({}, m, last ? { kd: [380, -700] } : { stun: 0.4, push: 10 }), o.x, o.y - 160); } }
      return;
    }
    const [hx, hy] = f.reach(), r = f.def.r * (m.sup ? 1.6 : 1);
    const targets = f.hero ? alive().filter(o => o.spawnT <= 0) : [G.hero];
    for (const o of targets) {
      if (f.hitDone.has(o) || o.inv > 0 || o.st === 'down' || o.st === 'getup' || o.held && !m.grabbed) continue;
      if (m.grabbed && o !== f.held) continue;
      const [x0, y0, x1, y1] = o.box();
      const nx = clamp(hx, x0, x1), ny = clamp(hy, y0, y1);
      if ((hx - nx) ** 2 + (hy - ny) ** 2 > r * r) continue;
      f.hitDone.add(o);
      hit(f, o, m, (hx + nx) / 2, (hy + ny) / 2);
    }
    if (f.hero) for (const p of G.props) {     // ящики и бочки ломаются от ударов
      if (f.hitDone.has(p) || p.held || !['crate', 'barrel'].includes(p.k)) continue;
      if (Math.abs(hx - p.x) < 70 + r && hy > p.y - 140 && hy < p.y + 20) { f.hitDone.add(p); p.hp--; land(f, m, p.x, p.y - 60, false); if (p.hp <= 0) breakProp(p); else p.shake = 0.25; }
    }
  }
  function land(f, m, x, y, blocked, txt) {
    G.freeze = blocked ? 0.04 : m.heavy ? 0.11 : 0.065;
    G.shake = Math.max(G.shake, blocked ? 0.06 : m.heavy ? 0.22 : 0.1);
    snd(blocked === 'clang' ? 'clang' : blocked ? 'block' : m.heavy ? 'heavy' : 'hit');
    if (!blocked && (m.heavy || Math.random() < 0.6)) {
      const n = A.sfx && A.sfx.sheets.sfx ? A.sfx.sheets.sfx.length : 0;
      if (n) G.pops.push({ i: (Math.min(n - 1, m.fx || 0) + (m.heavy ? 0 : Math.floor(Math.random() * 2))) % n, x: x + rnd(-30, 30), y: y - rnd(40, 90), t: 0, rot: rnd(-0.3, 0.3) });
    }
    if (txt) G.pops.push({ text: txt, x, y: y - 80, t: 0, rot: rnd(-0.2, 0.2) });
    for (let k = 0; k < (blocked ? 6 : 12); k++) { const a = rnd(0, Math.PI * 2), s = rnd(240, 620); G.fx.push({ k: blocked ? 'spark2' : 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, d: rnd(0.12, 0.25), r: rnd(3, 6) }); }
    G.fx.push({ k: 'ring', x, y, t: 0, d: 0.18, r: m.heavy ? 90 : 55 });
  }
  function hit(f, o, m, x, y) {
    // 03.12 (нашла «обезьяна с пальцами»): удар по Кэт на лестнице снимал лазание, но не включал падение — висела посреди лестницы
    if (o.st === 'climb' || o.ladder) { o.ladder = null; o.climbing = false; if (!groundAt(o, o.x, o.y) || Math.min(...G.floors.map(fl => Math.abs(fl.y - o.y))) > 8) { o.air = true; o.vy = Math.max(o.vy || 0, 0); } }
    // блок героини
    const front = o.dir === -f.dir;
    if (o.hero && (o.st === 'block' || o.st === 'cblock' || o.st === 'sblock') && front) {
      const shield = equip('block') === 'shieldB';
      if (shield || !(m.low && o.st === 'block')) {
        if (shield && o.blockT0 && G.t - o.blockT0 < 0.18 && !f.def.boss) { f.mv = null; f.set('dizzy'); f.stun = 1.4; land(f, m, x, y, 'clang', 'ПАРИРОВАНИЕ!'); G.meter = Math.min(3, G.meter + 0.2); return; }
        o.hp -= Math.ceil((m.dmg || 0) * (shield ? 0.03 : 0.1)); o.vx = f.dir * (shield ? 80 : 140); land(f, m, x, y, shield ? 'clang' : true);
        G.meter = Math.min(3, G.meter + 0.04); return;
      }
    }
    // щит Капитана: держит удары спереди, кроме низких, в прыжке и супер-ударов
    if (o.def.boss && o.shield && front && !m.low && !m.air && !m.sup && !['hurtHi', 'hurtLo', 'fly', 'down', 'dizzy'].includes(o.st) && !(o.mv && o.def.move[o.mv] && o.def.move[o.mv].dash)) {
      land(f, m, x, y, 'clang', 'ЩИТ!'); f.vx = -f.dir * 160;
      if (!G.shieldHint) { G.shieldHint = 1; G.msg = 'ЩИТ! БЕЙ СНИЗУ (↓+K), В ПРЫЖКЕ ИЛИ СО СПИНЫ'; G.msgT = 3; }
      return;
    }
    // броня громил: лёгкий удар посреди замаха не сбивает
    let dmg = m.dmg || 0;
    if (o.def.boss && m.sup) dmg *= 0.75;
    o.hp -= dmg; o.flash = 1;
    land(f, m, x, y, false);
    if (f.hero) {
      G.score += 100 + 20 * G.combo; G.combo++; G.comboT = 1.4; G.meter = Math.min(3, G.meter + (m.sup ? 0 : 0.075));
      if (!m.sup) { G.chain.push(f.mv || ''); G.chain = G.chain.slice(-6); checkCombo(); }
      if (Math.random() < 0.07) say(f, pick(['cat_take', 'cat_meow']));
    } else { G.meter = Math.min(3, G.meter + 0.05); if (o.hero && Math.random() < 0.35) say(o, 'cat_hurt'); }
    if (o.def.boss && Math.random() < 0.25) say(o, 'cap_hurt');
    const armored = !o.hero && o.def.armor && o.mv && dmg < o.def.armor && o.hp > 0;
    if (armored) return;
    if (o.def.boss && o.mv && o.hp > 0 && !m.kd && !m.sup) return;          // Капитан не прерывается лёгкими ударами
    o.mv = null; o.queued = null; o.dir = -f.dir;
    if (o.held && f.hero && m.grabbed) { o.stun = 1; return; }
    if (o.hp <= 0 || m.kd) {
      const kd = m.kd || [320, -420];
      o.vx = f.dir * kd[0] * (o.def.boss ? 0.6 : 1); o.vy = kd[1] * (o.def.boss ? 0.7 : 1); o.air = true; o.y -= 1; o.set('fly'); o.stun = 0;
      if (f.hero && f.held === o) f.held = null;
      if (o.hp <= 0) { if (o.hero) heroKO(); else killFoe(o); }
    } else {
      o.set(y > o.y - 140 ? 'hurtLo' : 'hurtHi'); o.stun = m.stun || 0.3; o.vx = f.dir * (m.push || 50) * 3.2;
      if (o.air) { o.set('fly'); o.vy = -200; }
    }
  }
  function checkCombo() {
    for (const c of COMBOS) {
      const n = c.seq.length; if (G.chain.length < n) continue;
      if (c.seq.every((s, i) => G.chain[G.chain.length - n + i] === s)) {
        G.comboName = c.name; G.comboNameT = 1.6; G.meter = Math.min(3, G.meter + c.bonus); G.score += 500 * n; G.chain = [];
        if (Math.random() < 0.4) say(G.hero, 'cat_combo');
        return;
      }
    }
  }
  function killFoe(o) {
    o.dead = true; o.hp = 0; G.score += o.def.score; snd('ko');
    if (o.def.boss) bossDown(o);
    else if (Math.random() < 0.3) setTimeout(() => G.mode === 'play' && !G.hero.dead && say(G.hero, pick(['cat_boring', 'cat_is_all', 'cat_next', 'cat_kratos'])), 400);
    if (!o.def.boss && Math.random() < 0.22) dropItem(o.x, o.y, pick(['coxinha', 'can', 'coins', 'coins', 'banana']));
  }
  function heroKO() {
    const h = G.hero; h.dead = true; snd('ko'); voice('cat_ko');
    G.mode = 'over'; G.endT = 0; G.overT = 0;
  }
  function dust(x, y, n) { for (let k = 0; k < n; k++) G.fx.push({ k: 'dust', x: x + rnd(-40, 40), y: y - 4, vx: rnd(-120, 120), vy: rnd(-90, -20), t: 0, d: rnd(0.3, 0.5), r: rnd(8, 16) }); }

  // ---------- снаряды и предметы ----------
  const PROP_I = { crate: 0, barrel: 1, ball: 2, coconut: 3, banana: 4, can: 5, coxinha: 6, acai: 7, maracas: 8, coins: 9, shield: 10, rocket: 11 };
  function spawnShot(f, kind) {
    const [hx, hy] = f.reach();
    if (kind === 'ball') { G.shots.push({ k: 'ball', x: f.x + f.dir * 70, y: f.y - 40, vx: f.dir * 820, vy: -260, own: f, dmg: 9, stun: 0.4, bounce: 2, t: 0, rot: 0, r: 26 }); if (Math.random() < 0.3) say(f, 'fan_goal'); }
    else if (kind === 'capShield') { f.shield = false; f.waitShield = true; G.shots.push({ k: 'shield', x: hx, y: f.y - 210, vx: f.dir * 900, vy: 0, own: f, dmg: 13, kd: [300, -330], t: 0, rot: 0, ret: 0, max: 0.75, r: 52, boom: true }); }
    else if (kind === 'heroShield') G.shots.push({ k: 'shield', x: hx, y: f.y - 170, vx: f.dir * 1100, vy: 0, own: f, dmg: 24, kd: [360, -420], t: 0, rot: 0, ret: 0, max: 0.6, r: 56, boom: true, pierce: true, hero: true });
  }
  function shockwave(f, power) {
    for (const d of [-1, 1]) G.shots.push({ k: 'wave', x: f.x + d * 60, y: f.y, vx: d * 640, vy: 0, own: f, dmg: 9 + 3 * power, kd: [220, -380], t: 0, d: 0.75, r: 40, ground: true, hero: f.hero });
    snd('boom'); G.shake = Math.max(G.shake, 0.25); dust(f.x, f.y, 14);
  }
  function panther(h) {
    G.shots.push({ k: 'panther', x: h.x - h.dir * 120, y: h.y, vx: h.dir * 1500, vy: 0, own: h, dmg: 60, kd: [600, -700], t: 0, d: 1.25, r: 200, pierce: true, hero: true });
    G.flash = 0.9; G.shake = 0.5; snd('boom');
  }
  function kickBall(h, ball) {
    G.props = G.props.filter(p => p !== ball);
    G.shots.push({ k: 'ball', x: ball.x, y: ball.y - 40, vx: h.dir * 1000, vy: -300, own: h, dmg: 12, kd: [260, -300], bounce: 3, t: 0, rot: 0, r: 26, hero: true });
  }
  function liftProp(h) {
    const p = h.pickTarget; h.pickTarget = null;
    if (!p || !G.props.includes(p)) return;
    G.props = G.props.filter(q => q !== p); h.carry = p; snd('pick');
  }
  function tossProp(h) {
    const p = h.carry; h.carry = null; if (!p) return;
    const heavy = p.k === 'barrel' || p.k === 'crate';
    G.shots.push({ k: 'prop', p, x: h.x + h.dir * 40, y: h.y - 290, vx: h.dir * (heavy ? 820 : 1000), vy: heavy ? -260 : -360, own: h, dmg: p.k === 'barrel' ? 22 : p.k === 'crate' ? 16 : p.k === 'rocket' ? 30 : 10,
                   kd: [380, -420], t: 0, rot: 0, r: heavy ? 70 : 40, hero: true, grav: 1, explode: p.k === 'rocket', fly: p.k === 'rocket' });
  }
  function groundThrow(h) {
    const f = h.held; h.held = null; if (!f) return;
    f.dir = h.dir; f.x = h.x + h.dir * 40; f.vx = -h.dir * 0 + h.dir * 520; f.vy = -560; f.air = true; f.set('fly'); f.thrown = true; f.stun = 0;
    f.hp -= 14; f.flash = 1; G.score += 400; G.chain.push('gthrow'); checkCombo(); land(h, { heavy: true, fx: 3 }, f.x, f.y - 150, false);
    if (f.hp <= 0) killFoe(f);
    // брошенный сбивает других
    for (const o of alive()) if (o !== f && Math.abs(o.x - (f.x + h.dir * 120)) < 160 && Math.abs(o.y - f.y) < 60) { o.hp -= 10; o.vx = h.dir * 360; o.vy = -420; o.air = true; o.set('fly'); if (o.hp <= 0) killFoe(o); }
  }
  function fiesta(h) {
    const p = h.pickTarget; h.pickTarget = null;
    if (p) G.props = G.props.filter(q => q !== p);
    G.pops.push({ text: 'ФИЕСТА!', x: h.x, y: h.y - 340, t: 0, rot: -0.1, big: true });
    for (const f of alive()) if (!f.def.boss && Math.abs(f.y - h.y) < 300) { f.mv = null; f.vx = 0; f.dance = 3.5; }
    voice('cat_meow'); say(h, null, 'Танцуют все!', 1.6);
    G.dance = 3.5;
  }
  function breakProp(p) {
    G.props = G.props.filter(q => q !== p); snd('break');
    for (let k = 0; k < 14; k++) G.fx.push({ k: 'chip', x: p.x + rnd(-40, 40), y: p.y - rnd(20, 100), vx: rnd(-320, 320), vy: rnd(-520, -120), t: 0, d: rnd(0.5, 0.9), r: rnd(6, 14), c: p.k === 'barrel' ? '#7a5a3a' : '#c48a4a' });
    if (p.k === 'crate') dropItem(p.x, p.y, pick(['coxinha', 'can', 'coins', 'acai', 'banana', 'coins']));
    G.score += 150;
  }
  function dropItem(x, y, k) { G.props.push({ k, x, y, vy: -380, hop: 1, hp: 1, t: 0 }); }
  function pickups(h) {
    for (const p of G.props) {
      if (p.held || Math.abs(p.x - h.x) > 70 || Math.abs(p.y - h.y) > 60) continue;
      if (p.k === 'coxinha') { h.hp = Math.min(HERO.hp, h.hp + 25); say(h, 'cat_yum'); snd('eat'); G.pops.push({ text: '+25', x: p.x, y: p.y - 120, t: 0, rot: 0 }); }
      else if (p.k === 'acai') { h.hp = Math.min(HERO.hp, h.hp + 60); say(h, 'cat_yum'); snd('eat'); G.pops.push({ text: '+60', x: p.x, y: p.y - 120, t: 0, rot: 0 }); }
      else if (p.k === 'can') { G.meter = Math.min(3, G.meter + 1); snd('super'); G.pops.push({ text: 'ГУАРАНА! +СУПЕР', x: p.x, y: p.y - 140, t: 0, rot: 0 }); }
      else if (p.k === 'coins') { G.score += 1000; snd('coin'); G.pops.push({ text: '+1000', x: p.x, y: p.y - 120, t: 0, rot: 0 }); }
      else continue;
      p.gone = true;
    }
    G.props = G.props.filter(p => !p.gone);
  }
  function stepShots(dt) {
    const h = G.hero;
    for (const s of G.shots) {
      s.t += dt; s.rot += dt * 14;
      if (s.k === 'shield') {
        if (!s.ret && s.t > s.max) s.ret = 1;
        if (s.ret) { const o = s.own, tx = o.x, ty = o.y - (o.hero ? 170 : 210), dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy); const sp = 1150; s.vx = dx / d * sp; s.vy = dy / d * sp;
          if (d < 50 || o.dead) { s.done = true; if (!o.hero) { o.shield = true; o.waitShield = false; if (!o.dead) { o.mv = null; o.start('catchS'); } } else snd('pick'); } }
      }
      if (s.grav) s.vy += GRAV * 0.6 * dt;
      if (s.k === 'ball') { s.vy += GRAV * 0.55 * dt; const g = groundAt(s, s.x, s.y); if (g && s.y >= g.y - s.r && s.vy > 0) { s.y = g.y - s.r; s.vy *= -0.6; s.vx *= 0.8; if (--s.bounce < 0) s.done = true; } }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.d && s.t > s.d) s.done = true;
      const [, , pw, ph] = G.P.rect;
      if (s.x < -200 || s.x > pw + 200 || s.y > ph + 200) { if (s.k === 'shield') { s.ret = 1; s.x = clamp(s.x, -150, pw + 150); } else s.done = true; }
      if (s.k === 'prop') { const g = groundAt(s, s.x, s.y - 1); if (g && s.y >= g.y && s.vy > 0) { s.done = true; if (s.explode) explode(s); else { snd('break'); for (let k = 0; k < 10; k++) G.fx.push({ k: 'chip', x: s.x + rnd(-30, 30), y: g.y - rnd(10, 60), vx: rnd(-300, 300), vy: rnd(-420, -100), t: 0, d: rnd(0.5, 0.8), r: rnd(6, 12), c: '#b07a40' }); } } }
      if (s.done) continue;
      // попадания
      const targets = s.hero ? alive().filter(o => o.spawnT <= 0) : [h];
      s.hitSet = s.hitSet || new Set();
      for (const o of targets) {
        if (s.hitSet.has(o) || o.inv > 0 || o.st === 'down' || o.dead) continue;
        const [x0, y0, x1, y1] = o.box();
        if (s.ground) { if (o.air || Math.abs(o.x - s.x) > 50 || Math.abs(o.y - s.y) > 30) continue; }
        else { const nx = clamp(s.x, x0, x1), ny = clamp(s.y, y0, y1); if ((s.x - nx) ** 2 + (s.y - ny) ** 2 > s.r * s.r) continue; }
        s.hitSet.add(o);
        // героиня со щитом отбивает снаряд назад
        if (o.hero && (o.st === 'block' || o.st === 'sblock') && equip('block') === 'shieldB' && s.k !== 'wave' && s.k !== 'shield') {
          s.vx = -s.vx * 1.1; s.vy = -Math.abs(s.vy) - 200; s.hero = true; s.own = o; s.hitSet.clear(); land(o, { heavy: false }, s.x, s.y, 'clang', 'ОТБИТО!'); continue;
        }
        const m = { dmg: s.dmg, kd: s.kd, stun: s.stun, push: 80, heavy: s.k !== 'ball', fx: 3, sup: s.k === 'panther', air: true, low: s.ground };
        const fake = { dir: s.vx >= 0 ? 1 : -1, hero: !!s.hero, def: { r: 40 }, mv: null, hitDone: new Set(), held: null };
        hit(fake, o, m, s.x, s.y);
        if (s.explode) { explode(s); s.done = true; break; }
        if (!s.pierce && s.k !== 'shield' && s.k !== 'wave') { s.done = true; break; }
      }
    }
    G.shots = G.shots.filter(s => !s.done);
  }
  function explode(s) {
    snd('boom'); G.shake = 0.45; G.flash = 0.4;
    G.pops.push({ text: 'БА-БАХ!', x: s.x, y: s.y - 120, t: 0, rot: rnd(-0.2, 0.2), big: true });
    for (let k = 0; k < 26; k++) { const a = rnd(0, 6.3), v = rnd(200, 700); G.fx.push({ k: 'spark', x: s.x, y: s.y - 40, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, d: rnd(0.2, 0.5), r: rnd(4, 9) }); }
    G.fx.push({ k: 'ring', x: s.x, y: s.y - 40, t: 0, d: 0.35, r: 200 });
    for (const o of alive()) if (Math.hypot(o.x - s.x, (o.y - 120) - s.y) < 230) hit({ dir: o.x > s.x ? 1 : -1, hero: true, def: { r: 40 }, hitDone: new Set() }, o, { dmg: 30, kd: [420, -620], heavy: true, fx: 4, sup: true }, o.x, o.y - 150);
  }

  // ---------- босс повержен ----------
  function bossDown(b) {
    G.slow = 2.2; G.flash = 0.8; G.endT = 0.01;
    for (const f of alive()) if (f !== b) { f.dead = true; f.set('fly'); f.vy = -500; f.air = true; }
    setTimeout(() => { b.dead = true; b.st = 'cry'; b.t = 0; b.air = false; b.vx = 0; b.y = G.floors[0].y; voice('cap_lose'); say(b, null, LINES.cap_lose, 3.5); }, 900);
    setTimeout(() => { if (G.mode === 'play') { G.hero.mv = null; G.hero.vx = 0; G.hero.set('win'); voice('cat_shield'); say(G.hero, null, 'Теперь щит мой. Герои доигрались!', 3); } }, 4200);
    setTimeout(() => { if (G.mode === 'play') chapterWon(); }, 7600);
  }
  function chapterWon() {
    G.mode = 'won';
    const first = !SAVE.won.cap;
    SAVE.won.cap = true; SAVE.cont = null; SAVE.best = Math.max(SAVE.best || 0, G.score);
    if (first) { SAVE.equip.block = 'shieldB'; }
    save();
    $('rsTitle').textContent = 'ГЛАВА 1 ПРОЙДЕНА!';
    $('rsBody').innerHTML = `Капитан Южная Америка повержен и плачет.<br>Очки: <b>${G.score}</b>${first ? '<br><br>Трофей: <b>Щит Капитана</b> — новый блок и супер-удар в гардеробе!' : ''}<br><br>В газете вышла новость — концовка раунда 01.`;
    modal('result', true);
  }

  // ---------- главный шаг ----------
  function update(dt) {
    G.t += dt;
    if (G.mode !== 'play' && G.mode !== 'over') return;
    if (G.camT < 1) { G.camT = Math.min(1, G.camT + dt / 0.75); }
    if (G.freeze > 0) { G.freeze -= dt; return; }
    if (G.slow > 0) { G.slow -= dt; dt *= 0.35; }
    G.shake = Math.max(0, G.shake - dt); G.flash = Math.max(0, G.flash - dt * 1.6);
    const h = G.hero, P = G.P;
    if (G.mode === 'over') { G.overT = (G.overT || 0) + dt; stepFighter(h, dt); for (const f of G.foes) stepFighter(f, dt); stepFx(dt); if (G.overT > 2.2 && !$('result').classList.contains('on')) overScreen(); return; }
    heroControl(h, dt);
    for (const f of G.foes) foeAI(f, dt);
    stepFighter(h, dt);
    for (const f of G.foes) stepFighter(f, dt);
    pickups(h);
    stepShots(dt);
    for (const f of G.foes) if (f.dead && f.st === 'down' && !f.def.boss) { f.fade -= dt * 1.2; if (f.fade < 0.6 && !f.inked) { f.inked = true; for (let k = 0; k < 18; k++) G.fx.push({ k: 'ink', x: f.x + rnd(-90, 90), y: f.y - rnd(0, 60), vx: rnd(-150, 150), vy: rnd(-300, -60), t: 0, d: rnd(0.5, 0.9), r: rnd(5, 14) }); } }
    G.foes = G.foes.filter(f => f.fade > 0);
    // волны
    if (G.camT >= 1 && G.wave < (P.waves || []).length && !alive().length) {
      G.waveT -= dt;
      if (G.waveT <= 0) { for (const k of P.waves[G.wave]) spawnFoe(k); G.wave++; G.waveT = 1.2; }
    }
    for (const p of G.props) { p.t += dt; if (p.hop) { p.vy += GRAV * dt; p.y += p.vy * dt; const g = G.floors.find(fl => Math.abs(fl.y - p.y) < 60 && p.x >= fl.x0 && p.x <= fl.x1) || G.floors[0]; if (p.vy > 0 && p.y >= g.y) { p.y = g.y; p.hop = 0; } } if (p.shake) p.shake = Math.max(0, p.shake - dt); }
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
    if (G.comboNameT > 0) G.comboNameT -= dt;
    if (G.msgT > 0) G.msgT -= dt; if (G.tipT > 0) G.tipT -= dt;
    if (G.superT > 0) G.superT -= dt;
    G.dance = Math.max(0, G.dance - dt);
    // реплики от скуки
    quipT -= dt; if (quipT <= 0) { quipT = rnd(12, 22); if (!alive().length && !h.mv && G.camT >= 1) { if (!panelClear()) {} else say(h, pick(['cat_go', 'cat_next'])); } }
    if (h.st === 'idle' && h.t > 6 && !alive().length) { h.set('taunt'); }
    stepFx(dt);
    for (const k in PR) PR[k] = false;
    const now = performance.now(); while (TAPS.length && now - TAPS[0][1] > 400) TAPS.shift();
  }
  function stepFx(dt) {
    for (const e of G.fx) { e.t += dt; if (e.vx !== undefined) { e.x += e.vx * dt; e.y += e.vy * dt; if (e.k === 'ink' || e.k === 'dust' || e.k === 'chip') e.vy += 900 * dt; } }
    G.fx = G.fx.filter(e => e.t < e.d);
    for (const q of G.pops) q.t += dt; G.pops = G.pops.filter(q => q.t < (q.big ? 1.2 : 0.8));
    for (const b of G.balloons) b.t += dt; G.balloons = G.balloons.filter(b => b.t < b.d);
  }

  // ---------- рисование ----------
  function drawFighter(f) {
    const [s, i] = f.cur(), atn = f.atlas(), at = A[atn], fr = at && frame(atn, s, i);
    const x = f.x, y = f.y;
    const gnd = (groundAt(f, f.x, f.y) || G.floors[0]).y;
    cx.save(); cx.globalAlpha = 0.33 * f.fade * clamp(1 - (gnd - f.y) / 400, 0.3, 1); cx.fillStyle = '#000';
    cx.beginPath(); cx.ellipse(x, gnd + 4, (f.def.small ? 46 : 70) * clamp(1 - (gnd - f.y) / 500, 0.4, 1), 13, 0, 0, Math.PI * 2); cx.fill(); cx.restore();
    let a = f.fade;
    if (f.spawnT > 0) a *= 1 - f.spawnT / 0.7;
    if (f.inv > 0 && f.hero && Math.floor(f.inv * 20) % 2) a *= 0.45;
    if (!fr) {                                       // графики ещё нет — силуэт с подписью
      const hh = f.def.h || 300;
      cx.save(); cx.globalAlpha = a; cx.fillStyle = f.hero ? '#f4f4f4' : f.def.boss ? '#2f8f4f' : '#6a5a7a'; cx.strokeStyle = '#111'; cx.lineWidth = 5;
      cx.beginPath(); cx.roundRect(x - hh * 0.17, y - hh, hh * 0.34, hh, 30); cx.fill(); cx.stroke();
      cx.font = `22px ${FONT}`; cx.fillStyle = '#111'; cx.textAlign = 'center'; cx.fillText(f.def.name || '', x, y - hh - 12); cx.restore();
      return;
    }
    const k = f.k();
    const bob = f.dance > 0 ? Math.sin(G.t * 16) * 0.12 : 0;
    cx.save(); cx.translate(x, y); if (bob) cx.rotate(bob); cx.scale(f.dir * k, k); cx.globalAlpha = a;
    const im = fr.img || at.img, dw = fr.dw || fr.w, dh = fr.dh || fr.h;
    cx.drawImage(im, fr.x, fr.y, fr.w, fr.h, -fr.ax, -fr.ay, dw, dh);
    if (f.flash > 0) { cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = a * f.flash * 0.55; cx.drawImage(im, fr.x, fr.y, fr.w, fr.h, -fr.ax, -fr.ay, dw, dh); }
    cx.restore();
    // несомый предмет над головой
    if (f.carry) drawProp(f.carry.k, f.x + f.dir * 10, f.y - (f.def.h || 300) * 1.02, 1.1, 0);
    if (f.hero && f.mv && (f.mv === 'claws' || f.mv === 'dashP') && f.fi >= 1) {
      const [rx, ry] = f.reach();
      if (!drawFxFrame(0, rx + f.dir * 10, ry, 1, f.dir)) {
        cx.save(); cx.strokeStyle = 'rgba(255,255,255,0.9)'; cx.lineWidth = 7; cx.lineCap = 'round';
        for (let n = -1; n <= 1; n++) { cx.beginPath(); cx.arc(rx - f.dir * 40, ry + n * 26, 60, f.dir > 0 ? -0.9 : Math.PI - 0.9, f.dir > 0 ? 0.6 : Math.PI + 0.6); cx.stroke(); }
        cx.restore();
      }
    }
    if (f.hero && f.mv === 'tornado' && f.fi >= 1 && f.fi <= 6) drawFxFrame(4, f.x, f.y - 150, 1.3 + 0.15 * Math.sin(G.t * 30), 1, 0.75);
    if (f.dance > 0 && Math.floor(G.t * 4) % 2) { cx.save(); cx.font = `34px ${FONT}`; cx.fillStyle = '#ff2e7e'; cx.fillText('♪', f.x + 40, f.y - (f.def.h || 300) - 10); cx.restore(); }
    if (f.st === 'dizzy' || (f.stun > 0.6 && !f.hero && !f.held)) { cx.save(); cx.fillStyle = '#ffe14d'; cx.strokeStyle = '#111'; cx.lineWidth = 2; for (let n = 0; n < 3; n++) { const a2 = G.t * 5 + n * 2.1; cx.beginPath(); cx.arc(f.x + Math.cos(a2) * 50, f.y - (f.def.h || 300) - 8 + Math.sin(a2) * 12, 8, 0, 6.3); cx.fill(); cx.stroke(); } cx.restore(); }
  }
  function drawProp(k, x, y, s, rot, alpha) {
    const at = A.props, i = PROP_I[k];
    const fr = at && at.sheets.props && at.sheets.props[i];
    cx.save(); cx.translate(x, y); cx.rotate(rot || 0); if (alpha !== undefined) cx.globalAlpha = alpha;
    if (fr) { const kk = at.scale * (s || 1); cx.scale(kk, kk); cx.drawImage(at.img, fr.x, fr.y, fr.w, fr.h, -fr.w / 2, -fr.h, fr.w, fr.h); }
    else { cx.fillStyle = { crate: '#b07a40', barrel: '#6a6a7a', ball: '#fff', coconut: '#6b4a2a', banana: '#ffe14d', can: '#2bb34a', coxinha: '#e0a040', acai: '#5a2a6a', maracas: '#ff2e7e', coins: '#ffd23a', shield: '#2a9a4a', rocket: '#e03030' }[k] || '#999';
           cx.strokeStyle = '#111'; cx.lineWidth = 4; const r = k === 'crate' || k === 'barrel' ? 55 : 26; cx.beginPath(); cx.roundRect(-r, -r * 2, r * 2, r * 2, 8); cx.fill(); cx.stroke(); }
    cx.restore();
  }
  function drawFxFrame(i, x, y, s, dir, alpha) {
    const at = A.fx, fr = at && at.sheets.fx && at.sheets.fx[i]; if (!fr) return false;
    cx.save(); cx.translate(x, y); cx.scale((dir || 1) * at.scale * (s || 1), at.scale * (s || 1)); if (alpha !== undefined) cx.globalAlpha = alpha;
    cx.drawImage(at.img, fr.x, fr.y, fr.w, fr.h, -fr.w / 2, -fr.h / 2, fr.w, fr.h); cx.restore(); return true;
  }
  function drawShots() {
    for (const s of G.shots) {
      if (s.k === 'ball') drawProp('ball', s.x, s.y + s.r, 0.8, s.rot);
      else if (s.k === 'shield') drawProp('shield', s.x, s.y + 60, 0.95, s.rot * 0.9);
      else if (s.k === 'prop') drawProp(s.p.k, s.x, s.y + 50, 1, s.fly ? Math.atan2(s.vy, s.vx) : s.rot * 0.6);
      else if (s.k === 'wave') { cx.save(); cx.globalAlpha = 1 - s.t / s.d; if (!drawFxFrame(2, s.x, s.y - 40, 0.7, s.vx > 0 ? 1 : -1)) { cx.strokeStyle = '#ffe14d'; cx.lineWidth = 8; cx.beginPath(); cx.ellipse(s.x, s.y - 20, 40, 34, 0, Math.PI, 0); cx.stroke(); } cx.restore(); }
      else if (s.k === 'panther') { cx.save(); const a = s.t < 0.15 ? s.t / 0.15 : s.t > s.d - 0.3 ? (s.d - s.t) / 0.3 : 1;
        if (!drawFxFrame(3, s.x, s.y - 230, 2.3, s.vx > 0 ? 1 : -1, a)) { cx.globalAlpha = a; cx.fillStyle = '#0d0b10'; cx.beginPath(); cx.ellipse(s.x, s.y - 180, 260, 150, 0, 0, 6.3); cx.fill(); cx.fillStyle = '#34e3ff'; cx.beginPath(); cx.arc(s.x + (s.vx > 0 ? 150 : -150), s.y - 230, 14, 0, 6.3); cx.fill(); } cx.restore();
        if (Math.random() < 0.7) G.fx.push({ k: 'ink', x: s.x + rnd(-200, 200), y: s.y - rnd(0, 300), vx: rnd(-80, 80), vy: rnd(-200, 0), t: 0, d: 0.6, r: rnd(6, 16) }); }
    }
  }
  function drawProps() {
    for (const p of G.props) {
      const bob = ['coxinha', 'acai', 'can', 'coins'].includes(p.k) ? Math.sin(p.t * 3) * 6 - 8 : 0;
      const sh = p.shake ? rnd(-6, 6) : 0;
      if (bob) { cx.save(); cx.globalAlpha = 0.25 + 0.15 * Math.sin(p.t * 5); cx.fillStyle = '#fff6b0'; cx.beginPath(); cx.arc(p.x, p.y - 40 + bob, 46, 0, 6.3); cx.fill(); cx.restore(); }
      drawProp(p.k, p.x + sh, p.y + bob, p.k === 'crate' || p.k === 'barrel' ? 1 : 0.8, 0);
    }
  }
  function drawFx() {
    for (const e of G.fx) {
      const a = 1 - e.t / e.d;
      cx.save(); cx.globalAlpha = Math.max(0, a);
      if (e.k === 'spark' || e.k === 'spark2') { cx.strokeStyle = e.k === 'spark' ? '#fff6b0' : '#bfefff'; cx.lineWidth = e.r; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(e.x, e.y); cx.lineTo(e.x - e.vx * 0.035, e.y - e.vy * 0.035); cx.stroke(); }
      else if (e.k === 'ring') { cx.strokeStyle = '#fff'; cx.lineWidth = 6 * a; cx.beginPath(); cx.arc(e.x, e.y, e.r * (0.4 + e.t / e.d), 0, Math.PI * 2); cx.stroke(); }
      else if (e.k === 'ink') { cx.fillStyle = '#0d0b10'; cx.beginPath(); cx.arc(e.x, e.y, e.r * (0.6 + a * 0.4), 0, Math.PI * 2); cx.fill(); }
      else if (e.k === 'dust') { cx.fillStyle = '#e8e0d0'; cx.strokeStyle = '#222'; cx.lineWidth = 2; cx.beginPath(); cx.arc(e.x, e.y, e.r * (1.4 - a * 0.4), 0, Math.PI * 2); cx.fill(); cx.stroke(); }
      else if (e.k === 'chip') { cx.fillStyle = e.c; cx.strokeStyle = '#111'; cx.lineWidth = 2; cx.save(); cx.translate(e.x, e.y); cx.rotate(e.t * 10); cx.fillRect(-e.r, -e.r / 2, e.r * 2, e.r); cx.strokeRect(-e.r, -e.r / 2, e.r * 2, e.r); cx.restore(); }
      cx.restore();
    }
    for (const q of G.pops) {
      if (q.text) {
        const s = q.t < 0.1 ? 0.5 + q.t * 5 : 1; cx.save(); cx.translate(q.x, q.y - q.t * 40); cx.rotate(q.rot); cx.scale(s, s);
        cx.globalAlpha = q.t > (q.big ? 0.9 : 0.55) ? 1 - (q.t - (q.big ? 0.9 : 0.55)) / 0.3 : 1;
        cx.font = `${q.big ? 70 : 44}px ${FONT}`; cx.textAlign = 'center'; cx.lineJoin = 'round'; cx.lineWidth = 10; cx.strokeStyle = '#111'; cx.fillStyle = q.big ? '#ff2e7e' : '#ffe14d';
        cx.strokeText(q.text, 0, 0); cx.fillText(q.text, 0, 0); cx.restore(); continue;
      }
      const fr = A.sfx && A.sfx.sheets.sfx[q.i]; if (!fr) continue;
      const k = A.sfx.scale * (q.t < 0.1 ? 0.5 + q.t * 7 : 1.2 - Math.min(0.2, (q.t - 0.1) * 0.4));
      cx.save(); cx.translate(q.x, q.y); cx.rotate(q.rot); cx.scale(k, k); cx.globalAlpha = q.t > 0.55 ? 1 - (q.t - 0.55) / 0.2 : 1;
      cx.drawImage(A.sfx.img, fr.x, fr.y, fr.w, fr.h, -fr.w / 2, -fr.h / 2, fr.w, fr.h); cx.restore();
    }
  }
  function balloon(b) {
    const f = b.f; if (!f || (!f.hero && !G.foes.includes(f))) return;
    const x = f.x, y = f.y - (f.def.h || 300) - 60;
    cx.save(); cx.font = `26px ${FONT}`;
    const words = b.text.split(' '); const lines = []; let line = '';
    for (const w of words) { if (cx.measureText(line + ' ' + w).width > 330 && line) { lines.push(line); line = w; } else line = line ? line + ' ' + w : w; }
    lines.push(line);
    const tw = Math.max(...lines.map(l => cx.measureText(l).width)), bw = tw + 48, bh = lines.length * 30 + 30;
    const bx = clamp(x - bw / 2, 20, G.P.rect[2] - bw - 20), by = y - bh;
    cx.globalAlpha = b.t < 0.12 ? b.t / 0.12 : b.t > b.d - 0.25 ? (b.d - b.t) / 0.25 : 1;
    cx.fillStyle = '#fff'; cx.strokeStyle = '#111'; cx.lineWidth = 4;
    cx.beginPath(); cx.ellipse(bx + bw / 2, by + bh / 2, bw / 2 + 10, bh / 2 + 6, 0, 0, 6.3); cx.fill(); cx.stroke();
    cx.beginPath(); cx.moveTo(x - 14, by + bh); cx.lineTo(x + 2, by + bh + 34); cx.lineTo(x + 18, by + bh - 2); cx.fill(); cx.stroke();
    cx.fillStyle = '#fff'; cx.fillRect(x - 12, by + bh - 8, 28, 10);
    cx.fillStyle = '#111'; cx.textAlign = 'center'; lines.forEach((l, n) => cx.fillText(l, bx + bw / 2, by + 36 + n * 30));
    cx.restore();
  }
  function page() {
    cx.fillStyle = '#efe6d2'; cx.fillRect(-200, -200, PAGE.w + 400, PAGE.h + 400);
    cx.fillStyle = 'rgba(0,0,0,0.05)';
    for (let y = -200; y < PAGE.h + 200; y += 14) for (let x = -200 + ((y / 14) % 2 ? 7 : 0); x < PAGE.w + 200; x += 14) cx.fillRect(x, y, 2.4, 2.4);
  }
  let pageCache = null;
  function pageLayer() {                     // бумага страницы и все панели — один раз в отдельный холст
    if (pageCache && pageCache.ch === G.ch) return pageCache.c;
    const s = 0.5, c = document.createElement('canvas'); c.width = Math.ceil((PAGE.w + 400) * s); c.height = Math.ceil((PAGE.h + 400) * s);
    const g = c.getContext('2d'); g.scale(s, s); g.translate(200, 200);
    const keep = cx; // рисуем через тот же код
    g.fillStyle = '#efe6d2'; g.fillRect(-200, -200, PAGE.w + 400, PAGE.h + 400);
    g.fillStyle = 'rgba(0,0,0,0.06)'; for (let y = -200; y < PAGE.h + 200; y += 16) for (let x = -200 + ((y / 16) % 2 ? 8 : 0); x < PAGE.w + 200; x += 16) g.fillRect(x, y, 3, 3);
    for (const p of G.ch.panels) {
      const [x, y, w, h] = p.rect, bg = BG[p.bg];
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      if (bg) { const sc = Math.max(w / bg.img.width, h / bg.img.height); g.drawImage(bg.img, x + (w - bg.img.width * sc) / 2, y + h - bg.img.height * sc, bg.img.width * sc, bg.img.height * sc); }
      else { g.fillStyle = '#3a2f55'; g.fillRect(x, y, w, h); }
      g.restore(); g.lineWidth = 10; g.strokeStyle = '#0c0b0f'; g.strokeRect(x, y, w, h);
    }
    // заголовок страницы
    g.save(); g.font = `120px ${FONT}`; g.fillStyle = '#ff2e7e'; g.strokeStyle = '#111'; g.lineWidth = 14; g.translate(40, 300); g.rotate(-0.05); g.strokeText('HERO BREAKER', 0, 0); g.fillText('HERO BREAKER', 0, 0);
    g.font = `54px ${FONT}`; g.fillStyle = '#111'; g.fillText(G.ch.name, 6, 80); g.restore();
    pageCache = { ch: G.ch, c, s };
    return c;
  }
  function drawWorld() {
    const t = G.camT < 1 ? (1 - Math.cos(G.camT * Math.PI)) / 2 : 1, tg = camTarget();
    const c = G.camT < 1 && G.camFrom ? { x: G.camFrom.x + (tg.x - G.camFrom.x) * t, y: G.camFrom.y + (tg.y - G.camFrom.y) * t, z: G.camFrom.z + (tg.z - G.camFrom.z) * t - Math.sin(t * Math.PI) * 0.18 } : tg;
    G.cam = c;
    cx.save();
    cx.translate(W / 2, H / 2); cx.scale(c.z, c.z); cx.translate(-c.x, -c.y);
    const pl = pageLayer(); cx.drawImage(pl, -200, -200, pl.width / pageCache.s, pl.height / pageCache.s);
    // соседние панели приглушены
    for (const p of G.ch.panels) if (p !== G.P) { const [x, y, w, h] = p.rect; cx.fillStyle = 'rgba(14,10,22,0.42)'; cx.fillRect(x, y, w, h); }
    const [px, py, pw, ph] = G.P.rect;
    cx.save(); cx.beginPath(); cx.rect(px, py, pw, ph); cx.clip(); cx.translate(px, py);
    if (G.dance > 0) { cx.fillStyle = `hsla(${(G.t * 200) % 360},90%,60%,0.12)`; cx.fillRect(0, 0, pw, ph); }
    // лестницы — подсветка, чтобы было видно, где лезть
    for (const l of G.ladders) { if (Math.abs(G.hero.x - l.x) < 160) { cx.save(); cx.globalAlpha = 0.35 + 0.2 * Math.sin(G.t * 6); cx.strokeStyle = '#ffe14d'; cx.lineWidth = 6; cx.setLineDash([14, 10]); cx.strokeRect(l.x - 40, l.y0 - 20, 80, l.y1 - l.y0 + 20); cx.restore(); } }
    drawProps();
    const all = [...G.foes, G.hero].filter(Boolean).sort((a, b) => (a.hero ? 1 : 0) - (b.hero ? 1 : 0) || a.y - b.y);
    for (const f of all) drawFighter(f);
    drawShots(); drawFx();
    for (const b of G.balloons) balloon(b);
    // стрелка выхода
    const ex = G.P.exit;
    if (ex && panelClear() && Math.floor(G.t * 2.5) % 2) {
      const fy = ex.rFloor !== undefined ? G.floors[ex.rFloor].y : G.floors[0].y;
      cx.font = `64px ${FONT}`; cx.fillStyle = '#ffe14d'; cx.strokeStyle = '#111'; cx.lineWidth = 9; cx.textAlign = 'right';
      const t2 = ex.drop ? 'ВНИЗ ↘' : 'ДАЛЬШЕ →'; cx.strokeText(t2, pw - 30, fy - 340); cx.fillText(t2, pw - 30, fy - 340);
    }
    cx.restore();
    // подпись панели — жёлтая плашка в углу, как в комиксе
    cx.restore();
    // подпись панели — жёлтая плашка, как в комиксе (в экранных координатах, под полосками)
    if (G.msgT > 0 && G.camT >= 1) { cx.save(); cx.globalAlpha = clamp(G.msgT, 0, 1); captionBox(G.msg, 36, 140, 640); cx.restore(); }
  }
  function captionBox(text, x, y, maxw) {
    cx.save(); cx.font = `26px ${FONT}`;
    const words = text.split(' '), lines = []; let line = '';
    for (const w of words) { if (cx.measureText(line + ' ' + w).width > maxw - 36 && line) { lines.push(line); line = w; } else line = line ? line + ' ' + w : w; }
    lines.push(line);
    const bw = Math.max(...lines.map(l => cx.measureText(l).width)) + 36, bh = lines.length * 32 + 20;
    cx.fillStyle = '#ffe14d'; cx.strokeStyle = '#111'; cx.lineWidth = 4; cx.fillRect(x, y, bw, bh); cx.strokeRect(x, y, bw, bh);
    cx.fillStyle = '#111'; lines.forEach((l, n) => cx.fillText(l, x + 18, y + 36 + n * 32)); cx.restore();
  }
  function bar(x, y, w, h, v, col, label, right) {
    cx.save(); cx.fillStyle = '#111'; cx.fillRect(x - 4, y - 4, w + 8, h + 8);
    cx.fillStyle = '#5a1717'; cx.fillRect(x, y, w, h);
    cx.fillStyle = col; const vw = w * clamp(v, 0, 1); cx.fillRect(right ? x + w - vw : x, y, vw, h);
    cx.fillStyle = 'rgba(255,255,255,0.35)'; cx.fillRect(right ? x + w - vw : x, y, vw, h * 0.35);
    if (label) { cx.font = `22px ${FONT}`; cx.fillStyle = '#fff'; cx.strokeStyle = '#111'; cx.lineWidth = 5; cx.textAlign = right ? 'right' : 'left'; const lx = right ? x + w : x; cx.strokeText(label, lx, y - 10); cx.fillText(label, lx, y - 10); }
    cx.restore();
  }
  function hud() {
    const h = G.hero;
    bar(40, 46, 360, 22, h.hp / HERO.hp, h.hp / HERO.hp > 0.35 ? '#ffd23a' : '#ff4d3a', 'КЭТ');
    // шкала супер-удара: три деления, I II III
    for (let k = 0; k < 3; k++) {
      const v = clamp(G.meter - k, 0, 1), x = 38 + k * 122;
      cx.fillStyle = '#111'; cx.fillRect(x, 78, 118, 18); cx.fillStyle = v >= 1 ? (k === 2 ? '#ff2e7e' : k === 1 ? '#b44dff' : '#34e3ff') : '#2a5f6a'; cx.fillRect(x + 2, 80, 114 * v, 14);
      cx.font = `16px ${FONT}`; cx.fillStyle = v >= 1 ? '#111' : '#9ab'; cx.textAlign = 'center'; cx.fillText(['I', 'II', 'III'][k], x + 59, 93);
    }
    const lvl = Math.floor(G.meter);
    if (lvl >= 1 && Math.floor(G.t * 3) % 2) { cx.save(); cx.font = `20px ${FONT}`; cx.fillStyle = '#fff'; cx.strokeStyle = '#111'; cx.lineWidth = 5; cx.textAlign = 'left'; const t = 'СУПЕР ' + ['I', 'II', 'III'][lvl - 1] + ' ГОТОВ'; cx.strokeText(t, 40, 122); cx.fillText(t, 40, 122); cx.restore(); }
    const boss = G.bossDef && !G.bossDef.dead ? G.bossDef : null;
    if (boss) bar(220, H - 58, W - 440, 26, boss.hp / boss.def.hp, '#2bd36a', boss.def.name);
    else { const foe = alive().filter(f => !f.def.boss).sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0]; if (foe) bar(W - 480, 46, 330, 20, foe.hp / foe.def.hp, '#ff7a2e', foe.def.name, true); }
    cx.save(); cx.font = `32px ${FONT}`; cx.textAlign = 'center'; cx.fillStyle = '#fff'; cx.strokeStyle = '#111'; cx.lineWidth = 6;
    const sc = String(G.score).padStart(7, '0'); cx.strokeText(sc, W / 2, 72); cx.fillText(sc, W / 2, 72);
    if (G.combo >= 2) { cx.font = `${44 + Math.min(22, G.combo * 2)}px ${FONT}`; cx.fillStyle = '#ffe14d'; const n = G.combo, t = n + (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? ' УДАРА!' : ' УДАРОВ!'); cx.strokeText(t, W / 2, 132); cx.fillText(t, W / 2, 132); }
    if (G.comboNameT > 0) { const s = G.comboNameT > 1.4 ? 1 + (G.comboNameT - 1.4) * 2 : 1; cx.translate(W / 2, 196); cx.scale(s, s); cx.font = `46px ${FONT}`; cx.fillStyle = '#ff2e7e'; cx.lineWidth = 9; cx.strokeText('КОМБО: ' + G.comboName, 0, 0); cx.fillText('КОМБО: ' + G.comboName, 0, 0); }
    cx.restore();
    if (G.superT > 0) { cx.save(); cx.globalAlpha = clamp(G.superT * 2, 0, 1); cx.font = `90px ${FONT}`; cx.textAlign = 'center'; cx.lineWidth = 14; cx.strokeStyle = '#111'; cx.fillStyle = ['#34e3ff', '#b44dff', '#ff2e7e'][G.superLvl - 1] || '#fff'; const t = ['КОГТИ!', 'КОШАЧИЙ ВИХРЬ!', 'ЧЕРНИЛЬНАЯ ПАНТЕРА!'][G.superLvl - 1]; const sc2 = 1 + (1.1 - G.superT) * 0.15; cx.translate(W / 2, H / 2 - 60); cx.scale(sc2, sc2); cx.rotate(-0.04); cx.strokeText(t, 0, 0); cx.fillText(t, 0, 0); cx.restore(); }
    // подсказка: на телефоне — сверху (внизу кнопки) и с названиями кнопок, после подписи панели
    const tch = ('ontouchstart' in window) || navigator.maxTouchPoints, tip = tch && G.P.tipT || G.P.tip, ty = tch ? 132 : G.bossDef ? H - 168 : H - 112;
    if (G.tipT > 0 && tip && G.camT >= 1 && !(tch && G.msgT > 0)) { cx.save(); cx.globalAlpha = clamp(G.tipT, 0, 1) * 0.92; cx.font = '19px HBR, sans-serif'; const tw = cx.measureText(tip).width; cx.fillStyle = 'rgba(12,10,16,0.75)'; cx.fillRect(W / 2 - tw / 2 - 16, ty, tw + 32, 36); cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.fillText(tip, W / 2, ty + 25); cx.restore(); }
  }
  function controls() {
    const touch = ('ontouchstart' in window) || navigator.maxTouchPoints;
    const s = inset(), m = bm();
    cx.save(); cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // пауза
    cx.globalAlpha = 0.85; cx.fillStyle = '#fff'; cx.strokeStyle = '#111'; cx.lineWidth = 3; cx.fillRect(s.r - 56, s.t, 50, 46); cx.strokeRect(s.r - 56, s.t, 50, 46);
    cx.fillStyle = '#111'; cx.fillRect(s.r - 42, s.t + 11, 7, 24); cx.fillRect(s.r - 27, s.t + 11, 7, 24);
    if (!touch) { cx.restore(); return; }
    const jx = stick ? stick.x0 : s.l + 105 * m, jy = stick ? stick.y0 : s.b - 105 * m;
    cx.globalAlpha = 0.55; cx.fillStyle = '#111'; cx.beginPath(); cx.arc(jx, jy, 70 * m, 0, 6.3); cx.fill();
    cx.globalAlpha = 0.9; cx.strokeStyle = '#fff'; cx.lineWidth = 3; cx.stroke();
    cx.fillStyle = '#ffe14d'; cx.beginPath(); cx.arc(jx + (stick ? stick.dx : 0) * m * 0.6, jy + (stick ? stick.dy : 0) * m * 0.6, 30 * m, 0, 6.3); cx.fill(); cx.strokeStyle = '#111'; cx.stroke();
    const lvl = Math.floor(G.meter);
    for (const b of BTN) {
      if (b.ctx && !ctxReady()) continue;
      const bx = s.r + b.dx * m, by = s.b + b.dy * m, on = K[b.k], ready = b.k !== 'S' || lvl >= 1;
      cx.globalAlpha = ready ? 0.88 : 0.35; cx.fillStyle = on ? '#ffe14d' : b.k === 'S' && ready ? ['#34e3ff', '#b44dff', '#ff2e7e'][lvl - 1] : b.k === 'E' ? '#9dff8a' : '#fffdf5';
      cx.beginPath(); cx.arc(bx, by, b.r * m, 0, 6.3); cx.fill(); cx.lineWidth = 4; cx.strokeStyle = '#111'; cx.stroke();
      cx.fillStyle = '#111'; cx.font = `${Math.round(15 * m)}px ${FONT}`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.fillText(b.k === 'S' && lvl >= 1 ? 'СУПЕР ' + ['I', 'II', 'III'][lvl - 1] : b.label, bx, by + 1, b.r * m * 1.7);
    }
    cx.restore();
  }
  function render() {
    cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.fillStyle = '#121014'; cx.fillRect(0, 0, SW, SH);
    if (!G.ch || (G.mode !== 'play' && G.mode !== 'over' && G.mode !== 'won' && G.mode !== 'pause')) return;
    const sh = G.shake > 0 && SAVE.opt.shake ? G.shake * 26 : 0;
    cx.setTransform(DPR * SC, 0, 0, DPR * SC, DPR * (OX + rnd(-sh, sh)), DPR * (OY + rnd(-sh, sh)));
    drawWorld();
    if (G.flash > 0) { cx.save(); cx.globalAlpha = G.flash * 0.5; cx.fillStyle = G.superLvl === 3 ? '#0d0b10' : '#fff'; cx.fillRect(0, 0, W, H); cx.restore(); }
    hud();
    if (G.mode === 'over') { cx.save(); cx.fillStyle = 'rgba(12,10,16,0.55)'; cx.fillRect(0, 0, W, H); cx.font = `110px ${FONT}`; cx.textAlign = 'center'; cx.fillStyle = '#ff2e7e'; cx.strokeStyle = '#111'; cx.lineWidth = 14; cx.strokeText('НОКАУТ!', W / 2, H / 2); cx.fillText('НОКАУТ!', W / 2, H / 2); cx.restore(); }
    controls();
  }

  // ---------- цикл ----------
  let last = performance.now(), acc = 0;
  function loop(now) {
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    while (acc >= DT) { if (G.mode === 'play' || G.mode === 'over') update(DT); else G.t += DT; acc -= DT; }
    render();
    if (G.mode === 'gear') drawGearHero();
    requestAnimationFrame(loop);
  }

  // ================= ЭКРАНЫ (разметка) =================
  function show(id) {
    for (const s of ['menu', 'gear', 'paper']) $(s).classList.toggle('on', s === id);
    G.mode = id;
    if (id === 'menu') { music('menu'); menuEnter(); }
    if (id === 'gear') gearEnter();
    if (id === 'paper') paperEnter();
  }
  function modal(id, on) { $(id).classList.toggle('on', on); }
  function fadeTo(fn) { $('fade').classList.add('on'); setTimeout(() => { fn(); $('fade').classList.remove('on'); }, 360); }
  function tapBtn(id, fn) { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); audio(); snd('ui'); el.classList.add('press'); setTimeout(() => el.classList.remove('press'), 120); fn(); }); }

  // меню
  let saidT = 0;
  function menuEnter() {
    $('bCont').classList.toggle('dis', !SAVE.cont);
    $('bSnd').textContent = SAVE.opt.music ? '🔊' : '🔇';
    const vid = $('coverVid');
    if (MAN.images.coverVideo && !vid.src) { vid.src = asset(MAN.images.coverVideo); vid.play().catch(() => {}); vid.oncanplay = () => { vid.style.display = 'block'; $('coverImg').style.display = 'none'; }; }
    else if (vid.src) vid.play().catch(() => {});
    if (MAN.images.coverVideo) vid.style.display = vid.readyState >= 2 ? 'block' : 'none';
    clearTimeout(saidT);
    saidT = setTimeout(() => { $('menuSay').classList.add('on'); voice('cat_next'); setTimeout(() => $('menuSay').classList.remove('on'), 2600); }, 1800);
  }
  tapBtn('bPlay', () => fadeTo(() => { SAVE.cont = null; save(); G.next = 1; show('gear'); }));
  tapBtn('bCont', () => { if (SAVE.cont) fadeTo(() => { $('menu').classList.remove('on'); startChapter(SAVE.cont.ch || 1, SAVE.cont.panel || 0); }); });
  tapBtn('bPaper', () => fadeTo(() => show('paper')));
  tapBtn('bGear', () => fadeTo(() => { G.next = 0; show('gear'); }));
  tapBtn('bMoves', () => { movesTable(); modal('moves', true); });
  tapBtn('bSet', () => { setsSync(); modal('sets', true); });
  tapBtn('bSnd', () => { SAVE.opt.music = !SAVE.opt.music; save(); musicOn(SAVE.opt.music); $('bSnd').textContent = SAVE.opt.music ? '🔊' : '🔇'; });

  // гардероб
  let gearSel = null;
  function iconCanvas(it) {
    const c = document.createElement('canvas'); c.width = 160; c.height = 160;
    const g = c.getContext('2d'), at = A.icons, fr = at && at.sheets.icons && at.sheets.icons[it.icon];
    if (fr) {
      const s = Math.min(150 / fr.w, 150 / fr.h);
      g.drawImage(at.img, fr.x, fr.y, fr.w, fr.h, 80 - fr.w * s / 2, 80 - fr.h * s / 2, fr.w * s, fr.h * s);
      if (!owned(it)) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#0d0b10'; g.fillRect(0, 0, 160, 160); }
    } else { g.fillStyle = owned(it) ? '#ffe14d' : '#0d0b10'; g.beginPath(); g.arc(80, 80, 52, 0, 6.3); g.fill(); g.fillStyle = owned(it) ? '#111' : '#3a3346'; g.font = '60px HB'; g.textAlign = 'center'; g.fillText(owned(it) ? it.name[0] : '?', 80, 102); }
    return c;
  }
  function gearEnter() {
    if (IMG.room) $('roomImg').src = IMG.room.src;
    for (const slot of ['block', 'sup']) {
      const box = $(slot === 'block' ? 'slotsBlock' : 'slotsSuper'); box.innerHTML = '';
      for (const it of ITEMS.filter(i => i.slot === slot)) {
        const d = document.createElement('div'); d.className = 'slot' + (owned(it) ? '' : ' lock') + (equip(slot) === it.id ? ' sel' : '');
        d.appendChild(iconCanvas(it));
        if (!owned(it)) { const q = document.createElement('div'); q.className = 'q'; q.textContent = '?'; d.appendChild(q); }
        d.addEventListener('pointerdown', e => { e.preventDefault(); audio(); snd('ui'); gearSel = it; if (owned(it)) { SAVE.equip[slot] = it.id; save(); } gearEnter(); });
        box.appendChild(d);
      }
    }
    const it = gearSel || ITEMS.find(i => i.id === equip('sup'));
    $('gearInfo').innerHTML = owned(it) ? `<b>${it.name}</b><br>${it.desc}` :
      `<b>???</b><br>Силуэт трофея. Победи супергероя — и его вещь станет твоей: новый блок или супер-удар.`;
    $('gNext').style.display = G.next ? '' : 'none';
  }
  tapBtn('gBack', () => fadeTo(() => show('menu')));
  tapBtn('gNext', () => fadeTo(() => show('paper')));
  const gcv = $('gearCv'), gcx = gcv.getContext('2d');
  function drawGearHero() {
    gcx.clearRect(0, 0, gcv.width, gcv.height);
    const at = A.hero; if (!at) return;
    const anim = equip('block') === 'shieldB' && Math.floor(G.t / 3) % 2 && has('hero', 'hero_shield') ? { s: 'hero_shield', f: [5] } : { s: 'hero_stance', f: [0, 1, 2, 3, 2, 1] };
    const fr = frame('hero', anim.s, anim.f[Math.floor(G.t * 8) % anim.f.length]); if (!fr) return;
    const k = Math.min(gcv.height * 0.92 / fr.h, gcv.width * 0.95 / fr.w);
    gcx.fillStyle = 'rgba(0,0,0,0.35)'; gcx.beginPath(); gcx.ellipse(gcv.width / 2, gcv.height - 26, 170, 26, 0, 0, 6.3); gcx.fill();
    gcx.drawImage(at.img, fr.x, fr.y, fr.w, fr.h, gcv.width / 2 - fr.ax * k, gcv.height - 30 - fr.ay * k, fr.w * k, fr.h * k);
  }

  // газета
  const ROUNDS = [
    { n: 1, who: 'cap', name: 'КАПИТАН ЮЖНАЯ АМЕРИКА', ch: 1, poster: 'boss', boom: 'СДУЛСЯ!', video: 'ending1' },
    { n: 2, who: 'x2', name: '???' }, { n: 3, who: 'x3', name: '???' }, { n: 4, who: 'x4', name: '???' },
  ];
  function paperEnter() {
    music('menu');
    if (IMG.paperHero) $('paperHero').src = IMG.paperHero.src;
    $('paperDate').textContent = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    const box = $('rounds'); box.innerHTML = '';
    ROUNDS.forEach((r, k) => {
      const d = document.createElement('div'); const won = !!SAVE.won[r.who], open = !!r.ch;
      d.className = 'rnd' + (open ? '' : ' locked'); d.style.setProperty('--r', [-1.2, 1, 0.8, -0.9][k] + 'deg');
      if (k === 0) d.style.gridRow = 'span 3';
      if (won && r.video && MAN.images[r.video]) { const v = document.createElement('video'); v.src = asset(MAN.images[r.video]); v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; d.appendChild(v); v.play().catch(() => {}); }
      else if (IMG[r.poster || 'none'] || IMG['poster' + r.n]) { const i = document.createElement('img'); i.src = (IMG[r.poster] || IMG['poster' + r.n]).src; d.appendChild(i); }
      else if (!open && IMG.posterLocked) { const i = document.createElement('img'); i.src = IMG.posterLocked.src; d.appendChild(i); }
      if (!open) { const q = document.createElement('div'); q.className = 'lockq'; q.textContent = '?'; d.appendChild(q); }
      const lbl = document.createElement('div'); lbl.className = 'cap lbl'; lbl.textContent = `РАУНД 0${r.n}` + (won ? ' · ПРОЙДЕН' : open ? '' : ' · СКОРО'); d.appendChild(lbl);
      if (open) { const nm = document.createElement('div'); nm.className = 'cap nm'; nm.textContent = r.name; d.appendChild(nm); }
      if (won) { const b = document.createElement('div'); b.className = 'boom'; b.textContent = r.boom; d.appendChild(b); }
      if (open) { const st = document.createElement('div'); st.className = 'btn big st'; st.textContent = won ? 'Переиграть ▶' : 'Играть ▶'; d.appendChild(st);
                  d.addEventListener('pointerdown', e => { e.preventDefault(); audio(); snd('ui'); fadeTo(() => { $('paper').classList.remove('on'); startChapter(r.ch, 0); }); }); }
      box.appendChild(d);
    });
  }
  tapBtn('pBack', () => fadeTo(() => show('menu')));

  // пауза и прочее
  function pause(on) {
    if (on && G.mode !== 'play') return;
    if (on) { G.mode = 'pause'; modal('pause', true); musicOn(false); }
    else { modal('pause', false); G.mode = 'play'; musicOn(SAVE.opt.music); for (const k in K) K[k] = false; }
  }
  tapBtn('paResume', () => pause(false));
  tapBtn('paMoves', () => { movesTable(); modal('moves', true); });
  tapBtn('paRestart', () => { modal('pause', false); startChapter(G.chN, 0); });
  tapBtn('paMenu', () => { modal('pause', false); fadeTo(() => show('menu')); });
  tapBtn('mvClose', () => modal('moves', false));
  tapBtn('rsOk', () => { modal('result', false); fadeTo(() => show(G.mode === 'won' ? 'paper' : 'menu')); });
  function overScreen() {
    $('rsTitle').textContent = 'НОКАУТ!';
    $('rsBody').innerHTML = `Кэт упала — но это комикс, тут всегда есть следующий выпуск.<br>Очки: <b>${G.score}</b>`;
    $('rsOk').textContent = 'Ещё раз ▶';
    $('rsOk').onclick = null;
    modal('result', true);
    const ok = $('rsOk');
    const again = e => { e.preventDefault(); e.stopPropagation(); ok.removeEventListener('pointerdown', again, true); modal('result', false); $('rsOk').textContent = 'В газету ▶'; startChapter(G.chN, G.pi); };
    ok.addEventListener('pointerdown', again, true);
  }
  function movesTable() {
    const k = s => s.split(' ').map(x => `<span class="k">${x}</span>`).join(' ');
    const rows = [
      ['Управление', `${k('← →')} ходить · ${k('↓')} присед · ${k('Space')} прыжок · ${k('J')} рука · ${k('K')} нога · ${k('L')} блок · ${k('I')} супер · ${k('E')} взять. На телефоне — джойстик и кнопки.`],
      ['Тройка', `${k('P P P')} — джеб, кросс, хук: последний сбивает с ног.`],
      ['Кошачий шквал', `${k('P P K K')} — две руки, нога и круговой.`],
      ['Подсечка', `${k('↓+P ↓+P ↓+K')} — низкие удары пробивают щит Капитана.`],
      ['Апперкот и жонглёр', `${k('↑+P')} подбрасывает врага — прыгни и добей ${k('K')} или ${k('↓+K')} («Падающая звезда»).`],
      ['Рывок-когти', `${k('→ →+P')} — быстрый рывок через полэкрана.`],
      ['Разворот', `${k('назад+K')} — удар ногой с разворота по тому, кто сзади.`],
      ['Захват', `У оглушённого врага ${k('E')}: ${k('P')} — колено, ${k('K')} — бросок (сбивает других).`],
      ['Предметы', `${k('E')} у ящика, бочки, кокоса, ракеты — поднять, ${k('P')} — бросить. Мяч бей ${k('K')}. Маракасы — фиеста: враги танцуют. Еда лечит, гуарана даёт супер.`],
      ['Блок', `${k('L')} — держать спереди, ${k('↓+L')} — низкий. Со щитом Капитана — всё спереди и отражение снарядов; блок в последний миг — парирование.`],
      ['Супер-удар', `Шкала из трёх делений копится от ударов. ${k('I')}: 1 деление — «Когти» (или бросок щита), 2 — «Кошачий вихрь», 3 — «Чернильная пантера» на весь экран.`],
    ];
    $('movesTbl').innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  }
  function setsSync() { document.querySelectorAll('#sets .tog').forEach(t => t.classList.toggle('on', !!SAVE.opt[t.dataset.k])); }
  document.querySelectorAll('#sets .tog').forEach(t => t.addEventListener('pointerdown', e => { e.preventDefault(); SAVE.opt[t.dataset.k] = !SAVE.opt[t.dataset.k]; save(); setsSync(); if (t.dataset.k === 'music') musicOn(SAVE.opt.music); }));
  tapBtn('stClose', () => modal('sets', false));
  tapBtn('stReset', () => { if (confirm('Стереть весь прогресс?')) { localStorage.removeItem(SAVE_KEY); location.reload(); } });

  // «Назад» на Android: закрыть окно, поставить паузу или вернуться на шаг; false — свернуть приложение
  window.androidBack = () => {
    for (const id of ['moves', 'sets']) if ($(id).classList.contains('on')) { modal(id, false); return true; }
    if ($('pause').classList.contains('on')) { pause(false); return true; }
    if (G.mode === 'play') { pause(true); return true; }
    if (G.mode === 'gear' || G.mode === 'paper') { fadeTo(() => show('menu')); return true; }
    return false;
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.mode === 'play') pause(true); musicOn(false); } else if (G.mode !== 'pause') musicOn(SAVE.opt.music); });

  // ---------- старт ----------
  $('ver').textContent = (/^v/.test(V) ? '' : 'v') + V;
  load().then(() => {
    if (IMG.cover) $('coverImg').src = IMG.cover.src;
    if (IMG.logo) { $('logoImg').src = IMG.logo.src; $('logoImg').style.display = ''; $('logoTxt').style.display = 'none'; }
    $('load').style.display = 'none';
    G.loaded = true; show('menu');
    if (/[?&]play/.test(location.search)) { $('menu').classList.remove('on'); startChapter(1, +(location.search.match(/play=(\d)/) || [0, 0])[1]); }
  }).catch(e => { $('loadTxt').textContent = 'Ошибка загрузки: ' + e; console.error(e); });
  addEventListener('pointerdown', () => { audio(); if (G.mode === 'menu') music('menu'); }, { once: true });
  requestAnimationFrame(loop);
  window.HB = G; window.HB_SAVE = SAVE; window.HB_KFX = KFX; window.HB_A = A;
})();
