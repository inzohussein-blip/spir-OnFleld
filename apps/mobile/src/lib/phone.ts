// الأرقام العربية والفارسية ← 0-9 (بدون استيراد حتى يشتغل بالاختبارات مباشرة)
const western = (t: string) => t.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) & 0xf));

/**
 * رقم موبايل عراقي بالشكل الموحّد 07XXXXXXXXX (11 رقم) — يقبل +964 و 00964 و 964 والمسافات.
 * يرجّع null إذا الرقم مو صحيح. (بدون تحقق برسالة: بس للتواصل ويّا اللاعب)
 */
export function normalizeIraqiPhone(input: string): string | null {
  let d = western(input).replace(/\D/g, '');
  if (d.startsWith('00964')) d = d.slice(5);
  else if (d.startsWith('964')) d = d.slice(3);
  if (d.length === 10 && d.startsWith('7')) d = `0${d}`;
  return /^07[3-9]\d{8}$/.test(d) ? d : null;
}
