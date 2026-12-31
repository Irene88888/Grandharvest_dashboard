/* 虛構範例資料：客戶、業務、金額都由固定亂數產生，與任何真實交易無關 */
window.makeSample = () => {
  let s = 20250101; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, pick = (a) => a[Math.floor(rnd() * a.length)];
  const c = window.DASH_CONFIG.columns, custs = ['範例水產甲', '範例水產乙', '範例食品丙', '範例餐飲丁', '範例超市戊', '範例電商己', '範例壽司庚', '範例商行辛'], reps = ['業務A', '業務B', '業務C', '業務D'];
  const prods = [['黑鮪赤身', '公斤', 900], ['鮪魚碎肉', '公斤', 160], ['劍旗切片', '公斤', 260], ['魷魚一夜干', '包', 180], ['熟凍櫻花蝦', '公斤', 700], ['生白蝦', '公斤', 320], ['干貝', '公斤', 850], ['鯊魚排', '公斤', 120], ['鮭魚切片', '公斤', 380], ['白鯧', '尾', 240], ['鯖魚片', '包', 90], ['明太子', '盒', 420], ['和牛火鍋肉片', '盒', 680], ['海苔蛋捲', '盒', 120], ['壽司醋', '瓶', 95]];
  const rows = [];
  for (let t = Date.UTC(2025, 0, 1), end = Date.UTC(2026, 11, 24); t <= end; t += 864e5) {
    const d = new Date(t); if (d.getUTCDay() === 0) continue;
    const day = d.toISOString().slice(0, 10), season = 1 + .35 * Math.sin((d.getUTCMonth() - 1) / 12 * 6.283), docs = 1 + Math.floor(rnd() * 4);
    for (let i = 1; i <= docs; i++) {
      const ci = Math.floor(rnd() * custs.length), no = day.replaceAll('-', '') + String(i).padStart(3, '0'), back = rnd() < .01;
      for (let k = 1 + Math.floor(rnd() * 3); k--;) {
        const [name, unit, price] = pick(prods), q = Math.ceil(rnd() * 60 * season) * (back ? -1 : 1), p = Math.round(price * (.92 + rnd() * .16) * (d.getUTCFullYear() === 2026 ? 1.05 : 1));
        rows.push({[c.date]: day, [c.doc]: no, [c.docType]: back ? '銷退單' : '銷貨單', [c.rep]: reps[ci % reps.length], [c.customer]: custs[ci], [c.product]: name, [c.qty]: q, [c.unit]: unit, [c.currency]: window.DASH_CONFIG.currency, [c.amount]: p * q, [c.cost]: Math.round(price * (.72 + rnd() * .14)) * q});
      }
    }
  }
  return rows;
};
