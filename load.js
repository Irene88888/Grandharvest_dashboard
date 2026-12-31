/* 載入資料：設定了 Google Drive 就登入讀取，否則手動選檔或顯示範例 */
{
  const C = window.DASH_CONFIG, $ = (id) => document.getElementById(id), say = (t, bad) => { $('load-msg').textContent = t; $('load-msg').classList.toggle('dn', !!bad); };
  document.title = C.title; $('ttl').textContent = C.title; $('lbl').textContent = C.label;
  const show = async (f) => {
    const rows = await window.readTable(f);
    if (!rows.some((r) => r[C.columns.currency] === C.currency)) throw new Error(`檔案裡沒有交易幣別為 ${C.currency} 的資料`);
    window.resetView(); dash.load(rows);
  };
  addEventListener('dragover', (e) => e.preventDefault());

  const manual = () => {
    const sample = () => { window.resetView(); dash.load(window.makeSample()); say('目前顯示虛構的範例資料。'); $('to-sample').hidden = true; };
    const open = async (f) => {
      if (!f) return; say('讀取中…');
      try { await show(f); say(`已載入 ${f.name}，資料只留在這個瀏覽器分頁，重新整理後需再次載入。`); $('to-sample').hidden = false; }
      catch (e) { say(e.message || '檔案讀取失敗', true); }
      $('file').value = '';
    };
    $('pick').onclick = () => $('file').click(); $('file').onchange = (e) => open(e.target.files[0]); $('to-sample').onclick = sample;
    addEventListener('drop', (e) => { e.preventDefault(); open(e.dataTransfer.files[0]); });
    sample();
  };

  const fromDrive = () => {
    const D = window.makeDrive(C.drive), app = document.querySelector('.app'), btn = $('pick'); let seen = null, busy = false, next = 'login';
    const label = {login: '用 Google 帳號登入', pick: '選取檔案', load: '重新讀取', fresh: '載入新資料'};
    const step = (s) => { next = s; btn.textContent = label[s]; };
    const lock = (on) => app.classList.toggle('locked', on);
    const read = async () => {
      say('讀取 Google Drive 的檔案中…');
      const m = await D.info(); await show(await D.download(m)); seen = m.modifiedTime; lock(false); step('load');
      say(`資料來自 ${m.name}，檔案更新於 ${new Date(seen).toLocaleString('zh-TW', {dateStyle: 'medium', timeStyle: 'short'})}。`);
    };
    const run = async (job) => {
      if (busy) return; busy = true; btn.disabled = true;
      try { await job(); }
      catch (e) { step(e.code === 'pick' ? 'pick' : D.signedIn() ? 'load' : 'login'); say(e.message || '檔案讀取失敗', e.code !== 'pick'); }
      finally { busy = false; btn.disabled = false; }
    };
    const first = async () => { try { await read(); } catch (e) { if (e.code !== 'pick') throw e; say('第一次使用，請在視窗裡點選檔案。'); await D.pick(); await read(); } };
    btn.onclick = () => run(async () => {
      if (!D.signedIn()) { say('請在 Google 視窗完成登入…'); await D.signIn(); }
      await (next === 'pick' ? D.pick().then(read) : first());
    });
    addEventListener('drop', (e) => e.preventDefault());
    /* 檔案有新版本時提示，不自動換掉正在看的畫面 */
    const check = async () => {
      if (busy || !seen || document.hidden || !D.signedIn()) return;
      try { if ((await D.info()).modifiedTime !== seen && !busy) { step('fresh'); say('Google Drive 上的檔案有更新。'); } } catch { /* 下次再檢查 */ }
    };
    setInterval(check, 3e5); document.addEventListener('visibilitychange', check);
    lock(true); step('login'); btn.disabled = true; say('準備 Google 登入…');
    const ready = D.prepare().then(() => true, (e) => { say(e.message, true); return false; });
    if (D.signedIn()) run(first);
    else ready.then((ok) => { if (ok) { btn.disabled = false; say('登入後會自動讀取最新資料，只有被分享檔案的人看得到。'); } });
  };

  C.drive.clientId && C.drive.fileId ? fromDrive() : manual();
}
