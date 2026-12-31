/* 由 GitHub Actions 執行：讀取 EXCEL_DIR 資料夾裡的 Excel、只留需要的欄位、加密後放進要發布的網站。
   執行紀錄是公開的，所以這裡不印出任何資料內容、檔名或筆數。 */
import {createHash, pbkdf2Sync, randomBytes, createCipheriv} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {DOMParser} from './xml.mjs';

const stop = (text) => { console.error('::error::' + text); process.exit(1); };
process.on('uncaughtException', () => stop('執行失敗，網站維持上一次的內容')); process.on('unhandledRejection', () => stop('執行失敗，網站維持上一次的內容'));
const {EXCEL_DIR, DASH_PASSWORD} = process.env;
for (const [k, v] of Object.entries({EXCEL_DIR, DASH_PASSWORD})) if (!v?.trim()) stop(`還沒設定 ${k}`);
const password = DASH_PASSWORD.normalize('NFKC').trim();
const least = Number(process.env.DASH_MIN_LENGTH) || 12;
if (password.length < least) stop(`DASH_PASSWORD 至少要 ${least} 個字。加密檔是公開的，太短的密碼會被猜出來`);

/* 1. 取得檔案：資料夾裡有多個時，用最後上傳的那一個 */
const fromFolder = () => {
  const git = (...a) => execFileSync('git', ['-C', EXCEL_DIR, ...a], {encoding: 'utf8'}).trim();
  const list = readdirSync(EXCEL_DIR).filter((f) => /\.xlsx$/i.test(f) && !f.startsWith('~$')).map((f) => ({f, at: Number(git('log', '-1', '--format=%ct', '--', f)) || 0})).sort((a, b) => b.at - a.at);
  if (!list.length) stop('找不到 .xlsx 檔，請上傳到 repository 的最上層');
  return {file: readFileSync(`${EXCEL_DIR}/${list[0].f}`), name: 'data.xlsx', updated: new Date(list[0].at * 1000).toISOString()};
};
const src = fromFolder();

/* 2. 用和網頁相同的程式解析，只留指定幣別與用得到的欄位 */
globalThis.window = globalThis; globalThis.DOMParser = DOMParser;
for (const f of ['config.js', 'reader.js']) (0, eval)(readFileSync(f, 'utf8'));
const C = window.DASH_CONFIG, cols = Object.values(C.columns);
let rows; try { rows = await window.readTable(new File([src.file], src.name)); } catch (e) { stop(/^(檔案缺少欄位|請選擇|這不是有效|找不到同時)/.test(e.message) ? e.message : '檔案內容無法解析'); }
rows = rows.filter((r) => r[C.columns.currency] === C.currency);
if (!rows.length) stop(`檔案裡沒有交易幣別為 ${C.currency} 的資料`);
const cell = (v) => /[",\r\n]/.test(v = String(v ?? '')) ? `"${v.replaceAll('"', '""')}"` : v;
const csv = [cols, ...rows.map((r) => cols.map((c) => r[c]))].map((r) => r.map(cell).join(',')).join('\n');

/* 固定業務名單（選填）：私人 repository 的 reps.txt，一行一位 */
const reps = existsSync(`${EXCEL_DIR}/reps.txt`) ? [...new Set(readFileSync(`${EXCEL_DIR}/reps.txt`, 'utf8').replace(/^\ufeff/, '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean))] : [];

/* 3. 加密：salt(16) + iv(12) + AES-256-GCM 密文與驗證碼 */
const salt = randomBytes(16), iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', pbkdf2Sync(password, salt, 1e6, 32, 'sha256'), iv);
const plain = gzipSync(JSON.stringify({updated: src.updated, csv, reps}));
const locked = Buffer.concat([salt, iv, cipher.update(plain), cipher.final(), cipher.getAuthTag()]);

/* 4. 只複製網站需要的檔案 */
rmSync('_site', {recursive: true, force: true}); mkdirSync('_site');
for (const f of ['app.js', 'config.js', 'font.css', 'load.js', 'reader.js', 'runtime.js', 'sample.js', 'style.css', 'vendor']) cpSync(f, `_site/${f}`, {recursive: true});
const page = readFileSync('index.html', 'utf8'), mark = '<meta name="dash-data" content="">';
if (!page.includes(mark)) stop('index.html 缺少 dash-data 標記');
/* 畫面內容改由 page.js 放入，通訊軟體預覽連結時就不會抓到頁面上的文字 */
const from = page.indexOf('<div id="dash-root">'), to = page.indexOf('<script src=');
if (from < 0 || to < from) stop('index.html 的結構不符');
writeFileSync('_site/page.js', `document.currentScript.insertAdjacentHTML('beforebegin', ${JSON.stringify(page.slice(from, to))});\n`);
/* 瀏覽器會暫存舊檔案。index.html 先向網站查詢目前版本，再載入帶版本號的程式、樣式與資料，三者才不會新舊混用 */
const hash = (x) => createHash('sha256').update(x).digest('hex').slice(0, 12), css = [...page.matchAll(/<link rel="stylesheet" href="([^"]+)">\n/g)].map((m) => m[1]), js = ['page.js', ...[...page.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1])];
const version = {code: hash([...css, ...js].map((f) => readFileSync(`_site/${f}`, 'utf8')).join('\0')), data: hash(locked)};
writeFileSync('_site/version.json', JSON.stringify(version));
const boot = (css, js) => {
  const add = (tag, o) => new Promise((ok, no) => { const e = Object.assign(document.createElement(tag), o); e.onload = ok; e.onerror = no; (tag === 'link' ? document.head : document.body).append(e); });
  fetch('version.json?t=' + Date.now(), {cache: 'no-store'}).then((r) => r.json()).then(async (v) => {
    document.querySelector('meta[name=dash-data]').content = 'data.enc?v=' + v.data;
    await Promise.all(css.map((f) => add('link', {rel: 'stylesheet', href: f + '?v=' + v.code})));
    await Promise.all(js.map((f) => add('script', {src: f + '?v=' + v.code, async: false})));
  }).catch(() => { document.body.append('網頁載入失敗，請檢查網路後重新整理。'); });
};
const head = page.slice(0, from).replace(/<link rel="stylesheet"[^\n]*\n/g, '');
writeFileSync('_site/index.html', `${head}<script>(${boot})(${JSON.stringify(css)}, ${JSON.stringify(js)});</script>\n</body>\n</html>\n`);
writeFileSync('_site/data.enc', locked);
console.log('完成：資料已加密，準備發布');
