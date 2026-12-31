# 交易動態儀表板

把銷貨明細 Excel 變成互動式儀表板的純前端網頁。不需要伺服器、資料庫或安裝套件。

**本專案不含任何真實交易資料。** 開啟時顯示的是程式產生的虛構範例；你載入的 Excel 只在自己的瀏覽器裡讀取，不會上傳；頁面設定只允許讀取本網站的檔案。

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

## 後台自動讀取 Google Drive，用密碼開啟

`.github/workflows/publish.yml` 會在台灣時間 08:07 到 21:37 每 30 分鐘讀取一次 Drive 檔案，只留指定幣別與用得到的欄位，**加密後**發布到 GitHub Pages。看的人輸入共用密碼就能開啟，不需要 Google 帳號。GitHub 忙碌時排程可能延後或略過。

第一次設定：

1. 在 [Google Cloud](https://console.cloud.google.com/) 建立專案，啟用 **Google Drive API**，再建立服務帳戶與 JSON 金鑰。
2. 把 Drive 檔案的一般存取權設為「限制」，並共用給服務帳戶的電子郵件（檢視者）。
3. 在 repository 的 Settings → Secrets and variables → Actions 新增三個 **Secrets**：`GOOGLE_KEY`（JSON 金鑰的全部內容）、`DRIVE_FILE_ID`（檔案網址 `/d/` 後面那一段）、`DASH_PASSWORD`（共用密碼，至少 12 個字）。
4. Settings → Pages 的 Source 改成 **GitHub Actions**。
5. 同一個 Actions 設定頁的 **Variables** 新增 `DASH_ENABLED`，值為 `true`。
6. 到 Actions → 更新儀表板 → Run workflow 執行第一次。

注意事項：

- 金鑰與密碼只能放在 Secrets，**不可放進檔案或提交紀錄**。
- 加密檔是公開的，安全性全靠密碼。請用不容易猜的長密碼，不要用公司名稱、電話或年份。
- 換密碼：更新 `DASH_PASSWORD` 後執行一次 workflow。已經被下載的舊檔仍可用舊密碼開啟。
- 網址後面加上 `#key=密碼` 可以直接開啟，但拿到這個連結的人就等於拿到密碼。
- 更新資料要換掉同一個檔案的內容（Drive 的「管理版本」），另外上傳新檔會改變檔案代號。
- repository 超過 60 天沒有任何變動時，GitHub 會停用排程，到 Actions 頁面重新啟用即可。

## Excel 需要的欄位

`單據日期`、`單據編號`、`單據類型名稱`、`業務人員姓名`、`客戶名稱`、`產品名稱`、`發貨數量`、`交易單位名稱`、`交易幣別`、`表身本幣金額`、`成本`

欄位名稱不同時，修改 `config.js` 的 `columns`。其他欄位會略過。

## 調整設定

都在 `config.js`：標題、計算的幣別、欄位名稱、銷退單的判斷方式，以及品群歸類規則。

## 計算口徑

- 銷售額：本幣金額加總，銷退為負數。
- 毛利：銷售額減成本，包含零元出貨（樣品、內部領用）的成本。
- 前期：緊接在前、天數相同的期間。前年：去年同日期；週檢視則往前推 52 週。
- 平均單價：不含零元出貨。

## 只發布範例版

不需要自動讀取時，Settings → Pages 的 Source 選 **Deploy from a branch**、分支 `main`、資料夾 `/ (root)`，網站只會有程式與範例資料。**請勿把真實的 Excel 或 CSV 加進 repository。** 從 GitHub 網頁手動上傳檔案時不受 `.gitignore` 保護。

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `config.js` | 設定 |
| `index.html`、`style.css`、`font.css` | 版面與樣式，色票在 `style.css` 最上方 |
| `app.js` | 計算與圖表 |
| `reader.js` | 讀取 Excel 與 CSV |
| `sample.js` | 產生虛構範例資料 |
| `tools/`、`.github/workflows/` | 後台讀取、加密與發布 |
| `runtime.js`、`load.js` | 重繪與載入流程 |
| `vendor/` | [D3](https://d3js.org) 7.9.0（ISC 授權）、[DM Sans](https://github.com/googlefonts/dm-fonts) 字型（OFL 授權） |
