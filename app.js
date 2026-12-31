const PAL = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
/* ---------- 共用工具 ---------- */
const DAY = 864e5;
const ms = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const iso = (n) => new Date(n).toISOString().slice(0, 10);
const addD = (s, n) => iso(ms(s) + n * DAY);
const addY = (s, n) => { const y = String(+s.slice(0, 4) + n); return s.slice(5) === '02-29' ? y + '-02-28' : y + s.slice(4); };
const slash = (s) => (s || '').replaceAll('-', '/');
const N0 = new Intl.NumberFormat('en-US', {maximumFractionDigits: 0});
const N1 = new Intl.NumberFormat('en-US', {maximumFractionDigits: 1});
const N2 = new Intl.NumberFormat('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const bad = (v) => v == null || !Number.isFinite(v);
const F = {
  int: (v) => bad(v) ? '—' : N0.format(v), one: (v) => bad(v) ? '—' : N1.format(v), two: (v) => bad(v) ? '—' : N2.format(v),
  pct: (v) => bad(v) ? '—' : (v * 100).toFixed(1) + '%',
  pp: (v) => bad(v) ? '—' : (v > 0 ? '+' : '') + (v * 100).toFixed(1) + ' 百分點',
  dif: (v) => bad(v) ? '—' : (v > 0 ? '+' : '') + N0.format(v),
  dpct: (v) => bad(v) ? '—' : (v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%',
  big: (v) => bad(v) ? '—' : Math.abs(v) >= 1e8 ? N2.format(v / 1e8) + ' 億' : Math.abs(v) >= 1e4 ? N1.format(v / 1e4) + ' 萬' : N0.format(v),
};
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.filter((x) => x != null));
  return e;
};
const all = (q) => [...document.querySelectorAll(q)];
const listen = (q, ev, fn) => all(q).forEach((e) => e.addEventListener(ev, fn));
const arr = (v) => Array.isArray(v) ? v : [];
/* 狀態不是 ok 時在原處說明，並回傳 null */
const need = (el, id) => {
  const d = dash.data(id);
  if (d.status === 'ok') return d.data;
  const t = d.status === 'error' ? '這部分資料載入失敗，請重新整理頁面。' : d.status === 'loading' ? '載入中…' : '—';
  if (el.tagName === 'TBODY') el.replaceChildren(h('tr', {}, h('td', {colspan: 12, class: 'msg'}, t)));
  else if (el.tagName === 'THEAD') el.replaceChildren();
  else if (el.classList.contains('ch')) el.replaceChildren(h('div', {class: 'msg'}, t));
  else el.textContent = '—';
  return null;
};

/* ---------- 品群歸類：由上而下，第一個符合的規則為準 ---------- */
const CFG = window.DASH_CONFIG, COL = CFG.columns;
const catOf = (name) => (CFG.categories.find(([, re]) => re.test(name)) || [CFG.otherCategory])[0];
const num = (v) => +String(v ?? 0).replaceAll(',', '') || 0;
const day = (v) => { const m = String(v ?? '').match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };

dash.calc('tx', {inputs: ['trade'],
  fn: (trade) => trade.filter((r) => r[COL.currency] === CFG.currency && day(r[COL.date])).map((r) => ({
    d: day(r[COL.date]), doc: r[COL.doc], ret: CFG.returnPattern.test(r[COL.docType] || ''), rep: r[COL.rep] || '未填', cust: r[COL.customer] || '未填',
    prod: r[COL.product] || '未填', cat: catOf(r[COL.product] || ''), amt: num(r[COL.amount]), cost: num(r[COL.cost])}))});

dash.calc('info', {inputs: ['tx'], title: '資料範圍', description: '台幣明細的起訖日與筆數。',
  fn: (tx) => { let from = '9999', to = ''; for (const r of tx) { if (r.d < from) from = r.d; if (r.d > to) to = r.d; } return [{from, to, n: tx.length}]; }});

dash.calc('opts', {inputs: ['tx'], title: '篩選選項', description: '各維度的項目，依銷售額由高到低。',
  fn: (tx) => ['cat', 'cust', 'rep', 'prod'].flatMap((dim) => {
    const m = new Map(dim === 'rep' ? fixedReps().map((n) => [n, 0]) : []); for (const r of tx) m.set(r[dim], (m.get(r[dim]) || 0) + r.amt);
    const l = [...m].sort((a, b) => dim === 'cat' ? a[0].localeCompare(b[0]) : b[1] - a[1]);
    return l.map(([name, amt]) => ({dim, name, amt}));
  })});
const optList = (dim) => { const o = dash.data('opts'); return o.status === 'ok' ? o.data.filter((x) => x.dim === dim).map((x) => x.name) : []; };

/* 期間：未設定時從最新年度 1/1（full 為全部期間）到資料截止日 */
const today = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
const chosen = (info, p, k, full) => ({from: p[k + '_from'] || (full ? info.from : info.to.slice(0, 4) + '-01-01'), to: p[k + '_to'] || info.to});
/* 截止日晚於資料時只算到資料截止日，前一年同期才會是相同天數；整段都晚於資料時維持原樣，結果為空 */
const clip = ({from, to}, info) => ({from, to: to > info.to && from <= info.to ? info.to : to});
const range = (info, p, k, full) => clip(chosen(info, p, k, full), info);
/* 年度稱呼依今天推算：今年、去年、前年，更早則寫西元年 */
const yearName = (y) => ['今年', '去年', '前年'][+today().slice(0, 4) - y] || `${y} 年`;
/* 某頁查詢期間的比較對象（前一年）該怎麼稱呼 */
const vsName = (k) => { const d = dash.data('info'); return d.status === 'ok' ? yearName(+range(d.data[0], dash.params(), k).to.slice(0, 4) - 1) : '去年'; };
for (const k of ['ov', 'it', 'rp', 'tr']) dash.draw('yn-' + k, (el) => { el.textContent = vsName(k); });
/* 固定業務名單：隨加密資料提供，沒有交易也要列出 */
const fixedReps = () => window.DASH_FIXED_REPS || [];
const picker = (p, k) => { const c = arr(p[k + '_cat']), u = arr(p[k + '_cust']), r = arr(p[k + '_rep']);
  return (x) => (!c.length || c.includes(x.cat)) && (!u.length || u.includes(x.cust)) && (!r.length || r.includes(x.rep)); };

/* 一組明細的所有量值 */
const measure = (rows, days) => {
  const o = {amt: 0, cost: 0, ret: 0, free: 0};
  const docs = new Set(), custs = new Set(), prods = new Set();
  for (const r of rows) {
    o.amt += r.amt; o.cost += r.cost;
    if (r.ret) o.ret += r.amt; if (!r.amt) o.free += r.cost;
    docs.add(r.doc); custs.add(r.cust); prods.add(r.prod);
  }
  o.gp = o.amt - o.cost; o.docs = docs.size;
  for (const k in o) o[k] /= days;
  o.gm = o.amt ? o.gp / o.amt : null; o.custs = custs.size; o.prods = prods.size;
  return o;
};
const groupBy = (rows, k) => { const m = new Map(); for (const r of rows) { const g = m.get(r[k]); g ? g.push(r) : m.set(r[k], [r]); } return m; };

