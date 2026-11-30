// بعد `expo export --platform web`: يكتب privacy.html — صفحة عامة ثابتة (بدون تسجيل دخول ولا جافاسكربت)
// بالشروط والأحكام وسياسة الخصوصية، رابطها ينحط بمتجر Google Play.
import { writeFileSync } from 'node:fs';
import { LEGAL_PARTS } from '../src/lib/legal.ts';

const dist = new URL('../dist/', import.meta.url);
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const para = (t) => esc(t).split('\n').map((l) => (l.trim() ? `<p>${l}</p>` : '')).join('');

const body = LEGAL_PARTS.map(
  (part) => `<section><h2>${esc(part.title)}</h2>${part.sections.map(([h, t]) => `<div class="card">${h ? `<h3>${esc(h)}</h3>` : ''}${para(t)}</div>`).join('')}</section>`,
).join('');

writeFileSync(
  new URL('privacy.html', dist),
  `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>احجزلي بالملعب — EHJEZLY | الشروط والأحكام وسياسة الخصوصية</title>
<style>body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#0B1222;color:#EEF1F6;line-height:1.8}
header{background:#121D33;border-bottom:4px solid #FFCC03;padding:24px 16px;text-align:center}header h1{margin:0;font-size:26px}header h1 span{color:#FFCC03}header p{margin:4px 0 0;color:#FFCC03;letter-spacing:3px;font-weight:700}
main{max-width:760px;margin:0 auto;padding:16px}h2{color:#FFCC03;font-size:20px;margin:28px 0 10px}h3{margin:0 0 6px;font-size:16px}
.card{background:#111A2C;border:1px solid #24304A;border-radius:14px;padding:14px 16px;margin-bottom:10px}.card p{margin:0 0 4px}
footer{text-align:center;color:#A3ABBE;font-size:13px;padding:24px}</style></head>
<body><header><h1><span>احجزلي</span> بالملعب</h1><p>EHJEZLY</p></header><main>${body}</main>
<footer>آخر تحديث: ${new Date().toISOString().slice(0, 10)}</footer></body></html>`,
);
console.log('legal: privacy.html added');
