// 디자인 확인용 갤러리: gallery.html?s=scrHome&n=1 처럼 열면 봇이 그 화면까지 진행한다 (게임에는 포함되지 않음)
(function () {
  const q = new URLSearchParams(location.search);
  const target = q.get('s') || 'scrTitle', sel = q.get('q'), nth = +(q.get('n') || 1), seed = +(q.get('seed') || 7);
  let r = seed; Math.random = () => { r = (r * 16807) % 2147483647; return (r - 1) / 2147483646; };
  try { localStorage.clear(); } catch (e) {}
  OPTS.mini = false; OPTS.sfx = false; OPTS.bgm = false; const fx0 = OPTS.fx; OPTS.fx = false;
  const SKIP = new Set(['dex','help','opts','info','closeInfo','share','opt','back','closeDex','tl','graph','retireAsk','menu','new','autoOn','wipe','home0','autoStop','quit']);
  paint(scrTitle());
  if (!sel && target === 'scrTitle') { OPTS.fx = fx0; return; }
  act('new');
  const nm = document.getElementById('nm') || document.querySelector('#app input'); if (nm) nm.value = '김정치';
  let hits = 0, steps = 0;
  const hit = () => sel ? !!document.querySelector(sel) : (T.cur && T.cur.name === target);
  function step() {
    if (hit() && ++hits >= nth) { OPTS.fx = fx0; show(T.cur, T.curName); document.title = 'READY ' + target; return; }
    if (steps++ > 4000) { document.title = 'GAVE UP'; return; }
    const bs = [...document.querySelectorAll('#app [data-a]')].filter((b) => !b.disabled && !SKIP.has(b.dataset.a) && !/\b(off|locked|dis)\b/.test(b.className));
    if (!bs.length) { document.title = 'STUCK'; document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;bottom:0;left:0;background:#ff0;z-index:99">STUCK</pre>'); return; }
    const b = bs[Math.floor(Math.random() * bs.length)];
    try { act(b.dataset.a, b.dataset.v); } catch (e) { document.title = 'ERR ' + e.message; return; }
    setTimeout(step, 0);
  }
  setTimeout(step, 50);
})();