/* ---------- 01 總覽 ---------- */
const CHILD = {cat: 'prod', cust: 'prod', rep: 'cust'};
dash.calc('overview', {inputs: ['tx', 'info'], title: '基礎分析總覽', description: '查詢期間各項目的銷售額、毛利，並與前期、前一年同日期比較。',
  fn: (tx, info) => {
    const p = dash.params(), {from, to} = range(info[0], p, 'ov'), dim = p.ov_dim || 'cat', kid = CHILD[dim], ok = picker(p, 'ov');
    const len = (ms(to) - ms(from)) / DAY + 1, days = p.ov_basis === 'day' ? len : 1, min = info[0].from;
    const pf = addD(from, -len), pt = addD(from, -1), yf = addY(from, -1), yt = addY(to, -1);
    const rows = tx.filter(ok), cut = (a, b) => rows.filter((r) => r.d >= a && r.d <= b);
    const cur = cut(from, to), known = from <= info[0].to, prev = known && pf >= min ? cut(pf, pt) : null, year = known && yf >= min ? cut(yf, yt) : null;
    const total = cur.reduce((s, r) => s + r.amt, 0) / days;
    const line = (key, name, level, parent, c, a, b) => {
      const m = measure(c || [], days), pv = prev && measure(a || [], days), y = year && measure(b || [], days);
      return {key, name, level, parent, ...m, share: total > 0 ? m.amt / total : null, amt_pd: pv ? m.amt - pv.amt : null, amt_yd: y ? m.amt - y.amt : null,
        amt_yp: y && y.amt > 0 ? m.amt / y.amt - 1 : null, gp_yd: y ? m.gp - y.gp : null, gp_yp: y && y.gp > 0 ? m.gp / y.gp - 1 : null,
        gm_yd: y && !bad(m.gm) && !bad(y.gm) ? m.gm - y.gm : null};
    };
    const names = (...ms) => [...new Set(ms.flatMap((m) => [...m.keys()]))];
    const out = [line('合計', '合計', 0, '', cur, prev, year)];
    const gc = groupBy(cur, dim), gp = groupBy(prev || [], dim), gy = groupBy(year || [], dim);
    const fixed = dim === 'rep' ? fixedReps().filter((n) => !arr(p.ov_rep).length || p.ov_rep.includes(n)) : [];
    for (const n of new Set([...names(gc, gp, gy), ...fixed])) {
      out.push(line(n, n, 1, '', gc.get(n), gp.get(n), gy.get(n)));
      const a = groupBy(gc.get(n) || [], kid), b = groupBy(gp.get(n) || [], kid), c = groupBy(gy.get(n) || [], kid);
      for (const k of names(a, b, c)) out.push(line(n + '›' + k, k, 2, n, a.get(k), b.get(k), c.get(k)));
    }
    return out;
  }});

const MEAS = [
  ['amt', '銷售額', '實績', 'int'], ['amt_pd', '銷售額', '前期差', 'dif'], ['amt_yd', '銷售額', '{y}差', 'dif'], ['amt_yp', '銷售額', '{y}成長率', 'dpct'],
  ['share', '銷售佔比', '實績', 'pct'], ['gp', '毛利', '實績', 'int'], ['gp_yd', '毛利', '{y}差', 'dif'], ['gm', '毛利率', '實績', 'pct'], ['gm_yd', '毛利率', '{y}差', 'pp'],
  ['cost', '成本', '實績', 'int'], ['docs', '單據數', '實績', 'one'], ['custs', '客戶數', '實績', 'int'], ['prods', '品項數', '實績', 'int'],
  ['ret', '銷退金額', '實績', 'int'], ['free', '零元出貨成本', '實績', 'int']];
const MDEF = ['amt', 'amt_pd', 'amt_yd', 'share', 'gp', 'gp_yd', 'gm', 'gm_yd'];
const DIMN = {cat: '品群', cust: '客戶', rep: '業務'};
const ui = {open: new Set(), sort: null, dir: -1, draft: {}, quick: {}};
const mlab = (t) => t.replace('{y}', vsName('ov'));
const cols = () => { const s = dash.params().ov_meas; const l = arr(s).length ? s : MDEF; return MEAS.filter((m) => l.includes(m[0])); };
const signed = (k, v) => /_(pd|yd|yp|d|r)$/.test(k) && !bad(v) && v ? (v > 0 ? 'up' : 'dn') : null;
const sortBy = (k) => { if (ui.sort === k) { if (ui.dir > 0 && k !== 'name') { ui.sort = null; ui.dir = -1; } else ui.dir = -ui.dir; } else { ui.sort = k; ui.dir = k === 'name' ? 1 : -1; } dash.draw('ov-head'); dash.draw('ov-body'); };
const arrow = (k) => ui.sort === k ? (ui.dir > 0 ? ' ▲' : ' ▼') : '';
const ariaSort = (k) => ui.sort === k ? (ui.dir > 0 ? 'ascending' : 'descending') : null;

dash.draw('ov-head', (el) => {
  const c = cols(), top = h('tr', {}, h('th', {rowspan: 2, 'data-field': 'name', 'aria-sort': ariaSort('name')}, h('button', {onclick: () => sortBy('name')}, (DIMN[dash.params().ov_dim] || '品群') + arrow('name')))), sub = h('tr');
  for (let i = 0; i < c.length;) { let n = 1; while (c[i + n]?.[1] === c[i][1]) n++; top.append(h('th', {colspan: n}, c[i][1])); i += n; }
  for (const m of c) sub.append(h('th', {'data-field': m[0], 'aria-sort': ariaSort(m[0])}, h('button', {onclick: () => sortBy(m[0])}, mlab(m[2]) + arrow(m[0]))));
  el.replaceChildren(top, sub);
});
const ovRows = (rows, open) => {
  const k = ui.sort, dim = dash.params().ov_dim || 'cat';
  const cmp = (a, b) => { const s = k || (dim === 'cat' && a.level === 1 ? 'name' : 'amt'), dir = k ? ui.dir : s === 'name' ? 1 : -1;
    if (s === 'name') return dir * a.name.localeCompare(b.name, 'zh-Hant'); if (bad(a[s])) return 1; if (bad(b[s])) return -1; return dir * (a[s] - b[s]); };
  const kids = groupBy(rows.filter((r) => r.level === 2), 'parent');
  return rows.filter((r) => r.level === 0).concat(rows.filter((r) => r.level === 1).sort(cmp).flatMap((r) => [r, ...(open(r.key) ? (kids.get(r.key) || []).sort(cmp) : [])]));
};
dash.draw('ov-body', (el) => {
  const rows = need(el, 'overview'); if (!rows) return;
  const c = cols();
  el.replaceChildren(...ovRows(rows, (k) => ui.open.has(k)).map((r) => h('tr', {'data-key': r.key, class: ['tot', '', 'sub'][r.level]},
    h('td', {}, r.level === 1 ? h('button', {class: 'tg', 'aria-expanded': String(ui.open.has(r.key)), onclick: () => { ui.open.has(r.key) ? ui.open.delete(r.key) : ui.open.add(r.key); dash.draw('ov-body'); }}, r.name) : r.name),
    ...c.map(([k, , , f]) => h('td', {class: signed(k, r[k])}, F[f](r[k]))))));
});
const one = (name, src, fn) => dash.draw(name, (el) => { const d = need(el, src); if (d) fn(el, d); });
const delta = (el, v, f = F.dpct) => { el.textContent = '(' + f(v) + ')'; el.className = 'd ' + (bad(v) || !v ? '' : v > 0 ? 'up' : 'dn'); };
one('span-from', 'info', (el, d) => { el.textContent = slash(d[0].from); });
one('span-to', 'info', (el, d) => { el.textContent = slash(d[0].to); });
one('span-n', 'info', (el, d) => { el.textContent = F.int(d[0].n); });
one('k-amt', 'overview', (el, d) => { el.textContent = F.big(d[0].amt); });
one('k-amt-d', 'overview', (el, d) => delta(el, d[0].amt_yp));
one('k-gp', 'overview', (el, d) => { el.textContent = F.big(d[0].gp); });
one('k-gp-d', 'overview', (el, d) => delta(el, d[0].gp_yp));
one('k-gm', 'overview', (el, d) => { el.textContent = F.pct(d[0].gm); });
one('k-gm-d', 'overview', (el, d) => delta(el, d[0].gm_yd, F.pp));
one('ov-range', 'info', (el, d) => { const r = range(d[0], dash.params(), 'ov'); el.textContent = slash(r.from) + ' 至 ' + slash(r.to); });

