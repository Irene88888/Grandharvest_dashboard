/* 由 GitHub Actions 執行：讀取 Excel（EXCEL_DIR 指定的資料夾，或 Drive 檔案）、只留需要的欄位、加密後放進要發布的網站。
   執行紀錄是公開的，所以這裡不印出任何資料內容、檔名或筆數。 */
import {createSign, pbkdf2Sync, randomBytes, createCipheriv} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {DOMParser} from './xml.mjs';

const stop = (text) => { console.error('::error::' + text); process.exit(1); };
process.on('uncaughtException', () => stop('執行失敗，網站維持上一次的內容')); process.on('unhandledRejection', () => stop('執行失敗，網站維持上一次的內容'));
const {EXCEL_DIR, GOOGLE_KEY, DRIVE_FILE_ID, DASH_PASSWORD} = process.env;
for (const [k, v] of Object.entries(EXCEL_DIR ? {DASH_PASSWORD} : {GOOGLE_KEY, DRIVE_FILE_ID, DASH_PASSWORD})) if (!v?.trim()) stop(`還沒設定 ${k}`);
const password = DASH_PASSWORD.normalize('NFKC').trim();
if (password.length < 12) stop('DASH_PASSWORD 至少要 12 個字。加密檔是公開的，太短的密碼會被猜出來');

/* 1. 取得檔案：資料夾裡有多個時，用最後上傳的那一個 */
const fromFolder = () => {
  const git = (...a) => execFileSync('git', ['-C', EXCEL_DIR, ...a], {encoding: 'utf8'}).trim();
  const list = readdirSync(EXCEL_DIR).filter((f) => /\.xlsx$/i.test(f) && !f.startsWith('~$')).map((f) => ({f, at: Number(git('log', '-1', '--format=%ct', '--', f)) || 0})).sort((a, b) => b.at - a.at);
  if (!list.length) stop('找不到 .xlsx 檔，請上傳到 repository 的最上層');
  return {file: readFileSync(`${EXCEL_DIR}/${list[0].f}`), name: 'data.xlsx', updated: new Date(list[0].at * 1000).toISOString()};
};
const fromDrive = async () => {
  /* 用服務帳戶登入，只要求讀取權限 */
  let key; try { key = JSON.parse(GOOGLE_KEY); } catch { stop('GOOGLE_KEY 不是完整的 JSON 金鑰內容'); }
  if (!key.client_email || !key.private_key) stop('GOOGLE_KEY 不是服務帳戶的金鑰');
  const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  const claim = `${b64({alg: 'RS256', typ: 'JWT'})}.${b64({iss: key.client_email, scope: 'https://www.googleapis.com/auth/drive.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 600})}`;
  let sign; try { sign = createSign('RSA-SHA256').update(claim).sign(key.private_key, 'base64url'); } catch { stop('GOOGLE_KEY 的私密金鑰內容不完整'); }
  const auth = await fetch('https://oauth2.googleapis.com/token', {method: 'POST', body: new URLSearchParams({grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${claim}.${sign}`})});
  if (!auth.ok) stop(`Google 不接受這把金鑰（${auth.status}），可能已被刪除或停用`);
  const token = (await auth.json()).access_token;

  const get = async (path) => {
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(DRIVE_FILE_ID.trim())}${path}`, {headers: {Authorization: `Bearer ${token}`}});
    if (r.ok) return r;
    if (r.status === 404) stop('找不到檔案：請確認 DRIVE_FILE_ID，並把檔案共用給服務帳戶的電子郵件');
    const why = (await r.json().catch(() => null))?.error?.errors?.[0]?.reason;
    stop(why === 'accessNotConfigured' ? 'Google Cloud 專案還沒啟用 Google Drive API' : `Google Drive 無法讀取檔案（${r.status}）`);
  };
  const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const info = await (await get('?fields=name,mimeType,modifiedTime&supportsAllDrives=true')).json(), sheet = info.mimeType === 'application/vnd.google-apps.spreadsheet';
  const file = await (await get(sheet ? '/export?mimeType=' + encodeURIComponent(XLSX) : '?alt=media&supportsAllDrives=true')).blob();
  return {file, name: sheet ? 'drive.xlsx' : info.name, updated: info.modifiedTime};
};
const src = EXCEL_DIR ? fromFolder() : await fromDrive();

/* 2. 用和網頁相同的程式解析，只留指定幣別與用得到的欄位 */
globalThis.window = globalThis; globalThis.DOMParser = DOMParser;
for (const f of ['config.js', 'reader.js']) (0, eval)(readFileSync(f, 'utf8'));
const C = window.DASH_CONFIG, cols = Object.values(C.columns);
let rows; try { rows = await window.readTable(new File([src.file], src.name)); } catch (e) { stop(/^(檔案缺少欄位|請選擇|這不是有效|找不到同時)/.test(e.message) ? e.message : '檔案內容無法解析'); }
rows = rows.filter((r) => r[C.columns.currency] === C.currency);
if (!rows.length) stop(`檔案裡沒有交易幣別為 ${C.currency} 的資料`);
const cell = (v) => /[",\r\n]/.test(v = String(v ?? '')) ? `"${v.replaceAll('"', '""')}"` : v;
const csv = [cols, ...rows.map((r) => cols.map((c) => r[c]))].map((r) => r.map(cell).join(',')).join('\n');

/* 3. 加密：salt(16) + iv(12) + AES-256-GCM 密文與驗證碼 */
const salt = randomBytes(16), iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', pbkdf2Sync(password, salt, 1e6, 32, 'sha256'), iv);
const plain = gzipSync(JSON.stringify({updated: src.updated, csv}));
const locked = Buffer.concat([salt, iv, cipher.update(plain), cipher.final(), cipher.getAuthTag()]);

/* 4. 只複製網站需要的檔案 */
rmSync('_site', {recursive: true, force: true}); mkdirSync('_site');
for (const f of ['app.js', 'config.js', 'font.css', 'load.js', 'reader.js', 'runtime.js', 'sample.js', 'style.css', 'vendor']) cpSync(f, `_site/${f}`, {recursive: true});
const page = readFileSync('index.html', 'utf8'), mark = '<meta name="dash-data" content="">';
if (!page.includes(mark)) stop('index.html 缺少 dash-data 標記');
writeFileSync('_site/index.html', page.replace(mark, '<meta name="dash-data" content="data.enc">')); writeFileSync('_site/data.enc', locked);
console.log('完成：資料已加密，準備發布');
