/* 讓 reader.js 能在 Node 執行的小型 XML 解析器，只支援 Excel 檔用到的部分 */
const NAMED = {lt: '<', gt: '>', amp: '&', quot: '"', apos: "'"};
const decode = (s) => s.includes('&') ? s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : NAMED[n] ?? m) : s;
class Node {
  constructor(name, parent) { const i = name.indexOf(':'); this.localName = i < 0 ? name : name.slice(i + 1); this.parentNode = parent; this.nodes = []; this.attributes = []; }
  get children() { return this.nodes.filter((n) => typeof n !== 'string'); }
  get textContent() { return this.nodes.map((n) => typeof n === 'string' ? n : n.textContent).join(''); }
  getAttribute(name) { return this.attributes.find((a) => a.name === name)?.value ?? null; }
  getElementsByTagNameNS(_, name, out = []) { for (const n of this.nodes) if (typeof n !== 'string') { if (n.localName === name) out.push(n); n.getElementsByTagNameNS(_, name, out); } return out; }
}
export class DOMParser {
  parseFromString(s) {
    const root = new Node('#document', null); let at = root;
    for (const m of s.matchAll(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/[^>]*>|<([^\s/>!]+)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)/g)) {
      if (m[1] !== undefined) at.nodes.push(m[1]);
      else if (m[4] !== undefined) at.nodes.push(decode(m[4].replace(/\r\n?/g, '\n')));
      else if (m[2]) {
        const n = new Node(m[2], at); at.nodes.push(n);
        for (const a of m[3].matchAll(/([^\s=/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) { const i = a[1].indexOf(':'); n.attributes.push({name: a[1], prefix: i < 0 ? null : a[1].slice(0, i), localName: a[1].slice(i + 1), value: decode(a[2] ?? a[3])}); }
        if (!m[3].endsWith('/')) at = n;
      } else if (m[0].startsWith('</')) at = at.parentNode || root;
    }
    return root;
  }
}