/* ---------- 控制項 ---------- */
/* 日期：起始、截止，加上以今天（台灣時間）為基準的快速按鈕 */
const dates = (name, get, set, quickDone) => dash.draw(name, (el) => {
  const i = need(el, 'info'); if (!i) return;
  if (el.contains(document.activeElement) && document.activeElement.type === 'date') return;
  const {from: min, to: end} = i[0], now = today(), max = now > end ? now : end, cur = get(i[0]), fit = (d) => d < min ? min : d > max ? max : d;
  const put = (from, to) => { from = fit(from); to = fit(to); if (from > to) [from, to] = [to, from]; set(from, to); el.replaceChildren(); dash.draw(name); };
  const inp = (lab, v, fn) => {
    const e = h('input', {type: 'date', 'aria-label': lab, min, max, value: v, onchange: () => { if (e.value && e.validity.valid) { const x = e.value; e.blur(); fn(x); } }, onblur: () => { if (!e.value || !e.validity.valid) e.value = v; }});
    return h('label', {class: 'fld'}, lab, e);
  };
  const quick = [['當日', now, now], ['前日', addD(now, -1), addD(now, -1)], ['當周', bucket(now, 'w'), now], ['當月', now.slice(0, 7) + '-01', now], ['當年', now.slice(0, 4) + '-01-01', now]].map(([t, a, b]) => [t, fit(a), fit(b)]);
  const c = clip(cur, i[0]), same = quick.filter(([, a, b]) => { const q = clip({from: a, to: b}, i[0]); return q.from === c.from && q.to === c.to; }).map((q) => q[0]), hit = same.includes(ui.quick[name]) ? ui.quick[name] : same[0];
  const tell = cur.to <= end ? null : cur.from > end ? `這段期間還沒有資料，目前資料只到 ${slash(end)}。` : `資料只到 ${slash(end)}，統計與同期比較都算到這一天。`;
  el.replaceChildren(inp('起始', cur.from, (v) => put(v, cur.to)), inp('截止', cur.to, (v) => put(cur.from, v)),
    h('span', {class: 'presets'}, ...quick.map(([t, a, b]) => h('button', {type: 'button', 'aria-pressed': String(t === hit), title: a === b ? slash(a) : `${slash(a)} 至 ${slash(b)}`, onclick: () => { ui.quick[name] = t; put(a, b); quickDone?.(); }}, t))), ...(tell ? [h('span', {class: 'tell', role: 'status'}, tell)] : []));
});
const live = (k, full) => [(info) => chosen(info, dash.params(), k, full), (from, to) => dash.setParams({[k + '_from']: from, [k + '_to']: to})];

/* 下拉清單：可搜尋，單選或複選 */
const pops = new Set();
const chooser = (name, {label, options, get, set, single, max, pri}) => dash.draw(name, {
  mount(el) {
    const btn = h('button', {type: 'button', class: 'btn' + (pri ? ' pri' : ''), 'aria-expanded': 'false'}), find = h('input', {type: 'search', placeholder: '搜尋', 'aria-label': '搜尋'});
    const list = h('div', {class: 'opts'}), pop = h('div', {class: 'pop', hidden: true}, find, list), box = h('span', {class: 'pk'}, btn, pop);
    const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    const fill = () => {
      const q = find.value.trim().toLowerCase(), sel = get(), items = options().map((o) => Array.isArray(o) ? o : [o, o]).filter((o) => o[1].toLowerCase().includes(q));
      list.replaceChildren(...items.map(([v, t]) => single
        ? h('button', {type: 'button', 'aria-pressed': String(sel[0] === v), onclick: () => { close(); set(v); btn.focus(); }}, t)
        : h('label', {}, h('input', {type: 'checkbox', checked: sel.includes(v), disabled: max && sel.length >= max && !sel.includes(v), onchange: () => { const s = get(); set(s.includes(v) ? s.filter((x) => x !== v) : [...s, v]); fill(); say(); }}), t)));
      if (!items.length) list.replaceChildren(h('div', {class: 'msg'}, '沒有符合的項目'));
    };
    const say = () => { btn.textContent = label(get()); };
    find.addEventListener('input', fill);
    if (!single) pop.append(h('div', {class: 'pf'}, h('button', {type: 'button', class: 'btn', onclick: () => { set([]); fill(); say(); }}, '清除'), h('button', {type: 'button', class: 'btn pri', onclick: () => { close(); btn.focus(); }}, '完成')));
    btn.addEventListener('click', () => { const o = pop.hidden; pops.forEach((c) => c()); if (o) { pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); find.value = ''; fill();
      pop.style.left = '0px'; const r = pop.getBoundingClientRect(), w = document.documentElement.clientWidth; if (r.right > w - 8) pop.style.left = Math.min(0, w - 8 - r.right) + 'px'; find.focus(); } });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); btn.focus(); } });
    pops.add(close); el.replaceChildren(box);
    return {say, close, box};
  },
  update(el, m) { m.say(); },
  unmount(el, m) { pops.delete(m.close); },
});
document.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.pk')) pops.forEach((c) => c()); });
const names = (what) => (s) => s.length ? `${what}：${s.length === 1 ? s[0] : '已選 ' + s.length + ' 項'}` : `${what}：不篩選`;

