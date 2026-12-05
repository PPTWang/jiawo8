// 微博主页地址归一化
// 微博接口里的 profile_url 可能是三种形态：
//   1) 个性域名路径，如 "abc" / "abc/"
//   2) 带域名，如 "weibo.com/abc"
//   3) 完整地址，如 "https://weibo.com/abc"
// 统一输出 https://weibo.com/abc
export function normalizeWeiboUrl(raw: string | null | undefined, uid?: string | number): string {
  let s = String(raw ?? "").trim();
  if (!s) return uid ? `https://weibo.com/u/${uid}` : "";

  // 去掉协议和开头的斜杠
  s = s.replace(/^https?:\/\//i, "").replace(/^\/+/, "").trim();
  if (!s) return uid ? `https://weibo.com/u/${uid}` : "";

  // 带域名（含点）的当完整域名链接
  if (s.includes(".")) return `https://${s}`;

  // 否则当成微博个性域名路径
  return `https://weibo.com/${s}`;
}
