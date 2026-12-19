// 敏感词表由数据库 `sensitive_words` 维护，后台可批量增减；
// 本文件按给定词表做等长星号脱敏，并识别常见变体：
//   · 字与字之间插入空格 / 标点 / 符号 / emoji
//   · 全角半角混写、大小写混写
//   · leetspeak 数字形近（0↔o、1↔i、3↔e、5↔s、7↔t 等）
// 说明：运行时不做汉字→拼音转换；拼音 / 谐音变体请直接录入词表（如 shabi），
//       字母部分同样会走分隔符与形近归一匹配。

// 转义正则元字符，避免词表里出现 . * + 等字符时被当成正则语法
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// 全角 ASCII（！-～）→ 半角；全角空格 → 普通空格
function toHalfWidth(ch: string): string {
  const code = ch.charCodeAt(0);
  if (code === 0x3000) return " ";
  if (code >= 0xff01 && code <= 0xff5e) return String.fromCharCode(code - 0xfee0);
  return ch;
}

// 半角可打印字符 → 全角（用于字符类覆盖全角混写）
function toFullWidth(ch: string): string {
  const code = ch.charCodeAt(0);
  if (code >= 0x21 && code <= 0x7e) return String.fromCharCode(code + 0xfee0);
  return ch;
}

// leetspeak / 形近字符 → 标准字母
const LEET_MAP: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "5": "s",
  "7": "t",
  "@": "a",
  "$": "s",
  "|": "i",
  "!": "i",
  "(": "c",
  "[": "c",
};

// 字母 / 数字的等价集合：标准形 + 常见形近写法
function equivChars(ch: string): string[] {
  const std = LEET_MAP[ch] || ch;
  const set = new Set<string>([std]);
  for (const [k, v] of Object.entries(LEET_MAP)) {
    if (v === std) set.add(k);
  }
  return [...set];
}

const CJK = /[\u4e00-\u9fa5]/;
const ALNUM = /[a-z0-9]/;

function isMeaningful(ch: string): boolean {
  return CJK.test(ch) || ALNUM.test(ch);
}

// 生成单个字符的正则片段（含等价形近、全半角混写）
function charPattern(ch: string): string {
  const hw = toHalfWidth(ch).toLowerCase();
  if (CJK.test(hw)) return escapeRegExp(hw);
  if (ALNUM.test(hw)) {
    const forms = new Set<string>();
    for (const e of equivChars(hw)) {
      forms.add(e);
      forms.add(toFullWidth(e));
    }
    return `[${[...forms].map(escapeRegExp).join("")}]`;
  }
  return escapeRegExp(hw);
}

// 由敏感词构造正则：忽略词内自带的分隔符，
// 字与字之间允许再插入 0–2 个空格 / 标点 / 符号 / 控制字符
function wordPattern(word: string): string {
  const chars = [...word]
    .map(toHalfWidth)
    .map((c) => c.toLowerCase())
    .filter(isMeaningful);
  if (chars.length === 0) return "";
  return chars.map(charPattern).join("(?:[\\s\\p{P}\\p{S}\\p{C}]{0,2})");
}

// 隔离实例内缓存：同一词表（同一数组引用，db 层 60s 缓存返回同一引用）
// 只构建 / 编译一次正则，避免每条文本都重复拼片段、重新编译 RegExp。
// 后台增删词后 db 层会清缓存并换数组引用，这里按引用自动失效重建。
let cachedMasker: { words: string[]; regex: RegExp | null } | null = null;

function buildRegex(list: string[]): RegExp | null {
  const patterns = list.map(wordPattern).filter(Boolean);
  if (patterns.length === 0) return null;
  return new RegExp(`(?:${patterns.join("|")})`, "giu");
}

function getRegex(words: string[]): RegExp | null {
  if (cachedMasker && cachedMasker.words === words) {
    return cachedMasker.regex;
  }
  const list = [...new Set(words.map((w) => w.trim()).filter(Boolean))];
  const regex = list.length === 0 ? null : buildRegex(list);
  cachedMasker = { words, regex };
  return regex;
}

export function maskSensitive(
  text: string | null | undefined,
  words: string[] = []
): string {
  if (!text) return "";

  const regex = getRegex(words);
  if (regex === null) return text;

  return text.replace(regex, (match) => "*".repeat(match.length));
}
