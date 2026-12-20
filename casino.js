// =====================================================================
// ЛУДКА (казино, v3.1) — заменяет лотерею.
// Пять игр: слоты, ракета (краш), сапёр, рулетка, дайс. Деп в монетах или алмазах.
// Грузится ПОСЛЕ script.js и ПЕРЕД cloud.js (см. index.html).
// Каждый деп сразу пишется в историю как трата → cloud.js отправляет его на сервер и в казну
// (монеты — в казну монет, алмазы — в казну алмазов). Выигрыш платит игра.
// Всё состояние лудки лежит в state.casino и синхронизируется с Telegram вместе с прогрессом.
// =====================================================================
(function () {
  'use strict';
  if (typeof state === 'undefined' || typeof save !== 'function') return;

  // ============================ НАСТРОЙКИ ============================
  // лимиты депа (можно менять)
  const LIMITS = {
    coins:    { min: 100, max: 10000000 },   // монеты: от 100 до 10 000 000
    diamonds: { min: 1,   max: 10000 }       // алмазы: от 1 до 10 000
  };
  // сколько в среднем возвращается игроку (0.96 = 96%)
  const CRASH_RTP = 0.96, CRASH_MAX = 1000;  // ракета: максимум ×1000
  const MINES_RTP = 0.97, MINES_MAX = 10000; // сапёр: максимум ×10 000
  const DICE_RTP = 0.97;
  const ROULETTE_PAY = { r: 2, b: 2, g: 14 };

  const IMG = {
    lowkie: 'images/lowkie.png',
    bot: 'images/lowkiebot.png',
    diamond: 'images/diamond.png',
    coin: 'images/monetka.png',
    bolt: 'images/molnia.png'
  };

  // слоты: w — как часто выпадает символ; x3 — три в ряд, x2 — два любых одинаковых
  // (возврат игроку ≈ 96,8%)
  const SLOT = {
    L: { w: 2,  img: IMG.lowkie,  name: 'лоуки',     x3: 150 },
    B: { w: 3,  img: IMG.bot,     name: 'лоуки бот', x3: 50, x2: 4 },
    D: { w: 5,  img: IMG.diamond, name: 'алмаз',     x3: 25, x2: 3 },
    C: { w: 8,  img: IMG.coin,    name: 'монетка',   x3: 12, x2: 1.5 },
    E: { w: 10, img: IMG.bolt,    name: 'молния',    x3: 8,  x2: 1.2 },
    X: { w: 12, emoji: '💣',      name: 'бомба',     x3: 0 }
  };
  const SLOT_TWO_LOWKIE = 6;   // два лоуки в любом месте
  const SLOT_ONE_LOWKIE = 1;   // один лоуки — деп возвращается

  const GAMES = {
    slots:    { name: 'лоуки спин',    max: 'до ×150' },
    crash:    { name: 'лоуки ракета',  max: 'до ×1000' },
    mines:    { name: 'сапёр лоуки',   max: 'до ×10 000' },
    roulette: { name: 'лоуки рулетка', max: '×2 и ×14' },
    dice:     { name: 'лоуки дайс',    max: 'до ×48' }
  };

  // ============================ ДАННЫЕ ИГРОКА ============================
  function cs() {
    let c = state.casino;
    if (!c || typeof c !== 'object') c = state.casino = {};
    if (c.cur !== 'diamonds') c.cur = 'coins';
    if (!c.bets || typeof c.bets !== 'object') c.bets = {};
    if (!(c.bets.coins > 0)) c.bets.coins = 1000;
    if (!(c.bets.diamonds > 0)) c.bets.diamonds = 10;
    if (!c.stats || typeof c.stats !== 'object') c.stats = {};
    ['coins', 'diamonds'].forEach(k => {
      const s = (c.stats[k] && typeof c.stats[k] === 'object') ? c.stats[k] : (c.stats[k] = {});
      s.played = Number(s.played) || 0; s.bet = Number(s.bet) || 0; s.won = Number(s.won) || 0; s.best = Number(s.best) || 0;
    });
    if (!Array.isArray(c.recent)) c.recent = [];
    return c;
  }

  const isD = cur => cur === 'diamonds';
  const round2 = n => Math.round(Number(n) * 100) / 100;
  const floor2 = n => Math.floor(Number(n) * 100 + 1e-6) / 100;
  const fmtN = n => { try { return Number(n).toLocaleString('ru-RU'); } catch (e) { return String(n); } };
  const fmtAmt = (cur, n) => fmtN(isD(cur) ? floor2(n) : Math.floor(n + 1e-6));
  const unit = cur => isD(cur) ? 'алм.' : 'монет';
  const unitLong = cur => isD(cur) ? 'алмазов' : 'монет';
  const fmtM = m => (m >= 1000 ? fmtN(Math.floor(m)) : Number(m).toFixed(2));

  function balance(cur) {
    return isD(cur) ? (Number(state.diamonds && state.diamonds.total) || 0) : (Number(state.total) || 0);
  }
  function addBal(cur, n) {
    if (isD(cur)) {
      if (!state.diamonds || typeof state.diamonds !== 'object') state.diamonds = { total: 0, lastTs: Date.now(), upgrades: {} };
      state.diamonds.total = Math.max(0, round2((Number(state.diamonds.total) || 0) + n));
    } else {
      state.total = Math.max(0, (Number(state.total) || 0) + n);
    }
  }
  function payoutOf(cur, bet, mult) {
    const raw = bet * mult;
    return isD(cur) ? floor2(raw) : Math.floor(raw + 1e-6);
  }
  function rnd() {
    try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; } catch (e) { return Math.random(); }
  }
  // «подкрутка» от админа: 'win' — всегда везёт, 'lose' — никогда не везёт, иначе честная игра.
  // режим приходит с сервера (cloud.js кладёт его в window.LowkieLuck), игрок сам его поменять не может
  // 'good' и 'bad' — мягкая подкрутка: перед каждым раундом кидаем кубик, и только часть раундов подкручивается,
  // остальные идут честно. GOOD_P / BAD_P — доля подкрученных раундов (итоговый шанс выигрыша указан ниже)
  const GOOD_P = 0.6;   // «везёт чаще»: выигрывает примерно 4 раунда из 5
  const BAD_P = 0.8;    // «не везёт чаще»: выигрывает примерно 1 раунд из 10
  function luck() {     // вызывается ровно один раз на раунд
    const m = window.LowkieLuck;
    if (m === 'win' || m === 'lose') return m;
    if (m === 'good') return rnd() < GOOD_P ? 'win' : 'normal';
    if (m === 'bad') return rnd() < BAD_P ? 'lose' : 'normal';
    return 'normal';
  }
  function hp(kind) {
    try {
      const h = window.Telegram && Telegram.WebApp && Telegram.WebApp.HapticFeedback;
      if (!h) return;
      if (kind === 'ok') h.notificationOccurred('success');
      else if (kind === 'bad') h.notificationOccurred('error');
      else h.impactOccurred(kind || 'light');
    } catch (e) {}
  }

  // ============================ РАУНД: деп → результат ============================
  let busy = false; // идёт раунд — нельзя менять валюту и выходить

  function startRound(game, bet) {
    const c = cs();
    if (c.pending && !busy) settlePending(true);
    const cur = c.cur, L = LIMITS[cur];
    if (!(bet > 0) || bet < L.min) { toast(`минимальный деп ${fmtN(L.min)} ${unitLong(cur)}`); return null; }
    if (bet > L.max) { toast(`максимальный деп ${fmtN(L.max)} ${unitLong(cur)}`); return null; }
    if (bet > balance(cur) + 1e-9) { toast(isD(cur) ? 'не хватает алмазов' : 'не хватает монет'); return null; }
    addBal(cur, -bet);
    c.pending = { g: game, cur, bet, ts: Date.now() }; // если игру закроют посреди раунда — деп сгорает
    busy = true;
    // деп сразу пишем в историю как трату: cloud.js отправит его на сервер и в казну
    addHistory('spend', 'Лудка · ' + GAMES[game].name, `-${fmtAmt(cur, bet)} ${unit(cur)}`);
    try { updateUI(); } catch (e) {}
    refreshAll();
    hp('light');
    return { g: game, cur, bet };
  }

  function endRound(r, mult) {
    const c = cs();
    const pay = mult > 0 ? payoutOf(r.cur, r.bet, mult) : 0;
    if (pay > 0) addBal(r.cur, pay);
    c.pending = null;
    busy = false;
    const st = c.stats[r.cur];
    st.played += 1; st.bet = round2(st.bet + r.bet); st.won = round2(st.won + pay);
    if (pay - r.bet > st.best) st.best = round2(pay - r.bet);
    c.recent.unshift({ g: r.g, cur: r.cur, bet: r.bet, pay, m: mult || 0, ts: Date.now() });
    if (c.recent.length > 20) c.recent.length = 20;

    const net = round2(pay - r.bet);
    try { if (window.LowkieWrap && window.LowkieWrap.casino) window.LowkieWrap.casino(r.cur, net, r.g); } catch (e) {} // для итогов года
    // деп уже записан при старте раунда, тут — только выигрыш
    if (pay > 0) addHistory('income', `Лудка · ${GAMES[r.g] ? GAMES[r.g].name : 'игра'} ×${fmtM(mult)}`, `+${fmtAmt(r.cur, pay)} ${unit(r.cur)}`);
    else save();
    try { updateUI(); } catch (e) {}
    refreshAll();
    hp(net > 0 ? 'ok' : (net < 0 ? 'bad' : 'light'));
    return { pay, net };
  }

  // раунд, оборванный закрытием игры: деп уже ушёл, выигрыша нет
  function settlePending(silent) {
    const c = cs(), p = c.pending;
    if (!p || busy) return;
    const cur = p.cur === 'diamonds' ? 'diamonds' : 'coins';
    const bet = Number(p.bet) || 0;
    endRound({ g: GAMES[p.g] ? p.g : 'slots', cur, bet }, 0);
    if (!silent && bet > 0 && typeof showAlert === 'function') {
      showAlert(`ты вышел посреди раунда в лудке (${GAMES[p.g] ? GAMES[p.g].name : 'игра'}), так что деп ${fmtAmt(cur, bet)} ${unit(cur)} сгорел`, 'лудка');
    }
  }
  setTimeout(() => settlePending(false), 5000);

  // ============================ СТИЛИ ============================
  const css = `
  .lc{position:fixed;inset:0;z-index:220;display:none;flex-direction:column;color:#eaf2ff;
    background:radial-gradient(120% 55% at 50% -12%,rgba(162,89,255,.28),transparent 62%),radial-gradient(90% 50% at 110% 105%,rgba(255,209,102,.14),transparent 60%),#060d1d;
    font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial}
  .lc.open{display:flex}
  html.lc-lock,html.lc-lock body{overflow:hidden}
  .lc *{box-sizing:border-box}
  .lc img{transform:none;transition:none;-webkit-user-drag:none}
  .lc button{font-family:inherit;-webkit-tap-highlight-color:transparent}
  .lc-top{display:flex;align-items:center;gap:10px;padding:12px 16px;padding-top:max(12px,env(safe-area-inset-top));border-bottom:1px solid rgba(255,255,255,.06);background:rgba(6,13,29,.7);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
  .lc-iconbtn{width:38px;height:38px;border-radius:12px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.05);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none}
  .lc-logo{flex:1;min-width:0;font-weight:900;font-size:21px;letter-spacing:.3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lc-logo span{background:linear-gradient(90deg,#ffd166,#ff9f43 45%,#ff6bcb);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:0 0 22px rgba(255,209,102,.25)}
  .lc-balpill{display:flex;align-items:center;gap:6px;padding:7px 11px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);font-weight:800;font-size:14px;max-width:48%;white-space:nowrap;overflow:hidden}
  .lc-balpill img{width:18px;height:18px;object-fit:contain;flex:none}
  .lc-balpill span{overflow:hidden;text-overflow:ellipsis}
  .lc-body{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
  .lc-wrap{max-width:560px;margin:0 auto;padding:14px 16px 28px}
  .lc-cur{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06);margin-bottom:14px}
  .lc-cur button{display:flex;align-items:center;justify-content:center;gap:7px;padding:10px;border-radius:10px;border:0;background:transparent;color:#9aa6b2;font-weight:800;font-size:14px;cursor:pointer}
  .lc-cur button img{width:18px;height:18px;object-fit:contain}
  .lc-cur button.on[data-cur=coins]{background:linear-gradient(180deg,#ffd166,#f5a623);color:#2a1a00}
  .lc-cur button.on[data-cur=diamonds]{background:linear-gradient(180deg,#7ad7ff,#3a8dff);color:#04203f}
  .lc-cur.locked{opacity:.55;pointer-events:none}
  .lc-hero{position:relative;overflow:hidden;border-radius:20px;padding:18px 16px;margin-bottom:14px;background:linear-gradient(135deg,#2a1160,#4b1a6e 50%,#7a2a55);border:1px solid rgba(255,209,102,.25);box-shadow:0 10px 40px rgba(122,42,85,.25)}
  .lc-hero h2{margin:0 0 6px;font-size:24px;font-weight:900;line-height:1.15;max-width:68%}
  .lc-hero p{margin:0;color:rgba(255,255,255,.78);font-size:13px;line-height:1.45;max-width:64%}
  .lc-hero img{position:absolute;right:-8px;bottom:-10px;width:128px;height:128px;object-fit:contain;filter:drop-shadow(0 8px 24px rgba(255,209,102,.45))}
  .lc-hero .lc-lights{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 12% 18%,rgba(255,209,102,.35) 0 2px,transparent 3px),radial-gradient(circle at 30% 85%,rgba(255,255,255,.3) 0 1.5px,transparent 3px),radial-gradient(circle at 58% 12%,rgba(255,107,203,.4) 0 2px,transparent 3px),radial-gradient(circle at 48% 60%,rgba(255,255,255,.18) 0 1px,transparent 2px)}
  .lc-sec{font-size:13px;font-weight:800;color:#9aa6b2;text-transform:lowercase;margin:18px 2px 10px;letter-spacing:.3px}
  .lc-games{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .lc-tile{position:relative;overflow:hidden;border-radius:18px;padding:14px;min-height:148px;border:1px solid rgba(255,255,255,.09);cursor:pointer;text-align:left;color:#fff;display:flex;flex-direction:column;justify-content:flex-end;transition:transform .12s}
  .lc-tile:active{transform:scale(.97)}
  .lc-tile.wide{grid-column:1/-1;min-height:132px}
  .lc-tile b{font-size:16px;font-weight:900;position:relative;z-index:1}
  .lc-tile small{font-size:12px;color:rgba(255,255,255,.72);position:relative;z-index:1;margin-top:2px}
  .lc-tile .lc-badge{position:absolute;top:12px;left:12px;z-index:1;padding:4px 8px;border-radius:999px;background:rgba(0,0,0,.35);border:1px solid rgba(255,209,102,.4);color:#ffd166;font-size:11px;font-weight:800}
  .lc-art{position:absolute;right:10px;top:10px;display:flex;gap:4px;align-items:center;pointer-events:none}
  .lc-art img{width:40px;height:40px;object-fit:contain;filter:drop-shadow(0 4px 10px rgba(0,0,0,.4))}
  .lc-art .big{width:66px;height:66px}
  .lc-art .emo{font-size:46px;line-height:1;filter:drop-shadow(0 4px 10px rgba(0,0,0,.4))}
  .g-slots{background:linear-gradient(135deg,#5b23d6,#b02f8f)}
  .g-crash{background:linear-gradient(160deg,#14215e,#3b1d6e 70%,#5a2a7a)}
  .g-mines{background:linear-gradient(160deg,#0b6e55,#0a3b3f)}
  .g-roulette{background:linear-gradient(160deg,#8b1e2d,#2a0f1a)}
  .g-dice{background:linear-gradient(160deg,#b86b00,#5a2a00)}
  .lc-mini-rl{display:flex;gap:4px}
  .lc-mini-rl i{width:18px;height:30px;border-radius:5px;display:block}
  .lc-mini-mn{display:grid;grid-template-columns:repeat(3,20px);gap:3px}
  .lc-mini-mn i{width:20px;height:20px;border-radius:5px;background:rgba(255,255,255,.14);display:flex;align-items:center;justify-content:center;font-size:12px;font-style:normal}
  .lc-mini-mn i img{width:16px;height:16px}
  .lc-card{border-radius:16px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);padding:14px}
  .lc-stats{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .lc-stat{border-radius:12px;background:rgba(0,0,0,.2);padding:10px 12px}
  .lc-stat small{display:block;color:#9aa6b2;font-size:11px;font-weight:700}
  .lc-stat b{display:block;font-size:16px;margin-top:3px;word-break:break-word}
  .lc-pos{color:#0ecb81}.lc-neg{color:#f6465d}.lc-muted{color:#9aa6b2}
  .lc-rec{display:flex;flex-direction:column;gap:6px}
  .lc-rec-row{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:12px;background:rgba(255,255,255,.03);font-size:13px}
  .lc-rec-row .nm{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lc-rec-row .nm small{display:block;color:#9aa6b2;font-size:11px}
  .lc-rec-row .am{font-weight:800;white-space:nowrap}
  .lc-note{color:#6f7c8c;font-size:11px;text-align:center;margin-top:18px;line-height:1.5}
  .lc-ghead{display:flex;align-items:center;gap:10px;margin-bottom:12px}
  .lc-ghead b{font-size:20px;font-weight:900}
  .lc-ghead small{color:#9aa6b2;font-size:12px;margin-left:auto}
  .lc-stage{position:relative;overflow:hidden;border-radius:18px;background:#0a1426;border:1px solid rgba(255,255,255,.07);padding:12px;margin-bottom:12px}
  .lc-msg{min-height:22px;text-align:center;font-weight:800;font-size:15px;margin:2px 0 12px}
  .lc-msg.win{color:#0ecb81;text-shadow:0 0 18px rgba(14,203,129,.35)}
  .lc-msg.lose{color:#f6465d}
  .lc-msg.info{color:#9aa6b2;font-weight:600;font-size:13px}
  .lc-bet{border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);padding:12px;margin-bottom:12px}
  .lc-bet-head{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:700;color:#9aa6b2;margin-bottom:8px}
  .lc-bet-head b{color:#eaf2ff}
  .lc-bet-in{display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:12px;background:rgba(0,0,0,.3);border:1px solid rgba(255,255,255,.08)}
  .lc-bet-in img{width:22px;height:22px;object-fit:contain;flex:none}
  .lc-bet-in input{flex:1;min-width:0;background:transparent;border:0;outline:0;color:#fff;font-size:20px;font-weight:900;font-family:inherit;padding:4px 0}
  .lc-bet-in span{color:#9aa6b2;font-size:12px;font-weight:700}
  .lc-chips{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}
  .lc-chips button,.lc-pills button{padding:9px 0;border-radius:10px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.05);color:#eaf2ff;font-weight:800;font-size:13px;cursor:pointer}
  .lc-chips button:active,.lc-pills button:active{background:rgba(255,255,255,.12)}
  .lc-bet.locked{opacity:.55;pointer-events:none}
  .lc-go{width:100%;padding:16px;border:0;border-radius:14px;font-size:17px;font-weight:900;cursor:pointer;color:#2a1a00;background:linear-gradient(180deg,#ffe08a,#f5a623);box-shadow:0 8px 26px rgba(245,166,35,.28),inset 0 -3px 0 rgba(0,0,0,.15);transition:transform .1s,filter .2s}
  .lc-go:active{transform:translateY(1px) scale(.99)}
  .lc-go:disabled{filter:grayscale(.7) brightness(.7);cursor:default}
  .lc-go.cash{color:#03241a;background:linear-gradient(180deg,#5cf0b4,#0ecb81);box-shadow:0 8px 26px rgba(14,203,129,.3),inset 0 -3px 0 rgba(0,0,0,.15)}
  .lc-pay{margin-top:12px;border-radius:14px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);padding:4px 12px}
  .lc-pay summary{cursor:pointer;padding:10px 0;font-weight:800;font-size:13px;color:#9aa6b2;list-style:none}
  .lc-pay summary::-webkit-details-marker{display:none}
  .lc-pay summary::after{content:' ▾'}
  .lc-pay-row{display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-top:1px solid rgba(255,255,255,.05);font-size:13px}
  .lc-pay-row .s{display:flex;gap:3px;align-items:center}
  .lc-pay-row .s img{width:24px;height:24px;object-fit:contain}
  .lc-pay-row .s span{font-size:19px;width:24px;text-align:center}
  .lc-pay-row b{color:#ffd166}
  .lc-toast{position:absolute;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translate(-50%,20px);opacity:0;pointer-events:none;background:rgba(20,26,40,.96);border:1px solid rgba(255,255,255,.12);padding:11px 16px;border-radius:12px;font-size:14px;font-weight:700;max-width:86%;text-align:center;transition:all .25s;z-index:5}
  .lc-toast.show{opacity:1;transform:translate(-50%,0)}
  .lc-drop{position:absolute;top:-40px;width:26px;height:26px;object-fit:contain;pointer-events:none;z-index:4;animation:lcDrop 1.5s ease-in forwards}
  @keyframes lcDrop{from{transform:translateY(0) rotate(0)}to{transform:translateY(340px) rotate(320deg);opacity:0}}

  /* слоты */
  .lc-reels{position:relative;display:flex;gap:8px;justify-content:center;padding:10px;border-radius:16px;background:linear-gradient(180deg,#1d0f38,#0c1430);border:2px solid rgba(255,209,102,.35);box-shadow:inset 0 0 30px rgba(0,0,0,.6),0 0 26px rgba(255,209,102,.1)}
  .lc-reel{position:relative;width:86px;height:216px;overflow:hidden;border-radius:12px;background:linear-gradient(180deg,#070c18,#111a30 50%,#070c18)}
  .lc-reel::before,.lc-reel::after{content:'';position:absolute;left:0;right:0;height:52px;z-index:1;pointer-events:none}
  .lc-reel::before{top:0;background:linear-gradient(180deg,#070c18,transparent)}
  .lc-reel::after{bottom:0;background:linear-gradient(0deg,#070c18,transparent)}
  .lc-strip{will-change:transform}
  .lc-sym{height:72px;display:flex;align-items:center;justify-content:center}
  .lc-sym img{width:54px;height:54px;object-fit:contain}
  .lc-sym span{font-size:40px;line-height:1}
  .lc-line{position:absolute;left:6px;right:6px;top:calc(50% - 36px);height:72px;border:2px solid rgba(255,209,102,.45);border-radius:12px;pointer-events:none;z-index:2}
  .lc-line.win{animation:lcGlow .5s ease-in-out 4 alternate;border-color:#ffd166}
  @keyframes lcGlow{from{box-shadow:0 0 0 rgba(255,209,102,0)}to{box-shadow:0 0 26px rgba(255,209,102,.8),inset 0 0 20px rgba(255,209,102,.35)}}

  /* ракета */
  .lc-crash{height:250px;padding:0;background:radial-gradient(circle at 20% 30%,rgba(255,255,255,.5) 0 1px,transparent 2px),radial-gradient(circle at 70% 20%,rgba(255,255,255,.4) 0 1px,transparent 2px),radial-gradient(circle at 85% 60%,rgba(255,255,255,.35) 0 1px,transparent 2px),radial-gradient(circle at 40% 70%,rgba(255,255,255,.25) 0 1px,transparent 2px),radial-gradient(circle at 55% 45%,rgba(255,255,255,.3) 0 1px,transparent 2px),linear-gradient(180deg,#0b1030,#161b4a 60%,#2b1f52)}
  .lc-crash canvas{position:absolute;inset:0;width:100%;height:100%}
  .lc-pilot{position:absolute;width:58px;height:58px;object-fit:contain;margin:-29px 0 0 -29px;z-index:2;filter:drop-shadow(0 0 14px rgba(255,209,102,.55))}
  .lc-pilot.boom{animation:lcBoom .6s forwards}
  @keyframes lcBoom{to{opacity:0;filter:drop-shadow(0 0 20px #f6465d) saturate(3) hue-rotate(-40deg)}}
  .lc-bang{position:absolute;font-size:56px;margin:-34px 0 0 -30px;z-index:3;animation:lcBang .6s ease-out forwards;pointer-events:none}
  @keyframes lcBang{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}
  .lc-mult{position:absolute;left:0;right:0;top:34%;text-align:center;font-size:46px;font-weight:900;z-index:3;text-shadow:0 4px 24px rgba(0,0,0,.6);pointer-events:none}
  .lc-mult.crashed{color:#f6465d}.lc-mult.cashed{color:#0ecb81}
  .lc-csub{position:absolute;left:12px;right:12px;top:calc(34% + 56px);text-align:center;font-size:13px;font-weight:700;color:rgba(255,255,255,.75);z-index:3;pointer-events:none}
  .lc-hist{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;margin-bottom:10px;scrollbar-width:none;min-height:26px}
  .lc-hist::-webkit-scrollbar{display:none}
  .lc-hist span{flex:none;padding:4px 9px;border-radius:999px;font-size:12px;font-weight:800;background:rgba(255,255,255,.06);color:#9aa6b2}
  .lc-hist span.hi{background:rgba(14,203,129,.15);color:#0ecb81}
  .lc-hist span.top{background:rgba(255,209,102,.16);color:#ffd166}
  .lc-auto{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:-4px 0 12px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);font-size:13px;font-weight:700;color:#9aa6b2}
  .lc-auto label{display:flex;align-items:center;gap:4px;padding:6px 10px;border-radius:10px;background:rgba(0,0,0,.3);border:1px solid rgba(255,255,255,.08);color:#fff}
  .lc-auto input{width:64px;background:transparent;border:0;outline:0;color:#fff;font-weight:900;font-size:15px;font-family:inherit}

  /* сапёр */
  .lc-pills{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
  .lc-pills button.on{background:linear-gradient(180deg,#ffd166,#f5a623);color:#2a1a00;border-color:transparent}
  .lc-pills.locked{opacity:.55;pointer-events:none}
  .lc-minfo{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:700;color:#9aa6b2;margin:10px 2px}
  .lc-minfo b{color:#ffd166}
  .lc-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:7px}
  .lc-cell{aspect-ratio:1;border-radius:12px;border:1px solid rgba(255,255,255,.08);background:linear-gradient(180deg,#22304d,#162139);box-shadow:inset 0 -3px 0 rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;font-size:26px;transition:transform .1s}
  .lc-cell:active{transform:scale(.94)}
  .lc-cell:disabled{cursor:default}
  .lc-grid.idle .lc-cell{opacity:.6}
  .lc-cell img{width:70%;height:70%;object-fit:contain}
  .lc-cell.safe{background:radial-gradient(circle,rgba(255,209,102,.35),rgba(255,209,102,.08));border-color:rgba(255,209,102,.5);animation:lcPop .25s}
  .lc-cell.bomb{background:radial-gradient(circle,rgba(246,70,93,.55),rgba(246,70,93,.12));border-color:#f6465d;animation:lcPop .25s}
  .lc-cell.dim{opacity:.4;animation:none}
  @keyframes lcPop{from{transform:scale(.7)}to{transform:scale(1)}}

  /* рулетка */
  .lc-rl{position:relative;height:88px;overflow:hidden;border-radius:14px;background:#070d1b;margin-bottom:10px}
  .lc-rl::before,.lc-rl::after{content:'';position:absolute;top:0;bottom:0;width:40px;z-index:2;pointer-events:none}
  .lc-rl::before{left:0;background:linear-gradient(90deg,#070d1b,transparent)}
  .lc-rl::after{right:0;background:linear-gradient(-90deg,#070d1b,transparent)}
  .lc-rl-strip{position:absolute;left:0;top:12px;display:flex;gap:6px;will-change:transform}
  .lc-rl-t{width:64px;height:64px;flex:none;border-radius:12px;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 2px rgba(255,255,255,.08),inset 0 -4px 0 rgba(0,0,0,.25)}
  .lc-rl-t img{width:44px;height:44px;object-fit:contain}
  .t-r{background:linear-gradient(180deg,#ff5a6e,#c0263b)}
  .t-b{background:linear-gradient(180deg,#3a4254,#1a1f2b)}
  .t-g{background:linear-gradient(180deg,#2fe39a,#0b9a63)}
  .lc-rl-mark{position:absolute;left:50%;top:0;bottom:0;width:3px;margin-left:-1.5px;background:#ffd166;z-index:3;box-shadow:0 0 12px #ffd166}
  .lc-rl-mark::before,.lc-rl-mark::after{content:'';position:absolute;left:50%;margin-left:-8px;border-left:8px solid transparent;border-right:8px solid transparent}
  .lc-rl-mark::before{top:0;border-top:10px solid #ffd166}
  .lc-rl-mark::after{bottom:0;border-bottom:10px solid #ffd166}
  .lc-rl-dots{display:flex;gap:5px;justify-content:center;min-height:14px;flex-wrap:wrap}
  .lc-rl-dots i{width:14px;height:14px;border-radius:50%;display:block}
  .lc-rl-pick{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:12px}
  .lc-rl-pick button{padding:12px 4px;border-radius:14px;border:2px solid transparent;color:#fff;font-weight:900;font-size:13px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px;opacity:.65}
  .lc-rl-pick button small{font-size:16px}
  .lc-rl-pick button img{width:22px;height:22px;object-fit:contain}
  .lc-rl-pick button.on{opacity:1;border-color:#ffd166;box-shadow:0 0 18px rgba(255,209,102,.3)}
  .lc-rl-pick.locked{pointer-events:none}

  /* дайс */
  .lc-dnum{text-align:center;font-size:54px;font-weight:900;letter-spacing:1px;margin:4px 0 12px;font-variant-numeric:tabular-nums}
  .lc-dnum.win{color:#0ecb81}.lc-dnum.lose{color:#f6465d}
  .lc-dbar{position:relative;height:14px;border-radius:999px;margin:0 6px 22px}
  .lc-dmark{position:absolute;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:#0a1426;border:2px solid #ffd166;display:flex;align-items:center;justify-content:center;transition:left .5s cubic-bezier(.2,.8,.2,1)}
  .lc-dmark img{width:24px;height:24px;object-fit:contain}
  .lc-dscale{display:flex;justify-content:space-between;font-size:11px;color:#6f7c8c;font-weight:700;margin:-12px 6px 8px}
  .lc-range{width:100%;margin:6px 0 4px;accent-color:#ffd166}
  .lc-dmode{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px}
  .lc-dmode button{padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.05);color:#9aa6b2;font-weight:800;cursor:pointer}
  .lc-dmode button.on{background:rgba(255,209,102,.14);border-color:rgba(255,209,102,.5);color:#ffd166}
  .lc-dinfo{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
  .lc-dinfo div{border-radius:10px;background:rgba(0,0,0,.25);padding:8px;text-align:center}
  .lc-dinfo small{display:block;font-size:11px;color:#9aa6b2;font-weight:700}
  .lc-dinfo b{font-size:15px}
  .lc-locked{opacity:.55;pointer-events:none}

  `;
  const styleEl = document.createElement('style');
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  // ============================ КАРКАС ============================
  const BACK_SVG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>';
  const root = document.createElement('div');
  root.id = 'lcCasino';
  root.className = 'lc';
  root.innerHTML = `
    <div class="lc-top">
      <button class="lc-iconbtn" id="lcBack" aria-label="назад">${BACK_SVG}</button>
      <div class="lc-logo"><span>лудка</span></div>
      <div class="lc-balpill"><img id="lcBalIcon" alt=""><span id="lcBal">0</span></div>
    </div>
    <div class="lc-body" id="lcBody"><div class="lc-wrap">
      <div class="lc-cur" id="lcCur">
        <button data-cur="coins"><img src="${IMG.coin}" alt="">монеты</button>
        <button data-cur="diamonds"><img src="${IMG.diamond}" alt="">алмазы</button>
      </div>
      <div id="lcView"></div>
    </div></div>
    <div class="lc-toast" id="lcToast"></div>`;
  document.body.appendChild(root);

  const $ = id => document.getElementById(id);
  const view = $('lcView');
  let current = null;   // открытая игра (или null = лобби)
  let curPanel = null;  // панель депа открытой игры
  let toastTimer = null;

  function toast(msg) {
    const t = $('lcToast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function refreshAll() {
    const c = cs();
    $('lcBal').textContent = fmtAmt(c.cur, balance(c.cur));
    $('lcBalIcon').src = isD(c.cur) ? IMG.diamond : IMG.coin;
    root.querySelectorAll('#lcCur button').forEach(b => b.classList.toggle('on', b.dataset.cur === c.cur));
    $('lcCur').classList.toggle('locked', busy);
    if (curPanel) curPanel.sync();
    if (!current) renderLobbyStats();
  }

  function openCasino() {
    root.classList.add('open');
    document.documentElement.classList.add('lc-lock');
    if (cs().pending && !busy) settlePending(false);
    if (!current) showLobby();
    refreshAll();
  }
  function closeCasino() {
    if (busy) { toast('сначала доиграй раунд'); return; }
    if (current) { showLobby(); return; }
    root.classList.remove('open');
    document.documentElement.classList.remove('lc-lock');
  }
  $('lcBack').addEventListener('click', closeCasino);
  $('lcCur').addEventListener('click', e => {
    const b = e.target.closest('button[data-cur]');
    if (!b || busy) return;
    cs().cur = b.dataset.cur;
    save();
    refreshAll();
  });
  // баланс в лудке обновляется и от пассивного дохода
  setInterval(() => { if (root.classList.contains('open')) { $('lcBal').textContent = fmtAmt(cs().cur, balance(cs().cur)); if (curPanel) curPanel.syncBal(); } }, 1000);

  // ============================ ЛОББИ ============================
  function showLobby() {
    if (current && GAME_VIEWS[current].unmount) GAME_VIEWS[current].unmount();
    current = null; curPanel = null;
    view.innerHTML = `
      <div class="lc-hero"><div class="lc-lights"></div>
        <h2>лудка</h2>
        <p>депай монеты или алмазы и забирай иксы. ну или не забирай</p>
        <img src="${IMG.lowkie}" alt="">
      </div>
      <div class="lc-sec">игры</div>
      <div class="lc-games">
        <button class="lc-tile wide g-slots" data-game="slots"><span class="lc-badge">${GAMES.slots.max}</span>
          <span class="lc-art"><img src="${IMG.diamond}" alt=""><img class="big" src="${IMG.lowkie}" alt=""><img src="${IMG.coin}" alt=""></span>
          <b>${GAMES.slots.name}</b><small>три лоуки в ряд — и ты ×150</small></button>
        <button class="lc-tile g-crash" data-game="crash"><span class="lc-badge">${GAMES.crash.max}</span>
          <span class="lc-art"><span class="emo">🚀</span></span>
          <b>${GAMES.crash.name}</b><small>успей забрать, пока он не бахнул</small></button>
        <button class="lc-tile g-mines" data-game="mines"><span class="lc-badge">${GAMES.mines.max}</span>
          <span class="lc-art"><span class="lc-mini-mn"><i><img src="${IMG.lowkie}" alt=""></i><i></i><i>💣</i><i></i><i><img src="${IMG.lowkie}" alt=""></i><i></i></span></span>
          <b>${GAMES.mines.name}</b><small>ищи лоуки, не лови бомбу</small></button>
        <button class="lc-tile g-roulette" data-game="roulette"><span class="lc-badge">${GAMES.roulette.max}</span>
          <span class="lc-art"><span class="lc-mini-rl"><i class="t-r"></i><i class="t-b"></i><i class="t-g"></i><i class="t-r"></i></span></span>
          <b>${GAMES.roulette.name}</b><small>красное, чёрное или лоуки</small></button>
        <button class="lc-tile g-dice" data-game="dice"><span class="lc-badge">${GAMES.dice.max}</span>
          <span class="lc-art"><span class="emo">🎲</span></span>
          <b>${GAMES.dice.name}</b><small>больше или меньше, шанс сам ставишь</small></button>
      </div>
      <div class="lc-sec" id="lcStatsTitle">твоя статистика</div>
      <div class="lc-card"><div class="lc-stats" id="lcStats"></div></div>
      <div class="lc-sec">последние игры</div>
      <div class="lc-rec" id="lcRecent"></div>
      <div class="lc-note">что задепал — то уже не вернёшь. лудь с умом</div>`;
    view.querySelectorAll('[data-game]').forEach(b => b.addEventListener('click', () => openGame(b.dataset.game)));
    renderLobbyStats();
    $('lcBody').scrollTop = 0;
  }

  function renderLobbyStats() {
    const box = $('lcStats'), rec = $('lcRecent');
    if (!box || !rec) return;
    const c = cs(), cur = c.cur, s = c.stats[cur], net = round2(s.won - s.bet);
    $('lcStatsTitle').textContent = 'твоя статистика · ' + (isD(cur) ? 'алмазы' : 'монеты');
    box.innerHTML = `
      <div class="lc-stat"><small>сыграно игр</small><b>${fmtN(s.played)}</b></div>
      <div class="lc-stat"><small>задепано</small><b>${fmtAmt(cur, s.bet)}</b></div>
      <div class="lc-stat"><small>итог</small><b class="${net > 0 ? 'lc-pos' : net < 0 ? 'lc-neg' : ''}">${net > 0 ? '+' : net < 0 ? '−' : ''}${fmtAmt(cur, Math.abs(net))}</b></div>
      <div class="lc-stat"><small>лучший занос</small><b class="${s.best > 0 ? 'lc-pos' : ''}">${s.best > 0 ? '+' + fmtAmt(cur, s.best) : '—'}</b></div>`;
    if (!c.recent.length) { rec.innerHTML = '<div class="lc-rec-row lc-muted" style="justify-content:center">пока пусто. залудь что-нибудь</div>'; return; }
    rec.innerHTML = '';
    c.recent.slice(0, 8).forEach(x => {
      const net = round2(x.pay - x.bet);
      const row = document.createElement('div');
      row.className = 'lc-rec-row';
      let when = '';
      try { when = new Date(x.ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); } catch (e) {}
      row.innerHTML = `<img src="${isD(x.cur) ? IMG.diamond : IMG.coin}" alt="" style="width:20px;height:20px;object-fit:contain">
        <div class="nm">${GAMES[x.g] ? GAMES[x.g].name : 'игра'}<small>деп ${fmtAmt(x.cur, x.bet)} · ${when}</small></div>
        <div class="am ${net > 0 ? 'lc-pos' : net < 0 ? 'lc-neg' : 'lc-muted'}">${net > 0 ? '+' + fmtAmt(x.cur, net) + ' · ×' + fmtM(x.m) : net < 0 ? '−' + fmtAmt(x.cur, -net) : '±0'}</div>`;
      rec.appendChild(row);
    });
  }

  function openGame(key) {
    const g = GAME_VIEWS[key];
    if (!g) return;
    current = key;
    view.innerHTML = `<div class="lc-ghead"><b>${GAMES[key].name}</b><small>${GAMES[key].max}</small></div><div id="lcGame"></div>`;
    g.mount($('lcGame'));
    $('lcBody').scrollTop = 0;
    refreshAll();
  }

  // ============================ ОБЩИЕ ДЕТАЛИ ИГР ============================
  function betPanel() {
    const box = document.createElement('div');
    box.className = 'lc-bet';
    box.innerHTML = `
      <div class="lc-bet-head"><span>деп</span><span>баланс: <b data-bal></b></span></div>
      <div class="lc-bet-in"><img data-ci alt=""><input type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" data-in><span data-un></span></div>
      <div class="lc-chips"><button data-k="min">мин</button><button data-k="half">½</button><button data-k="dbl">×2</button><button data-k="max">макс</button></div>`;
    const inp = box.querySelector('[data-in]');
    const setBet = v => { const c = cs(); c.bets[c.cur] = v; inp.value = v ? fmtN(v) : ''; };
    inp.addEventListener('input', () => {
      const digits = inp.value.replace(/\D/g, '').slice(0, 12);
      const v = parseInt(digits || '0', 10);
      cs().bets[cs().cur] = v;
      inp.value = digits ? fmtN(v) : '';
    });
    inp.addEventListener('blur', () => save());
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    box.querySelector('.lc-chips').addEventListener('click', e => {
      const b = e.target.closest('button[data-k]');
      if (!b) return;
      const c = cs(), L = LIMITS[c.cur], v = Number(c.bets[c.cur]) || 0;
      let n = v;
      if (b.dataset.k === 'min') n = L.min;
      else if (b.dataset.k === 'half') n = Math.max(L.min, Math.floor(v / 2));
      else if (b.dataset.k === 'dbl') n = Math.min(L.max, Math.max(L.min, v * 2));
      else if (b.dataset.k === 'max') n = Math.max(L.min, Math.min(L.max, Math.floor(balance(c.cur))));
      setBet(n);
      save();
      hp('light');
    });
    const api = {
      el: box,
      get: () => Number(cs().bets[cs().cur]) || 0,
      syncBal() { box.querySelector('[data-bal]').textContent = fmtAmt(cs().cur, balance(cs().cur)) + ' ' + unit(cs().cur); },
      sync() {
        const c = cs();
        if (document.activeElement !== inp) inp.value = fmtN(c.bets[c.cur]);
        box.querySelector('[data-ci]').src = isD(c.cur) ? IMG.diamond : IMG.coin;
        box.querySelector('[data-un]').textContent = unit(c.cur);
        api.syncBal();
      },
      lock(on) { box.classList.toggle('locked', !!on); if (on) inp.blur(); }
    };
    curPanel = api;
    return api;
  }

  function goBtn(text) {
    const b = document.createElement('button');
    b.className = 'lc-go';
    b.textContent = text;
    return b;
  }
  function setMsg(el, text, kind) {
    el.textContent = text;
    el.className = 'lc-msg' + (kind ? ' ' + kind : '');
  }
  function winText(r, res, m) {
    return `занос ×${fmtM(m)} · +${fmtAmt(r.cur, res.pay)} ${unit(r.cur)}`;
  }
  function rain(stage, cur) {
    for (let i = 0; i < 16; i++) {
      const im = document.createElement('img');
      im.src = isD(cur) ? IMG.diamond : IMG.coin;
      im.className = 'lc-drop';
      im.alt = '';
      im.style.left = (Math.random() * 92) + '%';
      im.style.animationDelay = (Math.random() * 0.6) + 's';
      im.style.animationDuration = (1.1 + Math.random() * 0.8) + 's';
      stage.appendChild(im);
      setTimeout(() => im.remove(), 2800);
    }
  }

  // ============================ ИГРА 1: СЛОТЫ ============================
  const slots = (() => {
    const KEYS = Object.keys(SLOT);
    const TOTAL = KEYS.reduce((a, k) => a + SLOT[k].w, 0);
    const pick = () => { let r = rnd() * TOTAL; for (const k of KEYS) { r -= SLOT[k].w; if (r < 0) return k; } return 'X'; };
    const symHTML = k => `<div class="lc-sym">${SLOT[k].img ? `<img src="${SLOT[k].img}" alt="">` : `<span>${SLOT[k].emoji}</span>`}</div>`;
    let last = [0, 1, 2].map(() => [pick(), pick(), pick()]);
    let el, panel, btn, msg;

    function multOf(r) {
      if (r[0] === r[1] && r[1] === r[2]) return SLOT[r[0]].x3;
      const nl = r.filter(k => k === 'L').length;
      if (nl === 2) return SLOT_TWO_LOWKIE;
      for (const k of KEYS) if (SLOT[k].x2 && r.filter(x => x === k).length === 2) return SLOT[k].x2;
      if (nl === 1) return SLOT_ONE_LOWKIE;
      return 0;
    }

    function paytable() {
      const d = document.createElement('details');
      d.className = 'lc-pay';
      const icon = k => SLOT[k].img ? `<img src="${SLOT[k].img}" alt="">` : `<span>${SLOT[k].emoji}</span>`;
      let rows = '';
      KEYS.filter(k => SLOT[k].x3 > 0).forEach(k => { rows += `<div class="lc-pay-row"><div class="s">${icon(k) + icon(k) + icon(k)}</div><b>×${SLOT[k].x3}</b></div>`; });
      rows += `<div class="lc-pay-row"><div class="s">${icon('L') + icon('L')}</div><span>два лоуки где угодно <b>×${SLOT_TWO_LOWKIE}</b></span></div>`;
      KEYS.filter(k => SLOT[k].x2).forEach(k => { rows += `<div class="lc-pay-row"><div class="s">${icon(k) + icon(k)}</div><span>два одинаковых <b>×${SLOT[k].x2}</b></span></div>`; });
      rows += `<div class="lc-pay-row"><div class="s">${icon('L')}</div><span>один лоуки — деп возвращается</span></div>`;
      rows += `<div class="lc-pay-row"><div class="s">${icon('X') + icon('X') + icon('X')}</div><span class="lc-muted">бомбы — ноль</span></div>`;
      d.innerHTML = `<summary>что сколько даёт</summary>${rows}`;
      return d;
    }

    function mount(v) {
      el = v;
      v.innerHTML = `<div class="lc-stage" data-stage><div class="lc-reels">${[0, 1, 2].map(i => `<div class="lc-reel"><div class="lc-strip">${last[i].map(symHTML).join('')}</div></div>`).join('')}<div class="lc-line"></div></div></div>
        <div class="lc-msg info" data-msg>собери одинаковые на средней линии</div>`;
      msg = v.querySelector('[data-msg]');
      panel = betPanel(); v.appendChild(panel.el);
      btn = goBtn('залудить'); v.appendChild(btn);
      v.appendChild(paytable());
      btn.addEventListener('click', spin);
    }

    // итог средней линии с учётом подкрутки
    function rigged() {
      const mode = luck();
      if (mode === 'win') {
        // всегда три в ряд: чаще мелкие иксы, реже крупные
        const W = { E: 8, C: 6, D: 4, B: 2, L: 1 };
        let r = rnd() * 21;
        for (const k of Object.keys(W)) { r -= W[k]; if (r < 0) return [k, k, k]; }
        return ['E', 'E', 'E'];
      }
      if (mode === 'lose') {
        for (let i = 0; i < 300; i++) {
          const res = [pick(), pick(), pick()];
          if (!res.includes('L') && multOf(res) === 0) return res;
        }
        return ['X', 'E', 'C'];
      }
      return [pick(), pick(), pick()];
    }

    function spin() {
      if (busy) return;
      const r = startRound('slots', panel.get());
      if (!r) return;
      panel.lock(true); btn.disabled = true;
      setMsg(msg, 'лудим…', 'info');
      const line = el.querySelector('.lc-line');
      line.classList.remove('win');
      const res = rigged();
      const strips = el.querySelectorAll('.lc-strip');
      const H = 72;
      const durs = [1.1, 1.55, 2.0];
      strips.forEach((s, i) => {
        const fill = [];
        for (let j = 0; j < 16 + i * 6; j++) fill.push(pick());
        const top = pick(), bot = pick();
        const seq = [...last[i], ...fill, top, res[i], bot];
        s.style.transition = 'none';
        s.style.transform = 'translateY(0)';
        s.innerHTML = seq.map(symHTML).join('');
        void s.offsetHeight;
        s.style.transition = `transform ${durs[i]}s cubic-bezier(.17,.67,.24,1.04)`;
        s.style.transform = `translateY(${-(seq.length - 3) * H}px)`;
        last[i] = [top, res[i], bot];
        setTimeout(() => hp('light'), durs[i] * 1000);
      });
      setTimeout(() => {
        strips.forEach((s, i) => { s.style.transition = 'none'; s.style.transform = 'translateY(0)'; s.innerHTML = last[i].map(symHTML).join(''); });
        const m = multOf(res);
        const out = endRound(r, m);
        panel.lock(false); btn.disabled = false;
        if (out.net > 0) {
          setMsg(msg, winText(r, out, m), 'win');
          line.classList.add('win');
          if (m >= 12) rain(el.querySelector('[data-stage]'), r.cur);
        } else if (out.net === 0) setMsg(msg, 'один лоуки — деп вернулся', 'info');
        else setMsg(msg, 'мимо. ещё залудим?', 'lose');
      }, durs[2] * 1000 + 120);
    }

    return { mount, multOf, pick };
  })();

  // ============================ ИГРА 2: РАКЕТА (КРАШ) ============================
  const crash = (() => {
    const K = 0.00012;                    // скорость роста множителя
    const mAt = t => Math.exp(K * t);
    let hist = [];
    let cv, ctx, pilot, multEl, sub, panel, btn, histEl, autoInp, stage;
    let round = null, point = 1, t0 = 0, raf = 0, flying = false, cashedAt = 0;

    function genPoint() {
      const mode = luck();
      if (mode === 'win') return Math.floor(Math.exp(Math.log(40) + rnd() * (Math.log(CRASH_MAX) - Math.log(40))) * 100) / 100; // от ×40 до ×1000
      if (mode === 'lose') return 1;                                                                                            // бахает сразу
      const u = rnd();
      let p = Math.floor((CRASH_RTP / (1 - u)) * 100) / 100;
      if (p < 1.01) p = 1;
      return Math.min(p, CRASH_MAX);
    }

    function mount(v) {
      v.innerHTML = `<div class="lc-hist" data-hist></div>
        <div class="lc-stage lc-crash" data-stage><canvas></canvas><img class="lc-pilot" src="${IMG.lowkie}" alt="">
          <div class="lc-mult" data-mult>1.00×</div><div class="lc-csub" data-sub>депай и запускай лоуки. забирай, пока он не бахнул</div></div>
        <div class="lc-auto"><span>автовывод на</span><label>×<input inputmode="decimal" placeholder="выкл" data-auto></label></div>`;
      stage = v.querySelector('[data-stage]');
      cv = stage.querySelector('canvas'); ctx = cv.getContext('2d');
      pilot = stage.querySelector('.lc-pilot');
      multEl = v.querySelector('[data-mult]'); sub = v.querySelector('[data-sub]');
      histEl = v.querySelector('[data-hist]');
      autoInp = v.querySelector('[data-auto]');
      const a = Number(cs().crashAuto);
      if (a >= 1.01) autoInp.value = a.toFixed(2);
      autoInp.addEventListener('change', () => {
        const n = parseFloat(String(autoInp.value).replace(',', '.'));
        if (n >= 1.01) { cs().crashAuto = Math.min(CRASH_MAX, floor2(n)); autoInp.value = cs().crashAuto.toFixed(2); }
        else { cs().crashAuto = 0; autoInp.value = ''; }
        save();
      });
      panel = betPanel(); v.appendChild(panel.el);
      btn = goBtn('депнуть'); v.appendChild(btn);
      btn.addEventListener('click', () => { if (round && !cashedAt) cashout(); else start(); });
      renderHist();
      requestAnimationFrame(() => draw(0, 1));
    }

    function renderHist() {
      if (!histEl) return;
      histEl.innerHTML = hist.length ? hist.map(p => `<span class="${p >= 10 ? 'top' : p >= 2 ? 'hi' : ''}">${fmtM(p)}×</span>`).join('') : '<span>тут будут прошлые иксы</span>';
    }

    function size() {
      const r = stage.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { W: r.width, H: r.height };
    }

    function draw(t, m) {
      if (!stage || !stage.isConnected) return;
      const { W, H } = size();
      ctx.clearRect(0, 0, W, H);
      const pad = 26, maxT = Math.max(8000, t * 1.15), maxM = Math.max(2, m * 1.25);
      const X = tt => pad + (W - pad * 2) * tt / maxT;
      const Y = mm => H - pad - (H - pad * 2) * (mm - 1) / (maxM - 1);
      ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1;
      for (let i = 1; i <= 3; i++) { const y = pad + (H - pad * 2) * i / 4; ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke(); }
      let x = X(0), y = Y(1), ang = 0;
      if (t > 0) {
        ctx.beginPath(); ctx.moveTo(X(0), Y(1));
        const N = 60;
        for (let i = 1; i <= N; i++) { const tt = t * i / N; ctx.lineTo(X(tt), Y(mAt(tt))); }
        x = X(t); y = Y(m);
        const g = ctx.createLinearGradient(0, y, 0, H);
        g.addColorStop(0, 'rgba(255,209,102,.35)'); g.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.lineTo(x, H - pad); ctx.lineTo(X(0), H - pad); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
        ctx.beginPath(); ctx.moveTo(X(0), Y(1));
        for (let i = 1; i <= N; i++) { const tt = t * i / N; ctx.lineTo(X(tt), Y(mAt(tt))); }
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
        const dt = Math.max(16, t * 0.05);
        ang = Math.atan2(Y(mAt(Math.max(0, t - dt))) - y, x - X(Math.max(0, t - dt)));
      }
      pilot.style.left = x + 'px';
      pilot.style.top = y + 'px';
      pilot.style.transform = `rotate(${(-ang * 180 / Math.PI * 0.35 + (t > 0 ? -8 : 0)).toFixed(1)}deg)`;
    }

    function start() {
      if (busy || flying) return;
      const r = startRound('crash', panel.get());
      if (!r) return;
      round = r; point = genPoint(); cashedAt = 0; flying = true;
      t0 = performance.now();
      pilot.classList.remove('boom'); pilot.style.opacity = '';
      stage.querySelectorAll('.lc-bang').forEach(b => b.remove());
      multEl.className = 'lc-mult'; sub.textContent = 'лоуки летит…';
      panel.lock(true);
      btn.classList.add('cash');
      autoInp.disabled = true;
      raf = requestAnimationFrame(loop);
    }

    function loop(now) {
      if (!flying) return;
      const t = now - t0;
      const m = mAt(t);
      const auto = Number(cs().crashAuto) || 0;
      if (round && !cashedAt && auto >= 1.01 && auto < point && m >= auto) cashout(auto);
      if (m >= point) { boom(t); return; }
      const shown = floor2(m);
      multEl.textContent = fmtM(shown) + '×';
      if (round && !cashedAt) btn.textContent = `забрать ${fmtAmt(round.cur, payoutOf(round.cur, round.bet, shown))}`;
      draw(t, m);
      raf = requestAnimationFrame(loop);
    }

    function cashout(at) {
      if (!round || cashedAt) return;
      const m = at || floor2(mAt(performance.now() - t0));
      if (m >= point) return; // уже бахнул — разберётся loop
      cashedAt = m;
      const out = endRound(round, m);
      multEl.classList.add('cashed');
      sub.textContent = `забрал на ×${fmtM(m)}: +${fmtAmt(round.cur, out.pay)} ${unit(round.cur)}`;
      btn.classList.remove('cash');
      btn.textContent = 'лоуки ещё летит…';
      btn.disabled = true;
      if (m >= 10) rain(stage, round.cur);
    }

    function boom(t) {
      flying = false;
      cancelAnimationFrame(raf);
      draw(t, point);
      multEl.textContent = fmtM(point) + '×';
      const r = round;
      multEl.className = 'lc-mult crashed';
      if (r && !cashedAt) {
        endRound(r, 0);
        sub.textContent = `лоуки бахнул на ×${fmtM(point)}. деп сгорел`;
      } else {
        sub.textContent = `ты забрал на ×${fmtM(cashedAt)}, а лоуки долетел до ×${fmtM(point)}`;
      }
      const bang = document.createElement('div');
      bang.className = 'lc-bang'; bang.textContent = '💥';
      bang.style.left = pilot.style.left; bang.style.top = pilot.style.top;
      stage.appendChild(bang);
      pilot.classList.add('boom');
      hist.unshift(point); if (hist.length > 15) hist.length = 15;
      renderHist();
      round = null;
      panel.lock(false);
      autoInp.disabled = false;
      btn.classList.remove('cash'); btn.disabled = false; btn.textContent = 'депнуть';
    }

    function unmount() { flying = false; cancelAnimationFrame(raf); round = null; stage = null; }

    return { mount, unmount, genPoint };
  })();

  // ============================ ИГРА 3: САПЁР ============================
  const mines = (() => {
    const N = 25, OPTS = [1, 3, 5, 10, 20];
    let panel, btn, grid, info, msg, pills, stage;
    let round = null, bombs = null, opened = 0, count = 3, lazy = null; // lazy: подкрутка, бомбы расставляются по ходу игры

    function mult(k, m) {
      if (k <= 0) return 1;
      let x = MINES_RTP;
      for (let i = 0; i < k; i++) x *= (N - i) / (N - m - i);
      return Math.min(MINES_MAX, floor2(x));
    }

    function mount(v) {
      count = OPTS.includes(Number(cs().mines)) ? Number(cs().mines) : 3;
      v.innerHTML = `<div class="lc-stage" data-stage>
          <div class="lc-pills" data-pills>${OPTS.map(n => `<button data-n="${n}">${n} 💣</button>`).join('')}</div>
          <div class="lc-minfo" data-info></div>
          <div class="lc-grid idle" data-grid>${Array.from({ length: N }, (_, i) => `<button class="lc-cell" data-i="${i}" disabled></button>`).join('')}</div>
        </div>
        <div class="lc-msg info" data-msg>выбери сколько бомб и депай. каждый лоуки поднимает икс</div>`;
      stage = v.querySelector('[data-stage]');
      pills = v.querySelector('[data-pills]'); grid = v.querySelector('[data-grid]'); info = v.querySelector('[data-info]'); msg = v.querySelector('[data-msg]');
      panel = betPanel(); v.appendChild(panel.el);
      btn = goBtn('депнуть'); v.appendChild(btn);
      pills.addEventListener('click', e => {
        const b = e.target.closest('button[data-n]');
        if (!b || round) return;
        count = Number(b.dataset.n); cs().mines = count; save(); renderInfo(); hp('light');
      });
      grid.addEventListener('click', e => { const c = e.target.closest('.lc-cell'); if (c) openCell(Number(c.dataset.i)); });
      btn.addEventListener('click', () => { if (round) { if (opened > 0) cashout(); } else start(); });
      renderInfo();
    }

    function renderInfo() {
      pills.querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.n) === count));
      pills.classList.toggle('locked', !!round);
      const next = mult(opened + 1, count);
      info.innerHTML = round
        ? `<span>найдено: <b>${opened}</b> из ${N - count}</span><span>сейчас <b>×${fmtM(mult(opened, count))}</b> · дальше <b>×${fmtM(next)}</b></span>`
        : `<span>бомб: <b>${count}</b></span><span>первый лоуки <b>×${fmtM(mult(1, count))}</b></span>`;
    }

    function start() {
      if (busy) return;
      const r = startRound('mines', panel.get());
      if (!r) return;
      round = r; opened = 0;
      const idx = Array.from({ length: N }, (_, i) => i);
      for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      bombs = new Set(idx.slice(0, count));
      const lk = luck();
      lazy = lk === 'normal' ? null : lk;
      if (lazy) bombs = new Set();
      grid.classList.remove('idle');
      grid.querySelectorAll('.lc-cell').forEach(c => { c.className = 'lc-cell'; c.innerHTML = ''; c.disabled = false; });
      panel.lock(true);
      btn.classList.add('cash'); btn.disabled = true; btn.textContent = 'открой хотя бы одну клетку';
      setMsg(msg, 'тыкай клетки. словишь бомбу — деп сгорит', 'info');
      renderInfo();
    }

    // при подкрутке бомбы заранее не стоят: в конце раунда ставим их на ещё не открытые клетки
    function placeLazyBombs(hit) {
      if (!lazy) return;
      const free = [];
      grid.querySelectorAll('.lc-cell').forEach(c => { const i = Number(c.dataset.i); if (!c.classList.contains('safe') && i !== hit) free.push(i); });
      for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
      const need = Math.max(0, count - (hit >= 0 ? 1 : 0));
      bombs = new Set(free.slice(0, need));
      if (hit >= 0) bombs.add(hit);
    }

    function revealAll(hit) {
      placeLazyBombs(hit);
      grid.querySelectorAll('.lc-cell').forEach(c => {
        const i = Number(c.dataset.i);
        c.disabled = true;
        if (c.classList.contains('safe') || i === hit) return;
        if (bombs.has(i)) { c.className = 'lc-cell bomb dim'; c.textContent = '💣'; }
        else { c.className = 'lc-cell safe dim'; c.innerHTML = `<img src="${IMG.lowkie}" alt="">`; }
      });
    }

    function openCell(i) {
      if (!round) return;
      const c = grid.querySelector(`[data-i="${i}"]`);
      if (!c || c.disabled) return;
      c.disabled = true;
      // подкрутка: «везёт» — бомба только если остались одни бомбы; «не везёт» — бомба уже на первой клетке
      const hitBomb = lazy === 'win' ? (N - opened <= count) : lazy === 'lose' ? true : bombs.has(i);
      if (hitBomb) {
        c.className = 'lc-cell bomb'; c.textContent = '💥';
        const r = round; round = null;
        endRound(r, 0);
        revealAll(i);
        setMsg(msg, 'бах. словил бомбу, деп сгорел', 'lose');
        finish();
        return;
      }
      c.className = 'lc-cell safe'; c.innerHTML = `<img src="${IMG.lowkie}" alt="">`;
      opened++;
      hp('light');
      if (opened >= N - count) { cashout(); return; }
      btn.disabled = false;
      btn.textContent = `забрать ${fmtAmt(round.cur, payoutOf(round.cur, round.bet, mult(opened, count)))}`;
      renderInfo();
    }

    function cashout() {
      if (!round || opened < 1) return;
      const r = round, m = mult(opened, count);
      round = null;
      const out = endRound(r, m);
      revealAll(-1);
      setMsg(msg, winText(r, out, m), out.net > 0 ? 'win' : 'info');
      if (m >= 5) rain(stage, r.cur);
      finish();
    }

    function finish() {
      panel.lock(false);
      btn.classList.remove('cash'); btn.disabled = false; btn.textContent = 'депнуть ещё';
      renderInfo();
    }

    return { mount, mult };
  })();

  // ============================ ИГРА 4: РУЛЕТКА ============================
  const roulette = (() => {
    const PATTERN = ['g', 'r', 'b', 'r', 'b', 'r', 'b', 'r', 'b', 'r', 'b', 'r', 'b', 'r', 'b'];
    const L = PATTERN.length, STEP = 70, TW = 64, REPEAT = 8;
    const NAMES = { r: 'красное', b: 'чёрное', g: 'лоуки' };
    let el, panel, btn, msg, strip, wrap, dots, pickEl;
    let choice = 'r', lastIdx = 0, hist = [];

    const tile = c => `<div class="lc-rl-t t-${c}">${c === 'g' ? `<img src="${IMG.lowkie}" alt="">` : ''}</div>`;
    const dotColor = c => c === 'g' ? '#0ecb81' : c === 'r' ? '#f6465d' : '#3a4254';

    function place(tileIndex, offset, anim) {
      const W = wrap.clientWidth || 320;
      const x = W / 2 - (tileIndex * STEP + TW / 2 + (offset || 0));
      strip.style.transition = anim ? 'transform 4.4s cubic-bezier(.08,.6,.12,1)' : 'none';
      strip.style.transform = `translateX(${x}px)`;
    }

    function mount(v) {
      el = v;
      choice = ['r', 'b', 'g'].includes(cs().rlPick) ? cs().rlPick : 'r';
      let tiles = '';
      for (let k = 0; k < REPEAT; k++) tiles += PATTERN.map(tile).join('');
      v.innerHTML = `<div class="lc-stage">
          <div class="lc-rl" data-wrap><div class="lc-rl-strip" data-strip>${tiles}</div><div class="lc-rl-mark"></div></div>
          <div class="lc-rl-dots" data-dots></div>
        </div>
        <div class="lc-rl-pick" data-pick>
          <button data-c="r" class="t-r"><small>×${ROULETTE_PAY.r}</small>красное</button>
          <button data-c="g" class="t-g"><img src="${IMG.lowkie}" alt="">лоуки ×${ROULETTE_PAY.g}</button>
          <button data-c="b" class="t-b"><small>×${ROULETTE_PAY.b}</small>чёрное</button>
        </div>
        <div class="lc-msg info" data-msg>выбирай цвет и лудь. лоуки падает редко, зато даёт ×${ROULETTE_PAY.g}</div>`;
      wrap = v.querySelector('[data-wrap]'); strip = v.querySelector('[data-strip]'); dots = v.querySelector('[data-dots]');
      pickEl = v.querySelector('[data-pick]'); msg = v.querySelector('[data-msg]');
      panel = betPanel(); v.appendChild(panel.el);
      btn = goBtn('залудить'); v.appendChild(btn);
      pickEl.addEventListener('click', e => {
        const b = e.target.closest('button[data-c]');
        if (!b || busy) return;
        choice = b.dataset.c; cs().rlPick = choice; save(); renderPick(); hp('light');
      });
      btn.addEventListener('click', spin);
      renderPick(); renderDots();
      requestAnimationFrame(() => place(L + lastIdx, 0, false));
    }

    function renderPick() { pickEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.c === choice)); }
    function renderDots() { dots.innerHTML = hist.map(c => `<i style="background:${dotColor(c)}"></i>`).join(''); }

    function spin() {
      if (busy) return;
      const r = startRound('roulette', panel.get());
      if (!r) return;
      const bet = choice;
      panel.lock(true); btn.disabled = true; pickEl.classList.add('locked');
      setMsg(msg, `деп на ${NAMES[bet]}…`, 'info');
      let idx = Math.floor(rnd() * L);
      const mode = luck();
      if (mode !== 'normal') {
        // подкрутка: «везёт» — выпадает твой цвет, «не везёт» — любой другой
        const ok = [];
        PATTERN.forEach((c, i) => { if ((mode === 'win') === (c === bet)) ok.push(i); });
        idx = ok[Math.floor(rnd() * ok.length)];
      }
      const color = PATTERN[idx];
      place(L + lastIdx, 0, false);
      void strip.offsetWidth;
      const jitter = (rnd() - 0.5) * (TW - 14);
      place(L * (REPEAT - 2) + idx, jitter, true);
      setTimeout(() => {
        lastIdx = idx;
        place(L + idx, jitter, false);
        const win = color === bet;
        const m = win ? ROULETTE_PAY[bet] : 0;
        const out = endRound(r, m);
        hist.unshift(color); if (hist.length > 14) hist.length = 14;
        renderDots();
        panel.lock(false); btn.disabled = false; pickEl.classList.remove('locked');
        if (win) { setMsg(msg, `выпало ${NAMES[color]}! ` + winText(r, out, m), 'win'); if (color === 'g') rain(el.querySelector('.lc-stage'), r.cur); }
        else setMsg(msg, `выпало ${NAMES[color]}. мимо`, 'lose');
      }, 4550);
    }

    return { mount };
  })();

  // ============================ ИГРА 5: ДАЙС ============================
  const dice = (() => {
    let panel, btn, msg, num, bar, mark, range, infoEl, modeEl;
    let chance = 50, mode = 'under';
    const multOf = ch => floor2(DICE_RTP * 100 / ch);
    const target = () => mode === 'under' ? chance : 100 - chance;

    function mount(v) {
      chance = Math.min(95, Math.max(2, Number(cs().diceChance) || 50));
      mode = cs().diceMode === 'over' ? 'over' : 'under';
      v.innerHTML = `<div class="lc-stage">
          <div class="lc-dnum" data-num>50.00</div>
          <div class="lc-dbar" data-bar><div class="lc-dmark" data-mark style="left:50%"><img src="${IMG.lowkie}" alt=""></div></div>
          <div class="lc-dscale"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
          <div class="lc-dmode" data-mode><button data-m="under">меньше</button><button data-m="over">больше</button></div>
          <input type="range" class="lc-range" min="2" max="95" step="1" data-range>
          <div class="lc-dinfo" data-info></div>
        </div>
        <div class="lc-msg info" data-msg>выпадет число от 0 до 100. ставь на меньше или больше</div>`;
      num = v.querySelector('[data-num]'); bar = v.querySelector('[data-bar]'); mark = v.querySelector('[data-mark]');
      range = v.querySelector('[data-range]'); infoEl = v.querySelector('[data-info]'); modeEl = v.querySelector('[data-mode]'); msg = v.querySelector('[data-msg]');
      range.value = chance;
      range.addEventListener('input', () => { chance = Number(range.value); render(); });
      range.addEventListener('change', () => { cs().diceChance = chance; save(); });
      modeEl.addEventListener('click', e => {
        const b = e.target.closest('button[data-m]');
        if (!b || busy) return;
        mode = b.dataset.m; cs().diceMode = mode; save(); render(); hp('light');
      });
      panel = betPanel(); v.appendChild(panel.el);
      btn = goBtn('залудить'); v.appendChild(btn);
      btn.addEventListener('click', roll);
      render();
    }

    function render() {
      const t = target();
      modeEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
      const g = '#0ecb81', r = 'rgba(246,70,93,.55)';
      bar.style.background = mode === 'under'
        ? `linear-gradient(90deg,${g} 0 ${t}%,${r} ${t}% 100%)`
        : `linear-gradient(90deg,${r} 0 ${t}%,${g} ${t}% 100%)`;
      infoEl.innerHTML = `<div><small>${mode === 'under' ? 'меньше' : 'больше'}</small><b>${t}</b></div>
        <div><small>шанс</small><b>${chance}%</b></div>
        <div><small>икс</small><b style="color:#ffd166">×${fmtM(multOf(chance))}</b></div>`;
    }

    function roll() {
      if (busy) return;
      const r = startRound('dice', panel.get());
      if (!r) return;
      panel.lock(true); btn.disabled = true; modeEl.classList.add('lc-locked'); range.disabled = true;
      num.className = 'lc-dnum';
      const t = target();
      let value = Math.floor(rnd() * 10000) / 100; // 0.00 … 99.99
      const lk = luck();
      if (lk !== 'normal') {
        // подкрутка: число выпадает в выигрышной («везёт») или проигрышной («не везёт») части шкалы
        const wantWin = lk === 'win';
        const low = wantWin === (mode === 'under');                 // нужна нижняя часть шкалы (до t) или верхняя (после t)
        const tc = Math.round(t * 100), top = 9999;                 // всё считаем в сотых долях
        let v;
        if (low) v = Math.floor(rnd() * tc);                        // 0 … t-0.01
        else v = tc + 1 + Math.floor(rnd() * Math.max(1, top - tc)); // t+0.01 … 99.99
        value = Math.min(top, v) / 100;
      }
      const win = mode === 'under' ? value < t : value > t;
      const t0 = performance.now();
      const spinNum = now => {
        if (now - t0 < 650) { num.textContent = (Math.random() * 100).toFixed(2); requestAnimationFrame(spinNum); return; }
        num.textContent = value.toFixed(2);
      };
      requestAnimationFrame(spinNum);
      mark.style.left = Math.min(100, Math.max(0, value)) + '%';
      setTimeout(() => {
        num.textContent = value.toFixed(2);
        const m = win ? multOf(chance) : 0;
        const out = endRound(r, m);
        num.className = 'lc-dnum ' + (win ? 'win' : 'lose');
        panel.lock(false); btn.disabled = false; modeEl.classList.remove('lc-locked'); range.disabled = false;
        if (win) setMsg(msg, winText(r, out, m), out.net > 0 ? 'win' : 'info');
        else setMsg(msg, `выпало ${value.toFixed(2)} — мимо`, 'lose');
      }, 720);
    }

    return { mount, multOf };
  })();

  const GAME_VIEWS = { slots, crash, mines, roulette, dice };

  // ============================ ВХОД ============================
  const openBtn = document.getElementById('openCasinoBtn');
  if (openBtn) openBtn.addEventListener('click', openCasino);

  window.LowkieCasino = { open: openCasino, close: closeCasino, _test: { slotMult: slots.multOf, slotPick: slots.pick, crashPoint: crash.genPoint, minesMult: mines.mult, diceMult: dice.multOf } };
})();
