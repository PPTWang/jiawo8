// src/utils/filter.ts

// 在这里添加你需要过滤的敏感词
const SENSITIVE_WORDS = ["傻逼", "垃圾", "测试", "sb", "fuck"];

export function maskSensitive(text: string | null | undefined): string {
  if (!text) return "";
  
  let result = text;
  // 构建正则，例如 /傻逼|垃圾|测试|sb|fuck/gi
  const regex = new RegExp(SENSITIVE_WORDS.join("|"), "gi");
  
  // 将匹配到的词替换为等长的星号
  result = result.replace(regex, (match) => "*".repeat(match.length));
  
  return result;
}