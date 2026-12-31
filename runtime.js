/* 小型執行環境：資料、計算、篩選參數與重繪 */
/* 連結可以直接帶密碼（網址#key=密碼）；先取出並從網址列移除 */
if (location.hash.startsWith('#key=')) { try { window.linkKey = decodeURIComponent(location.hash.slice(5)); } catch { /* 格式不對就改用手動輸入 */ } history.replaceState(null, '', location.pathname + location.search); }
(() => {
  const calcs = {}, cache = {}, draws = {}, mounted = new Map(), widths = new WeakMap();
  let rows = null, params = {};
  const usesParams = (id) => /dash\.params\(/.test(calcs[id].fn) || calcs[id].inputs.some((i) => calcs[i] && usesParams(i));
  const data = (id) => {
    if (id === 'trade') return rows ? {status: 'ok', data: rows} : {status: 'loading', data: []};
    if (cache[id]) return cache[id];
    const c = calcs[id]; if (!c) return {status: 'missing', data: null};
    const inp = c.inputs.map(data), wait = inp.find((x) => x.status !== 'ok');
    if (wait) return {status: wait.status, data: null};
    try { return cache[id] = {status: 'ok', data: c.fn(...inp.map((x) => x.data))}; }
    catch (e) { console.error(id, e); return cache[id] = {status: 'error', data: null, message: String(e)}; }
  };
  const draw = (name) => document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
    if (el.closest('[hidden]')) return;
    const d = draws[name]; widths.set(el, el.clientWidth);
    try {
      if (typeof d === 'function') d(el);
      else { if (!mounted.has(el)) { el.replaceChildren(); mounted.set(el, d.mount(el)); } d.update?.(el, mounted.get(el)); }
    } catch (e) { console.error(name, e); }
  });
  let queued = false;
  const drawAll = () => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; Object.keys(draws).forEach(draw); }); };
  window.dash = {
    data, calc: (id, c) => { calcs[id] = c; }, params: () => params,
    setParams: (o) => { params = {...params, ...o}; for (const id in cache) if (usesParams(id)) delete cache[id]; drawAll(); },
    draw: (name, fn) => { if (fn) { draws[name] = fn; drawAll(); } else draw(name); },
    setLink: (id) => history.replaceState(null, '', '#' + id),
    colors: ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'],
    load: (r) => { rows = r; params = {}; for (const id in cache) delete cache[id]; drawAll(); },
  };
  window.saveFile = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: 'text/csv;charset=utf-8'})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  new MutationObserver((m) => { if (m.some((x) => x.target.classList.contains('view'))) drawAll(); }).observe(document.documentElement, {subtree: true, attributeFilter: ['hidden']});
  let timer; addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => document.querySelectorAll('.ch[data-draw]').forEach((el) => { if (el.clientWidth && el.clientWidth !== widths.get(el)) draw(el.dataset.draw); }), 120); });
})();
