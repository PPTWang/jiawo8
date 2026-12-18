// 日期时间展示统一处理：库内一律存 UTC，展示时按北京时间（Asia/Shanghai）格式化。
// 不要在入库时做 +8 小时换算，否则 session / token 有效期判断和时间排序容易乱。

const TZ = "Asia/Shanghai";

function toDate(s: string): Date | null {
  if (!s) return null;
  const iso = s.includes("T") ? s : s.replace(" ", "T") + "Z";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 完整日期时间：2026/12/19 01:04:09 */
export function formatDateTime(s: string): string {
  const d = toDate(s);
  return d ? d.toLocaleString("zh-CN", { timeZone: TZ }) : "—";
}

/** 仅日期：2026/12/19 */
export function formatDate(s: string): string {
  const d = toDate(s);
  return d ? d.toLocaleDateString("zh-CN", { timeZone: TZ }) : "—";
}