/* 總覽：先改條件，按查詢才套用 */
const D = ui.draft, ovGet = (k, dflt) => k in D ? D[k] : dash.params()[k] ?? dflt;
const pend = () => all('#ov-pending').forEach((e) => { e.hidden = !Object.keys(D).length; });
const ovSet = (o) => { Object.assign(D, o); pend(); };
dates('ov-dates', (i) => { const p = {...dash.params(), ...D}; return chosen(i, p, 'ov'); }, (a, b) => ovSet({ov_from: a, ov_to: b}), () => apply()); /* 快速按鈕直接套用，其他條件按查詢 */
chooser('ov-measures', {pri: true, label: (s) => `量值選擇（${s.length || MDEF.length}/${MEAS.length} 項）`, options: () => MEAS.map((m) => [m[0], m[1] + (m[2] === '實績' ? '' : ' ' + mlab(m[2]))]), get: () => { const v = arr(ovGet('ov_meas')); return v.length ? v : MDEF; }, set: (v) => ovSet({ov_meas: v})});
for (const [n, dim, t] of [['ov-cats', 'cat', '品群'], ['ov-custs', 'cust', '客戶'], ['ov-reps', 'rep', '業務']])
  chooser(n, {pri: true, label: names(t), options: () => optList(dim), get: () => arr(ovGet('ov_' + dim)), set: (v) => ovSet({['ov_' + dim]: v})});
listen('input[name=ovdim]', 'change', (e) => ovSet({ov_dim: e.target.value}));
listen('input[name=ovbasis]', 'change', (e) => ovSet({ov_basis: e.target.value}));
const apply = () => { const o = {...D}; for (const k in D) delete D[k]; if ('ov_dim' in o) { ui.open.clear(); ui.sort = null; ui.dir = -1; } pend(); if (Object.keys(o).length) dash.setParams(o); };
listen('#ov-run', 'click', apply);
listen('#ov-reset', 'click', () => {
  Object.assign(D, {ov_from: null, ov_to: null, ov_dim: 'cat', ov_basis: 'sum', ov_cat: [], ov_cust: [], ov_rep: [], ov_meas: []}); apply();
  all('input[name=ovdim]').forEach((e) => { e.checked = e.value === 'cat'; }); all('input[name=ovbasis]').forEach((e) => { e.checked = e.value === 'sum'; });
  ['ov-dates', 'ov-measures', 'ov-cats', 'ov-custs', 'ov-reps', 'ov-head', 'ov-body'].forEach((n) => dash.draw(n));
});
listen('#ov-fold', 'click', (e) => all('#ov-filters').forEach((f) => { f.hidden = !f.hidden; e.currentTarget.setAttribute('aria-expanded', String(!f.hidden)); }));
listen('#ov-fs', 'change', (e) => all('#overview').forEach((v) => { v.classList.remove('fs-s', 'fs-m', 'fs-l'); v.classList.add('fs-' + e.target.value); }));
listen('#ov-dl', 'click', () => {
  const d = dash.data('overview'); if (d.status !== 'ok') return;
  /* 以 = + - @ 開頭的文字前加單引號，避免試算表當成公式 */
  const q = (v) => { let s = v == null || (typeof v === 'number' && !Number.isFinite(v)) ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s; };
  const c = cols(), i = dash.data('info').data[0], r = range(i, dash.params(), 'ov');
  const lines = [['層級', '上層項目', '名稱', ...c.map((m) => m[1] + (m[2] === '實績' ? '' : '_' + mlab(m[2])))], ...ovRows(d.data, () => true).map((x) => [x.level, x.parent, x.name, ...c.map((m) => x[m[0]])])];
  window.saveFile(`基礎分析總覽_${r.from}_${r.to}.csv`, '\ufeff' + lines.map((l) => l.map(q).join(',')).join('\r\n'));
});

