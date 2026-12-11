// v3.0 사운드 — Web Audio 합성만 사용 (오디오 파일·네트워크·라이브러리 없음)
// BGM 3종(집무실·선거전·회고)과 짧은 효과음. 첫 터치/키 입력에서만 소리를 켠다.
// 외부 호출: window.jcSfx(kind[, delaySec]) — tap pick unpick choose statUp statDown bigUp bigDown stamp news win lose turn count coin alert
// 설정: OPTS.sfx(효과음), OPTS.bgm(배경음악). M 키로 모든 소리 끄기/켜기.
(function () {
  'use strict';
  const W = typeof window !== 'undefined' ? window : null;
  const noop = function () {};
  const errs = [];
  const err = (e) => { if (errs.length < 50) errs.push(e); };
  if (W) { W.jcSfx = noop; W.__jcSoundErr = errs; }

  /* ───────── 설정: 기본값은 켜짐 (저장하지 않는다 → 동작 줄이기 기본값 판정에 영향 없음) ───────── */
  const hasOpts = typeof OPTS === 'object' && OPTS;
  if (hasOpts) { if (OPTS.sfx === undefined) OPTS.sfx = true; if (OPTS.bgm === undefined) OPTS.bgm = true; }
  const sfxOn = () => !hasOpts || OPTS.sfx !== false;
  const bgmOn = () => !hasOpts || OPTS.bgm !== false;
  const saveOpts = () => { try { localStorage.setItem(OPT_KEY, JSON.stringify(OPTS)); } catch (e) { /* 저장소 없음 */ } };

  const isTest = typeof TEST !== 'undefined' && TEST;
  const AC = W && (W.AudioContext || W.webkitAudioContext);
  const supported = !!(W && AC && !isTest && typeof document !== 'undefined' && document.addEventListener);

  /* ───────── 설정 화면: 효과음·배경음악 두 줄 ───────── */
  if ((supported || isTest) && hasOpts && typeof scrOpts === 'function') {
    try {
      const _scrOpts = scrOpts;
      const row = (k, name, desc) => `<button class="row act ${OPTS[k] ? 'on' : ''}" data-a="opt" data-v="${k}"><i class="swi"><span class="sw ${OPTS[k] ? 'on' : ''}"></span></i><div><b>${name}</b><span>${desc}</span></div></button>`;
      scrOpts = function () {
        const html = _scrOpts.apply(this, arguments);
        try {
          if (html.indexOf('data-v="sfx"') >= 0) return html;
          const rows = row('sfx', '효과음', '선택, 도장, 속보, 개표 결과 소리. M 키로 모든 소리를 끄고 켭니다') + row('bgm', '배경음악', '상황에 따라 바뀌는 잔잔한 음악');
          const re = /<button\b[^>]*data-a="opt"[\s\S]*?<\/button>/g;
          let m, end = -1;
          while ((m = re.exec(html))) end = m.index + m[0].length;
          if (end < 0) { const w = html.search(/<button\b[^>]*data-a="wipe"/); end = w >= 0 ? w : html.lastIndexOf('</div>'); }
          if (end < 0) return html + rows;
          return html.slice(0, end) + rows + html.slice(end);
        } catch (e) { err(e); return html; }
      };
    } catch (e) { err(e); }
  }
  if (!supported) return; // 테스트·구형 브라우저: 여기서 끝 (jcSfx는 no-op)

  /* ───────── 엔진 ───────── */
  const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const micro = (fn) => { try { if (typeof queueMicrotask === 'function') queueMicrotask(fn); else Promise.resolve().then(fn); } catch (e) { err(e); } };
  let ac = null, master, sfxBus, bgmBus, bgmDuck, convIn, noiseBuf = null, unlocked = false;

  function build() {
    ac = new AC({ latencyHint: 'interactive' });
    master = ac.createGain(); master.gain.value = 0.35;
    let out = ac.destination;
    if (ac.createDynamicsCompressor) {
      const c = ac.createDynamicsCompressor();
      try { c.threshold.value = -16; c.knee.value = 12; c.ratio.value = 3; c.attack.value = 0.005; c.release.value = 0.25; } catch (e) { /* 미지원 */ }
      c.connect(out); out = c;
    }
    master.connect(out);
    sfxBus = ac.createGain(); sfxBus.gain.value = sfxOn() ? 0.6 : 0; sfxBus.connect(master);
    bgmBus = ac.createGain(); bgmBus.gain.value = 0.18; bgmBus.connect(master);
    bgmDuck = ac.createGain(); bgmDuck.gain.value = 1; bgmDuck.connect(bgmBus);
    // 잔향: 노이즈로 만든 짧은 임펄스, 없으면 피드백 딜레이
    convIn = ac.createGain(); convIn.gain.value = 1;
    const wet = ac.createGain(); wet.gain.value = 0.22; wet.connect(master);
    const sr = ac.sampleRate || 44100;
    if (ac.createConvolver) {
      const len = Math.floor(sr * 1.7), ir = ac.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      const cv = ac.createConvolver(); cv.buffer = ir;
      const tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 4200;
      convIn.connect(cv); cv.connect(tone); tone.connect(wet);
    } else {
      const dl = ac.createDelay(1), fb = ac.createGain(), lp = ac.createBiquadFilter();
      dl.delayTime.value = 0.19; fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 2600;
      convIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet);
    }
    const s1 = ac.createGain(); s1.gain.value = 0.12; sfxBus.connect(s1); s1.connect(convIn);
    const s2 = ac.createGain(); s2.gain.value = 0.35; bgmBus.connect(s2); s2.connect(convIn);
    noiseBuf = ac.createBuffer(1, sr, sr);
    const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }

  // 기본 보이스: 오실레이터 + 엔벨로프(+필터, 글라이드, 잔향 보내기)
  function voice(o) {
    const t = o.t, d = o.d, a = o.a || 0.005, g = o.g || 0.2;
    const osc = ac.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.gl || d));
    if (o.det) osc.detune.setValueAtTime(o.det, t);
    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(g, t + a);
    if (o.hold) env.gain.setValueAtTime(g, t + a + o.hold);
    env.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let node = osc;
    if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + (o.lpt || d)); f.Q.value = o.q || 0.7; osc.connect(f); node = f; }
    node.connect(env); env.connect(o.dest);
    if (o.wet) { const s = ac.createGain(); s.gain.value = o.wet; env.connect(s); s.connect(convIn); }
    osc.start(t); osc.stop(t + d + 0.03);
    return osc;
  }
  function noise(o) {
    const t = o.t, d = o.d, a = o.a || 0.002, g = o.g || 0.1;
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = o.ft || 'highpass'; f.frequency.setValueAtTime(o.f || 3000, t); f.Q.value = o.q || 0.7;
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + d);
    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(g, t + a); env.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(f); f.connect(env); env.connect(o.dest);
    if (o.wet) { const s = ac.createGain(); s.gain.value = o.wet; env.connect(s); s.connect(convIn); }
    src.start(t, Math.random() * 0.5); src.stop(t + d + 0.03);
  }
  // 악기
  const marimba = (dest, m, t, g, wet) => { const f = mf(m); voice({ dest, f, t, d: 0.32, a: 0.002, g, wet }); voice({ dest, f: f * 4, t, d: 0.06, a: 0.001, g: g * 0.22 }); };
  const bell = (dest, m, t, d, g, wet) => { const f = mf(m); voice({ dest, f, t, d, a: 0.003, g, wet }); voice({ dest, f: f * 2.76, t, d: d * 0.4, a: 0.002, g: g * 0.22 }); voice({ dest, f: f * 5.4, t, d: d * 0.18, a: 0.001, g: g * 0.07 }); };
  function epiano(dest, m, t, d, g) {
    // FM 일렉피아노: 모듈레이터가 빠르게 잦아들며 '팅' 하는 어택만 남긴다
    const f = mf(m), car = ac.createOscillator(), mod = ac.createOscillator(), mg = ac.createGain(), env = ac.createGain();
    car.type = 'sine'; mod.type = 'sine';
    car.frequency.setValueAtTime(f, t); mod.frequency.setValueAtTime(f, t);
    mg.gain.setValueAtTime(f * 1.4, t); mg.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.35);
    env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(g, t + 0.008); env.gain.exponentialRampToValueAtTime(g * 0.35, t + 0.4); env.gain.exponentialRampToValueAtTime(0.0001, t + d);
    mod.connect(mg); mg.connect(car.frequency); car.connect(env); env.connect(dest);
    car.start(t); mod.start(t); car.stop(t + d + 0.03); mod.stop(t + d + 0.03);
  }
  function brass(dest, m, t, d, g, wet) {
    const f = mf(m), lp = ac.createBiquadFilter(), env = ac.createGain();
    lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(500, t); lp.frequency.exponentialRampToValueAtTime(2600, t + 0.04); lp.frequency.exponentialRampToValueAtTime(1100, t + Math.max(0.1, d));
    env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(g, t + 0.025); env.gain.setValueAtTime(g * 0.8, t + Math.max(0.05, d * 0.6)); env.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.15);
    [['sawtooth', 0, 0.45], ['triangle', 6, 0.7], ['sawtooth', -7, 0.3]].forEach(([ty, det, lv]) => {
      const o = ac.createOscillator(), og = ac.createGain(); o.type = ty; o.frequency.setValueAtTime(f, t); o.detune.setValueAtTime(det, t); og.gain.value = lv;
      o.connect(og); og.connect(lp); o.start(t); o.stop(t + d + 0.2);
    });
    lp.connect(env); env.connect(dest);
    if (wet) { const s = ac.createGain(); s.gain.value = wet; env.connect(s); s.connect(convIn); }
  }
  const timpani = (dest, m, t, g, d) => { const f = mf(m); voice({ dest, f: f * 1.15, f2: f, gl: 0.06, t, d: d || 0.5, a: 0.004, g }); noise({ dest, t, d: 0.08, ft: 'lowpass', f: 700, g: g * 0.25 }); };
  const kick = (dest, t, g) => voice({ dest, f: 125, f2: 42, gl: 0.12, t, d: 0.24, a: 0.002, g });
  const hat = (dest, t, g) => noise({ dest, t, d: 0.035, f: 7500, g });
  const snare = (dest, t, g) => { noise({ dest, t, d: 0.13, ft: 'bandpass', f: 1900, q: 0.6, g }); voice({ dest, f: 200, f2: 150, t, d: 0.08, g: g * 0.5 }); };
  function pad(dest, notes, t, d, g) {
    notes.forEach((m) => [-7, 7].forEach((det) => voice({ dest, type: 'triangle', f: mf(m), det, t, d, a: 0.45, hold: Math.max(0, d - 1.1), g, lp: 1300 })));
  }
  const bass = (dest, m, t, d, g) => { voice({ dest, f: mf(m), t, d, a: 0.01, g }); voice({ dest, type: 'triangle', f: mf(m) * 2, t, d: d * 0.6, a: 0.01, g: g * 0.22, lp: 700 }); };
  const pulse = (dest, m, t, d, g) => voice({ dest, type: 'sawtooth', f: mf(m), t, d, a: 0.004, g, lp: 1300, lp2: 240, lpt: 0.13, q: 5 });

  /* ───────── 효과음 ───────── */
  const SFX = {
    tap(t, o) { voice({ dest: o, f: 1500, f2: 980, gl: 0.03, t, d: 0.045, a: 0.002, g: 0.18 }); noise({ dest: o, t, d: 0.02, f: 4000, g: 0.04 }); },
    pick(t, o) { marimba(o, 76, t, 0.3, 0.1); marimba(o, 83, t + 0.055, 0.26, 0.1); },
    unpick(t, o) { marimba(o, 81, t, 0.2); marimba(o, 74, t + 0.05, 0.17); },
    choose(t, o) { voice({ dest: o, f: 180, f2: 85, gl: 0.08, t, d: 0.1, a: 0.002, g: 0.38 }); marimba(o, 79, t + 0.01, 0.2, 0.2); marimba(o, 86, t + 0.012, 0.15, 0.2); },
    statUp(t, o) { [72, 76, 79].forEach((m, i) => marimba(o, m, t + i * 0.045, 0.2 - i * 0.02, 0.2)); },
    statDown(t, o) { voice({ dest: o, type: 'triangle', f: mf(69), t, d: 0.2, g: 0.2, lp: 1800 }); voice({ dest: o, type: 'triangle', f: mf(65), t: t + 0.09, d: 0.3, g: 0.18, lp: 1500 }); },
    bigUp(t, o) {
      [72, 76, 79, 84, 88].forEach((m, i) => bell(o, m, t + i * 0.055, 0.6, 0.18, 0.35));
      noise({ dest: o, t: t + 0.1, d: 0.6, a: 0.05, f: 6500, g: 0.035, wet: 0.3 });
    },
    bigDown(t, o) {
      voice({ dest: o, f: 120, f2: 48, gl: 0.3, t, d: 0.38, a: 0.003, g: 0.55 });
      noise({ dest: o, t, d: 0.25, ft: 'lowpass', f: 420, g: 0.16 });
      [45, 48].forEach((m) => voice({ dest: o, type: 'triangle', f: mf(m), t: t + 0.02, d: 0.8, a: 0.02, g: 0.14, lp: 600, wet: 0.25 }));
    },
    stamp(t, o) {
      noise({ dest: o, t, d: 0.07, ft: 'lowpass', f: 950, a: 0.001, g: 0.32 });
      voice({ dest: o, f: 155, f2: 58, gl: 0.12, t, d: 0.16, a: 0.001, g: 0.5 });
      voice({ dest: o, f: 2300, t: t + 0.002, d: 0.018, a: 0.001, g: 0.05 });
    },
    news(t, o) {
      noise({ dest: o, t, d: 0.26, a: 0.12, ft: 'bandpass', f: 700, f2: 4200, q: 0.9, g: 0.06 });
      [67, 74].forEach((m) => brass(o, m, t + 0.12, 0.11, 0.13, 0.15));
      [72, 79, 84].forEach((m) => brass(o, m, t + 0.27, 0.5, 0.12, 0.3));
      timpani(o, 43, t + 0.27, 0.3, 0.45);
    },
    win(t, o) {
      [60, 64, 67].forEach((m, i) => brass(o, m, t + i * 0.11, 0.1, 0.16, 0.15));
      const h = t + 0.36;
      [60, 72, 76, 79].forEach((m) => brass(o, m, h, 1.0, 0.12, 0.4));
      timpani(o, 48, h, 0.4, 0.7);
      noise({ dest: o, t: h, d: 1.5, a: 0.01, f: 5200, g: 0.06, wet: 0.4 });
      [84, 88, 91].forEach((m, i) => bell(o, m, h + 0.16 + i * 0.08, 0.7, 0.07, 0.4));
    },
    lose(t, o) {
      [[67, 0, 0.32], [63, 0.3, 0.32], [60, 0.6, 1.0]].forEach(([m, dt, d]) => voice({ dest: o, type: 'triangle', f: mf(m), t: t + dt, d, a: 0.02, g: 0.2, lp: 1400, wet: 0.3 }));
      voice({ dest: o, f: mf(36), t: t + 0.6, d: 1.3, a: 0.05, g: 0.3 });
      voice({ dest: o, type: 'triangle', f: mf(48), t: t + 0.6, d: 1.2, a: 0.05, g: 0.1, lp: 500 });
    },
    turn(t, o) { noise({ dest: o, t, d: 0.22, a: 0.08, ft: 'bandpass', f: 1400, f2: 5200, q: 0.8, g: 0.07 }); voice({ dest: o, f: 2100, t: t + 0.16, d: 0.02, g: 0.03 }); },
    count(t, o) {
      const N = 12, L = 1.1;
      for (let i = 0; i < N; i++) { const x = i / N; timpani(o, 41, t + L * (1 - Math.pow(1 - x, 1.6)), 0.06 + 0.2 * x, 0.25); }
      timpani(o, 41, t + L + 0.08, 0.36, 0.7);
      noise({ dest: o, t: t + L + 0.08, d: 1.1, f: 5000, g: 0.05, wet: 0.35 });
    },
    coin(t, o) { bell(o, 83, t, 0.35, 0.2, 0.2); bell(o, 88, t + 0.07, 0.5, 0.2, 0.25); },
    alert(t, o) { voice({ dest: o, type: 'triangle', f: mf(81), t, d: 0.13, g: 0.2, lp: 3000 }); voice({ dest: o, type: 'triangle', f: mf(76), t: t + 0.12, d: 0.2, g: 0.18, lp: 3000 }); },
  };
  const DUCK = { win: 2.2, lose: 2.0, news: 1.0, count: 1.4, bigUp: 0.8, bigDown: 0.9 };
  const last = {};
  let lastPlayAt = -1e9;
  let startedAt = [];
  function play(kind, delay) {
    // 첫 탭에서는 resume()이 끝나기 전이라 suspended일 수 있다: 예약만 해 두면 재개와 함께 난다
    if (!ac || !unlocked || !sfxOn() || ac.state === 'closed' || document.hidden) return false;
    const fn = SFX[kind]; if (!fn) return false;
    const n = now();
    if (n - (last[kind] || -1e9) < (kind === 'tap' ? 45 : 120)) return false;
    startedAt = startedAt.filter((x) => n - x < 120);
    if (startedAt.length > 6) return false; // 한꺼번에 몰리면 버린다
    last[kind] = n; startedAt.push(n); lastPlayAt = n;
    const t = ac.currentTime + 0.01 + (delay > 0 ? delay : 0);
    fn(t, sfxBus);
    if (DUCK[kind]) duck(t, DUCK[kind]);
    return true;
  }
  function duck(t, len) {
    const g = bgmDuck.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value || 1, t); g.linearRampToValueAtTime(0.35, t + 0.08); g.setValueAtTime(0.35, t + len); g.linearRampToValueAtTime(1, t + len + 0.8);
  }

  /* ───────── 배경음악: 룩어헤드 스케줄러 (25ms마다 0.12초 앞까지 예약) ───────── */
  const CALM = [
    { r: 48, v: [64, 67, 71, 74] }, { r: 45, v: [64, 67, 69, 72] }, { r: 41, v: [64, 65, 69, 72] }, { r: 43, v: [62, 65, 67, 71] },
    { r: 48, v: [64, 67, 71, 74] }, { r: 40, v: [62, 64, 67, 71] }, { r: 41, v: [64, 65, 69, 72] }, { r: 43, v: [62, 65, 67, 72] },
  ];
  const PENTA = [72, 74, 76, 79, 81, 84];
  const TENSE = [{ r: 45, v: [57, 60, 64] }, { r: 41, v: [57, 60, 65] }, { r: 38, v: [57, 62, 65] }, { r: 40, v: [56, 59, 64] }];
  const END = [
    { r: 41, v: [60, 64, 65, 69] }, { r: 43, v: [59, 62, 67, 71] }, { r: 40, v: [59, 62, 64, 67] }, { r: 45, v: [60, 64, 67, 69] },
    { r: 38, v: [60, 62, 65, 69] }, { r: 43, v: [59, 62, 65, 67] }, { r: 48, v: [59, 64, 67, 72] }, { r: 48, v: [60, 64, 67, 72] },
  ];
  // [마디, 16분 위치, 음, 길이(16분)]
  const END_MEL = [[0, 0, 81, 8], [0, 8, 79, 4], [0, 12, 76, 4], [1, 0, 74, 8], [1, 8, 71, 4], [1, 12, 74, 4], [2, 0, 79, 12], [2, 12, 76, 4],
    [3, 0, 84, 8], [3, 8, 83, 4], [3, 12, 81, 4], [4, 0, 77, 8], [4, 8, 81, 4], [4, 12, 84, 4], [5, 0, 83, 8], [5, 8, 86, 8], [6, 0, 84, 16], [7, 8, 79, 4], [7, 12, 76, 4]];
  const TRACKS = {
    calm: {
      bpm: 84,
      step(o, s, t, sd) {
        const bar = Math.floor(s / 16) % 8, pos = s % 16, c = CALM[bar], vel = () => 0.85 + Math.random() * 0.2;
        if (pos === 0) { c.v.forEach((m, i) => epiano(o, m, t + i * 0.012, 2.6, 0.1 * vel())); bass(o, c.r, t, sd * 14, 0.26); }
        if (pos === 8 && bar % 2 === 1) bass(o, c.r + 7, t, sd * 6, 0.14);
        if (pos === 10 && Math.random() < 0.3) c.v.slice(2).forEach((m) => epiano(o, m, t, 1.2, 0.06 * vel()));
        if (pos % 2 === 0 && pos !== 0 && Math.random() < 0.17) {
          const tones = PENTA.filter((m) => c.v.some((x) => (x - m) % 12 === 0) || Math.random() < 0.4);
          marimba(o, tones[Math.floor(Math.random() * tones.length)] || 79, t, 0.1 * vel(), 0.4);
        }
      },
    },
    tense: {
      bpm: 110,
      step(o, s, t, sd) {
        const bar = Math.floor(s / 16) % 4, pos = s % 16, c = TENSE[bar], cyc = Math.floor(s / 64);
        if (pos % 2 === 0) pulse(o, c.r + (pos === 6 || pos === 14 ? 12 : 0), t, sd * 1.6, pos % 8 === 0 ? 0.17 : 0.11);
        if (pos === 0 || pos === 8 || (bar === 3 && pos === 14)) kick(o, t, 0.4);
        if (pos === 4 || pos === 12) snare(o, t, bar === 3 && pos === 12 ? 0.16 : 0.11);
        if (pos % 2 === 0) hat(o, t, pos % 4 === 2 ? 0.09 : 0.05);
        if (bar === 3 && pos >= 13) hat(o, t, 0.06);
        if (pos === 0) pad(o, c.v, t, sd * 16, 0.035);
        if (cyc % 2 === 1 && pos === 12 && bar % 2 === 0) bell(o, c.v[2] + 12, t, 0.5, 0.06, 0.5);
      },
    },
    ending: {
      bpm: 76,
      step(o, s, t, sd) {
        const bar = Math.floor(s / 16) % 8, pos = s % 16, c = END[bar];
        if (pos === 0) { pad(o, c.v, t, sd * 16, 0.028); bass(o, c.r, t, sd * 15, 0.24); }
        if (pos % 2 === 0) { const arp = [0, 1, 2, 3, 2, 1, 2, 3]; epiano(o, c.v[arp[pos / 2]], t, 0.9, 0.055); }
        END_MEL.forEach(([b, p, m, l]) => { if (b === bar && p === pos) bell(o, m, t, Math.min(2.2, sd * l + 0.4), 0.09, 0.45); });
      },
    },
  };
  let cur = null, want = 'calm', timer = null;
  function setTrack(name) {
    want = name;
    if (!ac || !unlocked) return;
    if (!bgmOn()) return stopTrack();
    if (cur && cur.name === name) return;
    stopTrack();
    const g = ac.createGain(), t = ac.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 1.2); g.connect(bgmDuck);
    const def = TRACKS[name];
    cur = { name, def, g, s: 0, next: t + 0.08, sd: 60 / def.bpm / 4 };
  }
  function stopTrack() {
    if (!cur) return;
    const g = cur.g, t = ac.currentTime; cur = null;
    try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 1.2); } catch (e) { err(e); }
    try { setTimeout(() => { try { g.disconnect(); } catch (e) { /* 이미 끊김 */ } }, 4000); } catch (e) { /* 타이머 없음 */ }
  }
  function tick() {
    try {
      if (!ac || !cur || ac.state !== 'running') return;
      const tn = ac.currentTime;
      if (cur.next < tn - 0.25) cur.next = tn + 0.05; // 멈췄다 돌아오면 밀린 음은 건너뛴다
      let guard = 0;
      while (cur && cur.next < tn + 0.12 && guard++ < 16) { cur.def.step(cur.g, cur.s, cur.next, cur.sd); cur.s++; cur.next += cur.sd; }
    } catch (e) { err(e); }
  }

  /* ───────── 첫 입력에서 켜기 · 탭 전환 시 멈춤 ───────── */
  let lastGesture = -1e9;
  function unlock() {
    lastGesture = now();
    try {
      if (!sfxOn() && !bgmOn()) return;
      if (!ac) { build(); try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* 미지원 */ } }
      if (ac.state !== 'running' && !document.hidden) { const p = ac.resume(); if (p && p.catch) p.catch(noop); }
      if (!unlocked) {
        unlocked = true;
        try { const b = ac.createBufferSource(); b.buffer = ac.createBuffer(1, 1, ac.sampleRate || 44100); b.connect(ac.destination); b.start(0); } catch (e) { /* iOS 깨우기 */ }
        if (!timer) timer = setInterval(tick, 25);
        setTrack(want);
      }
    } catch (e) { err(e); }
  }
  function applyOpts() {
    try {
      if (!ac) return; // 아직 첫 입력 전: 다음 입력에서 켠다
      sfxBus.gain.setTargetAtTime(sfxOn() ? 0.6 : 0, ac.currentTime, 0.02);
      if (bgmOn()) setTrack(want); else stopTrack();
      if (!sfxOn() && !bgmOn()) { if (ac.state === 'running') { const p = ac.suspend(); if (p && p.catch) p.catch(noop); } }
      else if (ac.state !== 'running' && !document.hidden) { const p = ac.resume(); if (p && p.catch) p.catch(noop); }
    } catch (e) { err(e); }
  }
  ['pointerdown', 'touchend', 'keydown', 'click'].forEach((ev) => document.addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => {
    try {
      if (!ac) return;
      if (document.hidden) { const p = ac.suspend(); if (p && p.catch) p.catch(noop); }
      else if (unlocked && (sfxOn() || bgmOn())) { const p = ac.resume(); if (p && p.catch) p.catch(noop); }
    } catch (e) { err(e); }
  });

  /* ───────── M 키: 모든 소리 끄기/켜기 ───────── */
  let prevMix = null;
  function toast(msg) {
    try {
      const el = document.createElement('div');
      el.textContent = msg; el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%);background:rgba(26,28,34,.88);color:#fff;font-size:13px;padding:7px 14px;border-radius:99px;z-index:9999;pointer-events:none;transition:opacity .3s;';
      document.body.appendChild(el);
      setTimeout(() => { el.style.opacity = '0'; }, 1100);
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1500);
    } catch (e) { err(e); }
  }
  function toggleAll() {
    if (!hasOpts) return;
    const anyOn = sfxOn() || bgmOn();
    if (anyOn) { prevMix = [OPTS.sfx, OPTS.bgm]; OPTS.sfx = false; OPTS.bgm = false; }
    else { const p = prevMix || [true, true]; OPTS.sfx = p[0] !== false; OPTS.bgm = p[1] !== false; if (!OPTS.sfx && !OPTS.bgm) OPTS.sfx = OPTS.bgm = true; }
    saveOpts();
    if (!anyOn) unlock();
    applyOpts();
    toast(anyOn ? '소리 끔 (M)' : '소리 켬 (M)');
    try { if (typeof T === 'object' && T.html && T.html.indexOf('data-a="opt"') >= 0 && typeof scrOpts === 'function') paint(scrOpts(), true); } catch (e) { err(e); }
  }
  document.addEventListener('keydown', (e) => {
    try {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== 'm' && e.key !== 'M' && e.code !== 'KeyM') return;
      const tg = e.target, tag = tg && tg.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tg && tg.isContentEditable)) return;
      toggleAll();
    } catch (er) { err(er); }
  });

  /* ───────── 외부 API · 기본 연결 ───────── */
  // 같은 클릭 안에서 jcSfx가 불리면(디자이너 연출) 기본 효과음은 양보한다
  let depth = 0, actExt = false, actT = 0, pending = [], extAt = -1e9;
  W.jcSfx = function (kind, delay) {
    try { extAt = now(); if (depth > 0) actExt = true; return play(kind, delay); } catch (e) { err(e); return false; }
  };
  W.jcSound = { toggleAll, setTrack: (n) => { try { setTrack(n); } catch (e) { err(e); } }, get track() { return cur ? cur.name : null; }, get ctx() { return ac; }, tick, errors: errs };
  const def = (kind, delay) => { if (depth > 0) pending.push([kind, delay || 0]); else play(kind, delay); };

  const CHOOSE = { camp: 1, choose: 1, brkChoose: 1, campEv: 1, finale: 1, debate: 1, speech: 1, martial: 1, martialGo: 1, amendGo: 1, caseGo: 1, reRun: 1 };
  const PICKISH = { card: 1, billPick: 1, projectPick: 1, cabPick: 1, mgPick: 1, strat: 1, aide: 1, focus: 1, lean: 1, committee: 1, district: 1, dgroup: 1, party: 1, join: 1 };
  const STAMPISH = { go: 1, elStart: 1, elRun: 1, setupDone: 1, foundGo: 1, tasksDone: 1 };
  let shakeInAct = false;

  try {
    const _act = act;
    act = function (a, v) {
      const user = now() - lastGesture < 1200;
      const d0 = typeof T === 'object' ? T.d : null;
      if (depth === 0) { actExt = false; pending = []; shakeInAct = false; actT = now(); }
      depth++;
      try { return _act.apply(this, arguments); }
      finally {
        depth--;
        if (depth === 0) {
          try {
            const list = pending, ext = actExt, t0 = actT, shook = shakeInAct;
            pending = [];
            if (user && CHOOSE[a]) {
              list.unshift(['choose', 0]);
              const d = (typeof T === 'object' && T.d !== d0 && T.d) || {}; // 이번 선택으로 새로 생긴 변화만
              const sc = (d.fame || 0) + (d.favor || 0) + (d.standing || 0) + (d.approval || 0);
              if (sc >= 12) list.push(['bigUp', 0.22]); else if (sc >= 3) list.push(['statUp', 0.22]); else if (sc <= -3 && !shook) list.push(['statDown', 0.22]);
            } else if (user && STAMPISH[a]) list.unshift(['stamp', 0]);
            else if (user && PICKISH[a] && !list.length) list.push(['pick', 0]);
            micro(() => {
              try {
                if (ext || extAt >= t0) return; // 디자이너가 이 순간에 소리를 냈다
                const seen = {};
                const uniq = list.filter(([k]) => (seen[k] ? false : (seen[k] = 1)));
                if (uniq.length) uniq.forEach(([k, dl]) => play(k, dl));
                else if (user && lastPlayAt < t0) play('tap', 0); // 이미 결과음(당선 등)이 났으면 탭은 생략
              } catch (e) { err(e); }
            });
          } catch (e) { err(e); }
        }
      }
    };
  } catch (e) { err(e); }

  try {
    if (typeof H === 'object' && H.pick) {
      const _pick = H.pick;
      H.pick = function (v) {
        const had = !!(T.picks && T.picks.includes(v));
        const r = _pick.apply(this, arguments);
        try { const has = !!(T.picks && T.picks.includes(v)); if (had !== has) def(has ? 'pick' : 'unpick'); } catch (e) { err(e); }
        return r;
      };
    }
    if (typeof H === 'object' && H.opt) {
      const _opt = H.opt;
      H.opt = function (k) {
        if (k === 'sfx' || k === 'bgm') unlock();
        const r = _opt.apply(this, arguments);
        if (k === 'sfx' || k === 'bgm') { applyOpts(); if (k === 'sfx' && sfxOn()) def('pick'); }
        return r;
      };
    }
  } catch (e) { err(e); }

  try {
    const _fx = fx;
    fx = function (kind) {
      try {
        if (kind === 'win') play('win');
        else if (kind === 'lose') play('lose');
        else if (kind === 'confetti') play('bigUp');
        else if (kind === 'gloom') play('bigDown');
        else if (kind === 'shake') { shakeInAct = depth > 0; play('statDown'); }
        else if (kind === 'flash') micro(() => { try { play(typeof scrCampEvent === 'function' && T.cur === scrCampEvent ? 'alert' : 'news'); } catch (e) { err(e); } });
      } catch (e) { err(e); }
      return _fx.apply(this, arguments);
    };
  } catch (e) { err(e); }

  // 화면 → 음악 맥락
  const fnOf = (n) => { try { return typeof W[n] === 'function' ? W[n] : null; } catch (e) { return null; } };
  const setOf = (names) => names.map(fnOf).filter(Boolean);
  const ELECTION = setOf(['scrElectionMenu', 'scrDistricts', 'scrNom', 'scrPrimary', 'scrStrategy', 'scrAide', 'scrCampaign', 'scrCampEvent', 'scrCampResult', 'scrDebate', 'scrDebate2', 'scrFinale', 'scrCount', 'scrMini']);
  const CALMS = setOf(['scrTitle', 'scrHome', 'scrSetup', 'scrCards', 'scrParty', 'scrLean', 'scrFocus', 'scrAfterLoss', 'scrRetireAsk', 'scrTurnEnd']);
  const ENDS = setOf(['scrEnding']);
  const F = (n) => fnOf(n);
  const fBreaking = F('scrBreaking'), fNom = F('scrNom'), fHome = F('scrHome');
  let lastTurn = null;
  function context(html) {
    const c = typeof T === 'object' ? T.cur : null;
    if (ENDS.includes(c) || html.indexOf('class="pad end') >= 0) return 'ending';
    if (html.indexOf('class="title"') >= 0) return 'calm';
    if (ELECTION.includes(c) || html.indexOf('class="cast"') >= 0) return 'tense';
    if (CALMS.includes(c) || (typeof T === 'object' && T.curName === 'home')) return 'calm';
    if (typeof T === 'object' && T.el && !(typeof S === 'object' && S && S.over)) return 'tense';
    return 'calm';
  }
  try {
    const _paint = paint;
    paint = function (html) {
      const r = _paint.apply(this, arguments);
      try {
        if (typeof html === 'string') {
          setTrack(context(html));
          const c = typeof T === 'object' ? T.cur : null;
          if (c && c === fBreaking) def('news');
          else if (c && c === fNom) def('stamp');
          else if (html.indexOf('id="cexit"') >= 0) def('count');
          else if (((c && c === fHome) || T.curName === 'home') && typeof S === 'object' && S) { if (lastTurn !== null && S.turn !== lastTurn) def('turn'); lastTurn = S.turn; }
        }
      } catch (e) { err(e); }
      return r;
    };
  } catch (e) { err(e); }
})();
