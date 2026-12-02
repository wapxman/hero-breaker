// HERO BREAKER — сторож качества (03.12). Работает в игре у всех: каждый кадр проверяет правила мира,
// на нарушение сохраняет снимок, последние нажатия и состояние. Ботам — через window.HBQA, игроку — отправка на сервер
// и кнопка «🐞 Сообщить о баге» в паузе. Ничего не меняет в игре — только смотрит.
(() => {
  'use strict';
  const URL_QA = 'https://game.tashkent-reklama.uz/hbqa/';
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const SEND = !LOCAL && !/[?&]qa=off/.test(location.search) && !navigator.webdriver;   // автотесты и боты не шлют
  const sid = Math.random().toString(36).slice(2, 10);
  const uid = (() => { try { let u = localStorage.getItem('hb_uid'); if (!u) { u = Math.random().toString(36).slice(2, 12); localStorage.setItem('hb_uid', u); } return u; } catch (e) { return 'x'; } })();
  const QA = { issues: [], counts: {}, inputs: [], fps: { frames: 0, slow: 0, worst: 0 }, sent: 0, sid, uid };
  window.HBQA = QA;

  // ---- журнал ввода: последние 10 с (клавиши и касания) ----
  const T = () => performance.now() / 1000;
  const HELD = new Set(), FING = new Set();          // клавиши и пальцы — как их видит вся страница, не только поле игры
  addEventListener('pointerdown', e => FING.add(e.pointerId), true);
  addEventListener('pointerup', e => FING.delete(e.pointerId), true); addEventListener('pointercancel', e => FING.delete(e.pointerId), true);
  addEventListener('keydown', e => HELD.add(e.code), true); addEventListener('keyup', e => HELD.delete(e.code), true);
  addEventListener('blur', () => HELD.clear());
  function inp(k) { QA.inputs.push([+T().toFixed(2), k]); while (QA.inputs.length && QA.inputs[0][0] < T() - 10) QA.inputs.shift(); QA.lastInput = T(); }
  addEventListener('keydown', e => { if (!e.repeat) inp('+' + e.code); }, true);
  addEventListener('keyup', e => inp('-' + e.code), true);
  addEventListener('pointerdown', e => inp('tap ' + Math.round(e.clientX) + ',' + Math.round(e.clientY)), true);
  addEventListener('pointerup', () => inp('untap'), true);

  // ---- ошибки JS ----
  addEventListener('error', e => issue('js', 'Ошибка JS: ' + (e.message || '') + ' @' + (e.filename || '').split('/').pop() + ':' + (e.lineno || ''), true));
  const ce = console.error; console.error = function (...a) { try { issue('js', 'console.error: ' + a.map(String).join(' ').slice(0, 200)); } catch (e) {} return ce.apply(this, a); };
  addEventListener('unhandledrejection', e => issue('js', 'Ошибка (promise): ' + String(e.reason && (e.reason.message || e.reason)).slice(0, 200), true));

  const G = () => window.HB;
  function snap() {
    const g = G(); if (!g || !g.hero) return null;
    const f = o => o && { x: Math.round(o.x), y: Math.round(o.y), hp: Math.round(o.hp), st: o.st, mv: o.mv, fi: o.fi, dir: o.dir, air: !!o.air, stun: +(o.stun || 0).toFixed(2), name: o.def && o.def.name };
    return { mode: g.mode, panel: g.P && g.P.id, wave: g.wave, t: +(g.t || 0).toFixed(1), meter: g.meter, camT: g.camT, waveT: g.waveT, freeze: g.freeze, slow: g.slow, endT: g.endT, trans: g.trans, hero: f(g.hero), foes: g.foes.filter(o => !o.dead).map(f), shots: g.shots.length, props: g.props.length };
  }
  function shot() { try { const c = document.getElementById('c'); const s = document.createElement('canvas'); s.width = 640; s.height = Math.round(640 * c.height / c.width); s.getContext('2d').drawImage(c, 0, 0, s.width, s.height); return s.toDataURL('image/jpeg', 0.6); } catch (e) { return null; } }
  // нарушение: тип + ключ (одно и то же место не спамит), первый раз — со снимком
  function issue(type, msg, force, key) {
    const k = type + '|' + (key || msg);
    QA.counts[k] = (QA.counts[k] || 0) + 1;
    if (QA.counts[k] > 1 && !force) return;
    if (QA.issues.length > 200) return;
    const it = { type, msg, n: 1, at: +T().toFixed(1), state: snap(), inputs: QA.inputs.slice(-40), img: QA.issues.filter(i => i.type === type).length < 3 ? shot() : null, v: (document.querySelector('script[src*="game.js"]') || {}).src };
    QA.issues.push(it); queue(it);
  }
  QA.issue = issue;
  QA.reset = () => last.clear();     // для ботов: после переноса героини скриптом

  // ---- правила мира, каждый кадр ----
  const last = new Map();       // боец → прошлое положение/состояние
  let lastT = 0, waveSince = 0, waveKey = '', noRespSince = 0;
  const bad = v => typeof v !== 'number' || !isFinite(v);
  function check(now) {
    requestAnimationFrame(check);
    const t = now / 1000, dt = lastT ? t - lastT : 0; lastT = t;
    const g = G(); if (!g || g.mode !== 'play' || !g.hero || !g.P) { last.clear(); QA.gt = null; return; }
    // игра замёрзла: игровое время не идёт 2 с при открытой игре (цикл упал или застрял)
    if (QA.gt === g.t && !document.hidden) { QA.gtT = (QA.gtT || 0) + dt; if (QA.gtT > 2) issue('stuck', 'Игра замёрзла: игровое время не идёт 2 с', false, 'frozen'); } else QA.gtT = 0;
    QA.gt = g.t;
    // мир стоит: герой и враги не меняются, хотя время идёт (update выходит раньше времени)
    const sig = Math.round(g.hero.x) + ':' + Math.round(g.hero.y) + ':' + g.hero.fi + ':' + g.hero.st + ':' + g.foes.length + ':' + g.wave;
    if (sig === QA.sig) { QA.sigT = (QA.sigT || 0) + dt; if (QA.sigT > 6 && QA.lastInput > T() - 6) issue('stuck', 'Мир не двигается 6 с, хотя игрок жмёт кнопки', false, 'still'); } else QA.sigT = 0;
    QA.sig = sig;
    // плавность
    QA.fps.frames++; if (dt > 0.1) { QA.fps.slow++; if (dt > 0.5 && !document.hidden) issue('perf', `Подвисание кадра ${Math.round(dt * 1000)} мс`, false, 'hang'); } QA.fps.worst = Math.max(QA.fps.worst, dt);
    if (QA.panel !== g.P.id) { QA.panel = g.P.id; last.clear(); waveSince = t; }      // смена панели — прыжок положения законный
    const P = g.P, pw = P.rect[2], floorsY = (g.floors || []).map(f => f.y), low = Math.max(...floorsY, 0);
    for (const o of [g.hero, ...g.foes]) {
      if (!o || o.dead) { last.delete(o); continue; }
      const who = o.hero ? 'Кэт' : (o.def && o.def.name) || 'враг';
      if (bad(o.x) || bad(o.y) || bad(o.hp) || bad(o.vx || 0) || bad(o.vy || 0)) issue('logic', `${who}: координаты/здоровье — не число`, false, who + 'nan');
      if (o.x < -80 || o.x > pw + 80) issue('logic', `${who} за краем панели (x=${Math.round(o.x)})`, false, who + 'edge' + P.id);
      if (o.y > low + 60) issue('logic', `${who} провалился сквозь пол (y=${Math.round(o.y)})`, false, who + 'fall' + P.id);
      if (o.hero && o.hp > 140.5) issue('logic', `здоровье Кэт больше максимума (${Math.round(o.hp)})`, false, 'hpmax');
      // картинка: есть кадр и он лежит в атласе
      if (o.fade > 0.2 && !(o.spawnT > 0)) {
        let fr = null; try { fr = o.fr(); } catch (e) {}
        if (!fr) issue('visual', `${who} без картинки (лист ${o.cur && o.cur()[0]})`, false, who + 'noimg');
      }
      // зависания
      const L = last.get(o) || { mv: null, mvT: t, st: null, stT: t, x: o.x, y: o.y };
      if (o.mv !== L.mv) { L.mv = o.mv; L.mvT = t; }
      if (o.st !== L.st) { L.st = o.st; L.stT = t; }
      if (o.mv && t - L.mvT > 4) issue('stuck', `${who} завис в ударе «${o.mv}» > 4 с`, false, who + 'mv' + o.mv);
      if (['hurtHi', 'hurtLo', 'fly', 'down', 'getup', 'dizzy'].includes(o.st) && t - L.stT > 6 && !(o.stun > 0)) issue('stuck', `${who} завис в состоянии «${o.st}» > 6 с`, false, who + 'st' + o.st);
      // спрайт прыгнул: сдвиг больше 90 px за кадр без скорости
      const jump = Math.hypot(o.x - L.x, o.y - L.y);
      if (dt > 0 && dt < 0.1 && jump > 90 && Math.hypot(o.vx || 0, o.vy || 0) * dt * 3 < jump && !o.held && !(o.held === undefined && o.grabbed)) issue('visual', `${who} телепортировался на ${Math.round(jump)} px (${o.st}/${o.mv || '-'})`, false, who + 'tp');
      // висит в воздухе / стоит не на полу / скользит стоя
      if (o.air && o.st !== 'climb' && !o.held) { L.airT = (L.airT || 0) + dt; if (L.airT > 3) issue('visual', `${who} висит в воздухе > 3 с (${o.st}/${o.mv || '-'})`, false, who + 'air' + P.id); } else L.airT = 0;
      if (!o.air && o.st !== 'climb' && !o.held && floorsY.length && Math.min(...floorsY.map(y => Math.abs(o.y - y))) > 12 && !(o.dropT > 0)) issue('visual', `${who} стоит не на полу (y=${Math.round(o.y)})`, false, who + 'floor' + P.id);
      if (o.st === 'idle' && !o.mv && Math.abs(o.vx || 0) > 30) { L.slideT = (L.slideT || 0) + dt; if (L.slideT > 0.5) issue('visual', `${who} скользит стоя (vx=${Math.round(o.vx)})`, false, who + 'slide'); } else L.slideT = 0;
      if ((o.inv || 0) > 3) issue('logic', `${who} неуязвим слишком долго (${o.inv.toFixed(1)} с)`, false, who + 'inv');
      // кадр за концом листа (анимация просит кадр, которого нет — молча повторяется последний)
      try { const [sh, fi] = o.cur(); const at = window.HB_A && HB_A[o.atlas()]; const n = at && at.sheets[sh] ? at.sheets[sh].length : 0; if (n && fi >= n) issue('visual', `${who}: кадр ${fi} в листе «${sh}» из ${n} (${o.st}/${o.mv || '-'})`, false, who + sh + fi); } catch (e) {}
      // разворот туда-сюда (от джойстика игрока — не баг: последний ввод был < 0,4 с назад)
      if (L.dir !== undefined && L.dir !== o.dir && !(o.hero && QA.lastInput > T() - 0.4)) { (L.flips = L.flips || []).push(t); L.flips = L.flips.filter(x => x > t - 1); if (L.flips.length > 5) issue('visual', `${who} дёргается: разворот ${L.flips.length} раз за секунду`, false, who + 'flip'); }
      L.dir = o.dir;
      L.x = o.x; L.y = o.y; last.set(o, L);
    }
    // управление: жмут стрелки/удары 3 с, а Кэт стоит и не бьёт
    const h = g.hero, busy = h.dead || h.stun > 0 || h.st === 'climb' || g.endT > 0 || g.hero.held || ['hurtHi', 'hurtLo', 'fly', 'down', 'getup', 'dizzy'].includes(h.st);
    const pressing = QA.inputs.some(([tt, k]) => tt > T() - 0.3 && k[0] === '+');
    const L = last.get(h);
    if (pressing && !busy && !h.mv && h.st === 'idle' && L) { if (!noRespSince) noRespSince = t; if (t - noRespSince > 3) issue('input', 'Управление не отвечает: клавиши жмут, Кэт стоит 3 с', false, 'noresp' + P.id); }
    else noRespSince = 0;
    if (h.st === 'block' && !h.mv && !HELD.has('KeyL') && !HELD.has('KeyC') && !QA.touchBlock) { QA.blkT = (QA.blkT || 0) + dt; if (QA.blkT > 1.5) issue('input', 'Кэт осталась в блоке, кнопку блока отпустили 1,5 с назад', false, 'blockstuck'); } else QA.blkT = 0;
    if (h.held && (h.held.dead || !g.foes.includes(h.held))) issue('logic', 'Кэт держит врага, который уже мёртв/исчез', false, 'heldghost');
    if (h.held && Math.abs(h.held.x - h.x) > 200) issue('visual', 'Захваченный враг далеко от рук Кэт', false, 'heldfar');
    // «залипла» кнопка: Кэт идёт или блокирует, а ни пальца, ни клавиши нет
    if ((h.st === 'walk' || h.st === 'block') && !h.mv && !HELD.size && !FING.size && !g.endT) { QA.ghostT = (QA.ghostT || 0) + dt; if (QA.ghostT > 0.8) issue('input', `Кэт ${h.st === 'walk' ? 'идёт' : 'блокирует'} сама: ни пальца, ни клавиши (кнопка «залипла»)`, false, 'ghost' + h.st); } else QA.ghostT = 0;
    // волна застряла: врагов нет, панель не пройдена, 20 с
    const alive = g.foes.filter(o => !o.dead).length, wk = P.id + ':' + g.wave + ':' + alive;
    if (wk !== waveKey) { waveKey = wk; waveSince = t; }
    if (!alive && g.wave < (P.waves || []).length && t - waveSince > 20) issue('stuck', `Волна ${g.wave + 1} на «${P.id}» не началась за 20 с`, false, 'wave' + wk);
    if (g.foes.length > 40) issue('logic', `Слишком много врагов в списке (${g.foes.length})`, false, 'foes');
    if (g.shots.length > 60) issue('logic', `Снаряды не удаляются (${g.shots.length})`, false, 'shots');
  }
  requestAnimationFrame(check);

  // ---- отправка на сервер (у игрока; боты и автотест — нет) ----
  const Q = [];
  function queue(it) { if (SEND) Q.push(it); }
  function flush(extra) {
    if (!SEND || (!Q.length && !extra)) return;
    const body = JSON.stringify({ sid, uid, ua: navigator.userAgent.slice(0, 160), app: /wv|Android/.test(navigator.userAgent) ? 'android' : 'web', fps: QA.fps, issues: Q.splice(0, 20), extra: extra || null });
    try { fetch(URL_QA + 'report', { method: 'POST', body, headers: { 'Content-Type': 'text/plain' }, keepalive: body.length < 60000 }).catch(() => {}); QA.sent++; } catch (e) {}
  }
  setInterval(() => flush(), 30000);
  addEventListener('visibilitychange', () => document.hidden && flush());

  // ---- кнопка «Сообщить о баге» в паузе ----
  function addBugBtn() {
    const row = document.querySelector('#pause .row'); if (!row || document.getElementById('paBug')) return;
    const b = document.createElement('div'); b.className = 'btn'; b.id = 'paBug'; b.textContent = '🐞 Баг';
    b.addEventListener('pointerdown', e => {
      e.stopPropagation();
      const rep = { type: 'player', msg: 'Игрок нажал «Баг»', at: +T().toFixed(1), state: snap(), inputs: QA.inputs.slice(-80), img: shot() };
      QA.issues.push(rep); Q.push(rep); flush({ bug: true });
      b.textContent = '✔ Отправлено'; setTimeout(() => { b.textContent = '🐞 Баг'; }, 2500);
    });
    row.appendChild(b);
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', addBugBtn); else addBugBtn();
})();