/* ---------- 圖表 ---------- */
const tipAt = (box, tip, x, w) => { tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(w - tw, x + 14 + tw > w ? x - tw - 14 : x + 14)) + 'px'; };
/* series: [{name, color, vals, dash}]；type 為 bar 時只畫第一組 */
const chart = (el, {xs, xf, series, fmt, axis, type, label}) => {
  const W = Math.max(260, el.clientWidth), H = 280, vals = series.flatMap((s) => s.vals).filter((v) => !bad(v));
  if (!vals.length) { el.replaceChildren(h('div', {class: 'msg'}, '這個條件下沒有交易')); return; }
  let lo = Math.min(...vals), hi = Math.max(...vals); if (type === 'bar' || axis.zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  if (lo === hi) { hi += Math.abs(hi) * .1 || 1; lo -= axis.zero ? 0 : Math.abs(lo) * .1; }
  const y = d3.scaleLinear([lo, hi], [H - 28, 12]).nice(5), ticks = y.ticks(5);
  const lgd = series.length > 1 ? h('div', {class: 'lg'}, ...series.map((s) => { const i = h('i'); i.style.background = s.color; return h('span', {}, i, s.name); })) : null;
  const root = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', label);
  const tip = h('div', {class: 'tip', hidden: true}), wrap = h('div', {}, root.node(), tip); wrap.style.position = 'relative';
  el.replaceChildren(...(lgd ? [lgd] : []), wrap);
  const gl = root.append('g'), tx = gl.selectAll('text').data(ticks).join('text').text((d) => axis.fmt(d));
  const L = Math.ceil(d3.max(tx.nodes(), (n) => n.getComputedTextLength())) + 10, R = W - 14;
  tx.attr('x', L - 8).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end');
  gl.selectAll('line').data(ticks).join('line').attr('x1', L).attr('x2', R).attr('y1', y).attr('y2', y).style('stroke', (d) => d === 0 ? 'var(--cds-chart-axis,#999)' : 'var(--cds-chart-grid,#8883)');
  const step = (R - L) / xs.length, x = (i) => L + step * (i + .5);
  const every = Math.max(1, Math.ceil(68 / step));
  root.append('g').selectAll('text').data(xs.map((v, i) => [v, i]).filter(([, i]) => i % every === 0)).join('text').attr('x', ([, i]) => Math.max(L + 18, Math.min(R - 22, x(i)))).attr('y', H - 8).attr('text-anchor', 'middle').text(([v]) => xf(v));
  const hair = root.append('line').attr('y1', 12).attr('y2', H - 28).style('stroke', 'var(--cds-chart-reference,#888)').style('visibility', 'hidden');
  let bars;
  if (type === 'bar') bars = root.append('g').selectAll('rect').data(series[0].vals).join('rect').attr('x', (d, i) => x(i) - Math.min(24, step * .7) / 2).attr('width', Math.min(24, step * .7)).attr('rx', 3)
    .attr('y', (d) => y(Math.max(0, d || 0))).attr('height', (d) => Math.abs(y(d || 0) - y(0))).style('fill', series[0].color);
  else series.forEach((s) => {
    const ln = d3.line().defined((d) => !bad(d)).x((d, i) => x(i)).y((d) => y(d));
    root.append('path').attr('d', ln(s.vals)).attr('fill', 'none').style('stroke', s.color).attr('stroke-width', 2.2).attr('stroke-linejoin', 'round').attr('stroke-dasharray', s.dash || null);
    root.append('g').selectAll('circle').data(s.vals.map((v, i) => [v, i]).filter(([v, i]) => !bad(v) && (xs.length <= 26 || (bad(s.vals[i - 1]) && bad(s.vals[i + 1]))))).join('circle').attr('cx', ([, i]) => x(i)).attr('cy', ([v]) => y(v)).attr('r', 3.5).style('fill', s.color);
  });
  const show = (i) => {
    hair.attr('x1', x(i)).attr('x2', x(i)).style('visibility', type === 'bar' ? 'hidden' : 'visible'); bars?.style('opacity', (d, j) => j === i ? 1 : .55);
    tip.replaceChildren(h('div', {}, xf(xs[i], true)), ...series.map((s) => { const k = h('i'); k.style.cssText = `display:inline-block;width:12px;height:3px;margin-right:6px;vertical-align:middle;background:${s.color}`; return h('div', {}, k, h('b', {}, (s.fmt || fmt)(s.vals[i])), ' ' + s.name); }));
    tipAt(wrap, tip, x(i), W);
  };
  const hide = () => { tip.hidden = true; hair.style('visibility', 'hidden'); bars?.style('opacity', 1); };
  root.on('pointermove pointerdown', (e) => { const [px] = d3.pointer(e); show(Math.max(0, Math.min(xs.length - 1, Math.floor((px - L) / step)))); }).on('pointerleave', hide);
};
const AX = {amt: {zero: true, fmt: F.big}, gp: {zero: true, fmt: F.big}, gm: {fmt: (v) => +(v * 100).toFixed(1) + '%'}};
const VF = {amt: F.int, gp: F.int, gm: F.pct};
const NAME = {amt: '銷售額', gp: '毛利', gm: '毛利率'};
const pname = (g) => (v, long) => g === 'm' ? v.replace('-', '/') : g === 'w' ? (long ? slash(v) + ' 起一週' : slash(v).slice(2)) : slash(v).slice(long ? 0 : 2);
const bucket = (d, g) => g === 'm' ? d.slice(0, 7) : g === 'w' ? iso(ms(d) - ((new Date(ms(d)).getUTCDay() + 6) % 7) * DAY) : d;
const buckets = (from, to, g) => { const o = [bucket(from, g)]; for (let t = ms(from); t <= ms(to); t += DAY) { const b = bucket(iso(t), g); if (b !== o[o.length - 1]) o.push(b); } return o; };

/* ---------- 02 單品 ---------- */
const itemOf = (p, opts) => p.it_prod || opts.find((o) => o.dim === 'prod')?.name;
const sums = (rows) => { let amt = 0, cost = 0; for (const r of rows) { amt += r.amt; cost += r.cost; } return {amt, cost, gp: amt - cost, gm: amt ? (amt - cost) / amt : null}; };
dash.calc('itemSum', {inputs: ['tx', 'info', 'opts'], title: '單品彙總', description: '所選商品在查詢期間的彙總與前一年同日期比較。',
  fn: (tx, info, opts) => { const p = dash.params(), prod = itemOf(p, opts), {from, to} = range(info[0], p, 'it'), rows = tx.filter((r) => r.prod === prod);
    const cur = rows.filter((r) => r.d >= from && r.d <= to), a = addY(from, -1), b = addY(to, -1), y = a >= info[0].from && from <= info[0].to ? sums(rows.filter((r) => r.d >= a && r.d <= b)) : null, c = sums(cur);
    const g = (k) => y && y[k] > 0 ? c[k] / y[k] - 1 : null;
    return [{prod, ...c, custs: new Set(cur.map((r) => r.cust)).size, amt_r: g('amt'), gp_r: g('gp'), gm_d: y && !bad(y.gm) && !bad(c.gm) ? c.gm - y.gm : null}]; }});
dash.calc('itemMonth', {inputs: ['tx', 'info', 'opts'], title: '單品逐月', description: '所選商品逐月銷售額與毛利。',
  fn: (tx, info, opts) => { const p = dash.params(), prod = itemOf(p, opts), {from, to} = range(info[0], p, 'it'), rows = tx.filter((r) => r.prod === prod), m = groupBy(rows.filter((r) => r.d >= from && r.d <= to).map((r) => ({...r, m: r.d.slice(0, 7)})), 'm');
    return buckets(from, to, 'm').map((k) => ({month: k, ...sums(m.get(k) || [])})); }});
dash.calc('itemCust', {inputs: ['tx', 'info', 'opts'], title: '單品購買客戶', description: '所選商品在查詢期間各客戶的購買情形。',
  fn: (tx, info, opts) => { const p = dash.params(), prod = itemOf(p, opts), {from, to} = range(info[0], p, 'it'), rows = tx.filter((r) => r.prod === prod), cur = rows.filter((r) => r.d >= from && r.d <= to), total = cur.reduce((s, r) => s + r.amt, 0);
    return [...groupBy(cur, 'cust')].map(([cust, l]) => { const s = sums(l); return {cust, ...s, share: total > 0 ? s.amt / total : null, last: l.reduce((a, r) => r.d > a ? r.d : a, '')}; }).sort((a, b) => b.amt - a.amt); }});
chooser('it-pick', {single: true, pri: true, options: () => optList('prod'), get: () => { const s = dash.data('itemSum'); return [s.status === 'ok' ? s.data[0].prod : '載入中…']; }, label: (s) => s[0] + ' ▾', set: (v) => dash.setParams({it_prod: v})});
dates('it-dates', ...live('it'));
for (const [k, f] of [['amt', F.big], ['gp', F.big]]) { one('is-' + k, 'itemSum', (el, d) => { el.textContent = f(d[0][k]); }); one(`is-${k}-d`, 'itemSum', (el, d) => delta(el, d[0][k + '_r'])); }
one('is-gm', 'itemSum', (el, d) => { el.textContent = F.pct(d[0].gm); });
one('is-gm-d', 'itemSum', (el, d) => delta(el, d[0].gm_d, F.pp));
one('is-custs', 'itemSum', (el, d) => { el.textContent = F.int(d[0].custs); });
one('it-bar', 'itemMonth', (el, d) => chart(el, {type: 'bar', xs: d.map((r) => r.month), xf: pname('m'), series: [{name: '銷售額', color: PAL[0], vals: d.map((r) => r.amt)}], fmt: F.int, axis: AX.amt, label: '每月銷售額長條圖'}));
const table = (el, rows, key, cells) => el.replaceChildren(...(rows.length ? rows.map((r) => h('tr', {'data-key': r[key]}, ...cells(r).map((c) => h('td', {class: Array.isArray(c) ? c[1] : null}, Array.isArray(c) ? c[0] : c)))) : [h('tr', {}, h('td', {colspan: 12, class: 'msg'}, '這個條件下沒有交易'))]));
one('it-cust', 'itemCust', (el, d) => table(el, d, 'cust', (r) => [r.cust, F.int(r.amt), F.pct(r.share), F.int(r.gp), F.pct(r.gm), slash(r.last)]));

/* ---------- 03 業務業績 ---------- */
/* 期間內與前一年同日期的明細；前一年早於資料起始日時為 null */
const span2 = (rows, {from, to}, info) => { const a = addY(from, -1), b = addY(to, -1); return [rows.filter((r) => r.d >= from && r.d <= to), a >= info.from && from <= info.to ? rows.filter((r) => r.d >= a && r.d <= b) : null]; };
const versus = (cur, old) => { const m = measure(cur, 1), y = old && measure(old, 1);
  return {...m, amt_y: y ? y.amt : null, amt_d: y ? m.amt - y.amt : null, amt_r: y && y.amt > 0 ? m.amt / y.amt - 1 : null, gp_y: y ? y.gp : null, gp_r: y && y.gp > 0 ? m.gp / y.gp - 1 : null, gm_y: y ? y.gm : null,
    gm_d: y && !bad(m.gm) && !bad(y.gm) ? m.gm - y.gm : null, custs_d: y ? m.custs - y.custs : null}; };
const versusBy = (cur, old, k, always = []) => { const a = groupBy(cur, k), b = groupBy(old || [], k), all_ = cur.reduce((s, r) => s + r.amt, 0);
  return [...new Set([...a.keys(), ...b.keys(), ...always])].map((name) => { const v = versus(a.get(name) || [], old && (b.get(name) || [])); return {name, ...v, share: all_ > 0 ? v.amt / all_ : null}; }).sort((x, y) => y.amt - x.amt); };
/* 固定業務一律列出；其他業務在資料最新年度沒有交易就不列入，但仍計入合計 */
dash.calc('reps', {inputs: ['tx', 'info'], fn: (tx, info) => { const y = info[0].to.slice(0, 4), on = new Set([...fixedReps(), ...tx.filter((r) => r.d.startsWith(y)).map((r) => r.rep)]), [cur, old] = span2(tx, range(info[0], dash.params(), 'rp'), info[0]); return [{name: '合計', ...versus(cur, old), share: cur.reduce((s, r) => s + r.amt, 0) > 0 ? 1 : null}, ...versusBy(cur, old, 'rep', fixedReps()).filter((r) => on.has(r.name))]; }});
const repOf = (p, reps) => reps.some((r) => r.name === p.rp_rep) ? p.rp_rep : reps[1]?.name;
dash.calc('repOne', {inputs: ['tx', 'info', 'reps'], fn: (tx, info, reps) => { const p = dash.params(), rep = repOf(p, reps), rg = range(info[0], p, 'rp'), [cur, old] = span2(tx.filter((r) => r.rep === rep), rg, info[0]), m = groupBy(cur.map((r) => ({...r, m: r.d.slice(0, 7)})), 'm'), y = groupBy((old || []).map((r) => ({...r, m: addY(r.d, 1).slice(0, 7)})), 'm');
  return {rep, sum: versus(cur, old), cust: versusBy(cur, old, 'cust'), prod: versusBy(cur, old, 'prod'), month: buckets(rg.from, rg.to, 'm').map((k) => ({p: k, ...versus(m.get(k) || [], old && (y.get(k) || []))}))}; }});
const repSet = (v) => dash.setParams({rp_rep: v});
const toRep = () => { const t = document.getElementById('rp-one'); t.focus({preventScroll: true}); t.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); };
dates('rp-dates', ...live('rp'));
listen('#rp-m', 'change', (e) => dash.setParams({rp_m: e.target.value}));
one('rp-range', 'info', (el, d) => { const r = range(d[0], dash.params(), 'rp'); el.textContent = slash(r.from) + ' 至 ' + slash(r.to); });
one('rp-n', 'reps', (el, d) => { el.textContent = F.int(d.length - 1); });
const cellsOf = (r) => [F.int(r.amt), F.pct(r.share), F.int(r.amt_y), [F.dif(r.amt_d), signed('amt_d', r.amt_d)], [F.dpct(r.amt_r), signed('amt_r', r.amt_r)], F.int(r.gp), F.pct(r.gm), [F.pp(r.gm_d), signed('gm_d', r.gm_d)]];
one('rp-body', 'reps', (el, d) => { const now = dash.data('repOne').data?.rep;
  el.replaceChildren(...d.map((r, i) => h('tr', {class: !i ? 'tot' : r.name === now ? 'on' : null}, h('td', {}, i ? h('button', {class: 'ln', 'aria-pressed': String(r.name === now), onclick: () => { repSet(r.name); setTimeout(toRep); }}, `${i}. ${r.name}`) : r.name),
    ...[...cellsOf(r), F.int(r.custs), F.int(r.docs)].map((c) => h('td', {class: Array.isArray(c) ? c[1] : null}, Array.isArray(c) ? c[0] : c))))); });
