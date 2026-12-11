/* v3.1 손맛 레이어: 일정 카드 분야색, 고른 순서 도장, 반기 변화 표시, 결과 성장표, 선택지 누름 연출 */
(function () {
  if (typeof THEMES === 'undefined') return;

  /* ── 일정 카드: 분야별 색 ── */
  const CAT = {};
  THEMES.forEach((t) => t.ids.forEach((id) => { if (!CAT[id]) CAT[id] = t.id; }));

  /* ── 지난 반기 대비 변화 ── */
  const hudVals = () => [S.fame, S.favor, S.w.approval, S.st.sta].map((v) => Math.round(v));
  function hudDiff() {
    const key = S.year * 10 + S.half;
    if (T.hudKey !== key) { T.hudBase = T.hudNow || null; T.hudNow = hudVals(); T.hudKey = key; }
    const now = hudVals(), base = T.hudBase;
    return now.map((v, i) => (base ? v - base[i] : 0));
  }

  const _home = scrHome;
  scrHome = function () {
    let html = _home.apply(this, arguments);
    // 반기 변화: 숫자 옆에 작게
    const diff = hudDiff();
    let i = 0;
    html = html.replace(/(<div class="hs"><span>[^<]*<\/span><b>)(\d+)(<\/b>)/g, (m, a, n, c) => {
      const d = diff[i++] || 0;
      return d ? `${a}${n}<i class="hd ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</i>${c}` : m;
    });
    // 카드: 분야 표시, 고른 순서
    html = html.replace(/<button class="ac ([^"]*)" data-a="pick" data-v="([^"]+)">/g, (m, cls, id) => {
      const n = T.picks.indexOf(id);
      const cat = CAT[id] ? ` cat-${CAT[id]}` : '';
      const nw = n >= 0 && id === T.picks[T.picks.length - 1] && T.lastPick === id ? ' nw' : '';
      return `<button class="ac ${cls}${cat}${nw}" data-a="pick" data-v="${id}"${n >= 0 ? ` data-n="${n + 1}"` : ''}>`;
    });
    T.lastPick = null;
    return html.replace('진행 · 체력 −0<', '진행<');
  };
  if (typeof H === 'object' && H.pick) {
    const _pick = H.pick;
    H.pick = function (v) { const had = T.picks.includes(v); const r = _pick.apply(this, arguments); T.lastPick = !had && T.picks.includes(v) ? v : null; return r; };
  }

  /* ── 선택지 힌트: "호감도 +" 같은 대목을 색 칩으로 ── */
  const BAD = /논란|구설|리스크|위험|부담|반발|역풍/;
  function chipHint(t) {
    t = t.replace(/((?:[가-힣]+ )?[가-힣]+ 위험)(?![^<]*<\/i>)/g, '<i class="hk wn">$1</i>')
      .replace(/(^|[\s,·])([가-힣]{1,4} 성장)/g, '$1<i class="hk up">$2</i>');
    return t.replace(/((?:(?:당내|지역|연고지|정권|국정|정치) )?[가-힣A-Za-z]+(?:·[가-힣A-Za-z]+)*(?: (?:소폭|크게|대폭|약간|조금|살짝))?) (\+\+|\+|−−|−|-)(?![\d가-힣])/g, (m, w, sg) => {
      const pos = sg[0] === '+';
      const good = BAD.test(w) ? !pos : pos;
      return `<i class="hk ${good ? 'up' : 'dn'}">${w} ${sg.replace('-', '−')}</i>`;
    }).replace(/([가-힣]+ 판정) · 성공 (\d+)%/g, (m, w, p) => `<i class="hk pr ${+p >= 60 ? 'hi' : +p >= 40 ? 'mid' : 'lo'}">${w} · 성공 ${p}%</i>`);
  }
  if (typeof choiceRows === 'function') {
    const _rows = choiceRows;
    choiceRows = function () {
      return _rows.apply(this, arguments).replace(/(<div><b>[\s\S]*?<\/b><span>)([\s\S]*?)(<\/span><\/div><\/button>)/g, (m, a, t, c) => a + chipHint(t) + c);
    };
  }

  /* ── 결과 카드: 성장표 ── */
  const BAR_KEYS = ['fame', 'favor', 'approval', 'standing', 'funds', 'int', 'cha', 'spk', 'pol', 'sta'];
  function board() {
    const rows = [], chips = [];
    const d = T.d || {}, db = T.db || {};
    BAR_KEYS.forEach((k) => {
      const v = d[k]; if (v == null || Math.abs(v) < 0.5) return;
      const n = Math.round(v); if (!n) return;
      const max = k === 'funds' ? 200 : 100;
      const now = clamp(getK(k), 0, max), before = clamp(now - v, 0, max);
      const pct = (x) => (x / max) * 100;
      const lo = Math.min(now, before), hi = Math.max(now, before);
      rows.push(`<div class="gr ${n > 0 ? 'up' : 'down'}" style="--i:${rows.length}"><span class="gr-k">${KEY_NAME[k]}</span>`
        + `<span class="gr-t"><i class="gr-base" style="width:${pct(lo).toFixed(1)}%"></i><i class="gr-d" style="left:${pct(lo).toFixed(1)}%;width:${Math.max(pct(hi - lo), 2.5).toFixed(1)}%"></i></span>`
        + `<b class="gr-v" data-n="${n}">${n > 0 ? '+' : '−'}${Math.abs(n)}</b><em>${Math.round(now)}</em></div>`);
    });
    for (const k in d) {
      if (BAR_KEYS.includes(k)) continue;
      const v = d[k]; if (Math.abs(v) < 0.5) continue;
      const n = Math.round(v); if (!n) continue;
      if (k === 'ideology') chips.push(`<span class="dl">성향 → ${v < 0 ? '진보' : '보수'} ${Math.abs(n)}</span>`);
      else chips.push(`<span class="dl ${(v > 0) !== (k === 'dirt') ? 'up' : 'down'}">${KEY_NAME[k] || k} ${n > 0 ? '+' : '−'}${Math.abs(n)}</span>`);
    }
    for (const k in db) {
      const v = db[k]; const n = Math.round(v); if (!n) continue;
      chips.push(`<span class="dl ${v > 0 ? 'up' : 'down'}">${REGIONS[k]} 기반 ${n > 0 ? '+' : '−'}${Math.abs(n)}</span>`);
    }
    if (!rows.length && !chips.length) return '';
    return `<div class="grs">${rows.join('')}</div>${chips.length ? `<div class="dls">${chips.join('')}</div>` : ''}`;
  }
  const _res = scrResult;
  scrResult = function (title, lines, next, nextLabel) {
    const html = _res.apply(this, arguments);
    const old = deltas();
    if (!old) return html;
    const i = html.lastIndexOf(old);
    return i < 0 ? html : html.slice(0, i) + board() + html.slice(i + old.length);
  };

  if (typeof document === 'undefined' || typeof TEST !== 'undefined' && TEST) return;
  const reduce = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || OPTS.fx === false;

  /* 성장표 숫자 올라가기 */
  function countUp() {
    if (reduce()) return;
    document.querySelectorAll('#app .gr-v[data-n]').forEach((el, i) => {
      const n = +el.dataset.n, sign = n > 0 ? '+' : '−', a = Math.abs(n), t0 = performance.now() + 260 + i * 140, dur = 420;
      el.textContent = sign + '0';
      const step = (t) => {
        const p = Math.min(1, Math.max(0, (t - t0) / dur));
        el.textContent = sign + Math.round(a * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }
  const _paint = paint;
  paint = function (html, still) { const r = _paint.apply(this, arguments); if (!still) try { countUp(); } catch (e) { /* 연출 실패는 무시 */ } return r; };

  /* 선택지: 누르면 잠깐 도장 찍히고 넘어간다 */
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.row.ch[data-a]');
    if (!b || b.disabled || reduce()) return;
    e.stopPropagation(); e.preventDefault();
    const box = b.parentElement;
    if (box.classList.contains('choosing')) return;
    box.classList.add('choosing'); b.classList.add('picked');
    setTimeout(() => act(b.dataset.a, b.dataset.v), 240);
  }, true);
})();
