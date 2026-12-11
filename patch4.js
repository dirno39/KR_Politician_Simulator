// 이번 생은 정치다 — v2.2 패치
// 1) 다음 선거까지 자동 진행 (기획서 12장: 성장 방향대로 일정 자동 선택, 사건에서만 멈춤)
// 2) 상단 바에 장관·총리 경력 표시
// 3) 일정이 가득 찼을 때 새 카드를 누르면 먼저 고른 일정과 바뀜

/* ───────── 2) 상단 바: 장관·총리 ───────── */
const CAB_TERM = 4; // 입각 후 2년(4턴)은 현직으로 본다
function cabinetTag() {
  if (['president', 'jail'].includes(S.role)) return '';
  const r = S.rec;
  const live = S.cabTurn != null && S.turn - S.cabTurn < CAB_TERM;
  if (r.pm) return live && S.cabPost === 'pm' ? '국무총리' : '전 국무총리';
  if (r.minister) return live && S.cabPost === 'minister' ? '장관' : '전 장관';
  return '';
}
bar = function () {
  const role = S.role === 'none' || S.role === 'tv' || S.role === 'abroad' || S.role === 'president' || S.role === 'jail'
    ? ROLE_NAME[S.role] : S.seat ? S.seat.name + (S.role === 'mp' ? ' 국회의원' : '') : ROLE_NAME[S.role];
  const cab = cabinetTag();
  // 현직 장관·총리는 원외 정치인보다 앞에 보인다
  const main = cab && !cab.startsWith('전') && S.role === 'none' ? cab : role + (cab ? ' · ' + cab : '');
  return `<header class="bar">
    <div class="bar-row"><b>${S.year}년 ${S.half === 1 ? '상반기' : '하반기'}</b><span>${esc(S.name)} · 만 ${Math.floor(S.age)}세</span>${btn('info', '', '내 정보', 'mini')}</div>
    <div class="bar-row sub">${partyChip(S.party)}<span>${main}${S.leader ? ' · 당대표' : ''}</span><span class="muted">${nextElection()}</span></div>
  </header>`;
};
// 입각·총리 수락 선택지를 감싸 재임 시작 시점을 기록한다 (결과 화면이 그려지기 전에)
[['minister', 'minister'], ['pm_offer', 'pm']].forEach(([id, post]) => {
  const e = EVENTS.find((x) => x.id === id);
  if (!e) return;
  e.ch.forEach((c) => {
    const run = c[2];
    c[2] = function (...a) {
      const before = post === 'pm' ? S.rec.pm : S.rec.minister;
      const out = run.apply(this, a);
      if (!before && (post === 'pm' ? S.rec.pm : S.rec.minister)) { S.cabTurn = S.turn; S.cabPost = post; }
      return out;
    };
  });
});

/* ───────── 3) 일정 교체 ───────── */
(() => {
  const _pick = H.pick;
  H.pick = function (v) {
    if (!T.picks.includes(v) && T.picks.length >= maxPicks()) T.picks.shift();
    return _pick.call(this, v);
  };
})();

/* ───────── 1) 자동 진행 ───────── */
const AUTO = { on: false, tok: 0, log: [], from: null, turns: 0, sum: '' };
const AUTO_MAX = 12; // 한 번에 최대 6년
const AUTO_PASS = ['toEvent', 'endTurn', 'next'];
const AUTO_SKIP_IDS = ['comeback', 'thinktank', 'floor', 'ambition', 'veto', 'pardon', 'reshuffle', 'filibuster', 'landmark', 'austerity', 'expo', 'campjoin', 'caucus', 'book', 'ad', 'memoir'];
const AUTO_MS = { home: 650, res: 1100, end: 800 };

