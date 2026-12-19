// 外链协议白名单：只允许 http / https，
// 拦截 javascript:、data:、vbscript:、file: 等可执行脚本或本地文件协议。
// 渲染任何用户可控的 href 前都应过一遍这个函数。

export function safeExternalUrl(raw: string | null | undefined): string | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;

  // 取冒号前的协议名；无冒号视为站内相对路径，放行
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(s);
  if (match) {
    const scheme = match[1].toLowerCase();
    if (scheme !== "http" && scheme !== "https") return null;
  }

  return s;
}