chooser('rp-pick', {single: true, pri: true, options: () => { const d = dash.data('reps'); return d.status === 'ok' ? d.data.slice(1).map((r) => r.name) : []; }, get: () => [dash.data('repOne').data?.rep ?? '—'], label: (s) => s[0] + ' ▾', set: repSet});
for (const [k, f] of [['amt', F.big], ['gp', F.big]]) { one('ro-' + k, 'repOne', (el, d) => { el.textContent = f(d.sum[k]); }); one(`ro-${k}-d`, 'repOne', (el, d) => delta(el, d.sum[k + '_r'])); }
one('ro-gm', 'repOne', (el, d) => { el.textContent = F.pct(d.sum.gm); });
one('ro-gm-d', 'repOne', (el, d) => delta(el, d.sum.gm_d, F.pp));
one('ro-custs', 'repOne', (el, d) => { el.textContent = F.int(d.sum.custs); });
one('ro-custs-d', 'repOne', (el, d) => delta(el, d.sum.custs_d, F.dif));
one('ro-prods', 'repOne', (el, d) => { el.textContent = F.int(d.sum.prods); });
one('ro-avg', 'repOne', (el, d) => { el.textContent = d.sum.docs ? F.big(d.sum.amt / d.sum.docs) : '—'; });
one('ro-line', 'repOne', (el, d) => { const m = dash.params().rp_m || 'amt'; chart(el, {xs: d.month.map((r) => r.p), xf: pname('m'), fmt: VF[m], axis: AX[m], label: `${d.rep}每月${NAME[m]}與${vsName('rp')}同期折線圖`,
  series: [...(d.month.some((r) => !bad(r[m + '_y'])) ? [{name: vsName('rp') + '同期', color: 'var(--cds-chart-muted,#999)', dash: '5 4', vals: d.month.map((r) => r[m + '_y'])}] : []), {name: '本期' + NAME[m], color: PAL[0], vals: d.month.map((r) => r[m])}]}); });
for (const k of ['cust', 'prod']) one('ro-' + k, 'repOne', (el, d) => table(el, d[k], 'name', (r) => [r.name, ...cellsOf(r)]));

