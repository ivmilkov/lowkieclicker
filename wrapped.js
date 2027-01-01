// ===== ИТОГИ ГОДА В ЛОУКИ КЛИКЕРЕ =====
// Подключается после script.js (и casino.js, winter.js, santa.js), до cloud.js.
// Данные берутся из игры: история операций (вместе с серверным архивом), лудка, адвент, Дед Мороз, таблица лидеров.
// Новое, что игра раньше не считала (максимум монет, дни подряд, тапы, обгоны), копится в state.wrap
// и синхронизируется с Telegram вместе с прогрессом.
(function () {
  'use strict';
  if (window.__wrappedLoaded) return;
  window.__wrappedLoaded = true;

  const YEAR = 2026;
  const WRAP_END = new Date(YEAR + 1, 0, 31, 23, 59, 59).getTime(); // кнопка живёт до 31 января
  const $ = id => document.getElementById(id);
  const fmt = n => { try { return Number(n).toLocaleString('ru-RU'); } catch (e) { return String(n); } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const dayKey = ts => { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const keyToTs = k => { const p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12).getTime(); };
  const dateWords = ts => { const d = new Date(ts); return d.getDate() + ' ' + MONTHS[d.getMonth()]; };
  function plural(n, a, b, c) { n = Math.abs(n) % 100; const m = n % 10; if (n > 10 && n < 20) return c; if (m > 1 && m < 5) return b; if (m === 1) return a; return c; }

  // ---------- то, что копится в state.wrap: сбор статистики живёт в script.js ----------
  const W = () => (window.LowkieStats ? window.LowkieStats.W() : null);
  const track = () => { if (window.LowkieStats) window.LowkieStats.track(); };

  // ---------- Дед Мороз для слайда (чтобы итоги работали без santa.js) ----------
  const SANTA_STAGES = ['сугроб', 'малыш Морозко', 'подросший Морозко', 'юный волшебник', 'Морозко с мешком', 'молодой Мороз', 'Мороз с бородкой', 'Мороз и первый гном', 'Дед Мороз-подмастерье', 'пушистый Дед Мороз', 'Дед Мороз и олень', 'Дед Мороз-волшебник', 'Дед Мороз и два оленя', 'Дед Мороз и двое гномов', 'Дед Мороз и тройка оленей', 'сказочный Дед Мороз', 'Дед Мороз и Снегурочка', 'Дед Мороз с командой', 'новогодний богатырь', 'Мороз-силач', 'великий Дед Мороз', 'золотой Дед Мороз', 'Дед Мороз-гигант', 'Дед Мороз-босс'];
  const MAX_STAGE = SANTA_STAGES.length - 1;
  const SK = '#f6c9a0', SKS = '#c99468', RED = '#d6231a', REDS = '#8f1510', WH = '#fff', WHS = '#d8e6f2';
  function figSanta(cx, by, s, st) {
    let g = '<g transform="translate(' + cx + ' ' + by + ') scale(' + s.toFixed(3) + ')">';
    if (st >= 8) {
      g += '<line x1="44" y1="-4" x2="44" y2="-88" stroke="#c9a15a" stroke-width="3.5" stroke-linecap="round"/>'
        + '<circle cx="44" cy="-92" r="6" fill="#bfeaff" stroke="#6fb6e8" stroke-width="2"/>'
        + (st >= 11 ? '<path d="M44 -103 L44 -81 M33 -92 L55 -92" stroke="#e8f8ff" stroke-width="1.8" class="sg-tw"/>' : '');
    }
    g += '<ellipse cx="-12" cy="-3" rx="11" ry="6" fill="#222"/><ellipse cx="12" cy="-3" rx="11" ry="6" fill="#222"/>'
      + '<path d="M-30 -6 Q-34 -40 -24 -68 Q0 -78 24 -68 Q34 -40 30 -6 Z" fill="' + RED + '" stroke="' + REDS + '" stroke-width="2.5" stroke-linejoin="round"/>'
      + '<rect x="-5" y="-66" width="10" height="56" rx="4" fill="' + WH + '"/>'
      + '<rect x="-33" y="-12" width="66" height="9" rx="4.5" fill="' + WH + '" stroke="' + WHS + '" stroke-width="1"/>'
      + '<rect x="-31" y="-38" width="62" height="8" fill="' + (st >= 21 ? '#d9a400' : '#262626') + '"/>'
      + '<rect x="-6" y="-40" width="12" height="12" rx="2" fill="#ffd35a" stroke="#a67c00" stroke-width="1.5"/>';
    // руки
    const arm = m => {
      const x = v => m * v;
      return '<path d="M' + x(26) + ' -62 Q' + x(46) + ' -44 ' + x(40) + ' -26" stroke="' + REDS + '" stroke-width="13" fill="none" stroke-linecap="round"/>'
        + '<path d="M' + x(26) + ' -62 Q' + x(46) + ' -44 ' + x(40) + ' -26" stroke="' + RED + '" stroke-width="9" fill="none" stroke-linecap="round"/>'
        + '<circle cx="' + x(40) + '" cy="-24" r="5.5" fill="' + WH + '" stroke="' + WHS + '" stroke-width="1"/>';
    };
    g += arm(-1) + arm(1);
    // голова
    g += '<circle cx="0" cy="-82" r="15" fill="' + SK + '" stroke="' + SKS + '" stroke-width="1.5"/>';
    const bl = st < 5 ? 6 : (st < 9 ? 14 : 24);
    g += '<path d="M-15 -80 Q-17 ' + (-80 + bl) + ' 0 ' + (-76 + bl) + ' Q17 ' + (-80 + bl) + ' 15 -80 Q0 -70 -15 -80 Z" fill="' + WH + '" stroke="' + WHS + '" stroke-width="1.5"/>'
      + '<path d="M-8 -79 Q0 -74 8 -79 Q4 -83 0 -80 Q-4 -83 -8 -79 Z" fill="' + WH + '" stroke="' + WHS + '"/>'
      + '<circle cx="-5.5" cy="-86" r="1.7" fill="#222"/><circle cx="5.5" cy="-86" r="1.7" fill="#222"/><circle cx="0" cy="-82" r="3.2" fill="#e8998a"/>';
    // шапка
    g += '<path d="M-16 -91 Q-14 -122 14 -118 Q26 -116 22 -104 Q8 -108 16 -91 Z" fill="' + RED + '" stroke="' + REDS + '" stroke-width="2.2"/>'
      + '<ellipse cx="0" cy="-91" rx="18" ry="6" fill="' + WH + '" stroke="' + WHS + '" stroke-width="1.5"/>'
      + '<circle cx="22" cy="-104" r="5.5" fill="' + WH + '" stroke="' + WHS + '" stroke-width="1.3"/>';
    if (st === MAX_STAGE) {
      g += '<path d="M-14 -93 L-12 -108 L-6 -98 L0 -112 L6 -98 L12 -108 L14 -93 Z" fill="#bfeaff" stroke="#6fb6e8" stroke-width="2" stroke-linejoin="round"/>';
    }
    return g + '</g>';
  }
  function sackSVG(x, y, s, n) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s.toFixed(3) + ')">'
      + '<path d="M-16 0 Q-22 -26 -10 -38 L10 -38 Q22 -26 16 0 Z" fill="#a66a2e" stroke="#6b4118" stroke-width="2"/>'
      + '<path d="M-10 -38 Q0 -45 10 -38" stroke="#d9b777" stroke-width="3" fill="none"/>'
      + '<rect x="-8" y="-50" width="10" height="10" rx="1.5" fill="#2f6bd6" stroke="#1d4a99" stroke-width="1.2"/><rect x="-4" y="-50" width="2" height="10" fill="#ffd35a"/>'
      + (n > 1 ? '<rect x="2" y="-48" width="9" height="9" rx="1.5" fill="#1f8f4e" stroke="#146b38" stroke-width="1.2"/><rect x="5.5" y="-48" width="2" height="9" fill="#fff"/>' : '')
      + '</g>';
  }
  function reindeerSVG(x, y, s, nose) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s.toFixed(3) + ')">'
      + '<ellipse cx="0" cy="-22" rx="22" ry="12" fill="#8a5a2b" stroke="#5a3a18" stroke-width="2"/>'
      + '<path d="M-14 -12 L-14 0 M-6 -12 L-6 0 M8 -12 L8 0 M16 -12 L16 0" stroke="#5a3a18" stroke-width="4" stroke-linecap="round"/>'
      + '<path d="M14 -28 L26 -44" stroke="#8a5a2b" stroke-width="8" stroke-linecap="round"/>'
      + '<circle cx="30" cy="-48" r="8" fill="#9b6a38" stroke="#5a3a18" stroke-width="2"/>'
      + '<circle cx="36" cy="-46" r="3.2" fill="' + (nose ? '#ff3b30' : '#3a2412') + '"/><circle cx="28" cy="-51" r="1.5" fill="#111"/>'
      + '<path d="M26 -55 L22 -68 M24 -62 L18 -64 M32 -55 L36 -68 M34 -62 L40 -64" stroke="#d9b777" stroke-width="2.4" stroke-linecap="round" fill="none"/>'
      + '</g>';
  }
  function gnomeSVG(x, y, s, c) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s.toFixed(3) + ')">'
      + '<rect x="-9" y="-18" width="18" height="18" rx="5" fill="' + c + '" stroke="#000" stroke-opacity=".35" stroke-width="1.5"/>'
      + '<circle cx="0" cy="-26" r="8" fill="' + SK + '"/>'
      + '<path d="M-9 -28 L0 -52 L9 -28 Z" fill="' + c + '" stroke="#000" stroke-opacity=".35" stroke-width="1.5"/>'
      + '<path d="M-8 -24 Q0 -10 8 -24 Z" fill="' + WH + '"/><circle cx="-3" cy="-28" r="1.2" fill="#222"/><circle cx="3" cy="-28" r="1.2" fill="#222"/>'
      + '<circle cx="0" cy="-52" r="3" fill="' + WH + '"/></g>';
  }
  function snegSVG(x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s.toFixed(3) + ')">'
      + '<path d="M-14 0 Q-18 -30 -9 -48 L9 -48 Q18 -30 14 0 Z" fill="#5aa8ff" stroke="#2c6fb5" stroke-width="2"/>'
      + '<rect x="-16" y="-6" width="32" height="6" rx="3" fill="' + WH + '"/>'
      + '<path d="M-10 -60 Q-14 -40 -9 -32 M10 -60 Q14 -40 9 -32" stroke="#c98a3a" stroke-width="5" fill="none" stroke-linecap="round"/>'
      + '<circle cx="0" cy="-58" r="10" fill="' + SK + '" stroke="' + SKS + '" stroke-width="1"/>'
      + '<path d="M-10 -64 L-7 -80 L-2 -69 L0 -82 L2 -69 L7 -80 L10 -64 Z" fill="#bfeaff" stroke="#6fb6e8" stroke-width="1.6" stroke-linejoin="round"/>'
      + '<circle cx="-3.5" cy="-59" r="1.3" fill="#222"/><circle cx="3.5" cy="-59" r="1.3" fill="#222"/><path d="M-3 -54 Q0 -51 3 -54" stroke="#c0505a" stroke-width="1.2" fill="none"/></g>';
  }
  function getSantaSVG(stage) {
    const defs = '<defs>'
      + '<radialGradient id="sgGlow"><stop offset="0" stop-color="#bfeaff" stop-opacity=".55"/><stop offset="1" stop-color="#5aa8ff" stop-opacity="0"/></radialGradient>'
      + '<radialGradient id="sgAura"><stop offset="0" stop-color="#ffd35a" stop-opacity=".6"/><stop offset="1" stop-color="#ffd35a" stop-opacity="0"/></radialGradient>'
      + '</defs>';
    const ground = '<ellipse cx="120" cy="198" rx="100" ry="12" fill="#000" opacity=".4"/>'
      + '<path d="M10 200 Q40 184 80 192 T170 190 T236 198 L236 206 L10 206 Z" fill="#dff0ff" opacity=".9"/>';
    const drift = '<path d="M40 200 Q70 150 120 150 Q170 150 200 200 Z" fill="#eaf5ff" stroke="#b9d8f2" stroke-width="2"/>'
      + '<path d="M70 190 Q90 170 110 176" stroke="#cfe6f8" stroke-width="3" fill="none" stroke-linecap="round"/>';
    const sparks = (n) => {
      const pts = [[44, 70], [196, 56], [30, 130], [210, 120], [96, 36], [160, 40], [70, 100], [176, 96]].slice(0, n);
      return pts.map((p, i) => '<path class="sg-tw" style="animation-delay:' + (i * 0.35) + 's" d="M' + p[0] + ' ' + (p[1] - 5) + ' L' + p[0] + ' ' + (p[1] + 5) + ' M' + (p[0] - 5) + ' ' + p[1] + ' L' + (p[0] + 5) + ' ' + p[1] + '" stroke="#e8f8ff" stroke-width="1.8" stroke-linecap="round"/>').join('');
    };
    let inner = '';
    if (stage < 0) {
      inner = drift + '<ellipse cx="120" cy="170" rx="28" ry="9" fill="none" stroke="#8fd8ff" stroke-width="2" stroke-dasharray="5 5" opacity=".7"/>' + sparks(3);
    } else if (stage === 0) {
      inner = drift
        + '<path d="M118 160 Q116 140 124 134" stroke="#d6231a" stroke-width="10" fill="none" stroke-linecap="round"/>'
        + '<circle cx="126" cy="130" r="9" fill="' + WH + '" stroke="' + WHS + '" stroke-width="1.5"/>'
        + '<text x="150" y="130" font-size="16" fill="#bfeaff" font-weight="800" class="sg-tw">z</text><text x="162" y="116" font-size="12" fill="#bfeaff" font-weight="800" class="sg-tw" style="animation-delay:.5s">z</text>'
        + sparks(4);
    } else {
      const boss = stage === MAX_STAGE;
      let s = boss ? 1.42 : Math.min(1.28, 0.46 + stage * 0.037);
      const cx = stage >= 10 ? 104 : 120;
      let by = 198;
      if (stage === 1) { s = 0.78; by = 192; }       // Морозко выглядывает из сугроба
      else if (stage === 2) { s = 0.88; by = 198; }
      let back = '';
      if (stage >= 22) back += '<circle cx="' + cx + '" cy="' + (by - 70 * s) + '" r="' + (boss ? 118 : 96) + '" fill="url(#sgAura)" opacity="' + (boss ? 1 : 0.6) + '"/>';
      else if (stage >= 13) back += '<circle cx="' + cx + '" cy="' + (by - 60 * s) + '" r="' + (60 + stage * 2.5) + '" fill="url(#sgGlow)" opacity="' + (0.35 + (stage - 13) * 0.05).toFixed(2) + '"/>';
      // олени (позади)
      const nDeer = stage >= 18 ? 4 : stage >= 14 ? 3 : stage >= 12 ? 2 : stage >= 10 ? 1 : 0;
      const dx = [150, 171, 192, 213];
      for (let i = nDeer - 1; i >= 0; i--) back += reindeerSVG(dx[i], 178 + (i % 2) * 3, 0.42, i === 0);
      // гномы
      const nGnome = stage >= 17 ? 3 : stage >= 13 ? 2 : stage >= 7 ? 1 : 0;
      const gc = ['#2f9e57', '#2f6bd6', '#c04bd6'];
      let front = '';
      for (let i = 0; i < nGnome; i++) front += gnomeSVG(18 + i * 17, 200, 0.5, gc[i]);
      if (stage >= 16) front += snegSVG(196, 200, 0.62);
      const sackX = cx - 46 * s;
      const sack = stage >= 3 ? sackSVG(sackX, by - 2, Math.min(1.1, 0.5 + s * 0.45), stage >= 6 ? 2 : 1) : '';
      let santa = figSanta(cx, by, s, stage);
      let cover = '';
      if (stage <= 2) { // Морозко ещё стоит по пояс в сугробе
        cover = '<path d="M30 204 Q60 ' + (stage === 1 ? 158 : 164) + ' 120 ' + (stage === 1 ? 160 : 166) + ' Q180 ' + (stage === 1 ? 158 : 164) + ' 210 204 Z" fill="#eaf5ff" stroke="#b9d8f2" stroke-width="2"/>';
      }
      inner = back + sack + front + santa + cover + sparks(stage >= 15 ? 8 : stage >= 8 ? 5 : 3);
    }
    return '<svg class="sg-svg stage-' + stage + '" viewBox="0 0 240 210" xmlns="http://www.w3.org/2000/svg">' + defs + ground + inner + '</svg>';
  }

  // ---------- разбор истории операций ----------
  const num2 = x => parseFloat(String(x).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
  function parseAmt(a) {
    const m = /([\d][\d\s\u00a0\u202f]*(?:,\d+)?)\s*(монет|алм)/.exec(String(a == null ? '' : a));
    if (!m) return null;
    const v = num2(m[1]);
    return Number.isFinite(v) ? { v, unit: m[2] === 'алм' ? 'd' : 'c' } : null;
  }
  // в одной записи бывают сразу и монеты, и алмазы: «+12 500 монет +20 алм.»
  function parseBoth(a) {
    const s = String(a == null ? '' : a), r = { c: 0, d: 0 };
    let m = /([\d][\d\s\u00a0\u202f]*(?:,\d+)?)\s*монет/.exec(s); if (m) r.c = num2(m[1]) || 0;
    m = /([\d][\d\s\u00a0\u202f]*(?:,\d+)?)\s*алм/.exec(s); if (m) r.d = num2(m[1]) || 0;
    return r;
  }
  function category(it) {
    const t = String(it.title || '');
    if (/^Лудка/.test(t)) return 'casino';
    if (/Колесо Фортуны/.test(t)) return 'wheel';
    if (/^Маленький/.test(t)) return 'mini';
    if (/Пассивный доход|\(Пассив\)/.test(t)) return 'passive';
    if (/Биржа/.test(t)) return 'exchange';
    if (/^Адвент/.test(t)) return 'advent';
    if (/^Новый год/.test(t)) return 'ny';
    if (/Угадай число/.test(t)) return 'guess';
    if (/Покупка Скина/.test(t)) return 'skin';
    if (/(Покупка|Продажа) [\d\s\u00a0\u202f.,]+ алмаз/.test(t)) return 'trade';
    if (it.type === 'spend') return 'upgrade';
    return 'other';
  }
  const CAT_NAME = {
    casino: ['🎰', 'лудка'], wheel: ['🎡', 'колесо фортуны'], mini: ['🎯', 'ловля маленького лоуки'],
    passive: ['🏦', 'пассивный доход'], exchange: ['📈', 'биржа'], advent: ['🎁', 'адвент-календарь'],
    ny: ['🎅', 'новогодний ивент'], guess: ['🔢', 'угадай число'], skin: ['🎭', 'скины'],
    trade: ['💱', 'торговля алмазами'], upgrade: ['⚡', 'прокачки']
  };

  // имя игрока для итогов: ник из Telegram (имя и фамилия), а не @юзернейм
  function playerName() {
    try { if (state.nickOverride && state.nickname) return String(state.nickname); } catch (e) {}
    try {
      const u = window.Telegram && Telegram.WebApp && Telegram.WebApp.initDataUnsafe && Telegram.WebApp.initDataUnsafe.user;
      if (u) {
        const n = [u.first_name, u.last_name].filter(Boolean).join(' ').trim();
        if (n) return n;
        if (u.username) return u.username;
      }
    } catch (e) {}
    const nn = state.nickname && state.nickname !== 'telegram_nik' ? String(state.nickname).replace(/^@/, '') : '';
    return nn || 'игрок';
  }

  async function collectData() {
    try { if (typeof loadAllArchive === 'function') await Promise.race([loadAllArchive(), new Promise(r => setTimeout(r, 9000))]); } catch (e) {}
    const w = W() || {};
    let items = [];
    try { items = (typeof historyAll === 'function' ? historyAll() : (state.history || [])).filter(it => it && it.date >= new Date(YEAR, 0, 1).getTime()); } catch (e) {}
    const D = {
      nick: playerName(),
      ops: items.length, cats: {}, hours: new Array(24).fill(0), perDay: {},
      spend: null, income: null, spentUpg: 0, spentSkins: 0, incomeCoins: 0, spentCoins: 0
    };
    const dayset = new Set(w.days || []);
    let firstTs = w.first || Date.now();
    items.forEach(it => {
      const cat = category(it);
      const a = parseAmt(it.amount);
      if (it.date) {
        const k = dayKey(it.date); dayset.add(k); D.perDay[k] = (D.perDay[k] || 0) + 1;
        D.hours[new Date(it.date).getHours()]++;
        if (it.date < firstTs) firstTs = it.date;
      }
      if (cat !== 'other') D.cats[cat] = (D.cats[cat] || 0) + 1;
      if (!a) return;
      if (a.unit === 'c') {
        if (it.type === 'spend') {
          D.spentCoins += a.v;
          if (cat === 'upgrade' || cat === 'skin') D.spentUpg += a.v;
          if (cat === 'skin') D.spentSkins += a.v;
          if (cat !== 'trade' && (!D.spend || a.v > D.spend.v)) D.spend = { v: a.v, title: it.title, date: it.date };
        } else if (it.type === 'income') {
          D.incomeCoins += a.v;
          if (cat !== 'trade' && (!D.income || a.v > D.income.v)) D.income = { v: a.v, title: it.title, date: it.date };
        }
      }
    });
    D.firstTs = firstTs;
    D.dayset = dayset;
    // дни подряд
    const days = Array.from(dayset).sort();
    let best = 0, cur = 0, prev = null, bestEnd = null;
    days.forEach(k => {
      const t = keyToTs(k);
      cur = (prev !== null && Math.round((t - prev) / 86400000) === 1) ? cur + 1 : 1;
      if (cur > best) { best = cur; bestEnd = k; }
      prev = t;
    });
    D.bestStreak = best; D.bestStreakEnd = bestEnd; D.activeDays = days.length;
    // текущая серия
    let now = 0; const today = new Date();
    for (let i = 0; i < 400; i++) { const k = dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i, 12).getTime()); if (dayset.has(k)) now++; else if (i > 0) break; else continue; }
    D.curStreak = now;
    // самый активный день и час
    let bd = null; Object.keys(D.perDay).forEach(k => { if (!bd || D.perDay[k] > D.perDay[bd]) bd = k; });
    D.busyDay = bd ? { key: bd, n: D.perDay[bd] } : null;
    let ph = 0; D.hours.forEach((n, h) => { if (n > D.hours[ph]) ph = h; });
    D.peakHour = D.ops >= 5 ? ph : null;
    // монеты и алмазы
    D.coins = Math.floor(Number(state.total) || 0);
    D.dia = Math.floor(Number(state.diamonds && state.diamonds.total) || 0);
    D.peakCoins = Math.max(w.peakCoins || 0, D.coins);
    D.peakDia = Math.max(w.peakDia || 0, D.dia);
    D.taps = w.taps || 0;
    D.level = (typeof getLevelInfo === 'function') ? getLevelInfo(D.coins) : null;
    // лудка
    const cs = state.casino && state.casino.stats;
    D.casino = null;
    if (cs) {
      const c = cs.coins || {}, d = cs.diamonds || {};
      const played = (c.played || 0) + (d.played || 0);
      if (played > 0) D.casino = { played, bestC: c.best || 0, bestD: d.best || 0, netC: Math.round((c.won || 0) - (c.bet || 0)), netD: Math.round(((d.won || 0) - (d.bet || 0)) * 100) / 100, betC: c.bet || 0 };
    }
    // ивент и адвент
    D.advent = state.advent && state.advent.opened ? Object.keys(state.advent.opened).length : 0;
    const sg = state.santa;
    D.santa = sg && sg.planted ? { stage: (sg.stage || 0) + 1, idx: sg.stage || 0, coins: sg.totalCoins || 0, dia: sg.totalDiamonds || 0, upg: Object.keys(sg.upg || {}).filter(k => k !== 'auto').reduce((a, k) => a + (Number(sg.upg[k]) || 0), 0), auto: !!(sg.upg && sg.upg.auto) } : null;
    // скины
    const sk = state.skins || {};
    D.skinOwned = Object.keys(sk.owned || {}).filter(k => sk.owned[k]).length;
    D.skinEq = sk.equipped || null;
    D.overtakes = (w.overtakes || []).slice();
    D.bestRank = w.bestRank || 0; D.lastRank = w.lastRank || 0;
    // герой года
    const ranked = Object.keys(D.cats).sort((a, b) => D.cats[b] - D.cats[a]);
    D.topCats = ranked.slice(0, 4).map(k => ({ k, n: D.cats[k] }));
    D.persona = persona(D, ranked);
    extra(D, items);
    return D;
  }


  // ---------- дополнительные данные: из текущего состояния игры (работает и для тех, у кого мало истории) ----------
  const HW_STAGES = ['семечко','росток','крепкий росток','завязь','крошка-тыковка','маленькая тыковка','зелёная тыковка','рыжая тыковка','пухлая тыква','круглая тыква','крупная тыква','большая тыква','огромная тыква','тыква с резьбой','весёлый фонарь','тыква-фонарь','свирепый фонарь','зловещая тыква','тыква-новичок','тыква-спортсмен','крепыш','железная тыква','тыква-громила','тыква-качок'];
  const HW_START = new Date(YEAR, 9, 27).getTime(), HW_END = new Date(YEAR, 10, 3, 23, 59, 59).getTime();
  function tierSpent(tiers, st) {
    if (!st) return 0; let sum = 0;
    const cur = Number(st.currentTier) || 0;
    for (let i = 0; i < tiers.length && i < cur; i++) sum += tiers[i].cost * tiers[i].max;
    if (tiers[cur]) sum += tiers[cur].cost * (Number(st.purchasesInTier) || 0);
    return sum;
  }
  function extra(D, items) {
    const g = n => { try { return (0, eval)(n); } catch (e) { return undefined; } };
    // сила прямо сейчас
    D.power = { click: 0, energy: 0, passive: 0, mini: 0 };
    try { D.power.click = getPerClick(); } catch (e) {}
    try { D.power.energy = getMaxEnergy(); } catch (e) {}
    try { const lv = Number(state.passive && state.passive.level) || 0; D.power.passive = (typeof PASSIVE_RATES !== 'undefined' ? PASSIVE_RATES[lv] : 0) || 0; D.power.passiveLv = lv; } catch (e) {}
    try { D.power.mini = getMiniReward(); } catch (e) {}
    // сколько вложено в прокачки (считаем по текущим уровням, поэтому работает и за время до истории)
    let inv = 0;
    try { inv += tierSpent(MULTICLICK_TIERS, state.multiclick) + tierSpent(MULTIENERGY_TIERS, state.multienergy) + tierSpent(MULTIMINI_TIERS, state.multimini); } catch (e) {}
    try { const lv = Number(state.passive && state.passive.level) || 0; for (let i = 1; i <= lv && i < PASSIVE_COSTS.length; i++) inv += PASSIVE_COSTS[i]; } catch (e) {}
    try { if (state.upgrades && state.upgrades.plus20) inv += 20000; } catch (e) {}
    D.invested = inv;
    let sk = 0; const skins = [];
    try { const ow = (state.skins && state.skins.owned) || {}; Object.keys(ow).forEach(k => { if (ow[k] && SKINS[k]) { sk += SKINS[k].price || 0; skins.push({ id: k, name: SKINS[k].name, src: SKINS[k].src }); } }); } catch (e) {}
    D.skinsList = skins; D.skinsValue = sk;
    D.lifetime = D.coins + inv + sk;
    D.upgCount = 0;
    try { D.upgCount = (state.multiclick ? (state.multiclick.currentTier * 5 + (state.multiclick.purchasesInTier || 0)) : 0) + (Number(state.passive && state.passive.level) || 0); } catch (e) {}
    try { const dm = (state.diamonds && state.diamonds.upgrades) || {}; D.diaUpg = Object.keys(dm).filter(k => dm[k]).length; } catch (e) { D.diaUpg = 0; }
    D.exchange = !!(state.stockExchange && (state.stockExchange.active || state.stockExchange.startTs));
    // звание
    try { const i = getLevelInfo(D.coins); D.lvl = i; } catch (e) {}
    // друзья
    try { const r = window.LowkieRef && window.LowkieRef.data && window.LowkieRef.data(); D.friends = r ? (r.count || 0) : 0; D.friendList = r && r.list ? r.list.slice(0, 4).map(f => f.n || 'игрок') : []; } catch (e) { D.friends = 0; D.friendList = []; }
    // подсчёты по истории
    const games = {}, byWd = new Array(7).fill(0), byMonth = new Array(12).fill(0);
    let wheel = 0, wheelBest = null, mini = 0, miniSum = 0, passiveSum = 0, night = 0, buyD = 0, sellD = 0, advSum = 0;
    items.forEach(it => {
      const t = String(it.title || ''), d = new Date(it.date || 0), a = parseAmt(it.amount);
      if (it.date) { byWd[(d.getDay() + 6) % 7]++; byMonth[d.getMonth()]++; if (d.getHours() < 5) night++; }
      let m;
      if ((m = /^Лудка · (.+?)( ×.*)?$/.exec(t))) { const nm = m[1]; if (it.type === 'spend') games[nm] = (games[nm] || 0) + 1; }
      if (/Колесо Фортуны/.test(t)) { wheel++; if (a && a.unit === 'c' && (!wheelBest || a.v > wheelBest)) wheelBest = a.v; }
      if (/^Маленький/.test(t)) { mini++; if (a) miniSum += a.v; }
      if (/Пассивный доход|\(Пассив\)/.test(t) && a && a.unit === 'c') passiveSum += a.v;
      if (/Покупка [\d\s\u00a0\u202f.,]+ алмаз/.test(t)) buyD++;
      if (/Продажа [\d\s\u00a0\u202f.,]+ алмаз/.test(t)) sellD++;
      if (/^Адвент/.test(t) && a) advSum++;
    });
    const gl = Object.keys(games).sort((x, y) => games[y] - games[x]);
    D.favGame = gl.length ? { n: gl[0], c: games[gl[0]] } : null;
    D.wheel = { n: wheel, best: wheelBest };
    D.mini = { n: mini, sum: miniSum };
    D.passiveSum = passiveSum; D.night = night; D.trade = { buy: buyD, sell: sellD };
    D.byWd = byWd; D.byMonth = byMonth;
    // хэллоуин: из сохранённой тыквы (на устройстве), из копии в итогах и из истории операций
    const hw = { stage: -1, coins: 0, dia: 0, upg: 0, spent: 0, sweets: 0, tricks: 0, found: false };
    let pk = state.pumpkin;
    try { if (!pk) { const raw = localStorage.getItem('lowkie_pumpkin_v1'); if (raw) pk = JSON.parse(raw); } } catch (e) {}
    const w = W(); if (!pk && w && w.hw) pk = w.hw;
    if (pk && typeof pk === 'object') {
      hw.found = true;
      hw.stage = Math.max(hw.stage, Number(pk.stage) || 0);
      hw.coins = Math.max(hw.coins, Number(pk.totalCoins) || 0); hw.dia = Math.max(hw.dia, Number(pk.totalDiamonds) || 0);
      hw.upg = Object.keys(pk.upg || {}).reduce((a, k) => a + (Number(pk.upg[k]) || 0), 0);
    }
    let hc = 0, hd = 0, hu = 0, hs = 0, sw = 0, tr = 0, hstage = -1, hany = false;
    items.forEach(it => {
      const t = String(it.title || ''); if (!/^Хэллоуин/.test(t)) return; hany = true;
      const a = parseAmt(it.amount);
      if (/^Хэллоуин: тыква( \(|$| 🍀)/.test(t) && it.type === 'income') { const bo = parseBoth(it.amount); hc += bo.c; hd += bo.d; }
      if (/\(ур\.\d+\)/.test(t) && it.type === 'spend' && a) { hu++; hs += a.v; }
      if (/^Хэллоуин: сладость/.test(t)) sw++;
      if (/^Хэллоуин: гадость/.test(t)) tr++;
      if (/тыква выросла/.test(t)) { const idx = HW_STAGES.indexOf(String(it.amount)); if (idx > hstage) hstage = idx; }
    });
    if (hany) { hw.found = true; hw.coins = Math.max(hw.coins, hc); hw.dia = Math.max(hw.dia, hd); hw.upg = Math.max(hw.upg, hu); hw.spent = hs; hw.sweets = sw; hw.tricks = tr; hw.stage = Math.max(hw.stage, hstage); }
    D.hw = hw;
  }

  function persona(D, ranked) {
    const night = D.hours.slice(0, 5).reduce((a, b) => a + b, 0);
    const share = D.ops ? night / D.ops : 0;
    const top = ranked[0];
    if (D.casino && D.casino.played >= 30 && (top === 'casino' || D.casino.played > D.ops * 0.25)) return { e: '🎰', t: 'лудоман', d: 'депы, занос, ещё депы. ты знаешь, где бьётся сердце лоуки' };
    if (share > 0.35 && D.ops > 20) return { e: '🦉', t: 'ночная сова', d: 'пока все спят, ты качаешь лоуки' };
    if (D.taps > 20000) return { e: '⚡', t: 'тапер', d: 'пальцы, которые не знают усталости' };
    if (top === 'upgrade' || top === 'skin') return { e: '🛠️', t: 'прокачер', d: 'каждая монета у тебя идёт в дело' };
    if (top === 'mini') return { e: '🎯', t: 'охотник на лоуки', d: 'ни один маленький лоуки от тебя не ушёл' };
    if (top === 'passive' || top === 'exchange') return { e: '🏦', t: 'рантье', d: 'пока ты живёшь, монеты работают за тебя' };
    if (top === 'wheel') return { e: '🍀', t: 'везунчик', d: 'колесо фортуны тебя любит' };
    if (top === 'advent' || top === 'ny') return { e: '🎅', t: 'новогодний эльф', d: 'праздник у тебя в крови' };
    if (D.bestStreak >= 7) return { e: '🔥', t: 'железный', d: 'заходить каждый день — это про тебя' };
    return { e: '🌟', t: 'лоуки-герой', d: 'твой год только набирает обороты' };
  }

  // ---------- слайды ----------
  // каждый слайд: { th: тема, em: эмодзи для фона, html(D) -> строка или null (слайд пропускается) }
  const num = (v, cls) => '<span class="wr-num ' + (cls || '') + '" data-count="' + Math.floor(v) + '">0</span>';
  function slides(D) {
    const S = [];
    const when = D.firstTs ? dateWords(D.firstTs) : null;
    const daysIn = D.firstTs ? Math.max(1, Math.round((Date.now() - D.firstTs) / 86400000) + 1) : 1;

    S.push({ th: 'intro', em: ['✨', '🪙', '💎'], confetti: true, html: () =>
      '<div class="wr-kicker r1">итоги года</div><div class="wr-big r2">' + YEAR + '</div>' +
      '<div class="wr-line r3">в лоуки кликере</div><div class="wr-sub r4">' + esc(D.nick) + ', давай посмотрим, каким был твой год</div>' +
      '<div class="wr-hint r6">тапай, чтобы листать →</div>' });

    S.push({ th: 'days', em: ['📅', '🕐'], html: () =>
      '<div class="wr-kicker r1">твой путь</div>' +
      (when ? '<div class="wr-line r2">ты с нами с</div><div class="wr-big sm r3">' + esc(when) + '</div>' : '') +
      '<div class="wr-line r4">это ' + num(daysIn, 'inl') + ' ' + plural(daysIn, 'день', 'дня', 'дней') + ' в лоуки кликере</div>' +
      (D.ops ? '<div class="wr-sub r5">за это время в истории накопилось <b>' + fmt(D.ops) + '</b> ' + plural(D.ops, 'операция', 'операции', 'операций') + '</div>' : '') });

    S.push({ th: 'coins', em: ['🪙', '💰'], html: () =>
      '<div class="wr-kicker r1">больше всего монет</div>' +
      '<div class="wr-bignum r2">' + num(D.peakCoins) + '</div><div class="wr-line r3">монет за один раз</div>' +
      (D.level ? '<div class="wr-chip r4">сейчас ты — ' + esc(D.level.title) + '</div>' : '') +
      '<div class="wr-sub r5">' + (D.peakCoins <= D.coins ? 'пока это твой рекорд: раньше игра максимум не записывала, считаем с сегодняшнего дня' : 'а прямо сейчас у тебя ' + fmt(D.coins)) + '</div>' });

    if (D.peakDia > 0) S.push({ th: 'dia', em: ['💎', '✨'], html: () =>
      '<div class="wr-kicker r1">алмазов за раз</div>' +
      '<div class="wr-bignum r2">' + num(D.peakDia) + '</div><div class="wr-line r3">💎 твой алмазный рекорд</div>' +
      '<div class="wr-sub r4">' + (D.peakDia <= D.dia ? 'пока это твой рекорд: считаем с сегодняшнего дня' : 'блестишь так, что глазам больно') + '</div>' });

    if (D.taps > 0) S.push({ th: 'taps', em: ['👆', '⚡'], html: () =>
      '<div class="wr-kicker r1">тапы</div>' +
      '<div class="wr-bignum r2">' + num(D.taps) + '</div><div class="wr-line r3">раз ты ткнул по лоуки</div>' +
      '<div class="wr-sub r4">' + (D.taps > 50000 ? 'палец просит отпуск 🥲' : D.taps > 5000 ? 'пальцы работают как часы' : 'и это только начало') + '</div>' +
      '<div class="wr-sub sm r5">считаем с момента появления итогов</div>' });

    if (D.bestStreak >= 1 && D.activeDays >= 2) S.push({ th: 'streak', em: ['🔥', '⭐'], html: () => {
      let dots = '';
      const t = new Date();
      for (let i = 13; i >= 0; i--) { const k = dayKey(new Date(t.getFullYear(), t.getMonth(), t.getDate() - i, 12).getTime()); dots += '<i class="' + (D.dayset.has(k) ? 'on' : '') + '" style="animation-delay:' + (0.9 + (13 - i) * 0.07) + 's"></i>'; }
      return '<div class="wr-kicker r1">самая длинная серия</div>' +
        '<div class="wr-flame r2">🔥</div><div class="wr-bignum r2">' + num(D.bestStreak) + '</div>' +
        '<div class="wr-line r3">' + plural(D.bestStreak, 'день', 'дня', 'дней') + ' подряд</div>' +
        '<div class="wr-dots r4">' + dots + '</div><div class="wr-sub r5">всего активных дней: <b>' + D.activeDays + '</b>' + (D.curStreak > 1 ? ' · сейчас серия ' + D.curStreak : '') + '</div>'; } });

    if (D.spend) S.push({ th: 'spend', em: ['💸', '🧾'], html: () =>
      '<div class="wr-kicker r1">самая большая трата</div>' +
      '<div class="wr-bignum r2">' + num(D.spend.v) + '</div><div class="wr-line r3">монет разом</div>' +
      '<div class="wr-chip r4">' + esc(D.spend.title) + '</div>' +
      (D.spend.date ? '<div class="wr-sub sm r5">' + esc(dateWords(D.spend.date)) + '</div>' : '') });

    if (D.income) S.push({ th: 'income', em: ['💵', '📈'], html: () =>
      '<div class="wr-kicker r1">самый жирный заход</div>' +
      '<div class="wr-bignum r2">+' + num(D.income.v) + '</div><div class="wr-line r3">монет за одну операцию</div>' +
      '<div class="wr-chip r4">' + esc(D.income.title) + '</div>' +
      (D.income.date ? '<div class="wr-sub sm r5">' + esc(dateWords(D.income.date)) + '</div>' : '') });

    if (D.casino) S.push({ th: 'casino', em: ['🎰', '🍀', '🎲'], html: () => {
      const win = D.casino.netC >= 0;
      return '<div class="wr-kicker r1">лудка</div>' +
        '<div class="wr-bignum r2">' + num(D.casino.played) + '</div><div class="wr-line r3">' + plural(D.casino.played, 'игра', 'игры', 'игр') + ' сыграно</div>' +
        (D.casino.bestC > 0 ? '<div class="wr-chip r4">лучший занос: +' + fmt(Math.floor(D.casino.bestC)) + ' монет</div>' : '') +
        '<div class="wr-sub r5">' + (D.casino.betC > 0 ? (win ? 'ты в плюсе на <b>' + fmt(D.casino.netC) + '</b> 😎' : 'казино забрало <b>' + fmt(Math.abs(D.casino.netC)) + '</b>, но ты вернёшь 😤') : 'играл на алмазы') + '</div>'; } });

    if (D.overtakes.length || D.bestRank) S.push({ th: 'rank', em: ['🏆', '🚀'], html: () => {
      const o = D.overtakes.slice(-5).reverse();
      let list = ''; o.forEach((p, i) => { list += '<div class="wr-ov" style="animation-delay:' + (1.0 + i * 0.25) + 's">🏁 ' + esc(p.n) + '</div>'; });
      return '<div class="wr-kicker r1">гонка за топ</div>' + (D.overtakes.length
        ? '<div class="wr-line r2">ты обогнал</div><div class="wr-bignum r2">' + num(D.overtakes.length) + '</div><div class="wr-line r3">' + plural(D.overtakes.length, 'игрока', 'игроков', 'игроков') + ' по прогрессу</div><div class="wr-ovlist">' + list + '</div>'
        : '<div class="wr-line r2">твоё лучшее место в топе</div><div class="wr-bignum r2">#' + D.bestRank + '</div><div class="wr-sub r4">обгоны считаем с сегодняшнего дня — всё впереди</div>') +
        (D.bestRank && D.overtakes.length ? '<div class="wr-sub r5">лучшее место в топе: <b>#' + D.bestRank + '</b></div>' : ''); } });

    if (D.topCats.length) S.push({ th: 'cats', em: ['🎮', '⭐'], html: () => {
      const max = D.topCats[0].n; let bars = '';
      D.topCats.forEach((c, i) => { const nm = CAT_NAME[c.k] || ['•', c.k]; bars += '<div class="wr-bar" style="animation-delay:' + (0.5 + i * 0.2) + 's"><span>' + nm[0] + ' ' + esc(nm[1]) + '</span><b>' + fmt(c.n) + '</b><i style="--w:' + Math.max(8, Math.round(c.n / max * 100)) + '%;animation-delay:' + (0.8 + i * 0.2) + 's"></i></div>'; });
      const top = CAT_NAME[D.topCats[0].k] || ['•', ''];
      return '<div class="wr-kicker r1">любимое занятие</div><div class="wr-big sm r2">' + top[0] + ' ' + esc(top[1]) + '</div><div class="wr-bars">' + bars + '</div>'; } });

    if (D.peakHour !== null) S.push({ th: 'time', em: ['🌙', '☀️'], html: () => {
      const mx = Math.max.apply(null, D.hours) || 1; let cols = '';
      D.hours.forEach((n, h) => { cols += '<i class="' + (h === D.peakHour ? 'pk' : '') + '" style="--h:' + Math.max(4, Math.round(n / mx * 100)) + '%;animation-delay:' + (0.6 + h * 0.04) + 's"></i>'; });
      const h = D.peakHour, pr = h < 5 ? '🦉 ночная сова' : h < 11 ? '🐦 жаворонок' : h < 18 ? '☀️ дневной игрок' : '🌆 вечерний игрок';
      return '<div class="wr-kicker r1">твоё время</div><div class="wr-big sm r2">' + String(h).padStart(2, '0') + ':00</div><div class="wr-line r3">чаще всего ты играл в это время</div>' +
        '<div class="wr-hours r4">' + cols + '</div><div class="wr-chip r5">' + pr + '</div>'; } });

    if (D.busyDay && D.busyDay.n >= 5) S.push({ th: 'busy', em: ['⚡', '🗓️'], html: () =>
      '<div class="wr-kicker r1">самый насыщенный день</div><div class="wr-big sm r2">' + esc(dateWords(keyToTs(D.busyDay.key))) + '</div>' +
      '<div class="wr-line r3">в этот день у тебя было</div><div class="wr-bignum r3">' + num(D.busyDay.n) + '</div><div class="wr-line r4">' + plural(D.busyDay.n, 'операция', 'операции', 'операций') + '</div>' });

    if (D.spentUpg > 0 && !(D.lifetime > 0)) S.push({ th: 'upg', em: ['🛠️', '⚡'], html: () =>
      '<div class="wr-kicker r1">инвестиции в себя</div><div class="wr-bignum r2">' + num(D.spentUpg) + '</div><div class="wr-line r3">монет ушло на прокачки и скины</div>' +
      (D.skinOwned ? '<div class="wr-chip r4">скинов в коллекции: ' + D.skinOwned + '</div>' : '') });

    // --- «за всё время»: считаем по текущему состоянию игры, поэтому работает и за время до истории операций ---
    if (D.lifetime > 0) S.push({ th: 'life', em: ['💰', '🏦', '🪙'], html: () =>
      '<div class="wr-kicker r1">за всё время</div><div class="wr-line r2">ты заработал минимум</div>' +
      '<div class="wr-bignum r2">' + num(D.lifetime) + '</div><div class="wr-line r3">монет</div>' +
      (D.invested + D.skinsValue > 0 ? '<div class="wr-chip r4">из них вложил в развитие: ' + fmt(D.invested + D.skinsValue) + '</div>' : '') +
      '<div class="wr-sub sm r5">считаем по твоим прокачкам, скинам и балансу, даже за время до итогов</div>' });

    if (D.power.click > 0) S.push({ th: 'power', em: ['💪', '⚡'], html: () => {
      const rows = [['👆', 'за один тап', D.power.click], ['🔋', 'максимум энергии', D.power.energy], ['🏦', 'пассив в час', D.power.passive], ['🎯', 'за маленького лоуки', D.power.mini]].filter(r => r[2] > 0);
      return '<div class="wr-kicker r1">твоя сила</div><div class="wr-line r2">вот что ты накачал</div><div class="wr-rows">' +
        rows.map((r, i) => '<div class="wr-row" style="animation-delay:' + (0.9 + i * 0.25) + 's"><span>' + r[0] + ' ' + r[1] + '</span>' + num(r[2]) + '</div>').join('') + '</div>' +
        (D.upgCount ? '<div class="wr-sub r5">куплено прокачек: <b>' + D.upgCount + '</b></div>' : ''); } });

    if (D.ops >= 10) S.push({ th: 'wd', em: ['📆', '⭐'], html: () => {
      const names = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'], full = ['понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу', 'воскресенье'];
      const mx = Math.max.apply(null, D.byWd) || 1, pk = D.byWd.indexOf(mx);
      const cols = D.byWd.map((n, i) => '<div class="wr-col"><i class="' + (i === pk ? 'pk' : '') + '" style="--h:' + Math.max(5, Math.round(n / mx * 100)) + '%;animation-delay:' + (0.7 + i * 0.1) + 's"></i><small>' + names[i] + '</small></div>').join('');
      return '<div class="wr-kicker r1">твой день недели</div><div class="wr-line r2">больше всего ты играешь в</div><div class="wr-big sm r2">' + full[pk] + '</div><div class="wr-cols r3">' + cols + '</div>'; } });

    if (D.ops >= 10 && D.byMonth.filter(n => n > 0).length >= 2) S.push({ th: 'mon', em: ['🗓️', '✨'], html: () => {
      const full = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
      const mx = Math.max.apply(null, D.byMonth) || 1, pk = D.byMonth.indexOf(mx);
      const cols = D.byMonth.map((n, i) => '<div class="wr-col"><i class="' + (i === pk ? 'pk' : '') + '" style="--h:' + (n ? Math.max(5, Math.round(n / mx * 100)) : 2) + '%;animation-delay:' + (0.6 + i * 0.07) + 's"></i><small>' + full[i].slice(0, 1) + '</small></div>').join('');
      return '<div class="wr-kicker r1">твой месяц</div><div class="wr-big sm r2">' + full[pk] + '</div><div class="wr-line r3">самый активный месяц года</div><div class="wr-cols r3">' + cols + '</div>'; } });

    if (D.night >= 3) S.push({ th: 'night', em: ['🌙', '⭐', '🦉'], html: () =>
      '<div class="wr-kicker r1">ночная смена</div><div class="wr-bignum r2">' + num(D.night) + '</div>' +
      '<div class="wr-line r3">' + plural(D.night, 'операция', 'операции', 'операций') + ' с полуночи до 5 утра</div><div class="wr-sub r4">в это время нормальные люди спят 😴</div>' });

    if (D.favGame) S.push({ th: 'game', em: ['🎲', '🎰', '🃏'], html: () =>
      '<div class="wr-kicker r1">любимая игра в лудке</div><div class="wr-big sm r2">' + esc(D.favGame.n) + '</div>' +
      '<div class="wr-line r3">ты сыграл в неё</div><div class="wr-bignum r3">' + num(D.favGame.c) + '</div><div class="wr-line r4">' + plural(D.favGame.c, 'раз', 'раза', 'раз') + '</div>' });

    if (D.wheel.n > 0) S.push({ th: 'wheel', em: ['🎡', '🍀'], html: () =>
      '<div class="wr-kicker r1">колесо фортуны</div><div class="wr-wheel r2">🎡</div><div class="wr-bignum r2">' + num(D.wheel.n) + '</div>' +
      '<div class="wr-line r3">' + plural(D.wheel.n, 'раз', 'раза', 'раз') + ' крутанул колесо</div>' +
      (D.wheel.best ? '<div class="wr-chip r4">лучший приз: ' + fmt(D.wheel.best) + ' монет</div>' : '') });

    if (D.mini.n > 0) S.push({ th: 'mini', em: ['🎯', '🪙'], html: () =>
      '<div class="wr-kicker r1">маленький лоуки</div><div class="wr-bignum r2">' + num(D.mini.n) + '</div>' +
      '<div class="wr-line r3">' + plural(D.mini.n, 'охота', 'охоты', 'охот') + ' на маленького лоуки</div>' +
      (D.mini.sum ? '<div class="wr-chip r4">принесли ' + fmt(D.mini.sum) + ' монет</div>' : '') });

    if (D.passiveSum > 0) S.push({ th: 'pas', em: ['😴', '🏦'], html: () =>
      '<div class="wr-kicker r1">пассивный доход</div><div class="wr-line r2">пока ты занимался своими делами,<br>лоуки принёс тебе</div>' +
      '<div class="wr-bignum r3">' + num(D.passiveSum) + '</div><div class="wr-line r4">монет</div>' });

    if (D.trade.buy + D.trade.sell > 0) S.push({ th: 'trade', em: ['💱', '💎'], html: () =>
      '<div class="wr-kicker r1">биржа алмазов</div><div class="wr-bignum r2">' + num(D.trade.buy + D.trade.sell) + '</div>' +
      '<div class="wr-line r3">' + plural(D.trade.buy + D.trade.sell, 'сделка', 'сделки', 'сделок') + ' с алмазами</div><div class="wr-sub r4">купил: <b>' + D.trade.buy + '</b> · продал: <b>' + D.trade.sell + '</b></div>' });

    if (D.friends > 0) S.push({ th: 'friends', em: ['🤝', '💜'], html: () =>
      '<div class="wr-kicker r1">твоя команда</div><div class="wr-line r2">ты привёл в лоуки кликер</div><div class="wr-bignum r2">' + num(D.friends) + '</div>' +
      '<div class="wr-line r3">' + plural(D.friends, 'друга', 'друзей', 'друзей') + '</div>' +
      '<div class="wr-ovlist">' + D.friendList.map((n, i) => '<div class="wr-ov" style="animation-delay:' + (1.1 + i * 0.25) + 's">🤝 ' + esc(n) + '</div>').join('') + '</div>' });

    // --- новый год: Дед Мороз ---
    const nyOver = Date.now() > new Date(YEAR + 1, 0, 3, 23, 59, 59).getTime(); // ивент закончился 3 января
    if (D.santa || D.advent || !nyOver) S.push({ th: 'ny', em: ['❄️', '🎁', '⛄', '🦌'], html: () => {
      const sg = D.santa;
      let h = '<div class="wr-kicker r1">новогодний ивент</div>' + (nyOver ? '<div class="wr-sub r1">20 декабря — 3 января</div>' : '');
      if (sg) {
        let pic = ''; try { pic = getSantaSVG(sg.idx); } catch (e) {}
        const name = SANTA_STAGES[sg.idx] || '';
        const total = SANTA_STAGES.length;
        if (pic) h += '<div class="wr-santa r2">' + pic + '</div>';
        else h += '<div class="wr-pumpkin r2">🎅</div>';
        h += '<div class="wr-line r3">' + (nyOver ? 'твой Дед Мороз дорос до' : 'твой Дед Мороз сейчас —') + '</div><div class="wr-big sm r3">' + esc(name || ('стадия ' + sg.stage)) + '</div>' +
          '<div class="wr-sub r4">стадия ' + sg.stage + ' из ' + total + (sg.stage >= total ? ' · босс! 💪' : '') + '</div>';
        if (sg.coins || sg.dia) h += '<div class="wr-chip r4">' + (nyOver ? 'подарил за ивент ' : 'уже подарил ') + fmt(sg.coins) + ' монет и ' + fmt(sg.dia) + ' алм.</div>';
        const ex = []; if (sg.upg) ex.push('🛠️ улучшений: ' + sg.upg); if (sg.auto) ex.push('🤖 автопрокачка'); if (D.advent) ex.push('🎁 окошек адвента: ' + D.advent);
        if (ex.length) h += '<div class="wr-sub r5">' + ex.join(' · ') + '</div>';
      } else {
        h += '<div class="wr-pumpkin r2">🎅</div>' + (nyOver
          ? '<div class="wr-line r3">в этот раз Дед Мороз так и проспал в сугробе 😴</div>'
          : '<div class="wr-line r3">Дед Мороз ещё спит в сугробе</div><div class="wr-sub r4">ивент идёт до 3 января — разбуди его и получай подарки каждый час</div>') +
          (D.advent ? '<div class="wr-chip r5">🎁 окошек адвента открыто: ' + D.advent + '</div>' : '');
      }
      return h; } });

    // --- хэллоуин ---
    S.push({ th: 'hw', em: ['🎃', '👻', '🦇', '🕸️'], html: () => {
      const h = D.hw; const st = h.stage >= 0 ? HW_STAGES[Math.min(h.stage, HW_STAGES.length - 1)] : null;
      let body = '<div class="wr-kicker r1">а помнишь хэллоуин?</div><div class="wr-pumpkin r2">🎃</div><div class="wr-sub r2">27 октября — 3 ноября</div>';
      if (h.found && (st || h.coins || h.dia || h.upg || h.sweets || h.tricks)) {
        if (st) body += '<div class="wr-line r3">твоя тыква доросла до</div><div class="wr-big sm r3">' + esc(st) + '</div><div class="wr-sub r4">стадия ' + (h.stage + 1) + ' из ' + HW_STAGES.length + '</div>';
        if (h.coins || h.dia) body += '<div class="wr-chip r4">подарила ' + fmt(h.coins) + ' монет и ' + fmt(h.dia) + ' алм.</div>';
        const extra2 = []; if (h.upg) extra2.push('🛠️ улучшений: ' + h.upg); if (h.sweets) extra2.push('🍬 сладостей: ' + h.sweets); if (h.tricks) extra2.push('💀 гадостей: ' + h.tricks);
        if (extra2.length) body += '<div class="wr-sub r5">' + extra2.join(' · ') + '</div>';
      } else {
        body += '<div class="wr-line r3">ты был тут, когда лоуки<br>превратился в тыкву</div><div class="wr-sub r4">это было эпично 👻</div>';
      }
      return body; } });

    S.push({ th: 'final', em: ['🎉', '⭐', '✨'], confetti: true, final: true, html: () => {
      const cells = [
        ['🪙', 'рекорд монет', fmt(D.peakCoins)],
        D.peakDia ? ['💎', 'рекорд алмазов', fmt(D.peakDia)] : null,
        D.bestStreak ? ['🔥', 'дней подряд', String(D.bestStreak)] : null,
        D.spend ? ['💸', 'макс. трата', fmt(D.spend.v)] : null,
        D.overtakes.length ? ['🏁', 'обогнал игроков', String(D.overtakes.length)] : null,
        D.casino ? ['🎰', 'игр в лудке', fmt(D.casino.played)] : null,
        D.taps ? ['👆', 'тапов', fmt(D.taps)] : null,
        ['📅', 'дней в игре', String(daysIn)]
      ].filter(Boolean).slice(0, 6);
      return '<div class="wr-kicker r1">ты в этом году —</div><div class="wr-persona r2"><span>' + D.persona.e + '</span>' + esc(D.persona.t) + '</div>' +
        '<div class="wr-sub r3">' + esc(D.persona.d) + '</div>' +
        '<div class="wr-card r4"><div class="wr-card-h">' + esc(D.nick) + ' · лоуки кликер ' + YEAR + '</div><div class="wr-grid">' +
        cells.map(c => '<div><span>' + c[0] + '</span><small>' + c[1] + '</small><b>' + c[2] + '</b></div>').join('') + '</div></div>' +
        '<div class="wr-btns r5"><button class="wr-btn main" id="wrShare">поделиться</button><button class="wr-btn" id="wrAgain">заново</button></div>'; } });

    return S.filter(s => { try { return s.html() !== null; } catch (e) { return false; } });
  }

  // ---------- окно ----------
  const ROOT = document.createElement('div');
  ROOT.id = 'wrRoot'; ROOT.className = 'wr-root';
  ROOT.innerHTML = '<div class="wr-stage" id="wrStage"><div class="wr-bg" id="wrBg"></div><div class="wr-fx" id="wrFx"></div>' +
    '<div class="wr-top"><div class="wr-prog" id="wrProg"></div><button class="wr-x" id="wrX" aria-label="закрыть">✕</button></div>' +
    '<div class="wr-body" id="wrBody"></div><div class="wr-load" id="wrLoad"><div class="wr-spin"></div><div>собираем твой год…</div></div></div>';
  document.body.appendChild(ROOT);

  let DATA = null, SL = [], idx = 0, paused = false, timer = null, opened = false;
  const DUR = 7000;

  function buildProg() {
    const p = $('wrProg'); p.innerHTML = '';
    SL.forEach(() => { const s = document.createElement('div'); s.className = 'wr-seg'; s.innerHTML = '<i></i>'; p.appendChild(s); });
  }
  function setProg() {
    const segs = $('wrProg').children;
    for (let i = 0; i < segs.length; i++) {
      const el = segs[i].firstChild; el.style.animation = 'none'; el.style.width = i < idx ? '100%' : '0';
      segs[i].classList.toggle('cur', i === idx);
    }
    const cur = segs[idx]; if (!cur) return;
    const el = cur.firstChild; void el.offsetWidth;
    if (!SL[idx].final) { el.style.animation = 'wrFill ' + DUR + 'ms linear forwards'; el.style.animationPlayState = paused ? 'paused' : 'running'; }
    else el.style.width = '100%';
  }
  function countUp(root) {
    root.querySelectorAll('[data-count]').forEach(el => {
      const to = Number(el.getAttribute('data-count')) || 0, t0 = performance.now(), dur = Math.min(1900, 700 + Math.log10(to + 10) * 220), delay = 450;
      const step = now => {
        const p = Math.min(1, Math.max(0, (now - t0 - delay) / dur)), e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
        el.textContent = fmt(Math.floor(to * e));
        if (p < 1 && document.body.contains(el)) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }
  function particles(em, confetti) {
    const fx = $('wrFx'); fx.innerHTML = '';
    for (let i = 0; i < 16; i++) {
      const s = document.createElement('span'); s.className = 'wr-p';
      s.textContent = em[i % em.length];
      s.style.cssText = 'left:' + (Math.random() * 100) + '%;font-size:' + (14 + Math.random() * 22) + 'px;animation-duration:' + (7 + Math.random() * 7) + 's;animation-delay:' + (-Math.random() * 10) + 's;opacity:' + (0.15 + Math.random() * 0.3);
      fx.appendChild(s);
    }
    if (confetti) {
      const cols = ['#ffd166', '#ff6b9d', '#7be0ff', '#b78cff', '#7dffb2'];
      for (let i = 0; i < 46; i++) {
        const c = document.createElement('i'); c.className = 'wr-cf';
        c.style.cssText = 'left:' + (Math.random() * 100) + '%;background:' + cols[i % cols.length] + ';animation-delay:' + (Math.random() * 1.6) + 's;animation-duration:' + (2.6 + Math.random() * 2.4) + 's;transform:rotate(' + (Math.random() * 360) + 'deg)';
        fx.appendChild(c);
      }
    }
  }
  function show(i) {
    if (!SL.length) return;
    idx = Math.max(0, Math.min(SL.length - 1, i));
    const s = SL[idx], body = $('wrBody');
    $('wrStage').setAttribute('data-th', s.th);
    body.className = 'wr-body'; void body.offsetWidth;
    body.innerHTML = '<div class="wr-slide on">' + s.html() + '</div>';
    body.className = 'wr-body show';
    particles(s.em, s.confetti);
    countUp(body);
    setProg();
    const sh = $('wrShare'); if (sh) sh.onclick = share;
    const ag = $('wrAgain'); if (ag) ag.onclick = () => show(0);
  }
  function next() { if (idx < SL.length - 1) show(idx + 1); }
  function prev() { if (idx > 0) show(idx - 1); }

  function shareText() {
    const D = DATA; const parts = ['мой ' + YEAR + ' в лоуки кликере: ' + D.persona.e + ' ' + D.persona.t];
    parts.push('🪙 рекорд монет: ' + fmt(D.peakCoins));
    if (D.bestStreak) parts.push('🔥 дней подряд: ' + D.bestStreak);
    if (D.overtakes.length) parts.push('🏁 обогнал игроков: ' + D.overtakes.length);
    if (D.casino) parts.push('🎰 игр в лудке: ' + fmt(D.casino.played));
    return parts.join('\n');
  }
  function share() {
    const text = shareText();
    let link = null; try { link = window.LowkieRef && window.LowkieRef.link(); } catch (e) {}
    const tg = window.Telegram && window.Telegram.WebApp;
    if (link && tg && tg.openTelegramLink) { try { tg.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(text)); return; } catch (e) {} }
    try { navigator.clipboard.writeText(text + (link ? '\n' + link : '')); toast('скопировано — вставь в чат'); } catch (e) { toast('не удалось поделиться'); }
  }
  function toast(t) { const b = $('wrShare'); if (b) { const o = b.textContent; b.textContent = t; setTimeout(() => { b.textContent = o; }, 1800); } }

  // тап: правая часть — дальше, левая — назад; удержание — пауза
  let downAt = 0, downX = 0, downY = 0;
  const stage = $('wrStage');
  stage.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; downAt = Date.now(); downX = e.clientX; downY = e.clientY; paused = true; const c = $('wrProg').children[idx]; if (c) c.firstChild.style.animationPlayState = 'paused'; });
  const release = e => {
    if (!downAt) return; const dt = Date.now() - downAt; downAt = 0; paused = false;
    const c = $('wrProg').children[idx]; if (c) c.firstChild.style.animationPlayState = 'running';
    if (e.type === 'pointerup' && dt < 260 && Math.abs(e.clientX - downX) < 12 && Math.abs(e.clientY - downY) < 12) {
      const r = stage.getBoundingClientRect();
      if (e.clientX - r.left < r.width * 0.33) prev(); else next();
    }
  };
  stage.addEventListener('pointerup', release); stage.addEventListener('pointercancel', release);
  $('wrProg').addEventListener('animationend', e => { if (e.animationName === 'wrFill' && opened) next(); });
  document.addEventListener('keydown', e => { if (!opened) return; if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft') prev(); else if (e.key === 'Escape') close(); });
  $('wrX').addEventListener('click', close);

  async function open() {
    if (opened) return;
    opened = true; ROOT.classList.add('open'); $('wrLoad').classList.add('on'); $('wrBody').innerHTML = ''; $('wrProg').innerHTML = '';
    document.body.style.overflow = 'hidden';
    try { track(); DATA = await collectData(); SL = slides(DATA); } catch (e) { console.error('[wrapped]', e); SL = []; }
    if (!opened) return;
    $('wrLoad').classList.remove('on');
    if (!SL.length) { $('wrBody').innerHTML = '<div class="wr-slide on"><div class="wr-line">пока рано для итогов 🙂</div></div>'; return; }
    buildProg(); show(0);
    const w = W(); if (w) { w.seen = Date.now(); save(); updateBadge(); }
  }
  function close() { opened = false; ROOT.classList.remove('open'); document.body.style.overflow = ''; $('wrFx').innerHTML = ''; }
  window.LowkieWrapped = { open, close, collect: collectData };

  // ---------- кнопка на главном экране ----------
  const hist = $('historyWidget');
  let btn = null;
  function updateBadge() { const b = $('openWrappedBadge'); const w = W(); if (b) b.classList.toggle('on', !(w && w.seen)); }
  if (hist && hist.parentNode && Date.now() <= WRAP_END) {
    btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'openWrappedBtn'; btn.className = 'wr-widget';
    btn.innerHTML = '<span class="wr-shine"></span><span class="wr-spark s1">✦</span><span class="wr-spark s2">✧</span><span class="wr-spark s3">✦</span>' +
      '<div class="wr-wicon">✨</div><div class="wr-wcontent"><div class="wr-wtitle">Итоги ' + YEAR + '</div><div class="wr-wdesc">твой год в лоуки кликере</div></div>' +
      '<span class="wr-wbadge" id="openWrappedBadge">NEW</span><svg class="wr-warrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 6l6 6-6 6"/></svg>';
    hist.parentNode.insertBefore(btn, hist.nextSibling);
    btn.addEventListener('click', open);
    updateBadge(); setTimeout(updateBadge, 1500);
  }
})();
