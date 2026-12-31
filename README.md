# 交易動態儀表板

把銷貨明細 Excel 變成互動式儀表板的純前端網頁。不需要伺服器、資料庫或安裝套件。

**本專案不含任何真實交易資料。** 開啟時顯示的是程式產生的虛構範例；你載入的 Excel 只在自己的瀏覽器裡讀取，不會上傳。頁面設定只允許連到 Google，用來登入與讀取 Drive。

## 功能

| 頁面 | 內容 |
| --- | --- |
| 基礎分析(總覽) | 依品群、客戶或業務彙總，比較前期與前年，可選 20 種量值、展開明細、下載 CSV |
| 基礎分析(單品) | 單一商品的銷售額、單價、成本與購買客戶 |
| 單客戶單品利益計算表 | 帶入近 12 個月實績，試算售價、成本與銷量變動的影響 |
| 時序列分析(總覽／單品) | 日、週、月走勢，與前年同期或其他商品對照 |
| 月份熱度表 | 品群、客戶、商品、業務的逐月消長 |

## 使用方式

1. 下載整個專案，用瀏覽器開啟 `index.html`。
2. 按「載入 Excel」選擇 `.xlsx` 或 `.csv` 檔，也可以把檔案拖進頁面。
3. 重新整理後資料會清空，需要再載入一次。

需要 2024 年 6 月之後更新過的 Chrome、Edge、Safari 或 Firefox。

## 自動讀取 Google Drive

在 `config.js` 的 `drive` 填好三項後，網頁會改成先用 Google 帳號登入，再讀取指定檔案的最新內容。程式以登入者自己的權限讀取，所以誰看得到資料由檔案的共用設定決定。權限範圍是 `drive.file`，網頁只能讀到使用者選取的那一個檔案。

1. 把 Drive 檔案的一般存取權設為「限制」，只分享給需要看的人，並允許檢視者下載。
2. 在 [Google Cloud](https://console.cloud.google.com/) 建立專案，啟用 **Google Drive API** 與 **Google Picker API**。
3. 設定 OAuth 同意畫面並新增範圍 `drive.file`。同公司 Workspace 帳號選「內部」；其他情況選「外部」，並把發布狀態改為「正式版」。
4. 建立 OAuth 用戶端 ID，類型選「網頁應用程式」，已授權的 JavaScript 來源填網站網域，例如 `https://帳號.github.io`。
5. 建立 API 金鑰，網站限制填 `https://帳號.github.io/*` 與 `https://docs.google.com/*`，API 限制選上面兩個 API。

用戶端 ID 和 API 金鑰本來就會出現在網頁裡，不是密碼，靠網域限制保護。**用戶端密鑰（client secret）用不到，請勿放進 repository。**

更新資料時要換掉同一個檔案的內容（在 Drive 用「管理版本」上傳新版），不要另外上傳新檔，否則檔案代號會改變。原生 Google 試算表也能讀，但匯出上限是 10 MB。

直接開啟本機的 `index.html` 無法使用 Google 登入，必須從網站開啟。

## Excel 需要的欄位

`單據日期`、`單據編號`、`單據類型名稱`、`業務人員姓名`、`客戶名稱`、`產品名稱`、`發貨數量`、`交易單位名稱`、`交易幣別`、`表身本幣金額`、`成本`

欄位名稱不同時，修改 `config.js` 的 `columns`。其他欄位會略過。

## 調整設定

都在 `config.js`：標題、Google Drive 檔案、計算的幣別、欄位名稱、銷退單的判斷方式，以及品群歸類規則。

## 計算口徑

- 銷售額：本幣金額加總，銷退為負數。
- 毛利：銷售額減成本，包含零元出貨（樣品、內部領用）的成本。
- 前期：緊接在前、天數相同的期間。前年：去年同日期；週檢視則往前推 52 週。
- 平均單價：不含零元出貨。

## 用 GitHub Pages 上線

到 repository 的 Settings → Pages，Source 選 **Deploy from a branch**，分支選 `main`、資料夾選 `/ (root)`。

網站通常是公開的，但只會有程式與範例資料。**請勿把真實的 Excel 或 CSV 加進 repository。** `.gitignore` 已排除 `.xlsx`、`.xls`、`.csv`、`.tsv` 與 `data/`，但從 GitHub 網頁手動上傳檔案時不受 `.gitignore` 保護。

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `config.js` | 設定 |
| `index.html`、`style.css`、`font.css` | 版面與樣式，色票在 `style.css` 最上方 |
| `app.js` | 計算與圖表 |
| `reader.js` | 讀取 Excel 與 CSV |
| `sample.js` | 產生虛構範例資料 |
| `drive.js` | Google 登入與讀取 Drive 檔案 |
| `runtime.js`、`load.js` | 重繪與載入流程 |
| `vendor/` | [D3](https://d3js.org) 7.9.0（ISC 授權）、[DM Sans](https://github.com/googlefonts/dm-fonts) 字型（OFL 授權） |
