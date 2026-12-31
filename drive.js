/* 從 Google Drive 讀取：用登入者自己的權限開啟 config.js 指定的檔案，沒有被分享檔案的人讀不到 */
window.makeDrive = (cfg) => {
  const API = 'https://www.googleapis.com/drive/v3/files/', SCOPE = 'https://www.googleapis.com/auth/drive.file', KEY = 'drive-token';
  const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', SHEET = 'application/vnd.google-apps.spreadsheet';
  const fail = (code, text) => Object.assign(new Error(text), {code});
  let token = null, client = null, wait = null, ready = null;
  /* 登入憑證只留在這個分頁，約一小時失效 */
  try { const t = JSON.parse(sessionStorage.getItem(KEY)); if (t && t.until > Date.now()) token = t; } catch { /* 沒有可用的登入紀錄 */ }
  const forget = () => { token = null; try { sessionStorage.removeItem(KEY); } catch { /* 無法使用儲存空間 */ } };
  const signedIn = () => !!token && token.until > Date.now();
  const script = (src) => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok;
    s.onerror = () => { s.remove(); no(fail('blocked', '無法連到 Google，請檢查網路或擋廣告外掛')); }; document.head.append(s);
  });
  const prepare = () => ready ||= script('https://accounts.google.com/gsi/client').then(() => {
    client = google.accounts.oauth2.initTokenClient({
      client_id: cfg.clientId, scope: SCOPE, prompt: '',
      callback: (r) => {
        if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return wait.no(fail('denied', '沒有取得讀取檔案的同意，請再登入一次並按「允許」'));
        token = {value: r.access_token, until: Date.now() + (Number(r.expires_in) - 60) * 1000};
        try { sessionStorage.setItem(KEY, JSON.stringify(token)); } catch { /* 無法儲存時，重新整理後要再登入 */ }
        wait.ok();
      },
      error_callback: (e) => wait.no(e.type === 'popup_failed_to_open' ? fail('popup', '瀏覽器擋住了登入視窗，請允許這個網站開啟彈出式視窗') : fail('closed', '登入視窗已關閉，請再試一次')),
    });
  }).catch((e) => { ready = null; throw e; });
  /* 要在按鈕的點擊事件裡直接呼叫，否則瀏覽器會擋掉登入視窗 */
  const signIn = () => new Promise((ok, no) => {
    if (!client) return no(fail('blocked', 'Google 登入還沒準備好，請稍後再按一次'));
    wait = {ok, no}; client.requestAccessToken();
  });
  const call = async (path) => {
    if (!signedIn()) { forget(); throw fail('login', '登入已過期，請重新登入'); }
    let r; try { r = await fetch(API + encodeURIComponent(cfg.fileId) + path, {headers: {Authorization: 'Bearer ' + token.value}, cache: 'no-store'}); }
    catch { throw fail('network', '連不到 Google Drive，請檢查網路後再試一次'); }
    if (r.ok) return r;
    const why = (await r.json().catch(() => null))?.error?.errors?.[0]?.reason || '';
    if (r.status === 401) { forget(); throw fail('login', '登入已過期，請重新登入'); }
    if (r.status === 404 || why === 'appNotAuthorizedToFile') throw fail('pick', '第一次使用需要選取檔案');
    if (why === 'cannotDownloadFile') throw fail('nodownload', '這個檔案不允許檢視者下載，請檔案擁有者在共用設定開啟下載');
    if (why === 'accessNotConfigured') throw fail('setup', 'Google Cloud 專案還沒啟用 Google Drive API');
    throw fail('drive', `Google Drive 無法讀取檔案（${r.status}${why ? ' ' + why : ''}）`);
  };
  const info = async () => (await call('?fields=name,mimeType,modifiedTime&supportsAllDrives=true')).json();
  const download = async (m) => {
    const sheet = m.mimeType === SHEET;
    const blob = await (await call(sheet ? '/export?mimeType=' + encodeURIComponent(XLSX) : '?alt=media&supportsAllDrives=true')).blob();
    return new File([blob], sheet ? m.name + '.xlsx' : m.name);
  };
  /* 每個人第一次使用時，在 Google 的視窗裡點一下檔案，同意這個網頁只讀取它 */
  const pick = async () => {
    if (!window.gapi) await script('https://apis.google.com/js/api.js');
    await new Promise((ok, no) => gapi.load('picker', {callback: ok, onerror: () => no(fail('blocked', '無法開啟 Google 檔案視窗'))}));
    return new Promise((ok, no) => {
      const P = google.picker, view = new P.DocsView(P.ViewId.DOCS).setMode(P.DocsViewMode.LIST).setFileIds(cfg.fileId);
      const w = new P.PickerBuilder().setAppId(cfg.clientId.split('-')[0]).setDeveloperKey(cfg.apiKey).setOAuthToken(token.value).setOrigin(location.origin)
        .setLocale('zh-TW').setTitle('請點選交易明細檔案').addView(view).setCallback((d) => {
          if (d.action === P.Action.PICKED) { w.dispose(); d.docs[0]?.id === cfg.fileId ? ok() : no(fail('pick', '選到的不是指定的檔案，請再試一次')); }
          else if (d.action === P.Action.CANCEL) { w.dispose(); no(fail('pick', '尚未選取檔案。視窗裡若沒有檔案，表示這個 Google 帳號沒有被分享')); }
        }).build();
      w.setVisible(true);
    });
  };
  return {prepare, signIn, signedIn, info, download, pick, forget};
};