/* ---------- 04 時序總覽 ---------- */
dash.calc('trend', {inputs: ['tx', 'info'], title: '時序列總覽', description: '各日、週或月的銷售額與毛利，並列前一年同期。',
  fn: (tx, info) => { const p = dash.params(), g = p.tr_gran || 'm', {from, to} = range(info[0], p, 'tr'), ok = picker(p, 'tr'), min = info[0].from, z = () => ({amt: 0, cost: 0}), cur = new Map(), old = new Map();
    const back = (d) => g === 'w' ? addD(d, -364) : addY(d, -1), fwd = (d) => g === 'w' ? addD(d, 364) : addY(d, 1);
    const add = (m, k, r) => { const o = m.get(k) || z(); o.amt += r.amt; o.cost += r.cost; m.set(k, o); };
    for (const r of tx) { if (!ok(r)) continue; if (r.d >= from && r.d <= to) add(cur, bucket(r.d, g), r); const f = fwd(r.d); if (f >= from && f <= to) add(old, bucket(f, g), r); }
    return buckets(from, to, g).map((k) => { const c = cur.get(k) || z(), first = k.length === 7 ? k + '-01' : k, has = from <= info[0].to && back(first < from ? from : first) >= min, o = has ? old.get(k) || z() : null, gp = c.amt - c.cost, gpy = o ? o.amt - o.cost : null;
      return {p: k, amt: c.amt, gp, gm: c.amt ? gp / c.amt : null, amt_y: o ? o.amt : null, gp_y: gpy, gm_y: o && o.amt ? gpy / o.amt : null, amt_d: o ? c.amt - o.amt : null, amt_r: o && o.amt > 0 ? c.amt / o.amt - 1 : null}; }); }});
dates('tr-dates', ...live('tr'));
listen('#tr-gran', 'change', (e) => dash.setParams({tr_gran: e.target.value}));
listen('#tr-m', 'change', (e) => dash.setParams({tr_m: e.target.value}));
for (const [n, dim, t] of [['tr-cats', 'cat', '品群'], ['tr-custs', 'cust', '客戶'], ['tr-reps', 'rep', '業務']])
  chooser(n, {pri: true, label: names(t), options: () => optList(dim), get: () => arr(dash.params()['tr_' + dim]), set: (v) => dash.setParams({['tr_' + dim]: v})});
one('tr-line', 'trend', (el, d) => { const p = dash.params(), m = p.tr_m || 'amt'; chart(el, {xs: d.map((r) => r.p), xf: pname(p.tr_gran || 'm'), fmt: VF[m], axis: AX[m], label: `${NAME[m]}本期與${vsName('tr')}同期折線圖`,
  series: [{name: vsName('tr') + '同期', color: 'var(--cds-chart-muted,#999)', dash: '5 4', vals: d.map((r) => r[m + '_y'])}, {name: '本期' + NAME[m], color: PAL[0], vals: d.map((r) => r[m])}]}); });
one('tr-body', 'trend', (el, d) => { const f = pname(dash.params().tr_gran || 'm'); table(el, d, 'p', (r) => [f(r.p, true), F.int(r.amt), F.int(r.amt_y), [F.dif(r.amt_d), signed('amt_d', r.amt_d)], [F.dpct(r.amt_r), signed('amt_r', r.amt_r)], F.int(r.gp), F.pct(r.gm), F.pct(r.gm_y)]); });

/* ---------- 05 時序單品 ---------- */
const tiPick = (p, opts) => arr(p.ti_prods).length ? p.ti_prods.slice(0, 4) : opts.filter((o) => o.dim === 'prod').slice(0, 3).map((o) => o.name);
dash.calc('trendItem', {inputs: ['tx', 'info', 'opts'], title: '時序列單品', description: '所選商品各期的銷售額與毛利。',
  fn: (tx, info, opts) => { const p = dash.params(), g = p.ti_gran || 'm', {from, to} = range(info[0], p, 'ti', true), bs = buckets(from, to, g);
    return tiPick(p, opts).flatMap((prod) => { const rows = tx.filter((r) => r.prod === prod), m = groupBy(rows.filter((r) => r.d >= from && r.d <= to).map((r) => ({...r, b: bucket(r.d, g)})), 'b'); return bs.map((b) => ({p: b, prod, ...sums(m.get(b) || [])})); }); }});
const tiNow = () => { const o = dash.data('opts'); return o.status === 'ok' ? tiPick(dash.params(), o.data) : []; };
chooser('ti-pick', {pri: true, max: 4, label: (s) => s.length ? `已選 ${s.length} 項 ▾` : '選擇商品 ▾', options: () => optList('prod'), get: tiNow, set: (v) => dash.setParams({ti_prods: v})});
dates('ti-dates', ...live('ti', true));
listen('#ti-gran', 'change', (e) => dash.setParams({ti_gran: e.target.value}));
listen('#ti-m', 'change', (e) => dash.setParams({ti_m: e.target.value}));
one('ti-line', 'trendItem', (el, d) => { const p = dash.params(), m = p.ti_m || 'amt', g = [...groupBy(d, 'prod')]; chart(el, {xs: g[0] ? g[0][1].map((r) => r.p) : [], xf: pname(p.ti_gran || 'm'), fmt: VF[m], axis: AX[m], label: `商品${NAME[m]}折線圖`, series: g.map(([n, l], i) => ({name: n, color: PAL[i], vals: l.map((r) => r[m])}))}); });
one('ti-head', 'trendItem', (el, d) => el.replaceChildren(h('tr', {}, h('th', {}, '期間'), ...[...groupBy(d, 'prod').keys()].map((n) => h('th', {}, n)))));
one('ti-body', 'trendItem', (el, d) => { const p = dash.params(), m = p.ti_m || 'amt', f = pname(p.ti_gran || 'm'), g = [...groupBy(d, 'prod').values()]; el.replaceChildren(...(g[0] || []).map((r, i) => h('tr', {}, h('td', {}, f(r.p, true)), ...g.map((l) => h('td', {}, VF[m](l[i][m])))))); });

/* ---------- 06 熱度表 ---------- */
dash.calc('heat', {inputs: ['tx', 'info'], title: '月份熱度', description: '各項目逐月的銷售額、毛利或毛利率。金額以千元計。',
  fn: (tx, info) => { const p = dash.params(), dim = p.ht_dim || 'cat', m = p.ht_m || 'amt', ms_ = buckets(info[0].from, info[0].to, 'm');
    const val = (l) => { let a = 0, c = 0; for (const r of l) { a += r.amt; c += r.cost; } return m === 'gm' ? (a ? (a - c) / a : null) : (m === 'gp' ? a - c : a) / 1000; };
    const by = groupBy(tx, dim); if (dim === 'rep') for (const n of fixedReps()) if (!by.has(n)) by.set(n, []);
    let g = [...by].map(([name, l]) => [name, l, l.reduce((s, r) => s + r.amt, 0)]).sort((a, b) => dim === 'cat' ? a[0].localeCompare(b[0]) : b[2] - a[2]);
    if (dim === 'cust' || dim === 'prod') g = g.slice(0, 30);
    return g.map(([name, l]) => { const b = groupBy(l.map((r) => ({...r, m: r.d.slice(0, 7)})), 'm'); return {name, total: val(l), ...Object.fromEntries(ms_.map((k) => [k, b.has(k) ? val(b.get(k)) : null]))}; }); }});