function autoCan() {
  if (AUTO.on || TEST && globalThis.__noAuto) return false;
  if (!['none', 'mp', 'city', 'metro', 'gov', 'tv'].includes(S.role)) return false;
  return /^.+까지 \d+턴$/.test(nextElection());
}
function autoSnap() { return { fame: S.fame, favor: S.favor, sta: S.st.sta, standing: S.standing, year: S.year, half: S.half }; }
function autoPicks() {
  const n = maxPicks();
  const picks = T.picks.filter((id) => availActions().some((a) => a.id === id)).slice(0, n);
  const acts = availActions().filter((a) => !picks.includes(a.id));
  const sta = S.st.sta;
  const base = S.base[S.seat && S.seat.region ? S.seat.region : S.home] || 0;
  const soon = /까지 1턴$/.test(nextElection()); // 선거 직전에는 체력을 채워 둔다
  const need = { fame: 65 - S.fame, favor: 60 - S.favor, base: 45 - base };
  const score = (a) => {
    const d = a.desc || '';
    if (a.id === 'rest') return sta < 45 || (sta < 65 && soon) ? 200 : sta < 60 ? 15 : -100;
    if (AUTO_SKIP_IDS.includes(a.id) || a.mini || /판정|위험|논란|성향 강화|중도 이동|자금 −/.test(d)) return -1000;
    let s = 0;
    if (/인지도/.test(d)) s += need.fame;
    if (/호감도 \+/.test(d)) s += need.favor;
    if (/호감도 −/.test(d)) s -= Math.max(10, need.favor);
    if (/기반/.test(d)) s += need.base;
    if (/입지/.test(d) && S.party && S.party !== 'mine') s += 18;
    if (/입지 −/.test(d)) s -= 30;
    if (/공약/.test(d)) s += 30;
    if (/의정 실적/.test(d)) s += 25;
    if (/성장/.test(d)) s += 10;
    if (/자금/.test(d) && (S.funds || 0) < 30) s += 15;
    if (/체력 −/.test(d)) s -= sta < 70 ? 30 : 8;
    if (a.special) s += 6;
    if (typeof themeHit === 'function' && themeHit(a.id)) s += 20;
    return s;
  };
  acts.map((a) => [a, score(a) + rnd() * 3]).filter((x) => x[1] > -500).sort((x, y) => y[1] - x[1])
    .forEach(([a]) => { if (picks.length < n) picks.push(a.id); });
  if (picks.length < n && availActions().some((a) => a.id === 'rest') && !picks.includes('rest')) picks.push('rest');
  return picks;
}
function autoLater(ms, fn) { if (TEST) fn(); else setTimeout(fn, OPTS.fx === false ? Math.round(ms * 0.5) : ms); }
function autoBtns(html) {
  const out = [], re = /<button\b([^>]*\bdata-a="([^"]*)"[^>]*)>/g;
  let m;
  while ((m = re.exec(html))) if (!/\sdisabled/.test(m[1]) && !['info', 'autoStop'].includes(m[2])) out.push(m[2]);
  return out;
}
function autoStopScreen() {
  const stop = [scrElectionMenu, scrEnding, scrRetireAsk, scrAbroad, typeof scrJail === 'function' ? scrJail : null, typeof scrTermEnd === 'function' ? scrTermEnd : null];
  return stop.includes(T.cur) || !!S.over || !['none', 'mp', 'city', 'metro', 'gov', 'tv'].includes(S.role);
}
function autoStart() {
  AUTO.on = true; AUTO.log = []; AUTO.turns = 0; AUTO.sum = ''; AUTO.from = autoSnap(); AUTO.t0 = S.turn;
  show(scrHome, 'home');
}
function autoEnd(why) {
  if (!AUTO.on) return;
  AUTO.on = false; AUTO.tok++;
  AUTO.sum = autoSummary(why);
  show(T.cur, T.curName);
}
function autoSummary(why) {
  const a = AUTO.from, b = autoSnap(), n = S.turn - AUTO.t0;
  if (!a || n <= 0) return '';
  const diff = (label, x, y) => { const d = Math.round(y - x); return d ? `<span class="dl ${d > 0 ? 'up' : 'down'}">${label} ${d > 0 ? '+' : '−'}${Math.abs(d)}</span>` : ''; };
  const ds = diff('인지도', a.fame, b.fame) + diff('호감도', a.favor, b.favor) + diff('당내 입지', a.standing || 0, b.standing || 0) + diff('체력', a.sta, b.sta);
  const items = AUTO.log.slice(-8).map((x) => `<li><b>${x.when}</b>${x.lines.map((l) => `<span>${l}</span>`).join('')}</li>`).join('');
  return `<details class="autosum"${why === 'election' ? ' open' : ''}><summary>${ic('clock')}<b>자동 진행 ${n}반기</b><span>${why === 'election' ? '선거가 다가와 멈췄어요' : why === 'user' ? '멈췄어요' : '중요한 순간이라 멈췄어요'}</span></summary>
    ${ds ? `<div class="dls">${ds}</div>` : ''}<ol>${items}</ol></details>`;
}
function autoDecorate(html) {
  if (AUTO.sum) {
    const sum = AUTO.sum; AUTO.sum = '';
    return html.replace(/(<div class="pad[^"]*">)/, `$1${sum}`);
  }
  if (AUTO.on) {
    const waiting = T.curName !== 'home' && !AUTO_PASS.includes(autoBtns(html).length === 1 ? autoBtns(html)[0] : '');
    return html + `<div class="autospace"></div><div class="autopill${waiting ? ' wait' : ''}"><i></i><span>${waiting ? '확인하거나 고르면 이어서 진행해요' : `자동 진행 중 · ${S.turn - AUTO.t0 + 1}반기째`}</span><button data-a="autoStop">멈추기</button></div>`;
  }
  if (T.curName === 'home' && autoCan()) {
    const m = nextElection().match(/^(.+)까지 (\d+)턴$/);
    const b = `<button class="autob" data-a="autoOn">${ic('clock')}<span><b>${m[1]}까지 자동 진행</b><small>${m[2]}턴 · 일정은 성장 방향대로, 사건에서는 멈춤</small></span></button>`;
    return html.replace('<div class="sticky">', b + '<div class="sticky">');
  }
  return html;
}
function autoAfter() {
  if (!AUTO.on) return;
  const tok = ++AUTO.tok;
  if (autoStopScreen()) return autoEnd(T.cur === scrElectionMenu ? 'election' : 'stop');
  if (S.turn - AUTO.t0 >= AUTO_MAX) return autoEnd('stop');
  const go = (ms, fn) => autoLater(ms, () => { if (AUTO.on && tok === AUTO.tok) fn(); });
  if (T.curName === 'home') {
    if (T.picks.length === maxPicks()) return go(AUTO_MS.home, () => act('go'));
    return go(120, () => { T.picks = autoPicks(); show(scrHome, 'home'); });
  }
  const bs = autoBtns(T.html);
  if (bs.length === 1 && AUTO_PASS.includes(bs[0])) {
    return go(bs[0] === 'next' ? AUTO_MS.end : AUTO_MS.res, () => {
      if (bs[0] !== 'next') {
        const lines = (T.lines || []).filter(Boolean);
        const when = `${S.year} ${S.half === 1 ? '상' : '하'}`, last = AUTO.log[AUTO.log.length - 1];
        if (lines.length) { if (last && last.when === when) last.lines.push(...lines); else AUTO.log.push({ when, lines }); }
      }
      act(bs[0]);
    });
  }
  // 사건·속보·보궐선거 제안: 플레이어가 고를 때까지 기다린다
}
show = function (fn, name) {
  const same = !!name && T.curName === name;
  T.cur = fn; T.curName = name || '';
  paint(autoDecorate(fn()), same);
  autoAfter();
};
H.autoOn = function () { if (autoCan()) autoStart(); };
H.autoStop = function () { autoEnd('user'); };
