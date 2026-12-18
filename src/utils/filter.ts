// 敏感词表由数据库 `sensitive_words` 维护，后台可批量增减；
// 本文件只负责按给定词表做等长星号脱敏，不再内置固定词表。

// 转义正则元字符，避免词表里出现 . * + 等字符时被当成正则语法
function escapeRegExp(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function maskSensitive(
  text: string | null | undefined,
  words: string[] = []
): string {
  if (!text) return "";

  const list = [...new Set(words.map((w) => w.trim()).filter(Boolean))];
  if (list.length === 0) return text;

  const regex = new RegExp(list.map(escapeRegExp).join("|"), "gi");
  return text.replace(regex, (match) => "*".repeat(match.length));
}
