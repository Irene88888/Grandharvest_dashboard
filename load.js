/* 載入檔案，或先顯示範例資料 */
{
  const C = window.DASH_CONFIG, $ = (id) => document.getElementById(id), say = (t, bad) => { $('load-msg').textContent = t; $('load-msg').classList.toggle('dn', !!bad); };
  document.title = C.title; $('ttl').textContent = C.title; $('lbl').textContent = C.label;
  const sample = () => { window.resetView(); dash.load(window.makeSample()); say('目前顯示虛構的範例資料。'); $('to-sample').hidden = true; };
  const open = async (f) => {
    if (!f) return; say('讀取中…');
    try {
      const rows = await window.readTable(f), n = rows.filter((r) => r[C.columns.currency] === C.currency).length;
      if (!n) throw new Error(`檔案裡沒有交易幣別為 ${C.currency} 的資料`);
      window.resetView(); dash.load(rows); say(`已載入 ${f.name}，資料只留在這個瀏覽器分頁，重新整理後需再次載入。`); $('to-sample').hidden = false;
    } catch (e) { say(e.message || '檔案讀取失敗', true); }
    $('file').value = '';
  };
  $('pick').onclick = () => $('file').click(); $('file').onchange = (e) => open(e.target.files[0]); $('to-sample').onclick = sample;
  addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); open(e.dataTransfer.files[0]); });
  sample();
}
