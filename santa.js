// ===== НОВОГОДНИЙ ИВЕНТ: ДЕД МОРОЗ =====
// Подключается ПОСЛЕ script.js и winter.js. Всё состояние лежит в state.santa, поэтому
// сохраняется и синхронизируется с Telegram вместе с остальным прогрессом.
(function () {
  'use strict';
  if (window.__santaLoaded) return;
  window.__santaLoaded = true;

  // ивент идёт с 20 декабря по 3 января включительно (по локальному времени игрока)
  const EVENT_START = new Date(2026, 11, 20, 0, 0, 0).getTime();
  const EVENT_END = new Date(2027, 0, 3, 23, 59, 59).getTime();
  // новогодняя акция: 31 декабря на 24 часа (до 1 января 00:00): скидка 50% и автопрокачка
  const PROMO_START = new Date(2026, 11, 31, 0, 0, 0).getTime();
  const PROMO_END = new Date(2027, 0, 1, 0, 0, 0).getTime();
  const PROMO_DISCOUNT = 0.5;
  const isPromoActive = now => { now = now || Date.now(); return now >= PROMO_START && now < PROMO_END && now <= EVENT_END; };
  const isEventActive = now => { now = now || Date.now(); return now >= EVENT_START && now <= EVENT_END; };

  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const fmt = n => (typeof formatNum === 'function' ? formatNum(n) : String(n));
  function r2(n) {
    if (n < 100) return Math.round(n);
    const m = Math.pow(10, Math.floor(Math.log10(n)) - 1);
    return Math.round(n / m) * m;
  }
  function hms(secs) {
    secs = Math.max(0, Math.floor(secs));
    return pad(Math.floor(secs / 3600)) + ':' + pad(Math.floor((secs % 3600) / 60)) + ':' + pad(secs % 60);
  }
  function dateTime(ts) {
    const d = new Date(ts);
    return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmtMin(m) {
    const h = Math.floor(m / 60), mm = Math.round(m % 60);
    return mm ? h + ' ч ' + mm + ' м' : h + ' ч';
  }
  function setText(el, t) { if (el && el.textContent !== t) el.textContent = t; }

  // ---------- стадии: 24 штуки, при прокачке раз в 6 ч хватает на ~6 дней ----------
  const STAGE_INFO = [
    ['сугроб',                       'В сугробе кто-то сопит. Разбуди его, и он начнёт дарить подарки.'],
    ['малыш Морозко',                'Из сугроба выглянул маленький Морозко в красной шапочке.'],
    ['подросший Морозко',            'Морозко вылез по пояс и отряхнулся от снега.'],
    ['юный волшебник',               'Появился первый мешок с подарками. С него начали падать алмазы.'],
    ['Морозко с мешком',             'Мешок потяжелел: в нём звенят подарки.'],
    ['молодой Мороз',                'Вырос и отрастил первую бородку.'],
    ['Мороз с бородкой',             'Борода пушистая, шуба красная. Уже похож на настоящего.'],
    ['Мороз и первый гном',          'К нему прибежал гном-помощник и стал паковать подарки.'],
    ['Дед Мороз-подмастерье',        'Шуба стала длиннее, а в руках появился посох с ледяной звездой.'],
    ['пушистый Дед Мороз',           'Борода до пояса, подарков всё больше.'],
    ['Дед Мороз и олень',            'Прибежал первый олень и встал рядом с мешком.'],
    ['Дед Мороз-волшебник',          'Посох искрится, и подарки появляются прямо из воздуха.'],
    ['Дед Мороз и два оленя',        'Второй олень запрыгнул в упряжку.'],
    ['Дед Мороз и двое гномов',      'Второй гном принёс ещё один мешок.'],
    ['Дед Мороз и тройка оленей',    'Тройка оленей уже рвётся в путь.'],
    ['сказочный Дед Мороз',          'Всё вокруг сверкает инеем. Доход заметно растёт.'],
    ['Дед Мороз и Снегурочка',       'К нему пришла Снегурочка и помогает считать подарки.'],
    ['Дед Мороз с командой',         'Три гнома и Снегурочка: мастерская гудит.'],
    ['новогодний богатырь',          'Дед Мороз взялся за дело всерьёз: теперь он дарит ещё больше.'],
    ['Мороз-силач',                  'Плечи расправились, мешок стал огромным.'],
    ['великий Дед Мороз',            'Четыре оленя, гномы и Снегурочка. Мастерская работает день и ночь.'],
    ['золотой Дед Мороз',            'Золотой пояс и сияющая шуба. Почти босс.'],
    ['Дед Мороз-гигант',             'Он вырос выше ёлок. Остался последний шаг.'],
    ['Дед Мороз-босс',               'Огромный Дед Мороз с ледяной короной. Самые щедрые подарки во всём ивенте.']
  ];
  const MAX_STAGE = STAGE_INFO.length - 1; // 23
  const BOSS_BONUS_FROM = 18;              // с какой стадии работает «сила зимы»
  const BASE_CD_MIN = 360;                 // 6 часов
  const STAGES = STAGE_INFO.map((info, i) => ({
    name: info[0],
    text: info[1],
    coins: i === 0 ? 0 : r2(800 * Math.pow(1.33, i - 1)),
    diamonds: i < 3 ? 0 : Math.max(1, Math.round(0.9 * Math.pow(i - 1, 1.15)))
  }));

  // ---------- улучшения (во вкладке «улучшения») ----------
  const UPGRADES = [
    { id: 'fert',      icon: '🎁', name: 'мешок подарков',       max: 8, base: 20000,  ratio: 2.1,
      about: 'монеты с Деда Мороза растут', label: 'монеты', val: l => 20 * l, fmt: v => '+' + v + '%' },
    { id: 'compost',   icon: '💎', name: 'ёлочные алмазы',       max: 5, base: 40000,  ratio: 2.4,
      about: 'алмазов с Деда Мороза становится больше', label: 'алмазы', val: l => 25 * l, fmt: v => '+' + v + '%' },
    { id: 'moon',      icon: '🪄', name: 'волшебный посох',      max: 5, base: 30000,  ratio: 2.6,
      about: 'Деда Мороза можно прокачивать чаще', label: 'прокачка раз в', val: l => BASE_CD_MIN - 18 * l, fmt: fmtMin },
    { id: 'night',     icon: '🌙', name: 'новогодняя ночь',      max: 4, base: 60000,  ratio: 2.5,
      about: 'ночью (с 22:00 до 06:00) монет падает больше', label: 'ночной доход', val: l => 25 * l, fmt: v => '+' + v + '%' },
    { id: 'lucky',     icon: '🍀', name: 'счастливый подарок',   max: 5, base: 80000,  ratio: 2.4,
      about: 'иногда за час падает втрое больше монет', label: 'шанс удачи', val: l => 4 * l, fmt: v => v + '%' },
    { id: 'boss',      icon: '💪', name: 'сила зимы',            max: 5, base: 150000, ratio: 2.3,
      about: 'когда Дед Мороз становится богатырём (стадия «новогодний богатырь» и дальше), монет больше', label: 'бонус к монетам', val: l => 10 * l, fmt: v => '+' + v + '%' },
    { id: 'scarecrow', icon: '🧝', name: 'гномы-помощники',      max: 5, base: 50000,  ratio: 2.3,
      about: 'гномы собирают дополнительные алмазы каждый час', label: 'алмазов в час', val: l => 2 * l, fmt: v => '+' + v },
    { id: 'dew',       icon: '🦌', name: 'упряжка оленей',       max: 5, base: 15000,  ratio: 2.2,
      about: 'олени развозят подарки: к каждому часу добавляется фиксированная сумма монет', label: 'монет в час', val: l => 2000 * l, fmt: v => '+' + v },
    { id: 'gem',       icon: '❄️', name: 'алмазная метель',      max: 5, base: 90000,  ratio: 2.4,
      about: 'иногда за час падает втрое больше алмазов', label: 'шанс алмазной удачи', val: l => 5 * l, fmt: v => v + '%' },
    { id: 'magnate',   icon: '👑', name: 'новогодний магнат',    max: 6, base: 500000, ratio: 2.2,
      about: 'весь доход Деда Мороза умножается на множитель', label: 'весь доход', val: l => 5 * l, fmt: v => '+' + v + '%' },
    // продаётся только во время акции (31 декабря), цена фиксированная, скидка на неё не действует.
    // купленная автопрокачка остаётся до конца ивента
    { id: 'auto',      icon: '🤖', name: 'автопрокачка Деда Мороза', max: 1, fixed: 10000000, promoOnly: true,
      about: 'как только Деда Мороза можно прокачать на новую стадию, он прокачивается сам, даже если тебя нет в игре', label: 'автопрокачка', val: l => l, fmt: v => v ? 'включена' : 'выключена' }
  ];
  const upgFullCost = (u, level) => u.fixed ? u.fixed : r2(u.base * Math.pow(u.ratio, level));
  function upgCost(u, level) {
    const full = upgFullCost(u, level);
    if (u.fixed || !isPromoActive()) return full;
    return Math.max(1, Math.round(full * (1 - PROMO_DISCOUNT)));
  }
  const upgAvailable = u => !u.promoOnly || isPromoActive();

  // ---------- состояние ----------
  function newSanta() {
    return { planted: false, stage: 0, plantedTs: 0, lastGrowTs: 0, lastDropTs: 0, totalCoins: 0, totalDiamonds: 0, upg: {}, log: [] };
  }
  function ensureSanta() {
    if (!state.santa || typeof state.santa !== 'object') state.santa = newSanta();
    const p = state.santa, d = newSanta();
    for (const k in d) { if (p[k] === undefined) p[k] = d[k]; }
    if (!p.upg || typeof p.upg !== 'object') p.upg = {};
    for (const u of UPGRADES) p.upg[u.id] = Math.max(0, Math.min(u.max, Math.floor(Number(p.upg[u.id]) || 0)));
    if (!Array.isArray(p.log)) p.log = [];
    p.stage = Math.max(0, Math.min(MAX_STAGE, Number(p.stage) || 0));
    return p;
  }
  const lv = id => ensureSanta().upg[id] || 0;

  // доход в час на стадии (без удачи: она считается при начислении)
  function ratesFor(stage, night) {
    if (stage < 1) return { coins: 0, diamonds: 0 };
    const st = STAGES[stage];
    const mag = 1 + 0.05 * lv('magnate');
    let cm = 1 + 0.2 * lv('fert');
    if (stage >= BOSS_BONUS_FROM) cm += 0.1 * lv('boss');
    if (night) cm += 0.25 * lv('night');
    const dm = 1 + 0.25 * lv('compost');
    return {
      coins: Math.floor(st.coins * cm * mag) + 2000 * lv('dew'),
      diamonds: Math.round(st.diamonds * dm * mag) + 2 * lv('scarecrow')
    };
  }
  const rates = () => ratesFor(ensureSanta().stage);
  const cooldownMs = () => (BASE_CD_MIN - 18 * lv('moon')) * 60000;
  function growSecsLeft() {
    const p = ensureSanta();
    if (!p.planted || p.stage >= MAX_STAGE || !p.lastGrowTs) return 0;
    const diff = cooldownMs() - (Date.now() - p.lastGrowTs);
    return diff > 0 ? Math.ceil(diff / 1000) : 0;
  }
  function secsToDrop() {
    const p = ensureSanta();
    if (!p.planted || p.stage === 0) return -1;
    const now = Math.min(Date.now(), EVENT_END);
    const diff = 3600000 - (now - p.lastDropTs);
    return diff > 0 ? Math.ceil(diff / 1000) : 0;
  }
  function hourReward(stage, ts) {
    const h = new Date(ts).getHours();
    const r = ratesFor(stage, h >= 22 || h < 6);
    let lucky = false;
    const chance = 0.04 * lv('lucky');
    if (r.coins > 0 && chance > 0 && Math.random() < chance) { r.coins *= 3; lucky = true; }
    const gc = 0.05 * lv('gem');
    if (r.diamonds > 0 && gc > 0 && Math.random() < gc) { r.diamonds *= 3; lucky = true; }
    return { coins: r.coins, diamonds: r.diamonds, lucky: lucky };
  }

  // ---------- начисление раз в час (в том числе за время, пока игрока не было) ----------
  function accrueIfDue(skipSave, upTo) {
    const p = ensureSanta();
    if (!p.planted) return;
    const now = Math.min(upTo || Date.now(), EVENT_END);
    if (!p.lastDropTs) p.lastDropTs = now;
    const hours = Math.floor((now - p.lastDropTs) / 3600000);
    if (hours <= 0) return;
    const startTs = p.lastDropTs;
    p.lastDropTs += hours * 3600000;

    let coins = 0, dias = 0, luckyCount = 0;
    for (let k = 1; k <= Math.min(hours, 400); k++) {
      const r = hourReward(p.stage, startTs + k * 3600000);
      coins += r.coins; dias += r.diamonds;
      if (r.lucky) luckyCount++;
    }
    if (coins <= 0 && dias <= 0) return;

    state.total += coins;
    if (!state.diamonds) state.diamonds = { total: 0, lastTs: Date.now(), upgrades: {} };
    state.diamonds.total = Number(state.diamonds.total || 0) + dias;
    p.totalCoins += coins;
    p.totalDiamonds += dias;
    p.log.unshift({ ts: Date.now(), hours: hours, coins: coins, diamonds: dias, lucky: luckyCount });
    if (p.log.length > 20) p.log.length = 20;

    const parts = [];
    if (coins) parts.push('+' + fmt(coins) + ' монет');
    if (dias) parts.push('+' + fmt(dias) + ' алм.');
    addHistory('income', (hours > 1 ? 'Новый год: Дед Мороз (' + hours + ' ч.)' : 'Новый год: Дед Мороз') + (luckyCount ? ' 🍀' : ''), parts.join(' '));
    dropFx(coins, dias);

    if (!skipSave) { save(); updateUI(); }
  }

  // ---------- действия ----------
  function afterStage(stage) {
    if (stage === MAX_STAGE) {
      showAlert('твой Дед Мороз стал <strong>огромным боссом</strong> с ледяной короной! теперь он дарит максимум монет и алмазов каждый час.', 'Босс вырос!');
    } else if (stage === BOSS_BONUS_FROM) {
      showAlert('Дед Мороз превратился в <strong>новогоднего богатыря</strong>. дальше подарков будет ещё больше.', 'Новогодний богатырь');
    } else if (stage === 16) {
      showAlert('к Деду Морозу пришла <strong>Снегурочка</strong> и помогает считать подарки!', 'Снегурочка');
    }
  }
  function plant() {
    if (!isEventActive()) return;
    const p = ensureSanta();
    if (p.planted) return;
    p.planted = true;
    p.stage = 0;
    p.plantedTs = Date.now();
    p.lastDropTs = Date.now();
    p.lastGrowTs = 0; // первая прокачка доступна сразу
    addHistory('info', 'Новый год: Дед Мороз проснулся', '🎅');
    save(); updateUI();
    render(true, true);
  }
  function grow() {
    if (!isEventActive()) return;
    const p = ensureSanta();
    if (!p.planted || p.stage >= MAX_STAGE) return;
    if (growSecsLeft() > 0) return;
    accrueIfDue(true);
    p.stage += 1;
    p.lastGrowTs = Date.now();
    addHistory('info', 'Новый год: Дед Мороз вырос', STAGES[p.stage].name);
    save(); updateUI();
    render(true, true);
    afterStage(p.stage);
  }
  // автопрокачка: как только прошёл кулдаун, в том числе пока игрока не было в игре
  function autoGrow() {
    if (!isEventActive()) return;
    const p = ensureSanta();
    if (!p.planted || !p.upg.auto || p.stage >= MAX_STAGE) return;
    const now = Math.min(Date.now(), EVENT_END);
    const cd = cooldownMs();
    const startStage = p.stage;
    let guard = 0;
    while (p.stage < MAX_STAGE && guard++ < MAX_STAGE) {
      const t = p.lastGrowTs ? p.lastGrowTs + cd : now;
      if (t > now) break;
      accrueIfDue(true, t); // часы до этой стадии считаются по её ставке
      p.stage += 1;
      p.lastGrowTs = t;
    }
    if (p.stage === startStage) return;
    accrueIfDue(true);
    const n = p.stage - startStage;
    addHistory('info', n > 1 ? 'Новый год: автопрокачка Деда Мороза (+' + n + ' ст.)' : 'Новый год: автопрокачка Деда Мороза', STAGES[p.stage].name);
    save(); updateUI();
    render(true, true);
    if (p.stage >= MAX_STAGE) afterStage(MAX_STAGE);
    else if (startStage < BOSS_BONUS_FROM && p.stage >= BOSS_BONUS_FROM) afterStage(BOSS_BONUS_FROM);
  }
  function buyUpgrade(id) {
    const u = UPGRADES.find(x => x.id === id);
    if (!u || !isEventActive() || !ensureSanta().planted || !upgAvailable(u)) return;
    const level = lv(id);
    if (level >= u.max) return;
    const cost = upgCost(u, level);
    if (state.total < cost) return;
    openConfirm(u.name, fmt(cost) + ' монет', () => {
      const q = ensureSanta();
      const l = q.upg[id] || 0;
      const c = upgCost(u, l);
      if (!q.planted || l >= u.max || state.total < c || !upgAvailable(u)) return;
      accrueIfDue(true); // часы до покупки считаются по старым ставкам
      state.total -= c;
      q.upg[id] = l + 1;
      if (id === 'auto') setTimeout(autoGrow, 0); // сразу прокачиваем, если уже можно
      addHistory('spend', 'Новый год: ' + u.name + ' (ур.' + (l + 1) + ')', '-' + fmt(c) + ' монет');
      save(); updateUI();
    });
  }

  // ---------- рисуем Деда Мороза ----------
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

  // ---------- окно ивента ----------
  const modal = document.createElement('div');
  modal.id = 'sgModal';
  modal.className = 'history-modal event-modal';
  modal.innerHTML =
    '<div class="evt-fog"></div>' +
    '<div class="hm-header">' +
      '<button id="closeSg" class="back-arrow"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>' +
      '<div class="hm-title">🎅 Новогодний ивент</div>' +
      '<div class="evt-timer" id="sgTimer">...</div>' +
    '</div>' +
    '<div class="hm-list-container evt-body">' +
      '<div class="evt-hero">' +
        '<div class="evt-stage-name" id="sgStageName">сугроб</div>' +
        '<div class="evt-dots" id="sgDots"></div>' +
        '<div class="evt-santa" id="sgSanta"></div>' +
        '<div class="evt-desc" id="sgDesc"></div>' +
        '<button id="sgActionBtn" class="btn btn-start evt-action">разбудить Деда Мороза</button>' +
        '<div class="evt-hint" id="sgActionHint"></div>' +
      '</div>' +
      '<div class="evt-income">' +
        '<div class="evt-card"><div class="evt-card-label">сейчас с Деда Мороза</div>' +
          '<div class="evt-card-val"><img src="images/monetka.png" alt=""><span id="sgRateCoins">0</span><small>/ч</small></div>' +
          '<div class="evt-card-val"><img src="images/diamond.png" alt=""><span id="sgRateDia">0</span><small>/ч</small></div></div>' +
        '<div class="evt-card"><div class="evt-card-label">следующие подарки</div><div class="evt-card-big" id="sgNextDrop">—</div>' +
          '<div class="evt-card-sub">монеты и алмазы падают раз в час</div></div>' +
      '</div>' +
      '<div class="evt-total"><div class="evt-total-title">Дед Мороз подарил всего</div><div class="evt-total-row">' +
        '<div class="evt-total-item"><img src="images/monetka.png" alt=""><span id="sgTotalCoins">0</span></div>' +
        '<div class="evt-total-item"><img src="images/diamond.png" alt=""><span id="sgTotalDia">0</span></div></div></div>' +
      '<div class="evt-section-title">последние подарки</div><div id="sgLog"></div>' +
      '<div class="evt-section-title">стадии Деда Мороза</div><div id="sgStages"></div>' +
      '<div class="evt-foot">ускорить рост и увеличить доход Деда Мороза можно за монеты во вкладке «улучшения»</div>' +
      '<div style="height:30px"></div>' +
    '</div>';
  document.body.appendChild(modal);

  let lastStage = -99, logSig = '', stagesSig = '', barSig = '';
  function setBtn(btn, text, enabled) {
    btn.textContent = text;
    btn.disabled = !enabled;
    btn.classList.toggle('btn-disabled', !enabled);
    btn.classList.toggle('btn-start', enabled);
  }
  function render(force, grew) {
    const p = ensureSanta();
    const now = Date.now();
    const active = isEventActive(now);

    const left = Math.max(0, EVENT_END - now) / 1000;
    $('sgTimer').innerHTML = active ? 'до конца ивента<br>' + Math.floor(left / 86400) + 'д ' + hms(left % 86400) : (now < EVENT_START ? 'ивент ещё не начался' : 'ивент завершён');

    const viewStage = p.planted ? p.stage : -1;
    const st = STAGES[p.stage];
    $('sgStageName').textContent = p.planted ? st.name : 'спящий сугроб';

    if (force || viewStage !== barSig) {
      barSig = viewStage;
      const pct = p.planted ? Math.round((p.stage / MAX_STAGE) * 100) : 0;
      $('sgDots').innerHTML = '<div class="evt-bar"><div class="evt-bar-fill ' + (p.planted && p.stage === MAX_STAGE ? 'boss' : '') + '" style="width:' + pct + '%"></div></div>'
        + '<div class="evt-bar-label">' + (p.planted ? 'стадия ' + (p.stage + 1) + ' из ' + STAGES.length : 'Дед Мороз ещё спит') + '</div>';
    }

    const box = $('sgSanta');
    if (force || viewStage !== lastStage) {
      box.innerHTML = getSantaSVG(viewStage);
      lastStage = viewStage;
      box.classList.toggle('boss', viewStage === MAX_STAGE);
      if (grew) { box.classList.remove('grow'); void box.offsetWidth; box.classList.add('grow'); }
    }

    $('sgDesc').textContent = p.planted
      ? st.text
      : 'Разбуди Деда Мороза. Каждые ' + fmtMin(BASE_CD_MIN - 18 * lv('moon')) + ' прокачивай его: за ' + STAGES.length + ' стадий он вырастет в огромного босса с оленями, гномами и Снегурочкой и будет дарить монеты и алмазы каждый час.';

    const btn = $('sgActionBtn'), hint = $('sgActionHint');
    if (now < EVENT_START) {
      setBtn(btn, 'ивент ещё не начался', false);
      hint.textContent = 'он стартует 20 декабря';
    } else if (!active) {
      setBtn(btn, 'ивент завершён', false);
      hint.textContent = 'спасибо, что играл. с Новым годом!';
    } else if (!p.planted) {
      setBtn(btn, 'разбудить Деда Мороза', true);
      hint.textContent = 'бесплатно';
    } else if (p.stage >= MAX_STAGE) {
      setBtn(btn, 'максимальная стадия', false);
      hint.textContent = 'Дед Мороз-босс дарит максимум монет и алмазов каждый час';
    } else {
      const secs = growSecsLeft();
      if (secs <= 0) {
        setBtn(btn, 'прокачать Деда Мороза', true);
        hint.textContent = 'следующая стадия: ' + STAGES[p.stage + 1].name;
      } else {
        setBtn(btn, 'прокачка через ' + hms(secs), false);
        hint.textContent = 'ускорить рост можно улучшением «волшебный посох»';
      }
    }

    const r = rates();
    setText($('sgRateCoins'), fmt(r.coins));
    setText($('sgRateDia'), fmt(r.diamonds));
    const nd = secsToDrop();
    setText($('sgNextDrop'), (nd < 0 || !active) ? '—' : hms(nd));
    setText($('sgTotalCoins'), fmt(p.totalCoins));
    setText($('sgTotalDia'), fmt(p.totalDiamonds));

    const ls = p.log.length + '|' + (p.log[0] ? p.log[0].ts : 0);
    if (force || ls !== logSig) {
      logSig = ls;
      const logEl = $('sgLog');
      if (p.log.length === 0) {
        logEl.innerHTML = '<div class="evt-empty">пока подарков нет. первые придут через час после того, как Дед Мороз проснётся</div>';
      } else {
        logEl.innerHTML = p.log.map(it => {
          let amt = '';
          if (it.coins) amt += '<span>+' + fmt(it.coins) + '</span><img src="images/monetka.png" alt="">';
          if (it.diamonds) amt += '<span>+' + fmt(it.diamonds) + '</span><img src="images/diamond.png" alt="">';
          const lucky = it.lucky ? ' <span class="el-lucky">🍀' + (it.lucky > 1 ? '×' + it.lucky : '') + '</span>' : '';
          return '<div class="evt-log-item"><span class="el-time">' + dateTime(it.ts) + '</span><span class="el-what">' + it.hours + ' ч.' + lucky + '</span><span class="el-amt">' + amt + '</span></div>';
        }).join('');
      }
    }

    const cur = p.planted ? p.stage : 0;
    const ss = (p.planted ? p.stage : -1) + '|' + JSON.stringify(p.upg);
    if (force || ss !== stagesSig) {
      stagesSig = ss;
      const lo = Math.max(0, cur - 2), hi = Math.min(MAX_STAGE, cur + 4);
      const idx = [];
      if (lo > 0) idx.push(0);
      for (let i = lo; i <= hi; i++) idx.push(i);
      if (hi < MAX_STAGE) idx.push(MAX_STAGE);
      let html = '', prev = -1;
      for (const i of idx) {
        if (prev >= 0 && i - prev > 1) html += '<div class="evt-gap">· · · ещё ' + (i - prev - 1) + '</div>';
        prev = i;
        const s = STAGES[i];
        const cls = p.planted && i === p.stage ? 'current' : (p.planted && i < p.stage ? 'past' : '');
        const rr = ratesFor(i);
        const rate = i === 0 ? 'ничего не приносит' : fmt(rr.coins) + ' монет/ч' + (rr.diamonds ? '<br>' + fmt(rr.diamonds) + ' алм./ч' : '');
        html += '<div class="evt-stage-row ' + cls + '"><span class="sr-num">' + (i + 1) + '</span><span class="sr-name">' + s.name + '</span><span class="sr-rate">' + rate + '</span></div>';
      }
      $('sgStages').innerHTML = html;
    }
  }

  function dropFx(coins, dias) {
    const box = $('sgSanta');
    if (!box || !modal.classList.contains('open')) return;
    for (let i = 0; i < 8; i++) {
      const img = document.createElement('img');
      img.className = 'evt-drop';
      img.src = (dias > 0 && i % 3 === 0) ? 'images/diamond.png' : 'images/monetka.png';
      img.alt = '';
      img.style.left = (12 + Math.random() * 76) + '%';
      img.style.animationDelay = (i * 0.12) + 's';
      box.appendChild(img);
      setTimeout(() => img.remove(), 2400);
    }
  }

  // ---------- улучшения во вкладке «улучшения» ----------
  const upgWrap = $('upgradesWrap');
  let upgSection = null;
  function buildUpgSection() {
    if (upgSection || !upgWrap) return;
    upgSection = document.createElement('div');
    upgSection.id = 'santaUpgSection';
    upgSection.className = 'santa-block';
    upgSection.style.display = 'none';
    upgSection.innerHTML =
      '<div class="hb-head"><span class="hb-title">🎅 мастерская Деда Мороза</span><span class="hb-tag">ивент до 3 января</span></div>' +
      '<div class="hb-sub">10 улучшений для Деда Мороза: ускоряют рост и увеличивают доход, поэтому окупаются, пока он дарит монеты и алмазы.</div>' +
      '<div id="santaPromo" class="hb-promo" style="display:none">' +
        '<div class="hp-title">🎄 новогодняя акция</div>' +
        '<div class="hp-text">скидка 50% на все улучшения для Деда Мороза, а ещё можно купить автопрокачку: Дед Мороз будет вырастать сам каждые 6 часов</div>' +
        '<div class="hp-timer">до конца акции: <strong id="santaPromoTimer">—</strong></div>' +
      '</div>' +
      '<div id="santaUpgList" style="display:flex;flex-direction:column;gap:10px"></div>';
    upgWrap.insertBefore(upgSection, upgWrap.firstChild);
    $('santaUpgList').innerHTML = UPGRADES.map(u =>
      '<div class="upgrade-card" id="su-card-' + u.id + '">' +
        '<div class="upgrade-info"><strong>' + u.icon + ' ' + u.name + ' <span class="pu-lvl" id="su-lvl-' + u.id + '"></span></strong>' +
        '<div class="price" id="su-price-' + u.id + '"></div>' +
        '<div style="color:var(--muted)" id="su-desc-' + u.id + '"></div></div>' +
        '<div class="skin-actions"><button class="buy-btn" id="su-btn-' + u.id + '" data-id="' + u.id + '">купить</button>' +
        '<div id="su-hint-' + u.id + '" style="color:var(--muted)"></div></div></div>').join('');
    $('santaUpgList').addEventListener('click', e => {
      const b = e.target.closest('button[data-id]');
      if (b && !b.disabled) buyUpgrade(b.dataset.id);
    });
  }
  function priceText(u, level, cost) {
    const full = upgFullCost(u, level);
    if (cost < full) return 'стоимость: ' + fmt(cost) + ' монет (скидка 50%, обычная цена ' + fmt(full) + ')';
    return 'стоимость: ' + fmt(cost) + ' монет';
  }
  function refreshUI() {
    const p = ensureSanta();
    const active = isEventActive();
    if (!upgSection) buildUpgSection();
    if (!upgSection) return;
    upgSection.style.display = active ? 'flex' : 'none';
    if (!active) return;

    const setBuy = (btn, text, enabled) => {
      setText(btn, text);
      btn.disabled = !enabled;
      btn.classList.toggle('disabled', !enabled);
    };
    const promoOn = isPromoActive();
    const pb = $('santaPromo');
    if (pb) {
      pb.style.display = promoOn ? 'block' : 'none';
      if (promoOn) {
        const l = Math.max(0, PROMO_END - Date.now()) / 1000;
        setText($('santaPromoTimer'), hms(l));
      }
    }
    for (const u of UPGRADES) {
      const l = p.upg[u.id] || 0;
      const maxed = l >= u.max;
      const card = $('su-card-' + u.id);
      if (card) {
        const show = upgAvailable(u) || l > 0; // акционное прячется после акции, если его не купили
        const disp = show ? '' : 'none';
        if (card.style.display !== disp) card.style.display = disp;
        if (!show) continue;
      }
      setText($('su-lvl-' + u.id), 'ур. ' + l + '/' + u.max);
      setText($('su-desc-' + u.id), maxed
        ? u.about + '. ' + u.label + ': ' + u.fmt(u.val(l)) + (u.id === 'auto' ? '' : ' (максимум)')
        : u.about + '. ' + u.label + ': ' + u.fmt(u.val(l)) + ' → ' + u.fmt(u.val(l + 1)));
      if (maxed) {
        setText($('su-price-' + u.id), u.id === 'auto' ? 'стоимость: ' + fmt(u.fixed) + ' монет' : 'максимум достигнут');
        setBuy($('su-btn-' + u.id), u.id === 'auto' ? 'куплено' : 'максимум', false);
        setText($('su-hint-' + u.id), '');
      } else if (!p.planted) {
        setText($('su-price-' + u.id), priceText(u, l, upgCost(u, l)));
        setBuy($('su-btn-' + u.id), 'Дед Мороз спит', false);
        setText($('su-hint-' + u.id), 'сначала разбуди Деда Мороза в ивенте');
      } else {
        const cost = upgCost(u, l);
        const ok = state.total >= cost;
        setText($('su-price-' + u.id), priceText(u, l, cost));
        setBuy($('su-btn-' + u.id), ok ? 'купить' : 'недостаточно монет', ok);
        setText($('su-hint-' + u.id), ok ? '' : 'нужно ещё ' + fmt(Math.max(0, cost - state.total)) + ' монет');
      }
    }
  }

  // ---------- кнопки и таймер ----------
  $('closeSg').addEventListener('click', () => modal.classList.remove('open'));
  $('sgActionBtn').addEventListener('click', () => {
    const p = ensureSanta();
    if (!p.planted) plant(); else grow();
  });
  function openModal() {
    render(true);
    modal.classList.add('open');
  }
  let lastSale = null;
  setInterval(() => {
    try {
      if (typeof state === 'undefined' || !state) return;
      accrueIfDue();
      autoGrow();
      refreshUI();
      // началась/закончилась продажа скина: обновить магазин скинов
      const np = document.getElementById('newsPromo');
      if (np) np.style.display = (Date.now() >= PROMO_START) ? '' : 'none';
      const nw = document.getElementById('newsSanta');
      if (nw) nw.style.display = (Date.now() >= EVENT_START) ? '' : 'none';
      const sale = isEventActive();
      if (sale !== lastSale) { lastSale = sale; updateUI(); }
      if (modal.classList.contains('open')) render(false);
    } catch (e) { console.warn('santa tick', e); }
  }, 1000);

  // ---------- маленькие подарки при тапе (скин «дед мороз») ----------
  const GIFT_COLORS = [['#d6231a', '#ffd35a'], ['#1f8f4e', '#ffffff'], ['#2f6bd6', '#ffe27a'], ['#c04bd6', '#fff1a8'], ['#ffb02e', '#d6231a'], ['#e8f4ff', '#d6231a']];
  let giftCount = 0;
  function gifts(x, y) {
    if (giftCount > 70) return; // быстрые тапы несколькими пальцами не должны забивать страницу
    for (let i = 0; i < 5; i++) {
      const el = document.createElement('div');
      el.className = 'gift-fx';
      const c = GIFT_COLORS[Math.floor(Math.random() * GIFT_COLORS.length)];
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
      const dist = 40 + Math.random() * 60;
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.setProperty('--s', (8 + Math.random() * 7).toFixed(1) + 'px');
      el.style.setProperty('--c', c[0]);
      el.style.setProperty('--r', c[1]);
      el.style.setProperty('--dx', (Math.cos(a) * dist).toFixed(1) + 'px');
      el.style.setProperty('--dy', (Math.sin(a) * dist - 12).toFixed(1) + 'px');
      el.style.setProperty('--rot', (Math.random() * 360 - 180).toFixed(0) + 'deg');
      document.body.appendChild(el);
      giftCount++;
      setTimeout(() => { el.remove(); giftCount--; }, 900);
    }
  }

  // ---------- доступ для winter.js (кнопка «Новогодний ивент») и script.js (подарки) ----------
  window.SantaFx = { gifts: gifts };
  window.SantaEvent = {
    open: openModal,
    svg: getSantaSVG,
    stageName: i => (STAGES[i] ? STAGES[i].name : ''),
    stagesCount: () => STAGES.length,
    started: () => Date.now() >= EVENT_START,
    desc: function () {
      if (!isEventActive()) return Date.now() < EVENT_START ? 'Старт 20 декабря' : 'Ивент завершён';
      const p = ensureSanta();
      return !p.planted ? 'Разбуди Деда Мороза' : (p.stage >= MAX_STAGE ? 'Дед Мороз-босс дарит подарки' : 'Дед Мороз: ' + STAGES[p.stage].name + ' (' + (p.stage + 1) + '/' + STAGES.length + ')');
    },
    ready: function () {
      if (!isEventActive()) return false;
      const p = ensureSanta();
      return !p.planted || (p.stage < MAX_STAGE && growSecsLeft() <= 0);
    }
  };
})();