const htMonths = (d) => d[0] ? Object.keys(d[0]).filter((k) => /^\d{4}-\d\d$/.test(k)).sort() : [];
listen('#ht-dim', 'change', (e) => dash.setParams({ht_dim: e.target.value}));
listen('#ht-m', 'change', (e) => dash.setParams({ht_m: e.target.value}));
one('ht-head', 'heat', (el, d) => el.replaceChildren(h('tr', {}, h('th', {'data-field': 'name'}, '項目'), h('th', {'data-field': 'total'}, '全期間'), ...htMonths(d).map((k) => h('th', {'data-field': k}, k.slice(2).replace('-', '/'))))));
/* 顏色依數值高低排名平均分成 7 級，避免少數大數字讓其他格都變淡 */
one('ht-body', 'heat', (el, d) => {
  const p = dash.params(), f = p.ht_m === 'gm' ? F.pct : F.int, ks = htMonths(d), vals = (r) => ks.map((k) => r[k]).filter((v) => v > 0).sort((a, b) => a - b), whole = p.ht_by === 'all' ? d.flatMap(vals).sort((a, b) => a - b) : null;
  el.replaceChildren(...d.map((r) => { const l = whole || vals(r);
    const cls = (v) => bad(v) || !v ? null : v < 0 ? 'hneg' : 'h' + (l.length < 2 ? 4 : 1 + Math.min(6, Math.floor(d3.bisectLeft(l, v) / (l.length - 1) * 7)));
    return h('tr', {'data-key': r.name}, h('td', {}, r.name), h('td', {}, f(r.total)), ...ks.map((k) => h('td', {class: cls(r[k])}, bad(r[k]) ? '' : f(r[k])))); }));
});
listen('#ht-by', 'change', (e) => dash.setParams({ht_by: e.target.value}));

/* ---------- 首頁數字看板 ---------- */
/* 當日、昨日、當周、當月銷售額，以今天（台灣時間）為準；期間起點晚於資料截止日時寫「尚無資料」，不寫 0 */
let nowDay = '';
one('now', 'info', (el, d) => { const tx = need(el, 'tx'); if (!tx) return; const now = nowDay = today(), end = d[0].to;
  el.replaceChildren(...[['當日', now], ['昨日', addD(now, -1), addD(now, -1)], ['當周', bucket(now, 'w')], ['當月', now.slice(0, 7) + '-01']].map(([t, from, to = now]) => {
    const none = from > end, span = from === to ? slash(to) : `${slash(from)} 至 ${slash(to)}`;
    return h('div', {class: 'led'}, h('span', {}, t + '銷售額'), ((v) => h('b', {class: none ? 'none' : null, 'data-v': v}, v))(none ? '尚無資料' : F.int(tx.reduce((s, r) => r.d >= from && r.d <= to ? s + r.amt : s, 0))),
      h('small', {}, span, ...(end < to ? [h('i', {}, `資料只到 ${slash(end)}`)] : []))); })); requestAnimationFrame(roll); });
/* 數字像計數器一樣滾動到定位，結束後換回一般文字；裝置設定減少動態效果時直接顯示 */
const roll = () => all('.led b:not(.none)').forEach((b, n) => {
  b.getAnimations({subtree: true}).forEach((a) => a.cancel()); const text = b.dataset.v; b.textContent = text;
  if (!b.offsetParent || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  /* 每格寬度取自最後的數字，停下來時才不會跳動 */
  const wide = [...text].map((_, i) => { const g = document.createRange(); g.setStart(b.firstChild, i); g.setEnd(b.firstChild, i + 1); return g.getBoundingClientRect().width; });
  let k = 0; const runs = [], box = h('span', {class: 'roll', 'aria-hidden': 'true'}, ...[...text].map((c, j) => { const put = (e) => { e.style.width = wide[j] + 'px'; return e; }; if (!/\d/.test(c)) return put(h('span', {class: 'dg'}, c));
    const col = h('span', {}, ...Array.from({length: 20}, (_, i) => h('i', {}, String(i % 10)))); runs.push([col, 10 + +c, k++]); return put(h('span', {class: 'dg'}, col)); }));
  b.replaceChildren(box);
  Promise.all(runs.map(([col, to, i]) => col.animate([{transform: 'translateY(0)'}, {transform: `translateY(${-to * 5}%)`}], {duration: 1100 + i * 110, delay: n * 120, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both'}).finished))
    .then(() => { if (box.isConnected) b.textContent = text; }, () => {});
});
/* 頁面開著過了午夜，回到畫面時換成新的一天 */
const newDay = () => { if (nowDay && nowDay !== today()) dash.draw('now'); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) newDay(); }); setInterval(newDay, 60000);

/* ---------- 換頁 ---------- */
/* 手機選單會左右滑動，換頁後把目前頁面的按鈕移到看得到的位置 */
const navShow = () => { if (matchMedia('(max-width:640px)').matches) all('.nav').forEach((n) => { const b = n.querySelector('[aria-current]'); if (b) n.scrollLeft = b.offsetLeft - n.offsetLeft - (n.clientWidth - b.offsetWidth) / 2; }); };
const go = (id, set) => { const v = all('.view'); if (!v.some((e) => e.id === id)) return; pops.forEach((c) => c()); v.forEach((e) => { e.hidden = e.id !== id; });
  all('.nav').forEach((n) => { n.hidden = id === 'home'; }); all('.hero').forEach((e) => e.classList.toggle('mini', id !== 'home')); all('.nav button').forEach((b) => { b.dataset.go === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }); navShow(); if (id === 'home') roll(); if (set) { dash.setLink(id); all('.hero').forEach((e) => e.scrollIntoView({block: 'start'})); } };
listen('[data-go]', 'click', (e) => go(e.currentTarget.dataset.go, true));
const fromHash = () => { const id = location.hash.slice(1), e = id && document.getElementById(id); go(e?.closest?.('.view')?.id || 'home'); };
fromHash(); window.addEventListener('hashchange', fromHash);
let was = null;
window.addEventListener('beforeprint', () => { was ??= all('.view').find((e) => !e.hidden)?.id; all('.view').forEach((e) => { e.hidden = e.id === 'home'; }); });
window.addEventListener('afterprint', () => { if (was) go(was); was = null; });

/* 換檔案時清掉畫面上的暫存選擇 */
window.resetView = () => { ui.open.clear(); ui.sort = null; ui.dir = -1; for (const k in ui.draft) delete ui.draft[k]; pend();
  all('input[name=ovdim]').forEach((e) => { e.checked = e.value === 'cat'; }); all('input[name=ovbasis]').forEach((e) => { e.checked = e.value === 'sum'; });
  for (const [k, v] of [['tr-gran', 'm'], ['tr-m', 'amt'], ['ti-gran', 'm'], ['ti-m', 'amt'], ['ht-dim', 'cat'], ['ht-m', 'amt'], ['ht-by', 'row'], ['rp-m', 'amt']]) all('#' + k).forEach((e) => { e.value = v; }); };
