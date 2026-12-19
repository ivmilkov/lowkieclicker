// ===== НОВОГОДНЕЕ ОБНОВЛЕНИЕ =====
// Подключается ПОСЛЕ script.js и casino.js, до cloud.js. Здесь:
//  1) зимний дизайн: снегопад, гирлянда, снеговик, большие синие снежинки по углам (раз в минуту);
//  2) кнопка «новогодний ивент» (пока только таймер до 20 декабря);
//  3) кнопка «адвент-календарь» (с 4 по 31 декабря, одна ячейка в день).
(function () {
  'use strict';
  if (window.__winterLoaded) return;
  window.__winterLoaded = true;

  // ---------- даты (по локальному времени игрока) ----------
  const ADV_YEAR = 2026;
  const ADV_FIRST = 4;                                  // первая ячейка: 4 декабря
  const ADV_LAST = 31;                                  // последняя ячейка: 31 декабря
  const ADV_START = new Date(ADV_YEAR, 11, ADV_FIRST, 0, 0, 0).getTime();
  const ADV_END = new Date(ADV_YEAR + 1, 0, 1, 0, 0, 0).getTime(); // с 1 января открывать уже нечего
  const NY_START = new Date(ADV_YEAR, 11, 20, 0, 0, 0).getTime();  // старт ивента: 20 декабря
  const EVENT_END = new Date(ADV_YEAR + 1, 0, 3, 23, 59, 59).getTime(); // конец ивента: 3 января, после него пропадают кнопки
  const DECOR_END = new Date(ADV_YEAR + 1, 0, 5, 0, 0, 0).getTime();    // новогодний дизайн (снег, гирлянда, цвета) остаётся до 5 января

  // убрать зимнюю цветовую палитру и отступы (файл winter.css)
  function dropWinterCss() {
    document.querySelectorAll('link[href*="winter.css"]').forEach(l => l.remove());
  }
  if (Date.now() > DECOR_END) { dropWinterCss(); return; } // праздник закончился: ни дизайна, ни кнопок

  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const fmt = n => { try { return Number(n).toLocaleString('ru-RU'); } catch (e) { return String(n); } };
  function rndf() {
    try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; } catch (e) { return Math.random(); }
  }
  function hms(secs) {
    secs = Math.max(0, Math.floor(secs));
    return pad(Math.floor(secs / 3600)) + ':' + pad(Math.floor((secs % 3600) / 60)) + ':' + pad(secs % 60);
  }
  function setText(el, t) { if (el && el.textContent !== t) el.textContent = t; }

  // =====================================================================
  // 1. ЗИМНИЙ ДИЗАЙН
  // =====================================================================
  const layer = document.createElement('div');
  layer.id = 'winterLayer';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML =
    '<canvas id="snowCanvas"></canvas>' +
    '<svg id="wtGarland"></svg>' +
    '<svg class="wt-drift wt-drift-l" viewBox="0 0 150 46" preserveAspectRatio="none"><path d="M0 46 L0 24 Q22 8 48 20 Q74 32 100 16 Q125 4 150 22 L150 46 Z" fill="#dff0ff" opacity=".92"/><path d="M0 46 L0 34 Q30 22 60 32 Q96 44 150 30 L150 46 Z" fill="#a9d3f5" opacity=".75"/></svg>' +
    '<svg class="wt-drift wt-drift-r" viewBox="0 0 150 46" preserveAspectRatio="none"><path d="M0 46 L0 24 Q22 8 48 20 Q74 32 100 16 Q125 4 150 22 L150 46 Z" fill="#dff0ff" opacity=".92"/><path d="M0 46 L0 34 Q30 22 60 32 Q96 44 150 30 L150 46 Z" fill="#a9d3f5" opacity=".75"/></svg>' +
    '<svg class="wt-snowman" viewBox="0 0 80 100">' +
      '<circle cx="40" cy="76" r="22" fill="#f4faff" stroke="#bcd9f2" stroke-width="2"/>' +
      '<circle cx="40" cy="44" r="16" fill="#f8fcff" stroke="#bcd9f2" stroke-width="2"/>' +
      '<rect x="26" y="24" width="28" height="6" rx="2" fill="#22304a"/><rect x="31" y="9" width="18" height="17" rx="3" fill="#2b3b5c"/><rect x="31" y="20" width="18" height="4" fill="#d8465a"/>' +
      '<circle cx="34" cy="41" r="2.2" fill="#1b2438"/><circle cx="46" cy="41" r="2.2" fill="#1b2438"/>' +
      '<path d="M40 46 L55 49 L40 51 Z" fill="#ff8a2b"/>' +
      '<path d="M26 54 Q40 62 54 54 L56 61 Q40 69 24 61 Z" fill="#d8465a"/>' +
      '<circle cx="40" cy="72" r="2" fill="#1b2438"/><circle cx="40" cy="82" r="2" fill="#1b2438"/>' +
      '<path d="M20 72 L6 62" stroke="#5a3a1c" stroke-width="3" stroke-linecap="round"/>' +
      '<g class="arm"><path d="M60 70 L74 56 M70 60 L76 62 M70 60 L72 52" stroke="#5a3a1c" stroke-width="3" stroke-linecap="round" fill="none"/></g>' +
    '</svg>' +
    '<div id="wtFlakes"></div>';
  document.body.appendChild(layer);

  // ----- гирлянда -----
  function buildGarland() {
    const svg = $('wtGarland');
    if (!svg) return;
    const W = Math.max(280, window.innerWidth);
    const segs = Math.max(4, Math.round(W / 78));
    const S = W / segs, dip = 9;
    const colors = ['#ff4d5e', '#ffd25a', '#5ac8ff', '#5be39a'];
    let wire = '', bulbs = '', n = 0;
    for (let i = 0; i < segs; i++) {
      const x0 = i * S, x1 = x0 + S, cx = x0 + S / 2;
      wire += 'M' + x0.toFixed(1) + ' 3 Q' + cx.toFixed(1) + ' ' + (3 + dip * 2) + ' ' + x1.toFixed(1) + ' 3 ';
      [0.2, 0.4, 0.6, 0.8].forEach(t => {
        const u = 1 - t;
        const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
        const y = u * u * 3 + 2 * u * t * (3 + dip * 2) + t * t * 3;
        const col = colors[n % 4];
        bulbs += '<line x1="' + x.toFixed(1) + '" y1="' + y.toFixed(1) + '" x2="' + x.toFixed(1) + '" y2="' + (y + 2).toFixed(1) + '" stroke="#0b2a1d" stroke-width="1.6"/>' +
          '<circle class="glow s' + (n % 3 + 1) + '" cx="' + x.toFixed(1) + '" cy="' + (y + 6).toFixed(1) + '" r="6" fill="' + col + '"/>' +
          '<ellipse class="bulb s' + (n % 3 + 1) + '" cx="' + x.toFixed(1) + '" cy="' + (y + 6).toFixed(1) + '" rx="2.5" ry="3.5" fill="' + col + '"/>';
        n++;
      });
    }
    svg.setAttribute('viewBox', '0 0 ' + W + ' 30');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.innerHTML = '<path class="wire" d="' + wire + '"/><path class="wire2" d="' + wire + '"/>' + bulbs;
  }
  buildGarland();
  let rsz;
  window.addEventListener('resize', () => { clearTimeout(rsz); rsz = setTimeout(() => { buildGarland(); sizeSnow(); }, 200); });

  // ----- снегопад (canvas) -----
  const cv = $('snowCanvas');
  const ctx = cv.getContext('2d');
  let flakes = [], cw = 0, ch = 0, dpr = 1;
  function sizeSnow() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    cw = window.innerWidth; ch = window.innerHeight;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    const want = Math.max(40, Math.min(110, Math.round(cw * ch / 8500)));
    while (flakes.length < want) flakes.push(newFlake(true));
    flakes.length = want;
  }
  function newFlake(anywhere) {
    const big = rndf() < 0.16;
    return {
      x: rndf() * cw, y: anywhere ? rndf() * ch : -10,
      r: big ? 2.6 + rndf() * 1.8 : 0.9 + rndf() * 1.7,
      vy: big ? 32 + rndf() * 26 : 18 + rndf() * 30,
      ph: rndf() * 6.28, am: 8 + rndf() * 22, sp: 0.5 + rndf() * 1.1,
      a: big ? 0.9 : 0.55 + rndf() * 0.4
    };
  }
  sizeSnow();
  let last = performance.now(), tt = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; tt += dt;
    if (!document.hidden) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      const wind = Math.sin(tt * 0.25) * 14; // лёгкий порыв ветра
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.ph += f.sp * dt;
        f.x += (Math.sin(f.ph) * f.am * 0.35 + wind) * dt;
        if (f.y > ch + 8) { Object.assign(f, newFlake(false)); f.x = rndf() * cw; }
        if (f.x < -10) f.x = cw + 10; else if (f.x > cw + 10) f.x = -10;
        ctx.globalAlpha = f.a;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ----- большие синие снежинки по углам, раз в минуту -----
  function flakeSVG() {
    let arms = '';
    for (let i = 0; i < 6; i++) {
      arms += '<g transform="rotate(' + i * 60 + ')"><path d="M0 0 L0 -44 M0 -30 L-10 -40 M0 -30 L10 -40 M0 -18 L-7 -25 M0 -18 L7 -25"/></g>';
    }
    return '<svg viewBox="-50 -50 100 100"><g stroke="#9ddcff" stroke-width="3.4" stroke-linecap="round" fill="none">' + arms + '</g><circle r="5" fill="#e9f8ff"/></svg>';
  }
  function spawnFlake() {
    const holder = $('wtFlakes');
    if (!holder || document.hidden) return;
    const corners = [
      { left: '2vw', top: '58px' },
      { right: '2vw', top: '58px' },
      { left: '2vw', bottom: '88px' },
      { right: '2vw', bottom: '88px' }
    ];
    const el = document.createElement('div');
    el.className = 'wt-flake';
    Object.assign(el.style, corners[Math.floor(rndf() * corners.length)]);
    el.innerHTML = flakeSVG();
    holder.appendChild(el);
    setTimeout(() => el.remove(), 7200);
  }
  setInterval(spawnFlake, 60000);
  setTimeout(spawnFlake, 9000); // первая — сразу после запуска, чтобы было видно

  // =====================================================================
  // 2. ОКНА: «новогодний ивент» и «адвент-календарь»
  // =====================================================================
  const BACK = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>';

  function makeModal(id, title, body) {
    const m = document.createElement('div');
    m.id = id;
    m.className = 'history-modal wt-modal';
    m.innerHTML =
      '<div class="hm-header"><button class="back-arrow" data-close="' + id + '">' + BACK + '</button>' +
      '<div class="hm-title">' + title + '</div></div>' +
      '<div class="hm-list-container wt-body">' + body + '<div style="height:30px"></div></div>';
    document.body.appendChild(m);
    m.querySelector('[data-close]').addEventListener('click', () => m.classList.remove('open'));
    return m;
  }

  // ----- новогодний ивент (пока только таймер) -----
  const nyModal = makeModal('nyModal', '🎄 Новогодний ивент',
    '<div class="ny-hero">' +
      '<div class="ny-name" id="nyName">до старта ивента</div>' +
      '<div class="ny-count" id="nyCount">' +
        '<div class="ny-cell"><b id="nyD">0</b><span>дней</span></div>' +
        '<div class="ny-cell"><b id="nyH">00</b><span>часов</span></div>' +
        '<div class="ny-cell"><b id="nyM">00</b><span>минут</span></div>' +
        '<div class="ny-cell"><b id="nyS">00</b><span>секунд</span></div>' +
      '</div>' +
      '<div class="ny-sub" id="nySub">ивент стартует 20 декабря</div>' +
      '<div class="ny-error" id="nyErr"><b>⚠ Ивент ещё не запущен</b><span>Он пока не готов. Нужно немного подождать: как только ивент запустят, он появится здесь.</span></div>' +
    '</div>' +
    '<div class="ny-foot">а пока открывай ячейки адвент-календаря: каждый день с 4 по 31 декабря там лежат монеты или алмазы</div>');

  function tickNY() {
    const left = NY_START - Date.now();
    const err = $('nyErr'), cnt = $('nyCount');
    if (left > 0) {
      const s = Math.floor(left / 1000);
      setText($('nyD'), String(Math.floor(s / 86400)));
      setText($('nyH'), pad(Math.floor((s % 86400) / 3600)));
      setText($('nyM'), pad(Math.floor((s % 3600) / 60)));
      setText($('nyS'), pad(s % 60));
      setText($('nyName'), 'до старта ивента');
      setText($('nySub'), 'ивент стартует 20 декабря');
      err.classList.remove('show'); cnt.style.display = 'flex';
    } else {
      // время вышло, а самого ивента в этой версии ещё нет
      setText($('nyName'), 'новогодний ивент');
      setText($('nySub'), '');
      cnt.style.display = 'none';
      err.classList.add('show');
    }
  }

  // ----- адвент-календарь -----
  const advModal = makeModal('advModal', '🎁 Адвент-календарь',
    '<div class="adv-board">' +
      '<div class="adv-info"><span class="adv-chip" id="advChipOpen">открыто 0 из 28</span><span class="adv-chip" id="advChipToday">сегодня</span></div>' +
      '<div class="adv-grid" id="advGrid"></div>' +
      '<div class="adv-foot"><div class="t" id="advT">—</div><div class="v" id="advV">—</div><div class="h" id="advH"></div>' +
        '<div class="adv-total"><div><img src="images/monetka.png" alt=""><span id="advSumC">0</span></div><div><img src="images/diamond.png" alt=""><span id="advSumD">0</span></div></div>' +
      '</div>' +
    '</div>' +
    '<div class="adv-rules">одна ячейка в день, на сегодняшнюю дату. пропущенный день уже не открыть. в ячейках лежат монеты или алмазы, до 1 000 000 монет в пересчёте на алмазы</div>');
  advModal.insertAdjacentHTML('beforeend',
    '<div class="adv-toast" id="advToast"></div>' +
    '<div class="adv-reveal" id="advReveal"><div class="adv-card" id="advCard"></div></div>');

  function advState() {
    if (!state.advent || typeof state.advent !== 'object') state.advent = { opened: {} };
    if (!state.advent.opened || typeof state.advent.opened !== 'object') state.advent.opened = {};
    return state.advent;
  }
  function startOfToday() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  // статус ячейки: open — открыта, today — можно открыть сейчас, future — ещё рано, missed — день прошёл
  function doorStatus(day) {
    if (advState().opened[day]) return 'open';
    const now = Date.now();
    if (now >= ADV_END) return 'missed';
    if (now < ADV_START) return 'future';
    const cell = new Date(ADV_YEAR, 11, day).getTime(), today = startOfToday();
    if (cell === today) return 'today';
    return cell > today ? 'future' : 'missed';
  }
  function shortAmt(cur, a) {
    if (cur === 'diamonds') return fmt(a);
    if (a >= 1000000) return (a / 1000000).toString().replace('.', ',') + ' млн';
    if (a >= 1000) return Math.round(a / 1000) + ' тыс';
    return String(a);
  }

  // что выпадет: монеты или алмазы, суммарно не больше 1 000 000 монет (560 алмазов ≈ 1 млн по курсу)
  function rollReward(day) {
    const r = rndf();
    let tier;
    if (day === ADV_LAST) tier = rndf() < 0.5 ? 3 : 2;        // финальная ячейка всегда щедрая
    else tier = r < 0.50 ? 0 : r < 0.85 ? 1 : r < 0.97 ? 2 : 3;
    const coin = [[10000, 50000], [50000, 200000], [200000, 500000], [500000, 1000000]][tier];
    const dia = [[5, 25], [25, 100], [100, 280], [280, 560]][tier];
    if (rndf() < 0.55) {
      let a = coin[0] + Math.floor(rndf() * (coin[1] - coin[0] + 1));
      a = Math.min(1000000, Math.max(coin[0], Math.round(a / 1000) * 1000)); // круглые суммы
      return { c: 'coins', a: a };
    }
    return { c: 'diamonds', a: dia[0] + Math.floor(rndf() * (dia[1] - dia[0] + 1)) };
  }

  let toastTimer;
  function toast(msg) {
    const t = $('advToast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function renderGrid() {
    const grid = $('advGrid');
    let html = '';
    for (let day = ADV_FIRST; day <= ADV_LAST; day++) {
      const st = doorStatus(day);
      const rec = advState().opened[day];
      const inner = rec
        ? '<img src="images/' + (rec.c === 'diamonds' ? 'diamond' : 'monetka') + '.png" alt=""><b>' + shortAmt(rec.c, rec.a) + '</b><small>' + (rec.c === 'diamonds' ? 'алмазов' : 'монет') + '</small>'
        : '<small>пусто</small>';
      html += '<button class="adv-door c' + (day % 4) + ' ' + st + (st === 'open' ? ' open' : '') + '" data-day="' + day + '">' +
        '<div class="adv-in">' + inner + '</div>' +
        '<div class="adv-front"><span class="adv-star">✦</span><span class="adv-num">' + day + '</span><span class="adv-mon">декабря</span><span class="adv-knob"></span>' +
          (st === 'future' || st === 'missed' ? '<span class="adv-lock">' + (st === 'missed' ? '✖' : '🔒') + '</span>' : '') + '</div>' +
        (st === 'today' ? '<span class="adv-tag">сегодня</span>' : '') +
        '</button>';
    }
    grid.innerHTML = html;
    advDayKey = startOfToday();
  }
  let advDayKey = 0;

  function updateAdvInfo() {
    const opened = Object.keys(advState().opened).length;
    const total = ADV_LAST - ADV_FIRST + 1;
    setText($('advChipOpen'), 'открыто ' + opened + ' из ' + total);
    const now = Date.now(), d = new Date();
    setText($('advChipToday'), now >= ADV_START && now < ADV_END ? 'сегодня ' + d.getDate() + ' декабря' : 'календарь не идёт');
    let sc = 0, sd = 0;
    Object.values(advState().opened).forEach(r => { if (r && r.c === 'coins') sc += r.a; else if (r && r.c === 'diamonds') sd += r.a; });
    setText($('advSumC'), fmt(sc)); setText($('advSumD'), fmt(sd));

    const nextMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const T = $('advT'), V = $('advV'), H = $('advH');
    if (now < ADV_START) {
      setText(T, 'календарь откроется через'); setText(V, hms((ADV_START - now) / 1000)); setText(H, 'первая ячейка: 4 декабря');
    } else if (now >= ADV_END) {
      setText(T, 'календарь закончился'); setText(V, '🎄'); setText(H, 'ячейки больше не открываются. ждём новогодний ивент');
    } else {
      const today = d.getDate(), st = doorStatus(today);
      if (st === 'today') {
        setText(T, 'сегодняшняя ячейка сгорит через'); setText(V, hms((nextMidnight - now) / 1000)); setText(H, 'нажми на светящуюся ячейку «' + today + '» и забери подарок');
      } else if (today >= ADV_LAST) {
        setText(T, 'последняя ячейка открыта'); setText(V, '🎉'); setText(H, 'открывать больше нечего. кнопка останется до конца ивента');
      } else {
        setText(T, 'следующая ячейка через'); setText(V, hms((nextMidnight - now) / 1000)); setText(H, 'сегодняшний подарок уже у тебя');
      }
    }
  }

  let advBusy = false;
  function openDoor(day, el) {
    if (advBusy) return;
    const st = doorStatus(day);
    if (st === 'open') { showReveal(day, advState().opened[day], false); return; }
    if (st === 'future') { toast(Date.now() < ADV_START ? 'календарь ещё не начался' : 'эта ячейка откроется ' + day + ' декабря'); return; }
    if (st === 'missed') { toast(Date.now() >= ADV_END ? 'календарь закончился' : 'этот день ты пропустил: ячейку уже не открыть'); return; }
    advBusy = true;
    const rw = rollReward(day);
    const rec = { c: rw.c, a: rw.a, ts: Date.now() };
    advState().opened[day] = rec;
    if (rw.c === 'coins') {
      state.total = Number(state.total || 0) + rw.a;
    } else {
      if (!state.diamonds) state.diamonds = { total: 0, lastTs: Date.now(), upgrades: {} };
      state.diamonds.total = Number(state.diamonds.total || 0) + rw.a;
    }
    try { addHistory('income', 'Адвент-календарь · ' + day + ' декабря', '+' + fmt(rw.a) + ' ' + (rw.c === 'diamonds' ? 'алм.' : 'монет')); } catch (e) {}
    try { save(); } catch (e) {}
    try { updateUI(); } catch (e) {}
    el.classList.add('opening');
    setTimeout(() => {
      renderGrid(); updateAdvInfo();
      showReveal(day, rec, true);
      advBusy = false;
    }, 760);
  }

  function showReveal(day, rec, fresh) {
    const card = $('advCard');
    const dia = rec.c === 'diamonds';
    card.innerHTML =
      '<div class="day">' + day + ' декабря</div>' +
      '<h3>' + (fresh ? 'Ты открыл ячейку!' : 'Подарок из ячейки') + '</h3>' +
      '<div class="adv-gift"><div class="adv-rays"></div><img src="images/' + (dia ? 'diamond' : 'monetka') + '.png" alt=""></div>' +
      '<div class="adv-amt">+' + fmt(rec.a) + '<small>' + (dia ? 'алмазов' : 'монет') + (fresh ? ' уже на твоём балансе' : '') + '</small></div>' +
      '<button class="adv-ok" id="advOk">' + (fresh ? 'Ура!' : 'Закрыть') + '</button>';
    $('advReveal').classList.add('show');
    if (fresh) {
      for (let i = 0; i < 18; i++) {
        const s = document.createElement('i');
        s.className = 'adv-spark';
        const a = rndf() * 6.2832, dist = 70 + rndf() * 110, size = 3 + rndf() * 5;
        s.style.left = '50%'; s.style.top = '120px'; s.style.width = s.style.height = size + 'px';
        s.style.setProperty('--dx', (Math.cos(a) * dist).toFixed(0) + 'px');
        s.style.setProperty('--dy', (Math.sin(a) * dist).toFixed(0) + 'px');
        s.style.animationDelay = (rndf() * 0.25).toFixed(2) + 's';
        card.appendChild(s);
      }
    }
    $('advOk').addEventListener('click', () => $('advReveal').classList.remove('show'));
  }

  $('advGrid').addEventListener('click', e => {
    const b = e.target.closest('.adv-door');
    if (b) openDoor(Number(b.dataset.day), b);
  });
  $('advReveal').addEventListener('click', e => { if (e.target.id === 'advReveal') $('advReveal').classList.remove('show'); });

  // =====================================================================
  // 3. КНОПКИ ПОД «ИСТОРИЕЙ ОПЕРАЦИЙ»
  // =====================================================================
  const ARROW = '<svg class="wt-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>';
  function makeWidget(id, cls, icon, title, descId, descText, withBadge) {
    const b = document.createElement('button');
    b.type = 'button'; b.id = id; b.className = 'wt-widget ' + cls;
    b.innerHTML = '<span class="wt-shine"></span><div class="wt-icon">' + icon + '</div>' +
      '<div class="wt-content"><div class="wt-title">' + title + '</div><div class="wt-desc" id="' + descId + '">' + descText + '</div></div>' +
      (withBadge ? '<span class="wt-badge" id="' + id + 'Badge">!</span>' : '') + ARROW;
    return b;
  }
  const hist = $('historyWidget');
  const nyBtn = makeWidget('openNYBtn', 'ny', '🎄', 'Новогодний ивент', 'nyDesc', 'Старт 20 декабря', true);
  const advBtn = makeWidget('openAdventBtn', 'advent', '🎁', 'Адвент-календарь', 'advDesc', 'Подарок каждый день', true);
  if (hist && hist.parentNode) {
    hist.parentNode.insertBefore(nyBtn, hist.nextSibling);
    hist.parentNode.insertBefore(advBtn, nyBtn.nextSibling);
  }
  nyBtn.addEventListener('click', () => {
    // с 20 декабря кнопка открывает настоящий ивент (santa.js), до этого — таймер
    if (Date.now() >= NY_START && window.SantaEvent) { window.SantaEvent.open(); return; }
    tickNY(); nyModal.classList.add('open');
  });
  advBtn.addEventListener('click', () => { renderGrid(); updateAdvInfo(); advModal.classList.add('open'); });

  function refreshButtons() {
    const now = Date.now();
    if (now > DECOR_END) { // 5 января: убираем и дизайн
      nyBtn.remove(); advBtn.remove(); nyModal.remove(); advModal.remove(); layer.remove();
      dropWinterCss();
      return false;
    }
    if (now > EVENT_END) { // ивент закончился: кнопки пропадают, а снег, гирлянда и цвета остаются ещё до 5 января
      nyBtn.remove(); advBtn.remove(); nyModal.remove(); advModal.remove();
      return true;
    }
    // ивент
    if (now < NY_START || !window.SantaEvent) {
      setText($('nyDesc'), now < NY_START ? 'Старт 20 декабря' : 'Ивент ещё не запущен');
      $('openNYBtnBadge').classList.remove('on');
    } else {
      setText($('nyDesc'), window.SantaEvent.desc());
      $('openNYBtnBadge').classList.toggle('on', window.SantaEvent.ready());
    }
    // календарь
    const today = new Date().getDate();
    const can = now >= ADV_START && now < ADV_END && doorStatus(today) === 'today';
    $('openAdventBtnBadge').classList.toggle('on', can);
    if (now < ADV_START) setText($('advDesc'), 'Откроется 4 декабря');
    else if (now >= ADV_END) setText($('advDesc'), 'Календарь закончился');
    else if (can) setText($('advDesc'), 'Подарок ждёт тебя');
    else setText($('advDesc'), 'Открыто ' + Object.keys(advState().opened).length + ' из ' + (ADV_LAST - ADV_FIRST + 1));
    return true;
  }

  // раз в секунду: таймеры и смена дня
  setInterval(() => {
    if (!refreshButtons()) return;
    if (nyModal.classList.contains('open')) tickNY();
    if (advModal.classList.contains('open')) {
      if (startOfToday() !== advDayKey && !advBusy) renderGrid(); // наступил новый день: перерисовать ячейки
      updateAdvInfo();
    }
  }, 1000);
  refreshButtons();
})();
