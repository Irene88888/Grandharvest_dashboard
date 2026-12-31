/* 載入資料：後台發布的網站用密碼開啟，否則手動選檔或顯示範例 */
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

  /* 後台發布的加密資料：用密碼在瀏覽器裡解開 */
  const published = (url) => {
    const KEY = 'dash-key', app = document.querySelector('.app'), store = (s, v) => { try { return v === undefined ? s.getItem(KEY) : v ? s.setItem(KEY, v) : s.removeItem(KEY); } catch { return null; } };
    let file = null;
    const unlock = async (word) => {
      if (!file) { const r = await fetch(url, {cache: 'no-cache'}).catch(() => null); if (!r?.ok) throw new Error('資料下載失敗，請重新整理再試一次'); file = new Uint8Array(await r.arrayBuffer()); }
      const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(word.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey']);
      const key = await crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: file.slice(0, 16), iterations: 1e6}, base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
      let raw; try { raw = await crypto.subtle.decrypt({name: 'AES-GCM', iv: file.slice(16, 28)}, key, file.slice(28)); } catch { throw Object.assign(new Error('密碼不正確'), {wrong: true}); }
      return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
    };
    const enter = async (word, remember) => {
      $('unlock').disabled = true; say('開啟中…');
      try {
        const d = await unlock(word); window.DASH_FIXED_REPS = d.reps || []; await show(new File([d.csv], 'data.csv'));
        store(sessionStorage, word); if (remember) store(localStorage, word);
        app.classList.remove('locked'); $('gate').hidden = true;
        say(`資料更新於 ${new Date(d.updated).toLocaleString('zh-TW', {dateStyle: 'medium', timeStyle: 'short', hour12: false})}，重新整理可取得最新資料。`);
      } catch (e) {
        if (e.wrong) { store(sessionStorage, ''); store(localStorage, ''); }
        $('gate').hidden = false; say(e.message || '資料讀取失敗', true);
      } finally { $('unlock').disabled = false; }
    };
    app.classList.add('locked'); $('pick').hidden = true; $('gate').hidden = false; say('');
    $('gate').onsubmit = (e) => { e.preventDefault(); if ($('word').value.trim()) enter($('word').value, $('keep').checked); };
    addEventListener('drop', (e) => e.preventDefault());
    const saved = window.linkKey || store(sessionStorage) || store(localStorage);
    if (saved) { $('gate').hidden = true; enter(saved, false); }
  };

  const url = document.querySelector('meta[name=dash-data]').content;
  url ? published(url) : manual();
}
