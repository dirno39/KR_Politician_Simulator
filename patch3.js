// 이번 생은 정치다 — 2.1 베타테스트 반영
// 기획자·UI/UX 디자이너·게이머 베타테스트 피드백 반영. patch2.js 뒤에 로드한다.

/* ───────── 공용 도우미 ───────── */
// 받침에 맞는 조사: josa('김정치', '을/를') → '김정치를'
function josa(word, pair) {
  const w = String(word).replace(/[」'"\s)]+$/, ''), ch = w.charCodeAt(w.length - 1);
  const has = ch >= 0xac00 && ch <= 0xd7a3 ? (ch - 0xac00) % 28 > 0 : /[013678]$/.test(w);
  const [a, b] = pair.split('/');
  return word + (has ? a : b);
}
function uniqNames(n) { const out = new Set(); let guard = 0; while (out.size < n && guard++ < 500) out.add(npcName()); return [...out]; }
// 같은 자리는 12년(24턴) 안에 세 번까지만
function termLimited(d) { return d.type !== 'general' && (S.rec.seatWins || []).filter((w) => w.name === d.name && S.turn - w.turn < 24).length >= 3; }

/* ───────── 화면 효과 기본값: 시스템의 '동작 줄이기'를 따른다 ───────── */
try { if (!localStorage.getItem(OPT_KEY) && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) OPTS.fx = false; } catch (e) { /* 저장소 없음 */ }

/* ───────── 매 턴: 민심은 식고, 대통령 지지율은 평균으로 돌아간다 ───────── */
const _officeTick = officeTick;
officeTick = function (notes) {
  _officeTick(notes);
  if (S.favor > 55) mod('favor', -(S.favor - 55) * 0.05);
  if (S.w.playerPres) {
    mod('approval', (40 - S.w.approval) * 0.12);
    if (S.w.presTurn >= 6) { mod('approval', -1.5); if (S.w.presTurn === 6) notes.push('임기 후반에 들어섰다. 레임덕이라는 말이 나오기 시작한다.'); }
  }
};

/* ───────── 상단 바: 수감·출마 제한 중에는 그 남은 기간을 ───────── */
const _nextElection = nextElection;
nextElection = function () {
  if (S.role === 'jail') return `출소까지 ${S.jail}턴`;
  if (S.banUntil > S.turn) return `출마 제한 ${S.banUntil - S.turn}턴`;
  return _nextElection();
};

/* ───────── 컷오프 뒤 두 번째 기회: 전략공천 제안 ───────── */
const _nominate = nominate;
nominate = function () {
  _nominate();
  const el = T.el;
  if (el && el.nom === 'cutoff' && !el.by && el.type === 'general' && chance(0.5)) {
    const alts = GENERAL_DISTRICTS.filter((d) => d.name !== el.place.name && advantage(S.party, d.L) <= 0 && advantage(S.party, d.L) >= -1);
    if (alts.length) { el.alt = pick(alts); show(scrNom); }
  }
};
H.elAlt = function () {
  const el = T.el; if (!el || !el.alt) return;
  el.place = Object.assign({ type: 'general' }, el.alt); el.alt = null; el.nom = 'direct'; el.strategic = true;
  log(`컷오프 뒤 ${el.place.name}에 전략공천됐다.`);
  show(scrNom);
};

/* ───────── TV 토론: 상대 유형은 한 선거 동안 고정, 답 순서는 섞고, 최근 질문은 다시 안 낸다 ───────── */
newDebate = function (el) {
  const recent = S.debSeen || [];
  let pool = DEBATES.filter((q) => !(el.type === 'pres' && /이 지역|버스 요금/.test(q.q)) && !recent.includes(q.q));
  if (pool.length < 3) pool = DEBATES.filter((q) => !(el.type === 'pres' && /이 지역|버스 요금/.test(q.q)));
  pool = pool.slice();
  const qs = [];
  for (let i = 0; i < 3; i++) {
    const q = pool.splice(Math.floor(rnd() * pool.length), 1)[0], o = q.o.slice();
    for (let j = o.length - 1; j > 0; j--) { const k = Math.floor(rnd() * (j + 1)); [o[j], o[k]] = [o[k], o[j]]; }
    qs.push({ q: q.q, o });
  }
  S.debSeen = recent.concat(qs.map((q) => q.q)).slice(-9);
  el.arch = el.arch || pick(ARCH);
  return { qs, i: 0, wins: 0, lastText: '', arch: el.arch, tier: (el.type === 'pres' ? 12 : el.type === 'general' || el.type === 'city' ? 0 : 6) + ({ mute: -10, star: 6 }[mainRival(el).trait] || 0) };
};

/* ───────── 선거 캠프: 직전 선거에서 본 돌발 상황은 이번엔 쉰다 ───────── */
const _campIntro3 = campIntro;
campIntro = function () { S.campPrev = S.campCur || []; S.campCur = []; _campIntro3(); };

/* ───────── 이벤트 조건 정리 ───────── */
function wrapCond(id, extra) { const e = EVENTS.find((x) => x.id === id); if (e) { const c = e.cond; e.cond = () => c() && extra(); } }
wrapCond('factory', () => S.role !== 'president');
['rival', 'rival_rise', 'rival_deal', 'rival_fall', 'lineup', 'mentor'].forEach((id) => wrapCond(id, () => S.party !== 'mine'));
// 약속한 이야기는 반드시 돌아온다
['promise_due', 'bet_due', 'whistle_back', 'donor_due', 'usb_use'].forEach((id) => { const e = EVENTS.find((x) => x.id === id); if (e) e.weight = () => 8; });
const TICKS = { gate: '여야, 국정조사 공방', fx: '외환 당국 긴급 회의', summit: '외신 일제히 긴급 타전', tragedy: '희생자 추모 물결', opp_leader: '야당 지도부 비상 체제', feud: '최고위원회 파행', fanclub: '팬카페 회원 급증', fake: '선관위 "허위 사실 엄정 대응"', poll_star: '여의도 셈법 복잡해져', sports: '광화문 응원 인파', pandemic: '방역 당국 위기 경보 상향', flood: '이재민 대피소 운영', housing: '청년층 분노 확산', scoop: '정치권 촉각', third: '정계 개편 신호탄' };
BREAKING.forEach((b) => { if (TICKS[b.id]) b.tick = TICKS[b.id]; });
TL_ICON.unshift([/선고받았다|압수수색|형기를 마치고/, ic('ban'), 'bad']);
