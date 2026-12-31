/* 在瀏覽器內讀取 .xlsx 與 .csv，不需要外部套件，也不會把檔案送出去 */
window.readTable = async (file) => {
  const buf = await file.arrayBuffer(), need = Object.values(window.DASH_CONFIG.columns);
  const pack = (grid) => {
    const at = grid.findIndex((r) => r && need.every((n) => r.some((v) => String(v ?? '').trim() === n)));
    if (at < 0) return null;
    const head = Array.from(grid[at], (v) => String(v ?? '').trim());
    return grid.slice(at + 1).filter((r) => r && r.some((v) => v != null && v !== '')).map((r) => Object.fromEntries(need.map((n) => [n, r[head.indexOf(n)] ?? null])));
  };
  const lacking = (grids) => {
    const seen = new Set(grids.flatMap((g) => g.slice(0, 20)).flatMap((r) => Array.from(r || [], (v) => String(v ?? '').trim())));
    const miss = need.filter((n) => !seen.has(n));
    return new Error(miss.length ? '檔案缺少欄位：' + miss.join('、') : '找不到同時包含所有必要欄位的標題列');
  };
  if (/\.(csv|tsv|txt)$/i.test(file.name)) {
    let text; try { text = new TextDecoder('utf-8', {fatal: true}).decode(buf); } catch { text = new TextDecoder('big5').decode(buf); }
    const grid = parseCsv(text.replace(/^\ufeff/, '')), rows = pack(grid); if (!rows) throw lacking([grid]); return rows;
  }
  if (!/\.xlsx$/i.test(file.name)) throw new Error('請選擇 .xlsx 或 .csv 檔');
  const zip = unzip(buf), xml = async (p) => { const t = await zip(p); return t == null ? null : new DOMParser().parseFromString(t, 'application/xml'); };
  const tags = (n, t) => n ? [...n.getElementsByTagNameNS('*', t)] : [];
  const wb = await xml('xl/workbook.xml'); if (!wb) throw new Error('這不是有效的 Excel 檔');
  const rels = new Map(tags(await xml('xl/_rels/workbook.xml.rels'), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const strs = tags(await xml('xl/sharedStrings.xml'), 'si').map((si) => tags(si, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join(''));
  const base = tags(wb, 'workbookPr')[0]?.getAttribute('date1904'), off = base === '1' || base === 'true' ? 24107 : 25569, dcol = window.DASH_CONFIG.columns.date, grids = [];
  for (const s of tags(wb, 'sheet')) {
    const id = [...s.attributes].find((a) => a.localName === 'id' && a.prefix)?.value, tgt = rels.get(id); if (!tgt) continue;
    const doc = await xml(tgt.startsWith('/') ? tgt.slice(1) : 'xl/' + tgt); if (!doc) continue;
    const grid = tags(doc, 'row').map((row) => {
      const out = []; let i = -1;
      for (const c of row.children) {
        if (c.localName !== 'c') continue;
        const ref = c.getAttribute('r'); i = ref ? [...ref.replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : i + 1;
        const t = c.getAttribute('t'), v = tags(c, 'v')[0]?.textContent;
        out[i] = t === 's' ? strs[+v] : t === 'inlineStr' ? tags(c, 't').map((x) => x.textContent).join('') : t === 'e' || v == null || v === '' ? null : t === 'str' || t === 'd' ? v : Number(v);
      }
      return out;
    });
    const rows = pack(grid);
    if (rows) return rows.map((r) => typeof r[dcol] === 'number' ? {...r, [dcol]: serial(r[dcol], off)} : r);
    grids.push(grid);
  }
  throw lacking(grids);
};
/* Excel 日期序號；20250101 這種八位數字也接受 */
const serial = (n, off) => n > 19000101 && n < 21001231 ? String(n).replace(/^(\d{4})(\d\d)(\d\d).*$/, '$1-$2-$3') : new Date(Math.floor(n - off) * 864e5).toISOString().slice(0, 10);
const parseCsv = (s) => {
  const first = s.split(/\r?\n/, 1)[0], sep = ['\t', ';', ','].reduce((a, b) => first.split(b).length > first.split(a).length ? b : a, ','), out = [[]]; let c = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"' && c === '') q = true;
    else if (ch === sep) { out[out.length - 1].push(c); c = ''; }
    else if (ch === '\n') { out[out.length - 1].push(c.replace(/\r$/, '')); c = ''; out.push([]); }
    else c += ch;
  }
  out[out.length - 1].push(c); return out;
};
const unzip = (buf) => {
  const v = new DataView(buf), dec = new TextDecoder(), files = new Map(); let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('這不是有效的 Excel 檔（舊版 .xls 請另存為 .xlsx）');
  for (let n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); n--;) {
    const nl = v.getUint16(p + 28, true); files.set(dec.decode(new Uint8Array(buf, p + 46, nl)), {m: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true)});
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async (name) => {
    const f = files.get(name); if (!f) return null;
    const raw = new Uint8Array(buf, f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), f.size);
    return f.m === 0 ? dec.decode(raw) : new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
};
