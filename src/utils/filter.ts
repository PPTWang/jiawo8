// 敏感词表由数据库 `sensitive_words` 维护，后台可批量增减；
// 本文件按给定词表做等长星号脱敏，并识别常见变体：
//   · 字与字之间插入空格 / 标点 / 符号 / emoji（0–2 个）
//   · 全角半角混写、大小写混写
//   · leetspeak 数字形近（0↔o、1↔i、3↔e、5↔s、7↔t 等）
//
// 实现说明：词表规模较大（数百条以上）时，单个巨型交替正则的扫描成本
// 会随词表条数线性膨胀，容易在 Worker CPU 限额内超限。这里改用前缀树
// （Trie）逐字符匹配：一次扫描只跟文本长度和最长词长相关，不再随词表
// 条数线性增长。词表在隔离实例内按引用缓存，同一词表只建一次树。

// 全角 ASCII（！-～）→ 半角；全角空格 → 普通空格
function toHalfWidth(ch: string): string {
  const code = ch.charCodeAt(0);
  if (code === 0x3000) return " ";
  if (code >= 0xff01 && code <= 0xff5e) return String.fromCharCode(code - 0xfee0);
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

const CJK = /[\u4e00-\u9fa5]/;
const ALNUM = /[a-z0-9]/;

function isMeaningful(ch: string): boolean {
  return CJK.test(ch) || ALNUM.test(ch);
}

// 字符归一到标准形：半角化 → 小写 → leetspeak 还原
function normalizeChar(ch: string): string {
  const hw = toHalfWidth(ch).toLowerCase();
  return ALNUM.test(hw) ? LEET_MAP[hw] || hw : hw;
}

interface TrieNode {
  children: Map<string, TrieNode>;
  terminal: boolean;
}

function buildTrie(words: string[]): TrieNode {
  const root: TrieNode = { children: new Map(), terminal: false };
  for (const raw of words) {
    const chars = [...raw]
      .map(toHalfWidth)
      .map((c) => c.toLowerCase())
      .filter(isMeaningful);
    let node = root;
    for (const ch of chars) {
      const key = ALNUM.test(ch) ? LEET_MAP[ch] || ch : ch;
      let next = node.children.get(key);
      if (!next) {
        next = { children: new Map(), terminal: false };
        node.children.set(key, next);
      }
      node = next;
    }
    node.terminal = true;
  }
  return root;
}

// 前缀树扫描：从每个起点沿树向下，非中英数的分隔符最多跳过 2 个；
// 命中区间整体替换为等长星号。
function maskWithTrie(text: string, root: TrieNode): string {
  const out: string[] = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    let node = root;
    let j = i;
    let skipped = 0;
    let lastHit = -1;
    while (j < n) {
      const c = text[j];
      if (!isMeaningful(toHalfWidth(c).toLowerCase())) {
        if (skipped < 2) {
          skipped++;
          j++;
          continue;
        }
        break;
      }
      const next = node.children.get(normalizeChar(c));
      if (!next) break;
      node = next;
      skipped = 0;
      j++;
      if (node.terminal) lastHit = j;
    }
    if (lastHit > i) {
      out.push("*".repeat(lastHit - i));
      i = lastHit;
    } else {
      out.push(text[i]);
      i++;
    }
  }
  return out.join("");
}

// 隔离实例内缓存：同一词表（同一数组引用）只建一次树
let cachedMasker: { words: string[]; root: TrieNode | null } | null = null;

function getRoot(words: string[]): TrieNode | null {
  if (cachedMasker && cachedMasker.words === words) return cachedMasker.root;
  const list = [...new Set(words.map((w) => w.trim()).filter(Boolean))];
  const root = list.length === 0 ? null : buildTrie(list);
  cachedMasker = { words, root };
  return root;
}

export function maskSensitive(
  text: string | null | undefined,
  words: string[] = []
): string {
  if (!text) return "";
  const root = getRoot(words);
  if (root === null) return text;
  return maskWithTrie(text, root);
}
